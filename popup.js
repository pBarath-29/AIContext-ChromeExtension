(function () {
  const cards           = document.querySelectorAll('.card');
  const broadcastToggle = document.getElementById('broadcast-toggle');
  const statsSection    = document.getElementById('stats-section');
  const statsRow        = document.getElementById('stats-row');

  function setActive(dest) {
    cards.forEach(c => c.classList.toggle('active', c.dataset.dest === dest));
  }

  chrome.storage.sync.get({ destination: 'claude', broadcast: false }, ({ destination, broadcast }) => {
    setActive(destination);
    setBroadcast(broadcast);
  });

  cards.forEach(card => {
    card.addEventListener('click', () => {
      const dest = card.dataset.dest;
      chrome.storage.sync.set({ destination: dest });
      setActive(dest);
    });
  });

  function setBroadcast(on) {
    broadcastToggle.classList.toggle('active', on);
    broadcastToggle.setAttribute('aria-checked', String(on));
  }

  function flipBroadcast() {
    const next = broadcastToggle.getAttribute('aria-checked') !== 'true';
    chrome.storage.sync.set({ broadcast: next });
    setBroadcast(next);
  }

  broadcastToggle.addEventListener('click', flipBroadcast);
  broadcastToggle.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flipBroadcast(); }
  });

  chrome.storage.local.get({ ctbLastMeta: null }, ({ ctbLastMeta }) => {
    if (!ctbLastMeta) return;
    const { msgCount, compressionRatio, source } = ctbLastMeta;
    const parts = [`${msgCount} msg${msgCount !== 1 ? 's' : ''}`];
    if (compressionRatio > 0) parts.push(`${compressionRatio}% compressed`);
    if (source === 'chrome-summarizer' || source === 'chrome-prompt') parts.push('✨ on-device AI');
    statsRow.textContent = parts.join(' · ');
    statsSection.classList.remove('hidden');
  });
})();
