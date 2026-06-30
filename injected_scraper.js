(function () {
  if (window._ctbScraperLoaded) return;
  window._ctbScraperLoaded = true;

  document.addEventListener('ctb-scrape-request', () => {
    const nodes = document.querySelectorAll('[data-message-author-role]');
    const messages = Array.from(nodes).map((node) => {
      const role = node.getAttribute('data-message-author-role');
      const clone = node.cloneNode(true);
      clone.querySelectorAll('button, svg, .sr-only, [aria-hidden="true"]').forEach((el) =>
        el.remove()
      );
      const text = (clone.innerText || clone.textContent || '').trim();
      return { role, text };
    }).filter((m) => m.text.length > 0);

    document.dispatchEvent(
      new CustomEvent('ctb-messages-ready', { detail: { messages } })
    );
  });
})();
