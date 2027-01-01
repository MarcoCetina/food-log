// Checks everything that needs no screen: reading pasted text, adding up, Open Food Facts, barcodes, backups and AI replies.
// Run it from anywhere: node tests/logic_test.js
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const dir = process.argv[2] || __dirname + "/..";
const ctx = vm.createContext({ URL, URLSearchParams, TextEncoder, TextDecoder, btoa, atob });
vm.runInContext(["basics", "my-data", "foods", "share", "store", "online", "ai"].map((f) => fs.readFileSync(`${dir}/${f}.js`, "utf8")).join("\n") +
  "\nthis.api = {MY_DATA, ownData, ownNames, ownOrder, ownTargets, makeCode, readCode, SHARED, readAmount, withMine, stamp, lookAlikes, freshItem, triedOf, searchTried, parseFoods, tidyFood, num, total, exactly, carbsOf, asksFibre, caloriesFromMacros, search, basicFood, BASICS, WATER, waterIn, servingTimes, servingName, servings, toCsv, show, sameFood, gramsIn, offFood, goodBarcode, sameBarcode, tidyBackup, readBackup, restoreBackup, makeBackup, newest, jsonIn, companyOf, COMPANIES, weeksOf, mondayOf, scaledBy, round, KG_PER_LB, dayFrom};", ctx);
const { MY_DATA, ownData, ownNames, ownOrder, ownTargets, makeCode, readCode, SHARED, readAmount, withMine, stamp, lookAlikes, freshItem, triedOf, searchTried, sameFood, parseFoods, num, total, exactly, carbsOf, asksFibre, caloriesFromMacros, search, basicFood, BASICS, WATER, waterIn, servingTimes, servingName, toCsv, show, gramsIn, offFood, goodBarcode, sameBarcode, readBackup, restoreBackup, makeBackup, newest, jsonIn, companyOf, COMPANIES, weeksOf, mondayOf, scaledBy, round, KG_PER_LB, dayFrom } = ctx.api;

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
check("CSV after a sentence", 'Here is your table:\nname,brand,serving,grams,kcal,protein,carbs,fat\n"Soup, pumpkin",Acme,1 cup,250,145,3.1,22,4.8\nCrackers,,5 crackers,20,88,1.9,14.6,2.4',
  [{ name: "Soup, pumpkin", brand: "Acme", grams: 250, kcal: 145 }, { name: "Crackers", kcal: 88, fat: 2.4 }]);
check("tab separated from a spreadsheet", "Name\tServing\tkJ\tProtein\tCarbs\tFat\nPie\t1 pie\t1950\t16\t42\t26", { name: "Pie", serving: "1 pie", kcal: 466, protein: 16 });
check("app's own CSV comes back in", toCsv([["name", "brand", "serving", "grams", "kcal", "protein", "carbs", "fat", "fibre", "sugar", "satfat", "sodium"], ["Rice", "", "1 bowl", 150, 195, 4, 43, 0.4, null, null, null, 2]]), { name: "Rice", grams: 150, kcal: 195, sodium: 2 });

// plain text
check("lines with colons", "**Name:** Chicken wrap\n- Serving size: 1 wrap (220 g)\n- Calories: 480 kcal\n- Protein: 31 g\n- Carbohydrates: 44 g\n- Fat: 19 g\n- Sodium: 980 mg", { name: "Chicken wrap", serving: "1 wrap (220 g)", grams: 220, kcal: 480, protein: 31, carbs: 44, fat: 19, sodium: 980 });
check("label text without colons", "Greek salad\nCalories 210\nTotal Fat 17g\nTotal Carbohydrate 9g\nProtein 6g", { name: "Greek salad", kcal: 210, fat: 17, carbs: 9, protein: 6 });
check("one sentence", "Ham sandwich: 320 kcal, 18 g protein, 36 g carbs, 11 g fat", { kcal: 320, protein: 18, carbs: 36, fat: 11 });
check("several named foods", "Name: Sushi roll\nCalories: 255\nProtein: 9\nCarbs: 38\nFat: 7\n\nName: Edamame\nCalories: 120\nProtein: 11\nCarbs: 9\nFat: 5", [{ name: "Sushi roll", kcal: 255 }, { name: "Edamame", kcal: 120, protein: 11 }]);
check("macros only, calories are a suggestion", "Name: Shake\nProtein: 30 g\nCarbs: 5 g\nFat: 2 g", { kcal: null, suggested: 158 });
eq("chat with no nutrition", parseFoods("Sorry, I can't see a label in that photo."), []);
eq("prompt pasted back by mistake", parseFoods("Read the nutrition in this photo and reply with a table"), []);

// totals: servings and grams
const parsed = (text) => parseFoods(text)[0];
eq("a per 100 g heading in plain text", parsed("Oats\nServing size: 30 g\nPer 100 g\nCalories: 200\nProtein: 10 g").kcal, 60);
eq("scale kJ before converting, including a mixed-case mL heading", parsed('{"serving size (mL)":250,"per_100ml":{"energy_kj":190}}').kcal, 475 / 4.184);
for (const sep of [" | ", "\t", ","]) {
  const f = parsed(["Nutrition|Per 100 g", "Serving size|30 g", "Calories|200", "Protein (mg)|500", "Sodium (g)|0.1"].join("\n").replaceAll("|", sep));
  eq("scale the column exactly once and honour the units in headings " + sep, [f.grams, f.kcal, f.protein, f.sodium], [30, 60, 0.15, 30]);
}
const juice = parsed('{"name":"Juice","serving_size_ml":250,"per_100ml":{"calories":40,"sugar":8}}');
eq("millilitres stay liquid", [juice.serving, juice.liquid, juice.kcal, juice.sugar, ctx.api.servings({ ...juice, unit: "tbsp", amount: 2 })], ["250 ml", true, 100, 20, 0.12]);
eq("an exact decimal weight still opens in grams", vm.runInContext('isWeighed(tidyFood({grams:12.34,kcal:50}))', ctx), true);
const spread = parsed('{"name":"Spread","serving":"100 g","kcal":600,"tablespoon":15.55}');
eq("no rounding of spoon weights on import", [spread.spoon, show(total([{ ...spread, amount: 2, unit: "tbsp" }]).kcal)], [15.55, "186.6"]);
eq("spoon starting quantities use the spoon weight", ownData({ foods: [{ ...spread, id: "spread", opens: "2 teaspoons" }] }).foods[0].start, 2 * (15.55 / 3) / 100);
eq("keep all the digits on the label", parsed('{"grams":12.123456789,"kcal":20.123456789}').kcal, 20.123456789);
eq("a small number can come back from the form", num("2.5e-7"), 0.00000025);
eq("a change of serving size keeps half a calorie on the right side", vm.runInContext('show(total([freshItem({amount:1,unit:"serving",grams:50},{grams:115,kcal:111.55})]).kcal)', ctx), "48.5");
const banana = basicFood(BASICS.find((b) => b[1] === "Banana"));
eq("banana per serving", [banana.kcal, banana.grams, banana.serving], [111.55, 115, "1 banana"]);
eq("2 bananas", Math.round(total([{ ...banana, amount: 2, unit: "serving" }]).kcal), 223);
eq("50 g of banana", Math.round(total([{ ...banana, amount: 50, unit: "g" }]).kcal), 49);
eq("missing values count as zero", total([{ kcal: 100, protein: null, amount: 1, unit: "serving" }]).protein, 0);
eq("show", [show(1234.4), show(3.44), show(0.25), show(null)], ["1,234.4", "3.4", "0.3", "–"]);
eq("a half goes up, whatever the computer makes of it", [3 * 0.15, 0.6 * (2.5 / 30), 21 * (2.5 / 50), -0.01].map(show), ["0.5", "0.1", "1.1", "0"]);
{ // Every food in the app, counted and weighed, against sums worked out separately with whole numbers only (BigInt), which can't have that noise
  const { unitSize, foods } = vm.runInContext("({ unitSize, foods: [...MINE.foods, ...BASICS.map(basicFood)] })", ctx), nutrients = vm.runInContext("NUTRIENTS", ctx), wrong = [];
  const exact = (n) => { const [a, b = ""] = String(n).split("."); return [BigInt(a + b), 10n ** BigInt(b.length)]; }, times = (...parts) => parts.reduce(([a, b], [c, d]) => [a * c, b * d], [1n, 1n]);
  const { format } = new Intl.NumberFormat("en-NZ"), text = ([a, b]) => format(Number((20n * a + b) / (2n * b)) / 10);
  for (const f of foods) for (const unit of ["serving", ...(f.grams ? ["g"] : []), ...(unitSize(f, "tbsp") ? ["tbsp", "tsp"] : [])]) for (const amount of [0.33, 1, 2.5, 7.5, 37, 120]) {
    const sum = total([{ ...f, amount, unit }]), [g, per] = exact(f.grams || 1), size = unit === "serving" ? [1n, 1n] : times(unit === "g" ? [1n, 1n] : exact(unitSize(f, "tbsp")), [1n, unit === "tsp" ? 3n : 1n], [per, g]);
    for (const k of nutrients) { // the carbs are worked out here again, without the app's own sum
      const [c, d] = exact(f.carbs || 0), [x, y] = exact(f.fibreIn ? f.fibre : 0), value = k === "carbs" ? [c * y - x * d, d * y] : exact(f[k] || 0), want = times(value, exact(amount), size);
      if (show(sum[k]) !== text(want)) wrong.push(`${amount} ${unit} of ${f.name}, ${k}: ${show(sum[k])} instead of ${text(want)}`);
    }
  }
  eq("every food, in every amount and unit, comes to what separate sums say", wrong.slice(0, 10), []);
}

// what you see adds up: foods to a meal, meals to a category, categories to the day. Random days, always the same ones
{
  const foods = vm.runInContext("[...MINE.foods, ...BASICS.map(basicFood)]", ctx), nutrients = vm.runInContext("NUTRIENTS", ctx), off = [];
  let seed = 7, furthest = 0;
  const any = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; }, add = (list) => Number(list.reduce((a, b) => a + b, 0).toFixed(6));
  const tenth = vm.runInContext("(n) => round(n, 1)", ctx), written = (n) => Number(show(n).replace(/,/g, ""));
  for (let day = 0; day < 600; day++) {
    const seen = day < 25 ? written : tenth; // writing a number out is slow, so most days compare the number itself
    const eaten = Array.from({ length: 30 }, () => { const f = foods[any(foods.length)]; return { ...f, slot: any(7), ...(f.grams ? { amount: (1 + any(3000)) / 10, unit: "g" } : { amount: [0.25, 0.33, 1, 1.5, 3][any(5)], unit: "serving" }) }; });
    const all = total(eaten), slots = [...new Set(eaten.map((e) => e.slot))].map((s) => eaten.filter((e) => e.slot === s));
    const sums = slots.map((s) => ({ all: total(s), each: s.map((e) => total([e])) }));
    for (const k of nutrients) if (add(sums.map((s) => seen(s.all[k]))) !== seen(all[k]) || sums.some((s) => add(s.each.map((one) => seen(one[k]))) !== seen(s.all[k]))) off.push(`day ${day}, ${k}`);
    furthest = Math.max(furthest, Math.abs(all.kcal - eaten.reduce((sum, e) => sum + exactly(e).kcal, 0)));
  }
  eq("every total on the screen is the sum of what's under it", off.slice(0, 5), []);
  eq("and a day stays within 1 calorie of exact", furthest < 1, true);
}

// carbs never have the fibre in them, whatever kind of label they came from
const spreadLabel = { kcal: 190, protein: 1, carbs: 17, fat: 16, fibre: 16 };
eq("carbs without the fibre", [{ fibreIn: true }, { fibreIn: false }, {}, { fibreIn: true, fibre: null }, { fibreIn: true, fibre: 20 }, { fibreIn: true, carbs: null }].map((more) => carbsOf({ ...spreadLabel, ...more })), [1, 17, 17, 17, 17, null]);
eq("counted like that in an amount, and a day from before says what it said", [{ fibreIn: true }, {}].map((more) => total([{ ...spreadLabel, grams: 37, ...more, amount: 74, unit: "g" }]).carbs), [2, 34]);
eq("only asked when the fibre could be inside", [[17, 16], [2, 2], [1.4, 13.2], [5, 0], [5, null], [null, 3], [0, 0], [36, 5, 31], [14, 3, 12], [20, 5, 18]].map(([carbs, fibre, sugar]) => asksFibre({ carbs, fibre, sugar })), [true, true, false, false, false, false, false, true, true, false]);
eq("an answer that can't be true changes nothing", carbsOf({ carbs: 20, fibre: 5, sugar: 18, fibreIn: true }), 20);
eq("calories from macros count the fibre once", [{ fibreIn: true }, { fibreIn: false }, {}].map((more) => caloriesFromMacros({ ...spreadLabel, ...more })), [184, 248, 216]);
const kindOf = (text) => { const f = parseFoods(text)[0]; return f && [f.carbs, f.fibre, f.fibreIn ?? null]; };
eq("the label's own words say which kind it is", [
  "Name: Spread\nCalories 190\nTotal Fat 16g\nTotal Carbohydrate 17g\nDietary Fiber 16g\nProtein 1g", "Calories 190\nFat 16g\nCarbs 17g\nFiber 16g\nNet carbs 1g", "Calories 190\nNet carbs 1g\nFiber 0.5g\nFat 16g",
  "Energy 795 kJ\nProtein 1g\nCarbohydrate 17g\nDietary fibre 16g", "Calories: 190\nCarbohydrate: 17 g\nof which sugars: 1 g\nFibre: 16 g", "Calories 190\nCarbohydrate 17g\nFibre 16g\nProtein 1g", "Calories 76\nTotal Carbohydrate 1.4g\nFibre 13.2g",
].map(kindOf), [[17, 16, true], [17, 16, true], [1, 0.5, false], [17, 16, false], [17, 16, false], [17, 16, null], [1.4, 13.2, null]]);
eq("and a Japanese or a Mexican one", ["エネルギー 190kcal\nたんぱく質 1g\n脂質 16g\n炭水化物 17g\n食物繊維 16g\n食塩相当量 0.1g", "熱量：190kcal、蛋白質：1g、脂質：16g、糖質：1g、食物繊維：0.5g", "Contenido energético: 190 kcal\nProteínas: 1 g\nGrasas totales: 16 g\nHidratos de carbono disponibles: 17 g\nFibra dietética: 16 g"].map(kindOf), [[17, 16, true], [1, 0.5, false], [17, 16, false]]);
eq("all of a Japanese label is read", (({ kcal, protein, fat, sodium }) => [kcal, protein, fat, Math.round(sodium)])(parseFoods("エネルギー190kcal\nたんぱく質1.5g\n脂質16g\n炭水化物17g\n食塩相当量0.5g")[0]), [190, 1.5, 16, 197]);
eq("an AI can say it, or that it doesn't know", [true, false, null].map((fibre_in_carbs) => kindOf(JSON.stringify({ foods: [{ name: "Spread", kcal: 190, carbs: 17, fibre: 16, fibre_in_carbs }] }))[2]), [true, false, null]);
eq("USDA counts it in the carbs, so it's already off the everyday foods, and nobody is asked", BASICS.filter((row) => { const f = basicFood(row), [carbs, , fibre] = row.slice(6); return Math.abs(carbsOf(f) - ((carbs - (fibre || 0)) * f.grams) / 100) > 1e-9 || (fibre > 0 && f.fibreIn !== false); }).map((row) => row[1]), []);
const offCarbs = (plain, all, fiber = 10, sugars = 5) => { const f = offFood({ product_name: "Oats", serving_size: "50 g", serving_quantity: 50, nutriments: { "energy-kcal_100g": 360, proteins_100g: 12, fat_100g: 7, fiber_100g: fiber, sugars_100g: sugars, ...(plain == null ? {} : { carbohydrates_100g: plain }), ...(all == null ? {} : { "carbohydrates-total_100g": all }) } }); return [f.carbs, f.fibre, f.fibreIn ?? null, carbsOf(f)]; };
eq("Open Food Facts: the total with fibre answers it, or fills in for the plain number", [[60], [60, 60], [60, 70], [60, 71.5], [null, 60], [60, 90], [60, 375], [null, 375], [60, 60, 0]].map((c) => offCarbs(...c)),
  [[30, 5, null, 30], [30, 5, true, 25], [30, 5, false, 30], [30, 5, false, 30], [30, 5, true, 25], [30, 5, null, 30], [30, 5, null, 30], [null, 5, null, null], [30, 0, null, 30]]);
eq("Open Food Facts doesn't say, even in kJ", offFood({ product_name: "Oats", nutriments: { "energy-kj_100g": 1500, carbohydrates_100g: 60, fiber_100g: 10, proteins_100g: 12, fat_100g: 7 } }).fibreIn ?? null, null);

// exact: the amount never changes what a food is worth, however it was saved or counted
const cooked = (grams) => parseFoods(JSON.stringify({ name: "Kumara", serving: `${grams} g`, grams, kcal: 0.81 * grams, protein: 0.013 * grams, carbs: 0.203 * grams, fat: 0.002 * grams }))[0];
const close = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
eq("50 g is the same from any serving size", [1, 50, 75, 100, 275, 300, 350].filter((g) => { const t = exactly({ ...cooked(g), amount: 50, unit: "g" }); return !(close(t.kcal, 40.5) && close(t.protein, 0.65) && close(t.carbs, 10.15) && close(t.fat, 0.1)); }), []);
eq("grams and servings agree", close(exactly({ ...cooked(300), amount: 50, unit: "g" }).kcal, exactly({ ...cooked(300), amount: 50 / 300, unit: "serving" }).kcal), true);
eq("every starter food is exact for 1 to 500 g", BASICS.filter((row) => [1, 7, 50, 333, 500].some((g) => !close(exactly({ ...basicFood(row), amount: g, unit: "g" }).kcal, (row[4] * g) / 100))).map((row) => row[1]), []);
const plate = [1, 33, 50, 120, 286].flatMap((g) => [300, 75].map((s) => ({ ...cooked(s), amount: g, unit: "g" })));
eq("foods add up to the meal", close(plate.reduce((sum, e) => sum + total([e]).kcal, 0), total(plate).kcal) && close(plate.reduce((sum, e) => sum + exactly(e).kcal, 0), 0.81 * 980), true);
eq("a serving that is only a weight is weighed", vm.runInContext('[["300 g",300],["300 grams",300],["160 ml",160],["1,000 g",1000],["100 g",100],["1 bowl (300 g)",300],["2 biscuits",33],["30 g",33],["1 g scoop",1]].map(([serving, grams]) => isWeighed({serving, grams}))', ctx), [true, true, true, true, true, false, false, false, false]);

// my-data.js: every line is checked, so a slip never reaches the phone. The message says which food and what to fix
function wrongWith(f) {
  const bad = [], number = ["grams", "kcal", "protein", "carbs", "fat", "fibre", "sugar", "satfat", "sodium", "spoon"], text = ["id", "name", "brand", "shop", "serving", "barcode", "source", "odd", "opens", "at"];
  for (const [k, v] of Object.entries(f)) {
    if (number.includes(k)) { if (typeof v !== "number" || !Number.isFinite(v) || v < 0) bad.push(`${k} must be a number, 0 or more, without quotes`); }
    else if (text.includes(k)) { if (typeof v !== "string") bad.push(`${k} must be text in quotes`); }
    else if (k === "fibreIn") { if (typeof v !== "boolean") bad.push("fibreIn must be true or false, without quotes"); else if (v && !asksFibre(f)) bad.push("fibreIn can't be true: there's no fibre, or the carbs are too few to have it inside"); }
    else if (k !== "liquid" || v !== true) bad.push(`${k} isn't something a food has`);
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(f.id || "")) bad.push("id must be small letters, numbers and dashes");
  for (const k of ["name", "serving"]) if (!f[k]) bad.push(`${k} is missing`);
  if (f.kcal == null) bad.push("kcal is missing");
  if (/\b(tbsp|tsp)\b/i.test(f.serving)) bad.push("write teaspoon or tablespoon in full");
  if (gramsIn(f.serving) != null && gramsIn(f.serving) !== f.grams) bad.push(`grams must be ${gramsIn(f.serving)}, like the serving says`);
  if (f.at != null && !/^\d{4}-\d\d-\d\d$/.test(f.at)) bad.push("at must be a day, like \"2026-12-31\"");
  if (f.barcode && !goodBarcode(f.barcode)) bad.push("the barcode has a wrong digit");
  if (f.opens != null) {
    const unit = /^\d+(?:\.\d+)? (g|ml|servings?)$/.exec(f.opens)?.[1], size = f.liquid || /\bml\b/i.test(f.serving) ? "ml" : "g";
    if (!unit) bad.push("opens must look like \"40 g\", \"112 ml\" or \"1.5 servings\""); else if (!/^s/.test(unit) && (!f.grams || unit !== size)) bad.push(f.grams ? `opens must be in ${size} or servings` : "opens can only be in servings until grams is filled in");
  }
  if (asksFibre(f) && f.fibreIn == null) bad.push("say whether the fibre is inside the carbs: fibreIn true or false");
  if (f.sugar > f.carbs) bad.push("more sugar than carbs"); if (f.satfat > f.fat) bad.push("more saturated fat than fat");
  if (f.liquid !== true && !/\bml\b/i.test(f.serving) && (f.protein || 0) + (f.carbs || 0) + (f.fat || 0) > f.grams * 1.02) bad.push("the macros weigh more than the serving");
  if (!f.odd && [f.protein, f.carbs, f.fat].every((v) => v != null)) { // labels round, and some count no calories for fibre, hence a lowest and a highest
    const most = 4 * f.protein + 4 * f.carbs + 9 * f.fat + 2 * (f.fibre || 0), least = 4 * f.protein + 4 * Math.max(0, f.carbs - (f.fibre || 0)) + 9 * f.fat;
    if (f.kcal > most * 1.15 + 8 || f.kcal < least * 0.85 - 8) bad.push(`kcal is ${f.kcal}, but the macros come to about ${Math.round(most)}: check the label`);
  }
  return bad;
}
const { foods: MY_FOODS = [], folders: myFolders = [], meals: myMeals = [], order: myOrder = [], tried: myTried = [], targets: myTargets = {}, slots: mySlots = [], reasons: myReasons = [] } = MY_DATA;
eq("foods in my-data.js", MY_FOODS.flatMap((f) => wrongWith(f).map((why) => `${f.id || f.name}: ${why}`)), []);
eq("opens works in g, ml and servings", vm.runInContext('[["100 g", 100, "5 g"], ["15 ml", 15, "7.5 ml"], ["1 scoop", 32, "40 g"], ["1 scoop", 32, "1.5 servings"], ["1 scoop", 32, undefined], ["1 pie", undefined, "2 servings"]].map(([serving, grams, opens]) => { const f = ownFood({ id: "x", serving, grams, opens, kcal: grams || 100 }); return [total([{ ...f, amount: f.start || 1, unit: "serving" }]).kcal, f.startIn || ""]; })', ctx), [[5, ""], [7.5, ""], [40, "g"], [48, ""], [32, ""], [200, ""]]);
// Everything that's kept can be changed in the app, without an AI. Added a field? Put it on its screen too. Only what the app fills in by itself is listed here
const app = fs.readFileSync(__dirname + "/../app.js", "utf8"), code = (name) => { const from = app.indexOf(`function ${name}(`); return app.slice(from, app.indexOf("\n}\n", from)); };
eq("app.js has no slip that stops it from starting", (() => { try { new vm.Script(app); return ""; } catch (e) { return e.message; } })(), "");
// a finger that goes sideways: [what, px across, px down, ms, which finger]. Gives back what the row heard
const source = (name) => code(name) + "\n}";
function follow(ways, points, start) {
  const listening = {}, heard = [], page = { addEventListener: (name, run, { signal }) => (listening[name] ||= []).push((m) => signal.aborted || run(m)) };
  new Function("document", "notATap", `${source("sideways")}\nreturn sideways;`)(page, () => {})({ pointerId: 1, clientX: 200, clientY: 100 }, ways, { start, move: (by) => heard.push(by), end: (...how) => heard.push(how) });
  for (const [name, x, y, timeStamp, pointerId = 1] of points) for (const run of listening["pointer" + name] || []) run({ clientX: 200 + x, clientY: 100 + y, timeStamp, pointerId });
  return heard;
}
eq("a swipe follows every step of the finger, and hears its speed", follow("left", [["move", -5, 0, 0], ["move", -20, 2, 10], ["move", -60, 3, 26], ["up", -60, 3, 30], ["move", -90, 3, 40]]), [-20, -60, [-60, -2.5]]);
eq("a finger that rested first has no speed", follow("both", [["move", 20, 0, 0], ["move", 60, 0, 16], ["up", 60, 0, 300]]), [20, 60, [60, 0]]);
eq("scrolling, the other way and a row that's being chosen aren't swipes", [follow("left", [["move", -12, 30, 0], ["move", -80, 30, 16], ["up", -80, 30, 20]]), follow("left", [["move", 40, 0, 0], ["move", -80, 0, 16]]), follow("left", [["move", -40, 0, 0], ["up", -40, 0, 9]], () => false)], [[], [], []]);
eq("past the start it stays at home, and another finger changes nothing", follow("left", [["move", -30, 0, 0], ["move", 25, 0, 16], ["up", 0, 0, 20, 2], ["move", -120, 0, 200], ["up", -120, 0, 300]]), [-30, 0, -120, [-120, 0]]);
eq("a swipe the browser takes over goes home", [follow("left", [["move", -120, 0, 0], ["cancel", 0, 0, 5]]), follow("left", [["move", -120, 0, 0], ["down", 0, 0, 5], ["up", 0, 0, 9]])], [[-120, [0, 0]], [-120, [0, 0]]]);
const box = (form, start) => (k) => new RegExp(`\\b(text|number|codeBox)\\("${k}"|id="${start}-${k.toLowerCase()}"|name="${k}"`).test(form), kinds = vm.runInContext("FIELDS", ctx), copied = vm.runInContext("VALUES", ctx);
const SCREENS = {
  foods: { by: ["id", "used", "at", "over", "gone"], can: (k) => (k === "fibreIn" ? code("openForm").includes('kjHtml("f-in"') : box(code("openForm"), "f")(k === "liquid" ? "measure" : k)) }, // gone: Delete
  tried: { by: ["id", "food", "at", "over", "gone"], can: box(code("openTried"), "y") },
  targets: { by: ["over"], can: (k) => app.includes(`["${k}", "`) },
  slots: { by: ["id", "gone"], can: (k) => k === "name" && code("openNames").includes("data-name-at") }, // gone: the cross
  reasons: { by: ["id", "gone"], can: (k) => k === "name" && code("openNames").includes("data-name-at") },
  folders: { by: ["id", "over", "gone"], can: box(code("openFolderForm"), "d") },
  meals: { by: ["id", "used", "over", "gone"], can: box(code("openMeal"), "m") },
  days: { by: ["date"], can: (k) => app.includes(`id="${{ water: "w-ml", weight: "kg-box" }[k]}"`) },
  items: { by: ["food", ...copied], can: (k) => ({ amount: /id="amt"/, unit: /name="unit"/ })[k]?.test(code("openAmount")) }, // copied from the food, which can be changed
  entries: { by: ["id", "at", "food", "group", "groupName", ...copied], can: (k) => ({ amount: /id="amt"/, unit: /name="unit"/, slot: /id="a-slot"/ })[k]?.test(code("openAmount")) },
};
eq("everything that's kept can be changed in the app", Object.entries(kinds).flatMap(([kind, fields]) => Object.keys(fields).filter((k) => !SCREENS[kind]?.by.includes(k) && !SCREENS[kind]?.can(k)).map((k) => `${kind}: ${k}`)), []);
eq("my-data.js holds nothing the app can't change", MY_FOODS.flatMap((f) => Object.keys(f)).filter((k) => !["opens", "odd"].includes(k) && !(k in kinds.foods)), []); // opens is start and startIn; odd is only for the check above
// the rest of my-data.js: everything points at something that exists, and every value is one the app knows
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/, anyFood = (id) => MY_FOODS.some((f) => f.id === id) || id === WATER.id || BASICS.some((b) => "usda-" + b[0] === id), goodAmount = (food, text) => { const at = readAmount(text), f = at && ownData({ foods: MY_FOODS, meals: [{ id: "x", name: "x", items: [[food, text]] }] }).meals[0].items[0]; return !!f && Number.isFinite(total([f]).kcal) && (at.unit === "serving" || !!f.grams); };
const slips = [
  ...Object.keys(MY_DATA).filter((k) => !["foods", "folders", "meals", "order", "tried", "targets", "slots", "reasons"].includes(k)).map((k) => `${k} isn't one of the lists`),
  ...[["folders", myFolders], ["meals", myMeals], ["tried", myTried], ["slots", mySlots], ["reasons", myReasons]].flatMap(([kind, list]) => list.flatMap((o, i) => [
    ...(ID.test(o.id || "") ? [] : [`${kind}: the id "${o.id}" must be small letters, numbers and dashes`]), ...(o.name ? [] : [`${kind}: ${o.id} has no name`]), ...(list.some((x, j) => j < i && x.id === o.id) ? [`${kind}: ${o.id} is there twice`] : []),
    ...Object.keys(o).filter((k) => !(k in kinds[kind]) && k !== "items").map((k) => `${kind}: ${o.id} has ${k}, which the app doesn't know`)])),
  ...myFolders.filter((f) => f.parent && !myFolders.some((o) => o.id === f.parent)).map((f) => `folders: ${f.id} is inside a folder that isn't there`),
  ...myMeals.flatMap((m) => [...(m.folder && !myFolders.some((f) => f.id === m.folder) ? [`meals: ${m.id} is in a folder that isn't there`] : []), ...(m.items?.length ? [] : [`meals: ${m.id} has no foods`]),
    ...(m.items || []).flatMap(([id, amount]) => (!anyFood(id) ? [`meals: ${m.id} has a food that isn't there: ${id}`] : goodAmount(id, amount) ? [] : [`meals: ${m.id} has an amount the food can't be counted in: ${id}, ${amount}`]))]),
  ...myOrder.filter((id, i) => ![...myFolders, ...myMeals].some((o) => o.id === id) || myOrder.indexOf(id) !== i).map((id) => `order: ${id} isn't a folder or a meal, or is there twice`),
  ...myFolders.filter((f) => myMeals.some((m) => m.id === f.id)).map((f) => `folders: ${f.id} is also the id of a meal, and the order couldn't tell them apart`),
  ...myTried.flatMap((t) => [...(["no", "maybe", "yes"].includes(t.again) ? [] : [`tried: ${t.id}: again must be no, maybe or yes`]), ...(t.food && !anyFood(t.food) ? [`tried: ${t.id} is about a food that isn't there`] : []),
    ...(t.why || "").split(" ").filter((w) => w && !(myReasons.length ? myReasons : vm.runInContext("REASONS", ctx)).some((r) => r.id === w)).map((w) => `tried: ${t.id} has a reason that isn't there: ${w}`)]),
  ...Object.entries(myTargets).filter(([k, v]) => !(k in kinds.targets) || k === "over" || !(v > 0)).map(([k]) => `targets: ${k} must be a known target with a number`),
];
eq("the rest of my-data.js", slips, []);
eq("no id twice in my-data.js", MY_FOODS.map((f) => f.id).filter((id, i, all) => all.indexOf(id) !== i), []);
eq("no food twice in my-data.js", MY_FOODS.filter((f, i) => MY_FOODS.some((o, j) => j < i && sameFood(o, f))).map((f) => f.id), []);
const shake = { id: "shake", name: "Shake, Vanilla", serving: "1 scoop (30 g)", grams: 30, kcal: 110, protein: 25, carbs: 2, fat: 0.5 };
eq("the check finds slips", [{}, { kcal: 1100 }, { kcal: "110" }, { grams: 32 }, { fats: 1 }, { protein: 52 }, { serving: "1 tbsp" }, { id: "My Shake" }, { opens: "40 g" }, { opens: 40 }, { opens: "40" }, { opens: "40 ml" }, { opens: "2 servings", grams: undefined, serving: "1 scoop" }, { fibre: 1 }, { fibre: 1, fibreIn: true }, { fibre: 1, fibreIn: "yes" }, { fibre: 3 }, { fibreIn: true }].map((slip) => wrongWith(JSON.parse(JSON.stringify({ ...shake, ...slip }))).length > 0), [false, true, true, true, true, true, true, true, false, true, true, true, false, true, false, true, false, true]);

// your own foods on the phone: the latest change wins, wherever it was made
const project = { ...shake, id: "my-shake" }, later = { ...project, kcal: 120 }, shown = (saved, mine) => withMine("foods", saved, { mine: [mine] }).map((f) => [f.kcal, f.used ?? null]);
eq("shown before it's ever eaten", shown([], project), [[110, null]]);
eq("a new number in the project reaches a food you've eaten", shown([{ ...project, used: 5 }], later), [[120, 5]]);
eq("a change made in the app stays", shown([{ ...project, kcal: 99, used: 5, over: stamp("foods", project) }], project), [[99, 5]]);
eq("until the project changes again", shown([{ ...project, kcal: 99, used: 5, over: stamp("foods", project) }], later), [[120, 5]]);
eq("deleted stays deleted", shown([{ ...project, gone: true }], later), []);
// phones keep the stamps they made, so a food without a new detail must give the same one as before that detail existed
eq("what was changed in the app survives a new detail", [stamp("foods", project), stamp("foods", { ...project, fibreIn: false }) === stamp("foods", project)], ['["Shake, Vanilla",null,"1 scoop (30 g)",30,null,null,110,25,2,0.5,null,null,null,null,null,null,null,null,null]', false]);
// a barcode scanned in the app outlives a correction of the line, unless the line has its own
const CODE = "9400550619126", codes = (saved, mine) => withMine("foods", saved, { mine: [mine] }).map((f) => [f.kcal, f.barcode ?? null]);
eq("a scanned barcode stays when the line changes, for a food that was only linked and for one that was edited", [codes([{ ...project, barcode: CODE }], later), codes([{ ...project, kcal: 99, barcode: CODE, over: stamp("foods", project) }], later)], [[[120, CODE]], [[120, CODE]]]);
eq("the line's own barcode wins, until you scan another after it", [codes([{ ...project, barcode: CODE }], { ...later, barcode: "3017620422003" }), codes([{ ...project, barcode: CODE, over: stamp("foods", { ...project, barcode: "3017620422003" }) }], { ...project, barcode: "3017620422003" })], [[[120, "3017620422003"]], [[110, CODE]]]);
eq("one cleared by hand stays cleared", [codes([{ ...project, over: stamp("foods", project) }], project), codes([{ ...project, over: stamp("foods", { ...project, barcode: CODE }) }], { ...project, barcode: CODE })], [[[110, null]], [[110, null]]]);
eq("notes keep theirs too", withMine("tried", [{ id: "n", name: "Bar", barcode: CODE }], { mine: [{ id: "n", name: "Bar, Mint" }] }), [{ id: "n", name: "Bar, Mint", barcode: CODE }]);
// a product from the internet, and which of your foods it could be
const shelf = [["oat", "Oat Milk, Chocolate", "Acme"], ["cream", "Coconut Cream", "Borealis"], ["mayo", "Avocado Oil Mayonnaise", "Sir Whisk's"], ["gummies", "Ashwagandha Gummies, Zero Sugar", "Golly"], ["whey", "Whey Isolate, Chocolate", "Musketeer"], ["plain", "Chocolate Milk, Unsweetened", ""], ["toast", "Rye crisps"]].map(([id, name, brand]) => ({ id, name, brand })), looks = (name, brand, foods = shelf) => lookAlikes({ name, brand }, foods).map((f) => f.id);
eq("the same product under another name", [looks("Mayonnaise with avocado oil", "SIR WHISK'S")[0], looks("ASHWAGANDHA+ GUMMIES", "golly NUTRITION")[0], looks("Rye Crisp Original")[0]], ["mayo", "gummies", "toast"]);
eq("another alphabet, with the same maker", looks("Кокосовый крем", "Borealis"), ["cream"]);
eq("the maker's name inside the product's", looks("Acme chocolate oat", "")[0], "oat");
const unbranded = [{ id: "milk", name: "Milk" }, { id: "rice", name: "Rice" }, { id: "tea", name: "茶" }];
eq("a whole name counts even without a brand, however short or common", [" MILK ", "rice", "茶"].map((name) => looks(name, undefined, unbranded)), [["milk"], ["rice"], ["tea"]]);
eq("an exact name stays ahead of four partial matches", looks("Rye crisps", "", [...[1, 2, 3, 4].map((id) => ({ id, name: "Rye crisps with salt", used: id })), shelf.at(-1)])[0], "toast");
eq("a blank name is never an exact match", looks(" ", "", [{ id: "blank", name: "" }]), []);
eq("a stranger looks like nothing", [looks("Hazelnut spread", "Ferrero"), looks("Protein chocolate", "Company"), looks("", ""), looks(undefined, undefined), looks("Nutella", "Ferrero", [])], [[], [], [], [], []]);
eq("never more than 4, the last used first when they're equally likely", looks("Bar", "Acme", [1, 2, 3, 4, 5, 6].map((n) => ({ id: n, name: `Flavour ${n}`, brand: "Acme", used: n }))), [6, 5, 4, 3]);
eq("other foods aren't touched", withMine("foods", [{ id: "f1", name: "Toast", kcal: 95 }], { mine: [project] }).map((f) => f.id), ["f1", "my-shake"]);
// meals, notes, targets and categories from my-data.js follow the same rule
const from = (more = {}) => ownData({ foods: [shake], folders: [{ id: "gym", name: "Gym" }], meals: [{ id: "lunch", name: "Lunch", folder: "gym", items: [["shake", "45 g"], ["usda-1105314", "2 servings"]] }], tried: [{ id: "n1", name: "Bar", food: "shake", again: "no" }], ...more });
eq("a meal in the file finds its foods and folder", [from().meals[0].folder, from().meals[0].items.map((i) => [i.food, i.amount, i.unit, i.name]), from().tried[0].food], ["my-gym", [["my-shake", 45, "g", "Shake, Vanilla"], ["usda-1105314", 2, "serving", "Banana"]], "my-shake"]);
// an amount is written already worked out, so nobody has to do the sum
const times = (serving, n, grams) => servingTimes({ serving, grams }, n);
eq("a part of one, and more than one", [times("1 scoop", 0.25), times("1 scoop", 0.25, 30), times("1 scoop", 2), times("1 scoop", 1), times("1 large egg", 3, 50), times("1 egg white", 2)], ["0.25 scoop", "0.25 scoop (7.5 g)", "2 scoops", "1 scoop", "3 large eggs (150 g)", "2 egg whites"]);
eq("servings that are several already", [times("2 biscuits (33 g)", 1.5, 33), times("2 biscuits (33 g)", 0.5, 33), times("3 gummies", 2), times("3 gummies", 1 / 3), times("5 tomatoes", 0.2), times("2 cups", 0.5), times("5 drops", 2), times("150 mg", 2), times("1/2 cup", 2), times("1/2 cup", 4), times("2 cookies", 0.5)], ["3 biscuits (49.5 g)", "1 biscuit (16.5 g)", "6 gummies", "1 gummy", "1 tomato", "1 cup", "10 drops", "300 mg", "1 cup", "2 cups", "1 cookie"]);
eq("the right word is counted", [times("1 cup cooked", 2), times("1 slice of bread", 2), times("1 can, drained", 2), times("1 glass", 2), times("1 pouch", 2), times("2 pouches", 0.5), times("1 small peach", 2), times("100 g cooked", 0.5, 100)], ["2 cups cooked", "2 slices of bread", "2 cans, drained", "2 glasses", "2 pouches", "1 pouch", "2 small peaches", "50 g cooked"]);
eq("spoons keep their full name and their weight", [times("2 tablespoons", 0.5, 32), times("1 tablespoon", 3, 15), times("1 tbsp", 2, 15)], ["1 tablespoon (16 g)", "3 tablespoons (45 g)", "2 tablespoons (30 g)"]);
eq("one that can't be worked out safely stays as it is", [times("1 pack (2 bars)", 2), times("Small bowl", 2), times("1 scoop 30 g", 2, 30), times("1 cup (250 ml, 30 g)", 0.5)], ["2 × 1 pack (2 bars)", "2 × Small bowl", "2 × 1 scoop 30 g", "0.5 × 1 cup (250 ml, 30 g)"]);
eq("what to count in, beside the number", ["1 scoop", "2 biscuits", "Small bowl", "1 1/2 cups"].map((serving) => servingName({ serving })), ["scoop", "× 2 biscuits", "Small bowl", "× 1 1/2 cups"]);
eq("every serving in use can be worked out", [...ownData(MY_DATA).foods, ...BASICS.map(basicFood)].filter((f) => servingTimes(f, 2).includes("×")).map((f) => f.serving), []);
// water as a food counts in the day's water, however it was measured and wherever it came from
const drink = from({ meals: [{ id: "m", name: "M", items: [["water", "300 ml"], ["shake", "45 g"], ["water", "2 tablespoons"]] }] }).meals[0].items;
eq("a meal in the file can have water", [drink[0].food, drink[0].name, drink[0].unit, total(drink).kcal === total([drink[1]]).kcal], ["water", "Water", "g", true]);
eq("its ml count, exactly, and nothing else does", [waterIn(drink), waterIn([{ ...WATER, food: "water", amount: 1.5, unit: "serving" }]), waterIn([{ ...WATER, food: "water", amount: 333.3, unit: "g" }]), waterIn([]), waterIn([{ food: "usda-334194", name: "Tuna in water", serving: "1 can", grams: 107, kcal: 90, amount: 1, unit: "serving" }, { name: "Water", serving: "200 ml", grams: 200, kcal: 80, amount: 1, unit: "serving" }])], [330, 300, 333.3, 0, 0]);
eq("water in a shared meal still counts", waterIn(readCode(makeCode([{ food: WATER, amount: 250, unit: "g" }], "Lunch")).items.map((i) => ({ ...i.food, food: "someone-elses", amount: i.amount, unit: i.unit }))), 250);
eq("new numbers in a food don't undo your own version of a meal", stamp("meals", from().meals[0]) === stamp("meals", from({ foods: [{ ...shake, kcal: 999 }] }).meals[0]), true);
eq("targets: the latest change wins", [ownTargets({ kcal: 1 }, {}), ownTargets({ kcal: 1 }, { kcal: 2 }), ownTargets({ kcal: 1, over: '{"kcal":2}' }, { kcal: 2 }), ownTargets({ kcal: 1, over: '{"kcal":2}' }, { kcal: 3 })].map((t) => t.kcal), [1, 2, 1, 3]);
eq("the order of folders and meals: yours, until the file has a new one", [ownOrder({}, []), ownOrder({ list: ["b", "a"] }, []), ownOrder({}, ["my-a"]), ownOrder({ list: ["b", "my-a"], over: '["my-a"]' }, ["my-a"]), ownOrder({ list: ["b", "my-a"], over: '["my-a"]' }, ["my-c", "my-a"])], [[], ["b", "a"], ["my-a"], ["b", "my-a"], ["my-c", "my-a", "b"]]);
const made = "0a1b2c3d-1111-4222-8333-444455556666", moved = from({ meals: [{ id: made, name: "Supper", folder: "gym", items: [["shake", "1 serving"]] }], order: [made] });
eq("a meal made in the app and then put in the file is there once", [withMine("meals", [{ id: made, name: "Supper", items: [], used: 5 }], { mine: moved.meals }).map((m) => [m.id, m.items.length, m.used]), moved.order], [[[made, 1, 5]], [made]]);
eq("the file's order finds its folders and meals", from({ order: ["lunch", "gym"] }).order, ["my-lunch", "my-gym"]);
eq("categories left out of the file are only hidden", ownNames({}, [{ id: "breakfast", name: "Breakfast" }, { id: "snacks", name: "Snacks" }], [{ id: "breakfast", name: "Early" }]), [{ id: "breakfast", name: "Early" }, { id: "snacks", name: "Snacks", gone: true }]);
eq("and the ones made in the app stay", ownNames({ list: [{ id: "x1", name: "Supper" }, { id: "x2", name: "early" }] }, [], [{ id: "breakfast", name: "Early" }]).map((s) => [s.id, !!s.gone]), [["breakfast", false], ["x1", false], ["x2", true]]);

// your weight: the average of each week, beside what you ate in it
eq("a week starts on Monday, also around New Year", ["2026-12-27", "2026-12-28", "2027-01-03", "2027-01-04", "2024-02-29"].map(mondayOf), ["2026-12-21", "2026-12-28", "2026-12-28", "2027-01-04", "2024-02-26"]);
const on = (date, weight, ...eaten) => ({ date, water: 0, ...(weight ? { weight } : {}), entries: eaten.map((kcal) => ({ name: "Plate", serving: "1", amount: 1, unit: "serving", kcal })) });
const weighed = [on("2026-12-07", 83), on("2026-12-15", 0, 2000), on("2026-12-21", 82, 0), on("2026-12-27", 81.5, 1000, 500), on("2026-12-28", 0), on("2026-12-29", 0, 1800), on("2026-12-31", 80.8, 1700.5), on("2027-01-01", 80.2, 900)];
eq("the newest week first, one without a weight left out. Today's food doesn't count yet, and a day without food never does", weeksOf(weighed, "2027-01-01"), [{ from: "2026-12-28", weight: 80.5, kcal: 1750.25 }, { from: "2026-12-21", weight: 81.75, kcal: 1500 }, { from: "2026-12-07", weight: 83, kcal: null }]);
eq("in any order, and only as many as it's asked for", [weeksOf([...weighed].reverse(), "2027-01-01", 2).map((w) => w.from), weeksOf([], "2027-01-01"), weeksOf([on("2027-01-01", 0, 900)], "2027-01-01")], [["2026-12-28", "2026-12-21"], [], []]);
eq("every weight in lb comes back as it was typed, to 2 decimals", [...Array(8400)].map((_, i) => round(44.1 + i / 10, 1)).concat([150.25, 177.35, 199.99]).filter((lb) => round(scaledBy(lb, KG_PER_LB) / KG_PER_LB, 2) !== lb), []);

// share codes: exact, tell when they're damaged, and trust nothing
const whole = { name: "Kūmara 🍠, steamed", brand: "Acme", shop: "Corner & Co", serving: "1 bowl (300 g)", grams: 300, liquid: true, spoon: 14.5, kcal: 202.54321, protein: 0.013, carbs: 60.9, fat: 0, fibre: 6, sugar: 15.05, satfat: 0.1, sodium: 77, barcode: "9400550619126", start: 1 / 3, startIn: "g", fibreIn: true };
const one = makeCode([{ food: whole, amount: 1, unit: "serving" }]);
eq("a food comes back exactly as it was", readCode(one), { meal: "", items: [{ food: whole, amount: 1, unit: "serving" }] });
eq("fibre that isn't in the carbs comes back too", readCode(makeCode([{ food: { ...whole, fibreIn: false }, amount: 1, unit: "serving" }])).items[0].food.fibreIn, false);
eq("every field that can be shared is in that check", SHARED.filter((k) => !(k in whole)), []);
eq("a code survives a message around it", [`Try this: ${one}. Yum`, `https://x.github.io/log/#${one}`, `(${one})`, `"${one}",`].map((t) => readCode(t)?.items?.[0].food.kcal), [202.54321, 202.54321, 202.54321, 202.54321]);
eq("damaged, newer or no code at all", [one.slice(0, -1), one.slice(0, 30), one.replace("FL1-R", "FL1-S"), "FL2-abcdefghijklmnop1234", "FL1", "just text", ""].map((t) => readCode(t)?.error ?? null), ["damaged", "damaged", "damaged", "newer", null, null, null]);
eq("a meal keeps its amounts", (({ meal, items }) => [meal, items.map((i) => [i.food.name, i.amount, i.unit])])(readCode(makeCode([{ food: whole, amount: 50, unit: "g" }, { food: { name: "Egg", serving: "1 egg", kcal: 74 }, amount: 2, unit: "serving" }], "Brunch"))), ["Brunch", [[whole.name, 50, "g"], ["Egg", 2, "serving"]]]);
eq("a hostile code is cleaned", (({ food, amount, unit }) => [food, amount, unit])(readCode(makeCode([{ food: { ...whole, name: "x".repeat(500), kcal: 5, protein: -3, fat: "1e999", sodium: "<img>", barcode: "a1<2", startIn: "zz", liquid: "x", serving: "" }, amount: -5, unit: "evil" }], "M")).items[0]),
  [{ name: "x".repeat(120), brand: "Acme", shop: "Corner & Co", grams: 300, spoon: 14.5, kcal: 5, carbs: 60.9, fibre: 6, sugar: 15.05, satfat: 0.1, barcode: "12", start: 1 / 3, serving: "1 serving", fibreIn: true }, 1, "serving"]);
eq("codes people already have keep working", readCode("FL1-RgpPYXRzCQkJNDAgZwk0MAkJCTE1MC41CTUh495")?.items[0].food, { name: "Oats", serving: "40 g", grams: 40, kcal: 150.5, protein: 5 });

// saved meals follow their foods
const inMeal = (item, food) => { const now = freshItem({ food: "my-shake", ...project, ...item }, food); return [now.amount, now.unit, Math.round(total([now]).kcal * 10) / 10]; };
eq("a meal gets the new number", inMeal({ amount: 2, unit: "serving" }, later), [2, "serving", 240]);
eq("and keeps the weight when the serving changes", inMeal({ amount: 2, unit: "serving" }, { ...project, serving: "15 g", grams: 15, kcal: 55 }), [4, "serving", 220]);
eq("weighed amounts stay as they are", inMeal({ amount: 45, unit: "g" }, later), [45, "g", 180]);
eq("a meal keeps its own copy when the two can't be compared", [inMeal({ amount: 2, unit: "serving" }, { ...later, grams: null, serving: "1 bottle" }), inMeal({ amount: 45, unit: "g" }, { ...later, grams: null }), inMeal({ amount: 1, unit: "serving" }, undefined)], [[2, "serving", 220], [45, "g", 165], [1, "serving", 110]]);

// products you've tried
const notes = [{ id: "t1", name: "Whey100, Vanilla", brand: "Acme", again: "no", why: "bloated gassy", at: "2026-01-01" }, { id: "t2", name: "Protein bar", shop: "MegaMart", barcode: "3017620422003", again: "yes", note: "Great after the gym", at: "2026-02-01" }];
eq("search in notes", ["acme vanilla", "bloated", "megamart", "gym", "don't buy", "chocolate", ""].map((q) => searchTried(notes, q).map((t) => t.id)), [["t1"], ["t1"], ["t2"], ["t2"], ["t1"], [], ["t2", "t1"]]);
eq("a note belongs to one flavour", [triedOf(notes, { name: "whey100, vanilla", brand: "ACME" })?.id, triedOf(notes, { name: "Whey100, Chocolate", brand: "Acme" }), triedOf(notes, { name: "Anything", barcode: "3017620422003" })?.id].map((x) => x ?? null), ["t1", null, "t2"]);

// search: starts-with first, then most recent; every word must match; accents ignored
const list = [{ name: "Peanut butter", used: 1 }, { name: "Butter chicken", used: 5 }, { name: "Butter", used: 9 }, { name: "Kūmara", brand: "" }];
eq("search order", search(list, "butter").map((f) => f.name), ["Butter", "Butter chicken", "Peanut butter"]);
eq("search accents", search(list, "kumara").map((f) => f.name), ["Kūmara"]);
eq("search all words", search(list, "but pea").map((f) => f.name), ["Peanut butter"]);
eq("search by shop", search([{ name: "Strawberries", shop: "CornerShop" }, { name: "Beef sirloin", shop: "MegaMart" }], "megamart").map((f) => f.name), ["Beef sirloin"]);
const berry = (shop) => ({ name: "Strawberries", brand: "", serving: "50 g", shop });
eq("the same food from two shops is two foods", [sameFood(berry("CornerShop"), berry("cornershop ")), sameFood(berry("CornerShop"), berry()), sameFood(berry("CornerShop"), berry("MegaMart"))], [true, true, false]);
eq("csv formula guard", toCsv([["=SUM(A1)", -5]]), "\ufeff'=SUM(A1),-5");

check("spoons spelled out", "Name: Tahini\nServing: 2 tbsp (30 g)\nCalories: 180\nProtein: 5", { serving: "2 tablespoons (30 g)", kcal: 180 });
check("spoon weight from the AI", '{"foods":[{"name":"Cocoa, 1tsp","serving":"100 g","grams":100,"tablespoon":5,"kcal":228}]}', { name: "Cocoa, 1 teaspoon", spoon: 5 });
eq("no space, dots, capitals", vm.runInContext('["1 Tbsp.","3tsp","1/2 tsp","tbsp","0.5 tbsp","Tsponge"].map(spellSpoons)', ctx), ["1 tablespoon", "3 teaspoons", "1/2 teaspoon", "tablespoon", "0.5 tablespoon", "Tsponge"]);
eq("spoon sizes", vm.runInContext('[spoonOf({serving:"2 tbsp",grams:30}), spoonOf({serving:"1 teaspoon",grams:4}), spoonOf({serving:"250 ml",grams:250}), spoonOf({serving:"1 egg",grams:50})]', ctx), [15, 12, 15, 0]);

// Open Food Facts: values per 100 g become values per serving
const off = (p) => { const f = offFood({ code: "1", ...p }); return f && Object.fromEntries(["name", "brand", "serving", "grams", "liquid", "kcal", "protein", "fat", "sodium", "estimated", "suggested"].filter((k) => f[k] != null).map((k) => [k, f[k]])); };
eq("no serving given: per 100 g", off({ product_name: "Nutella", brands: "Ferrero, Nutella", nutrition_data_per: "100g", nutriments: { "energy-kcal_100g": 539, proteins_100g: 6.3, fat_100g: 30.9, sodium_100g: 0.0428 } }), { name: "Nutella", brand: "Ferrero", serving: "100 g", grams: 100, kcal: 539, protein: 6.3, fat: 30.9, sodium: 42.8 });
eq("a serving in words is kept", off({ product_name: "Weet-Bix", serving_size: "2 biscuits (33 g)", serving_quantity: 33, nutriments: { "energy-kcal_100g": 354, proteins_100g: 12.4, fat_100g: 1.4 } }), { name: "Weet-Bix", brand: "", serving: "2 biscuits (33 g)", grams: 33, kcal: 116.82, protein: 4.092, fat: 0.462 });
eq("31.0g is written 31 g, and numbers may be text", off({ product_name: "Oats", serving_size: "31.0g", serving_quantity: "31", nutriments: { "energy-kcal_100g": "379", proteins_100g: "13", fat_100g: "6" } }), { name: "Oats", brand: "", serving: "31 g", grams: 31, kcal: 117.49, protein: 4.03, fat: 1.86 });
eq("drinks are in ml, energy from kJ", off({ product_name: "Oat milk", serving_size: "250 ml", serving_quantity: 250, serving_quantity_unit: "ml", nutriments: { "energy-kj_100g": 190, proteins_100g: 1, fat_100g: 1.5 } }), { name: "Oat milk", brand: "", serving: "250 ml", grams: 250, liquid: true, kcal: 475 / 4.184, protein: 2.5, fat: 3.75 });
eq("1 portion (100 ml) is just 100 ml", off({ product_name_en: "Oat drink", serving_size: "1 portion (100 ml)", serving_quantity: 100, serving_quantity_unit: "ml", nutrition_data_per: "100g", nutriments: { "energy-kcal_100g": 61, proteins_100g: 1.1, fat_100g: 3 } }), { name: "Oat drink", brand: "", serving: "100 ml", grams: 100, liquid: true, kcal: 61, protein: 1.1, fat: 3 });
eq("a serving in Japanese is kept", off({ product_name: "キットカット", serving_size: "1枚 (11.6 g)", serving_quantity: 11.6, nutriments: { "energy-kcal_100g": 530, proteins_100g: 7, fat_100g: 30 } }).serving, "1枚 (11.6 g)");
eq("tablespoons spelled out", off({ product_name: "Peanut butter", serving_size: "1 tbsp (15 g)", serving_quantity: 15, nutriments: { "energy-kcal_100g": 600, proteins_100g: 25, fat_100g: 50 } }).serving, "1 tablespoon (15 g)");
eq("kJ typed into the kcal box", off({ product_name: "Biscuit", nutriments: { "energy-kcal_100g": 2100, proteins_100g: 6, fat_100g: 24 } }).kcal, 2100 / 4.184);
eq("missing calories need confirmation", off({ product_name: "X", nutriments: { proteins_100g: 10, carbohydrates_100g: 10, fat_100g: 10 } }), { name: "X", brand: "", serving: "100 g", grams: 100, protein: 10, fat: 10, suggested: 170 });
eq("no nutrition at all", offFood({ code: "1", product_name: "Mystery", nutriments: {} }), null);
eq("an online drink with a written size and zero kJ", off({ product_name: "Water", serving_size: "250ml", nutriments: { "energy-kj_100g": 0 } }), { name: "Water", brand: "", serving: "250 ml", grams: 250, liquid: true, kcal: 0 });
eq("water really is 0", off({ product_name: "Water", nutriments: { "energy-kcal_100g": 0, proteins_100g: 0, fat_100g: 0 } }).kcal, 0);

// barcodes
eq("check digits", ["3017620422003", "4902102072618", "96385074", "036000291452", "3017620422004", "123", "", "30176204220"].map(goodBarcode), [true, true, true, true, false, false, false, false]);
eq("12 and 13 digits are the same product", [sameBarcode("036000291452", "0036000291452"), sameBarcode("1", ""), sameBarcode(undefined, undefined)], [true, false, false]);

// backups: anything odd in the file is left out
const good = { id: "f1", name: "Toast", serving: "1 slice", grams: 40, kcal: 95, protein: 3.4, shop: "CornerShop" };
const file = (more) => JSON.stringify({ app: "my-food-log", version: 1, saved: "2026-12-29T08:00:00.000Z", targets: {}, foods: [], folders: [], meals: [], days: [], ...more });
eq("a cut-off file", readBackup(file().slice(0, 40)), { error: "damaged" }); eq("not a backup", readBackup('{"app":"other"}'), { error: "other" }); eq("from a newer app", readBackup(file({ version: 2 })), { error: "newer" }); eq("plain words", readBackup("hello"), { error: "damaged" });
const odd = readBackup("My backup:\n" + file({ targets: { kcal: 2000, fat: "x" }, foods: [good, { ...good, id: "../x" }, { id: "f2" }, { ...good, id: "f3", kcal: "<img src=x>", secret: 1 }, null], days: [{ date: "2026-12-29", water: "9", entries: [{ ...good, id: "e1", slot: "brunch", amount: 2, unit: "cups" }, { ...good, id: "e2", amount: 0 }] }, { date: "soon" }] })).data;
eq("odd foods", odd.foods, [good, { id: "f3", name: "Toast", serving: "1 slice", grams: 40, protein: 3.4, shop: "CornerShop" }]); eq("odd targets", odd.targets, { kcal: 2000 });
eq("odd day", odd.days, [{ date: "2026-12-29", water: 9, entries: [{ id: "e1", slot: "snacks", amount: 2, unit: "serving", name: "Toast", serving: "1 slice", grams: 40, kcal: 95, protein: 3.4 }] }]);
eq("your weight is in a backup, and a strange one isn't", readBackup(file({ days: [[80.512645675], ["81"], [-4], [0], [null], []].map(([weight], i) => ({ date: `2026-12-0${i + 1}`, water: 0, weight, entries: [] })) })).data.days.map((d) => d.weight ?? "none"), [80.512645675, "none", "none", "none", "none", "none"]);
eq("a day without a weight says nothing about it", [Object.keys(readBackup(file({ days: [{ date: "2026-12-01", water: 0, entries: [] }] })).data.days[0]), dayFrom(undefined), dayFrom({ date: "2026-12-01", water: 200, weight: 80, entries: [] })], [["date", "water", "entries"], { entries: [], water: 0 }, { entries: [], water: 200, weight: 80 }]);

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
  await s.putOne("tried", { list: [{ ...notes[0] }] });
  eq("a backup without notes leaves yours alone", [await restoreBackup(s, theirs, false), (await s.one("tried")).list.length], [{ folders: 0, foods: 0, meals: 0, days: 0 }, 1]);
  const noted = readBackup(file({ tried: [...notes, { id: "t3", name: "Bar", again: "<b>", why: 5 }, { id: "t4" }] })).data;
  eq("odd notes", noted.tried[2], { id: "t3", name: "Bar", again: "maybe" });
  eq("notes are added once", [(await restoreBackup(s, noted, false)).tried, (await restoreBackup(s, noted, false)).tried, (await makeBackup(s)).tried.map((t) => t.id)], [2, 0, ["t1", "t2", "t3"]]);
  // your own eating categories travel with the backup
  const snack = { id: "c1", name: "Protein snack" }, base = [{ id: "breakfast", name: "Morning" }, { id: "lunch", name: "Lunch" }], ate = (slot, id) => ({ id, slot, amount: 1, unit: "serving", name: "Bar", serving: "1", kcal: 100 });
  const theirSlots = readBackup(file({ slots: [...base, snack], days: [{ date: "2026-12-20", water: 0, entries: [ate("c1", "x1"), ate("nowhere", "x2")] }] })).data;
  eq("an entry keeps its own category", theirSlots.days[0].entries.map((e) => e.slot), ["c1", "snacks"]);
  let p = await memory({}); await restoreBackup(p, theirSlots, false); eq("a new phone gets them all", (await p.one("slots")).list, [...base, snack]);
  p = await memory({}); await p.putOne("slots", { list: [...base, { id: "own", name: "protein SNACK" }] }); await restoreBackup(p, theirSlots, false);
  eq("one with the same name becomes yours", [(await p.one("slots")).list.map((s) => s.id), (await p.allDays())[0].entries[0].slot], [["breakfast", "lunch", "own"], "own"]);
  await restoreBackup(p, theirs, false); eq("an older backup leaves them alone", (await p.one("slots")).list.length, 3);
  p = await memory({}); await p.putOne("reasons", { list: [{ id: "mine", name: "too sweet" }] }); await restoreBackup(p, readBackup(file({ reasons: [{ id: "r9", name: "Too sweet" }, { id: "r8", name: "Dry" }], tried: [{ id: "t9", name: "Cake", why: "r9 r8" }] })).data, false);
  eq("reasons travel too", [(await p.one("reasons")).list.map((r) => r.id), (await p.one("tried")).list[0].why], [["mine", "r8"], "mine r8"]);
  p = await memory({}); const plainPhone = await makeBackup(p); await restoreBackup(p, theirSlots, true); await restoreBackup(p, plainPhone, true); eq("and Undo goes back to the usual four", (await p.one("slots")).list, []);
  const theirOrder = readBackup(file({ order: ["m2", "f1", "m2", "<b>", 5] })).data;
  const added = (list) => list.filter((id) => !ownData(MY_DATA).order.includes(id)); // whatever my-data.js holds
  p = await memory({}); await restoreBackup(p, theirOrder, false); eq("the order of folders and meals comes along, cleaned", added((await p.one("order")).list), ["m2", "f1"]);
  await p.putOne("order", { list: ["f1", "m9"] }); await restoreBackup(p, theirOrder, false); eq("yours comes first when adding", added((await p.one("order")).list), ["f1", "m9", "m2"]);
  await restoreBackup(p, theirs, true); eq("a backup from before there was an order leaves yours alone", added((await makeBackup(p)).order), ["f1", "m9", "m2"]);
  await restoreBackup(p, theirOrder, true); eq("replacing takes theirs", (await makeBackup(p)).order, ["m2", "f1"]);
  eq("adding it twice changes nothing", await restoreBackup(s, theirs, false), { folders: 0, foods: 0, meals: 0, days: 0 });
  const before = now;
  await restoreBackup(s, theirs, true);
  now = await makeBackup(s);
  eq("replacing matches the backup", [now.targets.kcal, now.foods.map((f) => f.id).sort(), now.days.map((d) => [d.date, d.water, d.entries.length])], [2000, ["f1", "f9", "new"], [["2026-12-27", 0, 1], ["2026-12-28", 900, 2]]]);
  await restoreBackup(s, before, true); // how Undo works
  now = await makeBackup(s);
  const plain = (b) => JSON.parse(JSON.stringify({ ...b, saved: "", foods: [...b.foods].sort((x, y) => x.id.localeCompare(y.id)) }));
  eq("and back again", plain(now), plain(before));

  // a weight travels with its day: yours stays when adding, a missing one is filled in, and replacing takes theirs
  const scales = (b) => [...b.days].map((d) => [d.date, d.weight ?? 0, d.water, d.entries.length]), withWeight = { days: [{ date: "2026-12-01", water: 200, weight: 80, entries: [entry("a", "Rice")] }, { date: "2026-12-02", water: 0, entries: [entry("b", "Rice")] }, { date: "2026-12-03", water: 300, weight: 79, entries: [] }] };
  const theirWeights = readBackup(file({ days: [{ date: "2026-12-01", water: 0, weight: 90, entries: [] }, { date: "2026-12-02", water: 0, weight: 91, entries: [] }, { date: "2026-12-03", water: 0, entries: [entry("c", "Egg")] }, { date: "2026-12-04", water: 0, weight: 92, entries: [] }] })).data;
  p = await memory(withWeight); const beforeWeights = await makeBackup(p), brought = await restoreBackup(p, theirWeights, false);
  eq("adding keeps your weight and your food, and fills in what's missing", [brought.days, scales(await makeBackup(p))], [3, [["2026-12-01", 80, 200, 1], ["2026-12-02", 91, 0, 1], ["2026-12-03", 79, 300, 1], ["2026-12-04", 92, 0, 0]]]);
  eq("adding it again changes nothing", (await restoreBackup(p, theirWeights, false)).days, 0);
  await restoreBackup(p, theirWeights, true); eq("replacing takes their weights", scales(await makeBackup(p)), scales(theirWeights));
  await restoreBackup(p, beforeWeights, true); eq("and Undo brings yours back", scales(await makeBackup(p)), scales(beforeWeights));

  // swiping two foods off and Undo straight after, on a phone that's slow to save and hasn't told the screen about any of it yet
  const swiping = (works) => {
    const kept = {}, messages = [], coming = new Map(), date = "2026-12-28", S = { date, day: { date, water: 0, sure: true, entries: ["a", "b", "c", "d"].map((id) => entry(id, id)) } };
    S.store = { put: (kind, id, doc) => new Promise((done, no) => setTimeout(() => (works() ? done((kept.ids = (kept.doc = doc).entries.map((e) => e.id))) : no(new Error("full"))), 4)) };
    const [drop, change] = new Function("S", "toast", "coming", "going", "draw", "$", "SAVE_ERRORS", "SAVE_FAILED", "freeze", "drop", "dayFrom", `const queue = {}; async ${source("save")}\n${source("changeDay")}\n${source("dropEntries")}\nreturn [dropEntries, changeDay];`)(S, (text, label, undo) => messages.push([text, undo]), coming, new Map(), () => {}, () => null, {}, "not saved", () => {}, () => {}, dayFrom);
    return { S, kept, messages, coming, change: (how) => change(date, how), off: (id) => drop(date, S.day.entries.filter((e) => e.id === id), id, -1), ids: () => S.day.entries.map((e) => e.id) };
  };
  let day = swiping(() => true), first = day.off("b"), second = day.off("c");
  await day.messages[1][1]();
  eq("two quick swipes and Undo: only the last is back, once and in its place", [await first, await second, day.kept.ids, day.ids(), day.coming.get("e-c"), day.coming.has("e-b")], [true, true, ["a", "c", "d"], ["a", "c", "d"], -1, false]);
  let full = false; day = swiping(() => !full); full = true;
  eq("one that couldn't be saved is still there, and it says so", [await day.off("b"), day.ids(), day.messages.at(-1)[0]], [false, ["a", "b", "c", "d"], "not saved"]);
  await day.messages[0][1](); full = false; await day.messages[0][1]();
  eq("Undo after that doesn't add it twice", day.ids(), ["a", "b", "c", "d"]);
  // water, food and weight share one record, so none of them may ever lose another
  day = swiping(() => true); day.change((d) => { d.weight = 80.5; }); day.off("a"); await day.change((d) => { d.water += 200; });
  eq("a weight, a swipe and a tap on the water, all at once: nothing gets lost", [day.kept.doc.weight, day.kept.doc.water, day.kept.ids, day.S.day.weight, day.S.day.sure], [80.5, 200, ["b", "c", "d"], 80.5, true]);
  await day.change((d) => { delete d.weight; }); eq("a weight that's taken away is really gone, and the rest stays", ["weight" in day.kept.doc, "weight" in day.S.day, day.kept.doc.water, day.kept.ids.length], [false, false, 200, 3]);
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
