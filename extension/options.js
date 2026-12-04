// Speak Pad — settings page (also the toolbar popup).
const DEFAULTS = globalThis.SPEAKPAD_DEFAULTS;
const CMD_KEYS = ['cmdSend', 'cmdUndo', 'cmdClear', 'cmdRead', 'cmdStop'];
const $ = (id) => document.getElementById(id);
const msg = $('msg');

function show(s) {
  for (const k of CMD_KEYS) $(k).value = s[k];
  $('autoRead').checked = !!s.autoRead;
  $('keepFocus').checked = !!s.keepFocus;
  $('fontSize').value = s.fontSize;
  $('side').value = s.side;
  $('speechRate').value = s.speechRate;
  $('rateOut').textContent = `${Number(s.speechRate).toFixed(1)}×`;
}

function read() {
  const s = {};
  for (const k of CMD_KEYS) s[k] = $(k).value.trim().toLowerCase().replace(/\s+/g, ' ');
  s.autoRead = $('autoRead').checked;
  s.keepFocus = $('keepFocus').checked;
  s.fontSize = Math.min(44, Math.max(14, parseInt($('fontSize').value, 10) || DEFAULTS.fontSize));
  s.side = $('side').value === 'left' ? 'left' : 'right';
  s.speechRate = Math.min(2, Math.max(0.5, parseFloat($('speechRate').value) || 1));
  return s;
}

function problem(s) {
  const cmds = CMD_KEYS.map((k) => s[k]);
  if (cmds.some((c) => !c)) return 'Every command needs a phrase.';
  if (new Set(cmds).size !== cmds.length) return 'Each command needs a different phrase.';
  for (const a of cmds) for (const b of cmds) {
    if (a !== b && (a.endsWith(' ' + b) || b.endsWith(' ' + a))) return `“${a}” and “${b}” overlap. Pick phrases that don’t end the same way.`;
  }
  return '';
}

function say(text, warn = false) {
  msg.textContent = text;
  msg.className = warn ? 'warn' : '';
}

chrome.storage.sync.get(DEFAULTS, show);

$('speechRate').addEventListener('input', () => {
  $('rateOut').textContent = `${Number($('speechRate').value).toFixed(1)}×`;
});

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const s = read();
  const err = problem(s);
  if (err) return say(err, true);
  chrome.storage.sync.set(s, () => {
    const oneWord = CMD_KEYS.filter((k) => !s[k].includes(' '));
    say(oneWord.length ? 'Saved. Tip: one-word commands can trigger by accident.' : 'Saved.');
  });
});

$('reset').addEventListener('click', () => {
  chrome.storage.sync.set({ ...DEFAULTS }, () => { show(DEFAULTS); say('Back to defaults.'); });
});

$('test').addEventListener('click', () => {
  chrome.tts.stop();
  chrome.tts.speak('This is how Claude’s replies will sound.', { rate: read().speechRate });
});
