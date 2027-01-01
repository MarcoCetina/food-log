"use strict";
/* online.js: scanning barcodes, and looking foods up in Open Food Facts. No AI, no account and no key.
   Open Food Facts (openfoodfacts.org) is a free database that anyone can add to, so its numbers are always shown in the
   form to check, never saved unseen. It allows about 15 products and 10 searches a minute, which is why the app only asks
   when a button is tapped, never while you type.
   Every function throws {code: "offline"} without a connection and {code: "busy"} when the service has a problem. */

async function fromOpenFoodFacts(url, signal) {
  let reply;
  try { reply = await fetch(url, { signal }); } catch (e) { throw { code: e?.name === "AbortError" ? "cancelled" : "offline" }; }
  if (reply.status === 404) return {}; // no such product
  if (!reply.ok) throw { code: "busy" };
  try { return await reply.json(); } catch { throw { code: "busy" }; }
}

// The food with this barcode, or null if nobody has added it yet. Some products are there without any nutrition: those
// come back as just {name}.
async function foodByBarcode(code, signal) {
  const fields = "code,product_name,product_name_en,generic_name,brands,product_quantity_unit,serving_size,serving_quantity,serving_quantity_unit,nutrition_data_per,nutriments";
  const { product } = await fromOpenFoodFacts(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`, signal);
  return product ? offFood({ ...product, code: product.code || code }) || { name: clean(product.product_name_en || product.product_name, 120) } : null;
}

// Up to 20 products whose name fits: [{code, name, about}]. Picking one then loads it with foodByBarcode().
async function foodsByName(query, signal) {
  // it only finds names in the languages you ask for: English, the phone's own, and Japanese when that's what was typed
  const langs = new Set(["en", ...navigator.languages.map((l) => l.slice(0, 2)), ...(/[\u3040-\u30ff\u3400-\u9fff]/.test(query) ? ["ja"] : [])]);
  const { hits = [] } = await fromOpenFoodFacts("https://search.openfoodfacts.org/search?" + new URLSearchParams({ q: query, page_size: 20, langs: [...langs].join(","), fields: "code,product_name,product_name_en,brands,serving_size" }), signal);
  const seen = new Set();
  return hits.map((h) => {
    const brand = String([h.brands].flat()[0] || "").split(",")[0].replace(/^[a-z]{2}:/, "").replace(/-/g, " ").trim();
    return { code: String(h.code || "").replace(/\D/g, ""), name: clean(h.product_name_en || h.product_name, 120), about: [brand.charAt(0).toUpperCase() + brand.slice(1), clean(h.serving_size, 40)].filter(Boolean).join(" · ") };
  }).filter((h) => h.code && h.name && !seen.has(h.name + h.about) && seen.add(h.name + h.about));
}

// An Open Food Facts product (values per 100 g or 100 ml) as one of our foods (values per serving), or null without nutrition
function offFood(p) {
  const values = p.nutriments || {}, value = (key) => num(values[key + "_100g"]);
  const words = clean(p.serving_size, 60);
  const liquid = [p.serving_quantity_unit, p.product_quantity_unit].some((u) => /^(ml|cl|dl|l)$/i.test(u || "")) || /100\s*ml/i.test(p.nutrition_data_per || "") || weightUnit({ serving: words }) === "ml";
  const given = num(p.serving_quantity) || gramsIn(words), size = given > 0 ? given : 100, unit = liquid ? "ml" : "g";
  const calories = value("energy-kcal"), kj = value("energy-kj") ?? value("energy");
  // Some products give kJ in the calories field. Never convert a kJ value twice, and keep a genuine zero.
  const energy = calories != null && calories <= 950 ? { kcal: calories } : { kj: kj ?? calories };
  // "31.0g" and "1 portion (31 g)" say no more than the size does; "2 biscuits (33 g)" is worth keeping
  const extra = words.replace(/[\d.,\s]+(g|gm|grams?|ml|cl|l)\b\.?|\b(portion|serving|serve)s?\b/gi, "");
  const serving = size === given && /\p{L}/u.test(extra) ? words : `${size} ${unit}`;
  // Some products also have the total with the fibre in it, or only that one. Next to the plain number it tells which kind that is: the same, or less by the fibre.
  // Anything else is a typing slip, and then the form asks
  const plain = value("carbohydrates"), all = value("carbohydrates-total"), withFibre = all >= 0 && all <= 105 ? all : null, fibre = value("fiber");
  const more = withFibre == null || !(fibre > 0) ? null : plain == null ? 0 : (withFibre - plain) / fibre, fibreIn = more == null ? null : Math.abs(more) < 0.25 ? true : Math.abs(more - 1) < 0.4 ? false : null;
  const food = tidyFood({
    name: p.product_name_en || p.product_name || p.generic_name, brand: String(p.brands || "").split(",")[0].trim(),
    serving, grams: size, liquid,
    per_100: { ...energy, protein: value("proteins"), carbs: plain ?? withFibre, fat: value("fat"),
      fibre: value("fiber"), sugar: value("sugars"), satfat: value("saturated-fat"), sodium_g: value("sodium") },
    barcode: p.code, source: `https://world.openfoodfacts.org/product/${p.code}`,
  });
  if (food) { delete food.fibreIn; if (fibreIn != null && asksFibre(food)) food.fibreIn = fibreIn; } // its kJ says nothing: it works that out itself
  return food;
}

/* ---------- Barcodes ---------- */

// Shop barcodes end in a check digit, which catches a misread or a typing slip
function goodBarcode(code) {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = [...code].map(Number).reverse(), check = digits.shift();
  return (10 - (digits.reduce((sum, d, i) => sum + d * (i % 2 ? 1 : 3), 0) % 10)) % 10 === check;
}
// American 12-digit codes are the same product as the 13-digit one with a 0 in front
const sameBarcode = (a, b) => !!a && !!b && a.replace(/^0+/, "") === b.replace(/^0+/, "");

/* Shows the camera in a <video> and gives back the first barcode it sees. signal turns the camera off again.
   Throws {code}: "unsupported" when this browser has no barcode reader (it's built into Chrome on Android), or "no_camera". */
async function watchForBarcode(video, signal) {
  const formats = ["ean_13", "ean_8", "upc_a", "upc_e"];
  const known = await globalThis.BarcodeDetector?.getSupportedFormats().catch(() => []);
  if (!known?.includes("ean_13") || !navigator.mediaDevices?.getUserMedia) throw { code: "unsupported" };
  const reader = new BarcodeDetector({ formats: formats.filter((f) => known.includes(f)) });
  let camera;
  try { camera = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "environment", width: { ideal: 1280 } } }); } catch { throw { code: "no_camera" }; }
  try {
    video.srcObject = camera;
    await video.play().catch(() => {});
    while (!signal.aborted) {
      const seen = await reader.detect(video).catch(() => []); // fails until the first picture arrives
      const code = seen.map((b) => b.rawValue).find(goodBarcode);
      if (code && !signal.aborted) return code;
      await new Promise((wait) => setTimeout(wait, 120));
    }
    throw { code: "cancelled" };
  } finally { camera.getTracks().forEach((t) => t.stop()); }
}
