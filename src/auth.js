// ===== Log-in, users and roles =====
// On its own, the app checks passwords in this browser (salted and hashed, SHA-256, 2,000 rounds).
// Connected to the Google Sheet, passwords are checked by the sheet's script instead, and the hashes never
// reach the browser. Demo passwords must be changed at the first sign-in either way.
function sha256(ascii) {
  const rr = (v, a) => (v >>> a) | (v << (32 - a)); const mp = Math.pow, maxWord = mp(2, 32); let result = '', i, j;
  const words = [], bitLen = ascii.length * 8; let hash = sha256.h = sha256.h || []; const k = sha256.k = sha256.k || []; let pl = k.length; const isC = {};
  for (let c = 2; pl < 64; c++) { if (!isC[c]) { for (i = 0; i < 313; i += c) isC[i] = c; hash[pl] = (mp(c, .5) * maxWord) | 0; k[pl++] = (mp(c, 1 / 3) * maxWord) | 0; } }
  hash = hash.slice(0, 8); ascii += '\x80'; while (ascii.length % 64 - 56) ascii += '\x00';
  for (i = 0; i < ascii.length; i++) { j = ascii.charCodeAt(i); if (j >> 8) return; words[i >> 2] |= j << ((3 - i) % 4) * 8; }
  words[words.length] = ((bitLen / maxWord) | 0); words[words.length] = bitLen;
  for (j = 0; j < words.length;) { const w = words.slice(j, j += 16), oh = hash; hash = hash.slice(0, 8);
    for (i = 0; i < 64; i++) { const w15 = w[i - 15], w2 = w[i - 2], a = hash[0], e = hash[4];
      const t1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ ((~e) & hash[6])) + k[i] + (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
      const t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash = [(t1 + t2) | 0].concat(hash); hash[4] = (hash[4] + t1) | 0; }
    for (i = 0; i < 8; i++) hash[i] = (hash[i] + oh[i]) | 0; }
  for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) { const b = (hash[i] >> (j * 8)) & 255; result += ((b < 16) ? 0 : '') + b.toString(16); }
  return result;
}
const utf8 = s => unescape(encodeURIComponent(s));
function hashPw(pw, salt) { let h = utf8(salt + ':' + pw); for (let n = 0; n < 2000; n++) h = sha256(h + salt); return h; }
const newSalt = () => Array.from({ length: 16 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
function makeUser(username, name, role, pw, demo) { const salt = newSalt(); return { username, name, role, salt, hash: hashPw(pw, salt), active: true, demo: !!demo }; }
const mustChangePw = u => !!(u && (u.demo || u.mustChange));
const weakPw = (pw, u) => /^(admin|warehouse|sales|accounting|owner)123$/i.test(pw) || pw.toLowerCase() === String(u?.username || '').toLowerCase() || pw.toLowerCase() === String(u?.username || '').toLowerCase() + '123';
function ensureUsers() {
  if (db.users && db.users.length) return;
  if (typeof serverAuth === 'function' && serverAuth()) return; // the sheet keeps the accounts
  db.users = [makeUser('admin', 'Administrator', 'Admin', 'admin123', 1), makeUser('warehouse', 'Liza Aquino', 'Warehouse', 'warehouse123', 1),
    makeUser('sales', 'Grace Mendoza', 'Sales', 'sales123', 1), makeUser('accounting', 'Carmela Lopez', 'Accounting', 'accounting123', 1), makeUser('owner', 'Business Owner', 'Owner', 'owner123', 1)];
  save();
}
const ROLES = {
  Admin: { pages: '*', desc: 'Everything, including master files, settings and users' },
  Owner: { pages: '*', desc: 'Sees every page, report, account and payroll like Admin, but cannot add, change or delete anything' },
  Warehouse: { pages: ['dashboard', 'catalog', 'inventory-report', 'ledger', 'warehouses', 'counts', 'purchase-orders', 'receiving', 'sales-orders', 'deliveries', 'attendance'], desc: 'Items and photos, receiving, stock counts, transfers, deliveries, and the time clock' },
  Sales: { pages: ['dashboard', 'catalog', 'sales-orders', 'deliveries', 'analysis', 'invoices', 'returns', 'receivables'], desc: 'Sales orders and customer returns' },
  Accounting: { pages: ['dashboard', 'catalog', 'inventory-report', 'ledger', 'warehouses', 'counts', 'purchase-orders', 'receiving', 'payables', 'analysis', 'invoices', 'returns', 'collections', 'receivables', 'accounting', 'attendance', 'payroll'], desc: 'Purchase orders, supplier payments, billing, collections, accounting, attendance and payroll' }
};
const ACT_ROLES = {
  'po-new': 'Accounting', 'po-edit': 'Accounting', 'po-status': 'Accounting', 'po-for': 'Accounting', 'rr-new': 'Warehouse',
  'so-new': 'Sales', 'so-for': 'Sales', 'so-cancel': 'Sales', 'dr-new': 'Warehouse Sales', 'dr-status': 'Warehouse', 'dr-done': 'Warehouse Sales',
  bill: 'Accounting Sales', 'bill-all': 'Accounting', 'ret-new': 'Sales Accounting', 'or-new': 'Accounting',
  'item-new': 'Warehouse', 'item-edit': 'Warehouse', adjust: 'Warehouse', 'photo-del': 'Warehouse', photo: 'Warehouse',
  'st-new': 'Warehouse', 'pv-new': 'Accounting', 'void-inv': 'Accounting', 'void-or': 'Accounting', 'credit-apply': 'Accounting',
  'att-new': 'Accounting', 'att-edit': 'Accounting', 'pin-set': 'Accounting Warehouse', kiosk: 'Accounting Warehouse', 'pay-post': 'Accounting', 'pay-csv': 'Accounting', payslip: 'Accounting', 'gl-csv': 'Accounting',
  'credit-ok': 'Accounting', pick: 'Warehouse Sales', 'ib-new': 'Accounting', 'po-close': 'Accounting', 'sr-new': 'Warehouse Accounting', 'cnt-new': 'Warehouse', 'cnt-post': 'Warehouse', 'cnt-cam': 'Warehouse', 'aud-csv': '', 'book-csv': 'Accounting',
  'imp-x': '', 'sync-off': '', 'sync-clock': '', 'bk-dl': 'Accounting', 'bk-file': '', 'bk-snap': '', '13m-post': 'Accounting', 'rem-csv': 'Accounting', 'hol-new': 'Accounting', 'hol-del': 'Accounting',
  'm-new': '', 'm-edit': '', export: '', import: '', reset: '', fresh: '', 'gs-hide': '', 'gs-show': '', 'gs-bk': '', 'gs-rep': '', 'rates-edit': 'Accounting', 'hol-next': 'Accounting', 'user-new': '', 'user-edit': ''
};
let currentUser = null;
const can = page => !!currentUser && (ROLES[currentUser.role].pages === '*' || ROLES[currentUser.role].pages.includes(page));
// Owners can open, print and download everything, and change nothing
const OWNER_OK = new Set(['close', 'umenu', 'logout', 'pw-change', 'menu', 'menu-close', 'qnew', 'print', 'pick', 'scan', 'payslip', 'pay-tab', 'pay-cut', '13m-year', 'hol-year', 'an-tab', 'an-range', 'an-csv', 'rep-preset', 'rep-csv', 'rep-copy', 'gl-csv', 'book-csv', 'pay-csv', 'rem-csv', 'aud-csv', 'cnt-show', 'cnt-close', 'bk-dl']);
const canAct = act => { if (!currentUser) return false; if (currentUser.role === 'Owner') return OWNER_OK.has(act); if (currentUser.role === 'Admin' || !(act in ACT_ROLES)) return true; return ACT_ROLES[act].split(' ').includes(currentUser.role); };
const userName = u => u === 'system' || !u ? 'Demo data' : (db.users.find(x => x.username === u)?.name || u);
const byLine = d => d && d.user ? `<p class="small muted byline">Entered by ${esc(userName(d.user))}${d.at && d.user !== "system" ? ' · ' + new Date(d.at).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</p>` : '';
const initials = n => n.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase();

let fails = 0, lockUntil = 0;
function showLogin(msg) {
  document.body.classList.add('locked'); closeModal();
  $('#login').innerHTML = `<div class="loginwrap"><div class="loginart" aria-hidden="true"><span></span><span></span><span></span></div>
  <form class="logincard" id="lf" autocomplete="on">
    <div class="lbrand"><svg width="44" height="44" viewBox="0 0 30 30"><path d="M3 12 15 5l12 7v14H3z" fill="#ff2d45"/><rect x="8" y="15" width="6" height="5" fill="#fff"/><rect x="16" y="15" width="6" height="5" fill="#fff"/><rect x="12" y="21" width="6" height="5" fill="#fff"/></svg>
    <div><h1>Warehouse</h1><p class="muted" style="margin:2px 0 0">${esc(db?.settings?.company || SYNC.company || '')}</p></div></div>
    <h2 style="margin:26px 0 4px">Sign in</h2><p class="muted small" style="margin:0 0 18px">Use the account your administrator gave you.${serverAuth() ? ' Your password is checked by your Google Sheet.' : ''}</p>
    <label class="f"><span>Username</span><input name="u" id="lu" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
    <label class="f" style="margin-top:12px"><span>Password</span><span class="pwrap"><input name="p" id="lp" type="password" autocomplete="current-password" required><button type="button" class="btn ghost sm" id="lshow" aria-label="Show password">Show</button></span></label>
    <label class="ck" style="margin-top:6px"><input type="checkbox" name="rem"> Keep me signed in on this device</label>
    <p class="lerr" id="lerr" role="alert">${esc(msg || '')}</p>
    <button class="btn pri lbtn">Sign in</button>
    ${serverAuth() && !SYNC.on ? '' : `<button type="button" class="btn lbtn kbtn" id="lkiosk">${'<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>'}Employee time clock</button>`}
  </form></div>`;
  if ($('#lkiosk')) $('#lkiosk').onclick = () => showKiosk();
  $('#lshow').onclick = () => { const p = $('#lp'); p.type = p.type === 'password' ? 'text' : 'password'; $('#lshow').textContent = p.type === 'password' ? 'Show' : 'Hide'; };
  $('#lf').onsubmit = async e => { e.preventDefault(); const f = e.target, err = $('#lerr');
    if (Date.now() < lockUntil) { err.textContent = `Too many tries. Wait ${Math.ceil((lockUntil - Date.now()) / 1000)} seconds.`; return; }
    const shake = () => { const c = $('.logincard'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); f.p.value = ''; f.p.focus(); };
    if (serverAuth()) { // checked by the Google Sheet
      const btn = $('.lbtn', f); btn.disabled = true; err.textContent = ''; btn.textContent = 'Signing in…';
      try { const pw = f.p.value, r = await serverLogin(f.u.value.trim(), pw, f.rem.checked); startSession(currentUser, f.rem.checked, { pw, mustChange: r.mustChange }); }
      catch (er) { btn.disabled = false; btn.textContent = 'Sign in'; err.textContent = er.status ? er.message : 'Cannot reach the Google Sheet. Check the internet and try again.'; if (er.status === 403) shake(); if (er.body?.setup) firstRun({}); }
      return; }
    const u = db.users.find(x => x.username.toLowerCase() === f.u.value.trim().toLowerCase() && x.active);
    if (!u || hashPw(f.p.value, u.salt) !== u.hash) { fails++; audit('Failed sign-in', f.u.value.trim().slice(0, 40)); save(); if (fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; }
      err.textContent = 'Wrong username or password.'; shake(); return; }
    fails = 0; startSession(u, f.rem.checked, { pw: f.p.value }); };
  setTimeout(() => $('#lu')?.focus(), 50);
}
function startSession(u, remember, opt = {}) {
  currentUser = u; audit('Signed in', u.role);
  if (!serverAuth()) u.last = new Date().toISOString();
  save();
  try { sessionStorage.setItem('wms-session', u.username); if (remember) localStorage.setItem('wms-remember', u.username); } catch (e) { }
  $('#login').innerHTML = ''; document.body.classList.remove('locked');
  if (!can((location.hash.slice(1) || 'dashboard').replace(/^item-.*/, 'catalog'))) location.hash = 'dashboard';
  render(); toast(`Welcome, ${u.name.split(' ')[0]}.`);
  if (opt.mustChange || mustChangePw(u)) forcePw(u, opt.pw);
}
// Demo and temporary passwords must be replaced before anything else.
function forcePw(u, current, why) {
  modal({ title: 'Choose your own password', narrow: true, body: `<p style="margin-top:0">${esc(why || (u.demo ? 'You signed in with a demo password that is written in the instructions, so anyone could use it.' : 'Your password was set by someone else.'))} Choose a new one that only you know.</p>
    <form id="fpw" class="form" style="grid-template-columns:1fr">${current != null ? `<input type="hidden" name="old" value="${esc(current)}">` : serverAuth() && SYNC.on ? '<label class="f"><span>Current password</span><input type="password" name="old" autocomplete="current-password" required></label>' : ''}
    <label class="f"><span>New password (at least 8 characters)</span><input type="password" name="n1" autocomplete="new-password" minlength="8" required></label>
    <label class="f"><span>Repeat new password</span><input type="password" name="n2" autocomplete="new-password" required></label><p class="lerr" id="fpwerr"></p></form>`,
    foot: `<button class="btn ghost" id="fpwout">Sign out</button><button class="btn pri" form="fpw">Save password</button>`,
    mount: m => { m.classList.add('must'); $('#fpwout', m).onclick = () => { closeModal(true); logout(); };
      $('#fpw', m).onsubmit = async e => { e.preventDefault(); const f = e.target, er = $('#fpwerr', m), pw = f.n1.value;
        if (pw.length < 8) { er.textContent = 'Use at least 8 characters.'; return; } if (pw !== f.n2.value) { er.textContent = 'The two passwords do not match.'; return; }
        const old = current ?? f.old?.value;
        if (weakPw(pw, u) || pw === old) { er.textContent = 'Choose a password that is harder to guess.'; return; }
        if (serverAuth() && SYNC.on) { try { await sheetCall({ action: 'password', old, password: pw }); u.demo = false; u.mustChange = false; snapBase(); } catch (x) { er.textContent = x.message; return; } }
        else { u.salt = newSalt(); u.hash = hashPw(pw, u.salt); u.demo = false; u.mustChange = false; }
        audit('Changed own password', ''); closeModal(true); commit('Password saved. Use it from now on.'); }; } });
}
function logout() {
  if (currentUser) { audit('Signed out', ''); save(); }
  currentUser = null; try { sessionStorage.removeItem('wms-session'); localStorage.removeItem('wms-remember'); } catch (e) { }
  if (serverAuth() && SYNC.token) { push().finally(serverLogout); }
  showLogin();
}
function resumeSession() {
  if (serverAuth()) return false; // the sheet decides (see syncStart)
  let name = null; try { name = sessionStorage.getItem('wms-session') || localStorage.getItem('wms-remember'); } catch (e) { }
  const u = name && db.users.find(x => x.username === name && x.active);
  if (u) { currentUser = u; document.body.classList.remove('locked'); if (mustChangePw(u)) setTimeout(() => forcePw(u), 50); return true; }
  return false;
}
function userChip() {
  const u = currentUser; if (!u) return '';
  return `<button class="btn uchipbtn" data-act="umenu" aria-label="Account"><span class="av">${esc(initials(u.name))}</span><span class="un"><b>${esc(u.name)}</b><span class="small muted">${esc(u.role)}</span></span></button>`;
}
function userMenu() {
  if ($('#umenu')) { $('#umenu').remove(); return; }
  const m = document.createElement('div'); m.id = 'umenu'; m.className = 'qmenu';
  m.innerHTML = `<div style="padding:8px 12px 10px;border-bottom:1px solid var(--line);margin-bottom:4px"><b>${esc(currentUser.name)}</b><div class="small muted">${esc(currentUser.username)} · ${esc(currentUser.role)}</div></div>
    <button data-act="pw-change">${icon('key')}Change my password</button><button data-act="logout">${icon('logout')}Sign out</button>`;
  $('#uchip').append(m);
}
function pwForm(username) {
  const self = !username || username === currentUser.username, u = db.users.find(x => x.username === (username || currentUser.username));
  modal({ title: self ? 'Change my password' : `Reset password for ${esc(u.name)}`, narrow: true, body: `<form id="pwf" class="form" style="grid-template-columns:1fr">
    ${self ? '<label class="f"><span>Current password</span><input type="password" name="old" autocomplete="current-password" required></label>' : ''}
    <label class="f"><span>New password (at least 8 characters)</span><input type="password" name="n1" autocomplete="new-password" minlength="8" required></label>
    <label class="f"><span>Repeat new password</span><input type="password" name="n2" autocomplete="new-password" required></label></form>`,
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="pwf">Save password</button>`,
    mount: m => $('#pwf', m).onsubmit = async e => { e.preventDefault(); const f = e.target, pw = f.n1.value;
      if (pw.length < 8) { toast('Use at least 8 characters.'); return; } if (pw !== f.n2.value) { toast('The new passwords do not match.'); return; }
      if (weakPw(pw, u)) { toast('That password is too easy to guess.'); return; }
      if (serverAuth()) { try { await sheetCall({ action: 'password', username: u.username, old: self ? f.old.value : undefined, password: pw }); } catch (x) { toast(x.status ? x.message : 'Cannot reach the Google Sheet.'); return; }
        u.demo = false; u.mustChange = !self; audit(self ? 'Changed own password' : 'Reset password', u.username); closeModal(); await pull(true).catch(() => { }); commit(self ? 'Password changed.' : `Password reset. ${u.name} must choose a new one at the next sign-in.`); return; }
      if (self && hashPw(f.old.value, u.salt) !== u.hash) { toast('Current password is wrong.'); return; }
      u.salt = newSalt(); u.hash = hashPw(pw, u.salt); u.demo = false; u.mustChange = !self; audit(self ? 'Changed own password' : 'Reset password', u.username); closeModal(); commit(self ? 'Password changed.' : `Password reset. ${u.name} must choose a new one at the next sign-in.`); } });
}
function usersCard() {
  return `<div class="card"><h3>Users and roles</h3><p class="small muted" style="margin-top:0">Who can sign in and what each role can open. Every document records who entered it.</p>
  ${table([{ h: 'Name', v: u => `<b>${esc(u.name)}</b><div class="small muted">${esc(u.username)}</div>` }, { h: 'Role', v: u => esc(u.role) }, { h: 'Status', v: u => u.active ? (u.demo ? '<span class="tag t-warn">Demo password</span>' : u.mustChange ? '<span class="tag t-warn">Must choose a password</span>' : tag('Active')) : tag('Inactive') },
    { h: 'Last sign-in', v: u => u.last ? new Date(u.last).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '—' }, { h: '', v: u => `<button class="btn sm" data-act="user-edit" data-u="${esc(u.username)}">Edit</button>` }], db.users)}
  <div class="toolbar" style="margin-top:10px"><button class="btn pri" data-act="user-new">Add user</button></div>
  <details style="margin-top:8px"><summary class="small muted" style="cursor:pointer">What each role can do</summary><table style="margin-top:6px"><tbody>${Object.entries(ROLES).map(([r, v]) => `<tr><td><b>${r}</b></td><td class="small">${v.desc}</td></tr>`).join('')}</tbody></table></details></div>`;
}
function userForm(username) {
  const u = username ? db.users.find(x => x.username === username) : null;
  modal({ title: u ? `Edit ${esc(u.name)}` : 'Add user', narrow: true, body: `<form id="uf" class="form">
    <label class="f"><span>Full name</span><input name="name" value="${esc(u?.name || '')}" required></label>
    <label class="f"><span>Username</span><input name="username" value="${esc(u?.username || '')}" ${u ? 'readonly' : 'required'} autocapitalize="none"></label>
    <label class="f"><span>Role</span><select name="role">${Object.keys(ROLES).map(r => `<option ${u?.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
    ${u ? `<label class="ck"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> Can sign in</label>` : '<label class="f"><span>First password (8+ characters; they choose their own at first sign-in)</span><input type="password" name="pw" minlength="8" required autocomplete="new-password"></label>'}</form>`,
    foot: `${u ? `<button class="btn" id="ureset">Reset password</button>` : ''}<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="uf">Save</button>`,
    mount: m => { if (u) $('#ureset', m).onclick = () => pwForm(u.username);
      $('#uf', m).onsubmit = e => { e.preventDefault(); const f = e.target; const role = f.role.value;
        if (u) { const admins = db.users.filter(x => x.role === 'Admin' && x.active && x !== u).length;
          if (!admins && (role !== 'Admin' || !f.active.checked)) { toast('Keep at least one active Admin.'); return; }
          Object.assign(u, { name: f.name.value.trim(), role, active: f.active.checked }); closeModal(); commit('User saved.'); if (u === currentUser && !can('setup')) location.hash = 'dashboard'; return; }
        const un = f.username.value.trim().toLowerCase(); if (!/^[a-z0-9._-]{3,}$/.test(un)) { toast('Username: 3+ letters, numbers, dot, dash.'); return; }
        if (db.users.some(x => x.username === un)) { toast('That username is taken.'); return; }
        if (f.pw.value.length < 8) { toast('Use at least 8 characters.'); return; }
        db.users.push({ ...makeUser(un, f.name.value.trim(), role, f.pw.value), mustChange: true }); audit('Added user', un); closeModal(); commit('User added. They choose their own password at the first sign-in.'); }; } });
}
// grey out actions the signed-in role cannot use
function applyPerms(root = document) {
  if (!currentUser) return;
  $$('[data-act]', root).forEach(b => { const a = b.dataset.act; if ((a in ACT_ROLES || currentUser.role === 'Owner') && !canAct(a)) { b.disabled = true; b.title = `Not available for the ${currentUser.role} role`; b.classList.add('noperm'); } });
  $$('.photo-in,#bulkphoto,#photo', root).forEach(i => { if (!canAct('photo')) { i.disabled = true; i.closest('label')?.classList.add('noperm'); } });
}
const permObs = new MutationObserver(() => applyPerms()); permObs.observe(document.documentElement, { childList: true, subtree: true });
