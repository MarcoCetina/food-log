/* my-data.js: everything in this project that belongs to its owner, and the only place for it. The rest is the app, the same for
   everyone: tools/make_template.js copies the project with this file empty.
   Change a line, run node tests/logic_test.js (it checks every line in a second), and publish. The phone does the rest:
     - lists, and meals that use a food, get the new numbers. Days already in the diary never change
     - what you change in the app stays until its line here changes again: the latest change wins. A barcode scanned in the app stays even then, unless the line has its own
     - what you delete in the app stays deleted
   Never change an id once it's published: it's how the phone recognises a line. Small letters, numbers and dashes.
   Something the owner made in the app comes here with the id the app gave it (it's in a backup), or it would show twice there.
   IF THE PROJECT IS PUBLIC, SO IS THIS FILE. Put in only what its owner is happy for anyone to read.
   Its owner said yes on 2026-12-30 to foods, supplements, meals, folders, notes in Tried, targets and categories. Never the diary or weight. */
const MY_DATA = {
  /* One food per line. Numbers are for ONE serving, exactly as on the label, never rounded. Leave out what the label doesn't say.
       needed   id, name, serving, kcal. Each flavour is its own food
       size     grams (it means ml when liquid is true or the serving says ml). With it, any amount can be weighed
       grams    protein, carbs, fat, fibre, sugar, satfat.   milligrams: sodium
       fibreIn  only with fibre, unless there's more of it than carbs. false when the label shows kJ (New Zealand, Australia, the UK, Europe, Mexico): its carbs
                don't have the fibre in them. true when it doesn't (America, Canada, Japan): they do, and the app takes it off. No label? Write the carbs
                without the fibre, and false
       opens    the amount it opens on when you log it: "40 g", "112 ml" or "1.5 servings". It only fills in the box
       extras   brand, shop (where you buy it), barcode, spoon (what a level tablespoon weighs), liquid, source (web address),
                at (the day you add this line, "2026-12-31": it's what "Newest" goes by)
       odd      only when the energy really doesn't fit the macros: say why, and the check lets it through */
  foods: [
    { id: "dymatize-iso100-gourmet-chocolate", name: "ISO100 Hydrolysed, Gourmet Chocolate", brand: "Dymatize", serving: "1 scoop", grams: 32, kcal: 120, protein: 25, carbs: 2, fat: 1, fibre: 0.5, fibreIn: true, sugar: 1, satfat: 0, sodium: 180, source: "https://www.dymatize.com/best-tasting-chocolate" },
    { id: "strawberries-foodie", name: "Strawberries", brand: "Forward Agriculture", shop: "Foodie", serving: "50 g", grams: 50, kcal: 17, protein: 0.5, carbs: 3.5, fat: 0, fibre: 0.9, fibreIn: false },
    { id: "gillis-flat-white-almond-milk", name: "Flat White, Almond Milk", brand: "Gillis", serving: "160 ml", grams: 160, liquid: true, kcal: 62, protein: 1.3, carbs: 4.5, fat: 4.2, fibre: 0.4, fibreIn: false },
    { id: "alternative-dairy-co-barista-soy-milk", name: "Barista Soy Milk", brand: "The Alternative Dairy Co", serving: "100 ml", grams: 100, opens: "112 ml", liquid: true, kcal: 59, protein: 3.2, carbs: 4.3, fat: 3, fibre: 0.7, fibreIn: false, sugar: 1.9, satfat: 0.3, sodium: 47, source: "https://www.altdairyco.com/au/products/soy-milk" },
    { id: "so-good-almond-milk-unsweetened", name: "Almond Milk, Unsweetened", brand: "So Good", serving: "100 ml", grams: 100, opens: "112 ml", liquid: true, kcal: 16.5, protein: 0.6, carbs: 0.3, fat: 1.4, fibre: 0.3, fibreIn: false, sugar: 0.1, satfat: 0.1, sodium: 36, source: "https://www.woolworths.com.au/shop/productdetails/744490/sanitarium-so-good-unsweetened-almond-long-life-milk" },
    { id: "beef-top-sirloin-cooked-costco", name: "Beef Top Sirloin NZ, Cooked", shop: "Costco", serving: "100 g", grams: 100, opens: "120 g", kcal: 188, protein: 30, carbs: 0, fat: 6.5, fibre: 0 },
    { id: "olivani-extra-virgin-olive-oil", name: "Extra Virgin Olive Oil", brand: "Olivani", serving: "15 ml", grams: 15, opens: "7.5 ml", liquid: true, kcal: 122, protein: 0, carbs: 0, fat: 13.7, fibre: 0, satfat: 2.06, source: "https://www.woolworths.co.nz/shop/product-details/717041/olivani-olive-oil-extra-virgin" },
    { id: "better-keto-store-protein-crisps-cocoa", name: "Protein Crisps, Cocoa", brand: "Better Keto Store", serving: "20 g", grams: 20, kcal: 77, protein: 15.6, carbs: 2.8, fat: 0.8, fibre: 0.7, fibreIn: false, satfat: 0.5, sodium: 242 },
    { id: "musashi-plant-protein-chocolate", name: "Plant Protein, Chocolate", brand: "Musashi", serving: "32 g", grams: 32, kcal: 126, protein: 22.3, carbs: 2.9, fat: 2.3, fibre: 1.4, fibreIn: false, sugar: 0.1, sodium: 317, source: "https://www.health2000.co.nz/collections/all/products/plant-protein-chocolate" },
    { id: "gilmours-extra-virgin-olive-oil", name: "Extra Virgin Olive Oil", brand: "Gilmours", serving: "15 ml", grams: 15, liquid: true, kcal: 122, protein: 0, carbs: 0, fat: 13.8, fibre: 0, satfat: 1.9 },
    { id: "red-kumara-nz-steamed", name: "Red Kumara NZ, Steamed", shop: "Foodie", serving: "100 g", grams: 100, opens: "250 g", kcal: 81, protein: 1.3, carbs: 18.3, fat: 0.2, fibre: 3, fibreIn: false },
    { id: "really-good-zero-sugar-buffalo-sauce", name: "Zero Sugar Buffalo Sauce", brand: "Really Good", serving: "15 ml", grams: 15, liquid: true, kcal: 10.6, protein: 0.13, carbs: 0.46, fat: 0.96, fibre: 0.14, fibreIn: false, sugar: 0.37, satfat: 0.62, sodium: 199, source: "https://ketostore.nz/products/really-good-zero-sugar-buffalo-sauce" },
    { id: "shrimp-cooked", name: "Shrimp, Cooked", serving: "100 g", grams: 100, kcal: 92.5, protein: 18, carbs: 0.5, fat: 2, fibre: 0, satfat: 0.5 },
    { id: "musashi-whey-isolate-chocolate", name: "Whey Isolate, Chocolate", brand: "Musashi", serving: "30 g", grams: 30, kcal: 108, protein: 23.5, carbs: 1.6, fat: 0.6, satfat: 0.3, sodium: 78, source: "https://nz.musashi.com/products/whey-protein-isolate" },
    { id: "choc-zero-dark-cocoa-hazelnut-spread", name: "Keto Spread, Dark Cocoa Hazelnut", brand: "Choc Zero", serving: "2 tablespoons", grams: 37, opens: "10 g", kcal: 190, protein: 1, carbs: 17, fat: 16, fibre: 16, fibreIn: true, satfat: 6, sodium: 0, source: "https://foods.fatsecret.com/calories-nutrition/choc-zero/dark-cocoa-hazelnut-spread" },
    { id: "kirkland-wild-caught-tuna-loin", name: "Wild Caught Tuna Loin", brand: "Kirkland", shop: "Costco", serving: "100 g", grams: 100, kcal: 108.9, protein: 24.4, carbs: 0, fat: 0.5, fibre: 0 },
    { id: "powerade-zero-sugar-mountain-blast", name: "Zero Sugar, Mountain Blast", brand: "Powerade", serving: "1 bottle", grams: 750, liquid: true, kcal: 12.2, protein: 0, carbs: 0.8, fat: 0, sugar: 0, sodium: 383, source: "https://www.paknsave.co.nz/shop/product/5008928-EA-000", odd: "its acids count as energy too" },
    { id: "calbee-harvest-snaps-original-salted", name: "Harvest Snaps, Original Salted", brand: "Calbee", serving: "20 g", grams: 20, kcal: 85.1, protein: 3.52, carbs: 6.6, fat: 3.88, fibre: 5, fibreIn: false, sugar: 0.8, satfat: 0.92, sodium: 68.4, source: "https://www.paknsave.co.nz/shop/product/5348460-EA-000" },
    { id: "kewpie-mayonnaise", name: "Mayonnaise", brand: "Kewpie", serving: "15 ml", grams: 15, liquid: true, opens: "30 ml", kcal: 100, protein: 0, carbs: 0, fat: 11, sodium: 120 },
    { id: "better-keto-store-keto-breading-mix", name: "Keto Breading Mix", brand: "Better Keto Store", serving: "30 g", grams: 30, opens: "10 g", kcal: 62.9, protein: 12.6, carbs: 0.09, fat: 1.29, fibre: 4.56, sodium: 226, source: "https://ketostore.nz/products/keto-breading-mix-zero-carb" },
    { id: "farrahs-low-carb-ultra-keto-wrap", name: "Low Carb Ultra Keto Wrap", brand: "Farrah's", serving: "1 wrap", grams: 37, kcal: 76, protein: 4.7, carbs: 1.4, fat: 2.9, fibre: 13.2, sugar: 0.1, satfat: 1.4, sodium: 195, source: "https://www.woolworths.co.nz/shop/product-details/56006/farrah-s-low-carb-wraps-ultra-keto" },
    { id: "woolworths-hoki-chilli-lime", name: "Hoki Fillets, Chilli and Lime", brand: "Woolworths", shop: "Woolworths", serving: "100 g", grams: 100, kcal: 93, protein: 17.3, carbs: 2.9, fat: 1.3, sugar: 1.3, satfat: 1, sodium: 244, source: "https://www.woolworths.co.nz/shop/productdetails?stockcode=353181" },
    { id: "better-keto-store-protein-crisps-plain", name: "Protein Crisps, Plain", brand: "Better Keto Store", serving: "20 g", grams: 20, kcal: 76, protein: 17.54, carbs: 0, fat: 0.62, satfat: 0.18, sodium: 254.2, source: "https://ketostore.nz/products/protein-crisps-zero-carb" },
    { id: "nutricost-dextrose-unflavoured", name: "Dextrose, Unflavoured", brand: "Nutricost", serving: "1 scoop", grams: 20, kcal: 70, protein: 0, carbs: 18, fat: 0, sugar: 18, source: "https://www.vitacost.com/products/nutricost-dextrose-unflavored-2-lb-907-g-145283" },
    { id: "sb-magic-salt-original", name: "Magic Salt, Original", brand: "S&B", serving: "100 g", grams: 100, opens: "0.7 g", kcal: 177, protein: 5.1, carbs: 30.2, fat: 4, sodium: 20984, source: "https://www.sbfoods.co.jp/products/detail/18636.html" },
    { id: "sweetleaf-sweet-drops-chocolate", name: "Sweet Drops, Chocolate", brand: "SweetLeaf", serving: "5 drops", opens: "2 servings", kcal: 0, protein: 0, carbs: 0, fat: 0, source: "https://www.vitacost.com/products/sweetleaf-stevia-sweet-drops-chocolate-2-fl-oz-60-ml-8717" },
    { id: "coca-cola-zero-sugar-can", name: "Coke Zero, Can", brand: "Coca-Cola", serving: "1 can", grams: 330, liquid: true, kcal: 0.95, protein: 0.066, carbs: 0.099, fat: 0, sugar: 0, sodium: 13.53, source: "https://www.coca-cola.com/nz/en/brands/coca-cola/products" },
    { id: "forty-thieves-almond-butter-smooth", name: "Almond Butter, Smooth", brand: "Forty Thieves", serving: "100 g", grams: 100, opens: "24 g", kcal: 598, protein: 21, carbs: 10.1, fat: 52.5, fibre: 10.9, sugar: 4.9, satfat: 4.1, sodium: 3, source: "https://www.fortythieves.co.nz/product/almond-butter-smooth-235g/" },
    { id: "dymatize-iso100-gourmet-vanilla", name: "ISO100 Hydrolysed, Gourmet Vanilla", brand: "Dymatize", serving: "1 scoop", grams: 30, kcal: 110, protein: 25, carbs: 2, fat: 1, fibre: 0, sugar: 1, satfat: 0, sodium: 120, source: "https://dymatize.com/products/iso100-gourmet-vanilla" },
    { id: "dymatize-iso100-dunkin-cappuccino", name: "ISO100 Hydrolysed, Dunkin' Cappuccino", brand: "Dymatize", serving: "1 scoop", grams: 31, kcal: 120, protein: 25, carbs: 2, fat: 1, fibre: 0, sugar: 1, satfat: 0, sodium: 120, source: "https://dymatize.com/products/iso100-dunkin-cappuccino" },
    { id: "musashi-plant-protein-vanilla", name: "Plant Protein, Vanilla", brand: "Musashi", serving: "32 g", grams: 32, kcal: 128, protein: 22.9, carbs: 3, fat: 2.2, fibre: 1.1, fibreIn: false, sugar: 0.1, satfat: 0.6, sodium: 317, source: "https://www.health2000.co.nz/products/plant-protein-vanilla-900g" },
    { id: "quest-peanut-butter-cups", name: "Peanut Butter Cups", brand: "Quest", serving: "2 cups", grams: 42, kcal: 200, protein: 11, carbs: 13, fat: 15, fibre: 4, fibreIn: true, satfat: 10, sodium: 125, source: "https://www.questnutrition.com/products/peanut-butter-cups" },
    { id: "powerade-zero-sugar-berry-ice", name: "Zero Sugar, Berry Ice", brand: "Powerade", serving: "1 bottle", grams: 750, liquid: true, kcal: 11, protein: 0, carbs: 0.8, fat: 0, sugar: 0, sodium: 383, source: "https://www.newworld.co.nz/shop/product/5008929_ea_000nw" },
    { id: "pams-cooked-peeled-prawns", name: "Cooked & Peeled Prawns", brand: "Pams", serving: "100 g", grams: 100, kcal: 75.5, protein: 16.5, carbs: 0, fat: 1, fibre: 0, sugar: 0, satfat: 0.1, sodium: 441, source: "https://www.pams.co.nz/product-finder/5029412" },
    { id: "california-gold-nutrition-omega-3-fish-oil", name: "Omega-3 Fish Oil", brand: "California Gold Nutrition", barcode: "898220012664", serving: "1 softgel", kcal: 10, protein: 0, carbs: 0, fat: 1, fibre: 0, source: "https://www.iherb.com/pr/62118" },
    { id: "california-gold-nutrition-collagenup", name: "CollagenUP, Unflavoured", brand: "California Gold Nutrition", serving: "1 scoop", grams: 5.16, opens: "2 servings", kcal: 20, protein: 4, sodium: 20, source: "https://supp.co/products/california-gold-nutrition-collagenup-unflavored-898220010332.md" },
    { id: "thorne-creatine", name: "Creatine", brand: "Thorne", serving: "1 scoop", grams: 5, kcal: 0, source: "https://www.thorne.com/products/dp/creatine" },
    { id: "betaine-anhydrous", name: "Betaine Anhydrous", serving: "3 g", grams: 3, kcal: 2, protein: 0, carbs: 0, fat: 0 },
    { id: "california-gold-nutrition-nmn", name: "NMN", brand: "California Gold Nutrition", serving: "150 mg", kcal: 0, protein: 0, carbs: 0, fat: 0 },
    { id: "psycho-pharma-beta-ecdysterone", name: "Beta-Ecdysterone", brand: "Psycho Pharma", barcode: "850034526324", serving: "1 capsule", kcal: 0, protein: 0, carbs: 0, fat: 0 },
    { id: "goli-creatine-gummies-zero-sugar", name: "Creatine Gummies, Zero Sugar", brand: "Goli", serving: "3 gummies", kcal: 15, carbs: 6, fibre: 5, fibreIn: true, sugar: 0, sodium: 30, source: "https://www.vitacost.com/products/goli-nutrition-creatine-monohydrate-gummies-60-gummies-149625" },
    { id: "gat-nitraflex-hydration-blue-raspberry", name: "Nitraflex Hydration, Blue Raspberry Blast", brand: "GAT Sport", serving: "1 scoop", grams: 6, kcal: 0, carbs: 1, sugar: 0, sodium: 500, source: "https://gatsport.com/products/nitraflex-hydration" },
    { id: "muscletech-peak-atp", name: "Peak ATP", brand: "MuscleTech", serving: "1 capsule", kcal: 0, protein: 0, carbs: 0, fat: 0 },
    { id: "ehplabs-oxygreens-strawberry-margarita", name: "OxyGreens, Strawberry Margarita", brand: "EHPlabs", serving: "1 scoop", grams: 8.2, opens: "5 g", kcal: 25, carbs: 5, fibre: 2, fibreIn: true, sugar: 1, sodium: 20, source: "https://www.gnc.com/herbs-green-green-blends/559648.html" },
    { id: "gat-nitraflex-pre-workout-grape", name: "Nitraflex Pre-Workout, Grape", brand: "GAT Sport", serving: "1 scoop", grams: 10.3, opens: "0.4 servings", kcal: 5, protein: 0, carbs: 0.9, fat: 0, sodium: 105 },
    { id: "redmond-re-lyte-lemon-lime", name: "Re-Lyte Hydration, Lemon Lime", brand: "Redmond", serving: "1 scoop", opens: "0.25 servings", kcal: 0, protein: 0, carbs: 0, fat: 0, sodium: 810, source: "https://redmond.life/products/re-lyte-hydration" },
    { id: "doctors-best-l-citrulline-powder", name: "L-Citrulline Powder", brand: "Doctor's Best", serving: "1 scoop", grams: 3, opens: "12 g", kcal: 0, source: "https://doctorsbest.com/products/doctor-s-best-l-citrulline-powder-7-oz-200-g-69214" },
    // its label is for 1 tablespoon (15 ml): 130 calories and 14 g of fat. It opens on a teaspoon, which is exactly a third
    { id: "bulletproof-brain-octane-mct-oil-original", name: "Brain Octane MCT Oil, Original", brand: "Bulletproof", shop: "iHerb", serving: "1 teaspoon", grams: 5, liquid: true, kcal: 130 / 3, protein: 0, carbs: 0, fat: 14 / 3, fibre: 0, satfat: 14 / 3, source: "https://nz.iherb.com/pr/bulletproof-brain-octane-mct-oil-original-14-fl-oz-414-ml/116057", at: "2026-12-31" },
    // the same: 130 calories and 14 g of fat in 1 tablespoon (15 ml), with 7.5 g of C8 and 5 g of C10
    { id: "california-gold-nutrition-organic-mct-oil", name: "Organic MCT Oil, Unflavoured", brand: "California Gold Nutrition", shop: "iHerb", serving: "1 teaspoon", grams: 5, liquid: true, kcal: 130 / 3, protein: 0, carbs: 0, fat: 14 / 3, fibre: 0, satfat: 14 / 3, source: "https://www.iherb.com/pr/california-gold-nutrition-sport-organic-mct-oil-unflavored-12-fl-oz-355-ml/99738", at: "2026-12-31" },
    { id: "justins-classic-almond-butter", name: "Classic Almond Butter", brand: "Justin's", serving: "2 tablespoons", grams: 32, kcal: 220, protein: 6, carbs: 5, fat: 19, fibre: 3, fibreIn: true, sugar: 1, satfat: 3, sodium: 10, source: "https://www.justins.com/?p=2098", at: "2027-01-01" },
    { id: "nutricost-organic-chlorella-unflavoured", name: "Organic Chlorella, Unflavoured", brand: "Nutricost", serving: "1 scoop", grams: 3, kcal: 10, protein: 2, carbs: 1, source: "https://ingredientlist.com/products/organic-chlorella-powder-unflavored-162-oz-454-g", at: "2027-01-01" },
    { id: "vitasoy-coconut-milk-unsweetened", name: "Coconut Milk, Unsweetened", brand: "Vitasoy", serving: "100 ml", grams: 100, opens: "200 ml", liquid: true, kcal: 24.6, protein: 0.2, carbs: 0.8, fat: 2.2, fibre: 0.6, fibreIn: false, sugar: 0.2, satfat: 2.1, sodium: 26, source: "https://www.paknsave.co.nz/shop/product/5032518-EA-000", at: "2027-01-01" },
    { id: "carrington-farms-mct-oil-powder", name: "MCT Oil Powder, Unflavoured", brand: "Carrington Farms", serving: "1 tablespoon", grams: 6, kcal: 40, protein: 0, carbs: 2, fat: 3, fibre: 2, fibreIn: true, satfat: 3, sodium: 0, source: "https://ingredientlist.com/products/mct-oil-powder-5-oz-1417-g", at: "2027-01-01" },
    { id: "sir-kensingtons-avocado-oil-mayonnaise", name: "Avocado Oil Mayonnaise", brand: "Sir Kensington's", serving: "1 tablespoon", grams: 14, kcal: 100, protein: 0, carbs: 0, fat: 11, fibre: 0, sugar: 0, satfat: 2, sodium: 95, source: "https://world.openfoodfacts.org/product/0048001013568", at: "2027-01-01" },
    { id: "primal-kitchen-organic-dijon-mustard", name: "Organic Dijon Mustard", brand: "Primal Kitchen", serving: "1 teaspoon", grams: 5, kcal: 5, protein: 0, carbs: 0, fat: 0, sodium: 115, source: "https://www.heb.com/product-detail/primal-kitchen-organic-dijon-mustard/15453016", at: "2027-01-01" },
    { id: "guacamole-nz", name: "Guacamole NZ", serving: "56 g", grams: 56, kcal: 105, protein: 0.8, carbs: 3.2, fat: 10.8, fibre: 2.4, fibreIn: false, satfat: 1.6, at: "2027-01-01" },
    { id: "nz-protein-micellar-casein-unflavoured", name: "Micellar Casein, Unflavoured", brand: "NZ Protein", serving: "31.25 g", grams: 31.25, opens: "46 g", kcal: 113, protein: 25.3, carbs: 1.6, fat: 0.5, sugar: 1.6, satfat: 0.3, sodium: 31, source: "https://nzprotein.co.nz/product/nz-micellar-casein", at: "2027-01-01" },
    { id: "woolworths-vietnamese-basa-fillets", name: "Vietnamese Basa Fillets", brand: "Woolworths", shop: "Woolworths", serving: "100 g", grams: 100, kcal: 61.7, protein: 13, carbs: 1, fat: 1, fibre: 0, sodium: 400, source: "https://www.woolworths.co.nz/shop/product-details/6035109/woolworths-fish-fillets-vietnamese-basa", at: "2027-01-01" },
    { id: "heinz-tomato-ketchup-50-less-sugar", name: "Tomato Ketchup, 50% Less Sugar", brand: "Heinz", serving: "100 ml", grams: 100, opens: "15 ml", liquid: true, kcal: 64.5, protein: 1.5, carbs: 13.2, fat: 0.1, fibre: 2.3, fibreIn: false, sugar: 12.1, satfat: 0, sodium: 395, source: "https://www.newworld.co.nz/shop/product/5217495_ea_000nw", at: "2027-01-01" },
    { id: "musashi-high-protein-creatine-bar-choc-fudge", name: "High Protein + Creatine Bar, Choc Fudge", brand: "Musashi", serving: "1 bar", grams: 90, kcal: 314, protein: 43.9, carbs: 3.3, fat: 7, fibre: 1.2, fibreIn: false, sugar: 1.8, satfat: 4.1, sodium: 288, source: "https://www.supplements.co.nz/products/musashi-high-protein-creatine-protein-bar", odd: "its sweeteners and glycerol count as energy too", at: "2027-01-01" },
    { id: "so-good-oat-milk-chocolate", name: "Oat Milk, Chocolate", brand: "So Good", serving: "100 ml", grams: 100, opens: "112 ml", liquid: true, kcal: 77.2, protein: 1, carbs: 11.8, fat: 2.7, fibre: 0.9, fibreIn: false, sugar: 7.2, satfat: 0.3, sodium: 36, source: "https://sogood.com.au/products/oat-milks/Chocolate-1L", at: "2027-01-01" },
    { id: "powerade-zero-sugar-blackcurrant", name: "Zero Sugar, Blackcurrant", brand: "Powerade", serving: "1 bottle", grams: 750, liquid: true, kcal: 8.8, protein: 0, carbs: 0.5, fat: 0, sugar: 0, sodium: 318, source: "https://www.newworld.co.nz/shop/product/5326536_ea_000nw", at: "2027-01-01" },
    { id: "goli-ashwagandha-gummies-zero-sugar", name: "Ashwagandha Gummies, Zero Sugar", brand: "Goli", serving: "2 gummies", kcal: 10, carbs: 4, fibre: 3, fibreIn: true, sugar: 0, sodium: 15, source: "https://www.target.com/p/-/A-93130962", at: "2027-01-01" },
    { id: "durum-wheat-spaghetti-nz-boiled", name: "Durum Wheat Spaghetti NZ, Boiled", serving: "300 g", grams: 300, kcal: 352, protein: 11.5, carbs: 67, fat: 2.4, fibre: 8, fibreIn: false, at: "2027-01-01" },
    { id: "basmati-rice-nz-boiled", name: "Basmati Rice NZ, Boiled", serving: "250 g", grams: 250, kcal: 278.57, protein: 6.43, carbs: 61.07, fat: 0.71, fibre: 1.07, fibreIn: false, at: "2027-01-01" },
    { id: "nz-protein-egg-white", name: "Egg White Protein", brand: "NZ Protein", serving: "31.25 g", grams: 31.25, kcal: 120, protein: 24, carbs: 2, fat: 0, sodium: 364, at: "2027-01-01" },
    { id: "pams-natural-white-fish-fillets", name: "Natural White Fish Fillets, Raw", brand: "Pams", serving: "100 g", grams: 100, kcal: 55.7, protein: 12.4, carbs: 0, fat: 0.6, fibre: 0, sugar: 0, satfat: 0.1, sodium: 109, source: "https://www.pams.co.nz/product-finder/5294962", at: "2027-01-01" },
    { id: "webber-naturals-fish-oil", name: "Fish Oil", brand: "Webber Naturals", serving: "1 softgel", kcal: 11, protein: 0, carbs: 0, fat: 1, fibre: 0, at: "2027-01-01" },
    { id: "little-and-friday-cookies", name: "Cookies", brand: "Little and Friday", serving: "25 g", grams: 25, kcal: 113, protein: 0, carbs: 15.09, fat: 5.34, sugar: 4.88, satfat: 3.59, sodium: 26.68, at: "2027-01-01" },
    { id: "hydralyte-electrolyte-tablet", name: "Electrolyte Tablet", brand: "Hydralyte", serving: "1 tablet", opens: "2 servings", kcal: 10, protein: 0, carbs: 2.5, fat: 0, sugar: 2, sodium: 140, at: "2027-01-01" },
    { id: "best-food-deep-fried-tofu", name: "Deep Fried Tofu", brand: "Best Food", serving: "37.5 g", grams: 37.5, kcal: 92, protein: 3, carbs: 2, fat: 7, sugar: 1, sodium: 6, at: "2027-01-01" },
    { id: "metamucil-fibre-powder", name: "Fibre Powder", brand: "Metamucil", serving: "2 teaspoons", kcal: 40, protein: 0, carbs: 10, fat: 0, fibre: 6, fibreIn: true, sugar: 0, sodium: 10, at: "2027-01-01" },
    { id: "kaitaia-fire-chilli-pepper-sauce", name: "Chilli Pepper Sauce", brand: "Kaitaia Fire", serving: "15 ml", grams: 15, liquid: true, kcal: 3.6, sugar: 0, sodium: 165, source: "https://www.healthyfood.com/healthy-shopping/how-to-choose-chilli-sauce/", at: "2027-01-01" },
    { id: "kikkoman-soy-sauce", name: "Soy Sauce", brand: "Kikkoman", serving: "1 tablespoon", grams: 15, liquid: true, kcal: 10, protein: 2, carbs: 1, fat: 0, sugar: 1, sodium: 960, at: "2027-01-01" },
    { id: "tofu-jelly-fresh", name: "Tofu Jelly Fresh", serving: "200 g", grams: 200, kcal: 143, protein: 7.6, carbs: 1.4, fat: 7.6, sugar: 1.4, satfat: 1.2, sodium: 10, odd: "as it was recorded, still to check against the pack", at: "2027-01-01" },
    { id: "kati-coconut-cream", name: "Coconut Cream", brand: "Kati", serving: "100 ml", grams: 100, opens: "30 ml", liquid: true, kcal: 237, protein: 2.5, carbs: 2.8, fat: 24, sugar: 2.8, satfat: 22, source: "https://world.openfoodfacts.org/product/8851381201751", at: "2027-01-01" },
    { id: "savoy-coconut-milk", name: "Coconut Milk", brand: "Savoy", serving: "30 ml", grams: 30, liquid: true, kcal: 68, protein: 1, carbs: 1, fat: 7, at: "2027-01-01" },
    { id: "oceanz-salmon-sashimi", name: "Salmon Sashimi", brand: "Oceanz", serving: "100 g", grams: 100, kcal: 261, protein: 18.2, fat: 21.2, fibre: 0, at: "2027-01-01" },
    { id: "grove-avocado-oil", name: "Avocado Oil", brand: "Grove", serving: "15 ml", grams: 15, liquid: true, kcal: 122.84, protein: 0, carbs: 0, fat: 13.6, fibre: 0, satfat: 1.9, sodium: 0, source: "https://www.paknsave.co.nz/shop/product/5001119-EA-000", at: "2027-01-01" },
    { id: "woolworths-angus-beef-quarter-pounder", name: "Beef Angus Quarter Pounder", brand: "Woolworths", shop: "Woolworths", serving: "100 g", grams: 100, opens: "113 g", kcal: 241.4, protein: 20, carbs: 2.1, fat: 17.1, satfat: 7.1, sodium: 237, source: "https://www.woolworths.co.nz/shop/product-details/6046447/woolworths-beef-angus-quarter-pounder", at: "2027-01-01" },
    { id: "tio-pablo-corn-tortillas", name: "Corn Tortillas", brand: "Tio Pablo", serving: "100 g", grams: 100, opens: "75 g", kcal: 180.7, protein: 3.4, carbs: 37, fat: 2.1, sodium: 86.3, source: "https://www.woolworths.co.nz/shop/product-details/765596/tio-pablo-corn-tortillas-gluten-free", at: "2027-01-01" },
    { id: "nunaturals-nustevia-cocoa-syrup", name: "NuStevia Cocoa Syrup", brand: "NuNaturals", serving: "1 teaspoon", grams: 5, opens: "0.25 servings", liquid: true, kcal: 53 / 3, protein: 0, carbs: 4, fat: 0, sugar: 0, sodium: 0, barcode: "0739223006208", source: "https://www.nunaturals.com/products/stevia-cocoa-syrup", at: "2027-01-01" },
    { id: "muscletech-peptide-185", name: "Muscle Peptide 185", brand: "MuscleTech", barcode: "631656610772", serving: "1 capsule", opens: "3 servings", kcal: 10 / 3, source: "https://www.muscletech.com/products/peptide-185", at: "2027-01-01" },
  ],

  // Folders for meals: { id, name, parent }. parent is another folder's id, or left out
  folders: [
    { id: "moderate-carb-diet", name: "Moderate Carb" },
  ],

  // Saved meals: { id, name, folder, items: [["a food's id", "120 g"], ["usda-1105314", "1 serving"]] }. Amounts as in opens, or in
  // "tablespoons" and "teaspoons". usda- and a number is an everyday food from basics.js, and ["water", "300 ml"] is plain water
  meals: [
    { id: "choco-snack", name: "Protein and Carb Snack", folder: "moderate-carb-diet", items: [["alternative-dairy-co-barista-soy-milk", "112 ml"], ["better-keto-store-protein-crisps-cocoa", "20 g"], ["red-kumara-nz-steamed", "75 g"]] },
    { id: "top-sirloin-olive-oil-magic-salt", name: "Top Sirloin, Olive Oil, Magic Salt", items: [["beef-top-sirloin-cooked-costco", "120 g"], ["olivani-extra-virgin-olive-oil", "15 ml"], ["sb-magic-salt-original", "0.7 g"]] },
    { id: "pre-workout", name: "Pre Workout", folder: "moderate-carb-diet", items: [["ehplabs-oxygreens-strawberry-margarita", "0.33 servings"], ["doctors-best-l-citrulline-powder", "12 g"], ["gat-nitraflex-pre-workout-grape", "0.4 servings"], ["muscletech-peak-atp", "1 serving"]] },
    { id: "bed286a9-3ad8-4bb8-93dc-641b1061c302", name: "Workout", folder: "moderate-carb-diet", items: [["gat-nitraflex-hydration-blue-raspberry", "1 serving"], ["nutricost-dextrose-unflavoured", "1 serving"]] },
    { id: "breakfast-shake-dymatize", name: "Breakfast Shake", folder: "moderate-carb-diet", items: [["so-good-almond-milk-unsweetened", "112 ml"], ["water", "250 ml"], ["dymatize-iso100-gourmet-chocolate", "1 serving"], ["thorne-creatine", "7.5 g"], ["betaine-anhydrous", "3 g"], ["california-gold-nutrition-collagenup", "2 servings"], ["california-gold-nutrition-organic-mct-oil", "1 serving"], ["strawberries-foodie", "50 g"], ["nunaturals-nustevia-cocoa-syrup", "0.25 servings"], ["california-gold-nutrition-omega-3-fish-oil", "1 serving"]] },
    { id: "breakfast-shake-musashi-plant", name: "Breakfast Shake, Musashi Plant", items: [["musashi-plant-protein-chocolate", "32 g"], ["california-gold-nutrition-collagenup", "1 serving"], ["thorne-creatine", "5 g"], ["betaine-anhydrous", "3 g"], ["california-gold-nutrition-nmn", "1 serving"], ["california-gold-nutrition-omega-3-fish-oil", "1 serving"], ["so-good-almond-milk-unsweetened", "112 ml"], ["strawberries-foodie", "50 g"]] },
    { id: "post-workout-dymatize", name: "Post Workout, Dymatize", folder: "moderate-carb-diet", items: [["dymatize-iso100-gourmet-chocolate", "1.5 servings"], ["strawberries-foodie", "50 g"], ["nunaturals-nustevia-cocoa-syrup", "0.25 servings"], ["muscletech-peptide-185", "3 servings"], ["psycho-pharma-beta-ecdysterone", "1 serving"]] },
    { id: "post-workout-musashi-plant", name: "Post Workout, Musashi Plant", items: [["musashi-plant-protein-chocolate", "48 g"], ["psycho-pharma-beta-ecdysterone", "1 serving"], ["strawberries-foodie", "50 g"]] },
    { id: "chocolate-hazelnut-crunch-pot", name: "Chocolate-Hazelnut Crunch Pot", items: [["dymatize-iso100-gourmet-chocolate", "1 serving"], ["alternative-dairy-co-barista-soy-milk", "40 ml"], ["sweetleaf-sweet-drops-chocolate", "2 servings"], ["better-keto-store-protein-crisps-cocoa", "20 g"], ["choc-zero-dark-cocoa-hazelnut-spread", "10 g"]] },
    { id: "ideal-lunch", name: "Lunch, Beef", folder: "moderate-carb-diet", items: [["beef-top-sirloin-cooked-costco", "120 g"], ["olivani-extra-virgin-olive-oil", "15 ml"], ["sb-magic-salt-original", "0.7 g"], ["red-kumara-nz-steamed", "200 g"], ["california-gold-nutrition-omega-3-fish-oil", "1 serving"]] },
    { id: "ideal-dinner-shrimp", name: "Dinner, Shrimp", folder: "moderate-carb-diet", items: [["shrimp-cooked", "150 g"], ["olivani-extra-virgin-olive-oil", "15 ml"], ["sb-magic-salt-original", "0.7 g"]] },
    { id: "breakfast-protein-shake-v2", name: "Breakfast Protein Shake v2", items: [["dymatize-iso100-gourmet-chocolate", "1 serving"], ["forty-thieves-almond-butter-smooth", "24 g"], ["redmond-re-lyte-lemon-lime", "1 serving"], ["so-good-almond-milk-unsweetened", "112 ml"], ["california-gold-nutrition-collagenup", "1 serving"], ["thorne-creatine", "5 g"], ["betaine-anhydrous", "3 g"], ["california-gold-nutrition-nmn", "1 serving"], ["california-gold-nutrition-omega-3-fish-oil", "1 serving"]] },
    { id: "macadamia-10", name: "Macadamia Snack", items: [["usda-2515378", "18 g"]] },
    { id: "074883f1-c81f-430a-b8d5-1f0a10854539", name: "Dinner, Beef", folder: "moderate-carb-diet", items: [["beef-top-sirloin-cooked-costco", "120 g"], ["olivani-extra-virgin-olive-oil", "15 ml"], ["sb-magic-salt-original", "0.7 g"], ["farrahs-low-carb-ultra-keto-wrap", "1 serving"]] },
    { id: "772cde72-aff6-46ee-a4ba-7ed2396f409a", name: "Hydration", folder: "moderate-carb-diet", items: [["water", "200 ml"], ["redmond-re-lyte-lemon-lime", "0.25 servings"]] },
    { id: "ideal-protein-snack", name: "Ideal Protein Snack", items: [["usda-748967", "2 servings"], ["olivani-extra-virgin-olive-oil", "15 ml"], ["california-gold-nutrition-organic-mct-oil", "1 serving"]] },
    { id: "keto-eggs-benedict", name: "Keto Eggs Benedict", items: [["usda-748967", "2 servings"], ["sir-kensingtons-avocado-oil-mayonnaise", "1 serving"], ["primal-kitchen-organic-dijon-mustard", "1 serving"]] },
    { id: "keto-chlorella-chocolate-drink", name: "Keto Chlorella Chocolate Drink", items: [["dymatize-iso100-gourmet-chocolate", "1 serving"], ["justins-classic-almond-butter", "16 g"], ["nutricost-organic-chlorella-unflavoured", "1 serving"], ["so-good-almond-milk-unsweetened", "250 ml"]] },
    { id: "chlorella-keto-icecream", name: "Chlorella Keto Icecream", items: [["vitasoy-coconut-milk-unsweetened", "200 ml"], ["justins-classic-almond-butter", "32 g"], ["nutricost-organic-chlorella-unflavoured", "1 serving"], ["usda-2710824", "150 g"], ["carrington-farms-mct-oil-powder", "1 serving"], ["dymatize-iso100-gourmet-chocolate", "1 serving"]] },
    { id: "guacamole-olive-oil", name: "Guacamole with Olive Oil", items: [["guacamole-nz", "56 g"], ["olivani-extra-virgin-olive-oil", "15 ml"], ["usda-790646", "20 g"]] },
    { id: "tofu-creme", name: "Tofu Creme", items: [["tofu-jelly-fresh", "200 g"], ["usda-748967", "1 serving"], ["kati-coconut-cream", "30 ml"]] },
    { id: "tofu-creme-coconut-milk", name: "Tofu Creme, Extra Coconut Milk", items: [["tofu-jelly-fresh", "200 g"], ["usda-748967", "1 serving"], ["kati-coconut-cream", "30 ml"], ["savoy-coconut-milk", "30 ml"]] },
    { id: "keto-chicken-katsu", name: "Keto Chicken Katsu", items: [["usda-331960", "160 g"], ["usda-2346393", "30 g"], ["usda-325036", "20 g"]] },
    { id: "chili-lime-shrimp-tacos", name: "Chili Lime Shrimp Tacos", items: [["pams-cooked-peeled-prawns", "150 g"], ["tio-pablo-corn-tortillas", "75 g"], ["olivani-extra-virgin-olive-oil", "15 ml"]] },
    { id: "veggie-scramble", name: "Veggie Scramble", items: [["usda-748967", "3 servings"], ["olivani-extra-virgin-olive-oil", "7.5 ml"]] },
  ],

  // The order of folders and meals, as their ids in one list: ["quick-lunch", "keto"]. What isn't in it comes after, by name
  order: ["772cde72-aff6-46ee-a4ba-7ed2396f409a", "breakfast-shake-dymatize", "ideal-lunch", "choco-snack", "pre-workout", "bed286a9-3ad8-4bb8-93dc-641b1061c302", "post-workout-dymatize", "074883f1-c81f-430a-b8d5-1f0a10854539", "ideal-dinner-shrimp"],

  // Products tried: { id, name, brand, shop, barcode, food, again, why, note, at }. again is "no", "maybe" or "yes". why holds ids of
  // reasons with spaces between: "flavour bloated gassy other". food is a food's id. at is the day: "2026-12-30"
  tried: [
    { id: "musashi-whey-isolate-chocolate", name: "Whey Isolate, Chocolate", brand: "Musashi", food: "musashi-whey-isolate-chocolate", again: "no", why: "bloated", note: "Felt weird", at: "2026-12-30" },
  ],

  // Daily targets: { kcal, protein, carbs, fat, fibre, sodium, water, pour }. sodium is in mg. pour is one tap of water, in ml
  targets: { kcal: 1730, protein: 169, carbs: 100, fat: 66, fibre: 30, sodium: 2300 },

  // Eating categories and the reasons in Tried, in order: { id, name }. Empty means the usual ones (SLOTS in store.js, REASONS in
  // foods.js). Keep the ids of the usual ones, such as breakfast, so past days stay where they were. One made in the app
  // keeps the id the app gave it, for the same reason
  slots: [
    { id: "ef0dc7e1-5dd9-477b-aac7-f7a386ed8a7e", name: "Hydration" },
    { id: "breakfast", name: "Breakfast" },
    { id: "lunch", name: "Lunch" },
    { id: "snacks", name: "Protein snack" },
    { id: "pre-workout", name: "Pre-workout" },
    { id: "24971a55-e707-40d3-98b7-0ee502ad131a", name: "Workout" },
    { id: "post-workout", name: "Post-workout" },
    { id: "dinner", name: "Dinner" },
  ],
  reasons: [],
};
