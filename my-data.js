/* my-data.js: everything in this project that belongs to its owner, and the only place for it. The rest is the app, the same for
   everyone: tools/make_template.js copies the project with this file empty.
   Change a line, run node tests/logic_test.js (it checks every line in a second), and publish. The phone does the rest:
     - lists, and meals that use a food, get the new numbers. Days already in the diary never change
     - what you change in the app stays until its line here changes again: the latest change wins
     - what you delete in the app stays deleted
   Never change an id once it's published: it's how the phone recognises a line. Small letters, numbers and dashes.
   IF THE PROJECT IS PUBLIC, SO IS THIS FILE. Put in only what its owner is happy for anyone to read. */
const MY_DATA = {
  /* One food per line. Numbers are for ONE serving, exactly as on the label, never rounded. Leave out what the label doesn't say.
       needed   id, name, serving, kcal. Each flavour is its own food
       size     grams (it means ml when liquid is true or the serving says ml). With it, any amount can be weighed
       grams    protein, carbs, fat, fibre, sugar, satfat.   milligrams: sodium
       opens    the amount it opens on when you log it: "40 g", "112 ml" or "1.5 servings". It only fills in the box
       extras   brand, shop (where you buy it), barcode, spoon (what a level tablespoon weighs), liquid, source (web address)
       odd      only when the energy really doesn't fit the macros: say why, and the check lets it through */
  foods: [
    { id: "dymatize-iso100-gourmet-chocolate", name: "ISO100 Hydrolysed, Gourmet Chocolate", brand: "Dymatize", serving: "1 scoop", grams: 32, kcal: 120, protein: 25, carbs: 2, fat: 1, sugar: 1, satfat: 0, sodium: 180, source: "https://www.dymatize.com/best-tasting-chocolate" },
    { id: "strawberries-foodie", name: "Strawberries", brand: "Forward Agriculture", shop: "Foodie", serving: "50 g", grams: 50, kcal: 17, protein: 0.5, carbs: 3.5, fat: 0 },
    { id: "gillis-flat-white-almond-milk", name: "Flat White, Almond Milk", brand: "Gillis", serving: "160 ml", grams: 160, liquid: true, kcal: 62, protein: 1.3, carbs: 4.5, fat: 4.2 },
    { id: "alternative-dairy-co-barista-soy-milk", name: "Barista Soy Milk", brand: "The Alternative Dairy Co", serving: "100 ml", grams: 100, opens: "112 ml", liquid: true, kcal: 59, protein: 3.2, carbs: 4.3, fat: 3, sugar: 1.9, satfat: 0.3, sodium: 47, source: "https://www.altdairyco.com/au/products/soy-milk" },
    { id: "so-good-almond-milk-unsweetened", name: "Almond Milk, Unsweetened", brand: "So Good", serving: "100 ml", grams: 100, opens: "112 ml", liquid: true, kcal: 16.5, protein: 0.6, carbs: 0.3, fat: 1.4, sugar: 0.1, satfat: 0.1, sodium: 36, source: "https://www.woolworths.com.au/shop/productdetails/744490/sanitarium-so-good-unsweetened-almond-long-life-milk" },
    { id: "beef-top-sirloin-cooked-costco", name: "Beef Top Sirloin NZ, Cooked", shop: "Costco", serving: "100 g", grams: 100, opens: "120 g", kcal: 188, protein: 30, carbs: 0, fat: 6.5 },
    { id: "olivani-extra-virgin-olive-oil", name: "Extra Virgin Olive Oil", brand: "Olivani", serving: "15 ml", grams: 15, opens: "7.5 ml", liquid: true, kcal: 122, protein: 0, carbs: 0, fat: 13.7, satfat: 2.06, source: "https://www.woolworths.co.nz/shop/product-details/717041/olivani-olive-oil-extra-virgin" },
    { id: "better-keto-store-protein-crisps-cocoa", name: "Protein Crisps, Cocoa", brand: "Better Keto Store", serving: "20 g", grams: 20, kcal: 77, protein: 15.6, carbs: 2.8, fat: 0.8, fibre: 0.7, satfat: 0.5, sodium: 242 },
    { id: "musashi-plant-protein-chocolate", name: "Plant Protein, Chocolate", brand: "Musashi", serving: "32 g", grams: 32, kcal: 126, protein: 22.3, carbs: 2.9, fat: 2.3, fibre: 1.4, sugar: 0.1, sodium: 317, source: "https://www.health2000.co.nz/collections/all/products/plant-protein-chocolate" },
    { id: "gilmours-extra-virgin-olive-oil", name: "Extra Virgin Olive Oil", brand: "Gilmours", serving: "15 ml", grams: 15, liquid: true, kcal: 122, protein: 0, carbs: 0, fat: 13.8, satfat: 1.9 },
    { id: "red-kumara-nz-steamed", name: "Red Kumara NZ, Steamed", serving: "100 g", grams: 100, opens: "250 g", kcal: 81, protein: 1.3, carbs: 20.3, fat: 0.2, fibre: 2 },
    { id: "really-good-zero-sugar-buffalo-sauce", name: "Zero Sugar Buffalo Sauce", brand: "Really Good", serving: "15 ml", grams: 15, liquid: true, kcal: 10.6, protein: 0.13, carbs: 0.46, fat: 0.96, fibre: 0.14, sugar: 0.37, satfat: 0.62, sodium: 199, source: "https://ketostore.nz/products/really-good-zero-sugar-buffalo-sauce" },
    { id: "shrimp-cooked", name: "Shrimp, Cooked", serving: "100 g", grams: 100, kcal: 92.5, protein: 18, carbs: 0.5, fat: 2, satfat: 0.5 },
    { id: "musashi-whey-isolate-chocolate", name: "Whey Isolate, Chocolate", brand: "Musashi", serving: "30 g", grams: 30, kcal: 108, protein: 23.5, carbs: 1.6, fat: 0.6, satfat: 0.3, sodium: 78, source: "https://nz.musashi.com/products/whey-protein-isolate" },
    { id: "choc-zero-dark-cocoa-hazelnut-spread", name: "Keto Spread, Dark Cocoa Hazelnut", brand: "Choc Zero", serving: "2 tablespoons", grams: 37, opens: "10 g", kcal: 190, protein: 1, carbs: 17, fat: 16, fibre: 16, satfat: 6, sodium: 0, source: "https://foods.fatsecret.com/calories-nutrition/choc-zero/dark-cocoa-hazelnut-spread" },
    { id: "kirkland-wild-caught-tuna-loin", name: "Wild Caught Tuna Loin", brand: "Kirkland", shop: "Costco", serving: "100 g", grams: 100, kcal: 108.9, protein: 24.4, carbs: 0, fat: 0.5 },
    { id: "powerade-zero-sugar-mountain-blast", name: "Zero Sugar, Mountain Blast", brand: "Powerade", serving: "1 bottle", grams: 750, liquid: true, kcal: 12.2, protein: 0, carbs: 0.8, fat: 0, sugar: 0, sodium: 383, source: "https://www.paknsave.co.nz/shop/product/5008928-EA-000", odd: "its acids count as energy too" },
    { id: "calbee-harvest-snaps-original-salted", name: "Harvest Snaps, Original Salted", brand: "Calbee", serving: "20 g", grams: 20, kcal: 85.1, protein: 3.52, carbs: 6.6, fat: 3.88, fibre: 5, sugar: 0.8, satfat: 0.92, sodium: 68.4, source: "https://www.paknsave.co.nz/shop/product/5348460-EA-000" },
    { id: "kewpie-mayonnaise", name: "Mayonnaise", brand: "Kewpie", serving: "15 ml", grams: 15, liquid: true, opens: "30 ml", kcal: 100, protein: 0, carbs: 0, fat: 11, sodium: 120 },
    { id: "better-keto-store-keto-breading-mix", name: "Keto Breading Mix", brand: "Better Keto Store", serving: "30 g", grams: 30, opens: "10 g", kcal: 62.9, protein: 12.6, carbs: 0.09, fat: 1.29, fibre: 4.56, sodium: 226, source: "https://ketostore.nz/products/keto-breading-mix-zero-carb" },
    { id: "farrahs-low-carb-ultra-keto-wrap", name: "Low Carb Ultra Keto Wrap", brand: "Farrah's", serving: "1 wrap", grams: 37, kcal: 76, protein: 4.7, carbs: 1.4, fat: 2.9, fibre: 13.2, sugar: 0.1, satfat: 1.4, sodium: 195, source: "https://www.woolworths.co.nz/shop/product-details/56006/farrah-s-low-carb-wraps-ultra-keto" },
    { id: "woolworths-hoki-chilli-lime", name: "Hoki Fillets, Chilli and Lime", brand: "Woolworths", shop: "Woolworths", serving: "100 g", grams: 100, kcal: 93, protein: 17.3, carbs: 2.9, fat: 1.3, sugar: 1.3, satfat: 1, sodium: 244, source: "https://www.woolworths.co.nz/shop/productdetails?stockcode=353181" },
    { id: "better-keto-store-protein-crisps-plain", name: "Protein Crisps, Plain", brand: "Better Keto Store", serving: "20 g", grams: 20, kcal: 76, protein: 17.54, carbs: 0, fat: 0.62, satfat: 0.18, sodium: 254.2, source: "https://ketostore.nz/products/protein-crisps-zero-carb" },
  ],

  // Folders for meals: { id, name, parent }. parent is another folder's id, or left out
  folders: [],

  // Saved meals: { id, name, folder, items: [["a food's id", "120 g"], ["usda-1105314", "1 serving"]] }. Amounts as in opens, or in
  // "tablespoons" and "teaspoons". usda- and a number is an everyday food from basics.js
  meals: [],

  // Products tried: { id, name, brand, shop, barcode, food, again, why, note, at }. again is "no", "maybe" or "yes". why holds ids of
  // reasons with spaces between: "flavour bloated gassy other". food is a food's id. at is the day: "2026-12-30"
  tried: [],

  // Daily targets: { kcal, protein, carbs, fat, water, pour }. pour is one tap of water, in ml
  targets: {},

  // Eating categories and the reasons in Tried, in order: { id, name }. Empty means the usual ones (SLOTS in store.js, REASONS in
  // foods.js). Keep the ids of the usual ones, such as breakfast, so past days stay where they were
  slots: [],
  reasons: [],
};
