"""The copy that runs inside Claude: a long session, the way a person would use it, checking what's shown and what's saved.
Claude's own services are replaced by claude_mock.js. Run it from anywhere: python3 tests/inside_claude_test.py"""
import re
from common import SHUT, PHONE, ROOT, SHOTS, chrome, errors, finish, listen, my_data, ok, serve

LABEL = str(SHOTS / "label.jpg")

with chrome() as b:
    ctx = b.new_context(**PHONE, service_workers="block")
    ctx.add_init_script((ROOT / "tests" / "claude_mock.js").read_text())
    my_data(ctx)
    pg = ctx.new_page()
    listen(pg)
    pg.goto(serve(ROOT))
    pg.wait_for_selector("#add-lunch")
    docs = lambda: pg.evaluate("Object.fromEntries(window.__docs)")
    lst = lambda name: {k.split("/")[-1]: v for k, v in docs().items() if f"/lists/{name}/" in k}
    day = lambda: next(iter(lst("days").values()), {"entries": [], "water": 0})
    shot = lambda n: pg.screenshot(path=f"{SHOTS}/{n}.png")
    pause = lambda ms=350: pg.wait_for_timeout(ms)
    def kcal():
        """The day's total, worked out from what's kept. The top of the diary has to show the same."""
        top = pg.inner_text(".big b").replace(",", "")
        kept = pg.evaluate("(list) => show(total(list).kcal).replace(/,/g, '')", lst("days").get(pg.get_attribute("#d-pick", "data-date"), {}).get("entries", []))
        return kept if kept == top else f"{kept}, but the top says {top}"
    wide = lambda: pg.evaluate("document.documentElement.scrollWidth - innerWidth")

    # first look
    pause(); shot("01-first")
    ok("first screen offers a new food and a backup", pg.is_visible("#hello-new") and pg.is_visible("#hello-restore")); ok("no scanning inside Claude, which has no camera", pg.locator("[data-do=scan]").count() == 0); ok("no sideways scroll", wide() <= 0, wide())

    # targets
    pg.click("#d-target")
    for k, v in dict(kcal=2100, protein=140, carbs=210, fat=70, water=2000).items():
        pg.fill(f"#g-{k}", str(v)); pg.press(f"#g-{k}", "Tab"); pause(150)
    ok("macro sum shown", "2,030 calories" in pg.inner_text("#g-sum"), pg.inner_text("#g-sum")); shot("02-targets")
    ok("typed calories are left alone", pg.input_value("#g-kcal") == "2100")
    pg.focus("#g-fat"); pg.fill("#g-fat", "80"); ok("suggestion follows typing", "2,120" in pg.inner_text("#g-sum"), pg.inner_text("#g-sum")); pg.fill("#g-fat", ""); ok("part of the macros says so", "protein and carbs: 1,400" in pg.inner_text("#g-sum"), pg.inner_text("#g-sum")); pg.fill("#g-fat", "70"); pg.press("#g-fat", "Tab"); pause()
    pg.click("#g-use"); pause(); ok("using it sets the target", docs()["data/users/u_test/targets"]["kcal"] == 2030 and "match" in pg.inner_text("#g-sum"), docs()["data/users/u_test/targets"]); shot("33-match")
    pg.click("#toast button"); pause(); ok("undo restores it", docs()["data/users/u_test/targets"]["kcal"] == 2100)
    pg.click("#t-diary"); pause()
    ok("targets shown in the header", "2,100 left" in pg.inner_text(".big p"), pg.inner_text(".big p"))

    # photo of a label -> form -> amount at 1 -> diary
    pg.evaluate("""window.__reply = {foods:[{name:"Weet-Bix",brand:"Sanitarium",serving:"2 biscuits",grams:33,kcal:117,protein:4.1,carbs:22.1,fat:0.5,fibre:3.3,sugar:0.9,satfat:0.1,sodium:89,barcode:"9400550619126",estimated:false}]}""")
    pg.click("#add-breakfast"); pause(); shot("03-add-empty")
    ok("opens on foods when there are no meals", pg.is_checked("[name=add-kind][value=food]"))
    ok("the log list has no ways to make a food", pg.locator("#sh-b #shoot, #sh-b #new-paste").count() == 0 and pg.inner_text("#sh-t") == "Log to Breakfast"); pg.click("#a-newfood"); shot("04-photo"); ok("Create food says it is not in the diary yet", "Log it when you eat it" in pg.inner_text("#sh-b"))
    from PIL import Image; Image.new("RGB", (3000, 4000), (200, 180, 60)).save(LABEL)
    pg.set_input_files("#shoot", LABEL); pause(120); shot("05-reading")
    pg.wait_for_selector("#f-name")
    asked = pg.evaluate("window.__asked.at(-1)")
    ok("photo shrunk and sent", asked["images"] == 1 and asked["imageTypes"][0][0] == "image/jpeg" and asked["imageTypes"][0][1] < 400000, asked["imageTypes"])
    ok("form filled from the photo", [pg.input_value(f"#f-{k}") for k in ("name", "brand", "serving", "grams", "kcal", "protein")] == ["Weet-Bix", "Sanitarium", "2 biscuits", "33", "117", "4.1"]); shot("06-form"); ok("fibre it isn't sure about is asked", pg.is_visible("#f-inside") and pg.locator("[name=f-in]:checked").count() == 0); pg.locator(".seg label:has([name=f-in])", has_text="Yes").click()
    pg.click("[data-do=saveForm]"); pg.wait_for_selector("#amt")
    ok("amount starts at 1", pg.input_value("#amt") == "1"); shot("07-amount"); ok("says it is saved, logging is separate", "Saved to your foods" in pg.inner_text("#sh-b") and pg.is_visible("#a-not") and not day()["entries"] and len(lst("foods")) == 1)
    pg.click("[data-do=more]"); ok("two servings shown live", pg.inner_text("#n-kcal") == "234", pg.inner_text("#n-kcal"))
    pg.click("#a-go"); pause()
    ok("logged twice the serving", kcal() == "234", kcal()); ok("saved in breakfast", day()["entries"][0]["slot"] == "breakfast" and day()["entries"][0]["amount"] == 2)

    # the annoyance: the next time must start at 1, not 2
    pg.click("#add-breakfast"); pause(); pg.click(".row[data-do=food]"); 
    ok("second time starts at 1 again", pg.input_value("#amt") == "1", pg.input_value("#amt"))
    pg.click(SHUT); pause()
    pg.click("#add-breakfast"); pause(); pg.click("[data-do=quick]"); pause()
    ok("Log on a row logs exactly 1", day()["entries"][-1]["amount"] == 1 and len(day()["entries"]) == 2)
    ok("list stays open after it", pg.is_visible("#add-q")); shot("08-quick")
    pg.click("#toast button"); pause(); ok("undo takes it out", len(day()["entries"]) == 1); pg.click(SHUT); pause()

    # starter food, search, grams
    pg.click("#add-snacks"); pause(); pg.fill("#add-q", "bana"); pause(150); shot("09-search")
    pg.click("text=Banana"); pause(150); ok("banana is 111.6 kcal", pg.inner_text("#n-kcal") == "111.6", pg.inner_text("#n-kcal"))
    pg.click("text=grams"); ok("switching to grams keeps the amount", pg.input_value("#amt") == "115")
    pg.fill("#amt", "50"); ok("50 g is 48.5 kcal", pg.inner_text("#n-kcal") == "48.5", pg.inner_text("#n-kcal"))
    pg.press("#amt", "Enter"); pause(); ok("grams saved", day()["entries"][-1]["unit"] == "g" and day()["entries"][-1]["amount"] == 50)
    ok("starter food copied to your foods", any(k.startswith("usda-") for k in lst("foods")))

    # liquids are in ml, including a copy saved before they were
    pg.evaluate("window.claude.use('db').then(d => d.doc('data/users/u_test/lists/foods/usda-1999631').set({name:'Almond milk, unsweetened',serving:'100 g',grams:100,kcal:15,protein:.56,carbs:.34,fat:1.2,used:5}))"); pause()
    pg.click("#add-snacks"); pause(); pg.fill("#add-q", "almond milk"); pause(150); pg.locator("#add-found .row").first.click(); pause(150); shot("34-ml")
    ok("almond milk starts at 100 ml", pg.input_value("#amt") == "100" and "ml" in pg.inner_text("#sh-b") and "grams" not in pg.inner_text("#sh-b"), pg.inner_text("#sh-b"))
    pg.click("[data-do=more]"); ok("drinks step by 50 ml", pg.input_value("#amt") == "150"); pg.fill("#amt", "250"); ok("250 ml is 37.5 kcal", pg.inner_text("#n-kcal") == "37.5", pg.inner_text("#n-kcal")); pg.click("#a-go"); pause()
    ok("diary says 250 ml", "250 ml" in pg.inner_text("#diary")); pg.locator("#diary .row", has_text="Almond milk").dblclick(); pause(150); pg.click("[data-do=amountRemove]"); pause()
    pg.click("#add-snacks"); pause(); pg.fill("#add-q", "spinach"); pause(150); pg.locator("#add-found .row").first.click(); ok("spinach is still in grams", pg.input_value("#amt") == "100" and "grams" in pg.inner_text("#sh-b")); pg.click(SHUT); pause()
    pg.click("#add-snacks"); pause(); pg.click("#a-newfood"); pg.click("#new-type"); [pg.fill(f"#f-{k}", v) for k, v in dict(name="Kombucha", serving="1 glass", grams="200", kcal="40").items()]; pg.select_option("#f-measure", "ml"); ok("ml fills in both spoons", [pg.input_value("#f-tea"), pg.input_value("#f-spoon")] == ["5", "15"] and "1 teaspoon is 5 ml" in pg.inner_text("#f-size"), pg.inner_text("#f-size")); shot("35-form"); pg.click("[data-do=saveForm]"); pg.wait_for_selector("#amt")
    ok("typed drink offers ml", pg.is_visible(".seg >> text=tablespoon (15 ml)")); n0 = len(day()["entries"]); pg.click("#a-not"); pause(); ok("Don't log it logs nothing, but keeps the food", len(day()["entries"]) == n0 and any(f["name"] == "Kombucha" and "spoon" not in f for f in lst("foods").values()) and not pg.is_visible("#sheet"))

    # New food from the Foods tab, with the spoon size checked by Claude and accepted or not
    pg.click("#t-foods"); pause(); ok("the button beside the title makes a food here", pg.inner_text("#top-add") == "Create food"); shot("38-foods"); pg.click("#top-add"); pause(150); shot("39-new"); pg.click("#new-type"); pause(150)
    pg.click("#f-ask"); ok("needs a name first", "name first" in pg.inner_text("#f-size")); [pg.fill(f"#f-{k}", v) for k, v in dict(name="MCT oil", serving="100 g", kcal="830", fat="93").items()]
    pg.evaluate("window.__reply = {grams:14,source:'https://www.example.com/mct'}"); pg.click("#f-ask"); pg.wait_for_selector("#f-use"); pg.locator("#f-size").scroll_into_view_if_needed(); shot("40-check")
    ok("answer in full words, ml and g", "1 tablespoon (15 ml) of MCT oil weighs about 14 g. 1 teaspoon (5 ml) is about 4.7 g." in pg.inner_text("#f-size") and "example.com" in pg.inner_text("#f-size"), pg.inner_text("#f-size")); ok("only a suggestion", pg.input_value("#f-spoon") == "")
    pg.click("#f-use"); ok("Use fills in both", [pg.input_value("#f-tea"), pg.input_value("#f-spoon")] == ["4.7", "14"] and not pg.is_visible("#f-use"))
    pg.fill("#f-tea", "5"); ok("teaspoon fills in the tablespoon", pg.input_value("#f-spoon") == "15"); pg.fill("#f-spoon", "14"); ok("and the other way", pg.input_value("#f-tea") == "4.7")
    pg.fill("#f-serving", "2 tablespoons"); pg.fill("#f-grams", "28"); ok("a serving in spoons works it out", pg.input_value("#f-spoon") == "14" and "Worked out" in pg.inner_text("#f-size") and not pg.is_visible("#f-ask")); pg.fill("#f-serving", "100 g"); pg.fill("#f-grams", ""); pg.fill("#f-spoon", "14"); n0 = len(day()["entries"])
    pg.evaluate("window.__error = {code:'rate_limited'}"); pg.click("#f-ask"); pause(500); ok("a failed check says why", "Claude limit" in pg.inner_text("#f-size"), pg.inner_text("#f-size")); pg.evaluate("window.__error = null")
    pg.click("[data-do=saveForm]"); pause(); mct = next(f for f in lst("foods").values() if f["name"] == "MCT oil"); ok("saved from Foods, nothing logged", mct["spoon"] == 14 and len(day()["entries"]) == n0 and not pg.is_visible("#sheet"), mct)
    pg.click("#t-diary"); pause(); ok("the big button logs here", pg.get_attribute("#t-add", "aria-label") == "Log to diary"); pg.click("#t-add"); pause(); pg.fill("#add-q", "mct"); pause(150); pg.locator("#add-found .row").first.click(); pause(150); pg.locator(".seg label", has_text="tablespoon").click(); ok("1 tablespoon of MCT oil is 14 g and 116.2 kcal", pg.inner_text("#n-size") == "1 tablespoon (14 g)" and pg.inner_text("#n-kcal") == "116.2", (pg.inner_text("#n-size"), pg.inner_text("#n-kcal"))); ok("no saved message for a food you already had", not pg.locator("#a-not").count()); pg.click(SHUT); pause()

    # spoons, always written in full with their weight
    pg.click("#add-breakfast"); pause(); pg.fill("#add-q", "peanut butter"); pause(150); pg.locator("#add-found .row", has_text="Peanut butter").click(); pause(150); shot("36-spoon")
    ok("peanut butter opens on 1 tablespoon (16 g)", pg.input_value("#amt") == "1" and pg.inner_text("#n-size") == "1 tablespoon (16 g)" and pg.inner_text("#n-kcal") == "94.2", (pg.inner_text("#n-size"), pg.inner_text("#n-kcal")))
    pg.click("[data-do=more]"); ok("two of them", pg.inner_text("#n-size") == "2 tablespoons (32 g)", pg.inner_text("#n-size")); pg.locator(".seg label", has_text="teaspoon").click(); ok("teaspoon is a third", pg.inner_text("#n-size") == "1 teaspoon (5.3 g)" and pg.inner_text("#n-kcal") == "31.4", (pg.inner_text("#n-size"), pg.inner_text("#n-kcal")))
    pg.fill("#amt", "2"); pg.click("#a-go"); pause(); ok("diary writes it out", "2 teaspoons (10.7 g)" in pg.inner_text("#diary"), pg.inner_text("#diary"))
    pg.locator("#diary .row", has_text="Peanut").dblclick(); pause(150); ok("editing keeps the spoon", pg.input_value("[name=unit]:checked") == "tsp" and pg.input_value("#amt") == "2"); pg.locator(".seg label", has_text="grams").click(); ok("spoon to grams", pg.input_value("#amt") == "10.67", pg.input_value("#amt")); pg.click("[data-do=amountRemove]"); pause()
    pg.click("#add-breakfast"); pause(); pg.fill("#add-q", "weet"); pause(150); pg.locator("#add-found .row").first.click(); pause(150); pg.click("[data-spoon]"); pause(150); ok("own food asks for the spoon weight", pg.is_visible("#f-spoon")); pg.fill("#f-spoon", "6"); pg.click("[data-do=saveForm]"); pause(); ok("then offers spoons", "teaspoon (2 g)" in pg.inner_text("#sh-b"), pg.inner_text("#sh-b")); shot("37-own"); pg.click(SHUT); pause()

    # paste from another AI: fills in by itself
    pg.click("#add-lunch"); pause(); pg.click("#a-newfood"); pg.click("#new-paste"); pause(); shot("10-paste")
    pg.focus("#paste")
    pg.evaluate("""() => { const t = document.getElementById("paste"); t.value = "| Food | Serving | Calories | Protein | Carbs | Fat |\\n|---|---|---|---|---|---|\\n| Chicken breast, grilled | 150 g | 248 | 46.5 | 0 | 5.4 |\\n| Rice, cooked | 1 bowl (180 g) | 234 | 4.9 | 51 | 0.5 |\\n| Avocado | 1/2 | 160 | 2 | 8.5 | 14.7 |"; t.dispatchEvent(new Event("input", {bubbles: true})); }""")
    pause(); ok("three foods found without pressing anything", "3 foods found" in pg.inner_text("#sh-t"), pg.inner_text("#sh-t"))
    pg.click("[data-do=fix][data-i='2']"); pause(150); pg.fill("#f-serving", "half an avocado"); pg.click("[data-do=saveForm]"); pause(150)
    ok("fix goes back to the list", "half an avocado" in pg.inner_text("#sh-b"))
    pg.check("#together"); pg.fill("#r-name", "Quick lunch"); shot("11-review")
    pg.click("#r-go"); pause(700)
    ok("saved as a meal", [m["name"] for m in lst("meals").values()] == ["Quick lunch"], lst("meals")); ok("back on the meals list", pg.is_checked("[name=add-kind][value=meal]"))

    # folders two deep, with a meal inside
    ok("no folder buttons while logging", pg.locator("#sh-b [data-do=newFolder]").count() == 0); pg.click(SHUT); pause(); pg.click("#t-foods"); pause()
    pg.click("#l-newfolder"); pause(150); pg.fill("#d-name", "Low carb meals"); pg.click("[data-do=saveFolder]"); pause()
    ok("new folder opens", "Low carb meals" in pg.inner_text(".path"), pg.inner_text("#lib-found"))
    pg.click("#l-newfolder"); pause(150); ok("inside the open folder by default", pg.eval_on_selector("#d-parent", "e => e.selectedOptions[0].text") == "Low carb meals")
    pg.fill("#d-name", "Ideal meals"); pg.press("#d-name", "Enter"); pause(); shot("12-folder")
    ok("path shows both folders", re.sub(r"\s+", " ", pg.inner_text(".path")) == "All meals Low carb meals Ideal meals", pg.inner_text(".path"))
    pg.click("#t-diary"); pause(); pg.click("#add-lunch"); pause()
    pg.click("#a-newmeal"); pause(150)
    ok("new meal starts in the open folder", pg.eval_on_selector("#m-folder", "e => e.selectedOptions[0].text") == "Low carb meals › Ideal meals")
    pg.fill("#m-name", "Wednesday lunch"); pg.click("[data-do=addItem]"); pause()
    ok("choosing foods for a meal hides meals", not pg.is_visible("[name=add-kind]") and pg.locator("#add-found [data-do=meal]").count() == 0)
    pg.fill("#add-q", "egg"); pause(150); pg.locator("#add-found .row", has_text="1 large egg").click(); pause(150)
    pg.click("[data-do=more]"); pg.click("[data-do=more]"); pg.click("#a-go"); pause(150)
    pg.click("[data-do=addItem]"); pause(150); pg.fill("#add-q", "spinach"); pause(150); pg.click("#add-found [data-do=quick]"); pause(150); shot("13-pick-for-meal"); pg.click("#sh-back"); pause(150)
    shot("14-meal"); ok("meal keeps its name and has both foods", pg.input_value("#m-name") == "Wednesday lunch" and pg.locator("#sh-b [data-do=item]").count() == 2)
    pg.click("[data-do=item][data-i='0']"); pause(150); ok("3 eggs in the meal", pg.input_value("#amt") == "3"); pg.click("#a-go"); pause(150)
    pg.click("[data-do=saveMeal]"); pause(600); shot("15-in-folder")
    ok("saved into the folder", "Wednesday lunch" in pg.inner_text("#add-found")); 
    pg.click("#add-found [data-do=quick]"); pause(); pg.click(SHUT); pause(); shot("16-diary")
    ent = [e for e in day()["entries"] if e.get("groupName") == "Wednesday lunch"]
    ok("meal logged as a group of 2 foods", len(ent) == 2 and ent[0]["amount"] == 3 and ent[0]["slot"] == "lunch", ent)
    ok("diary shows the meal's name", pg.locator("#diary [data-do=unfold]", has_text="Wednesday lunch").count() == 1)

    # adding again opens in the folder that was open last, even after a restart
    pg.click("#add-dinner"); pause(); ok("Log opens the last folder", "Ideal meals" in pg.inner_text(".path"), pg.inner_text("#add-found")); pg.click(SHUT)
    pause(); pg.reload(); pg.wait_for_selector("#add-dinner"); pause(500)
    pg.click("#t-add"); pause(); ok("still there after a restart", "Ideal meals" in pg.inner_text(".path"), pg.inner_text("#add-found"))
    ok("search still finds foods from inside a folder", (pg.fill("#add-q", "weet"), pause(150), "Weet-Bix" in pg.inner_text("#add-found"))[-1])
    pg.fill("#add-q", ""); pause(150); pg.click("#a-top"); pause(); shot("17-all-meals")
    ok("top level lists the folder and the loose meal", "Low carb meals" in pg.inner_text("#add-found") and "Quick lunch" in pg.inner_text("#add-found"))
    ok("folder counts nested meals", "1 meal" in pg.locator("#add-found .fold").inner_text())

    # whole meal, twice, into dinner
    pg.select_option("#to", "dinner"); pg.locator("#add-found [data-do=meal]", has_text="Quick lunch").click(); pause(); shot("18-meal-amount")
    ok("meal starts at 1 with its total", pg.input_value("#amt") == "1" and pg.inner_text("#n-kcal") == "642", pg.inner_text("#n-kcal")); ok("button follows the picked slot", pg.inner_text("#a-go") == "Log to Dinner")
    pg.click("[data-do=less]"); pg.click("#a-go"); pause(); half = [e for e in day()["entries"] if e.get("groupName", "").startswith("Quick lunch")]
    ok("half a meal halves each food", len(half) == 3 and all(e["amount"] == .5 for e in half) and half[0]["slot"] == "dinner", half)

    # open the group, edit one line, remove the meal, undo
    pg.locator("[data-do=unfold]", has_text="Quick lunch").click(); pause(150); shot("19-unfolded")
    pg.locator("#diary .in .row", has_text="Rice").dblclick(); pause(150); pg.fill("#amt", "2"); pg.select_option("#a-slot", "dinner"); pg.click("#a-go"); pause()
    ok("one line changed", next(e for e in day()["entries"] if e["name"] == "Rice, cooked")["amount"] == 2)
    n = len(day()["entries"]); r = pg.locator("#diary [data-do=unfold]", has_text="Quick lunch").bounding_box(); pg.mouse.move(r["x"] + 80, r["y"] + 15); pg.mouse.down(); pause(650); pg.mouse.up(); pause(); pg.click("#p-drop"); pause(); ok("meal removed", len(day()["entries"]) == n - 3); pg.click("#toast button"); pause(); ok("undo brings it back", len(day()["entries"]) == n)

    # water
    pg.click("#w-more"); pg.click("#w-more"); pg.click("#w-more"); pause(700); ok("three quick taps are three glasses", day()["water"] == 600, day()["water"])
    pg.click("#w-less"); pause(); ok("one glass off", day()["water"] == 400); ok("200 is only the placeholder", pg.input_value("#w-by") == "" and pg.get_attribute("#w-by", "placeholder") == "200")
    pg.fill("#w-by", "150"); pg.click("#w-more"); pause(); ok("your own amount", day()["water"] == 550 and pg.input_value("#w-by") == "150", day()["water"]); pg.click("#w-less"); pause(); ok("works both ways", day()["water"] == 400); pg.fill("#w-by", ""); pg.click("#w-more"); pause(); ok("emptied, it is 200 again", day()["water"] == 600); pg.click("#w-set"); pause(150); pg.fill("#w-ml", "1330"); pg.click("[data-do=saveWater]"); pause()
    ok("typed water total", day()["water"] == 1330 and "1,330" in pg.inner_text(".water")); ok("water left the entries alone", len(day()["entries"]) == n); shot("20-full-day")
    weigh = lambda text: (pg.click("#kg-set"), pause(), pg.fill("#kg-box", text), pg.click("[data-do=saveWeight]"), pause()); weigh("80.5"); ok("your weight is saved here too, beside the water", day()["weight"] == 80.5 and day()["water"] == 1330 and len(day()["entries"]) == n and "80.5 kg" in pg.inner_text(".water"), day())
    pg.click("#kg-set"); pause(600); ok("with this week's average", "This week\n80.5 kg" in pg.inner_text("#kg-weeks"), pg.inner_text("#kg-weeks")); pg.click(SHUT); pause(); weigh(""); ok("and taken away again, which leaves the rest", "weight" not in day() and day()["water"] == 1330 and len(day()["entries"]) == n, day())

    # typing in with kJ, and a clear message when something is missing
    pg.click("#add-snacks"); pause(); pg.fill("#add-q", "Tim Tam"); pause(150); pg.click("#a-newfood"); pg.click("#new-type"); pause(150)
    ok("typed search becomes the name", pg.input_value("#f-name") == "Tim Tam"); pg.click("[data-do=saveForm]"); ok("missing energy explained", pg.is_visible("#f-err"))
    pg.fill("#f-serving", "1 biscuit (18 g)"); pg.fill("#f-kcal", "400"); pg.select_option("#f-unit", "kJ"); pg.click("[data-do=saveForm]"); pg.wait_for_selector("#amt")
    ok("kJ converted", pg.inner_text("#n-kcal") == "95.6", pg.inner_text("#n-kcal")); ok("weight read from the serving", pg.is_visible("text=grams")); pg.click("#a-go"); pause()

    # ask Claude to find a food; stop; errors
    pg.click("#add-snacks"); pause(); pg.fill("#add-q", "big mac"); pause(150)
    pg.evaluate("""window.__reply = {foods:[{name:"Big Mac",brand:"McDonald's",serving:"1 burger",grams:215,kcal:550,protein:25,carbs:45,fat:30,source:"https://www.mcdonalds.com/nz/en-nz/product/big-mac.html"}]}""")
    pg.click("#a-ask"); pg.wait_for_selector("#f-name"); shot("21-found-online")
    ok("looked up on the web, source shown", pg.evaluate("window.__asked.at(-1).webSearch") and "mcdonalds.com" in pg.inner_text("#sh-b"))
    pg.click("#sh-back"); pause(); pg.evaluate("window.__slow = 3000"); pg.click("#a-newfood"); pg.set_input_files("#choose", [LABEL]); pause(500); pg.click("#sh-f [data-do=back]"); pause()
    ok("Stop cancels the request", pg.evaluate("window.__aborted") == 1 and pg.is_visible("#shoot + *") is not None)
    pg.evaluate("window.__slow = 100; window.__error = {code:'rate_limited'}"); pg.set_input_files("#choose", [LABEL]); pause(700)
    ok("limit reached is explained", "Claude limit" in pg.inner_text("#p-err"), pg.inner_text("#sh-b")); shot("22-limit"); pg.evaluate("window.__error = null"); pg.click(SHUT); pause()

    # Foods tab: edit, change of details must not rewrite the diary
    before = kcal(); pg.click("#t-foods"); pause(); shot("23-foods-tab"); pg.locator("[name=lib-kind][value=food]").check(force=True); pause(150); shot("24-foods-list")
    pg.locator("#lib-found .row", has_text="Weet-Bix").click(); pause(150); pg.fill("#f-kcal", "500"); pg.click("summary"); pg.fill("#f-start", "3"); pg.click("[data-do=saveForm]"); pause()
    pg.click("#t-diary"); pause(); ok("editing a food leaves past entries alone", kcal() == before, (before, kcal()))
    pg.click("#add-breakfast"); pause(); pg.fill("#add-q", "weet"); pause(150); pg.click("#add-found .row"); ok("your own starting amount is used", pg.input_value("#amt") == "3"); pg.click(SHUT); pause()

    # leaving an unsaved meal offers a way back; editing and removing folders
    pg.click("#t-foods"); pause(); pg.locator("[name=lib-kind][value=meal]").check(force=True); pause(150); pg.click("#top-add"); pause(150); pg.fill("#m-name", "Lost?"); pg.click("[data-do=addItem]"); pause(150); pg.fill("#add-q", "apple"); pause(150); pg.click("#add-found [data-do=quick]"); pg.click(SHUT); pause(); ok("the cross goes back to the meal first", pg.input_value("#m-name") == "Lost?"); pg.click(SHUT); pause()
    ok("unsaved meal can be reopened", pg.is_visible("#toast button")); pg.click("#toast button"); pause(); ok("nothing lost", pg.input_value("#m-name") == "Lost?" and pg.locator("[data-do=item]").count() == 1); pg.click("[data-do=saveMeal]"); pause()
    pg.locator("#lib-found .fold").first.click() if pg.locator("#lib-found .fold").count() else None; pause()
    if "Low carb" not in pg.inner_text("#lib-found .path"): pg.locator("#lib-found .fold").first.click(); pause()
    pg.click("#l-editfolder"); pause(150); shot("25-edit-folder"); pg.fill("#d-name", "Keto meals"); pg.click("[data-do=saveFolder]"); pause(); ok("folder renamed", "Keto meals" in pg.inner_text("#lib-found .path"))
    names = lambda: sorted(f["name"] for f in lst("folders").values()); pg.click("#l-editfolder"); pause(150); pg.click("[data-do=removeFolder]"); pause(900)
    ok("removing a folder keeps what was inside", names() == ["Ideal meals"] and len(lst("meals")) == 3 and "parent" not in next(iter(lst("folders").values())), (names(), lst("folders")))

    # products you've tried work here too
    pg.click("#t-tried"); pause(); ok("nothing to scan with here", pg.locator("[data-do=scan]").count() == 0 and "scan" not in pg.inner_text("#tr-found")); pg.click("#top-add"); pause(150); ok("nor beside the box for a barcode", pg.is_visible("#y-barcode") and pg.locator("[data-do=scanInto]").count() == 0); pg.fill("#y-name", "Vanilla shake"); pg.locator(".seg label", has_text="Don't buy again").click(); pg.locator(".seg label", has_text="gassy").click(); pg.click("[data-do=saveTried]"); pause()
    ok("a note is saved in Claude's database", [t["name"] + t["again"] + t["why"] for k, v in docs().items() if k.endswith("/tried") for t in v["list"]] == ["Vanilla shakenogassy"], docs().keys())

    # files, failure message, yesterday
    pg.click("#t-settings"); pause(); [pg.click(f"[data-do={x}]") or pause(200) for x in ("csvDiary", "csvFoods", "csvMeals")]; saved = pg.evaluate("window.__saved")
    ok("three spreadsheets", [f["filename"] for f in saved] == ["food-diary.csv", "my-foods.csv", "my-meals.csv"]); print(saved[0]["data"][:420]); print(saved[2]["data"][:300]); shot("26-settings")
    pg.click("#t-diary"); pause(); pg.evaluate("window.__failWrites = true"); pg.click("#w-more"); pause(); ok("a failed save says so", "didn't save" in pg.inner_text("#toast")); pg.evaluate("window.__failWrites = false")
    pg.click("#d-prev"); pause(); pg.wait_for_selector("body:not(.sliding)"); ok("yesterday is empty", kcal() == "0" and "Yesterday" in pg.inner_text(".pick")); pg.click("#d-next"); pause(); pg.wait_for_selector("body:not(.sliding)"); ok("back to today", kcal() == before)

    # swiped from the empty space under the last card, while the database is slow: the day opens at its end as soon as it's there
    pg.evaluate("window.claude.use('db').then((db) => { const [path, today] = [...window.__docs].filter(([p]) => p.includes('/lists/days/')).at(-1), d = new Date(today.date + 'T12:00Z'); d.setUTCDate(d.getUTCDate() - 1); const date = d.toISOString().slice(0, 10); return db.doc(path.replace(today.date, date)).set({ date, water: 0, entries: today.entries }); })"); pause(); pg.evaluate("window.__slowReads = 800; document.getElementById('toast').hidden = true; scrollTo(0, 99999)"); pause()
    touch = ctx.new_cdp_session(pg); [touch.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": 733}] if x else []}) or pause(12) for kind, x in (("touchStart", 70), *(("touchMove", 70 + 30 * i) for i in range(1, 6)), ("touchEnd", 0))]; pause(1700); end = pg.evaluate("[Math.round(scrollY), document.documentElement.scrollHeight - innerHeight]")
    ok("a day that takes a while to arrive opens at its end too", "Yesterday" in pg.inner_text(".pick") and pg.locator("#diary .row").count() > 3 and end[0] == end[1] > 50 and pg.locator(".side").count() == 0, (pg.inner_text(".pick"), end)); pg.evaluate("window.__slowReads = 0; scrollTo(0, 0)"); pg.click("#d-next"); pause(); pg.wait_for_selector("body:not(.sliding)"); pause()

    # small phone, dark theme, wide window
    pg.set_viewport_size({"width": 320, "height": 640}); pause(); ok("fits a 320 px phone", wide() <= 0, wide()); shot("27-320"); pg.click("#t-add"); pause(); shot("28-320-add"); ok("sheet fits too", pg.evaluate("(() => { const s = document.getElementById('sh-b'); return s.scrollWidth - s.clientWidth })()") <= 0); pg.click(SHUT)
    pg.set_viewport_size({"width": 390, "height": 844}); pg.emulate_media(color_scheme="dark"); pause(); shot("29-dark"); pg.click("#t-add"); pause(); shot("30-dark-add"); pg.click(SHUT); pg.click("#t-foods"); pause(); shot("31-dark-foods")
    pg.emulate_media(color_scheme="light"); pg.set_viewport_size({"width": 760, "height": 900}); pg.click("#t-diary"); pause(); shot("32-wide")
finish()
