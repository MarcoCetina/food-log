/* my-foods.js: your own foods, built into the app. This is the file to change when a label, a macro or a name changes.
   Edit a line, run node tests/logic_test.js (it checks every line in a second), and publish. The phone does the rest:
     - the food list, and saved meals that use the food, get the new numbers
     - days already in the diary never change
     - a food you changed in the app keeps your change until its line here changes again: the latest change wins
     - a food you deleted in the app stays deleted

   One food per line. Numbers are for ONE serving, exactly as on the label, never rounded. Leave out what the label doesn't say.
     id       never change it once published: it's how the phone recognises the food. Each flavour is its own food
     needed   id, name, serving, kcal
     size     grams (it means ml when liquid is true or the serving says ml). With it, any amount can be weighed
     grams    protein, carbs, fat, fibre, sugar, satfat.   milligrams: sodium
     opens    the amount it opens on when you log it, with its unit: "40 g", "112 ml" or "1.5 servings". It only fills in the
              box: the numbers per serving stay the same. Without it, a food opens on one serving
     extras   brand, shop (where you buy it), barcode, spoon (what a level tablespoon weighs), liquid, source (web address)
     odd      only when the energy really doesn't fit the macros: say why, and the check lets it through
   This project is public. Only foods go in here: no diary, weight, targets or notes about how a food made you feel. */
const MY_FOODS = [
  { id: "dymatize-iso100-gourmet-chocolate", name: "ISO100 Hydrolysed, Gourmet Chocolate", brand: "Dymatize", serving: "1 scoop", grams: 32, kcal: 120, protein: 25, carbs: 2, fat: 1, sugar: 1, satfat: 0, sodium: 180, source: "https://www.dymatize.com/best-tasting-chocolate" },
  { id: "strawberries-foodie", name: "Strawberries", brand: "Forward Agriculture", shop: "Foodie", serving: "50 g", grams: 50, kcal: 17, protein: 0.5, carbs: 3.5, fat: 0 },
  { id: "gillis-flat-white-almond-milk", name: "Flat White, Almond Milk", brand: "Gillis", serving: "160 ml", grams: 160, liquid: true, kcal: 62, protein: 1.3, carbs: 4.5, fat: 4.2 },
  { id: "alternative-dairy-co-barista-soy-milk", name: "Barista Soy Milk", brand: "The Alternative Dairy Co", serving: "100 ml", grams: 100, opens: "112 ml", liquid: true, kcal: 59, protein: 3.2, carbs: 4.3, fat: 3, sugar: 1.9, satfat: 0.3, sodium: 47, source: "https://www.altdairyco.com/au/products/soy-milk" },
  { id: "so-good-almond-milk-unsweetened", name: "Almond Milk, Unsweetened", brand: "So Good", serving: "100 ml", grams: 100, opens: "112 ml", liquid: true, kcal: 16.5, protein: 0.6, carbs: 0.3, fat: 1.4, sugar: 0.1, satfat: 0.1, sodium: 36, source: "https://www.woolworths.com.au/shop/productdetails/744490/sanitarium-so-good-unsweetened-almond-long-life-milk" },
  { id: "beef-top-sirloin-cooked-costco", name: "Beef Top Sirloin, Cooked", shop: "Costco", serving: "100 g", grams: 100, opens: "120 g", kcal: 188, protein: 30, carbs: 0, fat: 6.5 },
  { id: "olivani-extra-virgin-olive-oil", name: "Extra Virgin Olive Oil", brand: "Olivani", serving: "15 ml", grams: 15, opens: "7.5 ml", liquid: true, kcal: 122, protein: 0, carbs: 0, fat: 13.7, satfat: 2.06, source: "https://www.woolworths.co.nz/shop/product-details/717041/olivani-olive-oil-extra-virgin" },
  { id: "better-keto-store-protein-crisps-cocoa", name: "Protein Crisps, Cocoa", brand: "Better Keto Store", serving: "20 g", grams: 20, kcal: 77, protein: 15.6, carbs: 2.8, fat: 0.8, fibre: 0.7, satfat: 0.5, sodium: 242 },
  { id: "musashi-plant-protein-chocolate", name: "Plant Protein, Chocolate", brand: "Musashi", serving: "32 g", grams: 32, kcal: 126, protein: 22.3, carbs: 2.9, fat: 2.3, fibre: 1.4, sugar: 0.1, sodium: 317, source: "https://www.health2000.co.nz/collections/all/products/plant-protein-chocolate" },
  { id: "gilmours-extra-virgin-olive-oil", name: "Extra Virgin Olive Oil", brand: "Gilmours", serving: "15 ml", grams: 15, liquid: true, kcal: 122, protein: 0, carbs: 0, fat: 13.8, satfat: 1.9 },
];
