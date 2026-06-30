# Chat Teleporter

A Chrome extension that lets you move a conversation between AI chatbots with one click. It works across ChatGPT, Claude, DeepSeek, and Gemini, in any direction. Click the button on whichever AI you are currently talking to, pick a destination, and the extension handles the rest.

---

## Why I built this

Sometimes I am halfway through a conversation and I get the feeling that a different AI would handle the next part better. Maybe I am doing a coding problem on ChatGPT and I want to see how Claude reasons through it. Or I am getting a generic answer from one model and I want to try another without starting from scratch.

The problem is that switching AI mid-conversation is annoying. You would have to copy all the previous messages, open a new tab, paste everything, and somehow explain the context to the new AI. Most people just do not bother and stick with whatever model they started with, even if it is not giving great answers.

I wanted a button that does all of that for you in one click. So I built it.

---

## What it does

- Adds a purple bolt button to ChatGPT, Claude, DeepSeek, and Gemini
- Click it and the extension scrapes your full conversation from whichever AI you are on
- Summarizes the older messages intelligently so the new AI gets context without a wall of text
- Opens your chosen destination in a new tab and automatically sends the context
- Broadcast mode sends it to all four AIs at the same time so you can compare responses side by side
- Alt+T keyboard shortcut so you do not have to reach for the mouse
- Shows a stats panel in the popup after each teleport with message count and compression info

---

## How the summarization works

This was the most technically interesting part. The extension has two layers:

### Layer 1: Chrome Built-in AI (Gemini Nano)

Chrome 138+ ships with Gemini Nano, a small language model that runs entirely on your device. When available, the extension uses Chrome's Summarizer API to generate a concise bullet-point summary of the older messages. Nothing is sent to any external server. The model runs locally.

The tricky part was figuring out where to call this API. I tried calling it from the extension's background service worker and got "Summarizer is not defined". After a lot of debugging, I found that Chrome only exposes these AI APIs in web page contexts, not in service workers. The fix was to use `chrome.scripting.executeScript` with `world: 'MAIN'`, which runs the summarization function inside the source tab's own JavaScript environment where the API is actually available. The result gets passed back to the service worker and used from there.

### Layer 2: TF-IDF Extractive Summarization (fallback)

If Gemini Nano is not available, the extension falls back to a TF-IDF algorithm I implemented from scratch. TF-IDF (Term Frequency-Inverse Document Frequency) is an NLP technique that scores words by how important they are to a specific piece of text relative to the full conversation. Words that appear a lot in one message but rarely elsewhere score highest, meaning they are probably the key terms for that part of the conversation.

The algorithm scores every sentence by summing the TF-IDF weights of its words, then greedily picks the highest-scoring sentences until it hits a character budget. This gives you an extractive summary made of real sentences from the conversation, prioritised by relevance rather than just by how recent they are.

The most recent 4 messages are always passed verbatim so the destination AI has the full current context to work with.

---

## Challenges I faced

### 1. ChatGPT blocks injected scripts

My first approach was to inject a script tag into the ChatGPT page to run my scraping code. It failed immediately because ChatGPT has a strict Content Security Policy that blocks any script not on its allowlist. I had to learn about how Chrome extensions handle this: content scripts run in an isolated JavaScript environment that is exempt from the page's CSP, so I moved all the logic directly into the content script instead of injecting it from outside.

### 2. You cannot just set `.value` on React inputs

When I tried to paste the context into Claude's input box by directly setting `element.value`, nothing happened. React manages its own internal state separately from the DOM and does not notice direct changes. After reading about React's event system, I found that React listens to the native `beforeinput` event at the document level. Using `document.execCommand('insertText')` fires that event, which causes React to register the new value. I also built a MutationObserver-based wait for the input element since Claude and Gemini both render their UI asynchronously.

### 3. Chrome AI APIs are not available in service workers

I assumed Chrome's built-in AI APIs would be accessible from the extension's background service worker. They are not. The `Summarizer` object is only available in web page contexts. This took a while to figure out because the error message was just "Summarizer is not defined" with no explanation of why. Once I understood the browser's execution model better, I restructured the code so the AI call runs inside the source tab's main world via `chrome.scripting.executeScript`, and the result gets returned to the service worker.

### 4. The Summarizer API has different availability states

Chrome's Summarizer API returns different strings depending on the model status: `'available'`, `'downloadable'`, `'downloading'`, or `'unavailable'`. I initially only handled `'available'` but the model on my machine returned `'downloadable'`, meaning it needed a one-time download first. My check was silently failing and falling back to TF-IDF every time. I added debug logging to see what value was actually being returned, spotted the mismatch, and added `'downloadable'` to the accepted states. When `create()` is called in this state, Chrome triggers the download automatically.

### 5. Extension context invalidation

If you reload the extension while a tab is open, the content script's connection to the background service worker breaks. Any call to `chrome.runtime` after that throws an "Extension context invalidated" error. I added a guard that checks whether `chrome.runtime.id` is still defined before sending a message, plus a try-catch around the send, so the button shows "Reload page" instead of crashing silently.

### 6. Different DOM structures across four AI platforms

Each AI site has its own DOM structure for displaying messages, and they all change it periodically. ChatGPT uses a `data-message-author-role` attribute, Claude uses `data-testid="human-turn"` and `data-testid="assistant-turn"`, Gemini uses custom web components called `user-query` and `model-response`, and DeepSeek uses its own class-based structure. I wrote a separate content script for each platform with multiple fallback selectors so that if the primary approach fails, there are backup strategies.

---

## Privacy

No conversation data leaves your browser. The TF-IDF summarization runs entirely inside the extension. The Gemini Nano summarization runs on your device using Chrome's built-in model. The only outbound network requests the extension makes are opening the destination AI tab, which you triggered.

---

## Tech used

- Chrome Extension Manifest V3
- Vanilla JavaScript, no frameworks or build tools
- Chrome Scripting API (MAIN world execution for AI summarization)
- Chrome Built-in AI Summarizer API (Gemini Nano)
- Chrome Storage API
- MutationObserver, execCommand, DOM traversal

---

## What I learned

Before this project I had never built a browser extension. I had a rough idea that they could modify pages, but I did not know anything about content scripts, service workers, or how the browser separates different JavaScript execution contexts for security reasons.

The most practically useful thing I learned was that the browser runs multiple isolated JavaScript environments simultaneously on the same page, each with different permissions and access to different APIs. Figuring out why the same code worked in one context but not another forced me to actually read browser specifications rather than just try things until something worked.

On the NLP side, implementing TF-IDF from scratch was a useful exercise. It is a well-known algorithm but reasoning through how it works, where it falls short, and how it compares to what a language model generates made the difference between extractive and abstractive summarization much more concrete for me. Extractive summarization picks the best existing sentences. Abstractive summarization generates new text that captures the meaning. Both have tradeoffs, and this project uses both depending on what the browser supports.

---

## Supported platforms

| Platform | Teleport from | Teleport to |
|---|---|---|
| ChatGPT | Yes | Yes |
| Claude | Yes | Yes |
| DeepSeek | Yes | Yes |
| Gemini | Yes | Yes |

---

## Installation

1. Download or clone this repository
2. Go to `chrome://extensions` in Chrome
3. Enable Developer Mode (toggle in the top right)
4. Click "Load unpacked" and select the project folder
5. Open any supported AI chatbot with an ongoing conversation
6. Click the purple bolt button in the bottom right corner, or press Alt+T
7. Pick your destination in the popup (or enable Broadcast to send to all four at once)
