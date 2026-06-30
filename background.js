import { compressMessages } from './compress.js';
import { detectTopics } from './nlp.js';

const DESTINATIONS = {
  claude:   'https://claude.ai/new',
  chatgpt:  'https://chatgpt.com/',
  deepseek: 'https://chat.deepseek.com/',
  gemini:   'https://gemini.google.com/app',
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.set({ destination: 'claude', broadcast: false });
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'CTB_TRANSFER') {
    // sender.tab.id is the ChatGPT tab — we use it to run AI in its MAIN world
    handleTransfer(msg.messages, sender.tab?.id, sendResponse);
    return true;
  }
});

async function handleTransfer(messages, sourceTabId, sendResponse) {
  try {
    const { destination, broadcast } = await chrome.storage.sync.get({
      destination: 'claude',
      broadcast: false,
    });

    const { preamble, meta } = await buildPreamble(messages, sourceTabId);

    const allText = messages.map(m => m.text).join(' ');
    const topics  = detectTopics(allText);
    await chrome.storage.local.set({
      ctbLastMeta: { ...meta, topics, timestamp: Date.now() },
    });

    if (broadcast) {
      for (const url of Object.values(DESTINATIONS)) {
        const tab = await chrome.tabs.create({ url });
        injectWhenReady(tab.id, preamble);
      }
    } else {
      const url = DESTINATIONS[destination] || DESTINATIONS.claude;
      const tab = await chrome.tabs.create({ url });
      injectWhenReady(tab.id, preamble);
    }

    sendResponse({ ok: true });
  } catch (err) {
    sendResponse({ ok: false, error: err.message });
  }
}

async function buildPreamble(messages, sourceTabId) {
  // Run Chrome AI in the ChatGPT tab's MAIN world — that context has window.ai / Summarizer
  if (sourceTabId) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: sourceTabId },
        world: 'MAIN',
        func: ctbRunAISummarize,
        args: [messages],
      });
      const aiResult = results?.[0]?.result;
      if (aiResult?.summary) {
        console.log('[Chat Teleporter] using Chrome AI:', aiResult.source);
        return buildFromAISummary(messages, aiResult);
      }
    } catch (e) {
      console.log('[Chat Teleporter] MAIN world AI failed:', e.message);
    }
  }
  console.log('[Chat Teleporter] using TF-IDF');
  return compressMessages(messages);
}

function buildFromAISummary(messages, aiResult) {
  const KEEP_LAST = 4;
  const recent = messages.length > KEEP_LAST ? messages.slice(-KEEP_LAST) : messages;
  const recentBlock = recent
    .map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
    .join('\n');
  const olderLen = messages.slice(0, -KEEP_LAST).reduce((n, m) => n + m.text.length, 0);
  const compressionRatio = olderLen > 0
    ? Math.max(0, Math.round((1 - aiResult.summary.length / olderLen) * 100))
    : 0;
  return {
    preamble: `[AI summary of earlier conversation]\n${aiResult.summary}\n\nContinuing conversation:\n${recentBlock}`,
    meta: { compressionRatio, fidelityScore: null, msgCount: messages.length, source: aiResult.source },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Runs in the MAIN world of the ChatGPT tab — has access to window.ai / Summarizer.
// Must be self-contained. Returns { summary, source } or null.
// ─────────────────────────────────────────────────────────────────────────────
async function ctbRunAISummarize(messages) {
  const KEEP_LAST = 4;
  if (messages.length <= KEEP_LAST) return { debug: `only ${messages.length} msgs — no summarization needed` };

  const toSummarize = messages.slice(0, -KEEP_LAST);
  const transcript  = toSummarize
    .map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
    .join('\n');

  // Chrome 138+ Summarizer API
  try {
    if (typeof Summarizer !== 'undefined') {
      const avail = await Summarizer.availability();
      if (avail === 'readily' || avail === 'available' || avail === 'downloadable') {
        const s = await Summarizer.create({
          type: 'key-points',
          format: 'plain-text',
          length: 'short',
          outputLanguage: 'en',
        });
        const summary = await s.summarize(transcript);
        s.destroy();
        return { summary: summary.trim(), source: 'chrome-summarizer' };
      }
      return { debug: `Summarizer availability: ${avail}` };
    }
    return { debug: 'Summarizer not defined' };
  } catch (e) {
    return { debug: `Summarizer threw: ${e.message}` };
  }
}

function injectWhenReady(tabId, preamble) {
  function onUpdated(tid, info) {
    if (tid !== tabId || info.status !== 'complete') return;
    chrome.tabs.onUpdated.removeListener(onUpdated);
    setTimeout(() => {
      chrome.scripting
        .executeScript({
          target: { tabId },
          world: 'MAIN',
          func: ctbInjectPreamble,
          args: [preamble],
        })
        .catch(err => console.error('[Chat Teleporter] inject failed:', err));
    }, 1500);
  }
  chrome.tabs.onUpdated.addListener(onUpdated);
}

// ─────────────────────────────────────────────────────────────────────────────
// Serialized and run in the MAIN world of the destination tab. Self-contained.
// ─────────────────────────────────────────────────────────────────────────────
function ctbInjectPreamble(preamble) {
  const INPUT_SELS = [
    '.ProseMirror[contenteditable="true"]',
    'div[contenteditable="true"][data-placeholder]',
    'rich-textarea div[contenteditable="true"]',   // Gemini
    'div[contenteditable="true"]',
    'textarea[placeholder]',
    'textarea',
  ];
  const SEND_SELS = [
    'button[data-testid="send-button"]',
    'button[aria-label="Send Message"]',
    'button[aria-label="Send message"]',
    'button[aria-label*="Send"]',
    'button[type="submit"]',
  ];

  function findEl(sels) {
    for (const s of sels) { const el = document.querySelector(s); if (el) return el; }
    return null;
  }

  function waitForInput(cb) {
    const el = findEl(INPUT_SELS);
    if (el) { cb(el); return; }
    const obs = new MutationObserver(() => {
      const found = findEl(INPUT_SELS);
      if (!found) return;
      obs.disconnect();
      clearTimeout(t);
      cb(found);
    });
    obs.observe(document.body || document.documentElement, { childList: true, subtree: true });
    const t = setTimeout(() => { obs.disconnect(); }, 10000);
  }

  function doInject(el) {
    el.focus();
    if (el.isContentEditable) {
      document.execCommand('selectAll');
      const inserted = document.execCommand('insertText', false, preamble);
      if (!inserted) {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        document.execCommand('selectAll');
        document.execCommand('insertText', false, preamble);
      }
    } else {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, preamble);
      el.dispatchEvent(new Event('input',  { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    setTimeout(() => {
      const sendBtn = findEl(SEND_SELS);
      if (sendBtn && !sendBtn.disabled && sendBtn.getAttribute('aria-disabled') !== 'true') {
        sendBtn.click();
      } else {
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      }
    }, 500);
  }

  waitForInput(doInject);
}
