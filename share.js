"use strict";
/* share.js: a food, or a meal with its foods, as a short code. No server or account: the code itself holds everything.
   Looks like FL1-RglSZWQgS3VtYXJh...x7k2. As a link it's the app's address with # and the code, which never leaves the phone it's opened on.
   Any copy of this app reads it, so people who share don't need the same one.

   FL1- is the version. Codes people have already sent must keep working: only ever ADD fields, at the end of SHARED.
   Inside: lines of text with tabs between the values, written in letters that survive every chat app, then 4 letters that tell
   whether it was copied whole. */
const SHARED = ["name", "brand", "shop", "serving", "grams", "liquid", "spoon", "kcal", "protein", "carbs", "fat", "fibre", "sugar", "satfat", "sodium", "barcode", "start", "startIn", "fibreIn"];
const SHARED_TEXT = ["name", "brand", "shop", "serving", "barcode", "startIn"];
const CODE = /FL1-([A-Za-z0-9.-]+)([0-9a-z]{4})(?![A-Za-z0-9])/;

const proof = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36).padStart(4, "0").slice(-4); };
const pack = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/=+$/, "").replace(/\+/g, ".").replace(/\//g, "-");
const unpack = (body) => new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(body.replace(/\./g, "+").replace(/-/g, "/")), (c) => c.charCodeAt(0)));

// items: [{food, amount, unit}]. With a meal's name it's a meal, and the amounts go along
function makeCode(items, meal = "") {
  const cell = (v) => (v == null ? "" : v === true ? "1" : v === false ? "0" : String(v).replace(/\s+/g, " ").trim());
  const line = (cells) => cells.map(cell).join("\t").replace(/\t+$/, "");
  const body = pack([line(meal ? ["M", meal] : ["F"]), ...items.map(({ food, amount, unit }) => line([...(meal ? [amount, unit] : []), ...SHARED.map((k) => food[k])]))].join("\n"));
  return `FL1-${body}${proof(body)}`;
}

// Any text with a code or a link in it -> {meal, items}, {error: "damaged" | "newer"}, or null when there's no code in it.
// It comes from someone else, so nothing in it is trusted: only these fields, of the right kind, and never too long.
function readCode(text) {
  const found = CODE.exec(text || "");
  if (!found) return /FL1-/.test(text || "") ? { error: "damaged" } : /\bFL\d+-[A-Za-z0-9.-]{12}/.test(text || "") ? { error: "newer" } : null;
  if (proof(found[1]) !== found[2]) return { error: "damaged" };
  let lines;
  try { lines = unpack(found[1]).split("\n").map((l) => l.split("\t")); } catch { return { error: "damaged" }; }
  const [[kind, title], ...rows] = lines, meal = kind === "M" ? clean(title, 80) : "";
  const items = rows.slice(0, 50).map((row) => {
    const [amount, unit] = kind === "M" ? row.splice(0, 2) : ["1", "serving"], food = {};
    SHARED.forEach((k, i) => {
      if (row[i] == null || row[i] === "") return;
      if (SHARED_TEXT.includes(k)) food[k] = clean(row[i], k === "name" ? 120 : 80);
      else if (k === "liquid" || k === "fibreIn") food[k] = row[i] === "1";
      else { const n = Number(row[i]); if (Number.isFinite(n) && n >= 0) food[k] = n; }
    });
    if (food.barcode) food.barcode = food.barcode.replace(/\D/g, "");
    if (food.startIn !== "g") delete food.startIn;
    if (!food.liquid) delete food.liquid;
    food.serving = spellSpoons(food.serving || "1 serving");
    return { food, amount: Number(amount) > 0 ? Number(amount) : 1, unit: /^(g|tsp|tbsp)$/.test(unit) ? unit : "serving" };
  }).filter(({ food }) => food.name && food.kcal != null);
  return items.length ? { meal, items } : { error: "damaged" };
}
