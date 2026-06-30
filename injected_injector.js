(function () {
  if (window._ctbInjectorLoaded) return;
  window._ctbInjectorLoaded = true;

  // Signal to the content script that this file is ready
  document.dispatchEvent(new CustomEvent('ctb-injector-ready'));

  document.addEventListener('ctb-inject-request', (e) => {
    const { preamble } = e.detail;
    waitForInput(preamble);
  });

  // ── Input discovery ──────────────────────────────────────────────────────

  const INPUT_SELECTORS = [
    'div[contenteditable="true"][data-placeholder]',
    'div[contenteditable="true"]',
    '#prompt-textarea',          // ChatGPT-origin fallback, unlikely here but harmless
    'textarea[placeholder]',
  ];

  function findInput() {
    for (const sel of INPUT_SELECTORS) {
      const el = document.querySelector(sel);
      if (el && isVisible(el)) return el;
    }
    return null;
  }

  function isVisible(el) {
    const s = window.getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
  }

  function waitForInput(preamble, timeoutMs = 10000) {
    const existing = findInput();
    if (existing) {
      injectText(existing, preamble);
      return;
    }

    let timer;
    const observer = new MutationObserver(() => {
      const el = findInput();
      if (!el) return;
      observer.disconnect();
      clearTimeout(timer);
      injectText(el, preamble);
    });

    observer.observe(document.body, { childList: true, subtree: true });

    timer = setTimeout(() => {
      observer.disconnect();
      document.dispatchEvent(
        new CustomEvent('ctb-inject-error', {
          detail: { message: 'Input element not found after timeout' },
        })
      );
    }, timeoutMs);
  }

  // ── Text injection ───────────────────────────────────────────────────────

  function injectText(el, text) {
    el.focus();

    const isContentEditable =
      el.hasAttribute('contenteditable') &&
      el.getAttribute('contenteditable') !== 'false';

    if (isContentEditable) {
      injectIntoContentEditable(el, text);
    } else {
      injectIntoInput(el, text);
    }

    // Wait for React to reconcile before clicking Send
    setTimeout(() => clickSend(el), 350);
  }

  function injectIntoContentEditable(el, text) {
    // execCommand('insertText') fires native beforeinput → React's synthetic
    // event handler picks it up and updates fiber state correctly.
    document.execCommand('selectAll');
    const inserted = document.execCommand('insertText', false, text);

    if (!inserted) {
      // Fallback: set textContent and fire events manually
      el.textContent = text;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function injectIntoInput(el, text) {
    // For <textarea> or <input>: use native value setter to bypass React's
    // property descriptor, then fire synthetic events.
    const proto =
      el.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    nativeSetter.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // ── Send button ──────────────────────────────────────────────────────────

  const SEND_SELECTORS = [
    'button[data-testid="send-button"]',
    'button[aria-label="Send message"]',
    'button[aria-label="Send"]',
    'button[aria-label*="send" i]',
    'button[type="submit"]',
  ];

  function clickSend(inputEl) {
    for (const sel of SEND_SELECTORS) {
      const btn = document.querySelector(sel);
      if (btn && !btn.disabled && !btn.getAttribute('aria-disabled')) {
        btn.click();
        document.dispatchEvent(new CustomEvent('ctb-inject-done'));
        return;
      }
    }

    // Last resort: press Enter on the input element
    inputEl.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true,
      })
    );
    document.dispatchEvent(new CustomEvent('ctb-inject-done'));
  }
})();
