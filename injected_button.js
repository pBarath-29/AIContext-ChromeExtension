(function () {
  if (window._ctbButtonLoaded) return;
  window._ctbButtonLoaded = true;

  const btn = document.createElement('div');
  btn.id = 'ctb-float-btn';
  btn.setAttribute('role', 'button');
  btn.setAttribute('tabindex', '0');
  btn.setAttribute('aria-label', 'Chat Teleporter: move conversation to another AI');

  const icon = document.createElement('span');
  icon.className = 'ctb-icon';
  icon.textContent = '⚡';

  const label = document.createElement('span');
  label.className = 'ctb-label';
  label.textContent = 'Teleport';

  btn.appendChild(icon);
  btn.appendChild(label);
  document.body.appendChild(btn);

  function setLoading(on) {
    if (on) {
      btn.classList.add('ctb-loading');
      btn.setAttribute('aria-disabled', 'true');
      label.textContent = 'Sending…';
      icon.textContent = '⏳';
    } else {
      btn.classList.remove('ctb-loading');
      btn.removeAttribute('aria-disabled');
      label.textContent = 'Teleport';
      icon.textContent = '⚡';
    }
  }

  function flash(text, isError) {
    label.textContent = text;
    icon.textContent = isError ? '✗' : '✓';
    btn.classList.add(isError ? 'ctb-error' : 'ctb-done');
    setTimeout(() => {
      btn.classList.remove('ctb-error', 'ctb-done');
      setLoading(false);
    }, 2000);
  }

  function onActivate() {
    if (btn.getAttribute('aria-disabled') === 'true') return;
    setLoading(true);
    document.dispatchEvent(new CustomEvent('ctb-scrape-request'));
  }

  btn.addEventListener('click', onActivate);
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onActivate();
    }
  });

  document.addEventListener('ctb-transfer-status', (e) => {
    const { status, message } = e.detail;
    if (status === 'ok') {
      flash('Done!', false);
    } else {
      flash('Error', true);
      console.error('[Chat Teleporter]', message);
    }
  });
})();
