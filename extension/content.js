/*
 * Speak Pad — hands-free voice input pad for claude.ai
 *
 * A dictation tool (built for Voiceitt's Chrome extension, but any tool that types
 * into a text box works) types into this pad. The student checks the text, then says
 * a command ("send message") and the pad moves the text into Claude's message box
 * and sends it. Nothing leaves the page except through Claude's own Send button.
 */
(() => {
  'use strict';
  if (window.__speakPadLoaded) return;
  window.__speakPadLoaded = true;

  const DEFAULTS = globalThis.SPEAKPAD_DEFAULTS || {
    cmdSend: 'send message', cmdUndo: 'delete that', cmdClear: 'clear message',
    cmdRead: 'read reply', cmdStop: 'stop reading', autoRead: false, keepFocus: true,
    fontSize: 22, side: 'right', speechRate: 1, collapsed: false,
  };
  let settings = { ...DEFAULTS };

  const hasExt = typeof chrome !== 'undefined' && !!(chrome.runtime && chrome.runtime.id);
  const store = hasExt && chrome.storage && chrome.storage.sync ? chrome.storage.sync : null;

  /* ------------------------------------------------------------------ */
  /* Claude page adapters — the ONLY code tied to claude.ai's layout.    */
  /* If claude.ai changes its page and the pad stops working, fix here.  */
  /* ------------------------------------------------------------------ */
  const SELECTORS = {
    composer: [
      'div.ProseMirror[contenteditable="true"]',
      '[contenteditable="true"][role="textbox"]',
      'fieldset [contenteditable="true"]',
      '[contenteditable="true"]',
    ],
    send: [
      'button[aria-label="Send message"]',
      'button[aria-label="Send Message"]',
      'button[aria-label^="Send" i]',
    ],
    reply: [
      '[data-is-streaming]',
      '.font-claude-response',
      '.font-claude-message',
      '[data-testid="assistant-message"]',
    ],
  };

  const isOurs = (el) => !!(el && el.closest && el.closest('#speakpad-root'));
  const isVisible = (el) => el.getClientRects().length > 0;

  function findFirst(list) {
    for (const sel of list) {
      for (const el of document.querySelectorAll(sel)) {
        if (!isOurs(el) && isVisible(el)) return el;
      }
    }
    return null;
  }
  function findAll(list) {
    for (const sel of list) {
      const els = [...document.querySelectorAll(sel)].filter((el) => !isOurs(el));
      if (els.length) return els;
    }
    return [];
  }
  const findComposer = () => findFirst(SELECTORS.composer);
  const findSendButton = () => findFirst(SELECTORS.send);
  const findLastReply = () => {
    const all = findAll(SELECTORS.reply);
    return all[all.length - 1] || null;
  };
  const textOf = (el) => (el ? el.innerText.replace(/​/g, '').trim() : '');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function selectAllIn(box) {
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(box);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  // Put text into Claude's message box, replacing anything already there.
  // Claude's box is a rich-text editor: setting its text directly is ignored by the
  // editor, so we insert the way typing or pasting would.
  function insertIntoComposer(text) {
    const box = findComposer();
    if (!box) return null;
    box.focus();
    selectAllIn(box);
    document.execCommand('insertText', false, text);
    if (!textOf(box)) {
      selectAllIn(box);
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }
    return textOf(box) ? box : null;
  }

  // Press Claude's Send button; fall back to Enter only if no button could be pressed.
  async function submitComposer(box) {
    let clicked = false;
    for (let i = 0; i < 20 && !clicked; i++) {
      const btn = findSendButton();
      if (btn && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') {
        btn.click();
        clicked = true;
      } else {
        await sleep(100);
      }
    }
    if (!clicked && box.isConnected) {
      box.focus();
      const o = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
      box.dispatchEvent(new KeyboardEvent('keydown', o));
      box.dispatchEvent(new KeyboardEvent('keyup', o));
    }
    focusPad();
    for (let i = 0; i < 20; i++) {
      const cur = findComposer();
      if (!cur || !textOf(cur)) return true;
      await sleep(100);
    }
    return false;
  }

  /* ------------------------------------------------------------------ */
  /* The pad                                                             */
  /* ------------------------------------------------------------------ */
  function el(tag, props = {}, children = []) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (/^(aria-|data-)|^(role|type|title|id)$/.test(k)) e.setAttribute(k, v);
      else e[k] = v;
    }
    for (const c of children) e.append(c);
    return e;
  }

  const root = el('div', { id: 'speakpad-root', role: 'region', 'aria-label': 'Speak Pad' });
  const dot = el('span', { class: 'sp-dot', role: 'img', 'aria-label': 'Claude connection' });
  const hideBtn = el('button', { type: 'button', class: 'sp-icon-btn', 'aria-label': 'Hide Speak Pad', title: 'Hide', text: '–' });
  const header = el('div', { class: 'sp-header' }, [el('span', { class: 'sp-title', text: 'Speak Pad' }), dot, hideBtn]);
  const ta = el('textarea', {
    id: 'speakpad-text', class: 'sp-text', spellcheck: true,
    'aria-label': 'Speak Pad. Dictate here, then say the send command to send it to Claude.',
  });
  const statusEl = el('div', { class: 'sp-status', role: 'status', 'aria-live': 'polite' });
  const mkBtn = (label, act, extra = '') =>
    el('button', { type: 'button', class: `sp-btn ${extra}`.trim(), 'data-act': act, text: label });
  const buttons = el('div', { class: 'sp-buttons' }, [
    mkBtn('Send to Claude', 'send', 'sp-primary'),
    mkBtn('Undo', 'undo'), mkBtn('Clear', 'clear'),
    mkBtn('Read reply', 'read'), mkBtn('Stop reading', 'stop'),
  ]);
  const hint = el('div', { class: 'sp-hint' });
  const panel = el('div', { class: 'sp-panel' }, [header, ta, statusEl, buttons, hint]);
  const pill = el('button', { type: 'button', class: 'sp-pill', 'aria-label': 'Show Speak Pad', text: 'Speak Pad' });
  root.append(panel, pill);

  function mount() {
    if (!root.isConnected && document.body) document.body.append(root);
  }

  /* ---------- state ---------- */
  let lastValue = '';
  let history = [''];            // snapshots of the pad, one per finished utterance
  let snapTimer = null;
  let speaking = null;           // { id, startValue } while reading aloud
  let speakId = 0;
  let busy = false;
  let replyWatch = null;
  let lastPointerInComposer = false;
  let lastRaw = '';              // the box's text the last time something outside the pad changed it
  let rewrite = null;            // { raw, replacement } — see onPadChange
  let cmdTimer = null;
  const COMMAND_WAIT = 600;      // ms of quiet after a command before it runs

  const setStatus = (msg) => { statusEl.textContent = msg; };

  function focusPad() {
    if (settings.keepFocus && !settings.collapsed) {
      ta.focus({ preventScroll: true });
      const n = ta.value.length;
      ta.setSelectionRange(n, n);
    }
  }
  function setPad(v) {
    ta.value = v;
    lastValue = v;
    focusPad();
  }

  /* ---------- voice commands ---------- */
  const NONWORD = "[^\\p{L}\\p{N}']";
  let matchers = [];
  function buildMatchers() {
    const defs = [
      ['send', settings.cmdSend], ['undo', settings.cmdUndo], ['clear', settings.cmdClear],
      ['read', settings.cmdRead], ['stop', settings.cmdStop],
    ];
    matchers = defs
      .map(([name, phrase]) => {
        const words = String(phrase || '').toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean);
        if (!words.length) return null;
        const body = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(`${NONWORD}+`);
        return { name, re: new RegExp(`(^|${NONWORD})${body}${NONWORD}*$`, 'iu'), len: words.join(' ').length };
      })
      .filter(Boolean)
      .sort((a, b) => b.len - a.len);
  }
  // A command counts only at the very end of the pad text, so it is said last.
  function matchCommand(text, only) {
    for (const m of matchers) {
      if (only && !only.includes(m.name)) continue;
      const hit = m.re.exec(text);
      if (hit) {
        const rest = text.slice(0, hit.index + hit[1].length).replace(/[\s,;:\-–—]+$/u, '');
        return { name: m.name, rest };
      }
    }
    return null;
  }

  function onPadChange() {
    const raw = ta.value;
    if (raw === lastValue) return;
    lastRaw = raw;
    let v = raw;
    // Some dictation tools rewrite the whole box with everything heard so far instead of
    // typing at the cursor. Then text the pad already used (sent, deleted, cleared) comes
    // back at the start. Swap that part for what the pad showed afterwards.
    if (rewrite) {
      if (raw.startsWith(rewrite.raw)) {
        const extra = raw.slice(rewrite.raw.length).replace(/^\s+/, '');
        v = rewrite.replacement && extra ? `${rewrite.replacement} ${extra}` : rewrite.replacement || extra;
        if (v !== raw) {
          ta.value = v;
          ta.setSelectionRange(v.length, v.length);
        }
      } else {
        rewrite = null;
      }
    }
    if (v === lastValue) return;
    lastValue = v;
    clearTimeout(cmdTimer);
    if (speaking) {
      // While Claude is being read aloud, the microphone may hear the computer's voice.
      // Ignore everything except the stop command; the pad is restored afterwards.
      if (matchCommand(v, ['stop'])) stopReading();
      return;
    }
    const hit = matchCommand(v);
    if (hit) {
      // Wait for a short pause: if more words arrive ("send messages to…"), it wasn't a command.
      cmdTimer = setTimeout(() => {
        if (ta.value !== v || speaking) return;
        runCommand(hit.name, hit.rest);
        remember(raw);
      }, COMMAND_WAIT);
      return;
    }
    clearTimeout(snapTimer);
    snapTimer = setTimeout(takeSnapshot, 700);
  }

  // After the pad changes its own text, remember what the box held so a dictation tool
  // that replays it can be corrected (see onPadChange).
  function remember(raw) {
    if (raw && raw !== ta.value) rewrite = { raw, replacement: ta.value };
  }

  function takeSnapshot() {
    const v = ta.value;
    if (speaking || matchCommand(v)) return;
    if (history[history.length - 1] !== v) {
      history.push(v);
      if (history.length > 100) history.splice(1, 1);
    }
  }

  function runCommand(name, rest) {
    clearTimeout(snapTimer);
    switch (name) {
      case 'send': return sendText(rest);
      case 'undo': return undo(rest);
      case 'clear': history = ['']; setPad(''); return setStatus('Cleared.');
      case 'read': setPad(rest); return readLastReply();
      case 'stop': setPad(rest); return stopReading();
    }
  }

  const removeLastSentence = (s) => s.trimEnd().replace(/[^.!?]*[.!?]?\s*$/u, '').trimEnd();

  // Remove the last thing that was said (or the last sentence, if the text was edited by hand).
  function undo(current) {
    const last = history[history.length - 1];
    let target;
    if (current.startsWith(last)) {
      let i = history.length - 1;
      while (i > 0 && !(history[i] !== current && current.startsWith(history[i]))) i--;
      target = history[i] !== current && current.startsWith(history[i]) ? history[i] : '';
    } else {
      target = removeLastSentence(current);
    }
    history = history.filter((h) => target.startsWith(h));
    if (history[0] !== '') history.unshift('');
    if (history[history.length - 1] !== target) history.push(target);
    setPad(target);
    setStatus(target ? 'Deleted the last part.' : 'The pad is empty.');
  }

  async function sendText(text) {
    const msg = text.trim();
    if (busy) return;
    if (!msg) { setPad(''); setStatus('Nothing to send yet. Say something first.'); return; }
    busy = true;
    setPad('');
    setStatus('Sending…');
    try {
      const before = findLastReply();
      const beforeText = textOf(before);
      const box = insertIntoComposer(msg);
      if (!box) {
        setPad(msg);
        setStatus('Can’t find Claude’s message box. Open a chat on claude.ai, then try again.');
        return;
      }
      if (!(await submitComposer(box))) {
        setStatus('The text is in Claude’s box but did not send. Press Enter or click Send.');
        return;
      }
      history = [''];
      setStatus('Sent. Waiting for Claude…');
      watchForReply(before, beforeText);
    } finally {
      busy = false;
      focusPad();
    }
  }

  /* ---------- Claude's reply ---------- */
  function watchForReply(before, beforeText) {
    clearInterval(replyWatch);
    const started = Date.now();
    let lastText = '';
    let lastChange = Date.now();
    replyWatch = setInterval(() => {
      if (Date.now() - started > 5 * 60 * 1000) { clearInterval(replyWatch); return; }
      const cur = findLastReply();
      if (!cur || cur === before) return;
      const text = textOf(cur);
      if (!text || text === beforeText) return;
      if (text !== lastText) { lastText = text; lastChange = Date.now(); }
      const streaming = cur.getAttribute('data-is-streaming');
      const done = streaming === 'false' || (streaming === null && Date.now() - lastChange > 2500);
      if (!done) return;
      clearInterval(replyWatch);
      focusPad();
      if (settings.autoRead) speak(text);
      else setStatus(`Claude replied. Say “${settings.cmdRead}” to hear it.`);
    }, 400);
  }

  function readLastReply() {
    const text = textOf(findLastReply());
    if (!text) { setStatus('There’s no reply from Claude to read yet.'); return; }
    speak(text);
  }

  // Split long text into sentence-sized pieces (Chrome voices can stop on very long text).
  function chunkText(text, max = 220) {
    const parts = text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/u);
    const out = [];
    let cur = '';
    for (const p of parts) {
      if (cur && (cur + ' ' + p).length > max) { out.push(cur); cur = p; }
      else cur = cur ? `${cur} ${p}` : p;
    }
    if (cur) out.push(cur);
    return out.flatMap((c) => (c.length <= max * 2 ? [c] : c.match(new RegExp(`[^]{1,${max}}(\\s|$)`, 'g')) || [c]));
  }

  function speak(text) {
    const id = ++speakId;
    const startValue = speaking ? speaking.startValue : ta.value;
    clearTimeout(snapTimer);
    speaking = { id, startValue };
    const chunks = chunkText(text);
    const rate = Math.min(2, Math.max(0.5, Number(settings.speechRate) || 1));
    if (hasExt) {
      // The extension's own voice works even when the page hasn't been clicked.
      chrome.runtime.sendMessage({ type: 'speak', id, chunks, rate }).catch(() => finishSpeaking(id));
    } else if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      chunks.forEach((c, i) => {
        const u = new SpeechSynthesisUtterance(c);
        u.rate = rate;
        u.onerror = () => finishSpeaking(id);
        if (i === chunks.length - 1) u.onend = () => finishSpeaking(id);
        window.speechSynthesis.speak(u);
      });
    } else {
      speaking = null;
      setStatus('This browser can’t read aloud.');
      return;
    }
    setStatus(`Reading Claude’s reply… say “${settings.cmdStop}” to stop.`);
  }

  function finishSpeaking(id, msg = 'Done reading.') {
    if (!speaking || speaking.id !== id) return;
    const { startValue } = speaking;
    speaking = null;
    setPad(startValue);
    remember(lastRaw);
    setStatus(msg);
  }

  function stopReading() {
    if (!speaking) { setStatus('Nothing is being read.'); return; }
    const { id } = speaking;
    if (hasExt) chrome.runtime.sendMessage({ type: 'stop' }).catch(() => {});
    else if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    finishSpeaking(id, 'Stopped reading.');
  }

  if (hasExt) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'speak-done') finishSpeaking(msg.id);
    });
  }

  /* ---------- settings ---------- */
  function applySettings() {
    root.style.setProperty('--sp-font', `${Number(settings.fontSize) || 22}px`);
    root.classList.toggle('sp-left', settings.side === 'left');
    root.classList.toggle('sp-collapsed', !!settings.collapsed);
    hint.textContent =
      `Say: “${settings.cmdSend}” · “${settings.cmdUndo}” · “${settings.cmdClear}” · ` +
      `“${settings.cmdRead}” · “${settings.cmdStop}”`;
    buildMatchers();
  }
  function saveSetting(patch) {
    Object.assign(settings, patch);
    applySettings();
    if (store) store.set(patch);
  }
  if (store) {
    store.get(DEFAULTS, (s) => { settings = { ...DEFAULTS, ...s }; applySettings(); focusPad(); });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync') return;
      for (const [k, { newValue }] of Object.entries(changes)) settings[k] = newValue;
      applySettings();
    });
  }

  /* ---------- events ---------- */
  ta.addEventListener('input', onPadChange);
  // Keep Claude's own keyboard shortcuts from reacting to typing in the pad.
  for (const type of ['keydown', 'keyup', 'keypress']) {
    ta.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === 'keydown' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        clearTimeout(cmdTimer);
        runCommand('send', ta.value);
        remember(lastRaw);
      }
    });
  }
  buttons.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.getAttribute('data-act');
    if (!act) return;
    clearTimeout(cmdTimer);
    if (act === 'send') runCommand('send', ta.value);
    else if (act === 'undo') undo(ta.value);
    else if (act === 'clear') runCommand('clear', '');
    else if (act === 'read') readLastReply();
    else if (act === 'stop') stopReading();
    remember(lastRaw);
  });
  hideBtn.addEventListener('click', () => saveSetting({ collapsed: true }));
  pill.addEventListener('click', () => { saveSetting({ collapsed: false }); focusPad(); });
  document.addEventListener('pointerdown', (e) => {
    const box = findComposer();
    lastPointerInComposer = !!(box && box.contains(e.target));
  }, true);

  /* ---------- main loop ---------- */
  let tickCount = 0;
  let lastUrl = location.href;
  setInterval(() => {
    mount();
    onPadChange(); // catches dictation tools that change the text without an input event
    if (++tickCount % 4) return;
    const box = findComposer();
    dot.classList.toggle('sp-ok', !!box);
    dot.title = box ? 'Connected to Claude’s message box' : 'Claude’s message box not found. Open a chat.';
    if (location.href !== lastUrl) { lastUrl = location.href; focusPad(); }
    // claude.ai sometimes moves the cursor into its own box; bring it back unless the
    // student clicked there on purpose.
    if (settings.keepFocus && !settings.collapsed && !speaking && !busy && box &&
        document.activeElement === box && !textOf(box) && !lastPointerInComposer) {
      focusPad();
    }
  }, 250);

  applySettings();
  mount();
  setStatus(`Ready. Speak, then say “${settings.cmdSend}”.`);
  focusPad();

  // Exposed for automated tests only.
  window.__speakPadTest = { matchCommand: (t) => matchCommand(t), chunkText };
})();
