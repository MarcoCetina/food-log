"""The phones it must work on: an iPhone in Safari, and a folding phone closed, open and on its side in Chrome or Samsung Internet (the same engine).
Safari here is its real engine on a computer. The iPhone's keyboard and the bar at its bottom edge are imitated, so a real phone is still worth a look.
Run it from anywhere: python3 tests/screens_test.py"""
from common import SHUT, PHONE, ROOT, SHOTS, browsers, finish, listen, my_data, ok, serve

IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1"
BAR = {"id": "bar", "name": "Protein bar with a rather long name, Salted caramel and hazelnut", "brand": "Acme", "shop": "MegaMart", "serving": "1 bar", "grams": 60, "kcal": 210, "protein": 20, "carbs": 18, "fat": 7}
NET = dict(BAR, id="net", name="Oat drink", source="https://world.openfoodfacts.org/product/1")
MEASURE = (ROOT / "tests" / "measure.js").read_text(encoding="utf8").split("\n", 1)[1]  # without its first comment
# whatever sticks out: the page or the sheet scrolling sideways, or a button that isn't completely on the screen across its width
OUT = """(() => { const s = document.getElementById("sh-b"), bad = [...document.querySelectorAll("button, select, input:not(.file)")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && (r.left < -11 || r.right > innerWidth + 1); });
  return [document.documentElement.scrollWidth - innerWidth, s.scrollWidth - s.clientWidth, ...bad.map((e) => e.id || e.textContent)].filter((x) => typeof x === "string" || x > 0); })()"""
BUTTON = "(() => { const r = document.querySelector('#sh-f .pri').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; })()"
# a screen that is still sliding in covers its neighbours, so wait until everything that ends has ended. A slow computer takes longer than any fixed pause
STILL = "Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))).then(() => {})"
# the red words at the bottom, the space to the orange button, whether they share a line, its size, and whether anything is cut off or needs a second line
BOTTOM = """(() => { const box = document.querySelector("#sheet[open] #sh-f") || document.getElementById("picks"), red = box.querySelector(".bad").getBoundingClientRect(), main = box.querySelector(".pri").getBoundingClientRect(), all = [...box.querySelectorAll("button")];
  return { red: all.find((b) => b.matches(".bad")).innerText, first: all[0].matches(".bad"), gap: Math.round(main.left - red.right), line: Math.abs(red.top + red.bottom - main.top - main.bottom) < 3, size: [Math.round(red.width), Math.round(red.height)], out: box.scrollWidth > box.clientWidth || box.querySelector("[role=status]")?.offsetHeight > 30 }; })()"""
looks = {}

with browsers() as (chrome, safari):
    site, webkit = serve(ROOT), safari()

    def open_on(browser, width, height, mine={}, **more):
        ctx = browser.new_context(**{**PHONE, "viewport": {"width": width, "height": height}, **more}, service_workers="block")
        my_data(ctx, BAR, NET, **mine)
        page = ctx.new_page()
        listen(page)
        page.goto(site)
        page.wait_for_selector("#diary section.meal")
        page.wait_for_timeout(250)
        return ctx, page

    for name, browser, width, height, more in [("iphone", webkit, 393, 660, {"user_agent": IPHONE}), ("iphone-side", webkit, 734, 340, {"user_agent": IPHONE}),
                                               ("iphone-duo-closed", webkit, 466, 678, {"user_agent": IPHONE}), ("iphone-duo-open", webkit, 669, 951, {"user_agent": IPHONE}), ("iphone-duo-side", webkit, 951, 669, {"user_agent": IPHONE}),  # sizes: getchonky.app/blog/iphone-duo-screen-sizes
                                               ("fold-closed", chrome, 360, 740, {}), ("fold-open", chrome, 752, 740, {}), ("fold-side", chrome, 840, 300, {}), ("fold-dark", chrome, 360, 740, {"color_scheme": "dark"}), ("small", chrome, 320, 640, {})]:
        ctx, pg = open_on(browser, width, height, **more)
        pause = lambda ms=200: pg.wait_for_timeout(ms)
        out, poor = {}, {}
        def look(screen):
            pause(); pg.evaluate(STILL); pg.screenshot(path=str(SHOTS / f"s-{name}-{screen}.png")); out.update({screen: pg.evaluate(OUT)} if pg.evaluate(OUT) else {}); wrong = pg.evaluate(MEASURE); poor.update({screen: wrong} if wrong else {})
        look("diary"); first = pg.locator("#t-diary").bounding_box(); ok(f"{name}: the button says Log", pg.inner_text("#t-add") == "Log"); pg.click("#t-add"); look("log")
        ok(f"{name}: a sheet opens on its title, with no box around the cross", pg.evaluate("document.activeElement.id") == "sh-t", pg.evaluate("document.activeElement.id"))
        looks[name] = pg.evaluate("(() => { const c = getComputedStyle(document.getElementById('to')); return [c.backgroundColor, c.appearance, c.borderTopWidth, c.borderRadius]; })()")
        pg.fill("#add-q", "yoghurt"); look("search"); ok(f"{name}: everyday foods say USDA", "· USDA" in pg.inner_text("#add-found .row small"), pg.inner_text("#add-found"))
        pg.fill("#add-q", "oat drink"); pause(); ok(f"{name}: a food from online says so", "Open Food Facts" in pg.inner_text("#add-found .row small"))
        pg.fill("#add-q", "salted"); pause(); ok(f"{name}: your own food doesn't", "USDA" not in pg.inner_text("#add-found .row small") and "Open" not in pg.inner_text("#add-found .row small"))
        pg.locator("#add-found .row").first.click(); look("amount"); top, bottom = pg.evaluate(BUTTON)
        ok(f"{name}: the button is on the screen, with room above it", bottom <= height and top > height * 0.6, (top, bottom))
        pg.click("#a-go"); look("logged"); ok(f"{name}: it logs", pg.inner_text(".big b") == "210")
        longest = """() => { const put = (q, text) => { for (const e of document.querySelectorAll(q)) e.textContent = text; }; put(".big b, .week li > span, #diary h2 > b", "4,888.8"); const p = document.querySelector(".big p"); if (p) p.firstChild.data = "1,888.8 over"; for (const d of document.querySelectorAll(".macros dd")) d.firstChild.data = "288.8 "; for (const s of document.querySelectorAll("#diary .pcf")) s.innerHTML = "<i>P</i> 288.8g <i>C</i> 288.8g <i>F</i> 188.8g"; }"""
        pg.evaluate(longest); look("longest"); pg.evaluate("phoneStore().then((s) => s.putOne('targets', { kcal: 1710, protein: 169, carbs: 110, fat: 66 }))"); pause()
        pg.evaluate("""() => { document.querySelector(".big b").textContent = "1,726.5"; document.querySelector(".big p").firstChild.data = "16.5 over"; for (const d of document.querySelectorAll(".macros dd")) { d.firstChild.data = "104.4 "; d.querySelector("small").textContent = "/ 110 g"; } }"""); look("targets")
        broken = pg.evaluate("""() => { const at = (e) => e.getBoundingClientRect(), b = at(document.querySelector(".big button")), p = at(document.querySelector(".big p")); return [innerWidth >= 360 && p.top >= b.bottom - 4, ...[...document.querySelectorAll(".macros dd")].map((d) => at(d.querySelector("small")).top > at(d).top + 14)]; }""")
        ok(f"{name}: a number stays on one line with its target, decimals and all", not any(broken), broken); pg.evaluate("phoneStore().then((s) => s.putOne('targets', { kcal: 1710, protein: 169, carbs: 110, fat: 66, fibre: 38 }))"); pause()
        pg.evaluate("""() => { for (const d of document.querySelectorAll(".macros dd")) d.firstChild.data = "104.4 "; }"""); look("four"); high = pg.evaluate("[...document.querySelectorAll('.four > div')].map((d) => Math.round(d.getBoundingClientRect().height))"); lines = pg.evaluate("[...document.querySelectorAll('.four dd > small:not(.over)')].map((s) => s.offsetHeight)")
        ok(f"{name}: four fit beside each other, each number and target on its own line", len(lines) == 4 and max(lines) < 24 and pg.evaluate("new Set([...document.querySelectorAll('.four > div')].map((d) => d.getBoundingClientRect().top)).size") == 1, (high, lines))
        pg.click("#t-add"); pause(); pg.fill("#add-q", "salted"); pause(); pg.locator("#add-found .row").first.click(); pause(); pg.evaluate("document.querySelectorAll('#n-rest dd').forEach((d) => { d.textContent = '104.4 g'; })"); look("amount-four")
        ok(f"{name}: four fit in the amount screen", pg.evaluate("[...document.querySelectorAll('#n-rest dd')].map((d) => d.offsetHeight < 30 && d.scrollWidth <= d.clientWidth).join()") == "true,true,true,true"); pg.click(SHUT); pause()
        # your weight and the water on one line, with numbers as long as they get, and the weeks behind it
        pg.evaluate("""async () => { const store = await phoneStore(), { date } = document.getElementById("d-pick").dataset, day = await store.day(date), back = (n) => { const d = new Date(date + "T12:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
          await store.putOne("targets", { kcal: 1710, water: 3000 }); await store.putMany("days", [7, 14, 21, 28, 35].map((n) => ({ id: back(n), date: back(n), water: 0, weight: 104.4, entries: day.entries }))); await store.put("days", date, { ...day, date, water: 2450, weight: 104.4 }); }"""); look("weight-line")
        fits = pg.evaluate("""() => { const at = (q) => { const g = document.createRange(); g.selectNodeContents(document.querySelector(q)); return g.getBoundingClientRect(); }, kg = at("#kg-set span"), ml = at("#w-set b"), goal = at("#w-set small"), drop = document.querySelector("#w-set").getBoundingClientRect(), pour = document.querySelector(".pour").getBoundingClientRect(), bar = document.querySelector("#w-set .bar");
          return { weight: kg.height < 24, number: ml.height < 24, target: goal.height < 24, apart: drop.left - kg.right >= 8, water: pour.left - Math.max(ml.right, goal.right) >= 6, bar: Math.abs(bar.firstChild.offsetWidth / bar.offsetWidth - 2450 / 3000) < 0.02, says: document.querySelector(".water").innerText.replace(/\\s+/g, " ") }; }"""); word = " water" if width >= 480 else ""
        ok(f"{name}: a weight, a lot of water and its target fit on the line, and only a phone leaves out the word", all(v for k, v in fits.items() if k != "says") and fits["says"] == f"104.4 kg 2,450 of 3,000 ml{word} ml", fits)
        pg.click("#kg-set"); pause(400); look("weight"); ok(f"{name}: a month of weeks, and a way to see more", pg.locator("#kg-weeks li").count() == 4 and pg.is_visible("#kg-more") and pg.is_visible("[data-do=saveWeight]"), pg.inner_text("#sh-b")); pg.click(SHUT); pause()
        pg.evaluate("phoneStore().then((s) => s.putOne('targets', {}))"); pause(); pg.click("#d-more"); pause(); pg.evaluate("[...document.querySelectorAll('.week li > span')].forEach((e) => { e.textContent = '4,888'; })"); pg.screenshot(path=str(SHOTS / f"{name}-longest-week.png")); tight = pg.evaluate("[...document.querySelectorAll('.week li > span')].filter((e, i, all) => i % 7 && e.getBoundingClientRect().left < 4 + (() => { const r = document.createRange(); r.selectNodeContents(all[i - 1]); return r.getBoundingClientRect().right; })() - (e.getBoundingClientRect().width - (() => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width; })()) / 2).length")
        ok(f"{name}: a week of the biggest numbers don't touch each other", tight == 0, tight); pg.click(SHUT); pause()
        pg.click("#d-pick"); look("calendar"); pg.click("#c-date"); look("calendar-typing"); pg.click(SHUT); pause(); pg.click("#d-protein"); look("protein"); pg.click(SHUT); pause()
        room = pg.evaluate("""() => { const m = document.getElementById("mini"), old = [m.className, m.innerHTML]; m.className = "on full"; m.querySelector(".wrap > span").innerHTML = '<span class="wd">Wed </span>30 Sept <b>4,888.8</b> <small class="cal">cal</small>'; m.querySelector(".pcf").innerHTML = "<i>P</i> 288.8g <i>C</i> 288.8g <i>F</i> 188.8g";
          const [a, b] = m.firstChild.children, r = [b.getBoundingClientRect().left - a.getBoundingClientRect().right, innerWidth - b.getBoundingClientRect().right, m.offsetHeight]; [m.className, m.innerHTML] = old; return r; }""")
        ok(f"{name}: the longest date and the biggest numbers fit in the small line", room[0] >= 6 and room[1] >= 15 and room[2] >= 44, room)
        pg.click("#t-foods"); look("foods"); pg.click("#top-add"); pause(); pg.click("#new-type"); look("form"); closed = pg.evaluate("getComputedStyle(document.querySelector('summary'), '::after').transform"); pg.click("summary"); look("details"); pg.fill("#f-carbs", "17"); pg.fill("#f-fibre", "16"); pg.locator(".seg label:has([name=f-in])", has_text="No").click(); pg.locator("#f-inside").scroll_into_view_if_needed(); look("fibre")
        ok(f"{name}: More details has the arrow, which turns", pg.evaluate("getComputedStyle(document.querySelector('summary'), '::after').content") == '""' and closed != pg.evaluate("getComputedStyle(document.querySelector('summary'), '::after').transform")); pg.click(SHUT); pg.click("#t-settings"); look("settings")
        ok(f"{name}: no main button in Settings, and the tabs stay put", not pg.is_visible("#t-add") and pg.locator("#top-add").count() == 0 and pg.locator("#t-diary").bounding_box() == first)
        ok(f"{name}: home screen advice only on an iPhone", (pg.locator("#d-home").count() == 1) == name.startswith("iphone"))
        pg.click("#t-tried"); look("tried"); pg.click("#top-add"); look("note"); pg.click(SHUT); pg.click("#t-diary"); pause()
        ok(f"{name}: no lines in the diary, under a category or between its foods", pg.evaluate("[...document.querySelectorAll('#diary *')].filter((e) => parseFloat(getComputedStyle(e).borderTopWidth) || parseFloat(getComputedStyle(e).borderBottomWidth)).map((e) => e.tagName).join()") == ""); r = pg.locator("#diary .row").first; r.evaluate("(e) => e.scrollIntoView({ block: 'center' })"); at = r.bounding_box(); pg.mouse.move(at["x"] + 60, at["y"] + 15); pg.mouse.down(); pause(600); pg.mouse.up(); look("choosing"); pg.click("[data-do=unpick]")
        ok(f"{name}: nothing sticks out", not out, out)
        ok(f"{name}: easy to read and to tap, with nothing overlapping", not poor, poor)
        ctx.close()
    ok("lists of choices look the same in every browser", len({str(v) for k, v in looks.items() if k != "fold-dark"}) == 1, looks)

    # the iPhone's keyboard covers the lower half instead of making the page shorter
    ctx, pg = open_on(webkit, 393, 660, user_agent=IPHONE); pg.click("#t-add"); pg.wait_for_timeout(200); pg.click("#a-newfood"); pg.wait_for_timeout(200); pg.click("#new-type"); pg.wait_for_timeout(200)
    keyboard = """([height, top]) => { for (const [k, v] of [["height", height], ["offsetTop", top], ["scale", 1]]) Object.defineProperty(visualViewport, k, { value: v, configurable: true }); visualViewport.dispatchEvent(new Event("resize")); }"""
    pg.evaluate(keyboard, [330, 40]); pg.wait_for_timeout(200); top, bottom = pg.evaluate(BUTTON); pg.screenshot(path=str(SHOTS / "s-iphone-keyboard.png"))
    ok("Save stays above the iPhone's keyboard", 40 < top and bottom <= 370, (top, bottom))
    pg.evaluate(keyboard, [660, 0]); pg.wait_for_timeout(200); ok("and goes back down after it", pg.evaluate(BUTTON)[1] > 600, pg.evaluate(BUTTON)); pg.click(SHUT); pg.wait_for_timeout(200)
    pg.click("#w-set"); pg.wait_for_timeout(250); pg.evaluate(keyboard, [330, 40]); pg.wait_for_timeout(200); top, bottom = pg.evaluate(BUTTON); panel = pg.locator("#sheet").bounding_box()
    ok("a small panel sits right on top of it", panel["y"] >= 40 and bottom <= 370 and round(panel["y"] + panel["height"]) == 370, (panel, top, bottom)); pg.evaluate(keyboard, [660, 0]); pg.click(SHUT); pg.wait_for_timeout(200)
    pg.click("#t-add"); pg.wait_for_timeout(250); pg.evaluate(keyboard, [330, 40]); pg.wait_for_timeout(200); ok("the menu makes room while you type a search", not pg.is_visible("#tabs")); pg.evaluate(keyboard, [660, 0]); pg.wait_for_timeout(200); ok("and comes back after", pg.is_visible("#t-diary"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(250); ok("the phone's back gesture puts the menu back too", not pg.is_visible("#sheet") and pg.locator("#sheet #tabs").count() == 0 and pg.is_visible("#t-add")); ctx.close()

    # logging to a day is still the Diary: its purple top and the menu stay, and it doesn't ask twice where the food goes
    for width, most in ((360, 0.4), (752, 0.36)):
        ctx, pg = open_on(chrome, width, 740); tall = pg.evaluate("document.getElementById('band').offsetHeight / innerHeight"); ok(f"{width}: the top leaves room for the foods", tall < most, tall)
        pause = lambda ms=250: pg.wait_for_timeout(ms); at = pg.locator("#t-diary").bounding_box(); pg.click("#add-lunch"); pause()
        ok(f"{width}: the category's own plus says where, without asking", pg.inner_text("#sh-t") == "Log to Lunch" and pg.locator("#to").count() == 0, pg.inner_text("#sh-t"))
        ok(f"{width}: the menu is there, in the same place, with Diary marked", pg.locator("#sheet #t-diary[aria-current]").bounding_box() == at and not pg.is_visible("#t-add"), (at, pg.locator("#t-diary").bounding_box()))
        ok(f"{width}: an arrow back to the diary, and no cross", pg.is_visible("#sh-back") and not pg.is_visible("#sh-x") and pg.get_attribute("#sh-back", "aria-label") == "Back to your diary"); pg.click("#sh-back"); pause(); ok(f"{width}: which goes back to it", not pg.is_visible("#sheet") and pg.is_visible("#t-add")); pg.click("#add-lunch"); pause()
        ok(f"{width}: the purple top is there", pg.evaluate("getComputedStyle(document.querySelector('#sheet .sh')).backgroundColor === getComputedStyle(document.getElementById('band')).backgroundColor"))
        ok(f"{width}: a word, not a plus, beside the calories", pg.inner_text("[data-do=quick] >> nth=0") == "Log"); pg.click("[data-do=quick] >> nth=0"); pause()
        ok(f"{width}: a short message, and the day's total follows", pg.inner_text("#toast span") == "Logged to Lunch" and pg.inner_text("#sh-s") == "Today · 210 calories", (pg.inner_text("#toast"), pg.inner_text("#sh-s")))
        pg.click("#t-diary"); pause(); ok(f"{width}: Diary goes back to it, and the menu too", not pg.is_visible("#sheet") and pg.locator("#sheet #tabs").count() == 0 and pg.is_visible("#t-add") and pg.locator("#diary .row").count() == 1)
        pg.click("#t-add"); pause(); ok(f"{width}: the big button lets you pick where", pg.inner_text("#sh-t").startswith("Log to") and pg.is_visible("#to")); pg.set_viewport_size({"width": width, "height": 380 if width < 560 else 230}); pause(); ok(f"{width}: Android's keyboard is up, so the menu makes room", not pg.is_visible("#tabs")); pg.set_viewport_size({"width": width, "height": 740}); pause()
        pg.click("#t-foods"); pause(); ok(f"{width}: another tab closes it and opens that one", not pg.is_visible("#sheet") and pg.is_visible("#lib-q")); ctx.close()

    # + Log floats above four even tabs, and never stays in the way of what you're reading
    for width, height in ((320, 640), (360, 740), (752, 740), (840, 300)):
        ctx, pg = open_on(chrome, width, height); pause = lambda ms=350: pg.wait_for_timeout(ms); away = lambda: not pg.is_visible("#t-add")
        tabs = [pg.locator(f"#t-{t}").bounding_box() for t in ("diary", "foods", "tried", "settings")]; box = pg.locator("#t-add").bounding_box()
        ok(f"{width}: four even tabs, with + Log above them on the right", max(t["width"] for t in tabs) - min(t["width"] for t in tabs) < 1 and box["y"] + box["height"] < pg.locator("#tabs").bounding_box()["y"] and box["x"] > width / 2, (tabs, box))
        pg.click("#add-lunch"); pause()
        for _ in range(8): pg.click("[data-do=quick] >> nth=0"); pause(60)
        pg.click("#sh-back"); pause(); ok(f"{width}: still there after logging", not away()); pg.click("#t-add"); pause(); pg.locator("#add-found .row").first.click(); pause(); pg.click("#a-go"); pause()
        note, box = pg.locator("#toast").bounding_box(), pg.locator("#t-add").bounding_box(); ok(f"{width}: a message leaves + Log free", note["x"] + note["width"] <= box["x"] or note["y"] + note["height"] <= box["y"], (note, box)); pg.screenshot(path=str(SHOTS / f"s-float-{width}.png"))
        pg.evaluate("scrollTo(0, 0)"); pause(); pg.mouse.move(width / 2, height / 2); pg.mouse.wheel(0, 40); pause(); pg.mouse.wheel(0, 160); pause(); ok(f"{width}: gone while you read down", away()); pg.screenshot(path=str(SHOTS / f"s-float-{width}-reading.png"))
        pg.mouse.wheel(0, -60); pause(); ok(f"{width}: back when you scroll up a little", not away())
        pg.mouse.wheel(0, 9000); pause(); last = pg.evaluate("Math.max(...[...document.querySelectorAll('#view *')].map((e) => e.getBoundingClientRect().bottom))")
        ok(f"{width}: there at the end, with nothing under it", not away() and last <= pg.locator("#t-add").bounding_box()["y"], (last, pg.locator("#t-add").bounding_box())); room = pg.locator("#tabs").bounding_box()["y"] - last; pg.evaluate("document.getElementById('toast').hidden = true"); ok(f"{width}: and beside it there's room for a finger that goes to another day", room >= 60 and pg.evaluate("([x, y]) => document.elementFromPoint(x, y).contains(document.getElementById('view'))", [width * 0.4, last + room / 2]), room); pg.screenshot(path=str(SHOTS / f"s-float-{width}-end.png"))
        ctx.close()

    # the meal's own name stays on top while you go through its foods
    ctx, pg = open_on(chrome, 360, 740); pause = lambda ms=250: pg.wait_for_timeout(ms); long = "Morning Smoothie with Strawberries, Acme Chocolate"
    pg.click("#t-foods"); pause(); pg.locator("#view .seg label", has_text="Meals").click(); pg.click("#top-add"); pause(); ok("a meal without a name yet", pg.inner_text("#sh-t") == "Create meal"); pg.fill("#m-name", long); ok("its name shows on top as you type", pg.inner_text("#sh-t") == f"Create {long}")
    pg.click("[data-do=addItem]"); pause()
    for _ in range(9): pg.click("#add-found [data-do=quick] >> nth=0"); pause(40)
    pg.click("#sh-back"); pause(); pg.click("[data-do=saveMeal]"); pause(); pg.locator("#lib-found .row", has_text=long).click(); pause(); pg.evaluate("document.getElementById('sh-b').scrollTop = 9999"); pause()
    title = pg.locator("#sh-t"); ok("editing it, scrolled to the end: the whole name is still there", title.inner_text() == f"Edit {long}" and title.is_visible() and title.evaluate("(e) => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().top >= 0 && document.getElementById('sh-b').scrollTop > 100"), title.inner_text())
    pg.evaluate(STILL); wrong = pg.evaluate(MEASURE); ok("and it's easy to read", not wrong, wrong); pg.screenshot(path=str(SHOTS / "s-edit-meal.png")); ctx.close()

    # what deletes or removes is in the same place everywhere: red words on the left, 24 px from the orange button. And never where "Yes, delete" comes
    mine = {"folders": [{"id": "gym", "name": "Gym"}], "meals": [{"id": "mix", "name": "Bar and drink", "items": [["bar", "1 serving"], ["net", "1 serving"]]}], "tried": [{"id": "mint", "name": "Mint bar", "again": "no", "at": "2026-12-01"}]}
    for name, browser, width, height, more in (("iphone", webkit, 393, 660, {"user_agent": IPHONE}), ("fold-closed", chrome, 360, 740, {}), ("fold-open", chrome, 752, 740, {}), ("fold-side", chrome, 840, 300, {}), ("small", chrome, 320, 640, {})):
        ctx, pg = open_on(browser, width, height, mine, **more); pause = lambda ms=250: pg.wait_for_timeout(ms); seen, poor = {}, {}
        def bottom(what): pause(); pg.evaluate(STILL); seen[what] = pg.evaluate(BOTTOM); wrong = pg.evaluate(MEASURE); poor.update({what: wrong} if wrong else {}); pg.screenshot(path=str(SHOTS / f"s-{name}-bottom-{what}.png"))
        def asks(what, button):  # tap where Delete was again, once the half second is over
            r = pg.locator(button).bounding_box(); pg.click(button); pause(700); at = pg.evaluate("([x, y, w, h]) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => document.elementFromPoint(x + 1 + (w - 2) * i / 2, y + 1 + (h - 2) * j / 2)?.id))", [r["x"], r["y"], r["width"], r["height"]])
            ok(f"{name}: a late second tap on Delete can't delete a {what}", "sure" not in at and pg.is_visible("#sure"), at); pg.click("#unsure"); pause()
        pg.click("#add-lunch"); pause(); pg.fill("#add-q", "salted"); pause(); pg.locator("#add-found [data-do=quick]").first.click(); pause(); pg.click("#sh-back"); pause(); pg.locator("#diary .row").first.dblclick(); bottom("amount"); pg.click(SHUT); pause()
        r = pg.locator("#diary .row").first; r.evaluate("(e) => e.scrollIntoView({ block: 'center' })"); at = r.bounding_box(); pg.mouse.move(at["x"] + 60, at["y"] + 15); pg.mouse.down(); pause(600); pg.mouse.up(); bottom("choosing"); pg.click("[data-do=unpick]"); pause()
        pg.click("#t-foods"); pause(); pg.locator("#view .seg label", has_text="Foods").click(); pause(); pg.locator("#lib-found .row").first.click(); bottom("food"); asks("food", "#f-delete"); pg.click(SHUT); pause()
        pg.locator("#view .seg label", has_text="Meals").click(); pause(); pg.locator("#lib-found .row", has_text="Bar and drink").click(); bottom("meal"); asks("meal", "#m-delete"); pg.locator(".inmeal .row").first.click(); bottom("meal-amount"); pg.click(SHUT); pause(); pg.click(SHUT); pause()
        pg.locator("#lib-found .row, #lib-found [data-do=folder]", has_text="Gym").first.click(); pause(); pg.click("[data-do=editFolder]"); bottom("folder"); pg.click(SHUT); pause()
        pg.click("#t-tried"); pause(); pg.locator("#tr-found .row", has_text="Mint").click(); bottom("note"); pg.click(SHUT); ctx.close()
        ok(f"{name}: Delete and Remove are on the left, 24 px from the orange button, on one line", len(seen) == 7 and all(b["gap"] == 24 and b["line"] and not b["out"] and b["red"] in ("Delete", "Remove") and min(b["size"]) >= 44 and b["size"][0] >= 64 and b["first"] == (k != "choosing") for k, b in seen.items()), seen)
        ok(f"{name}: and all of it is easy to read and to tap", not poor, poor)

    # small tasks get a small panel, and the main button is always the last thing on the screen
    ctx, pg = open_on(chrome, 360, 740); pause = lambda ms=250: pg.wait_for_timeout(ms)
    def panel(what, *taps):
        for t in taps: pg.click(t); pause()
        box, main = pg.locator("#sheet").bounding_box(), pg.locator("#sh-f .pri")
        ok(f"{what}: a panel at the bottom, with its one main button there", box["height"] < 520 and round(box["y"] + box["height"]) == 740 and main.count() == 1 and pg.locator("#sh-b .pri").count() == 0 and main.bounding_box()["width"] > 320, box); pg.click(SHUT); pause()
    panel("water", "#w-set"); panel("weight", "#kg-set"); panel("create food", "#t-foods", "#top-add"); pg.locator("#view .seg label", has_text="Meals").click(); panel("create folder", "#l-newfolder"); panel("backup", "#t-settings", "#d-backup"); panel("restore", "#d-restore")
    # the switch between meals and foods: the chosen side is filled in, and the button beside the title adds what it shows
    pg.click("#t-foods"); pause(); fill = "(name) => getComputedStyle([...document.querySelectorAll('#view .seg label')].find((l) => l.innerText === name)).backgroundColor"
    for shown, other, made in (("Meals", "Foods", "Create meal"), ("Foods", "Meals", "Create food")):
        pg.locator("#view .seg label", has_text=shown).click(); pause(); ok(f"{shown}: filled in, and the other isn't", pg.evaluate(fill, shown) == "rgb(69, 26, 76)" and pg.evaluate(fill, other) == "rgba(0, 0, 0, 0)", (pg.evaluate(fill, shown), pg.evaluate(fill, other)))
        pg.click("#top-add"); pause(); ok(f"{shown}: the button says {made}, and so does what it opens", pg.inner_text("#top-add") == made == pg.inner_text("#sh-t"), (pg.inner_text("#top-add"), pg.inner_text("#sh-t"))); pg.click(SHUT); pause()
    pg.locator("#view .seg label", has_text="Meals").click(); pg.fill("#lib-q", "zzz"); pause(); ok("a search looks through both, so the switch is away and the button is for a food", not pg.is_visible("#view .seg") and pg.inner_text("#top-add") == "Create food")
    pg.fill("#lib-q", ""); pause(); ok("and it comes back as you left it", pg.is_visible("#view .seg") and pg.is_checked("[name=lib-kind][value=meal]") and pg.inner_text("#top-add") == "Create meal")
    # the top of Foods and Tried: the title over a short line, and the button halfway beside both
    head = """() => { const box = (q) => document.querySelector(q).getBoundingClientRect(), t = box(".titled > div"), b = box("#top-add"), w = box(".titled"), p = document.querySelector(".titled p");
      return { says: p.innerText, middle: Math.abs(t.top + t.bottom - b.top - b.bottom) < 2, beside: b.left >= t.right + 7, under: b.top >= t.bottom + 7, tall: b.height, inside: b.right <= w.right + 1 && t.right <= w.right + 1 && p.scrollWidth <= p.clientWidth, corner: getComputedStyle(document.getElementById("top-add")).borderRadius }; }"""
    for tab, says in (("#t-tried", "Would you buy it again?"), ("#t-foods", "Save and organise")):
        pg.click(tab); pause()
        for width in (360, 320): pg.set_viewport_size({"width": width, "height": 740}); pause(); h = pg.evaluate(head); ok(f"{tab} at {width}: a short line under the title, and the button halfway beside both", h["says"] == says and h["middle"] and h["beside"] and h["inside"] and h["tall"] >= 48 and h["corner"] == "12px", h)
        pg.set_viewport_size({"width": 250, "height": 740}); pause(); h = pg.evaluate(head); ok(f"{tab}: without room, the button goes under them", h["under"] and h["inside"] and h["tall"] >= 48, h); pg.set_viewport_size({"width": 360, "height": 740}); pause()
    pg.locator("#view .seg label", has_text="Foods").click(); pause(); ok("the same line for foods as for meals", pg.inner_text(".titled p") == "Save and organise" and pg.inner_text("#top-add") == "Create food"); pg.locator("#view .seg label", has_text="Meals").click(); pause()
    # Log is for the diary and nowhere else, and Create never touches it: another word, another colour, another place
    ok("no Log in Foods, and Create isn't orange or at the bottom", not pg.is_visible("#t-add") and pg.evaluate("getComputedStyle(document.getElementById('top-add')).backgroundColor") == "rgb(255, 255, 255)" and pg.locator("#top-add").bounding_box()["y"] < 100)
    pg.click("#t-tried"); pause(); ok("nor in Tried", not pg.is_visible("#t-add") and pg.inner_text("#top-add") == "Add note"); pg.click("#t-diary"); pause(); ok("and no Create or Add in the Diary", pg.is_visible("#t-add") and pg.locator("#top-add").count() == 0 and not any("Add" in x or "Create" in x for x in pg.locator("#tabs, #diary section.meal").all_inner_texts()))
    pg.click("#t-foods"); pause(); pg.locator("#view .seg label", has_text="Foods").click(); pg.click("#top-add"); pause(); pg.click("#new-type"); pause(); pg.fill("#f-name", "Pear"); pg.fill("#f-kcal", "57"); pg.click("[data-do=saveForm]"); pause()
    ok("creating a food leaves the day alone", "Pear" in pg.inner_text("#lib-found") and (pg.click("#t-diary"), pause(), pg.inner_text(".big b"))[-1] == "0", pg.inner_text("#top")); pg.click("#t-settings"); pause()
    # adding to a meal says its name, once it has one
    pg.click("#t-foods"); pause(); pg.locator("#view .seg label", has_text="Meals").click()
    for typed, said in (("", "this meal"), ("Ideal <b>dinner</b> ", "Ideal <b>dinner</b>")):
        pg.click("#top-add"); pause(); pg.fill("#m-name", typed); pg.click("[data-do=addItem]"); pause(); title = pg.inner_text("#sh-t"); pg.click("#add-found [data-do=quick] >> nth=0"); pause(); note = pg.inner_text("#toast span")
        pg.locator("#add-found .row").first.click(); pause(); ok(f"it says {said}, on top, on the button and after", (title, pg.inner_text("#a-go")) == (f"Add to {said}", f"Add to {said}") and note.endswith(f" added to {said}") and not note.startswith(" "), (title, pg.inner_text("#a-go"), note)); pg.click("#a-go"); pause(); pg.click(SHUT); pause()
    pg.click("#t-settings"); pause()
    # on a computer, where a scroll bar takes up room: every day is right under its name
    for width in (400, 640, 1280):
        wide, page = open_on(chrome, width, 700, is_mobile=False, has_touch=False); page.click("#d-pick"); page.wait_for_timeout(300)
        off = page.evaluate("""() => { const mid = (e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; }, names = [...document.querySelectorAll(".wk span")].map(mid); return Math.max(...[...document.querySelectorAll("#c-list .days button")].map((b) => Math.abs(mid(b.querySelector("span")) - names[(new Date(b.dataset.date + "T12:00").getDay() + 6) % 7]))); }""")
        was = page.evaluate("document.getElementById('c-list').scrollTop"); page.mouse.move(width / 2, 350); page.mouse.wheel(0, -300); page.wait_for_timeout(300)
        ok(f"calendar on a computer, {width} wide: the days are under their names, and the wheel scrolls it", off < 0.6 and page.evaluate("document.getElementById('c-list').scrollTop") < was, off); page.screenshot(path=str(SHOTS / f"calendar-computer-{width}.png"))
        round_ = page.evaluate("getComputedStyle(document.getElementById('c-today')).borderRadius"); page.click("#c-date"); ok("its button and its box have the same corners as everywhere", (round_, page.evaluate("getComputedStyle(document.getElementById('c-type')).borderRadius")) == ("12px", "12px"), round_); wide.close()

    # over a target, in words, with the same decimal as the food
    for k, v in (("kcal", 200), ("fat", 5), ("protein", 90)): pg.fill(f"#g-{k}", str(v)); pg.press(f"#g-{k}", "Tab"); pause(150)
    pg.click("#t-diary"); pause(); pg.click("#t-add"); pause(); pg.fill("#add-q", "salted"); pause(); pg.locator("#add-found .row").first.click(); pause(); pg.fill("#amt", "1.07"); pause(100)
    ok("a food keeps its decimal", pg.inner_text("#n-kcal") == "224.7", pg.inner_text("#n-kcal")); pg.click("#a-go"); pause()
    ok("so does the day, and it says what's over", pg.inner_text(".big b") == "224.7" and "24.7 over" in pg.inner_text(".big p") and pg.locator(".macros .over").all_inner_texts() == ["2.5 g over"], pg.inner_text("#top"))
    ctx.close(); ctx, pg = open_on(chrome, 360, 740, reduced_motion="reduce"); pg.click("#add-lunch"); ok("nothing moves for someone who asked for less motion", pg.evaluate("document.getAnimations().length") == 0); ctx.close()

    # opening and closing the phone halfway through something, then the edges and the small water buttons
    ctx, pg = open_on(chrome, 360, 740); pg.click("#t-add"); pg.wait_for_timeout(200); pg.fill("#add-q", "salted"); pg.wait_for_timeout(200); pg.locator("#add-found .row").first.click(); pg.wait_for_timeout(200); pg.fill("#amt", "2.5")
    for width in (752, 360): pg.set_viewport_size({"width": width, "height": 740}); pg.wait_for_timeout(200)
    ok("unfolding the phone keeps what you were typing", pg.input_value("#amt") == "2.5" and pg.inner_text("#sh-t").startswith("Protein bar"))
    cdp = ctx.new_cdp_session(pg); cdp.send("Emulation.setSafeAreaInsetsOverride", {"insets": {"top": 0, "bottom": 34, "left": 0, "right": 0}}); pg.wait_for_timeout(200)
    ok("the button is clear of the bar at the bottom edge", pg.evaluate(BUTTON)[1] <= 740 - 34, pg.evaluate(BUTTON)); pg.click(SHUT); pg.wait_for_timeout(200)
    ok("so are the tabs", pg.evaluate("document.getElementById('t-diary').getBoundingClientRect().bottom") <= 740 - 34)
    reach = """(id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = (x, y) => e.contains(document.elementFromPoint(x, y)); let w = 0, h = 0;
      for (let i = -40; i <= 40; i++) { w += hit(x + i, y); h += hit(x, y + i); } return [w, h]; }"""
    ok("the water buttons take a tap 44 px wide and high", all(n >= 43 for i in ("w-less", "w-more") for n in pg.evaluate(reach, i)), [pg.evaluate(reach, i) for i in ("w-less", "w-more")])
    box = pg.locator("#t-add").bounding_box(); pg.mouse.move(box["x"] + 20, box["y"] + 20); pg.mouse.down(); pg.wait_for_timeout(200)
    ok("a button shows it's being pressed", float(pg.evaluate("getComputedStyle(document.getElementById('t-add')).opacity")) < 0.9); pg.mouse.up(); ctx.close()
    webkit.close()
finish()
