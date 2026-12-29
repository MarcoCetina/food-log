"""The normal app on a phone: no AI, scanning, backups, moving to a new phone, connecting each AI, and no connection.
Open Food Facts and the AI companies are replaced by stand-ins, so nothing here uses the internet or costs anything.
Run it from anywhere: python3 tests/phone_test.py"""
import base64, hashlib, json, re, subprocess, urllib.parse
from common import PHONE, ROOT, SHOTS, chrome, errors, finish, listen, ok, serve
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

    def phone(**more):
        """A phone that has never opened the app."""
        ctx = b.new_context(**PHONE, user_agent=ANDROID, service_workers="block", permissions=["clipboard-read", "clipboard-write", "camera"], **more)
        ctx.add_init_script(READER)
        net, page = Internet(ctx), ctx.new_page()
        listen(page)
        page.goto(site)
        page.wait_for_selector("#add-lunch")
        page.wait_for_timeout(250)
        return ctx, net, page

    ctx, net, pg = phone()
    shot = lambda n: pg.screenshot(path=str(SHOTS / f"p-{n}.png"))
    pause = lambda ms=300: pg.wait_for_timeout(ms)
    kcal = lambda page=None: (page or pg).inner_text(".big b").replace(",", "")
    sheet = lambda: pg.inner_text("#sheet")
    saved = lambda table, page=None: (page or pg).evaluate("""(table) => new Promise((done) => { const o = indexedDB.open("my-food-log"); o.onsuccess = () => {
        const r = o.result.transaction(table).objectStore(table).getAll(); r.onsuccess = () => { o.result.close(); done(r.result); }; }; })""", table)
    food = lambda name: next((f for f in saved("foods") if f["name"] == name), None)
    AI_WORDS = re.compile(r"claude|chatgpt|\bAI\b", re.I)

    # ---------- without any AI ----------
    shot("01-first"); ok("first screen offers scanning, typing or a backup", "Scan its barcode or type in" in pg.inner_text(".hello") and pg.is_visible("#hello-restore"), pg.inner_text(".hello"))
    ok("no word about AI on the diary", not AI_WORDS.search(pg.inner_text("body")), pg.inner_text("body"))
    pg.click("#hello-new"); pause(); shot("02-new-food")
    ok("New food: scan, type or paste, and no photo buttons", pg.is_visible("#new-scan") and pg.is_visible("#new-type") and pg.is_visible("#new-paste") and pg.locator("#shoot").count() == 0 and not AI_WORDS.search(sheet()), sheet())

    pg.click("#new-scan"); pause(700); shot("03-scan")
    ok("the camera is on", pg.evaluate("document.getElementById('cam').videoWidth") > 0)
    pg.evaluate("window.__barcode = '3017620422004'"); pause(500); ok("a misread code is ignored", pg.is_visible("#cam"))
    pg.evaluate("window.__barcode = '3017620422003'"); pg.wait_for_selector("#f-name")
    ok("barcode fills in the form", [pg.input_value(f"#f-{k}") for k in ("name", "brand", "serving", "grams", "kcal", "protein")] == ["Nutella", "Ferrero", "15 g", "15", "80.9", "0.95"], [pg.input_value(f"#f-{k}") for k in ("name", "brand", "serving", "grams", "kcal", "protein")])
    ok("says where the numbers are from", "openfoodfacts.org" in sheet()); ok("spoon check needs an AI, so it's hidden", not pg.is_visible("#f-ask")); shot("04-scanned")
    pg.click("[data-do=saveForm]"); pg.wait_for_selector("#amt"); pg.click("#a-go"); pause()
    ok("logged from a barcode", kcal() == "81" and food("Nutella")["barcode"] == "3017620422003", kcal())

    before = len(net.asked); pg.click("#t-add"); pause(); pg.click("#add-scan"); pg.wait_for_selector("#amt")
    ok("next time the barcode finds your own food, without the internet", "Nutella" in pg.inner_text("#sh-t") and len(net.asked) == before, net.asked[before:]); pg.click("#sh-x"); pause()

    pg.evaluate("window.__barcode = null"); pg.click("#t-foods"); pause(); pg.click("#lib-scan"); pause(400)
    pg.fill("#code", "123"); pg.click("[data-do=typedCode]"); ok("a typing slip is caught", "doesn't look right" in pg.inner_text("#c-err"))
    pg.fill("#code", "4 901234 567894"); pg.press("#code", "Enter"); pg.wait_for_selector("#new-type"); shot("05-unknown")
    ok("unknown barcode: save it once yourself", "isn't in Open Food Facts yet" in sheet() and pg.locator("#new-scan").count() == 0, sheet())
    pg.click("#new-type"); [pg.fill(f"#f-{k}", v) for k, v in dict(name="Onigiri", serving="1 onigiri", grams="110", kcal="180").items()]; pg.click("[data-do=saveForm]"); pause()
    ok("saved with its barcode, and nothing logged", food("Onigiri")["barcode"] == "4901234567894" and kcal_unchanged if (kcal_unchanged := len(saved("days")[0]["entries"]) == 1) else False)
    pg.evaluate("window.__barcode = '4901234567894'"); pg.click("#lib-scan"); pg.wait_for_selector("#f-name"); ok("and now it's found", pg.input_value("#f-name") == "Onigiri"); pg.click("#sh-x"); pause()

    pg.evaluate("window.__barcode = '4902102072618'"); pg.click("#lib-scan"); pg.wait_for_selector("#new-type"); ok("a product without nutrition says so", "not its nutrition" in sheet(), sheet())
    pg.click("#new-type"); ok("and passes its name on", pg.input_value("#f-name") == "Green tea"); pg.click("#sh-x"); pause()

    net.off = True; pg.evaluate("window.__barcode = '3017620422027'"); pg.click("#lib-scan"); pg.wait_for_selector("#new-type"); ok("scanning without a connection explains itself", "offline" in sheet() and "Save the food here once" in sheet(), sheet()); pg.click("#sh-x"); pause(); net.off = False
    pg.evaluate("window.__barcode = null; window.__noReader = true"); pg.click("#lib-scan"); pause(300); ok("no barcode reader: type the number", "can't scan" in pg.inner_text("#cam-note") and not pg.is_visible("#cam-box")); pg.click("#sh-x"); pause(); pg.evaluate("window.__noReader = false")

    pg.click("#t-diary"); pause(); pg.click("#add-lunch"); pause(); pg.fill("#add-q", "weet"); pause(150)
    ok("search offers the free database, not an AI", pg.is_visible("#a-online") and pg.locator("#a-ask").count() == 0); shot("06-search")
    pg.click("#a-online"); pg.wait_for_selector("[data-do=onlineFood]"); shot("07-online"); ok("asks for names in English", net.asked[-1]["query"]["langs"] == "en" and net.asked[-1]["query"]["q"] == "weet", net.asked[-1]["query"]); ok("results without doubles or blanks", pg.locator("[data-do=onlineFood]").count() == 1 and "Sanitarium" in sheet(), sheet())
    pg.click("[data-do=onlineFood]"); pg.wait_for_selector("#f-name"); ok("a result opens the form", pg.input_value("#f-serving") == "2 biscuits (33 g)" and pg.input_value("#f-kcal") == "116.8", pg.input_value("#f-kcal"))
    pg.click("#sh-back"); pause(); ok("Back returns to the results", pg.locator("[data-do=onlineFood]").count() == 1); pg.click("[data-do=onlineFood]"); pg.wait_for_selector("#f-name"); pg.click("[data-do=saveForm]"); pg.wait_for_selector("#amt"); pg.click("#a-go"); pause()
    pg.click("#add-lunch"); pause(); pg.fill("#add-q", "zzzz"); pause(150); pg.click("#a-online"); pause(500); ok("nothing online: says so, and keeps the search", "nothing called" in pg.inner_text("#toast") and pg.input_value("#add-q") == "zzzz", pg.inner_text("#toast")); pg.click("#sh-x"); pause()

    # a meal in a folder, water and targets, so there's one of everything
    pg.click("#t-foods"); pause(); pg.locator("[name=lib-kind][value=meal]").check(force=True); pause(150); pg.click("#l-newfolder"); pause(150); pg.fill("#d-name", "Keto"); pg.click("[data-do=saveFolder]"); pause()
    pg.click("#l-newmeal"); pause(150); pg.fill("#m-name", "Wednesday lunch"); pg.click("[data-do=addItem]"); pause(150); pg.fill("#add-q", "egg"); pause(150); pg.click("#add-found [data-do=quick]"); pause(150); pg.click("#sh-back"); pause(150); pg.click("[data-do=saveMeal]"); pause(400)
    pg.click("#t-settings"); pause(); pg.fill("#g-kcal", "1705"); pg.press("#g-kcal", "Tab"); pause(); shot("08-settings")
    settings = pg.inner_text("#view"); ok("Settings: on this phone, no backup yet, AI optional", "kept on this phone and nowhere else" in settings and "Last backup: never" in settings and "the app does everything without one" in settings, settings)
    pg.click("#t-diary"); pause(); pg.click("#w-more"); pause(); total = kcal()
    pg.reload(); pg.wait_for_selector("#add-lunch"); pause(400); ok("everything is still there after closing the app", kcal() == total == "198" and "250" in pg.inner_text(".water"), (kcal(), total))

    # ---------- backups, and moving to a new phone ----------
    pg.evaluate("""() => new Promise((done) => { const o = indexedDB.open("my-food-log"); o.onsuccess = () => { const t = o.result.transaction("one", "readwrite"); t.objectStore("one").put({ id: "backup", data: { since: Date.now() - 20 * 86400000 } }); t.oncomplete = () => { o.result.close(); done(); }; }; })""")
    pg.reload(); pg.wait_for_selector("#nudge"); ok("two weeks without a backup: a quiet reminder", "it has no backup yet" in pg.inner_text("#diary")); pg.click("#nudge"); pg.wait_for_selector("[data-do=backupFile]"); shot("09-backup")
    ok("says what's in it", "3 foods, 1 meal and 1 day" in sheet(), sheet().replace("\n", " / "))
    with pg.expect_download() as got: pg.click("[data-do=backupFile]")
    name, FILE = got.value.suggested_filename, str(SHOTS / "backup.json"); got.value.save_as(FILE); pause(); raw = open(FILE, encoding="utf-8").read(); data = json.loads(raw)
    ok("a dated file any program can read", re.fullmatch(r"food-log-backup-\d{4}-\d\d-\d\d\.json", name) and data["app"] == "my-food-log" and data["targets"] == {"kcal": 1705} and [m["name"] for m in data["meals"]] == ["Wednesday lunch"], (name, raw[:300]))
    ok("the reminder goes away", pg.locator("#nudge").count() == 0)
    pg.click("#t-settings"); pause(); ok("Settings says it was today", "Last backup: today" in pg.inner_text("#data-box")); pg.click("#d-backup"); pg.wait_for_selector("#b-copy"); pg.click("#b-copy"); pause(); copied = pg.evaluate("navigator.clipboard.readText()")
    ok("copying gives the same backup", {**json.loads(copied), "saved": 0} == {**data, "saved": 0}); pg.click("#sh-x"); pause()

    pg.click("#d-backup"); pg.wait_for_selector("[data-do=backupSend]"); pg.click("[data-do=backupSend]"); pause(); ok("a backup can be sent to another app", pg.evaluate("window.__shared.files[0][0]").endswith(".txt") and "Backup sent" in pg.inner_text("#toast"), pg.evaluate("window.__shared"))

    ctx2, net2, new = phone(); new.click("#hello-restore"); new.wait_for_timeout(200); new.screenshot(path=str(SHOTS / "p-10-restore.png"))
    new.set_input_files("#b-file", LABEL); new.wait_for_timeout(300); ok("a photo isn't a backup", "isn't a complete backup" in new.inner_text("#b-err"), new.inner_text("#b-err"))
    new.set_input_files("#b-file", FILE); new.wait_for_selector("[data-do=restoreAdd]"); ok("an empty phone just offers to restore", new.locator("[data-do=restoreAll]").count() == 0 and "3 foods, 1 meal and 1 day" in new.inner_text("#sheet"), new.inner_text("#sheet").replace("\n", " / ")); new.click("[data-do=restoreAdd]"); new.wait_for_timeout(600)
    ok("the new phone has it all", kcal(new) == total and "of 1,705" in new.inner_text(".big") and "250" in new.inner_text(".water") and saved("foods", new) == saved("foods") and saved("meals", new) == saved("meals") and saved("folders", new) == saved("folders"), (kcal(new), new.inner_text(".big")))
    new.click("#w-more"); new.click("#w-more"); new.wait_for_timeout(300); new.click("#t-settings"); new.wait_for_timeout(200); new.click("#d-restore"); new.fill("#b-paste", copied); new.wait_for_selector("[data-do=restoreAll]"); new.screenshot(path=str(SHOTS / "p-11-choose.png"))
    new.click("[data-do=restoreAdd]"); new.wait_for_timeout(500); ok("adding never undoes what you did since", "already here" in new.inner_text("#toast") and "750" in new.inner_text(".water"), new.inner_text("#toast"))
    new.click("#t-settings"); new.wait_for_timeout(200); new.click("#d-restore"); new.fill("#b-paste", copied); new.wait_for_selector("[data-do=restoreAll]"); new.click("[data-do=restoreAll]"); new.wait_for_timeout(600); ok("replacing matches the backup", "250" in new.inner_text(".water"), new.inner_text(".water"))
    new.click("#toast button"); new.wait_for_timeout(600); ok("Undo brings the newer log back", "750" in new.inner_text(".water"), new.inner_text(".water"))
    with new.expect_download() as got: new.click("#t-settings"); new.wait_for_timeout(200); new.click("[data-do=csvDiary]")
    ok("spreadsheet of the diary", "Weet-Bix" in open(got.value.path(), encoding="utf-8-sig").read()); ctx2.close()

    # ---------- ChatGPT through its own app on this phone: free, and nothing is asked over the internet ----------
    before = len(net.asked); pg.click("#ai-on"); pause(); shot("12-connect"); ok("says what's free, what isn't, and where a key stays", "Free: through your ChatGPT app" in sheet() and "about a cent or less" in sheet() and "stays on this phone" in sheet(), sheet())
    pg.click("#ai-app"); pause(400); ok("connected to the app", "ChatGPT is connected, through its app on this phone" in pg.inner_text("#ai-box"), pg.inner_text("#ai-box"))
    copy = lambda text: pg.evaluate("(text) => navigator.clipboard.writeText(text)", text)
    pg.click("#t-foods"); pause(); pg.click("#t-add"); pause(); pg.set_input_files("#shoot", LABEL); pg.wait_for_selector("#hand-send"); shot("17-hand-over"); pg.click("#hand-send"); pause(400); given = pg.evaluate("window.__shared")
    ok("hands over the photo with the instructions", given["files"][0][:2] == ["food-1.jpg", "image/jpeg"] and given["files"][0][2] < 500000 and "Never guess a number" in given["text"] and pg.evaluate("navigator.clipboard.readText()") == given["text"], given["files"])
    pg.click("#hand-paste"); pause(); ok("pasting too early is explained", "still the question" in pg.inner_text("#hand-err"), pg.inner_text("#hand-b")); copy("see you at 7"); pg.click("#hand-paste"); pause(); ok("so is pasting something else", "no answer in that" in pg.inner_text("#hand-err"))
    copy("Here it is:\n```json\n" + json.dumps(READING) + "\n```"); pg.evaluate("window.dispatchEvent(new Event('focus'))"); pg.wait_for_selector("#f-name"); pause(); ok("coming back with the answer copied fills in the form", pg.input_value("#f-name") == "Greek yoghurt" and not pg.is_visible("#hand"))
    pg.fill("#f-brand", "Typed by me"); pg.click("#f-ask"); pg.wait_for_selector("#hand-send"); pg.click("#hand-x"); pause(); ok("closing it leaves the form as it was", pg.input_value("#f-brand") == "Typed by me" and not pg.is_visible("#f-use") and pg.is_enabled("#f-ask"), pg.inner_text("#f-size"))
    pg.click("#f-ask"); pg.wait_for_selector("#hand-send"); pg.click("#hand-send"); copy('{"grams":16,"source":null}'); pg.click("#hand-paste"); pg.wait_for_selector("#f-use"); ok("a spoon check works the same way", "about 16 g" in pg.inner_text("#f-size") and pg.input_value("#f-brand") == "Typed by me" and pg.evaluate("window.__shared.files.length") == 0); pg.click("#sh-x"); pause()
    pg.evaluate("() => { window.__noShare = true; navigator.clipboard.readText = () => Promise.reject(new Error('not allowed')); }"); pg.fill("#lib-q", "big mac"); pause(150); pg.click("#l-ask"); pg.wait_for_selector("#hand-send"); ok("without a Share button: copy it", pg.inner_text("#hand-send") == "Copy the question"); pg.click("#hand-send"); pause(); pg.click("#hand-paste"); pause(); pg.fill("#hand-text", "| Food | Serving | Calories | Protein |\n|---|---|---|---|\n| Big Mac | 1 burger | 550 | 25 |"); pg.wait_for_selector("#f-name"); ok("a table works too, pasted by hand", pg.input_value("#f-kcal") == "550"); pg.click("#sh-x"); pause()
    pg.click("#l-ask"); pg.wait_for_selector("#hand-send"); pg.keyboard.press("Escape"); pause(400); ok("going back cancels it", not pg.is_visible("#hand") and not pg.is_visible("#sheet") and len(net.asked) == before, net.asked[before:]); pg.fill("#lib-q", "")
    pg.reload(); pg.wait_for_selector("#add-lunch"); pause(400); pg.click("#t-settings"); pause(); pg.click("#ai-off"); pause(400)

    # ---------- connecting ChatGPT with a key ----------
    pg.click("#ai-on"); pause(); pg.click("#sheet summary"); pause(150)
    pg.click("#ai-use"); ok("no key yet", "Paste your key first" in pg.inner_text("#ai-err")); pg.fill("#ai-key", "hello"); pg.click("#ai-use"); pause(); ok("not a key", "wasn't accepted" in pg.inner_text("#ai-err"))
    pg.fill("#ai-key", "sk-proj-wrong"); pg.click("#ai-use"); pause(400); ok("a wrong key is refused, and nothing is kept", "wasn't accepted" in pg.inner_text("#ai-err") and not any(o["id"] == "ai" and o["data"] for o in saved("one"))); net.off = True; pg.click("#ai-use"); pause(400); ok("no connection explains itself", "offline" in pg.inner_text("#ai-err")); net.off = False
    pg.fill("#ai-key", " sk-proj-good "); pg.press("#ai-key", "Enter"); pause(600); ok("connected", "ChatGPT is connected" in pg.inner_text("#ai-box"), pg.inner_text("#ai-box")); shot("13-connected"); ok("uses the newest suitable model", next(o for o in saved("one") if o["id"] == "ai")["data"]["model"] == "gpt-6.1-terra")
    pg.click("#t-foods"); pause(); pg.click("#t-add"); pause(); shot("14-new-with-ai"); ok("now there are photo buttons, with its name", pg.locator("#shoot").count() == 1 and "ChatGPT fills in the form" in sheet() and "Claude" not in sheet(), sheet())
    pg.set_input_files("#shoot", LABEL); pg.wait_for_selector("#f-name"); ask = net.asked[-1]; parts = ask["body"]["input"][0]["content"]; image = parts[0]["image_url"]
    ok("the photo went to OpenAI, made smaller", ask["host"] == "api.openai.com" and ask["path"] == "/v1/responses" and ask["body"]["model"] == "gpt-6.1-terra" and ask["body"]["store"] is False and image.startswith("data:image/jpeg;base64,") and len(image) < 600000 and "Never guess a number" in parts[1]["text"], (ask["path"], len(image)))
    ok("form filled in", [pg.input_value(f"#f-{k}") for k in ("name", "grams", "protein", "spoon")] == ["Greek yoghurt", "150", "13.5", "15"]); ok("spoon check has its name", pg.inner_text("#f-ask") == "Check with ChatGPT")
    net.answer = {"grams": 16, "source": None}; pg.click("#f-ask"); pg.wait_for_selector("#f-use"); ok("spoon check asks with web search", net.asked[-1]["body"]["tools"] == [{"type": "web_search"}] and "about 16 g" in pg.inner_text("#f-size")); net.answer = READING
    pg.click("[data-do=saveForm]"); pause(400); pg.click("#t-diary"); pause(); pg.click("#add-snacks"); pause(); pg.fill("#add-q", "big mac"); pause(150); ok("search offers both ways", pg.is_visible("#a-online") and pg.inner_text("#a-ask") == "Ask ChatGPT to find “big mac”"); pg.click("#a-ask"); pg.wait_for_selector("#f-name"); pg.click("#sh-back"); pause()
    for status, error, words in ((429, {"code": "rate_limit_exceeded"}, "limit"), (429, {"code": "insufficient_quota"}, "credit with OpenAI has run out"), (401, {"code": "invalid_api_key"}, "Connect ChatGPT again"), (503, {}, "busy just now")):
        net.fail = (status, error); pg.fill("#add-q", ""); pause(100); pg.locator("[name=add-kind][value=food]").check(force=True); pause(100); pg.click("#a-newfood"); pause(100); pg.set_input_files("#shoot", LABEL); pg.wait_for_selector("#p-err:not([hidden])"); ok(f"{status} is explained: {words}", words in pg.inner_text("#p-err"), pg.inner_text("#p-err")); pg.click("#sh-back"); pause(100)
    net.fail = None; pg.click("#sh-x"); pause()
    pg.reload(); pg.wait_for_selector("#add-lunch"); pause(400); pg.click("#t-settings"); pause(); ok("still connected next time", "ChatGPT is connected" in pg.inner_text("#ai-box")); pg.click("#d-backup"); pg.wait_for_selector("#b-copy"); pg.click("#b-copy"); pause(); ok("the key is never in a backup", "sk-proj" not in pg.evaluate("navigator.clipboard.readText()") and "doesn't include your AI key" in sheet()); pg.click("#sh-x"); pause()
    pg.click("#ai-off"); pause(400); ok("disconnecting removes the key", "the app does everything without one" in pg.inner_text("#ai-box") and not next(o for o in saved("one") if o["id"] == "ai")["data"]); pg.click("#t-foods"); pause(); pg.click("#t-add"); pause(); ok("and the AI buttons are gone again", pg.locator("#shoot").count() == 0 and not AI_WORDS.search(sheet())); pg.click("#sh-x"); pause()

    # ---------- Claude with a key ----------
    pg.click("#t-settings"); pause(); pg.click("#ai-on"); pause(150); pg.locator(".seg label", has_text="Claude").click(); pause(150); pg.click("#sheet summary"); pause(150); ok("choosing Claude points to Anthropic", "Make a key at Anthropic" in sheet() and pg.get_attribute("#sheet a[target]", "href").startswith("https://platform.claude.com/"))
    pg.fill("#ai-key", "sk-ant-api03-good"); pg.click("#ai-use"); pause(600); ok("Claude connected", "Claude is connected" in pg.inner_text("#ai-box"))
    pg.click("#t-foods"); pause(); pg.click("#t-add"); pause(); pg.set_input_files("#choose", [LABEL, LABEL]); pg.wait_for_selector("#f-name"); ask = net.asked[-1]; blocks = ask["body"]["messages"][0]["content"]
    ok("both photos went to Anthropic", ask["host"] == "api.anthropic.com" and ask["headers"]["x-api-key"] == "sk-ant-api03-good" and ask["headers"]["anthropic-dangerous-direct-browser-access"] == "true" and ask["body"]["model"] == "claude-haiku-5-5" and [x["type"] for x in blocks] == ["image", "image", "text"] and blocks[0]["source"]["media_type"] == "image/jpeg" and base64.b64decode(blocks[0]["source"]["data"])[:2] == b"\xff\xd8", ask["body"]["model"]); pg.click("#sh-x"); pause()
    pg.fill("#lib-q", "big mac"); pause(150); pg.click("#l-ask"); pg.wait_for_selector("#f-name"); ok("a search that takes a break is carried on", len(net.asked[-1]["body"]["messages"]) == 2 and net.asked[-1]["body"]["tools"][0]["name"] == "web_search"); pg.click("#sh-x"); pause(); pg.fill("#lib-q", "")
    pg.click("#t-settings"); pause(); pg.click("#ai-off"); pause(400)

    # ---------- logging in, with no key to copy ----------
    pg.click("#ai-on"); pause(150); pg.locator(".seg label", has_text="Claude").click(); pause(150); pg.click("#ai-login"); pg.wait_for_selector("#ai-off", timeout=8000); shot("15-logged-in")
    login, swap = (next(a for a in net.asked if a["host"] == "openrouter.ai" and a["path"] == path) for path in ("/auth", "/api/v1/auth/keys"))
    proof = base64.urlsafe_b64encode(hashlib.sha256(swap["body"]["code_verifier"].encode()).digest()).decode().rstrip("=")
    ok("logged in with one tap, back in Settings", "Claude is connected" in pg.inner_text("#ai-box") and proof == login["query"]["code_challenge"] and swap["body"]["code"] == "one-time" and "code=" not in pg.url, pg.url)
    ok("the chosen AI is used", next(o for o in saved("one") if o["id"] == "ai")["data"]["model"] == "anthropic/claude-haiku-5.5"); pg.click("#t-foods"); pause(); pg.click("#t-add"); pause(); pg.set_input_files("#shoot", LABEL); pg.wait_for_selector("#f-name"); ok("and reads a photo", net.asked[-1]["path"] == "/api/v1/chat/completions" and net.asked[-1]["body"]["messages"][0]["content"][1]["type"] == "image_url"); pg.click("#sh-x"); pause()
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
    look("new-food", ["#hello-new"]); look("scan", ["#new-scan"]); pg.click("#sh-x"); look("backup", ["#t-settings", "#d-backup"]); pg.click("#sh-x"); look("restore", ["#d-restore"]); pg.click("#sh-x"); look("connect", ["#ai-on", "#sheet summary"])
    pg.click("#ai-app"); pause(); pg.fill("#g-kcal", "2000"); pg.click("#t-foods"); pause(); pg.fill("#lib-q", "pad thai"); pause(150); look("hand-over", ["#l-ask"], "hand-b"); ctx.close()

    # ---------- opened straight from the folder, with no web server: how the owner tries a change on a computer ----------
    ctx = b.new_context(**PHONE); pg = ctx.new_page(); listen(pg); pg.goto((ROOT / "index.html").as_uri()); pg.wait_for_selector("#add-lunch"); pause()
    pg.click("#add-lunch"); pause(); pg.fill("#add-q", "banana"); pause(150); pg.locator("#add-found .row").first.click(); pause(150); pg.click("#a-go"); pause(); pg.reload(); pg.wait_for_selector("#add-lunch"); pause(400)
    ok("opens from the folder and keeps its diary", kcal() == "112" and pg.evaluate("document.fonts.check('700 16px Archivo')"), kcal()); ctx.close()

    # ---------- kept on the phone: opens with no connection, and notices a new version ----------
    build = lambda version: subprocess.run(["sh", "tools/make_site.sh", version], cwd=ROOT, check=True, capture_output=True)
    build("test-1"); listed = set(re.search(r"const FILES = \[(.*?)\]", (ROOT / "sw.js").read_text(), re.S)[1].replace('"', "").replace("./", "index.html").split(", "))
    needed = {f.relative_to(ROOT / "_site").as_posix() for f in (ROOT / "_site").rglob("*") if f.is_file()} - {"sw.js", "icons/icon.svg", "icons/apple-touch-icon.png", "fonts/LICENSE.txt"}
    ok("every file the app needs is kept on the phone", listed == needed, listed ^ needed)
    ctx = b.new_context(**PHONE, user_agent=ANDROID); pg = ctx.new_page(); listen(pg); pg.goto(serve(ROOT / "_site")); pg.wait_for_selector("#add-lunch")
    problems = ctx.new_cdp_session(pg).send("Page.getInstallabilityErrors")["installabilityErrors"]; problems = [x for x in problems if x["errorId"] != "in-incognito"]; ok("the phone can install it", not problems, problems)  # test browsers are always incognito
    pg.evaluate("navigator.serviceWorker.ready.then(() => true)"); pause(500); ctx.set_offline(True); pg.reload(); pg.wait_for_selector("#add-lunch"); pause(300)
    pg.click("#add-lunch"); pause(); pg.fill("#add-q", "banana"); pause(150); pg.locator("#add-found .row").first.click(); pause(150); pg.click("#a-go"); pause(); shot("16-offline"); ok("opens and logs with no connection at all", kcal() == "112" and pg.evaluate("document.fonts.check('700 16px Archivo')"), kcal())
    ctx.set_offline(False); build("test-2"); pg.evaluate("navigator.serviceWorker.getRegistration().then((r) => r.update())"); pg.locator("#toast", has_text="new version").wait_for(timeout=8000); ok("says when there's a new version", True); pg.click("#toast button"); pg.wait_for_selector("#add-lunch"); pause(400); ok("and keeps the diary", kcal() == "112")
    ok("only the new version is kept", pg.evaluate("caches.keys()") == ["my-food-log-test-2"], pg.evaluate("caches.keys()")); ctx.close()
finish()
