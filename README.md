# Speak Pad

**Hands-free voice input for [claude.ai](https://claude.ai), built for people who use [Voiceitt](https://voiceitt.com).**

Speak Pad adds a large, high-contrast text pad to claude.ai. Voiceitt (or any dictation tool that types into a text box) fills the pad. The student checks the text, then says **"send message"**, and Speak Pad puts it into Claude's message box and sends it. It can read Claude's replies aloud too.

👉 **Install guide (no technical knowledge needed): https://fletchers16.github.io/speak-pad/**

👉 **School IT: https://fletchers16.github.io/speak-pad/school-it.html** (force-install by ID, no store needed)

## What to say

| Say | What happens |
|---|---|
| "send message" | Sends the pad to Claude |
| "delete that" | Removes the last thing said |
| "clear message" | Empties the pad |
| "read reply" | Reads Claude's latest answer aloud |
| "stop reading" | Stops reading |

Commands only count as the last words in the pad, after a short pause, so "please send message to my teacher" or "send messages" won't send. Every command also has a large button. All of them can be changed in settings.

## Privacy

Speak Pad runs only on `https://claude.ai/*`. Its permissions are `storage` (settings) and `tts` (read aloud). It makes no network requests of its own and has no servers, analytics or remote code. See the [privacy policy](https://fletchers16.github.io/speak-pad/privacy.html).

## How it's built

- `extension/content.js`: the pad, voice commands and read-aloud. Everything tied to claude.ai's page layout is in the `SELECTORS` block near the top. If claude.ai changes and the pad's dot turns red, fix it there.
- `extension/background.js`: reads replies aloud with Chrome's own voices, which works even if the page was never clicked.
- Dictation tools type in different ways, and the pad handles all of these: inserting text, typing key by key, streaming partial words, and rewriting the whole box with everything heard so far. In the last case, text the pad already sent would otherwise reappear, so the pad drops it.
- `docs/`: the install guide, the school IT page and the privacy policy, served by GitHub Pages. It also holds the signed `speak-pad.crx` and `updates.xml` that managed Chrome installs from.

## Tests

`tests/test_pad.py` runs 41 checks against a stand-in chat page (`tests/mock_claude.html`) in Chrome with Playwright:

```
python3 tests/test_pad.py extension tests/mock_claude.html shot.png
python3 tests/test_ext.py extension tests/mock_claude.html /path/to/chrome   # loads the real extension
```

The tests have not yet been run against the live claude.ai site or with Voiceitt's own extension.

## Releasing an update

1. Raise `"version"` in `extension/manifest.json`.
2. `./build.sh /path/to/speak-pad-signing-key.pem` builds `dist/speak-pad.zip`, `docs/speak-pad.crx` and `docs/updates.xml`.
3. Commit and push. Managed installs update themselves from `updates.xml`.
4. `gh release create vX.Y.Z dist/speak-pad.zip --title "Speak Pad X.Y.Z"` updates the install guide's download button.

The signing key is **not** in this repo, and must never be. It fixes the extension ID (`kfbllbioaakkpoigjpfjiddopjhjcngi`). If it's lost, managed installs can't be updated under the same ID.

**Chrome Web Store:** to publish there later, remove the `"key"` line from `manifest.json` in the uploaded zip. The store assigns its own ID. See [PUBLISHING.md](PUBLISHING.md) for the listing text.

## License

MIT. Speak Pad is an independent project. It is not made by or affiliated with Anthropic or Voiceitt.
