// Shared default settings for Speak Pad (loaded by the content script and the settings page).
globalThis.SPEAKPAD_DEFAULTS = Object.freeze({
  // Spoken commands. Two-word phrases avoid accidental triggers in normal speech.
  cmdSend: 'send message',
  cmdUndo: 'delete that',
  cmdClear: 'clear message',
  cmdRead: 'read reply',
  cmdStop: 'stop reading',

  autoRead: false,   // read each new Claude reply aloud automatically
  keepFocus: true,   // keep the cursor in the pad so dictation always lands there
  fontSize: 22,      // pad text size in px
  side: 'right',     // 'right' or 'left'
  speechRate: 1,     // read-aloud speed (0.5 – 2)
  collapsed: false,  // pad minimized to a small button
});
