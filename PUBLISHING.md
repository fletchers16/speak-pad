# Publishing to the Chrome Web Store (optional)

Speak Pad works without any store: see the install guide and the school IT page. Publishing to the Chrome Web Store costs a one-time $5 and gives one-click installs.

## Publishing to the Chrome Web Store (one-time setup)

1. Register at the Chrome Web Store Developer Dashboard. There's a one-time $5 fee. Consider using a separate email for this, because it can't be changed later.
2. Make a copy of `dist/speak-pad.zip` with the `"key"` line removed from `manifest.json`, because the store rejects packages that set their own key. Then click **New item** and upload it.
3. **Store listing:** paste the text from section 4. Upload `promo-tile-440x280.png`, and add one screenshot at **1280×800**. Take it on claude.ai so it shows the real page.
4. **Distribution → Visibility:** choose **Unlisted**. It won't show up in search, but anyone with the link can install it. Switch it to Public later if you want.
5. **Privacy tab:** paste the answers from section 5 and link the privacy policy: https://fletchers16.github.io/speak-pad/privacy.html
6. Submit it for review. After approval, send the student or their helper the store link.

To update it later: raise `"version"` in `manifest.json`, rebuild, and upload the new zip as a new package.

## Store listing text

**Name:** Speak Pad

**Summary (132 characters max):**
Hands-free voice input for claude.ai: dictate into a large pad, check it, and say "send message". Built for Voiceitt users.

**Category:** Accessibility

**Description:**

> Speak Pad helps people with non-standard speech or limited hand movement use Claude without a keyboard.
>
> It adds a large, high-contrast text pad to claude.ai. Dictate into it with Voiceitt for Chrome, or with any tool that types into a text box. Check what was heard, then say a command:
>
> • "send message": sends the text to Claude
> • "delete that": removes the last thing you said
> • "clear message": empties the pad
> • "read reply": reads Claude's latest answer aloud
> • "stop reading": stops reading
>
> Commands only count as the last words in the pad, so saying "send message" in the middle of a sentence won't send anything. You can change all the commands in settings, and every command also has a large button.
>
> Optional: read every new reply aloud automatically. Text size and pad position can be adjusted.
>
> Privacy: Speak Pad collects nothing. It runs only on claude.ai, moves text from its pad into Claude's message box, and stores only your settings in Chrome.
>
> Speak Pad is an independent project. It is not made by or affiliated with Anthropic or Voiceitt.

## Privacy tab answers

**Single purpose:** Lets people who use voice dictation write and send messages on claude.ai, and hear the replies, without a keyboard or mouse.

**Permission justifications:**
- `storage`: saves the user's settings (command phrases, text size, pad position, reading speed).
- `tts`: reads Claude's replies aloud with Chrome's built-in voices when the user asks, or automatically if they turn that on.
- **Host access to `https://claude.ai/*`** (content script): shows the pad on claude.ai and puts the user's text into Claude's message box.

**Remote code:** No. All code is included in the package.

**Data usage:** Collects none of the listed data types. Nothing is sold, shared, or sent to any server run by the developer.
