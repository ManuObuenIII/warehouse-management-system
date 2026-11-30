// ===== Shared online version: sync with the warehouse server =====
// Off until a server is connected in Settings. Then every save is sent to the server, and other people's
// changes are pulled in every few seconds. Changes made at the same moment are merged record by record.
const SYNC = { renames: [], cx: {}, on: false, url: '', key: '', version: 0, base: {}, pushing: false, dirty: false, timer: null, poll: null, last: null, err: '', conflicts: 0 };
const syncCfg = () => { try { return JSON.parse(localStorage.getItem('wms-sync') || 'null'); } catch (e) { return null; } };
// Two kinds of server: the Google Sheet (an Apps Script web app, see sheet/SETUP.md) or the older Node server.
// Inside Apps Script the app talks to the script directly; elsewhere it posts to the web app address.
const inGas = () => typeof google !== 'undefined' && !!(google.script && google.script.run);
const sheetMode = () => inGas() || /script\.google(usercontent)?\.com|\/macros\/s\//.test(SYNC.url || '');
function sheetReq(path, opt) {
  const [p, q] = path.split('?'), m = (opt.method || 'GET').toUpperCase(), b = opt.body || {}, k = new URLSearchParams(q || '').get('k');
  const map = { '/api/version': { action: 'version' }, '/api/photos': { action: 'photos' }, '/api/clock-key': { action: 'clockKey' }, '/api/roster': { action: 'roster' }, '/api/ping': { action: 'ping' },
    '/api/state': m === 'POST' ? { action: 'save', base: b.base, changes: b.changes } : { action: 'state' },
    '/api/photo': m === 'PUT' ? { action: 'photoPut', k: b.k, v: b.v } : { action: 'photo', k },
    '/api/clock': { action: 'clock', ...b } };
  return map[p] || { action: p.replace('/api/', '') };
}
async function sheetCall(req) {
  let txt;
  if (inGas()) txt = await new Promise((ok, bad) => google.script.run.withSuccessHandler(ok).withFailureHandler(bad).api(req));
  else { const r = await fetch(SYNC.url, { method: 'POST', body: JSON.stringify(req), redirect: 'follow' }); txt = await r.text(); }
  let j; try { j = typeof txt === 'string' ? JSON.parse(txt) : txt; } catch (e) { const er = new Error('The address is not the warehouse Google Sheet web app.'); er.status = 404; throw er; }
  if (!j.ok) { const e = new Error(j.error || 'Server error'); e.status = j.status; e.body = j; throw e; } return j;
}
async function api(path, opt = {}) {
  if (sheetMode()) return sheetCall({ ...sheetReq(path, opt), key: SYNC.key, user: currentUser?.username || '' });
  const r = await fetch((SYNC.url || '') + path, { ...opt, headers: { 'Content-Type': 'application/json', 'X-Key': SYNC.key, 'X-User': currentUser?.username || '', ...(opt.headers || {}) }, body: opt.body ? JSON.stringify(opt.body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || r.statusText); e.status = r.status; e.body = j; throw e; } return j;
}
// Inside Apps Script, a link ending in ?key=OFFICEKEY connects by itself. This matters when the browser
// blocks storage for the web link, because then the key cannot be remembered between visits.
function gasParams() {
  if (!inGas() || !google.script.url) return Promise.resolve();
  return new Promise(ok => { const t = setTimeout(ok, 4000); google.script.url.getLocation(loc => { clearTimeout(t); const k = loc?.parameter?.key;
    if (k && !syncCfg()) localStorage.setItem('wms-sync', JSON.stringify({ url: '', key: k })); ok(); }); });
}
// the link that opens only the time clock on employees' phones
async function syncClockLink() { const r = await api('/api/clock-key'); return r.url ? `${r.url}?k=${encodeURIComponent(r.key)}` : `${SYNC.url || location.origin}/?clock=${encodeURIComponent(r.key)}`; }
const recKey = x => x && typeof x === 'object' ? (x.no ?? (x.emp && x.date ? x.emp + '|' + x.date : undefined) ?? x.code ?? x.username ?? x.plate ?? (x.date && x.name ? x.date + '|' + x.name : undefined)) : undefined;
// three-way merge: base = what we last had from the server, mine = this device, theirs = the server now
function merge3(base, mine, theirs, name) {
  const S = v => JSON.stringify(v);
  if (S(mine) === S(base)) return theirs; if (S(theirs) === S(base)) return mine;
  if (name === 'seq') { const o = { ...theirs }; for (const [k, v] of Object.entries(mine || {})) o[k] = Math.max(v, o[k] || 0); return o; }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const keyed = [...mine, ...theirs].every(x => recKey(x) !== undefined);
    if (!keyed) { const seen = new Set(theirs.map(S)), b = new Set((base || []).map(S)); return theirs.concat(mine.filter(x => !b.has(S(x)) && !seen.has(S(x)))); }
    const bm = new Map((base || []).map(x => [recKey(x), x])), mm = new Map(mine.map(x => [recKey(x), x])), tk = new Set(theirs.map(recKey)), out = [];
    for (const t of theirs) { const k = recKey(t), m = mm.get(k), b = bm.get(k);
      if (m === undefined) { if (!(b !== undefined && S(b) === S(t))) out.push(t); continue; }      // I deleted it and they did not change it: stays deleted
      if (S(m) === S(t)) { out.push(m); continue; }
      if (b === undefined) { out.push(t); if (m.no) SYNC.renames.push({ coll: name, rec: m }); else conflict(name); continue; } // both created the same number
      if (S(t) === S(b)) out.push(m); else if (S(m) === S(b)) out.push(t); else { conflict(name); out.push(t); } }
    for (const m of mine) { const k = recKey(m); if (!tk.has(k) && !bm.has(k)) out.push(m); }
    return out;
  }
  if (mine && theirs && typeof mine === 'object' && typeof theirs === 'object') { const o = { ...theirs }; for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) o[k] = merge3(base?.[k], mine[k], theirs[k], k); return o; }
  conflict(name); return theirs;
}
function conflict(name) { SYNC.conflicts++; SYNC.cx[name] = (SYNC.cx[name] || 0) + 1; }
// stock on hand is rebuilt from the movement log after a merge, because the log is the record
function restock() { const by = {}; db.moves.forEach(m => { const o = by[m.item] ||= {}; o[m.wh || defWh()] = r2((o[m.wh || defWh()] || 0) + m.qty); });
  db.items.forEach(i => { const s = by[i.code] || {}; i.stock = s; i.onHand = r2(Object.values(s).reduce((a, b) => a + b, 0)); }); }
const snapBase = () => { SYNC.base = {}; for (const k of Object.keys(db)) SYNC.base[k] = JSON.stringify(db[k]); };
function applyRemote(remote) {
  const keys = new Set([...Object.keys(db), ...Object.keys(remote)]), merged = {}; SYNC.conflicts = 0; SYNC.cx = {}; SYNC.renames = [];
  for (const k of keys) { const b = SYNC.base[k] !== undefined ? JSON.parse(SYNC.base[k]) : undefined; merged[k] = remote[k] === undefined ? db[k] : db[k] === undefined ? remote[k] : merge3(b, db[k], remote[k], k); }
  // a document numbered on two devices at once keeps its number on the server; this device's copy gets the next free number
  if (SYNC.renames.length) { const theirs = new Set(Object.values(remote).filter(Array.isArray).flat().map(x => JSON.stringify(x))), map = [];
    SYNC.renames.forEach(({ coll, rec }) => { const pre = rec.no.split('-')[0]; merged.seq[pre] = Math.max(merged.seq[pre] || 0, +rec.no.split('-')[1] || 0) + 1; const nn = pre + '-' + pad(merged.seq[pre]); map.push([rec.no, nn]); merged[coll].push(rec); });
    for (const k of Object.keys(merged)) if (Array.isArray(merged[k])) merged[k] = merged[k].map(x => { if (theirs.has(JSON.stringify(x))) return x; let t = JSON.stringify(x); map.forEach(([a, b]) => { t = t.split(JSON.stringify(a)).join(JSON.stringify(b)); }); return JSON.parse(t); });
    toast(`Another device used the same number at the same time. Yours became ${map.map(x => x[1]).join(', ')}.`); }
  const me = currentUser?.username; db = merged; restock(); migrate(); ensureUsers();
  if (me) currentUser = db.users.find(u => u.username === me && u.active) || null;
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { }
  const other = Object.entries(SYNC.cx).filter(([k]) => k !== 'items').reduce((a, [, n]) => a + n, 0);
  if (other) toast(`Someone changed the same record at the same time. Their version was kept for ${other} record${other > 1 ? 's' : ''}; please check your last change.`);
}
async function pull(force) {
  const v = await api('/api/version'); if (!force && v.version === SYNC.version) return false;
  const s = await api('/api/state'); if (!s.data) return false;
  const pending = changedKeys().length; applyRemote(s.data); SYNC.version = s.version;
  // with unsent changes, the server copy becomes the base so the merged changes are sent next
  if (!pending) snapBase(); else { SYNC.base = {}; for (const k of Object.keys(s.data)) SYNC.base[k] = JSON.stringify(s.data[k]); }
  SYNC.last = new Date(); return true;
}
const changedKeys = () => Object.keys(db).filter(k => JSON.stringify(db[k]) !== SYNC.base[k]);
async function push() {
  if (!SYNC.on || SYNC.pushing) { SYNC.dirty = true; return; }
  SYNC.pushing = true; SYNC.dirty = false;
  try {
    for (let tries = 0; tries < 4; tries++) {
      const keys = changedKeys(); if (!keys.length) break;
      const changes = {}; keys.forEach(k => changes[k] = db[k]);
      try { const r = await api('/api/state', { method: 'POST', body: { base: SYNC.version, changes } }); SYNC.version = r.version; keys.forEach(k => SYNC.base[k] = JSON.stringify(changes[k])); SYNC.err = ''; SYNC.last = new Date(); break; }
      catch (e) { if (e.status !== 409) throw e; await pull(true); if (!$('.modal')) render(); }
    }
  } catch (e) { SYNC.err = e.status === 401 ? 'The office key is wrong.' : 'Cannot reach the ' + (sheetMode() ? 'Google Sheet' : 'server') + '. Changes are kept on this device and sent when it is back.'; }
  finally { SYNC.pushing = false; syncBadge(); if (SYNC.dirty) schedulePush(); }
}
function schedulePush() { if (!SYNC.on) return; clearTimeout(SYNC.timer); SYNC.timer = setTimeout(push, 700); }
async function syncPhoto(k, v) { if (!SYNC.on) return; try { await api('/api/photo', { method: 'PUT', body: { k, v: v || '' } }); } catch (e) { } }
async function pullPhotos() {
  try { const { keys } = await api('/api/photos'); let n = 0;
    for (const k of keys) { if (photos[k]) continue; const r = await api('/api/photo?k=' + encodeURIComponent(k)); photos[k] = r.v; if (photoDB) await idbDo('readwrite', s => s.put(r.v, k)).catch(() => { }); n++; }
    const local = Object.keys(photos).filter(k => !keys.includes(k)); for (const k of local) await syncPhoto(k, photos[k]);
    if (n && currentUser && !$('.modal')) render(); } catch (e) { }
}
function syncBadge() { const el = $('#syncdot'); if (!el) return; el.className = 'syncdot ' + (!SYNC.on ? '' : SYNC.err ? 'bad' : changedKeys().length ? 'busy' : 'ok'); el.title = !SYNC.on ? '' : SYNC.err || (changedKeys().length ? 'Sending changes…' : `Up to date${SYNC.last ? ' · ' + SYNC.last.toLocaleTimeString('en-PH') : ''}`); }
async function syncStart() {
  const c = syncCfg(); if (!c || !c.key) return false;
  Object.assign(SYNC, { url: c.url || '', key: c.key });
  try {
    const s = await api('/api/state'); SYNC.on = true;
    if (s.data && s.data.items) { const me = currentUser?.username; db = s.data; restock(); migrate(); ensureUsers(); currentUser = me ? db.users.find(u => u.username === me && u.active) || null : null;
      try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { } SYNC.version = s.version; snapBase(); }
    else { SYNC.version = s.version; SYNC.base = {}; await push(); }
    SYNC.last = new Date(); clearInterval(SYNC.poll);
    SYNC.poll = setInterval(async () => { if (SYNC.pushing) return; if (changedKeys().length) { push(); return; } try { if (await pull()) { SYNC.err = ''; if (currentUser && !$('.modal') && !document.activeElement?.matches('input,textarea,select')) render(); } } catch (e) { SYNC.err = 'Cannot reach the server.'; } syncBadge(); }, sheetMode() ? 15000 : 8000);
    pullPhotos(); return true;
  } catch (e) { SYNC.on = false; SYNC.err = e.status === 401 || e.status === 403 ? 'The office key is wrong.' : e.status && e.status !== 503 ? e.message : 'Cannot reach the ' + (sheetMode() ? 'Google Sheet' : 'server') + '.'; return false; }
}
function syncCard() {
  const c = syncCfg();
  return `<div class="card"><h3>Shared online version</h3>
  ${SYNC.on ? `<p class="small" style="margin-top:0"><span class="syncdot ok" style="position:static;display:inline-block"></span> Connected to <b>${sheetMode() ? 'your Google Sheet' : esc(SYNC.url || location.host)}</b>. Every device that connects sees the same data. Version ${SYNC.version}${SYNC.last ? ', last synced ' + SYNC.last.toLocaleTimeString('en-PH') : ''}.</p>
    <div class="toolbar"><button class="btn" data-act="sync-clock">Time clock link for phones</button><button class="btn ghost" data-act="sync-off">Disconnect this device</button></div>`
  : `<p class="small muted" style="margin-top:0">${c ? `<span class="down">${esc(SYNC.err || 'Not connected.')}</span> ` : ''}${!STORE_OK ? '<b>This browser does not let the web link keep data between visits.</b> Open the link with <code>?key=</code> and your office key added at the end, so it connects by itself every time. ' : 'This device keeps its own data. '}${inGas() ? 'Enter the office key from the <b>Start here</b> tab of your Google Sheet to share the same records with every device.' : 'Once your warehouse Google Sheet is set up, connect each computer here so everyone shares the same records. The steps are in sheet/SETUP.md.'}</p>
    <form id="syncf" class="form">${inGas() ? '<input type="hidden" name="url" value="">' : `<label class="f"><span>Google Sheet web app address</span><input name="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(c?.url || '')}"></label>`}<label class="f"><span>Office key</span><input name="key" type="password" autocomplete="off" value="${esc(c?.key || '')}"></label>
    <div class="wide"><button class="btn pri">Connect</button></div></form>
    <p class="small muted">On the first connection to an empty sheet, this device's data is uploaded. On a sheet that already has data, this device switches to the sheet's data, so save a backup file first.</p>`}</div>`;
}
document.addEventListener('submit', async e => { if (e.target.id !== 'syncf') return; e.preventDefault(); const f = e.target, url = f.url.value.trim().replace(/\/+$/, ''), key = f.key.value.trim();
  const sameOrigin = !inGas() && location.protocol.startsWith('http') && url === location.origin;
  if (!inGas() && !url) { toast('Paste the web app address from Apps Script first.'); return; }
  localStorage.setItem('wms-sync', JSON.stringify({ url: sameOrigin ? '' : url, key })); toast('Connecting…');
  if (await syncStart()) { audit('Connected to server', url); commit(sheetMode() ? 'Connected. This device now shares data through your Google Sheet.' : 'Connected. This device now shares data with the server.'); } else { render(); toast(SYNC.err); } });
// a phone opened with ?clock=KEY becomes a time clock for employees
async function phoneClock() {
  const q = new URLSearchParams(location.search), k = q.get('clock'); if (k) { localStorage.setItem('wms-clock', JSON.stringify({ url: '', key: k })); history.replaceState(null, '', location.pathname + '#clock'); }
  const c = (() => { try { return JSON.parse(localStorage.getItem('wms-clock') || 'null'); } catch (e) { return null; } })(); if (!c || !location.protocol.startsWith('http')) return false;
  const call = (p, o = {}) => fetch((c.url || '') + p, { ...o, headers: { 'Content-Type': 'application/json', 'X-Key': c.key }, body: o.body ? JSON.stringify(o.body) : undefined }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Server error'); return j; });
  let roster; try { roster = await call('/api/roster'); } catch (e) { $('#login').innerHTML = `<div class="loginwrap"><div class="logincard"><h2>Time clock</h2><p class="lerr">${esc(e.message)}</p></div></div>`; document.body.classList.add('locked'); return true; }
  document.body.classList.add('locked'); let sel = null, pin = '', where = null;
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => { where = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; }, () => { }, { enableHighAccuracy: true, timeout: 10000 });
  const draw = (msg = '', ok) => {
    $('#login').innerHTML = `<div class="loginwrap"><div class="loginart" aria-hidden="true"><span></span><span></span><span></span></div><div class="logincard kiosk">
    <div class="kclock"><b>${esc(roster.time)}</b><span>${esc(roster.company)} · ${fdate(roster.today)}</span></div>
    ${!sel ? `<h2 style="margin:18px 0 10px">Who are you?</h2><div class="kpeople">${roster.people.map(p => `<button class="kp" data-emp="${esc(p.code)}"><span class="av">${esc(initials(p.name))}</span><span><b>${esc(p.name)}</b><span class="small muted">${esc(p.role)} · ${esc(p.status)}</span></span></button>`).join('')}</div>`
      : `<h2 style="margin:18px 0 2px">${esc(roster.people.find(p => p.code === sel).name)}</h2><p class="muted small" style="margin:0 0 12px">Enter your 4-digit PIN${where ? ' · location on' : ''}</p>
      <div class="pindots">${[0, 1, 2, 3].map(i => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join('')}</div><div class="pinpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '⌫'].map(x => `<button data-k="${x}">${x}</button>`).join('')}</div>`}
    <p class="lerr" style="color:${ok ? 'var(--good)' : 'var(--bad)'};font-size:16px;text-align:center">${esc(msg)}</p>${sel ? '<div class="toolbar" style="justify-content:center"><button class="btn" data-k="back">Back</button></div>' : ''}</div></div>`;
    $$('#login [data-emp]').forEach(b => b.onclick = () => { sel = b.dataset.emp; pin = ''; draw(); });
    $$('#login [data-k]').forEach(b => b.onclick = () => press(b.dataset.k));
  };
  const press = async k => {
    if (k === 'back') { sel = null; pin = ''; draw(); return; } if (k === 'C') pin = ''; else if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < 4) pin += k;
    if (pin.length < 4) { draw(); return; }
    try { const r = await call('/api/clock', { method: 'POST', body: { emp: sel, pin, ...(where || {}) } }); const first = r.name.split(' ')[0];
      const msg = r.action === 'in' ? `Timed in at ${r.in}. Ingat, ${first}!` : r.action === 'out' ? `Timed out at ${r.out}. Salamat, ${first}!` : r.action === 'leave' ? 'You are on leave today.' : `Already timed in (${r.in}) and out (${r.out}) today.`;
      roster = await call('/api/roster'); sel = null; pin = ''; draw(msg, r.action === 'in' || r.action === 'out'); }
    catch (e) { pin = ''; draw(e.message); }
  };
  draw(); return true;
}
