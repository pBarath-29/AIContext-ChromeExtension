(function () {
  if (window._ctbChatGPTLoaded) return;
  window._ctbChatGPTLoaded = true;

  const style = document.createElement('style');
  style.textContent = `
    #ctb-float-btn {
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 10px 16px;
      background: #7c3aed;
      color: #fff;
      border-radius: 999px;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(124,58,237,.45);
      transition: background .15s, transform .15s, box-shadow .15s;
      user-select: none;
      -webkit-user-select: none;
    }
    #ctb-float-btn:hover { background: #6d28d9; transform: translateY(-1px); box-shadow: 0 6px 20px rgba(124,58,237,.55); }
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
  btn.setAttribute('aria-label', 'Chat Teleporter: move conversation to another AI');

  const icon = document.createElement('span');
  icon.className = 'ctb-icon';
  icon.textContent = '⚡';

  const labelEl = document.createElement('span');
  labelEl.className = 'ctb-label';
  labelEl.textContent = 'Teleport';

  btn.appendChild(icon);
  btn.appendChild(labelEl);

  function mount() {
    if (!document.getElementById('ctb-float-btn')) {
      (document.body || document.documentElement).appendChild(btn);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  function setLoading(on) {
    btn.classList.toggle('ctb-loading', on);
  }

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
    const nodes = document.querySelectorAll('[data-message-author-role]');
    return Array.from(nodes).map((node) => {
      const role = node.getAttribute('data-message-author-role');
      const clone = node.cloneNode(true);
      clone.querySelectorAll('button, svg, .sr-only, [aria-hidden="true"]').forEach((el) => el.remove());
      const text = (clone.innerText || clone.textContent || '').trim();
      return { role, text };
    }).filter((m) => m.text.length > 0);
  }

  function onActivate() {
    if (btn.classList.contains('ctb-loading')) return;
    setLoading(true);
    icon.textContent = '⏳';
    labelEl.textContent = 'Sending…';

    const messages = scrapeMessages();
    if (messages.length === 0) {
      flash('No msgs', true);
      return;
    }

    if (!chrome.runtime?.id) {
      flash('Reload page', true);
      return;
    }

    try {
      chrome.runtime.sendMessage({ action: 'CTB_TRANSFER', messages }, (resp) => {
        if (chrome.runtime.lastError) {
          flash('Error', true);
          console.error('[Chat Teleporter]', chrome.runtime.lastError.message);
          return;
        }
        if (resp && resp.ok) {
          flash('Done!', false);
        } else {
          console.error('[Chat Teleporter]', resp && resp.error);
          flash('Error', true);
        }
      });
    } catch (err) {
      flash('Reload page', true);
      console.error('[Chat Teleporter]', err.message);
    }
  }

  btn.addEventListener('click', onActivate);
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onActivate(); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.altKey && e.key === 't') { e.preventDefault(); onActivate(); }
  });
})();
