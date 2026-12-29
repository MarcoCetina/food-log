"""The phones it must work on: an iPhone in Safari, and a folding phone closed, open and on its side in Chrome or Samsung Internet (the same engine).
Safari here is its real engine on a computer. The iPhone's keyboard and the bar at its bottom edge are imitated, so a real phone is still worth a look.
Run it from anywhere: python3 tests/screens_test.py"""
from common import PHONE, ROOT, SHOTS, browsers, finish, listen, my_data, ok, serve

IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1"
BAR = {"id": "bar", "name": "Protein bar with a rather long name, Salted caramel and hazelnut", "brand": "Acme", "shop": "MegaMart", "serving": "1 bar", "grams": 60, "kcal": 210, "protein": 20, "carbs": 18, "fat": 7}
NET = dict(BAR, id="net", name="Oat drink", source="https://world.openfoodfacts.org/product/1")
MEASURE = (ROOT / "tests" / "measure.js").read_text(encoding="utf8").split("\n", 1)[1]  # without its first comment
# whatever sticks out: the page or the sheet scrolling sideways, or a button that isn't completely on the screen across its width
OUT = """(() => { const s = document.getElementById("sh-b"), bad = [...document.querySelectorAll("button, select, input:not(.file)")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && (r.left < -11 || r.right > innerWidth + 1); });
  return [document.documentElement.scrollWidth - innerWidth, s.scrollWidth - s.clientWidth, ...bad.map((e) => e.id || e.textContent)].filter((x) => typeof x === "string" || x > 0); })()"""
BUTTON = "(() => { const r = document.querySelector('#sh-f .pri').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; })()"
looks = {}

with browsers() as (chrome, safari):
    site, webkit = serve(ROOT), safari()

    def open_on(browser, width, height, **more):
        ctx = browser.new_context(**{**PHONE, "viewport": {"width": width, "height": height}, **more}, service_workers="block")
        my_data(ctx, BAR, NET)
        page = ctx.new_page()
        listen(page)
        page.goto(site)
        page.wait_for_selector("#diary section.meal")
        page.wait_for_timeout(250)
        return ctx, page

    for name, browser, width, height, more in [("iphone", webkit, 393, 660, {"user_agent": IPHONE}), ("iphone-side", webkit, 734, 340, {"user_agent": IPHONE}),
                                               ("fold-closed", chrome, 360, 740, {}), ("fold-open", chrome, 752, 740, {}), ("fold-side", chrome, 840, 300, {}), ("fold-dark", chrome, 360, 740, {"color_scheme": "dark"}), ("small", chrome, 320, 640, {})]:
        ctx, pg = open_on(browser, width, height, **more)
        pause = lambda ms=200: pg.wait_for_timeout(ms)
        out, poor = {}, {}
        def look(screen):
            pause(); pg.screenshot(path=str(SHOTS / f"s-{name}-{screen}.png")); out.update({screen: pg.evaluate(OUT)} if pg.evaluate(OUT) else {}); wrong = pg.evaluate(MEASURE); poor.update({screen: wrong} if wrong else {})
        look("diary"); first = pg.locator("#t-diary").bounding_box(); ok(f"{name}: the button says Log", pg.inner_text("#t-add") == "Log"); pg.click("#t-add"); look("log")
        ok(f"{name}: a sheet opens on its title, with no box around the cross", pg.evaluate("document.activeElement.id") == "sh-t", pg.evaluate("document.activeElement.id"))
        looks[name] = pg.evaluate("(() => { const c = getComputedStyle(document.getElementById('to')); return [c.backgroundColor, c.appearance, c.borderTopWidth, c.borderRadius]; })()")
        pg.fill("#add-q", "yoghurt"); look("search"); ok(f"{name}: everyday foods say USDA", "· USDA" in pg.inner_text("#add-found .row small"), pg.inner_text("#add-found"))
        pg.fill("#add-q", "oat drink"); pause(); ok(f"{name}: a food from online says so", "Open Food Facts" in pg.inner_text("#add-found .row small"))
        pg.fill("#add-q", "salted"); pause(); ok(f"{name}: your own food doesn't", "USDA" not in pg.inner_text("#add-found .row small") and "Open" not in pg.inner_text("#add-found .row small"))
        pg.locator("#add-found .row").first.click(); look("amount"); top, bottom = pg.evaluate(BUTTON)
        ok(f"{name}: the button is on the screen, with room above it", bottom <= height and top > height * 0.6, (top, bottom))
        pg.click("#a-go"); look("logged"); ok(f"{name}: it logs", pg.inner_text(".big b") == "210")
        pg.click("#t-foods"); look("foods"); pg.click("#t-add"); pause(); pg.click("#new-type"); look("form"); closed = pg.evaluate("getComputedStyle(document.querySelector('summary'), '::after').transform"); pg.click("summary"); look("details")
        ok(f"{name}: More details has the arrow, which turns", pg.evaluate("getComputedStyle(document.querySelector('summary'), '::after').content") == '""' and closed != pg.evaluate("getComputedStyle(document.querySelector('summary'), '::after').transform")); pg.click("#sh-x"); pg.click("#t-settings"); look("settings")
        ok(f"{name}: no main button in Settings, and the tabs stay put", not pg.is_visible("#t-add") and pg.locator("#t-diary").bounding_box() == first)
        ok(f"{name}: home screen advice only on an iPhone", (pg.locator("#d-home").count() == 1) == name.startswith("iphone"))
        pg.click("#t-tried"); look("tried"); pg.click("#t-add"); look("note"); pg.click("#sh-x"); pg.click("#t-diary"); pause(); r = pg.locator("#diary .row").first; r.scroll_into_view_if_needed(); at = r.bounding_box(); pg.mouse.move(at["x"] + 60, at["y"] + 15); pg.mouse.down(); pause(600); pg.mouse.up(); look("choosing"); pg.click("[data-do=unpick]")
        ok(f"{name}: nothing sticks out", not out, out)
        ok(f"{name}: easy to read and to tap, with nothing overlapping", not poor, poor)
        ctx.close()
    ok("lists of choices look the same in every browser", len({str(v) for k, v in looks.items() if k != "fold-dark"}) == 1, looks)

    # the iPhone's keyboard covers the lower half instead of making the page shorter
    ctx, pg = open_on(webkit, 393, 660, user_agent=IPHONE); pg.click("#t-add"); pg.wait_for_timeout(200); pg.click("#a-newfood"); pg.wait_for_timeout(200); pg.click("#new-type"); pg.wait_for_timeout(200)
    keyboard = """([height, top]) => { for (const [k, v] of [["height", height], ["offsetTop", top], ["scale", 1]]) Object.defineProperty(visualViewport, k, { value: v, configurable: true }); visualViewport.dispatchEvent(new Event("resize")); }"""
    pg.evaluate(keyboard, [330, 40]); pg.wait_for_timeout(200); top, bottom = pg.evaluate(BUTTON); pg.screenshot(path=str(SHOTS / "s-iphone-keyboard.png"))
    ok("Save stays above the iPhone's keyboard", 40 < top and bottom <= 370, (top, bottom))
    pg.evaluate(keyboard, [660, 0]); pg.wait_for_timeout(200); ok("and goes back down after it", pg.evaluate(BUTTON)[1] > 600, pg.evaluate(BUTTON)); ctx.close()

    # opening and closing the phone halfway through something, then the edges and the small water buttons
    ctx, pg = open_on(chrome, 360, 740); pg.click("#t-add"); pg.wait_for_timeout(200); pg.fill("#add-q", "salted"); pg.wait_for_timeout(200); pg.locator("#add-found .row").first.click(); pg.wait_for_timeout(200); pg.fill("#amt", "2.5")
    for width in (752, 360): pg.set_viewport_size({"width": width, "height": 740}); pg.wait_for_timeout(200)
    ok("unfolding the phone keeps what you were typing", pg.input_value("#amt") == "2.5" and pg.inner_text("#sh-t").startswith("Protein bar"))
    cdp = ctx.new_cdp_session(pg); cdp.send("Emulation.setSafeAreaInsetsOverride", {"insets": {"top": 0, "bottom": 34, "left": 0, "right": 0}}); pg.wait_for_timeout(200)
    ok("the button is clear of the bar at the bottom edge", pg.evaluate(BUTTON)[1] <= 740 - 34, pg.evaluate(BUTTON)); pg.click("#sh-x"); pg.wait_for_timeout(200)
    ok("so are the tabs", pg.evaluate("document.getElementById('t-add').getBoundingClientRect().bottom") <= 740 - 34)
    reach = """(id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = (x, y) => e.contains(document.elementFromPoint(x, y)); let w = 0, h = 0;
      for (let i = -40; i <= 40; i++) { w += hit(x + i, y); h += hit(x, y + i); } return [w, h]; }"""
    ok("the water buttons take a tap 44 px wide and high", all(n >= 43 for i in ("w-less", "w-more") for n in pg.evaluate(reach, i)), [pg.evaluate(reach, i) for i in ("w-less", "w-more")])
    box = pg.locator("#t-add").bounding_box(); pg.mouse.move(box["x"] + 20, box["y"] + 20); pg.mouse.down(); pg.wait_for_timeout(200)
    ok("a button shows it's being pressed", float(pg.evaluate("getComputedStyle(document.getElementById('t-add')).opacity")) < 0.9); pg.mouse.up(); ctx.close()
    webkit.close()
finish()
