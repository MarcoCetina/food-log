// Checks everything that needs no screen: reading pasted text, adding up, Open Food Facts, barcodes, backups and AI replies.
// Run it from anywhere: node tests/logic_test.js
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const dir = process.argv[2] || __dirname + "/..";
const ctx = vm.createContext({ URL, URLSearchParams });
vm.runInContext(["basics", "foods", "store", "online", "ai"].map((f) => fs.readFileSync(`${dir}/${f}.js`, "utf8")).join("\n") +
  "\nthis.api = {parseFoods, tidyFood, num, total, search, basicFood, BASICS, servings, toCsv, show, sameFood, gramsIn, offFood, goodBarcode, sameBarcode, tidyBackup, readBackup, restoreBackup, makeBackup, newest, jsonIn, companyOf, COMPANIES};", ctx);
const { parseFoods, num, total, search, basicFood, BASICS, toCsv, show, gramsIn, offFood, goodBarcode, sameBarcode, readBackup, restoreBackup, makeBackup, newest, jsonIn, companyOf, COMPANIES } = ctx.api;

let failed = 0, passed = 0;
const near = (a, b) => (a == null || b == null ? a == b : Math.abs(a - b) <= 0.6);
function check(what, text, want) {
  const got = parseFoods(text);
  const list = Array.isArray(want) ? want : [want];
  const bad = [];
  if (got.length !== list.length) bad.push(`count ${got.length}, want ${list.length}`);
  list.forEach((w, i) => { for (const [k, v] of Object.entries(w)) { const g = got[i]?.[k]; if (typeof v === "number" ? !near(g, v) : g !== v) bad.push(`${k}: ${JSON.stringify(g)}, want ${JSON.stringify(v)}`); } });
  if (bad.length) { failed++; console.log("FAIL", what, "\n   ", bad.join("\n    "), "\n   ", JSON.stringify(got)); } else passed++;
}
const eq = (what, a, b) => { try { assert.deepStrictEqual(JSON.parse(JSON.stringify(a ?? null)), b); passed++; } catch { failed++; console.log("FAIL", what, JSON.stringify(a), "want", JSON.stringify(b)); } };

// numbers
for (const [s, n] of [["1,234", 1234], ["12,5", 12.5], ["<0.5 g", 0.5], ["1½", 1.5], ["1 1/2", 1.5], ["n/a", null], ["-", null], ["", null], ["0,125", 0.125], ["1.234,5", 1234.5], ["~95", 95], ["12.", 12], [7, 7], [null, null], ["½", 0.5]]) eq("num " + s, num(s), n);
eq("gramsIn cup", gramsIn("1 cup (250 ml)"), 250); eq("gramsIn biscuits", gramsIn("2 biscuits"), null); eq("gramsIn 1 egg", gramsIn("1 egg"), null);

// the format the app asks for
check("requested JSON in a code block", 'Here you go!\n```json\n{"foods":[{"name":"Weet-Bix","brand":"Sanitarium","serving":"2 biscuits","grams":33,"kcal":117,"protein":4.1,"carbs":22.1,"fat":0.5,"fibre":3.3,"sugar":0.9,"satfat":0.1,"sodium":89,"barcode":"9400550619126","estimated":false}]}\n```\nEnjoy!',
  { name: "Weet-Bix", brand: "Sanitarium", serving: "2 biscuits", grams: 33, kcal: 117, protein: 4.1, carbs: 22.1, fat: 0.5, sodium: 89, barcode: "9400550619126", estimated: undefined });
check("curly quotes and trailing comma", "{“foods”:[{“name”:“Toast”,“kcal”:95,“protein”:3.4,“carbs”:17,“fat”:0.9,}]}", { name: "Toast", kcal: 95, carbs: 17 });
check("bare array, other key names", '[{"food":"Rice, cooked","serving_size":"1 bowl (150 g)","calories":195,"protein_g":4,"carbohydrates_g":43,"fat_g":0.4},{"food":"Miso soup","serving_size":"1 bowl","calories":40,"protein_g":3,"carbohydrates_g":5,"fat_g":1,"sodium_mg":700}]',
  [{ name: "Rice, cooked", grams: 150, kcal: 195, protein: 4, carbs: 43 }, { name: "Miso soup", grams: null, kcal: 40, sodium: 700 }]);
check("nested nutrition with value and unit", '{"name":"Yoghurt","servingSize":"1 pot","nutrition":{"energy":{"value":523,"unit":"kJ"},"protein":{"value":10,"unit":"g"},"totalFat":{"value":3,"unit":"g"},"sodium":{"value":0.05,"unit":"g"}}}',
  { name: "Yoghurt", serving: "1 pot", kcal: 125, protein: 10, fat: 3, sodium: 50 });
check("per serving beats per 100 g", '{"name":"Muesli","serving_size_g":45,"per_100g":{"calories":400,"protein":10},"per_serving":{"calories":180,"protein":4.5}}', { grams: 45, serving: "45 g", kcal: 180, protein: 4.5 });
check("only per 100 g, serving weight known", '{"name":"Muesli","serving":"1 scoop (45 g)","per_100g":{"calories":400,"protein":10,"carbs":60,"fat":8}}', { serving: "1 scoop (45 g)", grams: 45, kcal: 180, protein: 4.5, carbs: 27 });
check("only per 100 g", '{"name":"Muesli","per_100g":{"calories":400,"protein":10}}', { serving: "100 g", grams: 100, kcal: 400 });
check("numeric serving with a unit", '{"name":"Oats","serving_size":30,"serving_unit":"g","calories":114,"protein":4}', { serving: "30 g", grams: 30, kcal: 114 });

// tables
check("markdown, a food per row", "| Food | Serving | Calories | Protein (g) | Carbs (g) | Fat (g) |\n|---|---|---:|---:|---:|---:|\n| **Banana** | 1 medium | 105 | 1.3 | 27 | 0.4 |\n| Egg | 1 large (50 g) | 72 | 6.3 | 0.4 | 4.8 |",
  [{ name: "Banana", serving: "1 medium", kcal: 105, protein: 1.3, carbs: 27 }, { name: "Egg", grams: 50, kcal: 72, fat: 4.8 }]);
check("markdown, NZ label with two columns", "| Nutrition | Per serving (30 g) | Per 100 g |\n|---|---|---|\n| Energy | 480 kJ | 1600 kJ |\n| Protein | 3.0 g | 10.0 g |\n| Fat, total | 1.2 g | 4.0 g |\n| – saturated | 0.3 g | 1.0 g |\n| Carbohydrate | 21.0 g | 70.0 g |\n| – sugars | 6.0 g | 20.0 g |\n| Dietary fibre | 2.4 g | 8.0 g |\n| Sodium | 60 mg | 200 mg |",
  { serving: "30 g", grams: 30, kcal: 114.7, protein: 3, fat: 1.2, satfat: 0.3, carbs: 21, sugar: 6, fibre: 2.4, sodium: 60 });
check("per 100 ml only", "| Nutrition | Per 100 ml |\n|---|---|\n| Energy | 180 kJ (43 kcal) |\n| Protein | 0.7 g |\n| Carbohydrate | 10 g |\n| Fat | 0.2 g |", { serving: "100 ml", grams: 100, kcal: 43, carbs: 10 });
check("daily value column ignored", "| Nutrient | Amount | % Daily Value |\n|---|---|---|\n| Name | Granola bar | |\n| Serving size | 1 bar (40 g) | |\n| Calories | 190 kcal | 10% |\n| Total Fat | 7 g | 9% |\n| Total Carbohydrate | 29 g | 11% |\n| Protein | 3 g | 6% |\n| Salt | 0.5 g | |",
  { name: "Granola bar", serving: "1 bar (40 g)", grams: 40, kcal: 190, fat: 7, carbs: 29, protein: 3, sodium: 197 });
check("two foods side by side", "| Nutrient | Latte | Flat white |\n|---|---|---|\n| Calories | 190 | 120 |\n| Protein | 13 | 8 |\n| Carbs | 18 | 10 |\n| Fat | 7 | 6 |", [{ name: "Latte", kcal: 190, protein: 13 }, { name: "Flat white", kcal: 120, fat: 6 }]);
check("two energy rows", "| Nutrient | Amount |\n|---|---|\n| Energy | 870 kJ |\n| Energy | 208 kcal |\n| Protein | 20 g |", { kcal: 208, protein: 20 });
check("CSV after a sentence", 'Here is your table:\nname,brand,serving,grams,kcal,protein,carbs,fat\n"Soup, pumpkin",Pams,1 cup,250,145,3.1,22,4.8\nCrackers,,5 crackers,20,88,1.9,14.6,2.4',
  [{ name: "Soup, pumpkin", brand: "Pams", grams: 250, kcal: 145 }, { name: "Crackers", kcal: 88, fat: 2.4 }]);
check("tab separated from a spreadsheet", "Name\tServing\tkJ\tProtein\tCarbs\tFat\nPie\t1 pie\t1950\t16\t42\t26", { name: "Pie", serving: "1 pie", kcal: 466, protein: 16 });
check("app's own CSV comes back in", toCsv([["name", "brand", "serving", "grams", "kcal", "protein", "carbs", "fat", "fibre", "sugar", "satfat", "sodium"], ["Rice", "", "1 bowl", 150, 195, 4, 43, 0.4, null, null, null, 2]]), { name: "Rice", grams: 150, kcal: 195, sodium: 2 });

// plain text
check("lines with colons", "**Name:** Chicken wrap\n- Serving size: 1 wrap (220 g)\n- Calories: 480 kcal\n- Protein: 31 g\n- Carbohydrates: 44 g\n- Fat: 19 g\n- Sodium: 980 mg", { name: "Chicken wrap", serving: "1 wrap (220 g)", grams: 220, kcal: 480, protein: 31, carbs: 44, fat: 19, sodium: 980 });
check("label text without colons", "Greek salad\nCalories 210\nTotal Fat 17g\nTotal Carbohydrate 9g\nProtein 6g", { name: "Greek salad", kcal: 210, fat: 17, carbs: 9, protein: 6 });
check("one sentence", "Ham sandwich: 320 kcal, 18 g protein, 36 g carbs, 11 g fat", { kcal: 320, protein: 18, carbs: 36, fat: 11 });
check("several named foods", "Name: Sushi roll\nCalories: 255\nProtein: 9\nCarbs: 38\nFat: 7\n\nName: Edamame\nCalories: 120\nProtein: 11\nCarbs: 9\nFat: 5", [{ name: "Sushi roll", kcal: 255 }, { name: "Edamame", kcal: 120, protein: 11 }]);
check("macros only, energy worked out", "Name: Shake\nProtein: 30 g\nCarbs: 5 g\nFat: 2 g", { kcal: 158, estimated: true });
eq("chat with no nutrition", parseFoods("Sorry, I can't see a label in that photo."), []);
eq("prompt pasted back by mistake", parseFoods("Read the nutrition in this photo and reply with a table"), []);

// totals: servings and grams
const banana = basicFood(BASICS.find((b) => b[1] === "Banana"));
eq("banana per serving", [banana.kcal, banana.grams, banana.serving], [111.6, 115, "1 banana"]);
eq("2 bananas", Math.round(total([{ ...banana, amount: 2, unit: "serving" }]).kcal), 223);
eq("50 g of banana", Math.round(total([{ ...banana, amount: 50, unit: "g" }]).kcal), 49);
eq("missing values count as zero", total([{ kcal: 100, protein: null, amount: 1, unit: "serving" }]).protein, 0);
eq("show", [show(1234.4), show(3.44), show(0.25), show(null)], ["1,234", "3.4", "0.25", "–"]);

// search: starts-with first, then most recent; every word must match; accents ignored
const list = [{ name: "Peanut butter", used: 1 }, { name: "Butter chicken", used: 5 }, { name: "Butter", used: 9 }, { name: "Kūmara", brand: "" }];
eq("search order", search(list, "butter").map((f) => f.name), ["Butter", "Butter chicken", "Peanut butter"]);
eq("search accents", search(list, "kumara").map((f) => f.name), ["Kūmara"]);
eq("search all words", search(list, "but pea").map((f) => f.name), ["Peanut butter"]);
eq("csv formula guard", toCsv([["=SUM(A1)", -5]]), "\ufeff'=SUM(A1),-5");

check("spoons spelled out", "Name: Tahini\nServing: 2 tbsp (30 g)\nCalories: 180\nProtein: 5", { serving: "2 tablespoons (30 g)", kcal: 180 });
check("spoon weight from the AI", '{"foods":[{"name":"Cocoa, 1tsp","serving":"100 g","grams":100,"tablespoon":5,"kcal":228}]}', { name: "Cocoa, 1 teaspoon", spoon: 5 });
eq("no space, dots, capitals", vm.runInContext('["1 Tbsp.","3tsp","1/2 tsp","tbsp","0.5 tbsp","Tsponge"].map(spellSpoons)', ctx), ["1 tablespoon", "3 teaspoons", "1/2 teaspoon", "tablespoon", "0.5 tablespoon", "Tsponge"]);
eq("spoon sizes", vm.runInContext('[spoonOf({serving:"2 tbsp",grams:30}), spoonOf({serving:"1 teaspoon",grams:4}), spoonOf({serving:"250 ml",grams:250}), spoonOf({serving:"1 egg",grams:50})]', ctx), [15, 12, 15, 0]);

// Open Food Facts: values per 100 g become values per serving
const off = (p) => { const f = offFood({ code: "1", ...p }); return f && Object.fromEntries(["name", "brand", "serving", "grams", "liquid", "kcal", "protein", "fat", "sodium", "estimated"].filter((k) => f[k] != null).map((k) => [k, f[k]])); };
eq("no serving given: per 100 g", off({ product_name: "Nutella", brands: "Ferrero, Nutella", nutrition_data_per: "100g", nutriments: { "energy-kcal_100g": 539, proteins_100g: 6.3, fat_100g: 30.9, sodium_100g: 0.0428 } }), { name: "Nutella", brand: "Ferrero", serving: "100 g", grams: 100, kcal: 539, protein: 6.3, fat: 30.9, sodium: 43 });
eq("a serving in words is kept", off({ product_name: "Weet-Bix", serving_size: "2 biscuits (33 g)", serving_quantity: 33, nutriments: { "energy-kcal_100g": 354, proteins_100g: 12.4, fat_100g: 1.4 } }), { name: "Weet-Bix", brand: "", serving: "2 biscuits (33 g)", grams: 33, kcal: 116.8, protein: 4.09, fat: 0.46 });
eq("31.0g is written 31 g, and numbers may be text", off({ product_name: "Oats", serving_size: "31.0g", serving_quantity: "31", nutriments: { "energy-kcal_100g": "379", proteins_100g: "13", fat_100g: "6" } }), { name: "Oats", brand: "", serving: "31 g", grams: 31, kcal: 117.5, protein: 4.03, fat: 1.86 });
eq("drinks are in ml, energy from kJ", off({ product_name: "Oat milk", serving_size: "250 ml", serving_quantity: 250, serving_quantity_unit: "ml", nutriments: { "energy-kj_100g": 190, proteins_100g: 1, fat_100g: 1.5 } }), { name: "Oat milk", brand: "", serving: "250 ml", grams: 250, liquid: true, kcal: 113.5, protein: 2.5, fat: 3.75 });
eq("1 portion (100 ml) is just 100 ml", off({ product_name_en: "Oat drink", serving_size: "1 portion (100 ml)", serving_quantity: 100, serving_quantity_unit: "ml", nutrition_data_per: "100g", nutriments: { "energy-kcal_100g": 61, proteins_100g: 1.1, fat_100g: 3 } }), { name: "Oat drink", brand: "", serving: "100 ml", grams: 100, liquid: true, kcal: 61, protein: 1.1, fat: 3 });
eq("a serving in Japanese is kept", off({ product_name: "キットカット", serving_size: "1枚 (11.6 g)", serving_quantity: 11.6, nutriments: { "energy-kcal_100g": 530, proteins_100g: 7, fat_100g: 30 } }).serving, "1枚 (11.6 g)");
eq("tablespoons spelled out", off({ product_name: "Peanut butter", serving_size: "1 tbsp (15 g)", serving_quantity: 15, nutriments: { "energy-kcal_100g": 600, proteins_100g: 25, fat_100g: 50 } }).serving, "1 tablespoon (15 g)");
eq("kJ typed into the kcal box", off({ product_name: "Biscuit", nutriments: { "energy-kcal_100g": 2100, proteins_100g: 6, fat_100g: 24 } }).kcal, 501.9);
eq("no energy: worked out from the macros and marked", off({ product_name: "X", nutriments: { proteins_100g: 10, carbohydrates_100g: 10, fat_100g: 10 } }), { name: "X", brand: "", serving: "100 g", grams: 100, kcal: 170, protein: 10, fat: 10, estimated: true });
eq("no nutrition at all", offFood({ code: "1", product_name: "Mystery", nutriments: {} }), null);
eq("water really is 0", off({ product_name: "Water", nutriments: { "energy-kcal_100g": 0, proteins_100g: 0, fat_100g: 0 } }).kcal, 0);

// barcodes
eq("check digits", ["3017620422003", "4902102072618", "96385074", "036000291452", "3017620422004", "123", "", "30176204220"].map(goodBarcode), [true, true, true, true, false, false, false, false]);
eq("12 and 13 digits are the same product", [sameBarcode("036000291452", "0036000291452"), sameBarcode("1", ""), sameBarcode(undefined, undefined)], [true, false, false]);

// backups: anything odd in the file is left out
const good = { id: "f1", name: "Toast", serving: "1 slice", grams: 40, kcal: 95, protein: 3.4 };
const file = (more) => JSON.stringify({ app: "my-food-log", version: 1, saved: "2026-12-29T08:00:00.000Z", targets: {}, foods: [], folders: [], meals: [], days: [], ...more });
eq("a cut-off file", readBackup(file().slice(0, 40)), { error: "damaged" }); eq("not a backup", readBackup('{"app":"other"}'), { error: "other" }); eq("from a newer app", readBackup(file({ version: 2 })), { error: "newer" }); eq("plain words", readBackup("hello"), { error: "damaged" });
const odd = readBackup("My backup:\n" + file({ targets: { kcal: 2000, fat: "x" }, foods: [good, { ...good, id: "../x" }, { id: "f2" }, { ...good, id: "f3", kcal: "<img src=x>", secret: 1 }, null], days: [{ date: "2026-12-29", water: "9", entries: [{ ...good, id: "e1", slot: "brunch", amount: 2, unit: "cups" }, { ...good, id: "e2", amount: 0 }] }, { date: "soon" }] })).data;
eq("odd foods", odd.foods, [good, { id: "f3", name: "Toast", serving: "1 slice", grams: 40, protein: 3.4 }]); eq("odd targets", odd.targets, { kcal: 2000 });
eq("odd day", odd.days, [{ date: "2026-12-29", water: 9, entries: [{ id: "e1", slot: "snacks", amount: 2, unit: "serving", name: "Toast", serving: "1 slice", grams: 40, kcal: 95, protein: 3.4 }] }]);

// which model, whose key, and reading an answer
const pickModel = (kind, ids) => newest(ids, COMPANIES[kind].models);
eq("newest fitting model", [pickModel("openai", ["gpt-6.2-sol", "gpt-6-terra", "gpt-6.1-terra", "gpt-6.1-terra-healthcare", "gpt-image-2.6"]), pickModel("openai", ["gpt-9-sol", "gpt-10-sol"]), pickModel("anthropic", ["claude-haiku-4-5-20251001", "claude-haiku-5-5", "claude-opus-5-6"]), pickModel("anthropic", ["x"])], ["gpt-6.1-terra", "gpt-10-sol", "claude-haiku-5-5", ""]);
eq("whose key", ["sk-proj-abc", "sk-ant-api03-x", "sk-or-v1-x", "hello"].map(companyOf), ["openai", "anthropic", "openrouter", ""]);
eq("JSON with words around it", [jsonIn('Sure!\n```json\n{"a":1}\n```\nBye'), jsonIn('Here: {"a":[1]} ok'), jsonIn("[1,2]")], [{ a: 1 }, { a: [1] }, [1, 2]]);
eq("an answer without JSON", (() => { try { jsonIn("I can't read it"); } catch (e) { return e; } })(), { code: "invalid_json", text: "I can't read it" });

// restoring into a store. This little store keeps everything in memory
const memory = (start) => {
  const all = { foods: new Map(), folders: new Map(), meals: new Map(), days: new Map(), one: new Map() };
  const s = { list: async (n) => [...all[n].values()], allDays: async () => [...all.days.values()], one: async (n) => all.one.get(n) || {}, putMany: async (n, l) => { for (const d of l) all[n].set(d.id, d); }, putOne: async (n, d) => { all.one.set(n, d); }, remove: async (n, id) => { all[n].delete(id); } };
  return s.putMany("foods", start.foods || []).then(() => s.putMany("days", (start.days || []).map((d) => ({ id: d.date, ...d })))).then(() => s.putOne("targets", start.targets || {})).then(() => s);
};
(async () => {
  const entry = (id, name) => ({ id, slot: "lunch", amount: 1, unit: "serving", name, serving: "1", kcal: 100 });
  const mine = { targets: { kcal: 1700 }, foods: [{ ...good, kcal: 99 }, { id: "own", name: "Mine", serving: "1", kcal: 5 }], days: [{ date: "2026-12-28", water: 500, entries: [entry("a", "Rice")] }] };
  const theirs = readBackup(file({ targets: { kcal: 2000 }, foods: [good, { id: "f9", name: "TOAST", serving: "1 Slice", kcal: 1 }, { id: "new", name: "Egg", serving: "1 egg", kcal: 77 }], days: [{ date: "2026-12-28", water: 900, entries: [entry("a", "Changed"), entry("b", "Egg")] }, { date: "2026-12-27", water: 0, entries: [entry("c", "Old")] }] })).data;
  let s = await memory(mine);
  eq("adding says what it brought", await restoreBackup(s, theirs, false), { folders: 0, foods: 1, meals: 0, days: 2 });
  let now = await makeBackup(s);
  eq("adding keeps mine and fills the gaps", [now.targets.kcal, now.foods.map((f) => [f.id, f.kcal]), now.days.map((d) => [d.date, d.water, d.entries.map((e) => e.name)])], [1700, [["f1", 99], ["own", 5], ["new", 77]], [["2026-12-27", 0, ["Old"]], ["2026-12-28", 500, ["Rice", "Egg"]]]]);
  eq("adding it twice changes nothing", await restoreBackup(s, theirs, false), { folders: 0, foods: 0, meals: 0, days: 0 });
  const before = now;
  await restoreBackup(s, theirs, true);
  now = await makeBackup(s);
  eq("replacing matches the backup", [now.targets.kcal, now.foods.map((f) => f.id).sort(), now.days.map((d) => [d.date, d.water, d.entries.length])], [2000, ["f1", "f9", "new"], [["2026-12-27", 0, 1], ["2026-12-28", 900, 2]]]);
  await restoreBackup(s, before, true); // how Undo works
  now = await makeBackup(s);
  const plain = (b) => JSON.parse(JSON.stringify({ ...b, saved: "", foods: [...b.foods].sort((x, y) => x.id.localeCompare(y.id)) }));
  eq("and back again", plain(now), plain(before));
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
