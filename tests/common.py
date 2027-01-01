"""Shared by the browser tests: serves the app from this folder, opens it at phone size, and keeps score."""
import functools, http.server, json, os, pathlib, shutil, sys, threading
from contextlib import contextmanager
from playwright.sync_api import Locator, Page, sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots"  # pictures of the screens, to look at after a run. Not kept in git
SHOTS.mkdir(exist_ok=True)
PHONE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
             locale="en-NZ", timezone_id="Asia/Tokyo", color_scheme="light")
results, errors = [], []
SHUT = "#sh-x:visible, .page #sh-back:visible"  # leaves whatever is open: the cross of a panel, or the arrow of the log page


# The app ignores a second tap in the same place at the bottom for half a second. Nobody does that on purpose, so a click here waits like a person would.
# dblclick() is the accident, and doesn't wait
LOW = """addEventListener("click", ({ target, detail, clientX: x, clientY: y }) => { if (detail && target.closest?.("#sh-f, #picks")) window.__low = { x, y, at: performance.now() }; }, true)"""
def patient(click, find):
    def tap(self, *args, **more):
        page = self if isinstance(self, Page) else self.page
        low = page.evaluate("window.__low && { ...window.__low, left: 550 - (performance.now() - window.__low.at) }")
        if low and low["left"] > 0:
            box = find(self, *args).bounding_box()
            if box and abs(box["x"] + box["width"] / 2 - low["x"]) < 45 and abs(box["y"] + box["height"] / 2 - low["y"]) < 45: page.wait_for_timeout(low["left"])
        return click(self, *args, **more)
    return tap
Page.click, Locator.click = patient(Page.click, lambda page, selector: page.locator(selector).first), patient(Locator.click, lambda one: one)


def ok(what, passed, detail=""):
    """One check. The detail is only printed when it fails."""
    results.append(bool(passed))
    print(("ok   " if passed else "FAIL ") + what + ("" if passed else f"   -> {detail}"))


def serve(folder):
    """Serves a folder on this computer and gives back its address."""
    class Quiet(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".webmanifest": "application/manifest+json"}
        def log_message(self, *args): pass
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(folder)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{server.server_port}/"


def my_data(ctx, *foods, **rest):
    """Gives the app this instead of the real my-data.js, so changing that file never breaks a test. Returns it, to be changed before a reload."""
    now = json.loads(json.dumps({"foods": foods, **rest}))  # its own copy, so changing it doesn't reach the next test
    ctx.route("**/my-data.js", lambda route: route.fulfill(content_type="text/javascript", body="const MY_DATA = " + json.dumps(now) + ";"))
    return now


@contextmanager
def chrome():
    """A browser with a pretend camera. Set CHROME to use a particular one."""
    with browsers() as (browser, _):
        yield browser


@contextmanager
def browsers():
    """Chrome, and a way to start Safari's engine: open it only when it's needed."""
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME") or shutil.which("google-chrome"),
                                    args=["--no-sandbox", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
                                    ignore_default_args=["--hide-scrollbars"])  # a computer's scroll bar takes up room, which can push things out of line
        yield browser, p.webkit.launch
        browser.close()


def listen(page):
    """Collects anything the page reports as an error. Network failures are left out: some tests cause them on purpose."""
    page.set_default_timeout(5000)
    page.add_init_script(LOW)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and "ERR_" not in m.text and "interactive-widget" not in m.text and errors.append(m.text))


def finish():
    print("page errors:", errors or "none")
    print(f"{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) and not errors else 1)
