// Speak Pad — reads Claude's replies aloud with Chrome's built-in voices.
// This runs in the extension (not the page) so reading works even if the student
// never clicked the page, which a web page's own voice would require.

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return;
  if (msg.type === 'speak') {
    const tabId = sender.tab && sender.tab.id;
    const chunks = Array.isArray(msg.chunks) ? msg.chunks : [];
    let reported = false;
    const report = () => {
      if (reported || tabId == null) return;
      reported = true;
      chrome.tabs.sendMessage(tabId, { type: 'speak-done', id: msg.id }).catch(() => {});
    };
    chrome.tts.stop();
    chunks.forEach((text, i) => {
      chrome.tts.speak(text, {
        enqueue: true,
        rate: msg.rate || 1,
        onEvent: (e) => {
          const last = i === chunks.length - 1;
          if ((e.type === 'end' && last) || ['interrupted', 'cancelled', 'error'].includes(e.type)) report();
        },
      });
    });
    if (!chunks.length) report();
    sendResponse({ ok: true });
  } else if (msg.type === 'stop') {
    chrome.tts.stop();
    sendResponse({ ok: true });
  }
});
