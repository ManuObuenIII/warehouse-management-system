// ===== Product pictures =====
// Items without an uploaded photo get a drawn package in their own colours.
let artId = 0;
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const m = v => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return '#' + [m(r), m(g), m(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}
function art(it, opt = {}) {
  if (photoOf(it) && !opt.drawn) return `<img class="photo" src="${esc(photoOf(it))}" alt="${esc(it.name)}" loading="lazy">`;
  const a = it.art || { shape: 'box', c1: '#2a7bbf', c2: '#ffd23f' };
  const c1 = a.c1, c2 = a.c2, dk = shade(c1, -.35), lt = shade(c1, .35), bg = shade(c1, .9);
  const id = 'g' + (++artId);
  const lum = h => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const on1 = lum(c1) > .62 ? '#0b1f27' : '#fff', ic2 = lum(c2) > .85 ? c1 : c2;
  const brand = esc((it.brand || it.code).slice(0, 12).toUpperCase());
  const label = esc((it.short || it.name).slice(0, 14));
  const mark = { box: 'cross', bottle: 'drop', can: 'wave', pouch: 'leaf', jar: 'dot', tube: 'drop', roll: 'dot', carton: 'wave' }[a.shape] || 'dot';
  const icon = (x, y, s) => mark === 'cross' ? `<path d="M${x - s / 3} ${y - s}h${s * 2 / 3}v${s * 2 / 3}h${s * 2 / 3}v${s * 2 / 3}h-${s * 2 / 3}v${s * 2 / 3}h-${s * 2 / 3}v-${s * 2 / 3}h-${s * 2 / 3}v-${s * 2 / 3}h${s * 2 / 3}z" fill="${ic2}"/>`
    : mark === 'drop' ? `<path d="M${x} ${y - s}c${s * .7} ${s} ${s * .8} ${s * 1.2} ${s * .8} ${s * 1.5}a${s * .8} ${s * .8} 0 0 1-${s * 1.6} 0c0-${s * .3} ${s * .1}-${s * .5} ${s * .8}-${s * 1.5}z" fill="${ic2}"/>`
    : mark === 'wave' ? `<path d="M${x - s} ${y}q${s / 2}-${s} ${s} 0t${s} 0" stroke="${ic2}" stroke-width="${s / 3}" fill="none" stroke-linecap="round"/>`
    : mark === 'leaf' ? `<path d="M${x - s} ${y + s / 2}q0-${s * 1.6} ${s * 2}-${s * 1.6}q0 ${s * 1.6}-${s * 2} ${s * 1.6}z" fill="${ic2}"/>`
    : `<circle cx="${x}" cy="${y}" r="${s * .8}" fill="${ic2}"/>`;
  const txt = (x, y, w, size = 11, col = '#fff') => `<text x="${x}" y="${y}" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="700" font-size="${size}" fill="${col}" textLength="${w}" lengthAdjust="spacingAndGlyphs">`;
  const lbl = (x, y, w) => `${txt(x, y, Math.min(w, label.length * 7.2), 12, '#0b1f27')}${label}</text>`;
  const br = (x, y, w, col = on1) => `${txt(x, y, Math.min(w, brand.length * 7.5), 11, col)}${brand}</text>`;
  let body = '';
  switch (a.shape) {
    case 'bottle': body = `<rect x="88" y="28" width="24" height="18" rx="3" fill="${c2}"/><rect x="86" y="44" width="28" height="6" rx="2" fill="${dk}"/>
      <path d="M90 50h20v10q24 10 24 34v70q0 10-10 10h-48q-10 0-10-10v-70q0-24 24-34z" fill="url(#${id})"/>
      <rect x="70" y="100" width="60" height="50" rx="6" fill="#fff" opacity=".95"/>${br(100, 116, 52, dk)}${lbl(100, 136, 54)}
      <path d="M74 70q-4 30 0 90" stroke="#fff" stroke-width="5" opacity=".35" fill="none" stroke-linecap="round"/>`; break;
    case 'can': body = `<ellipse cx="100" cy="46" rx="36" ry="9" fill="${lt}"/><path d="M64 46v112q0 9 36 9t36-9v-112q0 9-36 9t-36-9z" fill="url(#${id})"/>
      <ellipse cx="100" cy="46" rx="30" ry="6" fill="#cfd8dc"/><rect x="64" y="92" width="72" height="40" fill="${c2}"/>${br(100, 84, 60)}${lbl(100, 117, 62)}
      <path d="M72 60v90" stroke="#fff" stroke-width="5" opacity=".35" stroke-linecap="round"/>`; break;
    case 'pouch': body = `<path d="M56 46h88l-4 112q0 10-10 10h-60q-10 0-10-10z" fill="url(#${id})"/><rect x="56" y="40" width="88" height="12" rx="3" fill="${dk}"/>
      <circle cx="100" cy="88" r="20" fill="#fff" opacity=".9"/>${icon(100, 90, 11)}<rect x="66" y="118" width="68" height="30" rx="5" fill="#fff"/>${lbl(100, 138, 60)}${br(100, 66, 70)}`; break;
    case 'jar': body = `<rect x="58" y="44" width="84" height="22" rx="5" fill="${c2}"/><rect x="54" y="62" width="92" height="104" rx="16" fill="url(#${id})"/>
      <rect x="62" y="92" width="76" height="46" rx="6" fill="#fff"/>${br(100, 110, 66, dk)}${lbl(100, 128, 66)}<path d="M64 74v80" stroke="#fff" stroke-width="5" opacity=".35" stroke-linecap="round"/>`; break;
    case 'tube': body = `<path d="M64 40h72l-8 100h-56z" fill="url(#${id})"/><rect x="62" y="34" width="76" height="10" rx="2" fill="${dk}"/>
      <rect x="84" y="140" width="32" height="26" rx="4" fill="${c2}"/>${br(100, 66, 60)}<rect x="72" y="78" width="56" height="30" rx="5" fill="#fff"/>${lbl(100, 98, 50)}`; break;
    case 'roll': body = `<ellipse cx="100" cy="104" rx="56" ry="56" fill="url(#${id})"/><circle cx="100" cy="104" r="22" fill="${bg}"/><circle cx="100" cy="104" r="22" fill="none" stroke="${dk}" stroke-width="4"/>
      <path d="M100 48a56 56 0 0 1 56 56" stroke="#fff" stroke-width="5" opacity=".35" fill="none"/><rect x="58" y="160" width="84" height="22" rx="5" fill="#fff"/>${lbl(100, 176, 76)}`; break;
    case 'carton': body = `<path d="M60 70l16-24h48l16 24z" fill="${lt}"/><rect x="60" y="70" width="80" height="96" fill="url(#${id})"/>
      <rect x="68" y="100" width="64" height="38" rx="5" fill="#fff"/>${br(100, 88, 66)}${lbl(100, 124, 58)}${icon(100, 152, 7)}`; break;
    default: body = `<path d="M50 62l18-16h96l-18 16z" fill="${lt}"/><path d="M146 62l18-16v100l-18 16z" fill="${dk}"/><rect x="50" y="62" width="96" height="100" fill="url(#${id})"/>
      <rect x="58" y="70" width="80" height="22" rx="4" fill="${c2}"/>${br(98, 85, 70, '#0b1f27')}<circle cx="98" cy="114" r="14" fill="#fff"/>${icon(98, 114, 9)}
      <rect x="58" y="134" width="80" height="22" rx="4" fill="#fff"/>${lbl(98, 150, 72)}`;
  }
  return `<svg viewBox="0 0 200 200" role="img" aria-label="${esc(it.name)}"><defs><linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="${lt}"/><stop offset=".55" stop-color="${c1}"/><stop offset="1" stop-color="${dk}"/></linearGradient></defs>
  <rect width="200" height="200" fill="${bg}"/><circle cx="160" cy="36" r="60" fill="#fff" opacity=".45"/><ellipse cx="100" cy="176" rx="62" ry="8" fill="#06222e" opacity=".14"/>${body}</svg>`;
}
// ===== Item photos =====
// Photos live in the browser's IndexedDB (room for thousands), keyed by item code, with an in-memory cache for drawing.
// If IndexedDB is unavailable they fall back to the item record itself.
const photos = {};
let photoDB = null;
function idb() {
  return new Promise(res => { try { const r = indexedDB.open('wms-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p');
    r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } });
}
function idbDo(mode, fn) { return new Promise((res, rej) => { const tx = photoDB.transaction('p', mode); const r = fn(tx.objectStore('p')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); }); }
async function loadPhotos() {
  photoDB = await idb(); if (!photoDB) return;
  try {
    const keys = await idbDo('readonly', s => s.getAllKeys()), vals = await idbDo('readonly', s => s.getAll());
    keys.forEach((k, i) => photos[k] = vals[i]);
    // move photos saved by the first version (inside the item record) into the photo store
    for (const it of db.items) if (it.img) { await setPhoto(it.code, it.img, true); }
  } catch (e) { photoDB = null; }
}
async function setPhoto(code, url, quiet) {
  const it = item(code); if (typeof syncPhoto === 'function') syncPhoto(code, url);
  if (photoDB) { try { await idbDo('readwrite', s => url ? s.put(url, code) : s.delete(code)); if (url) photos[code] = url; else delete photos[code]; it.img = ''; if (!quiet) save(); return true; } catch (e) { } }
  it.img = url || ''; if (url) photos[code] = url; else delete photos[code]; return save();
}
const photoOf = it => photos[it.code] || it.img || '';
// Fit the whole photo inside a square, keeping PNG transparency.
function readPhoto(file) {
  return new Promise((res, rej) => {
    if (!/^image\//.test(file.type) && !/\.(png|jpe?g|webp|gif)$/i.test(file.name)) { rej(new Error('type')); return; }
    const fr = new FileReader(); fr.onerror = rej;
    fr.onload = () => { const im = new Image(); im.onerror = rej; im.onload = () => {
      const s = 600, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
      const png = /png|gif|webp/i.test(file.type) || /\.png$/i.test(file.name);
      if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); }
      const k = Math.min(s / im.width, s / im.height, 4);
      g.drawImage(im, (s - im.width * k) / 2, (s - im.height * k) / 2, im.width * k, im.height * k);
      res(png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', .85)); };
      im.src = fr.result; };
    fr.readAsDataURL(file);
  });
}
