"""Builds basics.js: everyday foods from USDA FoodData Central (Foundation Foods, April 2026, public domain).
Get the "Foundation Foods" JSON file from https://fdc.nal.usda.gov/download-datasets, then run, from the project folder:
python3 tools/build_basics.py the-file.json basics.js"""
import gzip, json, sys

SRC, OUT = sys.argv[1], sys.argv[2]
foods = [f for f in json.load((gzip.open if SRC.endswith(".gz") else open)(SRC))["FoundationFoods"] if f]
tidy = lambda s: " ".join(s.split())  # USDA names sometimes hold double or non-breaking spaces
by_name = {tidy(f["description"]): f for f in foods}

# USDA description | short name | serving label | grams in that serving (blank = 100 g)
# Liquids add a density (g per ml), which turns USDA's values per 100 g into values per 100 ml.
# A last number is what one level tablespoon weighs in g, from USDA portions or common kitchen weight charts.
# Serving weights are USDA's own portion weights; foods without one stay at 100 g.
PICK = """
Bananas, ripe and slightly ripe, raw|Banana|1 banana|115
Apples, gala, with skin, raw|Apple, Gala||
Apples, granny smith, with skin, raw|Apple, Granny Smith||
Apples, fuji, with skin, raw|Apple, Fuji||
Oranges, raw, navels|Orange|1 orange|140
Mandarin, seedless, peeled, raw|Mandarin, peeled||
Kiwifruit (kiwi), green, peeled, raw|Kiwifruit, green, peeled||
Grapes, red, seedless, raw|Grapes, red||
Grapes, green, seedless, raw|Grapes, green||
Strawberries, raw|Strawberries||
Raspberries, raw|Raspberries||
Blueberries, raw|Blueberries||
Cherries, sweet, dark red, raw|Cherries||
Pineapple, raw|Pineapple||
Mango, Tommy Atkins, peeled, raw|Mango, peeled||
Pears, raw, bartlett|Pear|1 medium pear|178
Peaches, yellow, raw|Peach|1 small peach|147
Nectarines, raw|Nectarine|1 small nectarine|129
Plum, black, with skin, raw|Plum||
Apricot, with skin, raw|Apricot||
Melons, cantaloupe, raw|Rockmelon||
Melons, honeydew, raw|Honeydew melon||
Avocado, Hass, peeled, raw|Avocado, flesh||
Figs, dried, uncooked|Fig, dried|1 fig|8.4
Broccoli, raw|Broccoli, raw||
Cauliflower, raw|Cauliflower, raw||
Carrots, mature, raw|Carrot, raw||
Spinach, baby|Spinach, baby||
Kale, raw|Kale, raw||
Lettuce, iceberg, raw|Lettuce, iceberg||
Lettuce, cos or romaine, raw|Lettuce, cos||
Tomato, roma|Tomato||
Tomatoes, grape, raw|Cherry tomatoes|5 tomatoes|49.7
Tomatoes, canned, red, ripe, diced|Tomatoes, tinned, chopped||
Cucumber, with peel, raw|Cucumber||
Peppers, bell, red, raw|Capsicum, red||
Peppers, bell, green, raw|Capsicum, green||
Onions, yellow, raw|Onion, brown|1 onion|143
Onions, red, raw|Onion, red|1 onion|197
Garlic, raw|Garlic||
Potatoes, gold, without skin, raw|Potato, peeled, raw||
Sweet potatoes, orange flesh, without skin, raw|Sweet potato (kūmara), raw||
Squash, winter, butternut, raw|Pumpkin, butternut, raw||
Squash, summer, green, zucchini, includes skin, raw|Courgette (zucchini), raw||
Eggplant, raw|Eggplant (aubergine), raw||
Celery, raw|Celery||
Asparagus, green, raw|Asparagus, raw||
Beans, snap, green, raw|Green beans, raw||
Corn, sweet, yellow and white kernels,  fresh, raw|Sweetcorn, raw||
Cabbage, green, raw|Cabbage, green||
Cabbage, bok choy, raw|Bok choy||
Brussels sprouts, raw|Brussels sprouts, raw||
Beets, raw|Beetroot, raw||
Parsnips, raw|Parsnip, raw||
Radishes, red, raw|Radish||
Mushrooms, white button|Mushrooms, button||
Mushrooms, shiitake|Mushrooms, shiitake||
Mushroom, enoki|Mushrooms, enoki||
Peas, green, sweet, canned, sodium added, sugar added, drained and rinsed|Peas, tinned||
Eggs, Grade A, Large, egg whole|Egg|1 large egg|50.3
Eggs, Grade A, Large, egg white|Egg white|1 egg white|34
Eggs, Grade A, Large, egg yolk|Egg yolk|1 egg yolk|17
Chicken, broiler or fryers, breast, skinless, boneless, meat only, cooked, braised|Chicken breast, cooked||
Chicken, breast, boneless, skinless, raw|Chicken breast, raw||
Chicken, thigh, boneless, skinless, raw|Chicken thigh, skinless, raw||
Chicken, broilers or fryers, drumstick, meat only, cooked, braised|Chicken drumstick, meat only, cooked||
Chicken, ground, with additives, raw|Chicken mince, raw||
Turkey, ground, 93% lean, 7% fat, pan-broiled crumbles|Turkey mince, cooked||
Beef, ground, 90% lean meat / 10% fat, raw|Beef mince, 10% fat, raw||
Beef, ground, 80% lean meat / 20% fat, raw|Beef mince, 20% fat, raw||
Beef, top sirloin steak, raw|Beef sirloin steak, raw||
Beef, ribeye, steak, boneless, choice, raw|Beef rib-eye steak, raw||
Beef, tenderloin steak, raw|Beef fillet steak, raw||
Lamb, ground, raw|Lamb mince, raw||
Pork, chop, center cut, raw|Pork chop, raw||
Pork, ground, raw|Pork mince, raw||
Pork, belly, with skin, raw|Pork belly, raw||
Pork, cured, bacon, cooked, restaurant|Bacon, cooked||
Ham, sliced, pre-packaged, deli meat (96%fat free, water added)|Ham, sliced|1 slice|13.5
Frankfurter, beef, unheated|Frankfurter|1 frankfurter|48.6
Fish, salmon, Atlantic, farm raised, raw|Salmon, raw||
Fish, tuna, light, canned in water, drained solids|Tuna in water, drained|1 can|107
Tuna, ahi or yellowfin, frozen, wild caught|Tuna, yellowfin, raw||
Fish, cod, Atlantic, wild caught, raw|Cod, raw||
Snapper, frozen, wild caught|Snapper, raw||
Crustaceans, shrimp, farm raised, raw|Prawns, raw||
Squid (calamari), frozen, tubes only|Squid, raw||
Scallops, sea, frozen, wild caught|Scallops, raw||
Lentils, dry|Lentils, dry||
Chickpeas (garbanzo beans, bengal gram), canned, sodium added, drained and rinsed|Chickpeas, tinned, drained||
Beans, kidney, dark red, canned, sodium added, sugar added, drained and rinsed|Kidney beans, tinned, drained||
Beans, black, canned, sodium added, drained and rinsed|Black beans, tinned, drained||
Beans, cannellini, canned, sodium added, drained and rinsed|Cannellini beans, tinned, drained||
Milk, whole, 3.25% milkfat, with added vitamin D|Milk, whole|100 ml|100|1.03
Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D|Milk, 2% fat|100 ml|100|1.03
Milk, nonfat, fluid, with added vitamin A and vitamin D (fat free or skim)|Milk, skim (trim)|100 ml|100|1.03
Soy milk, unsweetened, plain, shelf stable|Soy milk, unsweetened|100 ml|100|1.03
Almond milk, unsweetened, plain, shelf stable|Almond milk, unsweetened|100 ml|100|1.01
Oat milk, unsweetened, plain, refrigerated|Oat milk, unsweetened|100 ml|100|1.03
Yogurt, plain, whole milk|Yoghurt, plain||||15
Yogurt, Greek, plain, whole milk|Yoghurt, Greek, plain||||15
Yogurt, Greek, plain, nonfat|Yoghurt, Greek, fat-free||||15
Cheese, cheddar|Cheddar cheese|1 slice|17
Cheese, mozzarella, low moisture, part-skim|Mozzarella||
Cheese, parmesan, grated|Parmesan, grated|1 tablespoon|7.6||7.6
Cheese, feta, whole milk, crumbled|Feta||
Cheese, swiss|Swiss cheese|1 slice|21.9
Cottage cheese, full fat, large or small curd|Cottage cheese||||14
Cream cheese, full fat, block|Cream cheese|1 tablespoon|14.5||14.5
Cream, heavy|Cream|100 ml|100|1
Cream, sour, full fat|Sour cream|1 tablespoon|12||12
Butter, stick, salted|Butter, salted|1 tablespoon|14.2||14.2
Oats, whole grain, rolled, old fashioned|Rolled oats, dry||||5.6
Rice, white, long grain, unenriched, raw|White rice, uncooked||
Rice, brown, long grain, unenriched, raw|Brown rice, uncooked||
Restaurant, Chinese, fried rice, without meat|Fried rice, takeaway|1 cup|133
Flour, wheat, all-purpose, unenriched, unbleached|Flour, white||||8
Flour, whole wheat, unenriched|Flour, wholemeal||||7.5
Nuts, almonds, whole, raw|Almonds||
Nuts, cashew nuts, raw|Cashews||
Nuts, walnuts, English, halves, raw|Walnuts||
Nuts, macadamia nuts, raw|Macadamias||
Nuts, pistachio nuts, raw|Pistachios||
Nuts, hazelnuts or filberts, raw|Hazelnuts||
Nuts, brazilnuts, raw|Brazil nuts||
Peanuts, raw|Peanuts||
Peanut butter, creamy|Peanut butter|1 tablespoon|16||16
Almond butter, creamy|Almond butter|1 tablespoon|16||16
Sesame butter, creamy|Tahini|1 tablespoon|15||15
Hummus, commercial|Hummus|1 tablespoon|17||17
Chia seeds, dry, raw|Chia seeds|1 tablespoon|10||10
Seeds, pumpkin seeds (pepitas), raw|Pumpkin seeds||||8
Seeds, sunflower seed, kernel, raw|Sunflower seeds||||8.5
Oil, olive, extra virgin|Olive oil|1 tablespoon (15 ml)|15|0.907
Oil, coconut|Coconut oil|1 tablespoon|13.6||13.6
Sugars, granulated|Sugar, white|1 teaspoon|4||12
Ketchup, restaurant|Tomato sauce (ketchup)|1 tablespoon|17||17
Mustard, prepared, yellow|Mustard|1 teaspoon|5.2||15.6
Sauce, salsa, ready-to-serve|Salsa|1 tablespoon|17.9||17.9
Sauce, pasta, spaghetti/marinara, ready-to-serve|Pasta sauce, tomato||||16
Olives, green, Manzanilla, stuffed with pimiento|Olives, green, stuffed|1 olive|3.2
Cookies, oatmeal, soft, with raisins|Oat and raisin biscuit|1 biscuit|27
Orange juice, no pulp, not fortified, not from concentrate, refrigerated|Orange juice|100 ml|100|1.04
Apple juice, with added vitamin C, from concentrate, shelf stable|Apple juice|100 ml|100|1.04
"""

def nutrient(food, *ids):
    """First USDA nutrient id that has a value, per 100 g."""
    for i in ids:
        for n in food["foodNutrients"]:
            if n.get("nutrient", {}).get("id") == i and n.get("amount") is not None:
                return max(0, n["amount"])  # USDA works out carbs by difference, so tiny negatives occur
    return None

rows, seen = [], set()
for line in PICK.strip().splitlines():
    source, name, serving, grams, density, spoon, *_ = line.split("|") + ["", ""]
    density, spoon = float(density or 1), float(spoon) if spoon.strip() else None
    food = by_name[tidy(source)]                       # KeyError here means a mistyped USDA name
    assert name not in seen, name
    seen.add(name)
    kcal = nutrient(food, 1008, 2048, 2047)
    protein, carbs, fat = nutrient(food, 1003), nutrient(food, 1005, 1050), nutrient(food, 1004, 1085)
    if kcal is None:                             # USDA lists no energy for plain oils and butter
        assert fat and fat > 80, name
        protein, carbs = protein or 0, carbs or 0
        kcal = 4 * protein + 4 * carbs + 9 * fat
    assert None not in (protein, carbs, fat), name
    # check the energy roughly matches the macros, to catch a wrong pick
    est = 4 * protein + 4 * carbs + 9 * fat
    assert abs(est - kcal) <= max(25, kcal * 0.25), (name, kcal, est)
    extra = [nutrient(food, 1079, 2033), nutrient(food, 2000, 1063), nutrient(food, 1258), nutrient(food, 1093)]
    r = lambda v: None if v is None else round(v * density, 1 if v >= 1 else 2)
    rows.append([food["fdcId"], name, serving or "100 g", float(grams) if grams else 100,
                 round(kcal * density), r(protein), r(carbs), r(fat), *map(r, extra), spoon])

rows.sort(key=lambda x: x[1].lower())
with open(OUT, "w") as f:
    f.write('// Everyday foods from USDA FoodData Central (Foundation Foods, April 2026, public domain).\n'
            '// Each row: USDA id, name, serving label, grams (or ml) in that serving, then values PER 100 g (or ml):\n'
            '// kcal, protein, carbs, fat, fibre, sugar, saturated fat (g) and sodium (mg), then what 1 tablespoon weighs in g. null = USDA has no value.\n'
            'const BASICS = [\n' + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n];\n")
print(len(rows), "foods written")
