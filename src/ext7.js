// ===== Going live: start fresh, first-time setup, getting started list, Google Sheet backups, payroll rates =====

// ----- start fresh: remove the demo data and keep the settings -----
// Lists that are kept: company settings, numbering is reset, chart of accounts, units, terms, currencies, holidays.
const FRESH_KEEP = ['settings', 'seq', 'currencies', 'terms', 'units', 'accounts', 'warehouses', 'holidays', 'users'];
function startFresh(o = {}) {
  const me = currentUser?.username;
  for (const k of Object.keys(db)) if (Array.isArray(db[k]) && !FRESH_KEEP.includes(k)) db[k] = [];
  db.seq = {};
  if (o.users !== false) db.users = db.users.filter(u => u.username === me || !u.demo);
  if (o.oneWh !== false && db.warehouses.length) db.warehouses = [{ ...db.warehouses[0], name: 'Main warehouse', address: db.settings.address || '' }];
  db.settings.defWh = db.warehouses[0]?.code;
  for (const k of Object.keys(photos)) delete photos[k]; if (photoDB) idbDo('readwrite', s => s.clear()).catch(() => { });
  db.settings.ownData = true; db.settings.freshOn = todayISO(); delete db.settings.seededOn;
  db.audit = []; audit('Removed the demo data', 'Started fresh with own data');
}
function freshForm() {
  const demoUsers = db.users.filter(u => u.demo && u.username !== currentUser.username).length;
  modal({ title: 'Start fresh with your own data', body: `<p style="margin-top:0">This removes all the demo records: items and photos, customers, suppliers, employees, trucks, destinations, and every purchase order, delivery, invoice, payment, stock movement, attendance and payroll record. Document numbers start again from 1.</p>
    <p>It keeps your company settings and BIR details, your account, the chart of accounts, units, payment terms, currencies and holidays.</p>
    <form id="frf" class="form" style="grid-template-columns:1fr">
    ${demoUsers ? `<label class="ck"><input type="checkbox" name="users" checked> Also remove the ${demoUsers} sample user account${demoUsers > 1 ? 's' : ''} (yours stays)</label>` : ''}
    ${db.warehouses.length > 1 ? `<label class="ck"><input type="checkbox" name="oneWh" checked> Keep only one warehouse (you can add more in Warehouses)</label>` : ''}
    <label class="f"><span>Type <b>START FRESH</b> to confirm</span><input name="ok" autocomplete="off" autocapitalize="characters"></label></form>
    <p class="small muted">Not sure? Save a backup file first. It can bring everything back.</p>`,
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn" data-act="bk-dl">Save backup file first</button><button class="btn pri" form="frf">Remove demo data</button>`,
    mount: m => $('#frf', m).onsubmit = e => { e.preventDefault(); const f = e.target;
      if (f.ok.value.trim().toUpperCase() !== 'START FRESH') { toast('Type START FRESH in the box to confirm.'); return; }
      startFresh({ users: f.users ? f.users.checked : false, oneWh: f.oneWh ? f.oneWh.checked : false }); closeModal(); commit('Demo data removed. Next: import or add your items.'); location.hash = 'dashboard'; } });
}

// ----- a plain screen while connecting -----
function waitScreen(msg, bad) {
  document.body.classList.add('locked');
  $('#login').innerHTML = `<div class="loginwrap"><div class="loginart" aria-hidden="true"><span></span><span></span><span></span></div><div class="logincard"><div class="lbrand"><svg width="44" height="44" viewBox="0 0 30 30"><path d="M3 12 15 5l12 7v14H3z" fill="#ff2d45"/><rect x="8" y="15" width="6" height="5" fill="#fff"/><rect x="16" y="15" width="6" height="5" fill="#fff"/><rect x="12" y="21" width="6" height="5" fill="#fff"/></svg><div><h1>Warehouse</h1></div></div>
    <p class="${bad ? 'lerr' : 'muted'}" style="margin-top:22px;font-size:16px">${esc(msg)}</p>${bad ? '<button class="btn pri lbtn" onclick="location.reload()">Try again</button>' : ''}</div></div>`;
}
// With the Google Sheet: resume a saved session, otherwise sign in or do the first-time setup.
async function serverBoot() {
  if (await syncStart() && currentUser) {
    $('#login').innerHTML = ''; document.body.classList.remove('locked'); render();
    if (SYNC.offline) toast('No internet. Working on this device\'s copy; changes are sent when it is back.');
    if (mustChangePw(currentUser)) forcePw(currentUser); return; }
  let p; try { p = await sheetCall({ action: 'ping', key: SYNC.key }); } catch (e) { waitScreen('Cannot reach your Google Sheet. Check the internet connection, then try again.', true); return; }
  SYNC.company = p.company;
  if (!p.ready) firstRun(p); else showLogin();
}

// ----- first-time setup of an empty Google Sheet -----
function firstRun(p = {}, me) {
  document.body.classList.add('locked'); closeModal(true);
  const local = db?.items?.length && db.settings?.ownData;
  $('#login').innerHTML = `<div class="loginwrap"><div class="loginart" aria-hidden="true"><span></span><span></span><span></span></div>
  <form class="logincard" id="frun" style="max-width:520px" autocomplete="off">
    <div class="lbrand"><svg width="44" height="44" viewBox="0 0 30 30"><path d="M3 12 15 5l12 7v14H3z" fill="#ff2d45"/><rect x="8" y="15" width="6" height="5" fill="#fff"/><rect x="16" y="15" width="6" height="5" fill="#fff"/><rect x="12" y="21" width="6" height="5" fill="#fff"/></svg><div><h1>Set up your warehouse</h1><p class="muted" style="margin:2px 0 0">First time on this Google Sheet</p></div></div>
    <p class="muted small" style="margin:18px 0 12px">This is done once. You become the first Admin. Everyone else gets an account from you later, in Settings.</p>
    <label class="f"><span>Office key (on the "Start here" tab of the spreadsheet)</span><input name="key" value="${esc(SYNC.key || '')}" required spellcheck="false" autocapitalize="none"></label>
    <label class="f" style="margin-top:10px"><span>Company name</span><input name="company" value="${esc(local ? db.settings.company : '')}" required></label>
    <div class="form" style="margin-top:10px"><label class="f"><span>Your full name</span><input name="name" value="${esc(me?.name || '')}" required></label>
    <label class="f"><span>Username</span><input name="username" value="${esc(me?.username || 'admin')}" required autocapitalize="none" spellcheck="false"></label>
    <label class="f"><span>Password (8+ characters)</span><input type="password" name="p1" minlength="8" required autocomplete="new-password"></label>
    <label class="f"><span>Repeat password</span><input type="password" name="p2" required autocomplete="new-password"></label></div>
    <fieldset style="border:0;padding:0;margin:12px 0 0"><legend class="small muted" style="margin-bottom:6px">Start with</legend>
      <label class="ck"><input type="radio" name="mode" value="empty" ${local ? '' : 'checked'}> An empty system for my own data (recommended)</label>
      <label class="ck"><input type="radio" name="mode" value="demo"> Demo data, to practise first (remove it later with Start fresh)</label>
      ${local ? '<label class="ck"><input type="radio" name="mode" value="device" checked> The data already on this device</label>' : ''}</fieldset>
    <p class="lerr" id="frerr" role="alert"></p>
    <button class="btn pri lbtn">Set up and sign in</button>
  </form></div>`;
  $('#frun').onsubmit = async e => { e.preventDefault(); const f = e.target, err = $('#frerr'), btn = $('.lbtn', f);
    const un = f.username.value.trim().toLowerCase(), pw = f.p1.value;
    if (!/^[a-z0-9._-]{3,}$/.test(un)) { err.textContent = 'Username: 3 or more letters or numbers.'; return; }
    if (pw.length < 8) { err.textContent = 'Use at least 8 characters for the password.'; return; }
    if (pw !== f.p2.value) { err.textContent = 'The two passwords do not match.'; return; }
    if (weakPw(pw, { username: un })) { err.textContent = 'That password is too easy to guess.'; return; }
    btn.disabled = true; btn.textContent = 'Setting up… this can take a minute'; err.textContent = '';
    const mode = f.mode.value, admin = makeUser(un, f.name.value.trim(), 'Admin', pw);
    let data;
    if (mode === 'device') { data = JSON.parse(JSON.stringify(db)); data.users = [admin, ...(data.users || []).filter(u => !u.demo && u.username !== un)]; }
    else { seed(); if (mode === 'empty') { currentUser = admin; db.users = [admin]; startFresh({ users: true, oneWh: true }); currentUser = null; } data = db; data.users = [admin]; }
    data.settings.company = f.company.value.trim();
    (data.audit ||= []).push({ id: 'setup' + Date.now().toString(36), at: new Date().toISOString(), user: un, action: 'First-time setup', detail: mode, page: 'setup' });
    try {
      SYNC.key = f.key.value.trim(); const v = await sheetCall({ action: 'ping', key: SYNC.key });
      if (v.access !== 'office') throw Object.assign(new Error('That office key is not right. Copy it from the "Start here" tab of the spreadsheet.'), { status: 403 });
      if (v.ready) { showLogin('This sheet was already set up. Sign in.'); return; }
      await sheetCall({ action: 'save', key: SYNC.key, base: v.version, changes: data });
      db = data; SYNC.company = data.settings.company;
      await serverLogin(un, pw, false); startSession(currentUser, false, { pw }); toast('Your warehouse is ready.');
    } catch (x) { btn.disabled = false; btn.textContent = 'Set up and sign in'; err.textContent = x.status ? x.message : 'Cannot reach the Google Sheet. Check the internet and try again.'; }
  };
}

// ----- getting started list on the dashboard (Admin) -----
function gsSteps() {
  const s = db.settings, me = currentUser, staff = db.users.filter(u => u.active && !u.demo && u.username !== me.username).length;
  const emps = db.employees.filter(e => e.active !== false);
  const bk = serverAuth() ? !!ui.bk?.on : !!s.lastBackup;
  return [
    ['Choose your own password', !mustChangePw(me), '<button class="btn sm" data-act="pw-change">Change</button>'],
    ['Remove the demo data', !!s.ownData, '<button class="btn sm pri" data-act="fresh">Start fresh</button>'],
    ['Enter your company name, address and TIN', !!(s.company && s.tin && !/^000-000-000/.test(s.tin) && s.company !== 'Northport Trading & Distribution'), '<a class="btn sm" href="#setup">Settings</a>'],
    ['Import or add your items', !!(s.ownData && db.items.length), '<button class="btn sm" data-act="imp-x" data-k="items">Import</button>'],
    ['Add your customers and suppliers', !!(s.ownData && db.customers.length && db.suppliers.length), '<button class="btn sm" data-act="imp-x" data-k="customers">Import</button>'],
    ['Give your staff their own accounts', staff > 0, '<button class="btn sm" data-act="user-new">Add user</button>'],
    ['Add employees and set their time clock PINs', !!(s.ownData && emps.length && emps.every(e => e.pinHash && !e.pinDemo)), '<a class="btn sm" href="#attendance">Attendance</a>'],
    [serverAuth() ? 'Nightly backups of the Google Sheet' : 'Save a backup file', bk, serverAuth() ? '<a class="btn sm" href="#setup">Check</a>' : '<button class="btn sm" data-act="bk-dl">Save backup</button>'],
    ['Fill in the BIR details (business style, branch, invoice series)', !!(s.businessStyle && s.branch && s.series), '<a class="btn sm" href="#setup">Settings</a>']];
}
function gettingStarted() {
  if (!currentUser || currentUser.role !== 'Admin' || db.settings.setupDone) return '';
  if (serverAuth() && !ui.bk && !ui.bkAsked) { ui.bkAsked = 1; sheetCall({ action: 'backupInfo' }).then(r => { ui.bk = r; if (location.hash.slice(1) === 'dashboard' || !location.hash) render(); }).catch(() => { }); }
  const st = gsSteps(), done = st.filter(x => x[1]).length;
  if (done === st.length) return '';
  return `<div class="card" style="margin-bottom:14px"><div style="display:flex;align-items:center;gap:10px"><h3 style="margin:0">Getting started</h3><span class="small muted">${done} of ${st.length} done</span><button class="btn sm ghost" style="margin-left:auto" data-act="gs-hide">Hide</button></div>
    <div class="pbar"><i style="width:${Math.round(done / st.length * 100)}%"></i></div>
    <ol class="steps">${st.map(([t, ok, b], i) => `<li class="${ok ? 'done' : ''}"><span class="ck2">${ok ? '✓' : i + 1}</span><span class="grow">${t}</span>${ok ? '' : b}</li>`).join('')}</ol></div>`;
}

// ----- Google Sheet: backups and report tabs (Settings) -----
function sheetCard() {
  if (!serverAuth() || !SYNC.on) return '';
  if (!ui.bk && !ui.bkAsked) { ui.bkAsked = 1; sheetCall({ action: 'backupInfo' }).then(r => { ui.bk = r; if (location.hash.slice(1) === 'setup') render(); }).catch(() => { }); }
  const b = ui.bk;
  return `<div class="card"><h3>Google Sheet backups and reports</h3>
    ${!b ? '<p class="small muted">Checking…</p>' : `<p class="small" style="margin-top:0">${b.on ? `<span class="tag t-good">On</span> A copy of the spreadsheet and a backup file are saved every night at about 1 AM in the Drive folder <b>Warehouse backups</b>. The last ${b.keep} are kept.` : '<span class="tag t-warn">Off</span> Nightly backups are not switched on yet. In the spreadsheet, choose <b>Warehouse menu → Set up</b> once more (or run <b>setup</b> in Apps Script).'}</p>
      <p class="small muted">Last backup: ${b.last ? esc(b.last.replace(/(\d{2})(\d{2})$/, '$1:$2')) : 'none yet'}. To undo a mistake, open the folder, download the newest <b>warehouse-backup</b> file, and use Restore from file above.</p>
      <p class="small muted">The spreadsheet also has easy-to-read tabs, rebuilt every hour: <b>Report - Stock</b>, <b>Report - Receivables</b> and <b>Report - Sales by month</b>.</p>
      <div class="toolbar">${b.folder ? `<a class="btn" href="${esc(b.folder)}" target="_blank" rel="noopener">Open backups folder</a>` : ''}${b.sheet ? `<a class="btn" href="${esc(b.sheet)}" target="_blank" rel="noopener">Open the spreadsheet</a>` : ''}<button class="btn" data-act="gs-bk">Back up now</button><button class="btn" data-act="gs-rep">Refresh report tabs</button></div>`}
    ${db.settings.setupDone ? '<p class="small muted"><a href="#" data-act="gs-show">Show the Getting started list again</a></p>' : ''}</div>`;
}

// ----- payroll rates (Payroll > Rates) -----
const RATE_FIELDS = [['year', 'Rates for the year', 1], ['sssMin', 'SSS lowest monthly salary credit (₱)'], ['sssMax', 'SSS highest monthly salary credit (₱)'], ['sssStep', 'SSS salary credit step (₱)'], ['sssEE', 'SSS employee share (%)'], ['sssER', 'SSS employer share (%)'],
  ['ecLow', 'SSS EC, lower amount (₱)'], ['ecHigh', 'SSS EC, higher amount (₱)'], ['ecAt', 'SSS EC higher amount from salary credit (₱)'], ['philRate', 'PhilHealth premium, total (%)'], ['philFloor', 'PhilHealth salary floor (₱)'], ['philCeil', 'PhilHealth salary ceiling (₱)'],
  ['hdmfRate', 'Pag-IBIG rate, each side (%)'], ['hdmfMax', 'Pag-IBIG maximum fund salary (₱)']];
const ratesLine = () => { const R = RATES(); return `Uses the ${R.year} rates: SSS ${R.sssEE + R.sssER}% of the monthly salary credit (${R.sssEE}% employee, ${R.sssER}% employer, plus ₱${R.ecLow} or ₱${R.ecHigh} EC), PhilHealth ${R.philRate}% split equally, Pag-IBIG ${R.hdmfRate}% each on up to ${peso(R.hdmfMax)}.`; };
function payPageRates(tabs) {
  const R = RATES(), old = +todayISO().slice(0, 4) > R.year;
  return `${pageHead('Contribution rates', 'The rates used for SSS, PhilHealth and Pag-IBIG. Change them here when an agency publishes new ones.', canAct('rates-edit') ? '<button class="btn pri" data-act="rates-edit">Change rates</button>' : '')}
  ${tabs}${old ? `<div class="card warnbox" style="margin-bottom:14px">These are the ${R.year} rates. Check the ${todayISO().slice(0, 4)} circulars of SSS, PhilHealth and Pag-IBIG, then update them or confirm them with Change rates.</div>` : ''}
  <div class="card"><table><tbody>${RATE_FIELDS.map(([k, l]) => `<tr><td>${l}</td><td class="num"><b>${k === 'year' ? R[k] : qty(R[k])}</b></td></tr>`).join('')}
    <tr><td>BIR withholding tax</td><td class="num">TRAIN law table (since 2023)</td></tr></tbody></table>
  <p class="small muted">${ratesLine()} Checked November 2026: SSS 15% with salary credits from ₱5,000 to ₱35,000, PhilHealth 5% on ₱10,000 to ₱100,000, Pag-IBIG 2% on up to ₱10,000 (₱200 each side). These are the same as in 2025. Payrolls already posted keep the amounts they were posted with.</p></div>`;
}
function ratesForm() {
  const R = RATES();
  modal({ title: 'Change contribution rates', body: `<form id="rtf" class="form">${RATE_FIELDS.map(([k, l]) => `<label class="f"><span>${l}</span><input type="number" step="any" name="${k}" value="${R[k]}" required></label>`).join('')}</form>
    <p class="small muted">Copy the figures from the latest circulars. Only payrolls posted after saving use the new rates.</p>`,
    foot: `<button class="btn ghost" id="rtdef">Back to the built-in ${RATE_DEFAULTS.year} rates</button><button class="btn" data-act="close">Cancel</button><button class="btn pri" form="rtf">Save rates</button>`,
    mount: m => { $('#rtdef', m).onclick = () => { delete db.settings.payRates; closeModal(); commit('Built-in rates restored.'); };
      $('#rtf', m).onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const o = {}; for (const [k] of RATE_FIELDS) o[k] = +f[k];
        if (!(o.sssMax > o.sssMin && o.sssStep > 0 && o.philCeil > o.philFloor)) { toast('Check the figures: highest must be above lowest.'); return; }
        db.settings.payRates = o; closeModal(); commit(`Contribution rates for ${o.year} saved.`); }; } });
}
// next year's holidays: fixed dates copied, Holy Week and National Heroes Day worked out; the rest are announced later
function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`; }
function holNextYear() {
  const y = +(ui.yHol || todayISO().slice(0, 4)) + 1, Y = String(y), ea = easter(y);
  let heroes = `${Y}-08-31`; while (new Date(heroes + 'T00:00:00').getDay() !== 1) heroes = addDays(heroes, -1);
  const fixed = [['01-01', "New Year's Day", 'Regular'], ['04-09', 'Araw ng Kagitingan', 'Regular'], ['05-01', 'Labor Day', 'Regular'], ['06-12', 'Independence Day', 'Regular'], ['08-21', 'Ninoy Aquino Day', 'Special'],
    ['11-01', "All Saints' Day", 'Special'], ['11-02', "All Souls' Day", 'Special'], ['11-30', 'Bonifacio Day', 'Regular'], ['12-08', 'Feast of the Immaculate Conception', 'Special'], ['12-24', 'Christmas Eve', 'Special'],
    ['12-25', 'Christmas Day', 'Regular'], ['12-30', 'Rizal Day', 'Regular'], ['12-31', 'Last day of the year', 'Special']].map(([d, name, type]) => ({ date: `${Y}-${d}`, name, type }));
  const list = fixed.concat([{ date: addDays(ea, -3), name: 'Maundy Thursday', type: 'Regular' }, { date: addDays(ea, -2), name: 'Good Friday', type: 'Regular' }, { date: addDays(ea, -1), name: 'Black Saturday', type: 'Special' }, { date: heroes, name: 'National Heroes Day', type: 'Regular' }]);
  db.holidays = (db.holidays || []).filter(h => !h.date.startsWith(Y)).concat(list); ui.yHol = Y;
  commit(`${list.length} holidays added for ${Y}. Add Chinese New Year, Eid'l Fitr and Eid'l Adha when they are announced, and check the list against the official proclamation.`);
}
