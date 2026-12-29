"""Shared by the browser tests: serves the app from this folder, opens it at phone size, and keeps score."""
import functools, http.server, json, os, pathlib, shutil, sys, threading
from contextlib import contextmanager
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots"  # pictures of the screens, to look at after a run. Not kept in git
SHOTS.mkdir(exist_ok=True)
PHONE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
             locale="en-NZ", timezone_id="Asia/Tokyo", color_scheme="light")
results, errors = [], []
SHUT = "#sh-x:visible, .page #sh-back:visible"  # leaves whatever is open: the cross of a panel, or the arrow of the log page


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
                                    args=["--no-sandbox", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
        yield browser, p.webkit.launch
        browser.close()


def listen(page):
    """Collects anything the page reports as an error. Network failures are left out: some tests cause them on purpose."""
    page.set_default_timeout(5000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and "ERR_" not in m.text and "interactive-widget" not in m.text and errors.append(m.text))


def finish():
    print("page errors:", errors or "none")
    print(f"{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) and not errors else 1)
