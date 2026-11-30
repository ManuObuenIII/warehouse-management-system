// Installable app: service worker for offline use, and an "Install app" button when the browser offers it.
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !/Electron/.test(navigator.userAgent)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); installEvt = e;
  if (document.getElementById('installbtn')) return;
  const b = document.createElement('button'); b.id = 'installbtn'; b.className = 'btn'; b.type = 'button'; b.title = 'Install this app on this device';
  b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="lbl">Install app</span>';
  b.onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice.catch(() => { }); installEvt = null; b.remove(); };
  const u = document.getElementById('uchip'); if (u) u.before(b);
});
window.addEventListener('appinstalled', () => { installEvt = null; document.getElementById('installbtn')?.remove(); });
