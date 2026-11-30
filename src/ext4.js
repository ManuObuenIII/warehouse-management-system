// ===== Import from Excel / CSV, and backups =====
// ----- reading files -----
async function unzipEntries(buf, want) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf); let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('not a zip');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = {}, dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (!want(name)) continue;
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = u8.slice(start, start + csize);
    out[name] = method === 0 ? dec.decode(data) : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }
  return out;
}
async function readXlsx(buf) {
  const f = await unzipEntries(buf, n => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(n));
  const X = s => new DOMParser().parseFromString(s, 'application/xml'), T = (el, t) => [...el.getElementsByTagName(t)];
  const ss = f['xl/sharedStrings.xml'] ? T(X(f['xl/sharedStrings.xml']), 'si').map(si => T(si, 't').map(t => t.textContent).join('')) : [];
  let sheet = 'xl/worksheets/sheet1.xml';
  try { const wb = X(f['xl/workbook.xml']), first = T(wb, 'sheet')[0], rid = first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const rel = T(X(f['xl/_rels/workbook.xml.rels']), 'Relationship').find(r => r.getAttribute('Id') === rid); if (rel) sheet = 'xl/' + rel.getAttribute('Target').replace(/^\/?xl\//, ''); } catch (er) { }
  if (!f[sheet]) sheet = Object.keys(f).find(k => k.startsWith('xl/worksheets/'));
  const rows = [];
  T(X(f[sheet]), 'row').forEach(r => { const row = []; let auto = 0;
    T(r, 'c').forEach(c => { const ref = c.getAttribute('r'); let col = auto;
      if (ref) { col = 0; for (const ch of ref.replace(/\d+/g, '')) col = col * 26 + ch.charCodeAt(0) - 64; col--; }
      auto = col + 1; const t = c.getAttribute('t'), v = T(c, 'v')[0]?.textContent ?? '';
      row[col] = t === 's' ? ss[+v] ?? '' : t === 'inlineStr' ? T(c, 't').map(x => x.textContent).join('') : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : v; });
    rows[(+r.getAttribute('r') || rows.length + 1) - 1] = Array.from(row, x => x ?? ''); });
  return Array.from(rows, x => x || []);
}
function parseCSV(text) {
  text = text.replace(/^﻿/, ''); const first = text.split(/\r?\n/)[0] || '';
  const d = [',', '\t', ';'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"' && cell === '') q = true;
    else if (ch === d) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch; }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
async function readTable(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xls')) throw new Error('Old .xls files cannot be read. In Excel, use File → Save As → Excel Workbook (.xlsx) or CSV, then upload that.');
  if (name.endsWith('.xlsx') || name.endsWith('.xlsm')) { if (!('DecompressionStream' in window)) throw new Error('This browser cannot open Excel files. Save the sheet as CSV and upload that.'); return readXlsx(await file.arrayBuffer()); }
  return parseCSV(await file.text());
}

// ----- what each column can mean -----
const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const IMP = {
  items: { label: 'Items', key: 'code', cols: [
    ['code', 'Code', 'code itemcode sku itemno productcode'], ['name', 'Name', 'name itemname productname'], ['short', 'Short name', 'short shortname'], ['brand', 'Brand', 'brand'],
    ['desc', 'Category', 'description category desc group'], ['type', 'Item type', 'itemtype type'], ['unit', 'Unit', 'unit uom'], ['packs', 'Packs', 'packs'], ['pcs', 'Pcs', 'pcs pieces'],
    ['cost', 'Cost price', 'costprice cost unitcost'], ['cos', 'Cost of sales', 'costofsales cos'], ['price', 'Unit price', 'unitprice price sellingprice srp'],
    ['d0', 'Disc1', 'disc1 discount1 disc'], ['d1', 'Disc2', 'disc2 discount2'], ['d2', 'Disc3', 'disc3 discount3'], ['d3', 'Disc4', 'disc4 discount4'], ['d4', 'Disc5', 'disc5 discount5'],
    ['reorder', 'Re-order point', 'reorderpt reorderpoint reorder reorderlevel'], ['active', 'Active', 'active'], ['lockPrice', 'Lock price', 'lockprice'], ['nonloc', 'Non-loc', 'nonloc'],
    ['comment', 'Comment', 'comment comments remarks notes'], ['supplier', 'Supplier code', 'supplier suppliercode vendor'], ['bin', 'Bin location', 'bin binlocation location'],
    ['barcode', 'Barcode', 'barcode ean upc ean13'], ['lotTracked', 'Track lots', 'lottracked tracklots trackexpiry'], ['onHand', 'Opening qty', 'onhand qty quantity stock begbal beginningbalance openingqty']] },
  customers: { label: 'Customers', key: 'code', cols: [
    ['code', 'Code', 'code customercode custcode'], ['name', 'Name', 'name customername customer'], ['address', 'Address', 'address'], ['destination', 'Destination', 'destination area route'],
    ['terms', 'Terms', 'terms paymentterms'], ['limit', 'Credit limit', 'creditlimit limit'], ['rep', 'Sales rep code', 'rep salesrep salesman agent'], ['tin', 'TIN', 'tin'], ['contact', 'Contact', 'contact contactperson'], ['phone', 'Phone', 'phone tel mobile']] },
  suppliers: { label: 'Suppliers', key: 'code', cols: [
    ['code', 'Code', 'code suppliercode'], ['name', 'Name', 'name suppliername supplier'], ['country', 'Country', 'country'], ['currency', 'Currency', 'currency curr'], ['terms', 'Terms', 'terms'],
    ['lead', 'Lead time (days)', 'leadtime lead leaddays'], ['contact', 'Contact', 'contact contactperson'], ['email', 'Email', 'email']] },
  employees: { label: 'Employees', key: 'code', cols: [
    ['code', 'Code', 'code employeecode empno employeeno idno'], ['name', 'Name', 'name employeename employee'], ['role', 'Role', 'role position job'], ['rateType', 'Pay basis', 'paybasis ratetype basis'],
    ['rate', 'Rate', 'rate dailyrate monthlyrate salary'], ['shiftIn', 'Shift start', 'shiftin shiftstart timein'], ['shiftOut', 'Shift end', 'shiftout shiftend timeout'], ['leave', 'Leave days per year', 'leave leavecredits leavedays sil']] }
};
const NUMF = new Set(['packs', 'pcs', 'cost', 'cos', 'price', 'd0', 'd1', 'd2', 'd3', 'd4', 'reorder', 'onHand', 'limit', 'lead', 'rate', 'leave']), BOOLF = new Set(['active', 'lockPrice', 'nonloc', 'lotTracked']);
const toNum = v => { const n = parseFloat(String(v).replace(/[₱$,\s%]/g, '')); return isFinite(n) ? n : 0; };
const toBool = v => /^(1|-1|y|yes|true|x|✓|t)$/i.test(String(v).trim());
const toTime = v => { v = String(v).trim(); if (/^\d*\.\d+$/.test(v)) { const m = Math.round(+v * 1440); return hhmm(m); } const m = v.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?/i); if (!m) return ''; let h = +m[1]; if (m[3]) { h = h % 12 + (/pm/i.test(m[3]) ? 12 : 0); } return String(h).padStart(2, '0') + ':' + m[2]; };
function mapHeaders(kind, hdr) {
  const used = new Set();
  return hdr.map(h => { const n = norm(h); if (!n) return ''; const c = IMP[kind].cols.find(([f, , al]) => !used.has(f) && (al.split(' ').includes(n) || norm(f) === n)); if (c) { used.add(c[0]); return c[0]; } return ''; });
}
function planImport(kind, rows, map, opt) {
  const K = IMP[kind], list = db[kind], out = { add: [], upd: [], skip: [], warn: new Set() };
  const seen = new Set();
  rows.forEach((r, idx) => {
    if (!r.some(x => String(x).trim())) return;
    const o = {}; map.forEach((f, i) => { if (f && r[i] !== undefined && String(r[i]).trim() !== '') o[f] = String(r[i]).trim(); });
    const line = idx + 2;
    if (!o.code) { out.skip.push(`Row ${line}: no code`); return; }
    o.code = o.code.toUpperCase();
    if (seen.has(o.code)) { out.skip.push(`Row ${line}: code ${o.code} appears twice in the file`); return; } seen.add(o.code);
    const ex = list.find(x => String(x[K.key]).toUpperCase() === o.code);
    if (!ex && !o.name) { out.skip.push(`Row ${line}: ${o.code} has no name`); return; }
    if (ex && !opt.update) { out.skip.push(`Row ${line}: ${o.code} already exists`); return; }
    (ex ? out.upd : out.add).push({ o, ex, line });
  });
  return out;
}
function applyImport(kind, plan, opt) {
  const date = opt.date || todayISO(); let stockSet = 0;
  const ensure = (arr, code, mk) => { if (code && !db[arr].some(x => x.code === code)) db[arr].push(mk(code)); };
  [...plan.add, ...plan.upd].forEach(({ o, ex }) => {
    const v = {}; for (const [k, val] of Object.entries(o)) v[k] = NUMF.has(k) ? toNum(val) : BOOLF.has(k) ? toBool(val) : val;
    if (kind === 'items') {
      if (v.unit) { v.unit = v.unit.toUpperCase(); ensure('units', v.unit, c => ({ code: c, name: c[0] + c.slice(1).toLowerCase() })); }
      const disc = ex ? ex.disc.slice() : [0, 0, 0, 0, 0]; [0, 1, 2, 3, 4].forEach(n => { if ('d' + n in v) disc[n] = v['d' + n]; delete v['d' + n]; });
      const oh = v.onHand; delete v.onHand;
      if (v.supplier) v.supplier = v.supplier.toUpperCase();
      if (v.barcode && db.items.some(x => x.barcode === v.barcode && x.code !== o.code)) delete v.barcode;
      const it = ex || { code: o.code, name: '', short: '', brand: '', desc: 'General', type: 'Saleable Items', unit: 'PC', packs: 1, pcs: 1, cost: 0, cos: 0, price: 0, reorder: 0, active: true, lockPrice: false, nonloc: false,
        comment: '', supplier: db.suppliers[0]?.code || '', bin: '', img: '', onHand: 0, stock: {}, lots: [], lotTracked: false };
      Object.assign(it, v, { disc }); if (!it.short) it.short = it.name.slice(0, 28); if (!ex && !('cos' in v)) it.cos = it.cost; if (!it.barcode) it.barcode = ean13(it.code);
      if (!ex) db.items.push(it);
      if (oh > 0 && it.onHand === 0) { move(date, it.code, 'Opening', 'Opening balance (import)', oh, it.cost, { wh: defWh(), lot: it.lotTracked ? 'BEG-BAL' : '', exp: '' }); stockSet++; }
    } else if (kind === 'customers') {
      if (v.terms) ensure('terms', v.terms.toUpperCase(), c => ({ code: c, name: c, days: toNum(c) || 30 })), v.terms = v.terms.toUpperCase();
      if (v.destination) ensure('destinations', v.destination.toUpperCase(), c => ({ code: c, name: o.destination, km: 0 })), v.destination = v.destination.toUpperCase();
      if (v.rep) v.rep = v.rep.toUpperCase();
      if (ex) Object.assign(ex, v); else db.customers.push({ address: '', destination: db.destinations[0]?.code || '', terms: 'N30', limit: 0, rep: '', pay: 0, ...v });
    } else if (kind === 'suppliers') {
      if (v.currency) v.currency = v.currency.toUpperCase();
      if (ex) Object.assign(ex, v); else db.suppliers.push({ country: '', currency: 'USD', terms: 'N30', lead: 30, contact: '', email: '', ...v });
    } else if (kind === 'employees') {
      if (v.rateType) v.rateType = /^m/i.test(v.rateType) ? 'Monthly' : 'Daily';
      ['shiftIn', 'shiftOut'].forEach(k => { if (k in v) v[k] = toTime(o[k]) || undefined; if (!v[k]) delete v[k]; });
      if (ex) Object.assign(ex, v); else { const e = { role: 'Warehouse', rateType: 'Daily', rate: 695, shiftIn: '08:00', shiftOut: '17:00', leave: 5, ...v }; setPin(e, '1234'); db.employees.push(e); }
    }
  });
  if (kind === 'items') db.items.sort((a, b) => a.code.localeCompare(b.code));
  return stockSet;
}
function clearDemo() {
  ['pos', 'rrs', 'sos', 'drs', 'invoices', 'returns', 'receipts', 'moves', 'transfers', 'apPays', 'creditApps', 'attendance', 'payrolls'].forEach(k => db[k] = []);
  db.items = []; db.customers = []; db.suppliers = []; db.employees = []; db.seq = {};
  for (const k of Object.keys(photos)) delete photos[k]; if (photoDB) idbDo('readwrite', s => s.clear()).catch(() => { });
  db.settings.ownData = true;
}
function importTemplate(kind) {
  const K = IMP[kind], ex = { items: ['ITEM001', 'Sample item 500ml', '', 'Brand', 'Beverages', 'Saleable Items', 'BTL', 1, 1, 25, 25, 32, 0, 0, 0, 0, 0, 50, 'Y', 'N', 'N', '', 'OSK', 'A-01-1', '', 'N', 120],
    customers: ['C001', 'Sample Store', '123 Rizal Ave., Manila', 'MNL', 'N30', 100000, 'E06', '000-000-000-000', 'Juan Dela Cruz', '0917 000 0000'],
    suppliers: ['S001', 'Sample Supplier Co.', 'China', 'USD', 'N30', 30, 'Ms. Li', 'sales@example.com'], employees: ['E10', 'Juan Dela Cruz', 'Driver', 'Daily', 695, '06:00', '15:00', 5] }[kind];
  const q = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v;
  return '﻿' + [K.cols.map(c => c[1]), ex].map(r => r.map(q).join(',')).join('\n');
}
function importForm(kind = 'items') {
  let rows = null, map = [], fname = '';
  const st = { kind, update: true, clear: false, date: todayISO() };
  const body = () => {
    const K = IMP[st.kind];
    let prev = '';
    if (rows) {
      const plan = planImport(st.kind, rows.slice(1), map, st), mapped = map.filter(Boolean);
      const miss = ['code', 'name'].filter(f => !mapped.includes(f));
      prev = `<div class="card" style="margin-top:12px;padding:12px"><b>${esc(fname)}</b> · ${rows.length - 1} rows
        <p class="small" style="margin:8px 0">Columns found: ${map.map((f, i) => f ? `<span class="tag t-good" title="${esc(rows[0][i])}">${esc(K.cols.find(c => c[0] === f)[1])}</span>` : '').join(' ')}
        ${map.some((f, i) => !f && String(rows[0][i] || '').trim()) ? `<br><span class="muted">Ignored: ${map.map((f, i) => !f && String(rows[0][i] || '').trim() ? esc(rows[0][i]) : '').filter(Boolean).join(', ')}</span>` : ''}</p>
        ${miss.length ? `<p class="down" style="margin:6px 0">The file needs a ${miss.join(' and a ')} column. Rename the header in the first row and upload again.</p>` : `
        <div class="grid kpis" style="margin:10px 0"><div class="card kpi"><div class="l">New</div><div class="v">${plan.add.length}</div></div><div class="card kpi"><div class="l">Updated</div><div class="v">${plan.upd.length}</div></div><div class="card kpi"><div class="l">Skipped</div><div class="v">${plan.skip.length}</div></div></div>
        ${plan.skip.length ? `<details><summary class="small muted" style="cursor:pointer">Why rows were skipped</summary><ul class="small">${plan.skip.slice(0, 40).map(s => `<li>${esc(s)}</li>`).join('')}</ul></details>` : ''}
        <div class="scroll" style="margin-top:8px"><table class="rep"><thead><tr>${map.map((f, i) => f ? `<th>${esc(K.cols.find(c => c[0] === f)[1])}</th>` : '').join('')}</tr></thead><tbody>${rows.slice(1, 6).map(r => `<tr>${map.map((f, i) => f ? `<td>${esc(r[i] ?? '')}</td>` : '').join('')}</tr>`).join('')}</tbody></table></div>`}</div>`;
    }
    return `<form id="imf"><div class="form">
      <label class="f"><span>What are you importing?</span><select name="kind">${Object.entries(IMP).map(([k, v]) => `<option value="${k}" ${k === st.kind ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
      <label class="f"><span>File (.xlsx or .csv)</span><input type="file" name="file" accept=".xlsx,.xlsm,.csv,.txt,.tsv,.xls"></label>
      <label class="ck wide"><input type="checkbox" name="update" ${st.update ? 'checked' : ''}> Update records that already have the same code</label>
      ${st.kind === 'items' ? `<label class="f"><span>Opening stock date (for the Opening qty column)</span><input type="date" name="date" value="${st.date}"></label><span></span>` : ''}
      ${db.settings.ownData ? '' : `<label class="ck wide"><input type="checkbox" name="clear" ${st.clear ? 'checked' : ''}> Remove all demo data first (keeps users, settings, chart of accounts, units, terms, trucks and warehouses)</label>`}
    </div>
    <p class="small muted" style="margin:10px 0 0">The first row must be the column headers. Names from your old system such as Code, Name, Description, ItemType, Packs, Pcs, CostPrice, UnitPrice, Disc1–5 and ReorderPt are recognised. <a href="#" id="imtpl">Download a template for ${K.label.toLowerCase()}</a></p>
    ${prev}</form>`;
  };
  const m = modal({ title: 'Import from Excel or CSV', body: body(), foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" id="imgo" disabled>Import</button>` }), b = $('.body', m);
  const redraw = () => { b.innerHTML = body(); wire(); const ok = rows && map.includes('code') && map.includes('name'); $('#imgo', m).disabled = !ok; };
  const wire = () => { $('#imtpl', b).onclick = e => { e.preventDefault(); saveFile(`${st.kind}-template.csv`, importTemplate(st.kind)); }; };
  b.addEventListener('change', async e => { const t = e.target;
    if (t.name === 'kind') { st.kind = t.value; if (rows) map = mapHeaders(st.kind, rows[0]); redraw(); }
    else if (t.name === 'update' || t.name === 'clear') { st[t.name] = t.checked; redraw(); }
    else if (t.name === 'date') st.date = t.value;
    else if (t.name === 'file' && t.files[0]) { const f = t.files[0];
      try { const r = await readTable(f); const h = r.findIndex(x => x.filter(c => String(c).trim()).length >= 2); if (h < 0) throw new Error('The file looks empty.');
        rows = r.slice(h); fname = f.name; map = mapHeaders(st.kind, rows[0]);
        const guess = Object.keys(IMP).map(k => [k, mapHeaders(k, rows[0]).filter(Boolean).length]).sort((a, c) => c[1] - a[1])[0];
        if (map.filter(Boolean).length < 2 && guess[1] >= 2) { st.kind = guess[0]; map = mapHeaders(st.kind, rows[0]); }
        redraw(); } catch (er) { toast(er.message || 'Could not read that file.'); } } });
  wire();
  $('#imgo', m).onclick = () => {
    const go = () => { if (st.clear) clearDemo(); const plan = planImport(st.kind, rows.slice(1), map, st); const n = applyImport(st.kind, plan, st); closeModal();
      commit(`${IMP[st.kind].label}: ${plan.add.length} added, ${plan.upd.length} updated${n ? `, opening stock set for ${n}` : ''}${plan.skip.length ? `, ${plan.skip.length} skipped` : ''}.`); };
    st.clear ? confirmBox('Remove all demo transactions, items, customers, suppliers and employees, then import?', go) : go();
  };
}

// ----- backups -----
let bkDB = null, bkT = null;
function bkOpen() { return bkDB ? Promise.resolve(bkDB) : new Promise(res => { try { const r = indexedDB.open('wms-backups', 1); r.onupgradeneeded = () => r.result.createObjectStore('snaps', { keyPath: 'day' }); r.onsuccess = () => res(bkDB = r.result); r.onerror = () => res(null); } catch (e) { res(null); } }); }
function bkDo(mode, fn) { return bkOpen().then(d => d && new Promise((res, rej) => { const tx = d.transaction('snaps', mode); const r = fn(tx.objectStore('snaps')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); })); }
async function snapshot() {
  try { const day = todayISO(); await bkDo('readwrite', s => s.put({ day, at: new Date().toISOString(), by: currentUser?.username || '', size: 0, data: JSON.stringify(db) }));
    const all = (await bkDo('readonly', s => s.getAllKeys())) || []; const old = all.sort().slice(0, Math.max(0, all.length - 14)); if (old.length) await bkDo('readwrite', s => old.forEach(k => s.delete(k))); } catch (e) { }
}
const scheduleSnap = () => { clearTimeout(bkT); bkT = setTimeout(snapshot, 20000); };
async function snapList() { try { return ((await bkDo('readonly', s => s.getAll())) || []).map(x => ({ day: x.day, at: x.at, by: x.by, size: x.data.length })).sort((a, b) => b.day.localeCompare(a.day)); } catch (e) { return []; } }
function backupJSON() { return JSON.stringify({ ...db, photos: { ...photos } }); }
async function downloadBackup() { db.settings.lastBackup = todayISO(); save(); await saveFile(`warehouse-backup_${todayISO()}.json`, backupJSON()); render(); }
async function restoreData(d) {
  if (!d || !d.items || !d.invoices) throw new Error('bad');
  const ph = d.photos || {}; delete d.photos; const me = currentUser?.username;
  db = d; migrate(); ensureUsers(); currentUser = db.users.find(u => u.username === me && u.active) || null;
  for (const k of Object.keys(photos)) delete photos[k]; if (photoDB) await idbDo('readwrite', s => s.clear());
  for (const [k, v] of Object.entries(ph)) if (item(k)) await setPhoto(k, v, true);
  save(); closeModal(); if (!currentUser) { logout(); return; } commit('Backup restored.');
}
function backupDue() { const l = db.settings.lastBackup; return !l || daysBetween(l, todayISO()) >= 7; }
function backupBanner() {
  if (!canAct('export') || !backupDue()) return '';
  const l = db.settings.lastBackup;
  return `<div class="card warnbox bkbar" style="margin-bottom:14px"><span>${l ? `Your last backup file was saved ${daysBetween(l, todayISO())} days ago.` : 'You have not saved a backup file yet.'} Everything lives in this browser, so keep a copy on a USB drive or Google Drive every week.</span><button class="btn sm pri" data-act="bk-dl">Save backup now</button></div>`;
}
function backupCard() {
  const l = db.settings.lastBackup;
  setTimeout(async () => { const box = $('#snaps'); if (!box) return; const s = await snapList();
    box.innerHTML = s.length ? table([{ h: 'Day', v: x => fdate(x.day) }, { h: 'Saved', v: x => new Date(x.at).toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' }) }, { h: 'Size', num: 1, v: x => (x.size / 1024).toFixed(0) + ' KB' },
      { h: '', v: x => `<button class="btn sm" data-act="bk-snap" data-d="${x.day}">Restore</button>` }], s, { cls: '' }) : '<p class="small muted">No automatic copies yet. One is made a few seconds after each change.</p>'; applyPerms?.(box); }, 0);
  return `<div class="card"><h3>Backups</h3>
    <p class="small muted" style="margin-top:0">${l ? `Last backup file saved ${fdate(l)}.` : 'No backup file saved yet.'} Save a file at least once a week and keep it off this computer. A file holds everything, photos included, and can be restored on any computer.</p>
    <div class="toolbar"><button class="btn pri" data-act="bk-dl">Save backup file</button><button class="btn" data-act="bk-file">Restore from file</button><input type="file" id="bkfile" accept=".json,application/json" hidden><button class="btn ghost" data-act="import">Paste a backup</button></div>
    <h3 style="margin-top:16px">Automatic copies in this browser</h3><p class="small muted" style="margin-top:0">The last 14 days are kept automatically. Use them to undo a mistake, such as a wrong import. They do not protect you if this browser's data is cleared, so still save a file.</p>
    <div id="snaps"><p class="small muted">Loading…</p></div></div>`;
}
