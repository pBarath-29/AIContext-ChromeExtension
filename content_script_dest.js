(function () {
  if (window._ctbDestLoaded) return;
  window._ctbDestLoaded = true;

  const STALE_MS = 60_000;

  chrome.storage.session.get('ctb_pending', (data) => {
    const payload = data && data.ctb_pending;
    if (!payload) return;
    if (Date.now() - payload.timestamp > STALE_MS) {
      chrome.storage.session.remove('ctb_pending');
      return;
    }
    // Claim the payload immediately to prevent double-inject on refresh
    chrome.storage.session.remove('ctb_pending');
    injectAndSend(payload.preamble);
  });

  function injectAndSend(preamble) {
    if (document.getElementById('ctb-injector-script')) {
      // Already injected; just dispatch
      dispatch(preamble);
      return;
    }

    document.addEventListener('ctb-injector-ready', () => dispatch(preamble), { once: true });

    const script = document.createElement('script');
    script.id = 'ctb-injector-script';
    script.src = chrome.runtime.getURL('injected_injector.js');
    (document.head || document.documentElement).appendChild(script);
  }

  function dispatch(preamble) {
    document.dispatchEvent(
      new CustomEvent('ctb-inject-request', { detail: { preamble } })
    );
  }
})();
