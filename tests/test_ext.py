import sys, time, pathlib, tempfile
from playwright.sync_api import sync_playwright
EXT = str(pathlib.Path(sys.argv[1]).resolve()); MOCK = pathlib.Path(sys.argv[2]).read_text()
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path=sys.argv[3], headless=True,
        args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"])
    ctx.route("https://claude.ai/**", lambda r: r.fulfill(status=200, content_type="text/html", body=MOCK))
    time.sleep(2)
    sws = ctx.service_workers
    print("service workers:", [w.url for w in sws])
    pg = ctx.new_page(); pg.goto("https://claude.ai/new"); time.sleep(2)
    print("pad injected by manifest:", pg.query_selector("#speakpad-root") is not None)
    if sws:
        ext_id = sws[0].url.split("/")[2]
        op = ctx.new_page(); op.goto(f"chrome-extension://{ext_id}/options.html"); time.sleep(0.5)
        print("options cmdSend field:", op.input_value("#cmdSend"))
        op.check("#autoRead"); op.click("button[type=submit]"); time.sleep(0.5)
        print("options save msg:", op.inner_text("#msg"))
        pg.bring_to_front(); time.sleep(0.5)
        pg.fill("#speakpad-text", "Testing the real extension send message"); time.sleep(4)
        print("sent:", pg.evaluate("window.sent"))
        print("status after reply (auto-read on):", pg.inner_text("#speakpad-root .sp-status"))
        time.sleep(3)
        print("status later:", pg.inner_text("#speakpad-root .sp-status"))
    ctx.close()
