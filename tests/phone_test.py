"""The normal app on a phone: no AI, scanning, backups, moving to a new phone, connecting each AI, and no connection.
Open Food Facts and the AI companies are replaced by stand-ins, so nothing here uses the internet or costs anything.
Run it from anywhere: python3 tests/phone_test.py"""
import base64, hashlib, json, re, subprocess, urllib.parse
from common import SHUT, PHONE, ROOT, SHOTS, chrome, errors, finish, listen, my_data, ok, serve
from PIL import Image

ANDROID = "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36"
LABEL = str(SHOTS / "label.jpg")
Image.new("RGB", (3000, 4000), (200, 180, 60)).save(LABEL)

# A pretend barcode reader: it sees whatever window.__barcode holds
READER = """window.BarcodeDetector = class { static async getSupportedFormats() { return window.__noReader ? [] : ["ean_13", "ean_8", "upc_a", "upc_e", "qr_code"]; }
  async detect() { return window.__barcode ? [{ rawValue: window.__barcode }] : []; } };
// and a pretend Share button, which remembers what it was given
Object.defineProperty(navigator, "canShare", { value: () => !window.__noShare });
Object.defineProperty(navigator, "share", { value: async (m) => { window.__shared = { text: m.text, files: (m.files || []).map((f) => [f.name, f.type, f.size]) }; } });"""

NUTELLA = {"code": "3017620422003", "product_name": "Nutella", "brands": "Ferrero, Nutella", "serving_size": "15 g", "serving_quantity": 15, "nutrition_data_per": "100g",
           "nutriments": {"energy-kcal_100g": 539, "proteins_100g": 6.3, "carbohydrates_100g": 57.5, "fat_100g": 30.9, "sodium_100g": 0.0428}}
WEETBIX = {"code": "0300359850098", "product_name": "Weet-Bix", "brands": "Sanitarium", "serving_size": "2 biscuits (33 g)", "serving_quantity": 33,
           "nutriments": {"energy-kcal_100g": 354, "proteins_100g": 12.4, "carbohydrates_100g": 67, "fat_100g": 1.4}}
READING = {"foods": [{"name": "Greek yoghurt", "brand": "Meadow", "serving": "1 pottle (150 g)", "grams": 150, "tablespoon": 15, "kcal": 146, "protein": 13.5, "carbs": 6, "fat": 7.5}]}


class Internet:
    """Stands in for every outside service, and remembers what it was asked."""
    def __init__(self, ctx):
        self.asked, self.off, self.answer, self.fail = [], False, READING, None
        ctx.route(re.compile(r"^https://"), self.reply)

    def reply(self, route):
        req, url = route.request, urllib.parse.urlparse(route.request.url)
        body = json.loads(req.post_data) if req.post_data else None
        if req.method != "OPTIONS":
            self.asked.append({"host": url.netloc, "path": url.path, "query": dict(urllib.parse.parse_qsl(url.query)), "headers": req.headers, "body": body})
        if self.off:
            return route.abort("internetdisconnected")
        allow = {"access-control-allow-origin": "*", "access-control-allow-headers": "*, authorization, x-api-key, anthropic-version, anthropic-dangerous-direct-browser-access, content-type, x-title"}
        send = lambda data, status=200: route.fulfill(status=status, headers=allow, content_type="application/json", body=json.dumps(data))
        if req.method == "OPTIONS":
            return route.fulfill(status=204, headers={**allow, "access-control-allow-methods": "GET, POST"})
        if url.netloc == "world.openfoodfacts.org":
            code = url.path.split("/")[-1].removesuffix(".json")
            known = {p["code"]: p for p in (NUTELLA, WEETBIX)} | {"4902102072618": {"code": "4902102072618", "product_name": "Green tea", "nutriments": {}}}
            return send({"code": code, "product": known[code], "status": 1}) if code in known else send({"code": code, "status": 0, "status_verbose": "product not found"}, 404)
        if url.netloc == "search.openfoodfacts.org":
            hit = {"code": WEETBIX["code"], "brands": ["xx:sanitarium"], "product_name": "Weet-Bix", "serving_size": "33 g"}
            return send({"hits": [hit, dict(hit, code="13333508"), {"code": "1", "brands": []}] if "weet" in url.query.lower() else [], "count": 3})
        if self.fail:
            status, error = self.fail
            return send({"error": error}, status)
        text = "Here you go:\n```json\n" + json.dumps(self.answer) + "\n```"
        if url.netloc == "api.openai.com":
            if req.headers.get("authorization") != "Bearer sk-proj-good":
                return send({"error": {"message": "Incorrect API key provided", "code": "invalid_api_key"}}, 401)
            if url.path.endswith("/models"):
                return send({"data": [{"id": i} for i in ("gpt-6.2-sol", "gpt-6-terra", "gpt-6.1-terra", "gpt-6.1-terra-healthcare", "gpt-image-2.6")]})
            return send({"status": "completed", "output": [{"type": "reasoning", "summary": []}, {"type": "message", "content": [{"type": "output_text", "text": text}]}]})
        if url.netloc == "api.anthropic.com":
            if url.path.endswith("/models"):
                return send({"data": [{"id": i} for i in ("claude-opus-5-6", "claude-haiku-5-5", "claude-haiku-4-5-20251001")]})
            if (body or {}).get("tools") and len(body["messages"]) == 1:  # a long search takes a break first
                return send({"stop_reason": "pause_turn", "content": [{"type": "text", "text": "Looking it up."}]})
            return send({"stop_reason": "end_turn", "content": [{"type": "text", "text": text}]})
        if url.netloc == "openrouter.ai":
            if url.path == "/auth":  # the login page: approve straight away
                q = dict(urllib.parse.parse_qsl(url.query))
                return route.fulfill(status=302, headers={"location": q["callback_url"] + "?" + urllib.parse.urlencode({"code": "one-time", "state": q["state"]})})
            if url.path.endswith("/auth/keys"): return send({"key": "sk-or-v1-fromlogin"})
            if url.path.endswith("/key"): return send({"data": {"label": "x"}})
            if url.path.endswith("/models"): return send({"data": [{"id": i} for i in ("openai/gpt-6.1-terra", "anthropic/claude-haiku-5.5", "anthropic/claude-haiku-4.5")]})
            return send({"choices": [{"message": {"content": text}}]})
        return send({"error": "unexpected address"}, 500)


with chrome() as b:
    site = serve(ROOT)

    def phone(mine=(), data=None, **more):
        """A phone that has never opened the app."""
        ctx = b.new_context(**PHONE, user_agent=ANDROID, service_workers="block", permissions=["clipboard-read", "clipboard-write", "camera"], **more)
        ctx.add_init_script(READER)
        net, page = Internet(ctx), ctx.new_page()
        ctx.mine = my_data(ctx, *mine, **(data or {}))
        listen(page)
        page.goto(site)
        page.wait_for_selector("#diary section.meal")
        page.wait_for_timeout(250)
        return ctx, net, page

    ctx, net, pg = phone()
    shot = lambda n: pg.screenshot(path=str(SHOTS / f"p-{n}.png"))
    pause = lambda ms=300: pg.wait_for_timeout(ms)
    def kcal(page=None):
        """The day's exact total, worked out from what's kept. The top of the diary has to show the same, in whole numbers."""
        page = page or pg; top, date = page.inner_text(".big b").replace(",", ""), page.input_value("#d-pick")
        exact, whole = page.evaluate("(list) => { const { kcal } = total(list); return [show(kcal), whole(kcal)].map((x) => x.replace(/,/g, '')); }", next((d["entries"] for d in saved("days", page) if d["date"] == date), []))
        return exact if whole == top else f"{exact}, but the top says {top}"
    sheet = lambda: pg.inner_text("#sheet")
    saved = lambda table, page=None: (page or pg).evaluate("""(table) => new Promise((done) => { const o = indexedDB.open("my-food-log"); o.onsuccess = () => {
        const r = o.result.transaction(table).objectStore(table).getAll(); r.onsuccess = () => { o.result.close(); done(r.result); }; }; })""", table)
    food = lambda name: next((f for f in saved("foods") if f["name"] == name), None)
    AI_WORDS = re.compile(r"claude|chatgpt|\bAI\b", re.I)

    # ---------- without any AI ----------
    shot("01-first"); ok("first screen offers scanning, typing or a backup", "Scan its barcode or type in" in pg.inner_text(".hello") and pg.is_visible("#hello-restore"), pg.inner_text(".hello"))
    ok("no word about AI on the diary", not AI_WORDS.search(pg.inner_text("body")), pg.inner_text("body"))
    pg.click("#hello-new"); pause(); shot("02-new-food")
    ok("Create food: scan, type or paste, and no photo buttons", pg.is_visible("#new-scan") and pg.is_visible("#new-type") and pg.is_visible("#new-paste") and pg.locator("#shoot").count() == 0 and not AI_WORDS.search(sheet()), sheet())

    pg.click("#new-scan"); pause(700); shot("03-scan")
    ok("the camera is on", pg.evaluate("document.getElementById('cam').videoWidth") > 0)
    pg.evaluate("window.__barcode = '3017620422004'"); pause(500); ok("a misread code is ignored", pg.is_visible("#cam"))
    pg.evaluate("window.__barcode = '3017620422003'"); pg.wait_for_selector("#f-name")
    ok("barcode fills in the form", [pg.input_value(f"#f-{k}") for k in ("name", "brand", "serving", "grams", "kcal", "protein")] == ["Nutella", "Ferrero", "15 g", "15", "80.85", "0.945"], [pg.input_value(f"#f-{k}") for k in ("name", "brand", "serving", "grams", "kcal", "protein")])
    ok("says where the numbers are from", "openfoodfacts.org" in sheet()); ok("spoon check needs an AI, so it's hidden", not pg.is_visible("#f-ask")); shot("04-scanned")
    pg.click("[data-do=saveForm]"); pg.wait_for_selector("#amt"); pg.click("#a-go"); pause()
    ok("logged from a barcode", kcal() == "80.9" and food("Nutella")["barcode"] == "3017620422003", kcal())

    before = len(net.asked); pg.click("#t-add"); pause(); pg.click("#add-scan"); pg.wait_for_selector("#amt")
    ok("next time the barcode finds your own food, without the internet", "Nutella" in pg.inner_text("#sh-t") and len(net.asked) == before, net.asked[before:]); pg.click(SHUT); pause()

    pg.evaluate("window.__barcode = null"); pg.click("#t-foods"); pause(); pg.click("#lib-scan"); pause(400)
    pg.fill("#code", "123"); pg.click("[data-do=typedCode]"); ok("a typing slip is caught", "doesn't look right" in pg.inner_text("#c-err"))
    pg.fill("#code", "4 901234 567894"); pg.press("#code", "Enter"); pg.wait_for_selector("#new-type"); shot("05-unknown")
    ok("unknown barcode: save it once yourself", "isn't in Open Food Facts yet" in sheet() and pg.locator("#new-scan").count() == 0, sheet())
    pg.click("#new-type"); [pg.fill(f"#f-{k}", v) for k, v in dict(name="Onigiri", serving="1 onigiri", grams="110", kcal="180").items()]; pg.click("[data-do=saveForm]"); pause()
    ok("saved with its barcode, and nothing logged", food("Onigiri")["barcode"] == "4901234567894" and kcal_unchanged if (kcal_unchanged := len(saved("days")[0]["entries"]) == 1) else False)
    pg.evaluate("window.__barcode = '4901234567894'"); pg.click("#lib-scan"); pg.wait_for_selector("#f-name"); ok("and now it's found", pg.input_value("#f-name") == "Onigiri"); pg.click(SHUT); pause()

    pg.evaluate("window.__barcode = '4902102072618'"); pg.click("#lib-scan"); pg.wait_for_selector("#new-type"); ok("a product without nutrition says so", "not its nutrition" in sheet(), sheet())
    pg.click("#new-type"); ok("and passes its name on", pg.input_value("#f-name") == "Green tea"); pg.click(SHUT); pause()

    net.off = True; pg.evaluate("window.__barcode = '3017620422027'"); pg.click("#lib-scan"); pg.wait_for_selector("#new-type"); ok("scanning without a connection explains itself", "offline" in sheet() and "Save the food here once" in sheet(), sheet()); pg.click(SHUT); pause(); net.off = False
    pg.evaluate("window.__barcode = null; window.__noReader = true"); pg.click("#lib-scan"); pause(300); ok("no barcode reader: type the number", "can't scan" in pg.inner_text("#cam-note") and not pg.is_visible("#cam-box")); pg.click(SHUT); pause(); pg.evaluate("window.__noReader = false")

    pg.click("#t-diary"); pause(); pg.click("#add-lunch"); pause(); pg.fill("#add-q", "weet"); pause(150)
    ok("search offers the free database, not an AI", pg.is_visible("#a-online") and pg.locator("#a-ask").count() == 0); shot("06-search")
    pg.click("#a-online"); pg.wait_for_selector("[data-do=onlineFood]"); shot("07-online"); ok("asks for names in English", net.asked[-1]["query"]["langs"] == "en" and net.asked[-1]["query"]["q"] == "weet", net.asked[-1]["query"]); ok("results without doubles or blanks", pg.locator("[data-do=onlineFood]").count() == 1 and "Sanitarium" in sheet(), sheet())
    pg.click("[data-do=onlineFood]"); pg.wait_for_selector("#f-name"); ok("a result opens the form", pg.input_value("#f-serving") == "2 biscuits (33 g)" and pg.input_value("#f-kcal") == "116.82", pg.input_value("#f-kcal"))
    pg.click("#sh-back"); pause(); ok("Back returns to the results", pg.locator("[data-do=onlineFood]").count() == 1); pg.click("[data-do=onlineFood]"); pg.wait_for_selector("#f-name"); pg.click("[data-do=saveForm]"); pg.wait_for_selector("#amt"); pg.click("#a-go"); pause()
    pg.click("#add-lunch"); pause(); pg.fill("#add-q", "zzzz"); pause(150); pg.click("#a-online"); pause(500); ok("nothing online: says so, and keeps the search", "nothing called" in pg.inner_text("#toast") and pg.input_value("#add-q") == "zzzz", pg.inner_text("#toast")); pg.click(SHUT); pause()

    # a meal in a folder, water and targets, so there's one of everything
    pg.click("#t-foods"); pause(); pg.locator("[name=lib-kind][value=meal]").check(force=True); pause(150); pg.click("#l-newfolder"); pause(150); pg.fill("#d-name", "Keto"); pg.click("[data-do=saveFolder]"); pause()
    pg.click("#top-add"); pause(150); pg.fill("#m-name", "Wednesday lunch"); pg.click("[data-do=addItem]"); pause(150); pg.fill("#add-q", "egg"); pause(150); pg.click("#add-found [data-do=quick]"); pause(150); pg.click("#sh-back"); pause(150); pg.click("[data-do=saveMeal]"); pause(400)
    pg.click("#t-settings"); pause(); pg.fill("#g-kcal", "1705"); pg.press("#g-kcal", "Tab"); pause(); shot("08-settings")
    settings = pg.inner_text("#view"); ok("Settings: on this phone, no backup yet, AI optional", "kept on this phone and nowhere else" in settings and "Last backup: never" in settings and "the app does everything without one" in settings, settings)
    pg.click("#t-diary"); pause(); pg.click("#w-more"); pause(); total = kcal()
    pg.reload(); pg.wait_for_selector("#add-lunch"); pause(400); ok("everything is still there after closing the app", kcal() == total == "197.7" and "200" in pg.inner_text(".water"), (kcal(), total))

    # ---------- backups, and moving to a new phone ----------
    pg.evaluate("""() => new Promise((done) => { const o = indexedDB.open("my-food-log"); o.onsuccess = () => { const t = o.result.transaction("one", "readwrite"); t.objectStore("one").put({ id: "backup", data: { since: Date.now() - 20 * 86400000 } }); t.oncomplete = () => { o.result.close(); done(); }; }; })""")
    pg.reload(); pg.wait_for_selector("#nudge"); ok("two weeks without a backup: a quiet reminder", "it has no backup yet" in pg.inner_text("#diary")); pg.click("#nudge"); pg.wait_for_selector("[data-do=backupFile]"); shot("09-backup")
    ok("says what's in it", "3 foods, 1 meal and 1 day" in sheet(), sheet().replace("\n", " / "))
    with pg.expect_download() as got: pg.click("[data-do=backupFile]")
    name, FILE = got.value.suggested_filename, str(SHOTS / "backup.json"); got.value.save_as(FILE); pause(); raw = open(FILE, encoding="utf-8").read(); data = json.loads(raw)
    ok("a dated file any program can read", re.fullmatch(r"food-log-backup-\d{4}-\d\d-\d\d\.json", name) and data["app"] == "my-food-log" and data["targets"] == {"kcal": 1705} and [m["name"] for m in data["meals"]] == ["Wednesday lunch"], (name, raw[:300]))
    ok("the reminder goes away", pg.locator("#nudge").count() == 0)
    pg.click("#t-settings"); pause(); ok("Settings says it was today", "Last backup: today" in pg.inner_text("#data-box")); pg.click("#d-backup"); pg.wait_for_selector("#b-copy"); pg.click("#b-copy"); pause(); copied = pg.evaluate("navigator.clipboard.readText()")
    ok("copying gives the same backup", {**json.loads(copied), "saved": 0} == {**data, "saved": 0}); pg.click(SHUT); pause()

    pg.click("#d-backup"); pg.wait_for_selector("[data-do=backupSend]"); pg.click("[data-do=backupSend]"); pause(); ok("a backup can be sent to another app", pg.evaluate("window.__shared.files[0][0]").endswith(".txt") and "Backup sent" in pg.inner_text("#toast"), pg.evaluate("window.__shared"))

    ctx2, net2, new = phone(); new.click("#hello-restore"); new.wait_for_timeout(200); new.screenshot(path=str(SHOTS / "p-10-restore.png"))
    new.set_input_files("#b-file", LABEL); new.wait_for_timeout(300); ok("a photo isn't a backup", "isn't a complete backup" in new.inner_text("#b-err"), new.inner_text("#b-err"))
    new.set_input_files("#b-file", FILE); new.wait_for_selector("[data-do=restoreAdd]"); ok("an empty phone just offers to restore", new.locator("[data-do=restoreAll]").count() == 0 and "3 foods, 1 meal and 1 day" in new.inner_text("#sheet"), new.inner_text("#sheet").replace("\n", " / ")); new.click("[data-do=restoreAdd]"); new.wait_for_timeout(600)
    ok("the new phone has it all", kcal(new) == total and "of 1,705" in new.inner_text(".big") and "200" in new.inner_text(".water") and saved("foods", new) == saved("foods") and saved("meals", new) == saved("meals") and saved("folders", new) == saved("folders"), (kcal(new), new.inner_text(".big")))
    new.click("#w-more"); new.click("#w-more"); new.wait_for_timeout(300); new.click("#t-settings"); new.wait_for_timeout(200); new.click("#d-restore"); new.fill("#b-paste", copied); new.wait_for_selector("[data-do=restoreAll]"); new.screenshot(path=str(SHOTS / "p-11-choose.png"))
    new.click("[data-do=restoreAdd]"); new.wait_for_timeout(500); ok("adding never undoes what you did since", "already here" in new.inner_text("#toast") and "600" in new.inner_text(".water"), new.inner_text("#toast"))
    new.click("#t-settings"); new.wait_for_timeout(200); new.click("#d-restore"); new.fill("#b-paste", copied); new.wait_for_selector("[data-do=restoreAll]"); new.click("[data-do=restoreAll]"); new.wait_for_timeout(600); ok("replacing matches the backup", "200" in new.inner_text(".water"), new.inner_text(".water"))
    new.click("#toast button"); new.wait_for_timeout(600); ok("Undo brings the newer log back", "600" in new.inner_text(".water"), new.inner_text(".water"))
    with new.expect_download() as got: new.click("#t-settings"); new.wait_for_timeout(200); new.click("[data-do=csvDiary]")
    ok("spreadsheet of the diary", "Weet-Bix" in open(got.value.path(), encoding="utf-8-sig").read()); ctx2.close()

    # ---------- ChatGPT through its own app on this phone: free, and nothing is asked over the internet ----------
    before = len(net.asked); pg.click("#ai-on"); pause(); shot("12-connect"); ok("says what's free, what isn't, and where a key stays", "Free: through your ChatGPT app" in sheet() and "about a cent or less" in sheet() and "stays on this phone" in sheet(), sheet())
    pg.click("#ai-app"); pause(400); ok("connected to the app", "ChatGPT is connected, through its app on this phone" in pg.inner_text("#ai-box"), pg.inner_text("#ai-box"))
    copy = lambda text: pg.evaluate("(text) => navigator.clipboard.writeText(text)", text)
    pg.click("#t-foods"); pause(); pg.locator("#view .seg label", has_text="Foods").click(); pg.click("#top-add"); pause(); pg.set_input_files("#shoot", LABEL); pg.wait_for_selector("#hand-send"); shot("17-hand-over"); pg.click("#hand-send"); pause(400); given = pg.evaluate("window.__shared")
    ok("hands over the photo with the instructions", given["files"][0][:2] == ["food-1.jpg", "image/jpeg"] and given["files"][0][2] < 500000 and "Never guess a number" in given["text"] and pg.evaluate("navigator.clipboard.readText()").replace("\r\n", "\n") == given["text"], given["files"])
    pg.click("#hand-paste"); pause(); ok("pasting too early is explained", "still the question" in pg.inner_text("#hand-err"), pg.inner_text("#hand-b")); copy("see you at 7"); pg.click("#hand-paste"); pause(); ok("so is pasting something else", "no answer in that" in pg.inner_text("#hand-err"))
    copy("Here it is:\n```json\n" + json.dumps(READING) + "\n```"); pg.evaluate("window.dispatchEvent(new Event('focus'))"); pg.wait_for_selector("#f-name"); pause(); ok("coming back with the answer copied fills in the form", pg.input_value("#f-name") == "Greek yoghurt" and not pg.is_visible("#hand"))
    pg.fill("#f-brand", "Typed by me"); pg.click("#f-ask"); pg.wait_for_selector("#hand-send"); pg.click("#hand-x"); pause(); ok("closing it leaves the form as it was", pg.input_value("#f-brand") == "Typed by me" and not pg.is_visible("#f-use") and pg.is_enabled("#f-ask"), pg.inner_text("#f-size"))
    pg.click("#f-ask"); pg.wait_for_selector("#hand-send"); pg.click("#hand-send"); copy('{"grams":16,"source":null}'); pg.click("#hand-paste"); pg.wait_for_selector("#f-use"); ok("a spoon check works the same way", "about 16 g" in pg.inner_text("#f-size") and pg.input_value("#f-brand") == "Typed by me" and pg.evaluate("window.__shared.files.length") == 0); pg.click(SHUT); pause()
    pg.evaluate("() => { window.__noShare = true; navigator.clipboard.readText = () => Promise.reject(new Error('not allowed')); }"); pg.fill("#lib-q", "big mac"); pause(150); pg.click("#l-ask"); pg.wait_for_selector("#hand-send"); ok("without a Share button: copy it", pg.inner_text("#hand-send") == "Copy the question"); pg.click("#hand-send"); pause(); pg.click("#hand-paste"); pause(); pg.fill("#hand-text", "| Food | Serving | Calories | Protein |\n|---|---|---|---|\n| Big Mac | 1 burger | 550 | 25 |"); pg.wait_for_selector("#f-name"); ok("a table works too, pasted by hand", pg.input_value("#f-kcal") == "550"); pg.click(SHUT); pause()
    pg.click("#l-ask"); pg.wait_for_selector("#hand-send"); pg.keyboard.press("Escape"); pause(400); ok("going back cancels it", not pg.is_visible("#hand") and not pg.is_visible("#sheet") and len(net.asked) == before, net.asked[before:]); pg.fill("#lib-q", "")
    pg.reload(); pg.wait_for_selector("#add-lunch"); pause(400); pg.click("#t-settings"); pause(); pg.click("#ai-off"); pause(400)

    # ---------- connecting ChatGPT with a key ----------
    pg.click("#ai-on"); pause(); pg.click("#sheet summary"); pause(150)
    pg.click("#ai-use"); ok("no key yet", "Paste your key first" in pg.inner_text("#ai-err")); pg.fill("#ai-key", "hello"); pg.click("#ai-use"); pause(); ok("not a key", "wasn't accepted" in pg.inner_text("#ai-err"))
    pg.fill("#ai-key", "sk-proj-wrong"); pg.click("#ai-use"); pause(400); ok("a wrong key is refused, and nothing is kept", "wasn't accepted" in pg.inner_text("#ai-err") and not any(o["id"] == "ai" and o["data"] for o in saved("one"))); net.off = True; pg.click("#ai-use"); pause(400); ok("no connection explains itself", "offline" in pg.inner_text("#ai-err")); net.off = False
    pg.fill("#ai-key", " sk-proj-good "); pg.press("#ai-key", "Enter"); pause(600); ok("connected", "ChatGPT is connected" in pg.inner_text("#ai-box"), pg.inner_text("#ai-box")); shot("13-connected"); ok("uses the newest suitable model", next(o for o in saved("one") if o["id"] == "ai")["data"]["model"] == "gpt-6.1-terra")
    pg.click("#t-foods"); pause(); pg.locator("#view .seg label", has_text="Foods").click(); pg.click("#top-add"); pause(); shot("14-new-with-ai"); ok("now there are photo buttons, with its name", pg.locator("#shoot").count() == 1 and "ChatGPT fills in the form" in sheet() and "Claude" not in sheet(), sheet())
    pg.set_input_files("#shoot", LABEL); pg.wait_for_selector("#f-name"); ask = net.asked[-1]; parts = ask["body"]["input"][0]["content"]; image = parts[0]["image_url"]
    ok("the photo went to OpenAI, made smaller", ask["host"] == "api.openai.com" and ask["path"] == "/v1/responses" and ask["body"]["model"] == "gpt-6.1-terra" and ask["body"]["store"] is False and image.startswith("data:image/jpeg;base64,") and len(image) < 600000 and "Never guess a number" in parts[1]["text"], (ask["path"], len(image)))
    ok("form filled in", [pg.input_value(f"#f-{k}") for k in ("name", "grams", "protein", "spoon")] == ["Greek yoghurt", "150", "13.5", "15"]); ok("spoon check has its name", pg.inner_text("#f-ask") == "Check with ChatGPT")
    net.answer = {"grams": 16, "source": None}; pg.click("#f-ask"); pg.wait_for_selector("#f-use"); ok("spoon check asks with web search", net.asked[-1]["body"]["tools"] == [{"type": "web_search"}] and "about 16 g" in pg.inner_text("#f-size")); net.answer = READING
    pg.click("[data-do=saveForm]"); pause(400); pg.click("#t-diary"); pause(); pg.click("#add-snacks"); pause(); pg.fill("#add-q", "big mac"); pause(150); ok("search offers both ways", pg.is_visible("#a-online") and pg.inner_text("#a-ask") == "Ask ChatGPT to find “big mac”"); pg.click("#a-ask"); pg.wait_for_selector("#f-name"); pg.click("#sh-back"); pause()
    for status, error, words in ((429, {"code": "rate_limit_exceeded"}, "limit"), (429, {"code": "insufficient_quota"}, "credit with OpenAI has run out"), (401, {"code": "invalid_api_key"}, "Connect ChatGPT again"), (503, {}, "busy just now")):
        net.fail = (status, error); pg.fill("#add-q", ""); pause(100); pg.locator("[name=add-kind][value=food]").check(force=True); pause(100); pg.click("#a-newfood"); pause(100); pg.set_input_files("#shoot", LABEL); pg.wait_for_selector("#p-err:not([hidden])"); ok(f"{status} is explained: {words}", words in pg.inner_text("#p-err"), pg.inner_text("#p-err")); pg.click("#sh-back"); pause(100)
    net.fail = None; pg.click(SHUT); pause()
    pg.reload(); pg.wait_for_selector("#add-lunch"); pause(400); pg.click("#t-settings"); pause(); ok("still connected next time", "ChatGPT is connected" in pg.inner_text("#ai-box")); pg.click("#d-backup"); pg.wait_for_selector("#b-copy"); pg.click("#b-copy"); pause(); ok("the key is never in a backup", "sk-proj" not in pg.evaluate("navigator.clipboard.readText()") and "doesn't include your AI key" in sheet()); pg.click(SHUT); pause()
    pg.click("#ai-off"); pause(400); ok("disconnecting removes the key", "the app does everything without one" in pg.inner_text("#ai-box") and not next(o for o in saved("one") if o["id"] == "ai")["data"]); pg.click("#t-foods"); pause(); pg.locator("#view .seg label", has_text="Foods").click(); pg.click("#top-add"); pause(); ok("and the AI buttons are gone again", pg.locator("#shoot").count() == 0 and not AI_WORDS.search(sheet())); pg.click(SHUT); pause()

    # ---------- Claude with a key ----------
    pg.click("#t-settings"); pause(); pg.click("#ai-on"); pause(150); pg.locator(".seg label", has_text="Claude").click(); pause(150); pg.click("#sheet summary"); pause(150); ok("choosing Claude points to Anthropic", "Make a key at Anthropic" in sheet() and pg.get_attribute("#sheet a[target]", "href").startswith("https://platform.claude.com/"))
    pg.fill("#ai-key", "sk-ant-api03-good"); pg.click("#ai-use"); pause(600); ok("Claude connected", "Claude is connected" in pg.inner_text("#ai-box"))
    pg.click("#t-foods"); pause(); pg.locator("#view .seg label", has_text="Foods").click(); pg.click("#top-add"); pause(); pg.set_input_files("#choose", [LABEL, LABEL]); pg.wait_for_selector("#f-name"); ask = net.asked[-1]; blocks = ask["body"]["messages"][0]["content"]
    ok("both photos went to Anthropic", ask["host"] == "api.anthropic.com" and ask["headers"]["x-api-key"] == "sk-ant-api03-good" and ask["headers"]["anthropic-dangerous-direct-browser-access"] == "true" and ask["body"]["model"] == "claude-haiku-5-5" and [x["type"] for x in blocks] == ["image", "image", "text"] and blocks[0]["source"]["media_type"] == "image/jpeg" and base64.b64decode(blocks[0]["source"]["data"])[:2] == b"\xff\xd8", ask["body"]["model"]); pg.click(SHUT); pause()
    pg.fill("#lib-q", "big mac"); pause(150); pg.click("#l-ask"); pg.wait_for_selector("#f-name"); ok("a search that takes a break is carried on", len(net.asked[-1]["body"]["messages"]) == 2 and net.asked[-1]["body"]["tools"][0]["name"] == "web_search"); pg.click(SHUT); pause(); pg.fill("#lib-q", "")
    pg.click("#t-settings"); pause(); pg.click("#ai-off"); pause(400)

    # ---------- logging in, with no key to copy ----------
    pg.click("#ai-on"); pause(150); pg.locator(".seg label", has_text="Claude").click(); pause(150); pg.click("#ai-login"); pg.wait_for_selector("#ai-off", timeout=8000); shot("15-logged-in")
    login, swap = (next(a for a in net.asked if a["host"] == "openrouter.ai" and a["path"] == path) for path in ("/auth", "/api/v1/auth/keys"))
    proof = base64.urlsafe_b64encode(hashlib.sha256(swap["body"]["code_verifier"].encode()).digest()).decode().rstrip("=")
    ok("logged in with one tap, back in Settings", "Claude is connected" in pg.inner_text("#ai-box") and proof == login["query"]["code_challenge"] and swap["body"]["code"] == "one-time" and "code=" not in pg.url, pg.url)
    ok("the chosen AI is used", next(o for o in saved("one") if o["id"] == "ai")["data"]["model"] == "anthropic/claude-haiku-5.5"); pg.click("#t-foods"); pause(); pg.locator("#view .seg label", has_text="Foods").click(); pg.click("#top-add"); pause(); pg.set_input_files("#shoot", LABEL); pg.wait_for_selector("#f-name"); ok("and reads a photo", net.asked[-1]["path"] == "/api/v1/chat/completions" and net.asked[-1]["body"]["messages"][0]["content"][1]["type"] == "image_url"); pg.click(SHUT); pause()
    pg.goto(site + "?code=stolen&state=nonsense"); pg.wait_for_selector("#add-lunch"); pause(300); ok("a code nobody asked for is ignored", len([a for a in net.asked if a["path"] == "/api/v1/auth/keys"]) == 1)
    try: blocked = pg.evaluate("fetch('https://example.com/').then(() => 'reached', () => 'blocked')")
    finally: errors[:] = [e for e in errors if "example.com" not in e]
    ok("the page can't talk to any other address", blocked == "blocked", blocked); ctx.close()

    # ---------- small phones and the dark theme ----------
    ctx, net, pg = phone(); pg.set_viewport_size({"width": 320, "height": 640}); pg.emulate_media(color_scheme="dark"); pause()
    fits = lambda box="sh-b": pg.evaluate("(id) => { const s = document.getElementById(id); return s.scrollWidth - s.clientWidth }", box) <= 0
    def look(name, steps, box="sh-b"):
        for s in steps: pg.click(s); pause(200)
        shot("small-" + name); ok(f"{name} fits a small phone", fits(box) and pg.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0)
    look("new-food", ["#hello-new"]); look("scan", ["#new-scan"]); pg.click(SHUT); look("backup", ["#t-settings", "#d-backup"]); pg.click(SHUT); look("restore", ["#d-restore"]); pg.click(SHUT); look("connect", ["#ai-on", "#sheet summary"])
    pg.click("#ai-app"); pause(); pg.fill("#g-kcal", "2000"); pg.click("#t-foods"); pause(); pg.fill("#lib-q", "pad thai"); pause(150); look("hand-over", ["#l-ask"], "hand-b"); ctx.close()

    # ---------- the amount is exact: a 300 g food changed to 50 g ----------
    ctx, net, pg = phone(); pg.click("#hello-new"); pause(); pg.click("#new-type"); [pg.fill(f"#f-{k}", v) for k, v in dict(name="Kumara", shop="CornerShop", serving="300 g", kcal="244", protein="4", carbs="61", fat="0.6").items()]; pg.click("[data-do=saveForm]"); pg.wait_for_selector("#amt")
    ok("says where you buy it", "CornerShop" in sheet() and food("Kumara")["shop"] == "CornerShop", sheet())
    ok("a weighed food opens in grams, not servings", pg.input_value("#amt") == "300" and pg.locator(".seg [value=serving]").count() == 0 and pg.inner_text("#n-kcal") == "244", (pg.input_value("#amt"), pg.inner_text("#n-kcal")))
    pg.fill("#amt", "50"); shot("18-exact"); ok("typing 50 is 50 g", pg.inner_text("#n-kcal") == "40.7", pg.inner_text("#n-kcal")); pg.click("#a-go"); pause()
    ok("food, breakfast to dinner and day agree", kcal() == "40.7" and pg.inner_text("section.meal h2 b") == "41" and pg.inner_text("#diary .row b").split("\n")[0] == "40.7", kcal())
    pg.locator("#diary .row", has_text="Kumara").dblclick(); pause(); ok("opens again on 50 g", pg.input_value("#amt") == "50"); pg.fill("#amt", "120"); pg.click("#a-go"); pause(); ok("changing it changes every total", kcal() == "97.6" and pg.inner_text("section.meal h2 b") == "98", kcal())
    entry = saved("days")[0]["entries"][0]; ok("what's kept is exact", entry["amount"] == 120 and entry["unit"] == "g" and entry["kcal"] == 244 and entry["grams"] == 300, entry)
    before = saved("foods")[0]; pg.click("#add-snacks"); pause(); pg.fill("#add-q", "cornershop"); pause(150); pg.locator("#add-found .row", has_text="300 g").click(); pause(150); first = pg.input_value("#amt"); pg.fill("#amt", "2"); pg.click("#a-go"); pause(); after, tiny = saved("foods")[0], saved("days")[0]["entries"][-1]
    ok("logging 2 g leaves the 300 g food as it was", first == "300" and {**before, "used": 0} == {**after, "used": 0} and after["grams"] == 300 and after["kcal"] == 244 and tiny["amount"] == 2 and kcal() == "99.2", (first, after, tiny, kcal()))
    pg.click("#add-snacks"); pause(); pg.fill("#add-q", "kumara"); pause(150); pg.locator("#add-found .row", has_text="300 g").click(); pause(150); ok("and it opens on 300 g next time", pg.input_value("#amt") == "300" and pg.inner_text("#n-kcal") == "244"); pg.click(SHUT); pause(); pg.locator("#diary .row", has_text="2 g").dblclick(); pause(); pg.click("[data-do=amountRemove]"); pause()
    pg.click("#t-foods"); pause(); pg.locator("#view .seg label", has_text="Foods").click(); pg.click("#top-add"); pause(); pg.click("#new-type"); [pg.fill(f"#f-{k}", v) for k, v in dict(name="Rice bowl", serving="1 bowl (300 g)", kcal="244").items()]; pg.click("[data-do=saveForm]"); pause(); pg.click("#t-diary"); pause()
    pg.click("#add-dinner"); pause(); pg.fill("#add-q", "rice bowl"); pause(150); pg.locator("#add-found .row").first.click(); pause(150); pg.locator(".seg label", has_text="grams").click(); pg.fill("#amt", "50"); pg.locator(".seg label", has_text="bowl").click()
    ok("switching units keeps 50 g exactly", pg.input_value("#amt") == "0.17" and pg.inner_text("#n-kcal") == "40.7", pg.inner_text("#n-kcal")); pg.click("#a-go"); pause(); ok("and logs it exactly", abs(saved("days")[0]["entries"][-1]["amount"] * 300 - 50) < 0.001 and kcal() == "138.3", (saved("days")[0]["entries"][-1]["amount"], kcal())); ctx.close()

    # ---------- your own foods, changed by an AI in my-data.js: the phone follows, and the diary doesn't move ----------
    shake = dict(id="shake", name="Test shake, Vanilla", brand="Gym", shop="MegaMart", serving="1 scoop", grams=30, kcal=120, protein=25, carbs=2, fat=1)
    ctx, net, pg = phone([shake]); again = lambda **new: (ctx.mine["foods"].__setitem__(0, {**ctx.mine["foods"][0], **new}), pg.reload(), pg.wait_for_selector("#add-lunch"), pause(400))
    listed = lambda: (pg.click("#t-foods"), pause(150), pg.fill("#lib-q", "test shake"), pause(150), pg.locator("#lib-found .row", has_text="Test shake").all_inner_texts())[-1]
    tops = lambda box: pg.locator(f"{box} h3").all_inner_texts(); listed(); ok("the numbers have a heading", tops("#lib-found")[0] == "Yours\nCalories", tops("#lib-found")); pg.click("#t-diary"); pause()
    ok("a first-time phone still says hello", pg.is_visible("#hello-new")); ok("your own food is ready to use", "MegaMart" in listed()[0] and listed()[0].endswith("\n120\nP 25g C 2g F 1g"), listed())
    pg.click("#t-diary"); pause(); pg.click("#add-lunch"); pause(); pg.fill("#add-q", "test shake"); pause(150); pg.locator("#add-found .row").first.click(); pause(150); pg.click("#a-go"); pause(); ok("logged", kcal() == "120")
    pg.click("[data-do=add][data-slot=dinner]"); pause(); pg.fill("#add-q", ""); pause(150); pg.locator("[name=add-kind][value=meal]").check(force=True); pause(150); pg.click("#a-newmeal"); pause(150); pg.fill("#m-name", "After gym"); pg.click("[data-do=addItem]"); pause(150); pg.fill("#add-q", "test shake"); pause(150); pg.click("#add-found [data-do=quick]"); pg.click("#sh-back"); pause(150); pg.click("[data-do=saveMeal]"); pause(); pg.click(SHUT) if pg.is_visible("#sh-x") else None; pause()
    again(kcal=130); ok("a new number reaches the list, and the diary keeps its own", listed()[0].endswith("\n130\nP 25g C 2g F 1g") and (pg.click("#t-diary"), pause(), kcal())[-1] == "120")
    pg.click("#t-foods"); pause(150); pg.fill("#lib-q", "after gym"); pause(150); ok("a saved meal gets the new number", pg.locator("#lib-found .row", has_text="After gym").inner_text().endswith("\n130\nP 25g C 2g F 1g"), pg.inner_text("#lib-found"))
    listed(); pg.locator("#lib-found .row", has_text="Test shake").first.click(); pause(150); pg.fill("#f-kcal", "125"); pg.click("[data-do=saveForm]"); pause(); again(); ok("a change in the app stays", listed()[0].endswith("\n125\nP 25g C 2g F 1g"), listed())
    again(kcal=140); ok("until the project changes again", listed()[0].endswith("\n140\nP 25g C 2g F 1g"), listed())
    pg.locator("#lib-found .row", has_text="Test shake").first.click(); pause(150); pg.dblclick("#f-delete"); pause(700); ok("deleting a food asks first, by name", pg.inner_text("#sh-t").startswith("Delete ") and len(saved("foods")) == 1, pg.inner_text("#sheet")); pg.click("#unsure"); pause(); ok("No goes back to the food", pg.is_visible("#f-name")); pg.click("#f-delete"); pause(700); shot("36-food-delete"); pg.click("#sure"); pause(); again(kcal=150); ok("deleted stays deleted", listed() == [], listed()); ctx.close()

    # ---------- Opens at: only fills in the box, in the food's own unit ----------
    beef = dict(id="beef", name="Beef, cooked", serving="100 g", grams=100, opens="100 g", kcal=188, protein=30, carbs=0, fat=6.5); ctx, net, pg = phone([beef])
    pick = lambda slot="lunch": (pg.click("#t-diary"), pause(150), pg.click(f"#add-{slot}"), pause(), pg.fill("#add-q", "beef, cooked"), pause(150), pg.locator("#add-found .row", has_text="Beef, cooked").first.click(), pause(150))
    edit = lambda: (pg.click("#t-foods"), pause(150), pg.fill("#lib-q", "beef, cooked"), pause(150), pg.locator("#lib-found .row", has_text="Beef, cooked").first.click(), pause(150))
    unit = lambda: (pg.input_value("#f-start"), *sorted(pg.locator("#f-startin option").all_inner_texts(), key=lambda x: x != pg.locator("#f-startin option:checked").inner_text()))
    box = lambda: (pg.input_value("#amt"), pg.inner_text("#n-kcal"), pg.inner_text("#n-rest").split()); pick(); ok("opens at 100 g", box()[:2] == ("100", "188"), box()); pg.click("#a-go"); pause()
    edit(); ok("Opens at says its unit", unit() == ("100", "grams"), unit()); pg.fill("#f-start", "5"); shot("23-opens-at"); pg.click("[data-do=saveForm]"); pause()
    beefs = [f for f in saved("foods") if f["name"] == "Beef, cooked"]; ok("the food itself is still 188 per 100 g", len(beefs) == 1 and [beefs[0][k] for k in ("serving", "grams", "kcal", "protein", "fat")] == ["100 g", 100, 188, 30, 6.5], beefs); ok("and what was logged before too", (pg.click("#t-diary"), pause(), kcal())[-1] == "188", kcal())
    pick("dinner"); ok("now opens at 5 g, with everything worked out for 5 g", box() == ("5", "9.4", ["Protein", "1.5", "g", "Carbs", "0", "g", "Fat", "0.3", "g"]), box()); pg.fill("#amt", "250"); ok("and any other amount is right", box()[1] == "470", box()); pg.fill("#amt", "5"); pg.click("#a-go"); pause(); ok("the day adds up", kcal() == "197.4", kcal())
    pg.evaluate("document.getElementById('toast').hidden = true"); pg.click("#add-snacks"); pause(); pg.fill("#add-q", "beef, cooked"); pause(150); pg.locator("#add-found [data-do=quick]").first.click(); pause(); pg.click(SHUT); pause(); ok("the + adds 5 g as well", kcal() == "206.8", kcal())
    edit(); pg.fill("#f-serving", "50 g"); ok("the size follows the serving, and it still opens at 5 g", pg.input_value("#f-grams") == "50" and pg.input_value("#f-start") == "5"); pg.fill("#f-grams", "200"); ok("and the serving follows the size", pg.input_value("#f-serving") == "200 g", pg.input_value("#f-serving"))
    pg.fill("#f-serving", "1 plate"); ok("still 5 g when the serving gets a name, and servings can be picked", unit() == ("5", "grams", "servings"), unit()); pg.fill("#f-serving", "1 plate (300 g)"); pg.fill("#f-grams", "200"); pg.click("[data-do=saveForm]"); pause(); ok("a serving that contradicts its size isn't saved", "Make them the same" in pg.inner_text("#f-err"), pg.inner_text("#f-err")); ctx.close()
    # a food counted in scoops can open in servings or in grams
    ctx, net, pg = phone([dict(id="beef", name="Beef, cooked", serving="1 scoop", grams=32, kcal=120, protein=25, carbs=2, fat=1)]); pick(); ok("a scoop food opens on 1 serving", box()[:2] == ("1", "120"), box()); pg.click(SHUT); pause()
    edit(); ok("servings or grams, as its record allows", unit() == ("1", "servings", "grams"), unit()); pg.fill("#f-start", "1.5"); pg.select_option("#f-startin", "g"); ok("another unit keeps the quantity", unit() == ("48", "grams", "servings"), unit()); pg.fill("#f-start", "40"); shot("23-opens-at"); pg.click("[data-do=saveForm]"); pause()
    pick(); ok("opens at 40 g", box()[:2] == ("40", "150") and pg.input_value("[name=unit]:checked") == "g", box()); pg.locator(".seg label", has_text="scoop").click(); ok("which is 1.25 scoops", box()[:2] == ("1.25", "150"), box()); pg.click(SHUT); pause()
    pg.evaluate("document.getElementById('toast').hidden = true"); pg.click("#add-snacks"); pause(); pg.fill("#add-q", "beef, cooked"); pause(150); pg.locator("#add-found [data-do=quick]").first.click(); pause(); pg.click(SHUT); pause(); ok("the + adds 40 g", kcal() == "150" and "40 g" in pg.inner_text("#diary"), pg.inner_text("#diary"))
    edit(); ok("remembered in grams", unit() == ("40", "grams", "servings"), unit()); pg.select_option("#f-startin", "serving"); pg.fill("#f-start", "2"); pg.click("[data-do=saveForm]"); pause(); pick("dinner"); ok("or 2 servings", box()[:2] == ("2", "240"), box()); pg.click(SHUT); pause()
    edit(); pg.select_option("#f-measure", "ml"); ok("ml for a drink", "ml" in unit() and "grams" not in unit(), unit()); pg.fill("#f-grams", ""); ok("only servings when its size isn't known", unit() == ("2", "servings"), unit()); pg.click(SHUT); ctx.close()

    # ---------- your own eating categories ----------
    ctx, net, pg = phone([shake]); heads = lambda: [h.split("\n")[0] for h in pg.locator("#diary section.meal h2").all_inner_texts()]; put = lambda n, text: pg.locator(".names input").nth(n).fill(text)
    edit = lambda: (pg.click("#t-settings"), pause(150), pg.click("#s-slots"), pause()); keep = lambda: (pg.click("[data-do=saveNames]"), pause(), pg.click("#t-diary"), pause())
    def drag(n, to):  # by the dots in front of a name, to the place of another
        a, b = (pg.locator(".names .grip").nth(i).bounding_box() for i in (n, to)); x = a["x"] + 20
        pg.mouse.move(x, a["y"] + 20); pg.mouse.down(); pg.mouse.move(x, (a["y"] + b["y"]) / 2 + 20, steps=4); pause(60); pg.mouse.move(x, b["y"] + 20, steps=4); pause(60); pg.mouse.up(); pause(100)
    names = lambda: [i.input_value() for i in pg.locator(".names input").all()]
    log = lambda name: (pg.locator("#diary section.meal", has_text=name).locator("[data-do=add]").click(), pause(), pg.fill("#add-q", "test shake"), pause(150), pg.locator("#add-found .row").first.click(), pause(150))
    pg.click("#t-settings"); pause(); ok("Settings lists them", "Breakfast, Lunch, Dinner, Snacks." in pg.inner_text("#slots-box")); pg.click("#s-slots"); pause(); pg.click("#s-add"); pause(150); put(4, "lunch"); pg.click("[data-do=saveNames]"); ok("no two with one name", "same name" in pg.inner_text("#s-err"))
    put(4, "Protein <b>snack</b>"); drag(4, 2); ok("dragged up two places", names() == ["Breakfast", "Lunch", "Protein <b>snack</b>", "Dinner", "Snacks"], names()); drag(0, 4); ok("and down to the end", names()[-1] == "Breakfast" and names()[0] == "Lunch", names()); pg.locator(".names .grip").nth(4).focus(); [pg.keyboard.press("ArrowUp") for _ in range(6)]; ok("the arrow keys move it too", names() == ["Breakfast", "Lunch", "Protein <b>snack</b>", "Dinner", "Snacks"], names()); put(0, "First meal"); shot("25-categories"); pg.click("[data-do=saveNames]"); pause(); pg.click("#t-diary"); pause(); ok("added, moved and renamed", heads() == ["First meal", "Lunch", "Protein <b>snack</b>", "Dinner", "Snacks"], heads())
    log("Protein"); ok("logging offers it", pg.inner_text("#a-go") == "Log to Protein <b>snack</b>" and "Protein <b>snack</b>" in pg.locator("#a-slot option").all_inner_texts(), pg.inner_text("#a-go")); pg.click("#a-go"); pause(); log("First meal"); pg.click("#a-go"); pause()
    pg.reload(); pg.wait_for_selector("#diary section.meal h2 b"); pause(400); ok("still there after closing the app", heads()[2].startswith("Protein") and kcal() == "240", heads()); edit(); put(0, "Breakfast"); put(2, "Protein snack"); keep(); ok("a new name keeps what was logged", heads()[0] == "Breakfast" and pg.locator("#diary section.meal", has_text="Protein snack").locator(".row").count() == 1, heads())
    edit(); pg.click("[aria-label='Remove Protein snack']"); pause(150); keep(); gone = pg.locator("#diary section.meal", has_text="Protein snack"); ok("removing one keeps its food on this day", gone.locator(".row").count() == 1 and gone.locator("[data-do=add]").count() == 0 and kcal() == "240")
    pg.click("#d-prev"); pause(); ok("and it's gone from other days", heads() == ["Breakfast", "Lunch", "Dinner", "Snacks"], heads()); pg.click("#d-next"); pause(); gone.locator(".row").dblclick(); pause(); ok("its food still opens in its own category", pg.locator("#a-slot option:checked").inner_text() == "Protein snack"); pg.click(SHUT); pause()
    edit(); pg.click("#s-add"); put(4, "protein snack"); keep(); ok("adding it again brings it back", heads()[-1] == "protein snack" and pg.locator("#diary section.meal", has_text="protein snack").locator("[data-do=add]").count() == 1 and pg.locator("#diary section.meal", has_text="protein snack").locator(".row").count() == 1, heads())
    edit(); [(pg.locator("[data-do=nameDrop]").first.click(), pause(100)) for _ in range(4)]; ok("one always stays", pg.locator("[data-do=nameDrop]").count() == 0 and pg.locator(".names li").count() == 1); pg.click(SHUT); pg.click("#t-diary"); pause(); ok("closing changes nothing", len(heads()) == 5 and pg.locator("#diary [data-do=editSlots]").count() == 0, heads())
    pg.set_viewport_size({"width": 320, "height": 640}); edit(); ok("fits a small phone", pg.evaluate("(() => { const b = document.getElementById('sh-b'); return b.scrollWidth <= b.clientWidth; })()")); ctx.close()

    # ---------- fingers: the order of a list, swiping away, and holding a food to make a meal ----------
    three = [dict(id=i, name=n, serving="1 cup", grams=100, kcal=k) for i, n, k in (("a", "Apple mix", 50), ("b", "Berry mix", 60), ("c", "Cherry mix", 70))]
    ctx, net, pg = phone(three); touch = ctx.new_cdp_session(pg); rows = lambda: [x.split("\n")[0] for x in pg.locator("#diary .row").all_inner_texts()]
    finger = lambda kind, *at: touch.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y} for x, y in at]})
    def swipe(sel, by, down=0):
        r = pg.locator(sel).first.bounding_box(); x, y = r["x"] + r["width"] / 2, r["y"] + r["height"] / 2; finger("touchStart", (x, y))
        for i in range(1, 9): finger("touchMove", (x + by * i / 8, y + down * i / 8)); pause(16)
        finger("touchEnd"); pause(400)
    def eat(slot, name): pg.click(f"#add-{slot}"); pause(200); pg.locator(".seg label", has_text="Foods").click(); pg.fill("#add-q", name); pause(150); pg.locator("#add-found .row").first.click(); pause(150); pg.click("#a-go"); pause()
    eat("breakfast", "cherry"); ok("the message can be swiped away", pg.is_visible("#toast")); swipe("#toast", 160); ok("and it's gone, with the food still there", not pg.is_visible("#toast") and rows() == ["Cherry mix"])
    eat("breakfast", "apple"); eat("lunch", "berry"); pg.click("#t-foods"); pause(); listed = lambda: [x.split("\n")[0] for x in pg.locator("#lib-found .row").all_inner_texts()]
    first = listed(); pg.click("#l-order"); pause(150); ok("tapping Latest first sorts by name, and back", first == ["Berry mix", "Apple mix", "Cherry mix"] and listed() == ["Apple mix", "Berry mix", "Cherry mix"] and pg.inner_text("#l-order") == "A to Z", (first, listed())); pg.click("#l-order"); pause(150); ok("the latest first again", listed() == first)
    pg.click("#t-diary"); pause(); pg.evaluate("document.getElementById('toast').hidden = true"); swipe("#diary .row", 160); ok("left to right does nothing", len(rows()) == 3); swipe("#diary .row", -40); ok("nor does a small swipe", len(rows()) == 3 and not pg.is_visible("#sheet")); swipe("#diary .row", 5, 120); ok("nor scrolling", len(rows()) == 3)
    pg.evaluate("scrollTo(0, 0)"); pause(); swipe("#diary .row", -170); ok("right to left removes a food", rows() == ["Apple mix", "Berry mix"], rows()); shot("30-swiped"); pg.click("#toast button"); pause(); ok("with a way back", len(rows()) == 3)
    pg.click("#t-settings"); pause(); pg.select_option("#g-swipe", "off"); pause(); pg.reload(); pg.wait_for_selector("#diary .row"); pause(400); swipe("#diary .row", -170); ok("swiping can be turned off, and stays off", len(rows()) == 3); pg.click("#t-settings"); pause(); ok("Settings says so", pg.input_value("#g-swipe") == "off"); pg.click("#t-diary"); pause()
    r = pg.locator("#diary .row", has_text="Apple").bounding_box(); finger("touchStart", (r["x"] + 80, r["y"] + 20)); pause(650); finger("touchEnd"); pause(); ok("holding a food starts choosing", "1 chosen" in pg.inner_text("#picks") and not pg.is_visible("#sheet") and not pg.is_visible("#t-foods"), pg.inner_text("#picks"))
    pg.locator("#diary .row", has_text="Berry").click(); pause(150); shot("31-choosing"); pg.click("#p-drop"); pause(); ok("several can be removed at once, from different times of day", rows() == ["Cherry mix"] and "2 foods removed" in pg.inner_text("#toast"), rows()); pg.click("#toast button"); pause(); ok("and all come back", len(rows()) == 3)
    pg.click("#t-foods"); pause(); pg.locator(".seg label", has_text="Meals").click(); pause(150); pg.click("#top-add"); pause(); pg.click("#m-diary"); pause(); [(pg.locator("#diary .row", has_text=x).click(), pause(100)) for x in ("Apple", "Berry")]
    pg.click("#p-save"); pause(); pg.fill("#m-name", "Mixed"); pg.click("[data-do=saveMeal]"); pause(); ok("what's ticked becomes a meal", [sorted(i["name"] for i in m["items"]) for m in saved("meals")] == [["Apple mix", "Berry mix"]] and pg.is_visible("#t-foods"), saved("meals"))
    # the same two in a meal
    inmeal = lambda: [x.split("\n")[0] for x in pg.locator(".inmeal .row").all_inner_texts()]; pg.click("#t-foods"); pause(); pg.locator("#lib-found .row", has_text="Mixed").click(); pause(); both = inmeal(); pg.locator(".inmeal .row").last.scroll_into_view_if_needed(); pause()
    swipe(".inmeal .row", -170); ok("swiping is still off, in a meal too", inmeal() == both and not pg.is_visible("#amt")); pg.click(SHUT); pg.click("#t-settings"); pause(); pg.select_option("#g-swipe", "left"); pause(); pg.click("#t-foods"); pause(); pg.locator("#lib-found .row", has_text="Mixed").click(); pause(); pg.locator(".inmeal .row").last.scroll_into_view_if_needed(); pause()
    swipe(".inmeal .row", -170); ok("swiping removes a food from a meal", inmeal() == both[1:] and f"{both[0]} removed" in pg.inner_text("#toast"), inmeal()); shot("32-meal-swiped"); pg.click("#toast button"); pause(); ok("and Undo puts it back in its place", inmeal() == both, inmeal())
    r = pg.locator(".inmeal .row").first.bounding_box(); finger("touchStart", (r["x"] + 80, r["y"] + 20)); pause(650); finger("touchEnd"); pause(); ok("holding one starts choosing in a meal", pg.inner_text("#m-drop") == "Remove 1 food" and not pg.is_visible("#amt") and pg.locator("[data-do=saveMeal], #m-delete").count() == 0, pg.inner_text("#sh-f"))
    pg.locator(".inmeal .row").last.click(); pause(150); ok("a tap ticks another", pg.inner_text("#m-drop") == "Remove 2 foods"); shot("33-meal-choosing"); pg.focus("#m-name"); pg.keyboard.press("Enter"); pause(150); ok("Enter in the name removes nothing", len(inmeal()) == 2)
    pg.dblclick("#m-unpick"); pause(700); ok("Cancel tapped twice only cancels", inmeal() == both and pg.is_visible("#m-name") and pg.locator("#sh-f button").all_inner_texts() == ["Delete", "Save meal"], pg.inner_text("#sh-f"))
    amounts = lambda: pg.locator(".inmeal .row small").all_inner_texts(); was = amounts(); pg.locator(".inmeal .row").first.click(); pause(); pg.fill("#amt", "2"); pg.dblclick("#a-go"); pause(700); ok("Save on an amount, tapped twice, goes back to the meal and no further", pg.is_visible("#m-name") and amounts()[0] != was[0] and amounts()[1:] == was[1:] and saved("meals")[0]["items"][0]["amount"] == 1, (was, amounts()))
    pg.locator(".inmeal .row").first.click(); pause(); pg.fill("#amt", "1"); r = pg.locator("#a-go").bounding_box(); [(finger("touchStart", (r["x"] + 20, r["y"] + 24)), pause(40), finger("touchEnd"), pause(80)) for _ in range(2)]; pause(700); ok("nor with a finger, at the end where Delete comes", pg.is_visible("#m-name") and amounts() == was, (was, amounts()))
    pg.locator(".inmeal .row").first.click(); pause(); pg.dblclick("#a-remove"); pause(700); ok("Remove tapped twice takes out one food, and doesn't ask about the meal", inmeal() == both[1:] and pg.is_visible("#m-name"), inmeal()); pg.click(SHUT); pause(); pg.locator("#lib-found .row", has_text="Mixed").click(); pause(); ok("nothing was saved by accident", inmeal() == both, inmeal())
    r = pg.locator(".inmeal .row").first.bounding_box(); finger("touchStart", (r["x"] + 80, r["y"] + 20)); pause(650); finger("touchEnd"); pause(); pg.locator(".inmeal .row").last.click(); pause(150)
    pg.dblclick("#m-drop"); pause(700); ok("both go at once", inmeal() == [] and "2 foods removed" in pg.inner_text("#toast"), inmeal()); pg.click("#toast button"); pause(); ok("and both come back", inmeal() == both)
    r = pg.locator(".inmeal .row").first.bounding_box(); finger("touchStart", (r["x"] + 80, r["y"] + 20)); pause(650); finger("touchEnd"); pause(); pg.locator(".inmeal .row").first.click(); pause(150); ok("unticking the last one stops choosing", pg.locator("#m-drop").count() == 0 and pg.locator("[data-do=saveMeal]").count() == 1)
    # several foods at once into a meal
    pg.click("[data-do=addItem]"); pause(); hold = lambda sel: (lambda r: (finger("touchStart", (r["x"] + 60, r["y"] + 20)), pause(650), finger("touchEnd"), pause()))(pg.locator(sel).first.bounding_box())
    hold("#a-my-c"); ok("holding a food in the list starts choosing", pg.inner_text("#a-picked") == "Add 1 food" and pg.locator("#add-found [data-do=quick]").count() == 0 and not pg.is_visible("#amt"), pg.inner_text("#sheet")); pg.click("#a-my-a"); pause(150); shot("35-choose-to-add")
    pg.fill("#add-q", "berry"); pause(150); pg.locator("#add-found .row").first.click(); pause(150); pg.fill("#add-q", ""); pause(150); ok("a search keeps what's ticked", pg.inner_text("#a-picked") == "Add 3 foods" and pg.locator("#add-found [aria-pressed=true]").count() == 3)
    pg.dblclick("#a-picked"); pause(700); ok("they're added together, and a second tap doesn't save", len(inmeal()) == 5 and pg.is_visible("#m-name") and "3 foods added" in pg.inner_text("#toast"), inmeal()); pg.click("#toast button"); pause(); ok("Undo takes them out again", inmeal() == both, inmeal())
    pg.click("[data-do=addItem]"); pause(); hold("#a-my-c"); pg.click("#a-unpick"); pause(700); ok("Cancel brings the Add buttons back", pg.locator("#add-found [data-do=quick]").count() > 0 and not pg.is_visible("#sh-f") and pg.is_visible("#add-q")); swipe("#a-my-c", -170); ok("swiping does nothing here", pg.is_visible("#a-my-c") and not pg.is_visible("#amt")); pg.click("#sh-back"); pause()
    pg.dblclick("#m-delete"); pause(700); ok("deleting a meal asks first, by name", pg.inner_text("#sh-t").startswith("Delete Mixed") and len(saved("meals")) == 1, pg.inner_text("#sheet")); shot("34-meal-delete"); pg.click("#unsure"); pause(); ok("No goes back to the meal", inmeal() == both)
    pg.fill("#m-name", "Mixed again"); days = saved("days"); pg.click("#m-delete"); pause(700); pg.click("#unsure"); pause(); ok("and to what you had typed", pg.input_value("#m-name") == "Mixed again" and pg.inner_text("#sh-t") == "Edit Mixed again"); pg.fill("#m-name", "Mixed")
    pg.click("#m-delete"); pause(700); pg.dblclick("#sure"); pause(); ok("Yes deletes it, and a second tap doesn't open another tab", len(saved("meals")) == 0 and "Mixed deleted" in pg.inner_text("#toast") and pg.is_visible("#lib-q")); ok("the diary stays as it was", saved("days") == days and len(days) > 0); pg.click("#toast button"); pause(); ok("and Undo still brings it back", len(saved("meals")) == 1)
    pg.click("#t-foods"); pause(); pg.locator("#lib-found .row", has_text="Mixed").click(); pause(); pg.click(SHUT); pause(); ok("a meal closed as it was gives no warning", not pg.is_visible("#toast"), pg.inner_text("#toast"))
    pg.locator("#lib-found .row", has_text="Mixed").click(); pause(); pg.fill("#m-name", "Mixed up"); pg.click(SHUT); pause(); ok("one you changed does", "isn't saved" in pg.inner_text("#toast")); pg.evaluate("document.getElementById('toast').hidden = true")
    pg.click("#t-foods"); pause(); pg.click("#top-add"); pause(); pg.click("#m-diary"); pause(); ok("or start from Create meal", "Tap the foods" in pg.inner_text("#picks") and pg.locator("#p-save").count() == 0); pg.click("[data-do=unpick]"); pause(150); pg.locator("#diary .row").first.dblclick(); pause(); ok("afterwards a tap opens a food again", pg.is_visible("#amt")); ctx.close()

    # ---------- the order of the foods in a meal, dragged by the dots ----------
    many = [dict(id=f"f{i}", name=n, serving="1 cup", grams=100, kcal=10 + i) for i, n in enumerate(["Apple crumble with a very long name that needs three whole lines on a phone, Cinnamon", "Bread", "Cheese", "Dates", *[f"Extra {k}" for k in range(10)]])]
    ctx, net, pg = phone(many, dict(meals=[dict(id="four", name="Four", items=[[f"f{i}", "1 serving"] for i in range(4)]), dict(id="one", name="One", items=[["f1", "1 serving"]]), dict(id="long", name="Long", items=[[f"f{i}", "1 serving"] for i in range(14)])]))
    touch = ctx.new_cdp_session(pg); finger = lambda kind, *at: touch.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y} for x, y in at]}); order = lambda: "".join(x[0] for x in pg.locator(".inmeal .row").all_inner_texts())
    def meal(name): pg.click("#t-foods"); pause(150); pg.locator(".seg label", has_text="Meals").click(); pause(150); pg.locator("#lib-found .row", has_text=name).click(); pause()
    def drag(n, to, still=60):  # with a finger, from the dots of one food to the middle of another
        a, b = (pg.locator(".inmeal li").nth(i).bounding_box() for i in (n, to)); g = pg.locator(".inmeal .grip").nth(n).bounding_box(); x, y = g["x"] + 22, g["y"] + g["height"] / 2; end = b["y"] + b["height"] - (a["y"] + a["height"] - y) if to > n else b["y"] + (y - a["y"])
        finger("touchStart", (x, y)); [(finger("touchMove", (x, y + (end - y) * i / 6)), pause(16)) for i in range(1, 7)]; pause(still); shot(f"37-drag-{n}-{to}"); finger("touchEnd"); pause(150)
    meal("One"); ok("one food has no dots", pg.locator(".inmeal .row").count() == 1 and pg.locator(".grip").count() == 0); pg.click(SHUT); pause(); meal("Four"); ok("each food has its dots", order() == "ABCD" and pg.locator(".inmeal .grip").count() == 4); sum_ = pg.inner_text(".live b"); shot("37-order")
    drag(0, 3); ok("a tall one dragged to the end", order() == "BCDA", order()); drag(3, 1); ok("and back up, to second", order() == "BACD", order()); drag(2, 2); ok("put down where it was, nothing moves", order() == "BACD" and not pg.is_visible("#amt"), order())
    pg.locator(".inmeal .grip").nth(3).focus(); [pg.keyboard.press("ArrowUp") for _ in range(5)]; ok("the arrow keys move it too, and stop at the top", order() == "DBAC", order()); ok("the meal's calories stay the same", pg.inner_text(".live b") == sum_)
    pg.click(SHUT); pause(); ok("closing without saving says so", "isn't saved" in pg.inner_text("#toast")); pg.click("#toast button"); pause(); ok("and goes back to your order", order() == "DBAC", order()); pg.click("[data-do=saveMeal]"); pause(); pg.reload(); pg.wait_for_selector("#diary section.meal"); pause(400); meal("Four"); ok("the order is kept", order() == "DBAC" and pg.inner_text("#sh-t") == "Edit Four", order())
    r = pg.locator(".inmeal .row").nth(1).bounding_box(); at = (r["x"] + r["width"] - 30, r["y"] + 20); finger("touchStart", at); [(finger("touchMove", (at[0] - 25 * i, at[1])), pause(16)) for i in range(1, 9)]; shot("37-swipe-with-dots"); finger("touchEnd"); pause(500); ok("swiping beside the dots still removes one", order() == "DAC", order())
    r = pg.locator(".inmeal .row").first.bounding_box(); finger("touchStart", (r["x"] + 60, r["y"] + 20)); pause(650); finger("touchEnd"); pause(); ok("holding a food still chooses, and the ticks take the place of the dots", pg.inner_text("#m-drop") == "Remove 1 food" and pg.locator(".grip").count() == 0); pg.click("#m-unpick"); pause(150); ok("then the dots are back", pg.locator(".inmeal .grip").count() == 3); pg.click(SHUT); pause()
    meal("Long"); pg.locator(".inmeal li").first.scroll_into_view_if_needed(); g = pg.locator(".inmeal .grip").first.bounding_box(); x, y, low = g["x"] + 22, g["y"] + g["height"] / 2, pg.locator("#sh-f").bounding_box()["y"] - 12; finger("touchStart", (x, y)); [(finger("touchMove", (x, y + (low - y) * i / 6)), pause(16)) for i in range(1, 7)]; pause(3000); finger("touchEnd"); pause(150)
    ok("held at the edge, a long meal moves along to its end", order() == "BCD" + "E" * 10 + "A" and pg.evaluate("document.getElementById('sh-b').scrollTop") > 100, order()); ctx.close()

    # ---------- water in a meal counts in the day's water, once ----------
    ctx, net, pg = phone([shake], dict(meals=[dict(id="gym", name="After gym", items=[["shake", "1 serving"]])], targets=dict(kcal=2000, water=3000))); water = lambda: pg.inner_text("#w-set b"); tapped = lambda: next((d["water"] for d in saved("days")), 0)
    def meal(): pg.click("#t-foods"); pause(150); pg.locator(".seg label", has_text="Meals").click(); pause(150); pg.locator("#lib-found .row", has_text="After gym").click(); pause()
    def eat(slot): pg.click(f"#add-{slot}"); pause(200); pg.locator(".seg label", has_text="Meals").click(); pause(150); pg.locator("#add-found [data-do=quick]").first.click(); pause(); pg.click("#sh-back"); pause()
    pg.click("#w-more"); pause(); ok("a tap is 200 ml", water() == "200"); meal(); before = pg.inner_text(".live b"); pg.click("[data-do=addItem]"); pause(); pg.fill("#add-q", "water"); pause(150); top = pg.locator("#add-found .row").first; ok("searching finds plain water first, and it isn't called USDA's", top.inner_text().split("\n")[0] == "Water" and "USDA" not in top.inner_text(), pg.inner_text("#add-found")); shot("38-find-water")
    top.click(); pause(); ok("it opens at 200, in ml", pg.input_value("#amt") == "200" and "ml" in pg.inner_text("#sh-b")); pg.fill("#amt", "500"); pg.click("#a-go"); pause(); pg.click("#sh-back") if pg.is_visible("#add-q") else None; pause()
    ok("it's in the meal, without calories", "Water\n500 ml" in pg.inner_text(".inmeal") and pg.inner_text(".live b") == before, pg.inner_text(".inmeal")); shot("38-water-in-meal"); pg.click("[data-do=saveMeal]"); pause(); pg.click("#t-diary"); pause(); ok("a saved meal adds nothing to the day yet", water() == "200")
    eat("lunch"); ok("logging the meal adds its water", water() == "700" and tapped() == 200, (water(), tapped())); pg.reload(); pg.wait_for_selector("#diary .row"); pause(400); ok("and it's still there after closing the app", water() == "700"); shot("38-water-day")
    pg.click("#w-more"); pause(); pg.click("#w-less"); pause(); pg.click("#w-less"); pause(); ok("the buttons only change what was tapped", water() == "500" and tapped() == 0, (water(), tapped())); pg.click("#w-less"); pause(); ok("and say where the rest is", water() == "500" and "what you logged" in pg.inner_text("#toast"), pg.inner_text("#toast"))
    pg.click("#w-set"); pause(); ok("typing the total starts from all of it", pg.input_value("#w-ml") == "500"); pg.fill("#w-ml", "300"); pg.click("[data-do=saveWater]"); pause(); ok("less than the meal has isn't possible", "500 ml is in what you logged" in pg.inner_text("#w-err")); shot("38-water-less"); pg.fill("#w-ml", "1200"); pg.click("[data-do=saveWater]"); pause(); ok("more is", water() == "1,200" and tapped() == 700, (water(), tapped()))
    pg.locator("#diary [data-do=unfold]").first.dblclick(); pause(); pg.locator("#diary .in .row", has_text="Water").dblclick(); pause(); pg.fill("#amt", "250"); pg.click("#a-go"); pause(); ok("changing the water in the diary changes the day", water() == "950", water())
    pg.locator("#diary [data-do=dropGroup]").click(); pause(); ok("removing the meal takes its water with it", water() == "700" and tapped() == 700, (water(), tapped())); pg.click("#toast button"); pause(); ok("and Undo brings both back", water() == "950", water()); eat("dinner"); ok("the meal itself still has 500", water() == "1,450", water())
    pg.click("#add-snacks"); pause(200); pg.locator(".seg label", has_text="Foods").click(); pg.fill("#add-q", "water"); pause(150); pg.locator("#add-found [data-do=quick]").first.click(); pause(); pg.click("#sh-back"); pause(); ok("water logged on its own counts too", water() == "1,650", water()); ctx.close()

    # ---------- amounts are written already worked out ----------
    ctx, net, pg = phone([dict(id="salt", name="Hydration mix, Lemon", brand="Acme", serving="1 scoop", kcal=8), dict(id="crisp", name="Rye crisps", serving="2 biscuits (33 g)", grams=33, kcal=120), dict(id="oats", name="Loose oats", serving="100 g", grams=100, kcal=380),
        dict(id="cod", name="Cod, baked", serving="100 g", grams=100, kcal=95, protein=20.6, carbs=0, fat=0.9), dict(id="col", name="Collagen", serving="1 scoop", kcal=20, protein=4.9)], dict(meals=[dict(id="fish", name="Fish plate", items=[["cod", "100 g"], ["col", "1 serving"]])]))
    def eat(name, amount): pg.click("#add-lunch"); pause(200); pg.fill("#add-q", name); pause(150); pg.locator("#add-found .row").first.click(); pause(); pg.fill("#amt", amount); pause(100); seen = (pg.inner_text("#sh-b"), pg.inner_text("#n-size") if pg.is_visible("#n-size") else ""); pg.click("#a-go"); pause(); return seen
    text = lambda name: pg.locator("#diary .row", has_text=name).locator("small").inner_text(); body, size = eat("hydration", "0.25"); ok("a quarter of a scoop, with no sum to do", text("Hydration") == "Acme · 0.25 scoop" and size == "" and "scoop" in body and "×" not in body, (text("Hydration"), size, body)); shot("39-quarter-scoop")
    body, size = eat("rye", "1.5"); ok("one and a half times two biscuits is three", text("Rye") == "3 biscuits (49.5 g)" and size == "3 biscuits (49.5 g)", (text("Rye"), size)); body, size = eat("loose", "50"); ok("a weighed food is simply its weight", text("Loose") == "50 g" and size == "", (text("Loose"), size))
    pg.click("#t-foods"); pause(); pg.locator("#view .seg label", has_text="Foods").click(); pause(150); small = lambda name, box="#lib-found": pg.locator(f"{box} .row", has_text=name).locator("b").inner_text(); shot("40-macros")
    ok("protein, carbs and fat are under the calories, in whole numbers", small("Cod") == "95\nP 21g C 0g F 1g", small("Cod")); ok("an unknown one is left out", small("Collagen") == "20\nP 5g", small("Collagen")); ok("nothing is added when all are 0", small("Hydration") == "8", small("Hydration"))
    ok("spoken in full", pg.locator("#lib-found .row", has_text="Cod").locator("b small").get_attribute("aria-label") == "Protein 21 g, Carbs 0 g, Fat 1 g"); pg.locator("#view .seg label", has_text="Meals").click(); pause(150); ok("a meal shows its total", small("Fish") == "115\nP 26g C 0g F 1g", small("Fish"))
    pg.click("#t-diary"); pause(); pg.click("#add-dinner"); pause(); pg.locator(".seg label", has_text="Foods").click(); pause(150); ok("the same while logging", small("Cod", "#add-found") == "95\nP 21g C 0g F 1g"); shot("40-macros-log"); pg.locator("#add-found .row", has_text="Cod").locator("xpath=..").locator("[data-do=quick]").click(); pause(); pg.locator("#add-found .row", has_text="Collagen").locator("xpath=..").locator("[data-do=quick]").click(); pause(); pg.click("#sh-back"); pause()
    category = lambda slot: pg.locator("#diary section.meal", has_text=slot).locator("h2 + small").all_inner_texts(); ok("and in the diary, for each food", small("Cod", "#diary") == "95\nP 21g C 0g F 1g" and small("Collagen", "#diary") == "20\nP 5g", (small("Cod", "#diary"), small("Collagen", "#diary")))
    ok("and for a category, without dots", category("Dinner") == ["P 26g C 0g F 1g"], category("Dinner")); ok("the letters are bold and the numbers aren't", pg.evaluate("(() => { const s = document.querySelector('#diary .row .pcf'); return [getComputedStyle(s.querySelector('i')).fontWeight, getComputedStyle(s).fontWeight]; })()") == ["700", "400"]); shot("40-macros-diary")
    pg.locator("#diary .row", has_text="Hydration").dblclick(); pause(); shot("39-amount"); ok("editing it opens at what was logged", pg.input_value("#amt") == "0.25"); pg.fill("#amt", "2"); pg.click("#a-go"); pause(); ok("two are scoops", text("Hydration") == "Acme · 2 scoops", text("Hydration"))
    pg.locator("#diary .row", has_text="Rye").dblclick(); pause(); pg.fill("#amt", "0.5"); pause(100); shot("39-biscuits"); ok("the total follows as you type", pg.inner_text("#n-size") == "1 biscuit (16.5 g)", pg.inner_text("#n-size")); ctx.close()

    # ---------- choosing a whole meal in the diary, or only some of its foods ----------
    ctx, net, pg = phone([dict(id=i, name=n, serving="1 cup", grams=100, kcal=k) for i, n, k in (("a", "Apple", 50), ("b", "Berry", 60), ("c", "Cherry", 70), ("d", "Date", 80))], dict(meals=[dict(id="shake", name="Morning shake", items=[["a", "1 serving"], ["b", "1 serving"], ["c", "1 serving"]])]))
    pg.click("#add-breakfast"); pause(200); pg.locator(".seg label", has_text="Meals").click(); pause(150); pg.locator("#add-found [data-do=quick]").first.click(); pause(); pg.fill("#add-q", "date"); pause(150); pg.locator("#add-found [data-do=quick]").first.click(); pause(); pg.click("#sh-back"); pause(); pg.evaluate("document.getElementById('toast').hidden = true")
    seen = lambda: [(x.split("\n")[0], m) for x, m in zip(pg.locator("#diary .row").all_inner_texts(), pg.locator("#diary .row").evaluate_all("(l) => l.map((e) => e.getAttribute('aria-pressed'))"))]; count = lambda: pg.inner_text("#picks span") if pg.locator("#picks span").count() else ""; row = lambda name: pg.locator("#diary .row", has_text=name)
    def hold(name): r = row(name).bounding_box(); pg.mouse.move(r["x"] + 80, r["y"] + 15); pg.mouse.down(); pause(650); pg.mouse.up(); pause()
    ok("a meal and a food are in another colour than their category", pg.evaluate("[...document.querySelectorAll('#diary .row > span, #diary .row > b')].every((e) => getComputedStyle(e).color !== getComputedStyle(document.querySelector('#diary h2')).color)")); ok("only the category is bold, not the meal, the food or their calories", pg.evaluate("[...document.querySelectorAll('#diary .row > span, #diary .row > b')].every((e) => getComputedStyle(e).fontWeight < 600) && !document.querySelector('#diary .row strong') && getComputedStyle(document.querySelector('#diary h2')).fontWeight >= 700"))
    hold("Morning shake"); ok("holding a meal ticks all its foods, and shows them", seen() == [("Morning shake", "true"), ("Apple", "true"), ("Berry", "true"), ("Cherry", "true"), ("Date", "false")] and count() == "3 chosen", (seen(), count())); shot("41-whole-meal"); ok("Remove this meal isn't in the way", pg.locator("#diary [data-do=dropGroup]").count() == 0)
    row("Berry").click(); pause(150); ok("one of them can be unticked", dict(seen())["Morning shake"] == "mixed" and dict(seen())["Berry"] == "false" and count() == "2 chosen", seen()); shot("41-some-of-a-meal"); row("Morning shake").click(); pause(150); ok("the meal ticks the rest", count() == "3 chosen" and dict(seen())["Morning shake"] == "true"); row("Morning shake").click(); pause(150); ok("and then none, still open", dict(seen())["Morning shake"] == "false" and len(seen()) == 5 and "Tap the foods" in count(), seen())
    row("Cherry").click(); row("Date").click(); pause(150); ok("one from the meal and one beside it", count() == "2 chosen", seen()); pg.click("#p-drop"); pause(); ok("only those two are removed", [x for x, _ in seen()] == ["Morning shake"] and "2 foods" in row("Morning shake").inner_text() and kcal() == "110", (seen(), kcal())); pg.click("#toast button"); pause(); ok("Undo brings both back", kcal() == "260" and [x for x, _ in seen()] == ["Morning shake", "Date"], seen())
    row("Morning shake").dblclick(); pause(); ok("a tap still opens the meal", [x for x, _ in seen()] == ["Morning shake", "Apple", "Berry", "Cherry", "Date"], seen()); hold("Apple"); ok("holding a food inside it ticks only that one", count() == "1 chosen" and seen()[:3] == [("Morning shake", "mixed"), ("Apple", "true"), ("Berry", "false")], seen()); pg.click("#p-drop"); pause(); pg.click("#toast button"); pause(); ok("Undo puts it back in its own place", [x for x, _ in seen()][1:4] == ["Apple", "Berry", "Cherry"], seen())
    hold("Berry"); row("Date").click(); pause(150); pg.click("#p-save"); pause(); ok("some of a meal can become a new meal", [x.split("\n")[0] for x in pg.locator(".inmeal .row").all_inner_texts()] == ["Berry", "Date"], pg.inner_text(".inmeal")); pg.click(SHUT); pause(); row("Morning shake").dblclick(); pause(); hold("Morning shake"); pg.click("[data-do=unpick]"); pause(); ok("a meal that opened for choosing closes again after", [x for x, _ in seen()] == ["Morning shake", "Date"] and kcal() == "260", seen()); ctx.close()

    # ---------- one tap in the diary only highlights, a second one opens ----------
    ctx, net, pg = phone([dict(id=i, name=n, serving="1 cup", grams=100, kcal=k, protein=9) for i, n, k in (("a", "Apple", 50), ("b", "Berry", 60))], dict(meals=[dict(id="shake", name="Morning shake", items=[["a", "1 serving"], ["b", "1 serving"]])]))
    pg.click("#add-breakfast"); pause(200); pg.locator(".seg label", has_text="Meals").click(); pause(150); pg.locator("#add-found [data-do=quick]").first.click(); pause(); pg.fill("#add-q", "berry"); pause(150); pg.locator("#add-found [data-do=quick]").first.click(); pause(); pg.click("#sh-back"); pause(); before = (saved("days"), pg.locator("#diary .row").all_inner_texts())
    row = lambda name: pg.locator("#diary .row", has_text=name); lit = lambda: [x.split("\n")[0] for x in pg.locator("#diary .row[aria-current]").all_inner_texts()]
    row("Berry").click(); pause(700); ok("one tap highlights a food and nothing else", lit() == ["Berry"] and not pg.is_visible("#sheet") and (saved("days"), pg.locator("#diary .row").all_inner_texts()) == before, lit()); shot("42-lit"); ok("it's a tint, on one row only", pg.evaluate("(() => { const c = [...document.querySelectorAll('#diary .row')].map((e) => getComputedStyle(e).backgroundColor); return new Set(c).size === 2 && c[1] !== c[0]; })()"))
    row("Morning shake").click(); pause(700); ok("a tap on a meal moves the highlight there, and it stays closed", lit() == ["Morning shake"] and pg.locator("#diary .in").count() == 0, lit()); row("Morning shake").click(); pause(700); ok("the second tap opens the meal", pg.locator("#diary .in .row").count() == 2 and lit() == ["Morning shake"]); pg.locator("#diary .in .row", has_text="Apple").click(); pause(); ok("a food inside it can be highlighted too", lit() == ["Apple"], lit()); shot("42-lit-inside")
    pg.click("#d-next"); pause(); pg.click("#d-prev"); pause(); ok("doing anything else takes it away", lit() == [], lit()); row("Berry").last.click(); pause(700); row("Berry").last.click(); pause(); ok("the second tap opens the food", pg.is_visible("#amt") and pg.input_value("#amt") == "1"); pg.click(SHUT); pause(); ok("and it's not highlighted after", lit() == [])
    row("Berry").last.click(); pause(); r = row("Berry").last.bounding_box(); pg.mouse.move(r["x"] + 80, r["y"] + 15); pg.mouse.down(); pause(650); pg.mouse.up(); pause(); ok("holding still chooses several", "1 chosen" in pg.inner_text("#picks") and lit() == [], pg.inner_text("#picks")); ctx.close()

    # ---------- everything can be changed in the app ----------
    ctx, net, pg = phone([dict(shake, source="https://www.example.com/label")]); pg.click("#add-lunch"); pause(); pg.fill("#add-q", "test shake"); pause(150); pg.locator("#add-found .row").first.click(); pause(150); pg.click("#a-go"); pause()
    form = lambda: (pg.click("#t-foods"), pause(150), pg.fill("#lib-q", "shake"), pause(150), pg.locator("#lib-found .row", has_text="shake").first.click(), pause(150)); form()
    pg.click("#f-relink"); ok("the web link can be changed", pg.evaluate("document.activeElement.id") == "f-source" and pg.input_value("#f-source") == "https://www.example.com/label"); shot("26-link"); pg.fill("#f-source", "nonsense"); pg.click("[data-do=saveForm]"); ok("a wrong link is explained", "web link" in pg.inner_text("#f-err"))
    new = dict(name="My shake", brand="Mine", shop="CornerShop", serving="2 scoops", grams="50", start="3", kcal="200", protein="40", carbs="3", fat="2", fibre="1", sugar="2", satfat="0.5", sodium="150", barcode="9400550619126", source="other.example.org/new", spoon="8"); [pg.fill(f"#f-{k}", v) for k, v in new.items()]; pg.select_option("#f-measure", "ml"); pg.fill("#f-spoon", "8"); pg.click("[data-do=saveForm]"); pause()
    got = next(f for f in saved("foods") if f["name"] == "My shake"); ok("every detail of a food", {k: str(got[k]) for k in new} == {**new, "source": "https://other.example.org/new"} and got["liquid"] is True, got)
    form(); pg.click("summary"); pg.fill("#f-source", ""); pg.click("[data-do=saveForm]"); pause(); ok("and a link can be removed", "source" not in next(f for f in saved("foods") if f["name"] == "My shake"))
    pg.click("#t-diary"); pause(); ok("the day keeps what was logged", kcal() == "120"); pg.locator("#diary .row", has_text="Test shake").dblclick(); pause(); pg.click("[data-do=editFood]"); pause(); pg.fill("#f-kcal", "210"); pg.click("[data-do=saveForm]"); pause(); pg.click("#toast button"); pause(); ok("unless you ask for the new numbers", kcal() == "126" and "My shake" in pg.inner_text("#diary"), (kcal(), pg.inner_text("#diary")))
    pg.click("#t-settings"); pause(); pg.fill("#g-pour", "300"); pg.press("#g-pour", "Tab"); pause(); pg.click("#t-diary"); pause(); pg.click("#w-more"); pause(); ok("one tap of water is yours to choose", pg.get_attribute("#w-by", "placeholder") == "300" and "300" in pg.inner_text(".water"))
    pg.click("#t-tried"); pause(); pg.click("#top-add"); pause(); pg.fill("#y-name", "Fizzy drink"); pg.fill("#y-barcode", "9400550619126"); pg.locator(".seg label", has_text="Other").click(); pg.click("#y-reasons"); pause(); pg.locator(".names input").nth(0).fill("Tastes bad"); pg.click("#s-add"); pg.locator(".names input").nth(4).fill("Too sweet"); shot("27-reasons"); pg.click("[data-do=saveNames]"); pause()
    ok("your own reasons, and the note is as you left it", pg.input_value("#y-name") == "Fizzy drink" and pg.input_value("#y-barcode") == "9400550619126" and pg.is_checked("[name=why][value=other]") and [x for x in pg.locator(".seg label").all_inner_texts()][3:] == ["Tastes bad", "Makes me bloated", "Makes me gassy", "Other", "Too sweet"], pg.locator(".seg label").all_inner_texts())
    pg.locator(".seg label", has_text="Too sweet").click(); pg.click("[data-do=saveTried]"); pause(); pg.fill("#tr-q", "too sweet"); pause(150); ok("and found by them", "Fizzy drink" in pg.inner_text("#tr-found") and "Other, Too sweet" in pg.inner_text("#tr-found"), pg.inner_text("#tr-found")); ctx.close()

    # ---------- the rest of the owner's data in my-data.js: an AI can change all of it, and so can the app ----------
    own = dict(folders=[dict(id="gym", name="Gym days")], meals=[dict(id="after", name="After gym", folder="gym", items=[["shake", "2 servings"], ["usda-1105314", "50 g"]])], targets=dict(kcal=1800, protein=150),
               tried=[dict(id="mint", name="Mint bar", brand="Gym", again="no", why="flavour", note="Like toothpaste", at="2026-12-01")], slots=[dict(id="breakfast", name="Breakfast"), dict(id="protein", name="Protein time"), dict(id="dinner", name="Dinner")])
    ctx, net, pg = phone([shake], own); again = lambda: (pg.reload(), pg.wait_for_selector("#diary section.meal"), pause(400)); heads = lambda: [h.split("\n")[0] for h in pg.locator("#diary section.meal h2").all_inner_texts()]
    find = lambda tab, box, q: (pg.click(f"#t-{tab}"), pause(150), pg.fill(box, q), pause(150)); meal = lambda: (find("foods", "#lib-q", "after gym"), pg.locator("#lib-found .row", has_text="After gym").all_inner_texts())[-1]
    ok("targets and categories from the file", heads() == ["Breakfast", "Protein time", "Dinner"] and "of 1,800" in pg.inner_text(".big"), heads()); ok("a meal from the file adds up", len(meal()) == 1 and meal()[0].startswith("After gym\nGym days") and meal()[0].endswith("\n288.5\nP 50g C 16g F 2g"), meal())
    find("tried", "#tr-q", "mint"); ok("and a note", "Don't buy again · Bad flavour" in pg.inner_text("#tr-found") and "toothpaste" in pg.inner_text("#tr-found"))
    pg.locator("#tr-found .row", has_text="Mint").first.click(); pause(150); pg.locator(".seg label", has_text="Not sure").click(); pg.click("[data-do=saveTried]"); pause(); pg.click("#t-settings"); pause(); pg.fill("#g-kcal", "1900"); pg.press("#g-kcal", "Tab"); pause(); pg.click("#s-slots"); pause(); pg.click("#s-add"); pg.locator(".names input").nth(3).fill("Supper"); pg.click("[data-do=saveNames]"); pause()
    meal(); pg.locator("#lib-found .row", has_text="After gym").click(); pause(150); pg.fill("#m-name", "After gym, big"); pg.click("[data-do=saveMeal]"); pause(); again(); pg.click("#t-diary"); pause()
    ok("what the app changes stays", heads() == ["Breakfast", "Protein time", "Dinner", "Supper"] and "of 1,900" in pg.inner_text(".big") and "big" in meal()[0] and (find("tried", "#tr-q", "mint"), "Not sure" in pg.inner_text("#tr-found"))[-1])
    ctx.mine["foods"][0]["kcal"] = 130; again(); ok("a food's new number reaches your version of a meal", "big" in meal()[0] and meal()[0].endswith("\n308.5\nP 50g C 16g F 2g"), meal())
    ctx.mine["targets"]["kcal"] = 2000; ctx.mine["tried"][0]["again"] = "yes"; ctx.mine["meals"][0]["name"] = "After the gym"; ctx.mine["slots"][1]["name"] = "Protein snack"; again(); pg.click("#t-diary"); pause()
    ok("a later change in the file wins", heads() == ["Breakfast", "Protein snack", "Dinner", "Supper"] and "of 2,000" in pg.inner_text(".big") and (find("tried", "#tr-q", "mint"), "Buy again" in pg.inner_text("#tr-found"))[-1])
    pg.locator("#tr-found .row", has_text="Mint").first.click(); pause(150); pg.click("[data-do=deleteTried]"); pause(); find("foods", "#lib-q", "after the gym"); pg.locator("#lib-found .row", has_text="After the gym").click(); pause(150); pg.click("#m-delete"); pause(700); pg.click("#sure"); pause(); ctx.mine["tried"][0]["again"] = "maybe"; again()
    ok("deleted stays deleted", (find("tried", "#tr-q", "mint"), pg.locator("#tr-found [data-do=editTried]").count())[-1] == 0 and (find("foods", "#lib-q", "after the gym"), pg.locator("#lib-found .row", has_text="After the gym").count())[-1] == 0)
    pg.click("#t-settings"); pause(); pg.click("#d-backup"); pg.wait_for_selector("#b-copy"); pg.click("#b-copy"); pause(); copied = pg.evaluate("navigator.clipboard.readText()"); pg.click(SHUT); pause()
    ctx2, net2, new = phone(); new.click("#hello-restore"); new.fill("#b-paste", copied); new.wait_for_selector("[data-do=restoreAdd]"); new.click("[data-do=restoreAdd]"); new.wait_for_timeout(600); new.click("#t-foods"); new.wait_for_timeout(200); new.locator("[name=lib-kind][value=food]").check(force=True); new.wait_for_timeout(150)
    ok("a backup carries it all to a blank copy of the app", "Test shake" in new.inner_text("#lib-found") and (new.click("#t-diary"), new.wait_for_timeout(300), "Protein snack" in new.inner_text("#diary") and "of 2,000" in new.inner_text(".big"))[-1], new.inner_text("body")[:300]); ctx2.close(); ctx.close()

    # ---------- sharing a food or a meal as a code or a link ----------
    ctx, net, pg = phone([dict(shake, opens="40 g", barcode="9400550619126", spoon=8)]); find("foods", "#lib-q", "test shake"); pg.locator("#lib-found .row", has_text="Test shake").click(); pause(150); pg.click("#f-share"); pause(); shot("28-share"); code = pg.input_value("#s-text"); pg.click("#s-link"); pause(); link = pg.evaluate("navigator.clipboard.readText()")
    ok("a short code, and a link with it", code.startswith("FL1-") and len(code) < 160 and link == pg.url.split("#")[0] + "#" + code, (len(code), link)); pg.click("[data-do=sendShare]"); pause(); sent = pg.evaluate("window.__shared.text"); ok("the message says what it is", "Test shake, Vanilla: 120 calories" in sent and link in sent, sent)
    pg.click("#sh-back"); pause(); ok("Back is the food again", pg.input_value("#f-name") == "Test shake, Vanilla"); pg.click(SHUT); pause()
    pg.click("#t-diary"); pause(); pg.click("#add-lunch"); pause(); pg.locator("[name=add-kind][value=meal]").check(force=True); pause(150); pg.click("#a-newmeal"); pause(150); pg.fill("#m-name", "Gym lunch"); pg.click("[data-do=addItem]"); pause(150); pg.fill("#add-q", "test shake"); pause(150); pg.click("#add-found [data-do=quick]"); pg.fill("#add-q", "banana"); pause(150); pg.click("#add-found [data-do=quick]"); pg.click("#sh-back"); pause(150); pg.click("#m-share"); pause(); meal_code = pg.input_value("#s-text"); pg.click("#sh-back"); pause(); pg.click("[data-do=saveMeal]"); pause(); ctx.close()
    ctx, net, pg = phone(); pg.goto("about:blank"); pg.goto(site + "#" + code); pg.wait_for_selector("#f-name"); pause()
    ok("the link opens the food on another phone", [pg.input_value(f"#f-{k}") for k in ("name", "brand", "shop", "serving", "grams", "kcal", "protein", "start", "spoon", "barcode")] == ["Test shake, Vanilla", "Gym", "MegaMart", "1 scoop", "30", "120", "25", "40", "8", "9400550619126"] and "#" not in pg.url, pg.url); pg.click("[data-do=saveForm]"); pause(); pg.goto(site + "#" + code); pg.wait_for_selector("#f-name"); ok("and in an app that was already open", "already have this one" in sheet()); pg.click(SHUT); pause()
    pg.click("#top-add"); pause(); pg.click("#new-paste"); pause(); pg.fill("#paste", code[:-9]); pg.click("[data-do=readPaste]") if not pg.is_visible("#paste-err") else None; ok("a code that was cut off is explained", "isn't complete" in pg.inner_text("#paste-err"), pg.inner_text("#paste-err")); pg.fill("#paste", f"Try this one! {code}."); pg.wait_for_selector("#f-name"); ok("a pasted code works too, and says you have it", "already have this one, with the same numbers" in sheet(), sheet()); pg.click(SHUT); pause()
    pg.click("#t-foods"); pause(); pg.fill("#lib-q", "test shake"); pause(150); pg.locator("#lib-found .row", has_text="Test shake").click(); pause(150); pg.fill("#f-kcal", "125"); pg.click("[data-do=saveForm]"); pause(); pg.fill("#lib-q", meal_code); pg.wait_for_selector("#r-go"); shot("29-shared-meal")
    ok("a meal comes with its foods and amounts", "2 foods found" in pg.inner_text("#sh-t") and pg.is_checked("#together") and pg.input_value("#r-name") == "Gym lunch" and "40 g · 160 calories" in sheet(), sheet()); pg.click("#r-go"); pause()
    ok("your own food keeps your numbers", next(f for f in saved("foods") if f["name"].startswith("Test"))["kcal"] == 125 and [i["amount"] for i in saved("meals")[0]["items"]] == [40, 1] and len(saved("foods")) == 2, (saved("meals"), len(saved("foods")))); ok("nothing went over the internet", net.asked == [], net.asked); ctx.close()

    # ---------- products you've tried, and whether to buy them again ----------
    ctx, net, pg = phone([shake]); pg.click("#t-tried"); pause(); shot("19-tried-empty"); ok("says what it's for", "makes me bloated" in pg.inner_text("#tr-found") and pg.inner_text("#top-add") == "Add note")
    pg.click("#top-add"); pause(); ok("starts on don't buy again", pg.input_value("[name=again]:checked") == "no"); pg.click("[data-do=saveTried]"); ok("a name is needed", pg.is_visible("#y-err"))
    pg.fill("#y-name", "Protein bar, Mint"); pg.fill("#y-brand", "Gym"); pg.fill("#y-shop", "CornerShop"); pg.locator(".seg label", has_text="Bad flavour").click(); pg.locator(".seg label", has_text="bloated").click(); pg.fill("#y-note", "Tastes like <b>toothpaste</b>"); shot("20-tried-form"); pg.click("[data-do=saveTried]"); pause()
    note = lambda: pg.inner_text("#tr-found"); ok("the note is listed", all(x in note() for x in ("Protein bar, Mint", "Gym · CornerShop", "Don't buy again · Bad flavour, Makes me bloated", "<b>toothpaste</b>")), note())
    pg.fill("#tr-q", "bloated"); pause(150); ok("found by its problem", "Mint" in note()); pg.fill("#tr-q", "bar choc"); pause(150); ok("another flavour isn't noted", "no note" in note() and "Add “bar choc”" in note(), note())
    pg.fill("#tr-q", "shake"); pause(150); pg.locator("#tr-found [data-do=noteFood]").click(); pause(); ok("one of your foods is filled in", [pg.input_value(f"#y-{k}") for k in ("name", "brand", "shop")] == ["Test shake, Vanilla", "Gym", "MegaMart"]); pg.locator(".seg label", has_text="gassy").click(); pg.click("[data-do=saveTried]"); pause()
    pg.fill("#tr-q", ""); pg.click("#tr-scan"); pause(400); pg.evaluate("window.__barcode = '3017620422003'"); pg.wait_for_selector("#y-name"); ok("scanning fills in the name", pg.input_value("#y-name") == "Nutella" and pg.input_value("#y-brand") == "Ferrero"); pg.locator(".seg label", has_text="Not sure").click(); pg.click("[data-do=saveTried]"); pause(); shot("21-tried")
    pg.click("#tr-scan"); pg.wait_for_selector("#y-name"); ok("scanning it again opens your note", pg.inner_text("#sh-t") == "Your note" and pg.input_value("[name=again]:checked") == "maybe"); pg.click(SHUT); pause(); pg.evaluate("window.__barcode = null")
    net.off = True; pg.click("#tr-scan"); pause(300); pg.fill("#code", "9400550619126"); pg.click("[data-do=typedCode]"); pg.wait_for_selector("#y-name"); ok("with no connection you can still type it", pg.input_value("#y-name") == ""); pg.click(SHUT); pause(); net.off = False
    pg.click("#t-diary"); pause(); pg.click("#add-lunch"); pause(); pg.fill("#add-q", "test shake"); pause(150); ok("the food list warns you", "Don't buy again" in pg.locator("#add-found .row").first.inner_text()); pg.locator("#add-found .row").first.click(); pause(150); shot("22-tried-warning"); ok("so does logging it", "Don't buy again · Makes me gassy" in sheet(), sheet())
    pg.click("#a-note"); pause(); pg.locator(".seg label", has_text="Buy again").last.click(); pg.click("[data-do=saveTried]"); pause(); ok("changed from there, and back to the amount", pg.is_visible("#amt") and "Buy again" in sheet() and "Don't" not in pg.inner_text(".flag"), sheet()); pg.click("#a-go"); pause(); ok("and it still logs", kcal() == "120")
    ok("notes stay on the phone", not any("mint" in json.dumps(a).lower() for a in net.asked)); pg.click("#t-settings"); pause(); pg.click("#d-backup"); pg.wait_for_selector("#b-copy"); ok("a backup counts them", "3 notes" in sheet(), sheet()); pg.click("#b-copy"); pause(); copied = pg.evaluate("navigator.clipboard.readText()"); pg.click(SHUT); pause()
    ctx2, net2, new = phone(); new.click("#hello-restore"); new.fill("#b-paste", copied); new.wait_for_selector("[data-do=restoreAdd]"); new.click("[data-do=restoreAdd]"); new.wait_for_timeout(600); new.click("#t-tried"); new.wait_for_timeout(300); ok("and brings them to a new phone", all(x in new.inner_text("#tr-found") for x in ("Mint", "Nutella", "Test shake")), new.inner_text("#tr-found")); ctx2.close()
    pg.click("#t-tried"); pause(); pg.locator("#tr-found .row", has_text="Mint").click(); pause(); pg.dblclick("#y-delete"); pause(); ok("deleted, with a way back, and a second tap doesn't open the Diary", pg.is_visible("#tr-q") and "Mint" not in note()); pg.click("#toast button"); pause(); ok("undone", "Mint" in note())
    pg.set_viewport_size({"width": 320, "height": 640}); pause(); shot("small-tried"); ok("four tabs fit a small phone", pg.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0 and pg.evaluate("[...document.querySelectorAll('#tabs button')].every((b) => b.scrollWidth <= b.clientWidth)")); ctx.close()

    ctx, net, pg = phone([shake, dict(shake, id="shake-2", name="Test shake, Mocha", shop="CornerShop")]); pg.click("#t-tried"); pause(); pg.click("#top-add"); pause(); pg.locator(".seg label", has_text="gassy").click(); pg.type("#y-name", "mocha"); pause(150); shot("24-tried-offer")
    ok("typing a name offers your foods", pg.locator("#y-found .row").all_inner_texts() == ["Test shake, Mocha\nGym · CornerShop"], pg.inner_text("#y-found")); pg.locator("#y-found .row").click(); ok("which fills in the rest and keeps your ticks", [pg.input_value(f"#y-{k}") for k in ("name", "brand", "shop")] == ["Test shake, Mocha", "Gym", "CornerShop"] and pg.is_checked("[name=why][value=gassy]") and pg.locator("#y-found .row").count() == 0)
    pg.click("[data-do=saveTried]"); pause(); pg.click("#t-foods"); pause(); pg.fill("#lib-q", "test shake"); pause(150); ok("only that flavour is flagged", ["Don't" in x for x in sorted(pg.locator("#lib-found .row").all_inner_texts())] == [True, False], pg.inner_text("#lib-found"))
    pg.click("#t-tried"); pause(); pg.click("#top-add"); pause(); pg.type("#y-name", "mocha"); pause(150); pg.locator("#y-found .row").click(); pause(); ok("a food you already noted opens its note", pg.inner_text("#sh-t") == "Your note" and pg.is_checked("[name=why][value=gassy]")); ctx.close()

    # ---------- opened straight from the folder, with no web server: how the owner tries a change on a computer ----------
    ctx = b.new_context(**PHONE); my_data(ctx); pg = ctx.new_page(); listen(pg); pg.goto((ROOT / "index.html").as_uri()); pg.wait_for_selector("#add-lunch"); pause()
    pg.click("#add-lunch"); pause(); pg.fill("#add-q", "banana"); pause(150); pg.locator("#add-found .row").first.click(); pause(150); pg.click("#a-go"); pause(); pg.reload(); pg.wait_for_selector("#add-lunch"); pause(400)
    ok("opens from the folder and keeps its diary", kcal() == "111.6" and pg.evaluate("document.fonts.check('700 16px Archivo')"), kcal()); ctx.close()

    # ---------- kept on the phone: opens with no connection, and notices a new version ----------
    build = lambda version: subprocess.run(["sh", "tools/make_site.sh", version], cwd=ROOT, check=True, capture_output=True) and (ROOT / "_site" / "my-data.js").write_text("const MY_DATA = {};")
    build("test-1"); listed = set(re.search(r"const FILES = \[(.*?)\]", (ROOT / "sw.js").read_text(), re.S)[1].replace('"', "").replace("./", "index.html").split(", "))
    needed = {f.relative_to(ROOT / "_site").as_posix() for f in (ROOT / "_site").rglob("*") if f.is_file()} - {"sw.js", "icons/icon.svg", "icons/apple-touch-icon.png", "fonts/LICENSE.txt"}
    ok("every file the app needs is kept on the phone", listed == needed, listed ^ needed)
    ctx = b.new_context(**PHONE, user_agent=ANDROID); pg = ctx.new_page(); listen(pg); pg.goto(serve(ROOT / "_site")); pg.wait_for_selector("#add-lunch")
    problems = ctx.new_cdp_session(pg).send("Page.getInstallabilityErrors")["installabilityErrors"]; problems = [x for x in problems if x["errorId"] != "in-incognito"]; ok("the phone can install it", not problems, problems)  # test browsers are always incognito
    pg.evaluate("navigator.serviceWorker.ready.then(() => true)"); pause(500); ctx.set_offline(True); pg.reload(); pg.wait_for_selector("#add-lunch"); pause(300)
    pg.click("#add-lunch"); pause(); pg.fill("#add-q", "banana"); pause(150); pg.locator("#add-found .row").first.click(); pause(150); pg.click("#a-go"); pause(); shot("16-offline"); ok("opens and logs with no connection at all", kcal() == "111.6" and pg.evaluate("document.fonts.check('700 16px Archivo')"), kcal())
    ctx.set_offline(False); build("test-2"); pg.evaluate("navigator.serviceWorker.getRegistration().then((r) => r.update())"); pg.locator("#toast", has_text="new version").wait_for(timeout=8000); ok("says when there's a new version", True); pg.click("#toast button"); pg.wait_for_selector("#add-lunch"); pause(400); ok("and keeps the diary", kcal() == "111.6")
    ok("only the new version is kept", pg.evaluate("caches.keys()") == ["my-food-log-test-2"], pg.evaluate("caches.keys()")); ctx.close()
finish()
