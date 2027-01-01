"use strict";
/* foods.js: everything about food data that never touches the screen.
   Plain functions, so each one can be tested on its own. */

// Every food stores these for ONE serving: kcal, then grams, then sodium in milligrams.
const NUTRIENTS = ["kcal", "protein", "carbs", "fat", "fibre", "sugar", "satfat", "sodium"];
const KJ_PER_KCAL = 4.184;
/* Countries don't agree on what "carbs" are. A label from America, Canada or Japan counts the fibre in them; one from New Zealand, Australia, the UK,
   Europe or Mexico doesn't. Those last ones show kJ and the first ones don't, so that's what the form asks: anyone can see it. Checked on 22 real labels from
   6 countries. A food keeps the carbs exactly as its label prints them, and fibreIn says which kind they are: true when the fibre is inside them, false when
   it isn't, missing when nobody knows. What's counted, everywhere, is the carbs without the fibre. The calories don't tell which kind it is: they're too rounded */
const carbsOf = (f) => (f.fibreIn && asksFibre(f) ? f.carbs - f.fibre : f.carbs);
// Only worth asking when the fibre could be inside the carbs: not with more fibre than carbs, or when what's left is less than the sugar. Labels round, hence the 1
const asksFibre = (f) => f.fibre > 0 && f.carbs >= f.fibre && !(f.sugar > f.carbs - f.fibre + 1);
// Fibre gives about 2 calories a gram. Left out while nobody knows whether the carbs already have it
const caloriesFromMacros = (f) => 4 * (f.protein || 0) + 4 * (carbsOf(f) || 0) + 9 * (f.fat || 0) + (f.fibreIn == null && asksFibre(f) ? 0 : 2 * (f.fibre || 0));
const SODIUM_MG_PER_SALT_G = 1000 / 2.54; // labels in Japan and Europe give salt instead of sodium

// The words labels, apps and AIs use for each field. Compared after splitKey() has tidied them.
const WORDS = {
  name: "name|food|food name|food item|item|product|product name|title|dish|description",
  brand: "brand|brands|brand name|maker|manufacturer|company",
  serving: "serving|serving size|serving description|portion|portion size|per|amount|quantity|qty|size|measure",
  unitWord: "unit|units|serving unit|serving size unit",
  grams: "grams|gram|g|weight|serving weight|serving grams|weight in grams|serving size in grams",
  kcal: "kcal|calories|calorie|cal|cals|energy|energy value|total calories|calories per serving|エネルギー|熱量|energia|contenido energetico|calorias",
  kj: "kj|kilojoules|kilojoule",
  protein: "protein|proteins|total protein|たんぱく質|タンパク質|蛋白質|proteina|proteinas",
  carbs: "carbs|carb|carbohydrate|carbohydrates|total carbohydrate|total carbohydrates|total carbs|carbohydrate total|carbohydrates total|carbohydrate by difference|炭水化物|carbohidratos|hidratos de carbono|net carbs|net carb|net carbohydrate|net carbohydrates|available carbs|available carbohydrate|available carbohydrates|carbohydrate available|carbohydrates available|糖質|carbohidratos disponibles|hidratos de carbono disponibles",
  fat: "fat|fats|total fat|total fats|fat total|lipid|lipids|脂質|grasa|grasas|grasas totales",
  fibre: "fibre|fiber|dietary fibre|dietary fiber|total fibre|total fiber|total dietary fibre|total dietary fiber|fibre dietary|食物繊維|fibra|fibra dietetica",
  fibreIn: "fibre in carbs|fiber in carbs",
  sugar: "sugar|sugars|total sugar|total sugars|sugars total|of which sugars|carbohydrate of which sugars|carbohydrates of which sugars|糖類|azucares|azucares totales",
  satfat: "satfat|sat fat|saturated fat|saturated fats|saturated|saturates|fat saturated|saturated fatty acids|of which saturates|of which saturated|fat of which saturates|飽和脂肪酸|grasa saturada|grasas saturadas",
  sodium: "sodium|ナトリウム|sodio",
  salt: "salt|salt equivalent|食塩相当量",
  barcode: "barcode|bar code|ean|upc|gtin",
  estimated: "estimated|estimate|is estimated|is estimate",
  source: "source|source url|url|link",
  liquid: "liquid|is liquid|drink",
  spoon: "spoon|tablespoon|tablespoon weight|tablespoon weighs",
};
// Carbs with the fibre in them, and without. Just "carbohydrate" says neither
const WITH_FIBRE = /^(total carb|carbohydrate by difference$|炭水化物$)/, NO_FIBRE = /^(net carb|available carb)|available$|disponibles$|^糖質$/;
const FIELD = new Map(Object.entries(WORDS).flatMap(([field, words]) => words.split("|").map((w) => [w, field])));

// "Protein (g)" -> {key: "protein", unit: "g"}, "servingSize" -> {key: "serving size", unit: ""}
function splitKey(raw) {
  const key = String(raw).replace(/kj/gi, "kj").replace(/kcal/gi, "kcal").replace(/mL/g, "ml")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").replace(/[^\p{L}\p{N}%]+/gu, " ").trim(); // labels can be Japanese or Spanish too
  const m = /^(.+) (kcal|kj|mg|g|ml)$/.exec(key);
  return m ? { key: m[1], unit: m[2] } : { key, unit: "" };
}
const fieldOf = (raw) => {
  const { key } = splitKey(raw ?? "");
  return FIELD.get(key);
};
const isNutrient = (field) => NUTRIENTS.includes(field) || field === "kj" || field === "salt";

// "1,234" -> 1234, "12,5" -> 12.5, "<0.5 g" -> 0.5, "1 1/2" and "1½" -> 1.5, "n/a" -> null
function num(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const s = v.replace("½", " 1/2").replace("¼", " 1/4").replace("¾", " 3/4").trim();
  if (/^\d+(\.\d+)?e[+-]?\d+$/i.test(s)) return num(Number(s)); // a tiny value coming back from an input
  const frac = /^(?:(\d+)\s+)?(\d+)\s*\/\s*([1-9]\d*)/.exec(s);
  if (frac) return Number(frac[1] || 0) + frac[2] / frac[3];
  let t = /\d[\d.,]*/.exec(s)?.[0]?.replace(/[.,]+$/, "");
  if (!t) return null;
  if (/^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, "");
  else if (/^[1-9]\d{0,2}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(",", ".");
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : null;
}

// The one way of rounding, for the whole app: a half goes up. The computer can hold 0.45 as 0.44999999999999996, which would go down, so that noise goes first
const round = (n, places = 0) => Math.round(Number((n * 10 ** places).toPrecision(12))) / 10 ** places;
// Multiply the decimal digits before placing the point. For example 1.4 g per 100 g in 33 g is 0.462 g.
// Only the final result has to fit in a JavaScript number. A shift of -2 means per 100.
function scaledBy(value, factor, shift = 0) {
  if (!Number.isFinite(value) || !Number.isFinite(factor)) return value * factor * 10 ** shift;
  const digits = (n) => {
    const [text, power = 0] = String(n).split("e"), [whole, fraction = ""] = text.split(".");
    shift += Number(power) - fraction.length;
    return BigInt(whole + fraction);
  };
  return Number(`${digits(value) * digits(factor)}e${shift}`);
}
const clean = (v, max) => (v == null || typeof v === "object" ? "" : String(v).replace(/[*`]/g, "").replace(/\s+/g, " ").trim().slice(0, max));

// The weight written inside a serving: "1 cup (250 ml)" -> 250, "2 biscuits" -> null
function gramsIn(serving) {
  const m = /(\d+(?:[.,]\d+)?)\s*(?:g|gm|grams?|ml|millilit(?:re|er)s?)\b/i.exec(serving || "");
  return m ? num(m[1]) : null;
}

// Teaspoon and tablespoon are always written in full: "2 tbsp" -> "2 tablespoons"
const spellSpoons = (s) => String(s ?? "").replace(/([\d.,/½¼¾]+)?(\s*)(?<![a-z])(tbsps?|tblsps?|tbs|tsps?)\b\.?/gi, (_, n, gap, word) =>
  `${n ?? ""}${n ? " " : gap}${/^tb/i.test(word) ? "table" : "tea"}spoon${n && num(n) > 1 ? "s" : ""}`);
const weightUnit = (f) => (f.liquid || /(?:^|[^a-z])mls?\b|millilit/i.test(f.serving) ? "ml" : "g");
// What one level tablespoon of this food weighs (or its ml), or 0 if nobody knows. A teaspoon is a third of it.
const spoonOf = (f) => (f.grams ? spoonInServing(f) || f.spoon || (weightUnit(f) === "ml" ? 15 : 0) : 0);
// The same, worked out from a serving that is itself counted in spoons, such as "2 tablespoons" at 30 g. 0 for any other serving.
function spoonInServing(f) {
  const m = f.grams && /^([\d.,/ ½¼¾]*)\s*(table|tea)spoons?\b/i.exec(spellSpoons(f.serving));
  return m ? (f.grams / (num(m[1]) || 1)) * (/tea/i.test(m[2]) ? 3 : 1) : 0;
}
// True when a serving is nothing but a weight, such as "300 g" or "160 ml". Those foods are weighed: the amount is typed in grams or ml,
// so changing 300 to 50 means 50 g and never 50 servings of 300 g.
const isWeighed = (f) => !!f.grams && /^[\d.,]+\s*(g|gms?|gr|grams?|ml|mls|millilit(?:re|er)s?)$/i.test((f.serving || "").trim()) && num(f.serving) === f.grams;
// The spoon a food's serving already is: "1 tablespoon" -> "tbsp". Empty for any other serving.
const servingSpoon = (f) => (f.grams && { table: "tbsp", tea: "tsp" }[/^(?:1 )?(table|tea)spoon\b/i.exec(spellSpoons(f.serving))?.[1].toLowerCase()]) || "";

/* Turns whatever an AI, a table or a label gave us into one food, or null if there is no nutrition in it.
   raw: an object such as {name, calories, nutrition: {...}}, or a list of [label, value] pairs. */
function tidyFood(raw) {
  if (!raw || typeof raw !== "object") return null;
  let pairs, per100Only = false, ml = false;
  if (Array.isArray(raw)) pairs = raw;
  else {
    const isGroup = (v) => v && typeof v === "object" && !Array.isArray(v) && !("value" in v);
    const groups = Object.entries(raw).filter(([, v]) => isGroup(v));
    const perServing = groups.some(([k]) => /serv|portion/i.test(k));
    // when a reply has both "per serving" and "per 100 g" groups, the serving wins
    const used = groups.filter(([k]) => !(perServing && /100/.test(k)));
    per100Only = !perServing && used.some(([k]) => /100/.test(k));
    ml = used.some(([k]) => /100[\s_-]*ml/i.test(k));
    pairs = [...Object.entries(raw).filter(([, v]) => !isGroup(v)), ...used.flatMap(([, v]) => Object.entries(v))]
      .map(([k, v]) => [k, v && typeof v === "object" && "value" in v ? `${v.value} ${v.unit ?? ""}` : v]);
  }

  const f = {};
  let kj = null, salt = null, net = null, separate = false, unitWord = "";
  const keep = (field, value) => { if (f[field] == null && value != null && value !== "") f[field] = value; };
  for (const [label, v] of pairs) {
    if (v == null || v === "") continue;
    const { key, unit } = splitKey(label);
    const field = FIELD.get(key);
    const written = typeof v === "string" ? /\d\s*(kcal|cal|kj|mg|g|ml)\b/i.exec(v)?.[1].toLowerCase() : "";
    if (key === "per100") { per100Only = true; ml ||= /100\s*ml/i.test(v); }
    else if (field === "name") keep("name", clean(v, 120));
    else if (field === "brand") keep("brand", clean(v, 80));
    else if (field === "barcode") keep("barcode", clean(v, 40).replace(/\D/g, ""));
    else if (field === "source") keep("source", /^https?:\/\//.test(v) ? clean(v, 500) : null);
    else if (field === "estimated") keep("estimated", v === true || /^(true|yes)$/i.test(v) || null);
    else if (field === "liquid") keep("liquid", v === true || /^(true|yes)$/i.test(v) || null);
    else if (field === "fibreIn") keep("fibreIn", /^(true|yes)$/i.test(v) ? true : /^(false|no)$/i.test(v) ? false : null);
    else if (field === "spoon") keep("spoon", num(v) || null);
    else if (field === "unitWord") unitWord = clean(v, 30);
    else if (field === "grams" || (field === "serving" && (unit === "g" || unit === "ml"))) { keep("grams", num(v)); ml ||= (written || unit) === "ml"; }
    else if (field === "serving") keep("serving", clean(v, 60));
    else if (field === "kj" || (field === "kcal" && (unit === "kj" || (written === "kj" && !/cal/i.test(v))))) kj ??= num(v);
    else if (field === "kcal") {
      const both = typeof v === "string" ? /([\d.,]+)\s*k?cal/i.exec(v) : null; // "870 kJ (208 kcal)"
      keep("kcal", num(both ? both[1] : v));
    } else if (field === "sodium") keep("sodium", num(v) == null ? null : (written || unit) === "g" ? scaledBy(num(v), 1000) : num(v));
    else if (field === "salt") salt ??= num(v) == null ? null : num(v) / ((written || unit) === "mg" ? 1000 : 1);
    else if (field) {
      const n = num(v) == null ? null : num(v) / ((written || unit) === "mg" ? 1000 : 1);
      if (field === "sugar" && /of which/.test(key)) separate = true; // how labels in Europe say it
      if (field !== "carbs") keep(field, n);
      else if (NO_FIBRE.test(key)) net ??= n;
      else { keep("carbs", n); if (WITH_FIBRE.test(key)) keep("fibreIn", true); }
    }
  }

  // which kind of carbs these are, when the label's own words say it. kJ is on labels that keep fibre apart. Otherwise the form asks
  if (net != null) { if (f.carbs == null) { f.carbs = net; f.fibreIn = false; } else f.fibreIn ??= net < f.carbs; }
  if (separate || kj != null) f.fibreIn ??= false;
  if (!asksFibre(f)) delete f.fibreIn;
  if (f.sodium == null && salt != null) f.sodium = salt * SODIUM_MG_PER_SALT_G;
  const macros = ["protein", "carbs", "fat"].filter((k) => f[k] != null).length;
  if (f.kcal == null && kj == null && macros < 2) return null;

  if (/^[\d.,]+$/.test(f.serving || "") && unitWord) f.serving += " " + unitWord; // {serving_size: 30, serving_unit: "g"}
  f.grams ??= gramsIn(f.serving);
  if (ml || /^ml$/i.test(unitWord)) f.liquid = true;
  if (per100Only) {
    if (f.grams && f.grams !== 100) {
      for (const k of NUTRIENTS) if (f[k] != null) f[k] = scaledBy(f[k], f.grams, -2);
      if (kj != null) kj = scaledBy(kj, f.grams, -2);
    }
    if (!f.grams) { f.grams = 100; f.serving = "100 " + weightUnit(f); }
  }
  if (f.kcal == null && kj != null) f.kcal = kj / KJ_PER_KCAL;
  const food = {
    name: spellSpoons(f.name), brand: f.brand || "",
    serving: spellSpoons(f.serving) || (f.grams ? `${f.grams} ${weightUnit(f)}` : "1 serving"),
    grams: f.grams > 0 ? f.grams : null,
  };
  for (const k of NUTRIENTS) food[k] = f[k] ?? null;
  if (f.fibreIn != null) food.fibreIn = f.fibreIn;
  // Keep the suggestion out of the saved numbers until Use is tapped.
  if (food.kcal == null) food.suggested = caloriesFromMacros(f);
  if (f.barcode) food.barcode = f.barcode;
  if (f.source) food.source = f.source;
  if (f.estimated) food.estimated = true;
  if (f.spoon) food.spoon = f.spoon;
  if (f.liquid) food.liquid = true; // its size is in ml, not grams
  return food;
}

/* ---------- Reading a pasted reply: JSON, then a table, then "Protein: 12 g" lines ---------- */

function readJson(text) {
  const parts = [...text.matchAll(/```\w*\s*([\s\S]*?)```/g)].map((m) => m[1]);
  const from = text.search(/[[{]/), to = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
  if (from >= 0 && to > from) parts.push(text.slice(from, to + 1));
  for (const part of parts) {
    // second try repairs what phones and chat apps do to JSON: curly quotes and trailing commas
    for (const s of [part, part.replace(/[“”„]/g, '"').replace(/,\s*([}\]])/g, "$1")]) {
      try {
        const v = JSON.parse(s);
        const list = Array.isArray(v) ? v : [v?.foods, v?.items, v?.products, v?.food].find(Array.isArray) || [v?.food || v];
        if (list.some(tidyFood)) return list;
      } catch { /* not JSON: try the next way */ }
    }
  }
  return [];
}

// One CSV line into cells, keeping commas inside "quotes"
function csvCells(line, sep) {
  const cells = [];
  let cell = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted;
    } else if (c === sep && !quoted) { cells.push(cell.trim()); cell = ""; }
    else cell += c;
  }
  return [...cells, cell.trim()];
}

function readTable(text) {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\*\*/g, "").trim()).filter(Boolean);
  let rows = lines.filter((l) => l.includes("|") && !/^[\s|:+-]+$/.test(l))
    .map((l) => l.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()));
  if (rows.length < 2) {
    for (const sep of ["\t", ",", ";"]) {
      // the header may follow a sentence such as "Here is your table:"
      const at = lines.findIndex((l) => csvCells(l, sep).filter(fieldOf).length >= 2 && !/\d/.test(l));
      if (at >= 0) { rows = lines.slice(at).map((l) => csvCells(l, sep)); break; }
      if (sep === "\t" && lines.filter((l) => l.includes("\t")).length >= 2) { rows = lines.filter((l) => l.includes("\t")).map((l) => csvCells(l, sep)); break; }
      const header = lines.findIndex((l) => csvCells(l, sep).slice(1).some((c) => /^per\s+100\s*(g|ml)\b/i.test(c)));
      if (header >= 0) { rows = lines.slice(header).map((l) => csvCells(l, sep)); break; }
    }
  }
  if (rows.length < 2) return [];
  const head = rows[0], fields = head.map(fieldOf);

  // a food on each row: Name | Serving | Calories | Protein ...
  if (fields.filter(Boolean).length >= 2 && fields.some(isNutrient)) {
    return rows.slice(1).map((r) => head.map((h, i) => [h, r[i]]));
  }

  // a nutrient on each row: Nutrient | Per serving | Per 100 g
  const hasHead = !isNutrient(fields[0]) && !(fields[0] && /\d/.test(rows[0][1] || ""));
  const label = (i) => (hasHead ? head[i] || "" : "");
  const body = hasHead ? rows.slice(1) : rows;
  const cols = [...Array(Math.max(...rows.map((r) => r.length))).keys()].slice(1).filter((i) => !/%|daily|\brdi\b|\bdi\b/i.test(label(i)));
  const per100 = cols.find((i) => /100\s*(g|ml)/i.test(label(i)) && !/serv|portion/i.test(label(i)));
  const serving = cols.find((i) => i !== per100 && /serv|portion|\bper\b/i.test(label(i)));
  // several columns that are neither are several foods, named by their headings
  const pick = cols.length < 2 || per100 != null || serving != null ? [serving ?? per100 ?? cols[0]] : cols;
  return pick.map((i) => {
    const pairs = body.map((r) => [r[0], r[i]]);
    if (pick.length > 1) pairs.push(["name", label(i)]);
    // "Per serving (30 g)" and "Per 100 g" headings say what the serving is
    if (i === per100) pairs.push(["per100", label(i)]);
    else if (gramsIn(label(i))) pairs.push(["serving", label(i).replace(/^.*?\bper\b\s*/i, "").replace(/^(?:serving|portion)\s*\(?([^)]*)\)?$/i, "$1")]);
    return pairs;
  });
}

function readLines(text) {
  const foods = [];
  let cur = [], title = "";
  const add = (label, value) => {
    if (fieldOf(label) === "name" && cur.some(([k]) => isNutrient(fieldOf(k)))) { foods.push(cur); cur = []; }
    cur.push([label, value]);
  };
  // bullets, semicolons and commas split items; a comma between digits is part of a number
  for (const part of text.replace(/\*\*/g, "").split(/\r?\n|[;•、]|,(?!\d)/)) {
    let s = part.replace(/^[\s#>*•\-–]+/, "").trim();
    const intro = /^([^:：]{2,60})[:：]\s*(?=[<~≈]?\d)/.exec(s); // "Ham sandwich: 320 kcal" names the food first
    if (intro && !fieldOf(intro[1])) {
      if (!title && !cur.length) title = intro[1].trim();
      s = s.slice(intro[0].length);
    }
    if (!s) continue;
    if (/^(?:nutrition(?:al information)?\s+)?per\s*100\s*(g|ml)\s*:?$/i.test(s) && !cur.some(([k]) => isNutrient(fieldOf(k)))) {
      add("per100", s);
      continue;
    }
    const pair = /^([^:：=]{1,45}?)\s*[:：=]\s*(.+)$/.exec(s);                      // Protein: 12 g
    const label = /^([a-z][a-z ()/-]*?)\s+([<~≈]?\s*\d.*)$/i.exec(s);               // Protein 12 g
    const other = /^([\p{sc=Han}\p{sc=Hira}\p{sc=Kana}ー]+)\s*([<~≈]?\s*\d.*)$/u.exec(s);          // 炭水化物17g
    const value = /^[<~≈]?\s*([\d.,]+)\s*(kcal|calories|cal|kj|mg|g)?\s*(?:of\s+)?([a-z][a-z ]*)?$/i.exec(s); // 12 g protein
    if (pair && fieldOf(pair[1])) add(pair[1], pair[2]);
    else if (label && isNutrient(fieldOf(label[1]))) add(label[1], label[2]);
    else if (other && isNutrient(fieldOf(other[1]))) add(other[1], other[2]);
    else if (value && value[3] && isNutrient(fieldOf(value[3]))) add(value[3], `${value[1]} ${value[2] || ""}`);
    else if (value && /cal|kj/i.test(value[2] || "")) add("energy", `${value[1]} ${/kj/i.test(value[2]) ? "kJ" : "kcal"}`);
    else if (!title && !cur.length && s.length <= 60 && /[a-z]/i.test(s) && !/[:.!?]$/.test(s)) title = s;
  }
  if (cur.length) foods.push(cur);
  if (title && foods.length === 1 && !foods[0].some(([k]) => fieldOf(k) === "name")) foods[0].push(["name", title]);
  return foods;
}

// Any reply -> list of foods. Empty when there is no nutrition in it.
function parseFoods(text) {
  for (const read of [readJson, readTable, readLines]) {
    const foods = read(String(text)).map(tidyFood).filter(Boolean);
    if (foods.length) return foods;
  }
  return [];
}

/* ---------- The owner's data (my-data.js) and what's saved on the phone ---------- */

// Only these fields are kept, and empty ones are left out
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] != null && o[k] !== "").map((k) => [k, o[k]]));
// What a diary entry or a meal copies from a food
const VALUES = ["name", "brand", "serving", "grams", "liquid", "spoon", ...NUTRIENTS, "fibreIn"];

// Plain water, as a food: for a meal, or to log on its own. It isn't from USDA, so it's here and not in basics.js
const WATER = { id: "water", name: "Water", brand: "", serving: "200 ml", grams: 200, liquid: true, kcal: 0, protein: 0, carbs: 0, fat: 0, basic: true };

// "40 g", "112 ml", "1.5 servings" or "2 tablespoons" -> {amount, unit}. Anything else -> null
function readAmount(text) {
  const [, n, unit] = /^(\d+(?:\.\d+)?) (g|ml|servings?|tablespoons?|teaspoons?)$/.exec(text || "") || [];
  return n ? { amount: Number(n), unit: /^s/.test(unit) ? "serving" : /^ta/.test(unit) ? "tbsp" : /^te/.test(unit) ? "tsp" : "g" } : null;
}
// "my-" keeps what's in the file apart from what's made in the app. Something that was made in the app first keeps the id it got there, so it isn't shown twice
const myId = (id) => (!id ? null : /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ? id : "my-" + id);
const ownFood = ({ opens, ...f }) => {
  const at = readAmount(opens);
  const food = { ...f, id: myId(f.id) };
  if (at?.unit === "serving") food.start = at.amount;
  else if (at && f.grams && unitSize(f, at.unit)) {
    food.start = at.amount * unitSize(f, at.unit) / f.grams;
    if (!isWeighed(f)) food.startIn = "g";
  }
  return food;
};
// my-data.js as the records the app uses. Without the file, the app is simply empty
function ownData({ foods = [], folders = [], meals = [], order = [], tried = [], targets = {}, slots = [], reasons = [] }) {
  const mine = foods.map(ownFood), my = myId;
  const foodFor = (id) => mine.find((f) => f.id === my(id)) || (id === WATER.id && WATER) || BASICS.filter((row) => "usda-" + row[0] === id).map(basicFood)[0];
  return {
    foods: mine, targets, slots, reasons, order: order.map(my),
    folders: folders.map((f) => pick({ id: my(f.id), name: f.name, parent: my(f.parent) }, ["id", "name", "parent"])),
    meals: meals.map((m) => ({ ...pick({ id: my(m.id), name: m.name, folder: my(m.folder) }, ["id", "name", "folder"]),
      items: m.items.flatMap(([id, amount]) => { const food = foodFor(id), at = readAmount(amount); return food && at ? [{ food: food.id, ...at, ...pick(food, VALUES) }] : []; }) })),
    tried: tried.map((t) => ({ ...t, id: my(t.id), ...(t.food ? { food: foodFor(t.food)?.id } : {}) })),
  };
}
const MINE = ownData(typeof MY_DATA === "undefined" ? {} : MY_DATA);

// Everything a line says, as one text. It changes when any detail does. A meal's own details are which foods and how much, not their numbers.
// Phones keep these texts, so a detail that came later (LATER) is only in it when the line has it: otherwise everything changed in the app would be lost
const DETAILS = { foods: [...VALUES, "shop", "barcode", "source", "start", "startIn"], folders: ["name", "parent"], meals: ["name", "folder", "items"], tried: ["name", "brand", "shop", "barcode", "food", "again", "why", "note"] };
const LATER = ["fibreIn"];
const stamp = (kind, o) => JSON.stringify(DETAILS[kind].filter((k) => !LATER.includes(k) || o[k] != null).map((k) => (k === "items" ? o.items.map((i) => [i.food, i.amount, i.unit]) : o[k] ?? null)));
/* What to show: the saved records plus the owner's. A saved copy of one of the owner's only counts when it was changed or deleted
   in the app ("over" holds the stamp the line had then, "gone" marks a deleted one), so the latest change always wins.
   One thing stays when the line wins: a barcode the line doesn't have. It was scanned from the pack, and a corrected number says nothing about that */
function withMine(kind, saved, { mine = MINE[kind], gone = false } = {}) {
  const all = new Map(saved.map((o) => [o.id, o]));
  for (const o of mine) {
    const old = all.get(o.id);
    if (!old?.gone && !(old && old.over === stamp(kind, o))) all.set(o.id, { ...o, ...(old?.used ? { used: old.used } : {}), ...(!o.barcode && old?.barcode ? { barcode: old.barcode } : {}) });
  }
  return [...all.values()].filter((o) => gone || !o.gone);
}
// The same rule for what is one record: targets, eating categories and reasons. overMine() goes with every save of them
const overMine = (kind, mine = MINE[kind]) => (Object.keys(mine).length ? { over: JSON.stringify(mine) } : {});
const isLatest = (saved, mine) => !Object.keys(mine).length || saved.over === JSON.stringify(mine);
const ownTargets = (saved, mine = MINE.targets) => (isLatest(saved, mine) ? saved : mine);
// first: the usual names. One that the owner's list leaves out is only hidden, because past days or notes may use it
function ownNames(saved, first, mine) {
  if (isLatest(saved, mine)) return saved.list || [];
  const before = saved.list?.length ? saved.list : first.map((s) => ({ ...s, gone: true }));
  return [...mine, ...before.filter((s) => !mine.some((m) => m.id === s.id)).map((s) => (mine.some((m) => fold(m.name) === fold(s.name)) ? { ...s, gone: true } : s))];
}
// The order of folders and meals: yours, once you've dragged something, until the owner's list changes. What only you had put in order comes after
const ownOrder = ({ list = [], over }, mine = MINE.order) => (list.length && isLatest({ over }, mine) ? list : [...mine, ...list.filter((id) => !mine.includes(id))]);
// A meal's food with the numbers that food has now. The weight stays the same when its serving has become bigger or smaller.
// When the two can't be compared, the meal keeps what it had.
function freshItem(item, food) {
  if (!food) return item;
  const now = { ...pick(item, ["food", "amount", "unit"]), ...pick(food, VALUES) };
  if (item.unit !== "serving") return food.grams && unitSize(now, item.unit) ? now : item;
  if (item.grams && food.grams) return item.grams === food.grams ? now : { ...now, amount: (item.amount * item.grams) / food.grams };
  return !item.grams && !food.grams && fold(item.serving) === fold(food.serving) ? now : item;
}

/* ---------- Products you've tried ---------- */

// The reasons everyone starts with. They can be changed in the app, like the eating categories (S.reasons)
const REASONS = [{ id: "flavour", name: "Bad flavour" }, { id: "bloated", name: "Makes me bloated" }, { id: "gassy", name: "Makes me gassy" }, { id: "other", name: "Other" }];
const AGAIN = [["no", "Don't buy again"], ["maybe", "Not sure"], ["yes", "Buy again"]];
const whyText = (t, reasons = REASONS) => reasons.filter((r) => (t.why || "").split(" ").includes(r.id)).map((r) => r.name).join(", ");
const againText = (t) => AGAIN.find(([k]) => k === t.again)?.[1] ?? "Not sure";
// The note about a food: linked to it, the same barcode, or the same name from the same brand. Another flavour is another name.
const triedOf = (list, food) => list.find((t) => (t.food && t.food === food.id) || sameBarcode(t.barcode, food.barcode)
  || (fold(t.name).trim() === fold(food.name).trim() && fold(t.brand).trim() === fold(food.brand).trim()));
// Looks through everything in a note, so "bloated" or a shop work too. Newest first.
const searchTried = (list, query, reasons = REASONS) => list.filter((t) => { const s = fold([t.name, t.brand, t.shop, t.note, whyText(t, reasons), againText(t)].join(" ")); return fold(query).trim().split(/\s+/).every((w) => s.includes(w)); })
  .sort((a, b) => (b.at || "").localeCompare(a.at || ""));

/* ---------- Adding up, searching and exporting ---------- */

// What one of a unit weighs: "g" is grams (or ml), "tsp" a teaspoon, "tbsp" a tablespoon, "serving" the food's own serving
function unitSize(f, unit) { return ({ g: 1, tsp: spoonOf(f) / 3, tbsp: spoonOf(f) })[unit] ?? f.grams; }
// How many servings an entry is
const servings = (e) => (e.unit === "serving" ? e.amount : (e.amount * unitSize(e, e.unit)) / (e.grams || 100));

// Someone else's shared meal brings its water under another id, so its name, its ml and its 0 calories tell too
const isWater = (e) => e.food === WATER.id || (fold(e.name).trim() === "water" && weightUnit(e) === "ml" && !e.kcal);
// How many ml of water are in what was logged. The day's water is this and what was tapped, added up each time: neither is ever copied into the other
const waterIn = (entries) => entries.filter(isWater).reduce((ml, e) => ml + e.amount * (unitSize(e, e.unit) || 0), 0);

// What one food you had comes to, exactly
const exactly = (e, wanted = NUTRIENTS) => { const n = servings(e); return Object.fromEntries(wanted.map((k) => [k, ((k === "carbs" ? carbsOf(e) : e[k]) || 0) * n])); };
/* Several foods together. Each food is rounded once, to the one decimal the screen shows, and everything above it adds up those numbers. So what you see
   always adds up: foods to a meal, meals to a category, categories to the day. Rounding every total by itself never does. A whole day stays within about 1 calorie of exact.
   Only the sum is rounded: what's saved, and the amounts, keep everything. wanted: only some of them, which is quicker for years of food */
function total(entries, wanted = NUTRIENTS) {
  const sum = Object.fromEntries(wanted.map((k) => [k, 0]));
  for (const e of entries) { const one = exactly(e, wanted); for (const k of wanted) sum[k] = round(sum[k] + round(one[k], 1), 1); }
  return sum;
}

/* Your weight, week by week, the newest first. One weight says little, because water alone moves it by about a kilo from one day to the next, so this is the average of a week.
   Beside it is what you ate: the average calories of that week's whole days, so not today, and no day without food. A week starts on Monday, like in the calendar, and one without
   a weight is left out. most: how many weeks to give back, because adding up years of food takes a phone a while */
const mondayOf = (date) => { const d = new Date(`${date}T00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
function weeksOf(days, today, most = Infinity) {
  const weeks = new Map(), average = (list) => list.reduce((sum, n) => sum + n, 0) / list.length;
  for (const d of days) { const from = mondayOf(d.date); if (weeks.has(from)) weeks.get(from).push(d); else weeks.set(from, [d]); }
  return [...weeks].filter(([, list]) => list.some((d) => d.weight)).sort(([a], [b]) => b.localeCompare(a)).slice(0, most).map(([from, list]) => {
    const eaten = list.filter((d) => d.date < today).map((d) => total(d.entries || [], ["kcal"]).kcal).filter((kcal) => kcal > 0);
    return { from, weight: average(list.map((d) => d.weight).filter(Boolean)), kcal: eaten.length ? average(eaten) : null };
  });
}
// A weight is kept in kg, exactly, also when it was typed in lb. So it always comes back as the number you typed, and going from kg to lb and back changes nothing
const KG_PER_LB = 0.45359237;

// How a number is written: 1234.44 -> "1,234.4", 41 -> "41". One decimal everywhere, the same as total()
const show = (n) => (n == null ? "–" : (round(n, 1) + 0).toLocaleString("en-NZ", { maximumFractionDigits: 1 })); // + 0, or a tiny bit less than nothing says "-0"
const showAmount = (n) => round(n, 2).toLocaleString("en-NZ", { maximumFractionDigits: 2 });

// One serving in words: "1 scoop (30 g)"
const servingText = (f) => spellSpoons(f.serving) + (f.grams && gramsIn(f.serving) == null ? ` (${showAmount(f.grams)} ${weightUnit(f)})` : "");
// The same as something to count in, beside a number: "scoop (30 g)", but "× 2 biscuits" when one serving is already more than one
const servingName = (f) => servingText(f).replace(/^1 (?=\D)/, "").replace(/^(?=\d)/, "× ");
/* Several servings, already worked out: 0.25 of "1 scoop" is "0.25 scoop", and 1.5 of "2 biscuits (33 g)" is "3 biscuits (49.5 g)".
   A serving with other numbers in it, or none, can't be worked out safely: that stays "2 × 1 pack (2 bars)". */
function servingTimes(f, n) {
  const text = spellSpoons(f.serving).trim(), bare = text.replace(/\s*\([^()]*\d\s*(?:g|gm|grams?|ml|millilit(?:re|er)s?)\)/i, "");
  const [, first, rest] = /^([\d.,/ ½¼¾]*[\d½¼¾])\s*(\D+)$/.exec(bare) || [], each = num(first);
  if (n === 1) return servingText(f);
  if (!each || /[½¼¾]/.test(rest) || (bare !== text && !f.grams)) return `${showAmount(n)} × ${servingText(f)}`;
  return `${showAmount(each * n)} ${counted(rest, round(each * n, 2))}${f.grams && (bare !== text || gramsIn(text) == null) ? ` (${showAmount(round(f.grams * n, 1))} ${weightUnit(f)})` : ""}`;
}
// "scoop" -> "scoops" for more than one, "biscuits" -> "biscuit" for one or less. In "cup cooked" it's the cup that is counted, in "large egg" the egg
const COUNTED = /^(scoop|cup|slice|piece|bar|bottle|can|tin|jar|tub|pot|pottle|packet|pack|bag|sachet|box|pouch|glass|bowl|plate|mug|serving|portion|handful|tablet|capsule|pill|drop|stick|square|tablespoon|teaspoon|dose|shot)(e?s)?$/i;
function counted(words, n) {
  const [, head, tail = ""] = /^(.*?)(\s*[,(].*|\s(?:of|with|in)\s.*)?$/.exec(words), list = head.split(" "), known = list.findIndex((w) => COUNTED.test(w) || UNIT.test(w)), at = known < 0 ? list.length - 1 : known;
  list[at] = n > 1 ? many(list[at]) : single(list[at]);
  return list.join(" ") + tail;
}
const UNIT = /^(k?g|mc?g|µg|ug|ml|l|oz|lb|iu|kj)$/i, AS_IT_IS = /[^a-z-]|(ss|us|is)$/i; // "mg" never gets an s, and "glass" already ends in one
const single = (w) => (UNIT.test(w) || AS_IT_IS.test(w) ? w : /^(cook|brown|smooth|vegg|p)ies$/i.test(w) ? w.slice(0, -1) : /ies$/i.test(w) ? w.slice(0, -3) + "y" : /(ss|x|ch|sh|tomato|potato)es$/i.test(w) ? w.slice(0, -2) : /(lea|loa|hal)ves$/i.test(w) ? w.slice(0, -3) + "f" : w.replace(/s$/i, ""));
const many = (w) => (UNIT.test(w) || (AS_IT_IS.test(w) && !/ss$/i.test(w)) || single(w) !== w ? w : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + "ies" : /(ss|x|ch|sh|tomato|potato)$/i.test(w) ? w + "es" : /(lea|loa|hal)f$/i.test(w) ? w.slice(0, -1) + "ves" : w + "s");

const fold = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
// Every typed word must appear. Names that start with the search come first, then the most recently eaten.
function search(foods, query) {
  const q = fold(query).trim(), words = q.split(/\s+/);
  const rank = (f) => { const n = fold(f.name); return n.startsWith(q) ? 0 : n.includes(" " + q) ? 1 : 2; };
  return foods.filter((f) => { const s = fold(`${f.name} ${f.brand || ""} ${f.shop || ""}`); return words.every((w) => s.includes(w)); })
    .sort((a, b) => rank(a) - rank(b) || (b.used || 0) - (a.used || 0) || a.name.localeCompare(b.name));
}

// Two foods are the same one when their name, brand and serving match, whatever the capitals or accents
const foodKey = (f) => ["name", "brand", "serving"].map((k) => fold(f[k]).trim()).join("\n");
// From two different shops they are two foods. A label or barcode doesn't say the shop, so a missing one matches any.
const sameShop = (a, b) => !a.shop || !b.shop || fold(a.shop).trim() === fold(b.shop).trim();
const sameFood = (a, b) => foodKey(a) === foodKey(b) && sameShop(a, b);

/* Which of your foods a product from the internet could be, the likeliest first. A whole name counts even when it's short or there's no brand.
   PLAIN: words that say little about which product it is */
const PLAIN = new Set("nutrition food foods company the and with for original natural organic free sugar zero protein chocolate vanilla milk unsweetened flavour flavoured flavor flavored".split(" "));
const wordsOf = (s) => [...new Set((fold(s).match(/[\p{L}\d]{3,}/gu) || []).map((w) => (w.length > 4 ? w.replace(/s$/, "") : w)))];
function lookAlikes({ name, brand }, foods) {
  const exact = fold(name).trim(), said = wordsOf(name), maker = wordsOf(brand).filter((w) => !PLAIN.has(w));
  return foods.map((food) => {
    const mine = wordsOf(food.name), my = wordsOf(food.brand).filter((w) => !PLAIN.has(w)), shared = said.filter((w) => mine.includes(w));
    const sameMaker = maker.some((w) => my.includes(w) || mine.includes(w)) || my.some((w) => said.includes(w));
    return { food, sameName: !!exact && exact === fold(food.name).trim(), score: (sameMaker ? 2 : 0) + shared.reduce((sum, w) => sum + (PLAIN.has(w) ? 0.6 : 1.5), 0) };
  }).filter((x) => x.sameName || x.score >= 2).sort((a, b) => b.sameName - a.sameName || b.score - a.score || (b.food.used || 0) - (a.food.used || 0)).slice(0, 4).map((x) => x.food);
}

// A row of basics.js (values per 100 g) as a normal food (values per serving)
function basicFood([id, name, serving, grams, ...per100]) {
  const carbs = NUTRIENTS.indexOf("carbs"), fibre = per100[NUTRIENTS.indexOf("fibre")];
  if (fibre > 0) per100[carbs] = Math.max(0, round(per100[carbs] - fibre, 6)); // USDA counts the fibre in the carbs. There's no label to copy, so it comes off here
  const food = { id: "usda-" + id, name, brand: "", serving, grams, ...(fibre > 0 ? { fibreIn: false } : {}), basic: true };
  NUTRIENTS.forEach((k, i) => { food[k] = per100[i] == null ? null : scaledBy(per100[i], grams, -2); });
  if (per100[NUTRIENTS.length]) food.spoon = per100[NUTRIENTS.length];
  return food;
}

// Whose numbers these are, when they aren't the owner's: shown small under the food. An everyday food stops being USDA's once its numbers are changed
function cameFrom(food) {
  if (/^https?:\/\/([a-z]+\.)?openfoodfacts\.org\//.test(food.source || "")) return "Open Food Facts";
  const row = String(food.id).startsWith("usda-") && BASICS.find(([id]) => "usda-" + id === food.id), was = row && basicFood(row);
  return was && ["serving", "grams", ...NUTRIENTS].every((k) => (was[k] ?? null) === (food[k] ?? null)) ? "USDA" : "";
}

// Text cells that a spreadsheet would run as a formula get a leading apostrophe
const csvCell = (v) => {
  let s = v == null ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows) => "\ufeff" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n"); // the BOM makes Excel read accents
