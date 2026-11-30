// ===== Shared online version: sync with the warehouse server =====
// Off until a server is connected in Settings. Then every save is sent to the server, and other people's
// changes are pulled in every few seconds. Changes made at the same moment are merged record by record.
const SYNC = { renames: [], cx: {}, on: false, url: '', key: '', token: '', version: 0, base: {}, pushing: false, dirty: false, timer: null, poll: null, last: null, err: '', conflicts: 0, offline: false, forceFull: false, polls: 0 };
const syncCfg = () => { try { return JSON.parse(localStorage.getItem('wms-sync') || 'null'); } catch (e) { return null; } };
// Two kinds of server: the Google Sheet (an Apps Script web app, see sheet/SETUP.md) or the older Node server.
// Inside Apps Script the app talks to the script directly; elsewhere it posts to the web app address.
const inGas = () => typeof google !== 'undefined' && !!(google.script && google.script.run);
const sheetMode = () => inGas() || /script\.google(usercontent)?\.com|\/macros\/s\//.test(SYNC.url || '');
// With the Google Sheet, people sign in on the server: the password is checked by Google, not in this browser.
const serverAuth = () => inGas() || (!!syncCfg()?.url && /script\.google(usercontent)?\.com|\/macros\/s\//.test(syncCfg().url));
const savedToken = () => { try { return sessionStorage.getItem('wms-token') || localStorage.getItem('wms-token') || ''; } catch (e) { return ''; } };
function keepToken(t, remember) { try { sessionStorage.setItem('wms-token', t); if (remember) localStorage.setItem('wms-token', t); else localStorage.removeItem('wms-token'); } catch (e) { } SYNC.token = t; }
function dropToken() { try { sessionStorage.removeItem('wms-token'); localStorage.removeItem('wms-token'); } catch (e) { } SYNC.token = ''; }
function sheetReq(path, opt) {
  const [p, q] = path.split('?'), m = (opt.method || 'GET').toUpperCase(), b = opt.body || {}, k = new URLSearchParams(q || '').get('k');
  const map = { '/api/version': { action: 'version' }, '/api/photos': { action: 'photos' }, '/api/clock-key': { action: 'clockKey' }, '/api/roster': { action: 'roster' }, '/api/ping': { action: 'ping' },
    '/api/state': m === 'POST' ? { action: 'save', base: b.base, changes: b.changes, patches: b.patches } : { action: 'state' },
    '/api/photo': m === 'PUT' ? { action: 'photoPut', k: b.k, v: b.v } : { action: 'photo', k },
    '/api/clock': { action: 'clock', ...b } };
  return map[p] || { action: p.replace('/api/', ''), ...b };
}
async function sheetCall(req) {
  let txt;
  if (!req.token && SYNC.token) req.token = SYNC.token;
  if (inGas()) txt = await new Promise((ok, bad) => google.script.run.withSuccessHandler(ok).withFailureHandler(bad).api(req));
  else { const r = await fetch(SYNC.url || syncCfg()?.url, { method: 'POST', body: JSON.stringify(req), redirect: 'follow' }); txt = await r.text(); }
  let j; try { j = typeof txt === 'string' ? JSON.parse(txt) : txt; } catch (e) { const er = new Error('The address is not the warehouse Google Sheet web app.'); er.status = 404; throw er; }
  if (!j.ok) { const e = new Error(j.error || 'Server error'); e.status = j.status; e.body = j; if (j.signin && req.action !== 'login') signedOutByServer(); throw e; } return j;
}
async function api(path, opt = {}) {
  if (sheetMode()) return sheetCall({ ...sheetReq(path, opt), key: SYNC.key, user: currentUser?.username || '' });
  const r = await fetch((SYNC.url || '') + path, { ...opt, headers: { 'Content-Type': 'application/json', 'X-Key': SYNC.key, 'X-User': currentUser?.username || '', ...(opt.headers || {}) }, body: opt.body ? JSON.stringify(opt.body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || r.statusText); e.status = r.status; e.body = j; throw e; } return j;
}
// the server ended this session (signed out elsewhere, password reset, account switched off)
function signedOutByServer() { if (!currentUser) return; dropToken(); SYNC.on = false; clearInterval(SYNC.poll); currentUser = null; showLogin('Please sign in again.'); }
// Inside Apps Script, a link ending in ?key=OFFICEKEY fills in the office key on the first-time setup screen.
function gasParams() {
  if (!inGas() || !google.script.url) return Promise.resolve();
  return new Promise(ok => { const t = setTimeout(ok, 4000); google.script.url.getLocation(loc => { clearTimeout(t); const k = loc?.parameter?.key;
    if (k) SYNC.key = k; ok(); }); });
}
// the link that opens only the time clock on employees' phones
async function syncClockLink() { const r = await api('/api/clock-key'); return r.url ? `${r.url}?k=${encodeURIComponent(r.key)}` : `${SYNC.url || location.origin}/?clock=${encodeURIComponent(r.key)}`; }
// the key of a record in a list; the Google Sheet script (recKey_ in Code.gs) uses exactly the same rules
function recKey(x) {
  if (!x || typeof x !== 'object') return undefined;
  if (x.no != null) return String(x.no); if (x.id != null) return 'id:' + x.id; if (x.emp && x.date) return x.emp + '|' + x.date;
  if (x.code != null) return String(x.code); if (x.username != null) return String(x.username); if (x.plate != null) return String(x.plate);
  if (x.date && x.name) return x.date + '|' + x.name; if (x.at && x.action) return [x.at, x.user, x.action, x.detail].join('|');
  return undefined;
}
// replace changed records where they are, add new ones at the end, then drop deleted ones (same as applyPatch_ in Code.gs)
function applyPatch(arr, up = [], rm = []) {
  const out = arr.slice(), idx = new Map(out.map((x, i) => [recKey(x), i]));
  up.forEach(r => { const k = recKey(r); if (k !== undefined && idx.has(k)) out[idx.get(k)] = r; else { idx.set(k, out.length); out.push(r); } });
  if (!rm.length) return out; const gone = new Set(rm.map(String)); return out.filter(x => !gone.has(recKey(x)));
}
// only the records that changed in one list since the last sync, or null when the whole list must be sent
function diffList(k) {
  if (SYNC.base[k] === undefined) return null;
  const b = JSON.parse(SYNC.base[k]), m = db[k]; if (!Array.isArray(b) || !Array.isArray(m)) return null;
  const keyed = a => { const s = new Set(); for (const x of a) { const kk = recKey(x); if (kk === undefined || s.has(kk)) return false; s.add(kk); } return true; };
  if (!keyed(b) || !keyed(m)) return null;
  const bm = new Map(b.map(x => [recKey(x), JSON.stringify(x)])), mk = new Set(m.map(recKey));
  const up = m.filter(x => bm.get(recKey(x)) !== JSON.stringify(x)), rm = b.map(recKey).filter(kk => !mk.has(kk));
  if (up.length > Math.max(40, m.length / 2) || rm.length > 40) return null;
  return JSON.stringify(applyPatch(b, up, rm)) === JSON.stringify(m) ? { up, rm } : null; // the order changed: send the whole list
}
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
  let remote = null, ver = v.version;
  // download only what changed since our version; every 20th check, or when unsure, the whole data set
  if (sheetMode() && !SYNC.forceFull && SYNC.version && SYNC.polls % 20 !== 19) {
    try { const r = await sheetCall({ action: 'since', from: SYNC.version, key: SYNC.key });
      if (r.steps) { remote = {}; for (const k of Object.keys(SYNC.base)) remote[k] = JSON.parse(SYNC.base[k]);
        r.steps.forEach(st => { Object.entries(st.c || {}).forEach(([k, val]) => { remote[k] = val; }); Object.entries(st.p || {}).forEach(([k, pt]) => { remote[k] = applyPatch(Array.isArray(remote[k]) ? remote[k] : [], pt.up, pt.rm); }); });
        ver = r.version; } } catch (e) { if (e.status === 401) throw e; remote = null; }
  }
  if (!remote) { const s = await api('/api/state'); if (!s.data) return false; remote = s.data; ver = s.version; SYNC.forceFull = false; }
  const pending = changedKeys().length; applyRemote(remote); SYNC.version = ver;
  // with unsent changes, the server copy becomes the base so the merged changes are sent next
  if (!pending) snapBase(); else { SYNC.base = {}; for (const k of Object.keys(remote)) SYNC.base[k] = JSON.stringify(remote[k]); }
  SYNC.last = new Date(); keepBase(); return true;
}
const changedKeys = () => db ? Object.keys(db).filter(k => JSON.stringify(db[k]) !== SYNC.base[k]) : [];
async function push() {
  if (!SYNC.on || SYNC.pushing) { SYNC.dirty = true; return; }
  if (sheetMode() && currentUser?.role === 'Owner') { snapBase(); return; } // the Owner role only looks
  SYNC.pushing = true; SYNC.dirty = false;
  try {
    for (let tries = 0; tries < 4; tries++) {
      const keys = changedKeys(); if (!keys.length) break;
      const changes = {}, patches = {};
      keys.forEach(k => { const d = sheetMode() ? diffList(k) : null; if (d) patches[k] = d; else changes[k] = db[k]; });
      const sent = {}; keys.forEach(k => sent[k] = JSON.stringify(db[k]));
      try { const r = await api('/api/state', { method: 'POST', body: { base: SYNC.version, changes, patches } }); SYNC.version = r.version; keys.forEach(k => SYNC.base[k] = sent[k]);
        if (r.dropped?.length) SYNC.forceFull = true; SYNC.err = ''; SYNC.offline = false; SYNC.last = new Date(); keepBase(); break; }
      catch (e) { if (e.status !== 409) throw e; await pull(true); if (!$('.modal')) render(); }
    }
  } catch (e) { if (e.status === 401 && sheetMode()) { SYNC.err = 'Please sign in again.'; }
    else if (e.status === 403) { SYNC.err = e.message; snapBase(); toast(e.message); }
    else { SYNC.offline = !e.status; SYNC.err = e.status === 401 ? 'The office key is wrong.' : 'Cannot reach the ' + (sheetMode() ? 'Google Sheet' : 'server') + '. Your changes are kept on this device and sent when the internet is back.'; } }
  finally { SYNC.pushing = false; syncBadge(); if (SYNC.dirty) schedulePush(); }
}
// The last synced copy is kept on this device (when the browser allows it), so changes made while the
// internet was down are not lost when the app is closed: they are merged and sent at the next start.
let kvDB = null;
function kvOpen() { return kvDB ? Promise.resolve(kvDB) : new Promise(res => { try { const r = indexedDB.open('wms-sync', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(kvDB = r.result); r.onerror = () => res(null); } catch (e) { res(null); } }); }
const kv = (mode, fn) => kvOpen().then(d => d && new Promise((res, rej) => { const tx = d.transaction('kv', mode), r = fn(tx.objectStore('kv')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); })).catch(() => null);
let kbT; function keepBase() { if (!STORE_OK) return; clearTimeout(kbT); kbT = setTimeout(() => kv('readwrite', s => s.put({ url: SYNC.url, version: SYNC.version, base: SYNC.base, at: Date.now() }, 'base')), 1500); }
const loadBase = () => STORE_OK ? kv('readonly', s => s.get('base')) : Promise.resolve(null);
const forgetBase = () => kv('readwrite', s => s.delete('base'));
window.addEventListener('online', () => { if (SYNC.on) { SYNC.offline = false; push(); } });
window.addEventListener('beforeunload', e => { if (SYNC.on && changedKeys().length && !STORE_OK) { e.preventDefault(); e.returnValue = 'Some changes are not saved to the Google Sheet yet.'; } });
function schedulePush() { if (!SYNC.on) return; clearTimeout(SYNC.timer); SYNC.timer = setTimeout(push, 700); }
async function syncPhoto(k, v) { if (!SYNC.on) return; try { await api('/api/photo', { method: 'PUT', body: { k, v: v || '' } }); } catch (e) { } }
async function pullPhotos() {
  try { const { keys } = await api('/api/photos'); let n = 0;
    for (const k of keys) { if (photos[k]) continue; const r = await api('/api/photo?k=' + encodeURIComponent(k)); photos[k] = r.v; if (photoDB) await idbDo('readwrite', s => s.put(r.v, k)).catch(() => { }); n++; }
    const local = Object.keys(photos).filter(k => !keys.includes(k)); for (const k of local) await syncPhoto(k, photos[k]);
    if (n && currentUser && !$('.modal')) render(); } catch (e) { }
}
function syncBadge() { netBar(); const el = $('#syncdot'); if (!el) return; el.className = 'syncdot ' + (!SYNC.on ? '' : SYNC.err ? 'bad' : changedKeys().length ? 'busy' : 'ok'); el.title = !SYNC.on ? '' : SYNC.err || (changedKeys().length ? 'Sending changes…' : `Up to date${SYNC.last ? ' · ' + SYNC.last.toLocaleTimeString('en-PH') : ''}`); }
// a bar across the top while changes wait for the internet
function netBar() {
  let b = $('#netbar'); const n = SYNC.on || SYNC.offline ? changedKeys().length : 0, show = (SYNC.offline || (SYNC.err && SYNC.on)) && currentUser;
  if (!show) { b?.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'netbar'; b.setAttribute('role', 'status'); document.body.append(b); }
  b.textContent = SYNC.err && !SYNC.offline ? SYNC.err : `No connection to the ${sheetMode() ? 'Google Sheet' : 'server'}. ${n ? 'Your changes are kept on this device and will be sent when the internet is back.' : 'You can keep working; changes are sent when the internet is back.'}${!STORE_OK && n ? ' Do not close or reload this page until then.' : ''}`;
}
async function syncStart() {
  const c = syncCfg(), sa = serverAuth();
  if (!sa && (!c || !c.key)) return false;
  Object.assign(SYNC, { url: c?.url || '', key: sa ? SYNC.key : c.key });
  if (sa) { SYNC.token ||= savedToken(); SYNC.me ||= savedMe(); if (!SYNC.token) return false; }
  const kept = sa ? await loadBase() : null, mine = kept && kept.url === SYNC.url && db?.items && Object.keys(kept.base || {}).length;
  try {
    const s = await api('/api/state'); SYNC.on = true; SYNC.offline = false; SYNC.err = '';
    const me = sa ? SYNC.me : currentUser?.username;
    if (s.data && s.data.items) {
      if (mine && Object.keys(db).some(k => JSON.stringify(db[k]) !== kept.base[k])) {
        // this device has changes that never reached the sheet: merge them with the sheet and send them
        SYNC.base = kept.base; applyRemote(s.data); SYNC.base = {}; for (const k of Object.keys(s.data)) SYNC.base[k] = JSON.stringify(s.data[k]);
        SYNC.version = s.version; toast('Sending the changes made on this device while it was offline.');
      } else { db = s.data; restock(); migrate(); if (!sa) ensureUsers(); SYNC.version = s.version; snapBase(); }
      currentUser = me ? db.users.find(u => u.username === me && u.active) || null : null;
      try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { }
    }
    else { SYNC.version = s.version; SYNC.base = {}; await push(); }
    SYNC.last = new Date(); keepBase(); startPolling(); pullPhotos(); if (changedKeys().length) schedulePush(); return true;
  } catch (e) {
    if (sa && !e.status && mine && SYNC.me) { // no internet: keep working on this device's copy
      SYNC.on = true; SYNC.offline = true; SYNC.base = kept.base; SYNC.version = kept.version;
      currentUser = db.users.find(u => u.username === SYNC.me && u.active) || null; startPolling(); return !!currentUser; }
    SYNC.on = false; if (e.status === 401 && sa) dropToken();
    SYNC.err = e.status === 401 || e.status === 403 ? (sa ? 'Please sign in again.' : 'The office key is wrong.') : e.status && e.status !== 503 ? e.message : 'Cannot reach the ' + (sheetMode() ? 'Google Sheet' : 'server') + '.'; return false; }
}
function startPolling() {
  clearInterval(SYNC.poll);
  SYNC.poll = setInterval(async () => { if (SYNC.pushing) return; SYNC.polls++;
    if (changedKeys().length) { push(); return; }
    try { if (await pull()) { SYNC.err = ''; if (currentUser && !$('.modal') && !document.activeElement?.matches('input,textarea,select')) render(); } SYNC.offline = false; SYNC.err = ''; }
    catch (e) { SYNC.offline = !e.status; SYNC.err = e.status ? e.message : 'Cannot reach the ' + (sheetMode() ? 'Google Sheet' : 'server') + '.'; } syncBadge(); }, sheetMode() ? 15000 : 8000);
}
const savedMe = () => { try { return sessionStorage.getItem('wms-me') || localStorage.getItem('wms-me') || ''; } catch (e) { return ''; } };
// sign in on the Google Sheet (the password is checked there)
async function serverLogin(username, password, remember) {
  const r = await sheetCall({ action: 'login', username, password, remember: !!remember, key: SYNC.key });
  keepToken(r.token, remember); SYNC.me = r.user.username;
  try { sessionStorage.setItem('wms-me', r.user.username); if (remember) localStorage.setItem('wms-me', r.user.username); else localStorage.removeItem('wms-me'); } catch (e) { }
  if (!(await syncStart())) throw new Error(SYNC.err || 'Could not load the data.');
  if (!currentUser) throw new Error('This account cannot sign in.');
  return r;
}
async function serverLogout() { const t = SYNC.token; dropToken(); try { localStorage.removeItem('wms-me'); sessionStorage.removeItem('wms-me'); } catch (e) { } SYNC.me = ''; SYNC.on = false; clearInterval(SYNC.poll); if (t) sheetCall({ action: 'logout', token: t }).catch(() => { }); }
function syncCard() {
  const c = syncCfg(), sa = serverAuth();
  return `<div class="card"><h3>Shared online version</h3>
  ${SYNC.on ? `<p class="small" style="margin-top:0"><span class="syncdot ${SYNC.offline ? 'bad' : 'ok'}" style="position:static;display:inline-block"></span> ${SYNC.offline ? 'Offline. Working on this device\'s copy of' : 'Connected to'} <b>${sheetMode() ? 'your Google Sheet' : esc(SYNC.url || location.host)}</b>. Every device that connects sees the same data. Version ${SYNC.version}${SYNC.last ? ', last synced ' + SYNC.last.toLocaleTimeString('en-PH') : ''}.</p>
    ${sa ? '<p class="small muted">Everyone signs in with their own username and password, checked by Google. Passwords are never sent to this device\'s copy of the data.</p>' : ''}
    <div class="toolbar"><button class="btn" data-act="sync-clock">Time clock link for phones</button>${inGas() ? '' : '<button class="btn ghost" data-act="sync-off">Disconnect this device</button>'}</div>`
  : `<p class="small muted" style="margin-top:0">${c ? `<span class="down">${esc(SYNC.err || 'Not connected.')}</span> ` : ''}This device keeps its own data. Once your warehouse Google Sheet is set up (see sheet/SETUP.md), paste its web app address here so everyone shares the same records.</p>
    <form id="syncf" class="form"><label class="f wide"><span>Google Sheet web app address</span><input name="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(c?.url || '')}"></label>
    <label class="f wide"><span>Office key (only for the older Node server)</span><input name="key" type="password" autocomplete="off" value="${esc(c?.key || '')}"></label>
    <div class="wide"><button class="btn pri">Connect</button></div></form>
    <p class="small muted">With a Google Sheet, you then sign in with an account saved in the sheet. A new, empty sheet asks for its first-time setup, where you can upload this device's data. Save a backup file first.</p>`}</div>`;
}
document.addEventListener('submit', async e => { if (e.target.id !== 'syncf') return; e.preventDefault(); const f = e.target, url = f.url.value.trim().replace(/\/+$/, ''), key = f.key.value.trim();
  const sameOrigin = !inGas() && location.protocol.startsWith('http') && url === location.origin;
  if (!url) { toast('Paste the web app address from Apps Script first.'); return; }
  localStorage.setItem('wms-sync', JSON.stringify({ url: sameOrigin ? '' : url, key })); toast('Connecting…');
  if (serverAuth()) { SYNC.url = url; try { const p = await sheetCall({ action: 'ping' }); audit('Connected to Google Sheet', url); save(); const me = currentUser; currentUser = null; dropToken();
      if (p.ready) showLogin('Connected. Sign in with your account on the Google Sheet.'); else firstRun(p, me); }
    catch (er) { localStorage.removeItem('wms-sync'); render(); toast(er.status ? er.message : 'Cannot reach that address. Check it and the internet.'); } return; }
  if (await syncStart()) { audit('Connected to server', url); commit('Connected. This device now shares data with the server.'); } else { render(); toast(SYNC.err); } });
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
