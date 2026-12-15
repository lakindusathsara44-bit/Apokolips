(() => {
  const modal = document.getElementById('game-preview');
  const openButton = document.getElementById('open-preview');
  const frame = document.getElementById('game-frame');
  const loading = document.getElementById('preview-loading');
  const fullscreen = document.getElementById('fullscreen-preview');
  const gameUrl = 'https://bunker-busters.netlify.app/play/';
  if (!modal || !openButton || !frame) return;

  let previousFocus = null;
  const openPreview = () => {
    previousFocus = document.activeElement;
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('preview-open');
    loading.hidden = false;
    frame.src = gameUrl;
    document.getElementById('preview-title')?.focus?.();
    modal.querySelector('.preview-close')?.focus();
  };
  const closePreview = () => {
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('preview-open');
    frame.src = 'about:blank';
    if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
  };

  openButton.addEventListener('click', openPreview);
  modal.querySelectorAll('[data-close-preview]').forEach(el => el.addEventListener('click', closePreview));
  frame.addEventListener('load', () => { loading.hidden = true; });
  fullscreen?.addEventListener('click', async () => {
    try {
      if (frame.requestFullscreen) await frame.requestFullscreen();
      else window.open(gameUrl, '_blank', 'noopener');
    } catch {
      window.open(gameUrl, '_blank', 'noopener');
    }
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.hidden) closePreview();
  });
  const poster = document.querySelector('.game-art img');
  poster?.addEventListener('error', () => {
    poster.src = 'https://raw.githubusercontent.com/lakindusathsara44-bit/Bunker-Busters/main/public/media/combat.jpg';
  }, { once: true });
})();
