import sys, time, pathlib
from playwright.sync_api import sync_playwright
EXT = pathlib.Path(sys.argv[1]); MOCK = pathlib.Path(sys.argv[2]).read_text()
fails = []
def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {detail}"))
    if not cond: fails.append(name)

STUB = """
window.__spoken = []; window.__speakDelay = 50;
const ss = window.speechSynthesis;
ss.speak = (u) => { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), window.__speakDelay); };
ss.cancel = () => {};
"""
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True)
    pg = br.new_page()
    pg.route("https://claude.ai/**", lambda r: r.fulfill(status=200, content_type="text/html", body=MOCK))
    pg.add_init_script(STUB)
    pg.goto("https://claude.ai/new")
    pg.add_style_tag(path=str(EXT/"content.css"))
    pg.add_script_tag(path=str(EXT/"defaults.js"))
    pg.add_script_tag(path=str(EXT/"content.js"))
    pad = "#speakpad-text"
    def setv(v, event=True):
        pg.evaluate("([v,e]) => { const t=document.getElementById('speakpad-text'); t.value=v; if(e) t.dispatchEvent(new Event('input',{bubbles:true})); }", [v, event])
    val = lambda: pg.eval_on_selector(pad, "t => t.value")
    status = lambda: pg.inner_text("#speakpad-root .sp-status")
    sent = lambda: pg.evaluate("window.sent")

    time.sleep(1.2)
    check("pad mounted", pg.query_selector("#speakpad-root") is not None)
    check("connection dot green", pg.eval_on_selector("#speakpad-root .sp-dot", "d => d.classList.contains('sp-ok')"))
    check("pad has focus on load", pg.evaluate("document.activeElement.id") == "speakpad-text")

    m = lambda t: pg.evaluate("t => window.__speakPadTest.matchCommand(t)", t)
    check("cmd at end w/ punctuation", (m("What is it? Send message.") or {}).get("name") == "send")
    check("cmd rest cleaned", (m("Hello, world, send message") or {}).get("rest") == "Hello, world")
    check("cmd mid-sentence ignored", m("please send message to my teacher") is None)
    check("cmd inside word ignored", m("resend message") is None)
    check("case-insensitive", (m("CLEAR MESSAGE") or {}).get("name") == "clear")

    # dictation tool that sets value WITHOUT an input event (polling path)
    setv("What is photosynthesis? Send message.", event=False)
    time.sleep(2.0)
    check("send via voice (no input event)", sent() == ["What is photosynthesis?"], sent())
    check("pad cleared after send", val() == "", val())
    time.sleep(2.5)
    check("reply detected", "Claude replied" in status(), status())
    time.sleep(1.2)
    check("focus pulled back from Claude's box", pg.evaluate("document.activeElement.id") == "speakpad-text", pg.evaluate("document.activeElement.id"))

    setv("read reply"); time.sleep(1.2)
    spoken = " ".join(pg.evaluate("window.__spoken"))
    check("read reply speaks last reply", "You said: What is photosynthesis?" in spoken, spoken)
    check("pad restored after reading", val() == "", val())

    # undo: separate utterance
    setv("first part."); time.sleep(1.0)
    setv("first part. second part."); time.sleep(1.0)
    setv("first part. second part. delete that"); time.sleep(1.0)
    check("undo removes last utterance", val() == "first part.", val())
    # undo: same breath
    setv("first part. oops wrong words delete that"); time.sleep(1.0)
    check("undo removes words said with the command", val() == "first part.", val())
    setv("first part. Delete that."); time.sleep(1.0)
    check("undo back to empty", val() == "", val())
    # undo after hand edit
    setv("Alpha one. Beta two."); time.sleep(1.0)
    setv("Alpha 1. Beta two. delete that"); time.sleep(1.0)
    check("undo after hand edit drops last sentence", val() == "Alpha 1.", val())

    setv("some words clear message"); time.sleep(1.0)
    check("clear", val() == "", val())

    setv("please send message to my teacher"); time.sleep(1.1)
    check("no false send mid-sentence", val() == "please send message to my teacher" and len(sent()) == 1, (val(), sent()))
    setv("")

    # echo protection while reading
    pg.evaluate("window.__speakDelay = 1500")
    setv("draft text"); time.sleep(0.9)
    pg.click("#speakpad-root [data-act=read]"); time.sleep(0.2)
    setv("draft text you said what is"); time.sleep(0.3)
    check("echo ignored while reading", status().startswith("Reading"), status())
    time.sleep(1.6)
    check("pad restored after echo", val() == "draft text", val())
    pg.click("#speakpad-root [data-act=read]"); time.sleep(0.2)
    setv("draft text noise stop reading"); time.sleep(0.5)
    check("stop reading by voice", val() == "draft text" and "Stopped" in status(), (val(), status()))
    pg.evaluate("window.__speakDelay = 50")

    # buttons + keyboard
    setv("Hello there"); pg.focus(pad); pg.keyboard.press("Control+Enter"); time.sleep(1.2)
    check("Ctrl+Enter sends", sent()[-1] == "Hello there", sent())
    time.sleep(3)
    setv("Button send"); pg.click("#speakpad-root [data-act=send]"); time.sleep(1.2)
    check("Send button sends", sent()[-1] == "Button send", sent())
    time.sleep(3)
    # existing text in Claude's box gets replaced, not appended
    pg.evaluate("() => { const c=document.getElementById('composer'); c.focus(); document.execCommand('insertText', false, 'leftover'); }")
    setv("Fresh message send message"); time.sleep(2.0)
    check("replaces leftover text in Claude's box", sent()[-1] == "Fresh message", sent())
    setv("send message"); time.sleep(1.1)
    check("empty send is refused", "Nothing to send" in status(), status())


    # ---- different ways a dictation tool can type ----
    time.sleep(3)
    pg.focus(pad)
    pg.evaluate("() => document.execCommand('insertText', false, 'Inserted like an extension send message')")
    time.sleep(2.0)
    check("tool using insertText", sent()[-1] == "Inserted like an extension", sent()[-1])
    time.sleep(3)
    n = len(sent())
    pg.focus(pad); pg.keyboard.type("How do I send messages to my teacher", delay=15); time.sleep(1.2)
    check("typed key by key: 'send messages' does not send", len(sent()) == n and val() == "How do I send messages to my teacher", (val(), sent()[n:]))
    setv(""); time.sleep(0.3)
    pg.focus(pad); pg.keyboard.type("Typed key by key. send message", delay=15); time.sleep(2.0)
    check("typed key by key: command sends", sent()[-1] == "Typed key by key.", sent()[-1])
    time.sleep(3)
    for part in ["What is", "What is the cap", "What is the capital of France send", "What is the capital of France send mess", "What is the capital of France? send message."]:
        setv(part); time.sleep(0.15)
    time.sleep(2.0)
    check("streaming partial results", sent()[-1] == "What is the capital of France?", sent()[-1])
    time.sleep(3)
    # a tool that rewrites the whole box with everything heard so far
    pg.evaluate("""() => { window.__buf = ''; window.__say = (w) => { window.__buf = (window.__buf + ' ' + w).trim();
        const t = document.getElementById('speakpad-text'); t.value = window.__buf; t.dispatchEvent(new Event('input', {bubbles: true})); }; }""")
    say = lambda w: pg.evaluate("w => window.__say(w)", w)
    say("First question?"); time.sleep(0.3); say("send message"); time.sleep(2.0)
    check("rewrite tool: first send", sent()[-1] == "First question?", sent()[-1])
    say("Second question?"); time.sleep(0.5)
    check("rewrite tool: sent text doesn't come back", val() == "Second question?", val())
    say("send message"); time.sleep(2.0)
    check("rewrite tool: second send has only new words", sent()[-1] == "Second question?", sent()[-1])
    time.sleep(3)
    say("keep this."); time.sleep(1.0); say("drop this."); time.sleep(1.0); say("delete that"); time.sleep(1.0)
    check("rewrite tool: undo", val() == "keep this.", val())
    say("and this."); time.sleep(0.5)
    check("rewrite tool: undone words stay gone", val() == "keep this. and this.", val())
    say("clear message"); time.sleep(1.0); say("Fresh start"); time.sleep(0.5)
    check("rewrite tool: clear stays cleared", val() == "Fresh start", val())
    pg.evaluate("window.__speakDelay = 1200"); say("read reply"); time.sleep(1.0)
    say("echo of the computer voice"); time.sleep(1.5)
    say("more words"); time.sleep(0.5)
    check("rewrite tool: echo dropped after reading", val() == "Fresh start more words", val())
    pg.evaluate("window.__speakDelay = 50")
    # an ordinary tool that types at the cursor after a rewrite-style session
    setv(""); time.sleep(0.3); setv("Plain again send message"); time.sleep(2.0)
    check("cursor-style tool still works after", sent()[-1] == "Plain again", sent()[-1])

    # collapse / expand
    pg.click("#speakpad-root .sp-icon-btn")
    check("collapse hides panel", not pg.is_visible("#speakpad-root .sp-panel"))
    pg.click("#speakpad-root .sp-pill")
    check("expand shows panel", pg.is_visible("#speakpad-root .sp-panel"))
    pg.set_viewport_size({"width": 1280, "height": 800})
    pg.screenshot(path=sys.argv[3])
    br.close()
print(f"\n{len(fails)} failed" if fails else "\nALL PASSED")
