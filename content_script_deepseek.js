(function () {
  if (window._ctbDeepSeekLoaded) return;
  window._ctbDeepSeekLoaded = true;

  const style = document.createElement('style');
  style.textContent = `
    #ctb-float-btn {
      position: fixed; bottom: 24px; right: 24px; z-index: 2147483647;
      display: flex; align-items: center; gap: 6px; padding: 10px 16px;
      background: #7c3aed; color: #fff; border-radius: 999px;
      font-family: system-ui, -apple-system, sans-serif; font-size: 14px;
      font-weight: 600; cursor: pointer; box-shadow: 0 4px 14px rgba(124,58,237,.45);
      transition: background .15s, transform .15s; user-select: none;
    }
    #ctb-float-btn:hover { background: #6d28d9; transform: translateY(-1px); }
    #ctb-float-btn.ctb-loading { background: #4b5563; cursor: not-allowed; }
    #ctb-float-btn.ctb-done    { background: #059669; }
    #ctb-float-btn.ctb-error   { background: #dc2626; }
    #ctb-float-btn .ctb-icon   { font-size: 15px; line-height: 1; }
  `;
  (document.head || document.documentElement).appendChild(style);

  const btn = document.createElement('div');
  btn.id = 'ctb-float-btn';
  btn.setAttribute('role', 'button');
  btn.setAttribute('tabindex', '0');

  const icon = document.createElement('span');
  icon.className = 'ctb-icon';
  icon.textContent = '⚡';

  const labelEl = document.createElement('span');
  labelEl.textContent = 'Teleport';

  btn.appendChild(icon);
  btn.appendChild(labelEl);

  function mount() {
    if (!document.getElementById('ctb-float-btn')) {
      (document.body || document.documentElement).appendChild(btn);
    }
  }
  document.readyState === 'loading'
    ? document.addEventListener('DOMContentLoaded', mount)
    : mount();

  function setLoading(on) { btn.classList.toggle('ctb-loading', on); }

  function flash(text, isError) {
    icon.textContent = isError ? '✗' : '✓';
    labelEl.textContent = text;
    btn.classList.add(isError ? 'ctb-error' : 'ctb-done');
    setTimeout(() => {
      btn.classList.remove('ctb-error', 'ctb-done');
      icon.textContent = '⚡';
      labelEl.textContent = 'Teleport';
      setLoading(false);
    }, 2200);
  }

  function scrapeMessages() {
    const messages = [];

    // Primary: role attribute (DeepSeek uses data-role or similar)
    const roleNodes = document.querySelectorAll('[data-message-author-role]');
    if (roleNodes.length > 0) {
      roleNodes.forEach(node => {
        const role = node.getAttribute('data-message-author-role');
        const clone = node.cloneNode(true);
        clone.querySelectorAll('button, svg, .sr-only, [aria-hidden="true"]').forEach(e => e.remove());
        const text = (clone.innerText || '').trim();
        if (text) messages.push({ role, text });
      });
      return messages;
    }

    // Fallback: collect user and assistant blocks by class, sort by DOM position
    const userEls   = Array.from(document.querySelectorAll('.user-message, [class*="userMessage"], [class*="user_message"]'));
    const assistEls = Array.from(document.querySelectorAll('.assistant-message, [class*="assistantMessage"], .ds-message, .chat-message-assistant'));

    const all = [
      ...userEls.map(el => ({ el, role: 'user' })),
      ...assistEls.map(el => ({ el, role: 'assistant' })),
    ].sort((a, b) => a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);

    all.forEach(({ el, role }) => {
      const clone = el.cloneNode(true);
      clone.querySelectorAll('button, svg, .sr-only').forEach(e => e.remove());
      const text = (clone.innerText || '').trim();
      if (text) messages.push({ role, text });
    });

    return messages;
  }

  function onActivate() {
    if (btn.classList.contains('ctb-loading')) return;
    setLoading(true);
    icon.textContent = '⏳';
    labelEl.textContent = 'Sending…';

    const messages = scrapeMessages();
    if (messages.length === 0) { flash('No msgs', true); return; }
    if (!chrome.runtime?.id) { flash('Reload page', true); return; }

    try {
      chrome.runtime.sendMessage({ action: 'CTB_TRANSFER', messages }, (resp) => {
        if (chrome.runtime.lastError) { flash('Error', true); return; }
        resp?.ok ? flash('Done!', false) : flash('Error', true);
      });
    } catch { flash('Reload page', true); }
  }

  btn.addEventListener('click', onActivate);
  btn.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onActivate(); }
  });
  document.addEventListener('keydown', e => {
    if (e.altKey && e.key === 't') { e.preventDefault(); onActivate(); }
  });
})();
