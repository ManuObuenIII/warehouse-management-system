// ===== Master files and settings =====
const MASTERS = {
  items: { label: 'Items' }, pricelist: { label: 'Price list' },
  customers: { label: 'Customers', key: 'code', fields: [['code', 'Code'], ['name', 'Name'], ['address', 'Address'], ['destination', 'Destination', 'sel', () => db.destinations], ['terms', 'Terms', 'sel', () => db.terms], ['limit', 'Credit limit', 'num'], ['rep', 'Sales rep', 'sel', () => db.employees.filter(e => e.role === 'Sales')], ['tin', 'TIN'], ['style', 'Business style']] },
  suppliers: { label: 'Suppliers', key: 'code', fields: [['code', 'Code'], ['name', 'Name'], ['country', 'Country'], ['currency', 'Currency', 'sel', () => db.currencies], ['terms', 'Terms', 'sel', () => db.terms], ['lead', 'Lead time (days)', 'num'], ['contact', 'Contact'], ['email', 'Email']] },
  currencies: { label: 'Foreign exchange', key: 'code', fields: [['code', 'Code'], ['name', 'Name'], ['rate', 'PHP per 1 unit', 'num']] },
  destinations: { label: 'Destinations', key: 'code', fields: [['code', 'Code'], ['name', 'Name'], ['region', 'Region'], ['km', 'Distance (km)', 'num']] },
  trucks: { label: 'Trucks', key: 'plate', fields: [['plate', 'Plate no.'], ['type', 'Type'], ['capacity', 'Capacity (kg)', 'num'], ['status', 'Status', 'list', ['Available', 'Under maintenance', 'Retired']]] },
  employees: { label: 'Employees', key: 'code', fields: [['code', 'Code'], ['name', 'Name'], ['role', 'Role', 'list', ['Driver', 'Helper', 'Sales', 'Warehouse', 'Collector', 'Accounting', 'Manager']], ['rateType', 'Pay basis', 'list', ['Daily', 'Monthly']], ['rate', 'Rate (₱ per day or month)', 'num'], ['shiftIn', 'Shift start', 'time'], ['shiftOut', 'Shift end', 'time'], ['leave', 'Leave days per year', 'num']] },
  terms: { label: 'Terms', key: 'code', fields: [['code', 'Code'], ['name', 'Name'], ['days', 'Days', 'num']] },
  units: { label: 'Units', key: 'code', fields: [['code', 'Code'], ['name', 'Name']] },
  accounts: { label: 'Chart of accounts', key: 'code', fields: [['code', 'Account code'], ['name', 'Account name'], ['type', 'Type', 'list', ['Asset', 'Liability', 'Equity', 'Income', 'Expense']]] }
};
function fieldView(f, row) { const [k, , t, src] = f; const v = row[k]; if (t === 'num') return k === 'rate' ? fx(v) : k === 'limit' ? peso(v) : qty(v); if (t === 'sel') { const o = src().find(x => (x.code ?? x.plate) === v); return esc(o ? o.name : v); } return esc(v); }
function pageMasters() {
  const t = ui.tab, M = MASTERS[t];
  let content;
  if (t === 'items') {
    const rows = db.items.filter(i => match('mi', `${i.code} ${i.name} ${i.desc}`));
    content = listTools('mi') + table([{ h: 'Active', v: i => i.active ? '✓' : '' }, { h: 'Code', v: i => `<b>${esc(i.code)}</b>` }, { h: 'Name', v: i => esc(i.name) }, { h: 'Description', v: i => esc(i.desc) }, { h: 'Item type', v: i => esc(i.type) },
      { h: 'Packs', num: 1, v: i => qty(i.packs) }, { h: 'Pcs', num: 1, v: i => qty(i.pcs) }, { h: 'Cost price', num: 1, v: i => peso(i.cost) }, { h: 'Unit price', num: 1, v: i => peso(i.price) }, { h: 'Cost of sales', num: 1, v: i => peso(i.cos) },
      { h: 'Unit', v: i => esc(i.unit) }, { h: 'Disc 1–5', v: i => i.disc.join('/') }, { h: 'Re-order pt', num: 1, v: i => qty(i.reorder) }, { h: 'Lock', v: i => i.lockPrice ? '✓' : '' }], rows, { click: i => 'item:' + i.code });
  } else if (t === 'pricelist') {
    const rows = db.items.filter(i => i.active && match('pl', `${i.code} ${i.name} ${i.desc}`));
    content = listTools('pl') + table([{ h: 'Code', v: i => `<b>${esc(i.code)}</b>` }, { h: 'Name', v: i => esc(i.name) }, { h: 'Unit', v: i => esc(i.unit) }, { h: 'Unit price', num: 1, v: i => peso(i.price) }, { h: 'Discounts', v: i => discLabel(i.disc) || '—' },
      { h: 'Net price', num: 1, v: i => `<b>${peso(netPrice(i.price, i.disc))}</b>` }, { h: 'Cost', num: 1, v: i => peso(i.cost) }, { h: 'Margin', num: 1, v: i => { const n = netPrice(i.price, i.disc); const m = n ? (n - i.cost) / n * 100 : 0; return `<span class="${m < 10 ? 'down' : ''}">${m.toFixed(1)}%</span>`; } },
      { h: 'Locked', v: i => i.lockPrice ? 'Yes' : '' }], rows, { click: i => 'item:' + i.code }) + '<p class="small muted">Margins under 10% are flagged. Click a row to change the price or discounts.</p>';
  } else {
    content = table([...M.fields.map(f => ({ h: f[1], num: f[2] === 'num', v: r => fieldView(f, r) })), { h: '', v: r => `<button class="btn sm" data-act="m-edit" data-k="${esc(r[M.key])}">Edit</button>` }], db[t]);
    if (t === 'currencies') content += `<p class="small muted">New purchase orders start from these rates; each PO keeps its own rate for landed cost. Demo rates, not live market rates.</p>`;
  }
  return `${pageHead('Master files', 'The reference lists every document draws from.', `${canAct('imp-x') ? `<button class="btn" data-act="imp-x" data-k="${IMP[t] ? t : 'items'}">Import from Excel</button>` : ''}` + (t === 'items' ? '<button class="btn pri" data-act="item-new">New item</button>' : t === 'pricelist' ? '' : `<button class="btn pri" data-act="m-new">Add ${esc(M.label.toLowerCase())}</button>`))}
  <div class="tabs" role="tablist">${Object.entries(MASTERS).map(([k, v]) => `<button role="tab" class="${k === t ? 'on' : ''}" data-tab="${k}">${v.label}</button>`).join('')}</div><div class="card">${content}</div>`;
}
function masterForm(keyVal) {
  const t = ui.tab, M = MASTERS[t], row = keyVal ? db[t].find(r => String(r[M.key]) === keyVal) : {};
  modal({ title: `${keyVal ? 'Edit' : 'Add'} ${esc(M.label.toLowerCase())}`, narrow: true, body: `<form id="mf" class="form">${M.fields.map(([k, l, ty, src]) => `<label class="f"><span>${l}</span>${ty === 'sel' ? `<select name="${k}">${opts(src(), row[k], src()[0]?.plate ? 'plate' : 'code')}</select>`
    : ty === 'list' ? `<select name="${k}">${src.map(o => `<option ${o === row[k] ? 'selected' : ''}>${o}</option>`).join('')}</select>` : `<input name="${k}" ${ty === 'num' ? 'type="number" step="any"' : ty === 'time' ? 'type="time"' : ''} value="${esc(row[k] ?? '')}" ${k === M.key && keyVal ? 'readonly' : 'required'}>`}</label>`).join('')}</form>`,
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="mf">Save</button>`,
    mount: m => $('#mf', m).onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); M.fields.forEach(([k, , ty]) => { if (ty === 'num') d[k] = +d[k] || 0; });
      if (!keyVal && db[t].some(r => String(r[M.key]) === d[M.key])) { toast('That code is already used.'); return; }
      if (keyVal) Object.assign(row, d); else db[t].push(t === 'customers' ? { ...d, pay: 0 } : d); closeModal(); commit('Saved.'); } });
}
function pageSettings() {
  const s = db.settings; let size = 0; try { size = JSON.stringify(db).length; } catch (e) { }
  return `${pageHead('Settings and data', 'Company details, VAT, and your data.')}
  <div class="grid half"><div class="card"><h3>Company</h3><form id="setf" class="form">
    <label class="f wide"><span>Company name</span><input name="company" value="${esc(s.company)}"></label><label class="f wide"><span>Address</span><input name="address" value="${esc(s.address)}"></label>
    <label class="f"><span>TIN</span><input name="tin" value="${esc(s.tin)}"></label><label class="f"><span>VAT rate %</span><input type="number" step="any" name="vat" value="${s.vat * 100}"></label>
    <label class="ck wide"><input type="checkbox" name="vatInclusive" ${s.vatInclusive ? 'checked' : ''}> Prices already include VAT</label>
    <label class="f"><span>Business style</span><input name="businessStyle" value="${esc(s.businessStyle || '')}" placeholder="e.g. Wholesale of medical supplies"></label><label class="f"><span>Branch code</span><input name="branch" value="${esc(s.branch || '')}" placeholder="00000"></label>
    <label class="f"><span>VAT registration</span><select name="vatReg">${['VAT', 'Non-VAT'].map(o => `<option ${(s.vatReg || 'VAT') === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label><label class="f"><span>Invoice series</span><input name="series" value="${esc(s.series || '')}" placeholder="SI-000001 to SI-999999"></label>
    <label class="f"><span>BIR CAS acknowledgement / PTU no.</span><input name="ptu" value="${esc(s.ptu || '')}" placeholder="Leave blank until BIR issues it"></label><label class="f"><span>Date issued</span><input type="date" name="ptuDate" value="${esc(s.ptuDate || '')}"></label>
    <div class="wide"><button class="btn pri">Save settings</button></div></form></div>
  ${usersCard()}${sheetCard()}${backupCard()}${canAct('sync-off') ? syncCard() : ''}<div class="card"><h3>Your data</h3><p class="small muted" style="margin-top:0">${serverAuth() && SYNC.on ? 'Saved in your Google Sheet' : 'Saved in this browser'} (${(size / 1024).toFixed(0)} KB).${db.settings.ownData ? '' : ' <b>You are looking at demo data.</b>'}</p>
    <div class="toolbar">${db.settings.ownData ? '' : '<button class="btn pri" data-act="fresh">Start fresh (remove demo data)</button>'}<button class="btn ${db.settings.ownData ? 'pri' : ''}" data-act="imp-x" data-k="items">Import from Excel or CSV</button></div>
    <p class="small muted">${db.settings.ownData ? '' : 'Start fresh removes the demo items, customers, orders and other records and keeps your settings. '}Import brings in items, customers, suppliers or employees from your old system.</p>
    <details><summary class="small muted" style="cursor:pointer">More</summary><div class="toolbar" style="margin-top:8px">${db.settings.ownData ? '<button class="btn" data-act="fresh">Start fresh again (removes everything)</button>' : ''}<button class="btn ghost" data-act="reset">Load the demo data (to practise)</button>${db.settings.setupDone ? '<button class="btn ghost" data-act="gs-show">Show the Getting started list</button>' : ''}</div></details></div></div>`;
}
function exportBox() {
  const txt = JSON.stringify({ ...db, photos: { ...photos } });
  modal({ title: 'Backup', body: `<p class="muted" style="margin-top:0">Copy this text and keep it in a file.</p><textarea id="bk" style="height:260px;font-family:monospace;font-size:12px" readonly>${esc(txt)}</textarea>`,
    foot: `<button class="btn" data-act="close">Close</button><button class="btn" id="dlb">Download file</button><button class="btn pri" id="cpy">Copy</button>`,
    mount: m => { $('#dlb', m).onclick = () => saveFile(`warehouse-backup_${todayISO()}.json`, txt); $('#cpy', m).onclick = async () => { try { await navigator.clipboard.writeText(txt); toast('Backup copied.'); } catch (e) { $('#bk', m).select(); toast('Select all and copy the text manually.'); } }; } });
}
function importBox() {
  modal({ title: 'Restore from backup', body: `<p class="muted" style="margin-top:0">Paste a backup. This replaces all current data in this browser.</p><textarea id="ib" style="height:240px;font-family:monospace;font-size:12px"></textarea>`,
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" id="ibgo">Restore</button>`,
    mount: m => $('#ibgo', m).onclick = async () => { try { const d = JSON.parse($('#ib', m).value); if (!d.items || !d.invoices) throw 0; const ph = d.photos || {}; delete d.photos; const me = currentUser.username; db = d; ensureUsers(); currentUser = db.users.find(u => u.username === me && u.active) || null; for (const k of Object.keys(photos)) delete photos[k]; if (photoDB) await idbDo('readwrite', s => s.clear()); for (const [k, v] of Object.entries(ph)) if (item(k)) await setPhoto(k, v, true); closeModal(); if (!currentUser) { logout(); return; } commit('Backup restored.'); } catch (e) { toast('That is not a valid backup.'); } } });
}
