// ===== v6: credit control, pick lists, proof of delivery, import bills, supplier returns, stock counts, analysis, BIR fields, audit trail =====
const exVat = x => db.settings.vatInclusive ? x / (1 + db.settings.vat) : x;
const withVat = x => db.settings.vatInclusive ? x : x * (1 + db.settings.vat);
const csvQ = v => /[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : (v ?? '');
const toCSV = rows => '﻿' + rows.map(r => r.map(csvQ).join(',')).join('\n');

// ----- audit trail -----
function audit(action, detail = '') {
  if (!db) return; (db.audit ||= []).push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at: new Date().toISOString(), user: currentUser?.username || '', action, detail: String(detail).slice(0, 300), page: (location.hash || '').slice(1, 40) });
  if (db.audit.length > 6000) db.audit.splice(0, db.audit.length - 6000);
}
function pageAudit() {
  const list = (db.audit || []).filter(a => (!ui.f.aud || a.user === ui.f.aud) && match('aud', `${a.user} ${a.action} ${a.detail} ${a.page}`)).slice().reverse();
  return `${pageHead('Audit trail', 'Every change, sign-in, print and import, with who did it and when. Entries cannot be edited or deleted.', `<button class="btn" data-act="aud-csv">Download</button>`)}
  <div class="toolbar">${listTools('aud')}<select data-fs="aud" style="width:auto" aria-label="User"><option value="">Everyone</option>${db.users.map(u => `<option value="${esc(u.username)}" ${ui.f.aud === u.username ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></div>
  <div class="card">${table([{ h: 'When', v: a => `<span style="white-space:nowrap">${new Date(a.at).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}</span>` }, { h: 'User', v: a => esc(userName(a.user) || a.user || '—') },
    { h: 'Action', v: a => `<b>${esc(a.action)}</b>` }, { h: 'Detail', v: a => esc(a.detail) }, { h: 'Screen', v: a => `<span class="small muted">${esc(a.page)}</span>` }], list.slice(0, 500), { empty: 'Nothing recorded yet.' })}
  ${list.length > 500 ? `<p class="small muted">Showing the latest 500 of ${list.length}. Download for the full list.</p>` : ''}
  <p class="small muted">The last 6,000 entries are kept in this browser. With the shared online version, the server keeps the full history.</p></div>`;
}
const audCSV = () => toCSV([['When', 'User', 'Action', 'Detail', 'Screen'], ...(db.audit || []).map(a => [a.at, a.user, a.action, a.detail, a.page])]);

// ----- credit control -----
function creditCheck(code, extra = 0) {
  const c = cust(code), openSO = sum(db.sos.filter(s => s.customer === code && ['Open', 'Partially delivered', 'Credit hold'].includes(soStatus(s))), s => s.lines.reduce((a, l, i) => a + (l.qty - soDelivered(s, i)) * netPrice(l.price, l.disc), 0));
  const unbilled = sum(db.drs.filter(d => d.customer === code && d.status !== 'Cancelled' && !d.invoice), d => sum(d.lines, l => l.qty * netPrice(l.price, l.disc)));
  const bal = custBal(code), overdue = sum(db.invoices.filter(i => i.customer === code && invStatus(i) === 'Overdue'), invBal);
  const exposure = r2(bal + withVat(openSO + unbilled) + extra);
  return { limit: +c.limit || 0, bal, open: r2(withVat(openSO + unbilled)), overdue: r2(overdue), exposure, over: (+c.limit || 0) > 0 && exposure > c.limit + 0.01 };
}
const creditMsg = k => [k.over ? `over the ${peso(k.limit)} credit limit by ${peso(k.exposure - k.limit)}` : '', k.overdue > 0.009 ? `${peso(k.overdue)} overdue` : ''].filter(Boolean).join(' and ');
function creditBanner(code) { if (!code) return ''; const k = creditCheck(code); const m = creditMsg(k);
  return `<div class="small ${m ? 'warnbox card' : 'muted'}" style="margin:8px 0;${m ? 'padding:8px 12px' : ''}">Credit: balance ${peso(k.bal)} · open orders ${peso(k.open)} · limit ${k.limit ? peso(k.limit) : 'none'}${m ? ` · <b>${esc(m)}</b>` : ''}</div>`; }

// ----- pick list -----
function pickList(no) {
  const d = db.drs.find(x => x.no === no), c = cust(d.customer);
  const rows = d.lines.map(l => ({ l, it: item(l.item) })).sort((a, b) => String(a.it?.bin || 'zz').localeCompare(String(b.it?.bin || 'zz')));
  audit('Printed pick list', no);
  modal({ title: `Pick list ${esc(no)}`, body: `<div class="doc"><div class="hd"><div><h3 style="margin:0">PICK LIST</h3><div class="small muted">${esc(whName(d.wh || defWh()))}</div></div>
    <div class="small" style="text-align:right">${esc(no)} · SO ${esc(d.so)}<br>${esc(c.name)}<br>Truck ${esc(d.truck)} · Driver ${esc(emp(d.driver)?.name || '')}<br>Load ${fdate(d.date)}</div></div>
    <table class="pick"><thead><tr><th>Bin</th><th>Item</th><th>Lot / expiry</th><th class="num">Qty</th><th>Unit</th><th>Picked</th></tr></thead><tbody>${rows.map(({ l, it }) => `<tr><td><b>${esc(it?.bin || '—')}</b></td><td>${esc(l.item)}<div class="small muted">${esc(it?.name)}</div></td>
      <td class="small">${(l.lots || []).length ? l.lots.map(k => `${esc(k.lot)}${k.exp ? ' · exp ' + fdate(k.exp) : ''} (${qty(k.qty)})`).join('<br>') : '—'}</td><td class="num"><b>${qty(l.qty)}</b></td><td>${esc(it?.unit)}</td><td><span class="cbox"></span></td></tr>`).join('')}</tbody></table>
    <p class="small" style="margin-top:22px">Picked by: ____________________ &nbsp; Checked by: ____________________ &nbsp; Loaded by: ____________________</p></div>`,
    foot: '<button class="btn pri" data-act="print">Print</button>' });
}

// ----- proof of delivery -----
async function putBlob(key, url) { if (photoDB) { try { await idbDo('readwrite', s => s.put(url, key)); } catch (e) { } } photos[key] = url; if (typeof syncPhoto === 'function') syncPhoto(key, url); }
function shrinkImage(file, max = 1000) {
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onerror = rej; fr.onload = () => { const im = new Image(); im.onerror = rej; im.onload = () => {
    const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .72)); }; im.src = fr.result; }; fr.readAsDataURL(file); });
}
function sigPad(cv) {
  const ctx = cv.getContext('2d'); let down = false, any = false; const fit = () => { const r = cv.getBoundingClientRect(); cv.width = r.width * 2; cv.height = r.height * 2; ctx.scale(2, 2); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#111'; };
  fit(); const pt = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.onpointerdown = e => { down = true; any = true; cv.setPointerCapture(e.pointerId); const [x, y] = pt(e); ctx.beginPath(); ctx.moveTo(x, y); };
  cv.onpointermove = e => { if (!down) return; const [x, y] = pt(e); ctx.lineTo(x, y); ctx.stroke(); };
  cv.onpointerup = cv.onpointercancel = () => { down = false; };
  return { clear: () => { ctx.clearRect(0, 0, cv.width, cv.height); any = false; }, empty: () => !any, data: () => cv.toDataURL('image/png') };
}
function drDoneForm(no) {
  let photo = '';
  modal({ title: `Delivered ${esc(no)}`, narrow: true, body: `<form id="ddf" class="form"><label class="f"><span>Date delivered</span><input type="date" name="date" value="${todayISO()}"></label><label class="f"><span>Received by</span><input name="by" required placeholder="Name of the person who received"></label>
    <div class="wide"><div class="small muted" style="margin-bottom:4px">Customer signature</div><canvas id="sigc" class="sigpad"></canvas><button type="button" class="btn sm ghost" id="sigclr" style="margin-top:4px">Clear signature</button></div>
    <label class="f wide"><span>Photo of the signed DR or the delivered goods</span><input type="file" id="podin" accept="image/*" capture="environment"></label><div id="podprev" class="wide"></div>
    <label class="ck wide"><input type="checkbox" name="bill" checked> Create the sales invoice now</label></form>`,
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="ddf">Confirm delivery</button>`,
    mount: m => { const pad = sigPad($('#sigc', m)); $('#sigclr', m).onclick = () => pad.clear();
      $('#podin', m).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { photo = await shrinkImage(f); $('#podprev', m).innerHTML = `<img src="${photo}" alt="Delivery photo" class="podimg">`; } catch (er) { toast('That file is not a photo.'); } };
      $('#ddf', m).onsubmit = async e => { e.preventDefault(); const f = e.target;
        const dr = setDR(no, 'Delivered', f.date.value, f.by.value);
        dr.pod = { by: who(), at: new Date().toISOString(), sig: !pad.empty(), photo: !!photo };
        if (!pad.empty()) await putBlob('sig:' + no, pad.data()); if (photo) await putBlob('pod:' + no, photo);
        let msg = `${no} delivered${dr.pod.sig || dr.pod.photo ? ' with proof of delivery' : ''}.`;
        if (f.bill.checked) { const inv = createInvoice(no, f.date.value); if (inv) msg += ` Invoice ${inv.no} created.`; } closeModal(); commit(msg); }; } });
}
const podView = d => d.pod ? `<div class="podbox"><h3 style="margin:0 0 6px">Proof of delivery</h3><p class="small muted" style="margin:0 0 8px">Received by ${esc(d.received_by)} on ${fdate(d.delivered)} · recorded by ${esc(userName(d.pod.by))} ${new Date(d.pod.at).toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })}</p>
  <div class="podgrid">${photos['sig:' + d.no] ? `<img src="${photos['sig:' + d.no]}" alt="Signature" class="podsig">` : d.pod.sig ? '<span class="small muted">Signature saved on another device</span>' : ''}${photos['pod:' + d.no] ? `<img src="${photos['pod:' + d.no]}" alt="Delivery photo" class="podimg">` : d.pod.photo ? '<span class="small muted">Photo saved on another device</span>' : ''}</div></div>` : '';

// ----- import bills (actual freight, brokerage, duties, import VAT) -----
const BILLT = { freight: 'Freight', insurance: 'Insurance', duty: 'Customs duty', brokerage: 'Brokerage & arrastre', other: 'Other', ivat: 'Import VAT (BOC)' };
function poCharges(po) { const ch = { ...(po.charges || {}) }; const b = po.bills || []; Object.keys(ch).forEach(k => { const x = b.filter(y => y.type === k); if (x.length) ch[k] = r2(sum(x, y => y.amount)); }); return ch; }
function poAccrued(po) { return r2(sum(db.rrs.filter(r => r.po === po.no), r => sum(r.lines, l => { const pl = po.lines.find(x => x.item === l.item); return l.qty * (l.landed - pl.fc * po.rate); }))); }
function billForm(no) {
  const po = db.pos.find(p => p.no === no);
  modal({ title: `Import bill for ${esc(no)}`, narrow: true, body: `<form id="ibf" class="form">
    <label class="f"><span>Bill date</span><input type="date" name="date" value="${todayISO()}" required></label><label class="f"><span>Type</span><select name="type">${Object.entries(BILLT).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
    <label class="f wide"><span>Paid to</span><input name="payee" required placeholder="Forwarder, broker, Bureau of Customs…"></label>
    <label class="f"><span>Amount before VAT (₱)</span><input type="number" step="any" name="amount" required></label><label class="f"><span>VAT on the bill (₱)</span><input type="number" step="any" name="vat" value="0"></label>
    <label class="f"><span>Paid by</span><select name="method"><option>Bank transfer</option><option>Check</option><option>Cash</option></select></label><label class="f"><span>Reference / OR no.</span><input name="ref"></label></form>
    <p class="small muted">Once a type has a bill, its actual amount replaces the estimate on the PO for anything received afterwards. Import VAT paid to Customs is input VAT, not a cost. For a broker's or forwarder's bill with 12% VAT, enter the VAT separately.</p>`,
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="ibf">Save bill</button>`,
    mount: m => { const f = $('#ibf', m); f.type.onchange = () => { if (f.type.value === 'ivat') f.vat.value = 0; };
      f.amount.oninput = () => { if (['brokerage', 'freight'].includes(f.type.value) && /^\d/.test(f.amount.value) && !f.vat.dataset.touched) f.vat.value = r2(+f.amount.value * .12); }; f.vat.oninput = () => f.vat.dataset.touched = 1;
      f.onsubmit = e => { e.preventDefault(); const b = { no: nextNo('IB'), user: who(), at: new Date().toISOString(), date: f.date.value, type: f.type.value, payee: f.payee.value.trim(), amount: +f.amount.value, vat: f.type.value === 'ivat' ? 0 : +f.vat.value || 0, method: f.method.value, ref: f.ref.value.trim() };
        (po.bills ||= []).push(b); closeModal(); commit(`${b.no} recorded for ${po.no}.`); openDoc('po:' + no); }; } });
}
function closeCosts(no) {
  const po = db.pos.find(p => p.no === no), billed = r2(sum((po.bills || []).filter(b => b.type !== 'ivat'), b => b.amount)), acc = poAccrued(po), v = r2(acc - billed);
  confirmBox(`Close import costs for ${po.no}? Charges counted in stock: ${peso(acc)}. Bills recorded: ${peso(billed)}. The ${peso(Math.abs(v))} difference goes to freight-in ${v >= 0 ? 'as a saving' : 'as extra cost'}.`, () => { po.costsClosed = { date: todayISO(), by: who(), variance: v }; closeModal(); commit(`${po.no} import costs closed.`); openDoc('po:' + no); });
}
function poBillsBlock(p) {
  const b = p.bills || [], est = p.charges || {}, act = poCharges(p), status = poStatus(p);
  return `<h3 style="margin:16px 0 6px">Import bills</h3>
  <div class="scroll"><table class="rep"><thead><tr><th>Charge</th><th class="num">Estimate</th><th class="num">Actual bills</th><th class="num">Difference</th></tr></thead><tbody>${Object.keys(est).map(k => { const x = b.filter(y => y.type === k); const a = sum(x, y => y.amount);
    return `<tr><td>${BILLT[k]}</td><td class="num">${peso(est[k])}</td><td class="num">${x.length ? peso(a) : '<span class="muted">—</span>'}</td><td class="num ${x.length && a > est[k] ? 'down' : ''}">${x.length ? (a - est[k] < 0 ? '−' : '+') + peso(Math.abs(a - est[k])) : ''}</td></tr>`; }).join('')}</tbody></table></div>
  ${b.length ? `<div class="small" style="margin-top:6px">${b.map(x => `${esc(x.no)} · ${fdate(x.date)} · ${BILLT[x.type]} · ${esc(x.payee)} · ${peso(x.amount)}${x.vat ? ` + VAT ${peso(x.vat)}` : ''}${x.ref ? ` · ${esc(x.ref)}` : ''}`).join('<br>')}</div>` : '<p class="small muted" style="margin:6px 0 0">No bills yet. Costs use the estimates.</p>'}
  ${p.costsClosed ? `<p class="small" style="margin:6px 0 0">${tag('Closed')} ${fdate(p.costsClosed.date)} by ${esc(userName(p.costsClosed.by))}, difference ${peso(p.costsClosed.variance)} to freight-in.</p>` : ''}
  <div class="toolbar noprint" style="margin-top:8px">${!p.costsClosed && status !== 'Cancelled' && status !== 'Draft' ? `<button class="btn sm" data-act="ib-new" data-no="${esc(p.no)}">Record a bill</button>` : ''}${!p.costsClosed && status === 'Received' && b.length ? `<button class="btn sm" data-act="po-close" data-no="${esc(p.no)}">Close import costs</button>` : ''}</div>`;
}

// ----- supplier returns (debit memos) -----
function supReturned(rrNo, item) { return sum((db.supReturns || []).filter(s => s.rr === rrNo), s => sum(s.lines.filter(l => l.item === item), l => l.qty)); }
function createSupReturn(d) {
  const rr = db.rrs.find(r => r.no === d.rr), po = db.pos.find(p => p.no === rr.po), wh = rr.wh || defWh();
  const lines = rr.lines.map((l, i) => { const it = item(l.item), q = Math.min(+d.qtys[i] || 0, l.qty - supReturned(rr.no, l.item), Math.max(stockAt(it, wh), 0)); return q > 0 ? { item: l.item, qty: q, lot: l.lot || '', fc: po.lines.find(x => x.item === l.item).fc, cost: it.cost, landed: l.landed } : null; }).filter(Boolean);
  if (!lines.length) return null;
  const s = { no: nextNo('DM'), user: who(), at: new Date().toISOString(), date: d.date, rr: rr.no, po: po.no, supplier: po.supplier, wh, reason: d.reason, lines, fc: r2(sum(lines, l => l.qty * l.fc)) };
  (db.supReturns ||= []).push(s); lines.forEach(l => move(d.date, l.item, 'Supplier return', s.no, -l.qty, l.cost, { wh, lot: item(l.item).lotTracked ? l.lot : '' }));
  return s;
}
function supRetForm(rrNo) {
  const rr = db.rrs.find(r => r.no === rrNo), wh = rr.wh || defWh();
  modal({ title: `Return to supplier from ${esc(rrNo)}`, body: `<form id="srf"><div class="form"><label class="f"><span>Date</span><input type="date" name="date" value="${todayISO()}"></label><label class="f wide"><span>Reason</span><input name="reason" required placeholder="e.g. damaged on arrival, wrong item, expired"></label></div>
    <div class="scroll" style="margin-top:10px"><table class="lines"><thead><tr><th>Item</th><th class="num">Received</th><th class="num">Already returned</th><th class="num">In stock</th><th class="num">Return qty</th></tr></thead><tbody>
    ${rr.lines.map((l, i) => `<tr><td>${esc(l.item)}<div class="small muted">${esc(item(l.item)?.name)}${l.lot ? ' · lot ' + esc(l.lot) : ''}</div></td><td class="num">${qty(l.qty)}</td><td class="num">${qty(supReturned(rrNo, l.item))}</td><td class="num">${qty(stockAt(item(l.item), wh))}</td>
      <td><input type="number" min="0" step="any" name="q${i}" style="width:90px"></td></tr>`).join('')}</tbody></table></div>
    <p class="small muted">The goods leave stock at current cost. The supplier balance goes down by the foreign-currency value, and the share of import charges is expensed.</p></form>`,
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="srf">Post debit memo</button>`,
    mount: m => $('#srf', m).onsubmit = e => { e.preventDefault(); const f = e.target; const s = createSupReturn({ rr: rrNo, date: f.date.value, reason: f.reason.value, qtys: rr.lines.map((l, i) => f['q' + i].value) });
      if (!s) { toast('Enter a quantity to return.'); return; } closeModal(); commit(`${s.no} posted. ${supp(s.supplier)?.name} owes you ${fx(s.fc, 2)} ${db.pos.find(p => p.no === s.po).currency}.`); } });
}
function docDM(no) {
  const s = db.supReturns.find(x => x.no === no), po = db.pos.find(p => p.no === s.po);
  modal({ title: `Debit memo ${esc(no)}`, body: `<div class="doc">${byLine(s)}<div class="hd"><div><b>${esc(supp(s.supplier)?.name)}</b><div class="small muted">Return of goods from <a href="#" data-doc="rr:${esc(s.rr)}">${esc(s.rr)}</a> · PO <a href="#" data-doc="po:${esc(s.po)}">${esc(s.po)}</a></div></div>
    <div class="small" style="text-align:right">${fdate(s.date)}<br>${esc(whName(s.wh))}</div></div><p><b>Reason:</b> ${esc(s.reason)}</p>
    ${table([{ h: 'Item', v: l => `${esc(l.item)}<div class="small muted">${esc(item(l.item)?.name)}</div>` }, { h: 'Qty', num: 1, v: l => qty(l.qty) }, { h: `Price (${esc(po.currency)})`, num: 1, v: l => fx(l.fc, 4) }, { h: `Amount (${esc(po.currency)})`, num: 1, v: l => fx(l.qty * l.fc, 2) }], s.lines, { cls: 'stack' })}
    <div class="totals" style="margin-top:10px"><div class="g"><span>Credit due from supplier</span><span>${esc(po.currency)} ${fx(s.fc, 2)}</span></div></div></div>`, foot: '<button class="btn" data-act="print">Print</button>' });
}

// ----- stock counts with a scanner -----
function pageCounts() {
  const open = (db.counts || []).find(c => c.no === ui.countNo && c.status === 'Open');
  if (open) return countScreen(open);
  const list = (db.counts || []).slice().reverse();
  return `${pageHead('Stock counts', 'Count a warehouse with a barcode scanner or a phone camera, then post the differences as adjustments.', `<button class="btn pri" data-act="cnt-new">Start a count</button>`)}
  <div class="card">${table([{ h: 'Count', v: c => `<b>${esc(c.no)}</b>` }, { h: 'Date', v: c => fdate(c.date) }, { h: 'Warehouse', v: c => esc(whName(c.wh)) }, { h: 'Scope', v: c => esc(c.cat || 'All items') }, { h: 'Items counted', num: 1, v: c => Object.keys(c.lines).length },
    { h: 'Status', v: c => tag(c.status === 'Open' ? 'Open' : 'Posted') }, { h: 'Variance at cost', num: 1, v: c => c.status === 'Posted' ? peso(c.varV || 0) : '' }, { h: '', v: c => c.status === 'Open' ? `<button class="btn sm pri" data-act="cnt-open" data-no="${esc(c.no)}">Continue</button>` : '' }], list, { empty: 'No counts yet. Start one to check your shelves against the system.' })}</div>`;
}
function countScope(c) { return db.items.filter(i => i.active && (!c.cat || i.desc === c.cat) || c.lines[i.code] !== undefined).sort((a, b) => String(a.bin || 'zz').localeCompare(String(b.bin || 'zz')) || a.code.localeCompare(b.code)); }
function countScreen(c) {
  const items = countScope(c), show = ui.cntShow || 'all', W = c.wh;
  const rows = items.filter(i => show === 'all' || (show === 'counted' ? c.lines[i.code] !== undefined : c.lines[i.code] === undefined));
  const done = items.filter(i => c.lines[i.code] !== undefined), varV = sum(done, i => (c.lines[i.code] - stockAt(i, W)) * i.cost);
  return `${pageHead(`Count ${esc(c.no)}`, `${esc(whName(W))} · ${esc(c.cat || 'All items')} · started ${fdate(c.date)} by ${esc(userName(c.user))}`, `<button class="btn" data-act="cnt-close">Back to list</button><button class="btn pri" data-act="cnt-post" data-no="${esc(c.no)}">Post count</button>`)}
  <div class="card cntbar"><input id="cntin" placeholder="Scan a barcode or type an item code, then Enter" autocomplete="off" inputmode="text" autofocus><input id="cntstep" type="number" value="${ui.cntStep || 1}" min="1" title="Qty per scan" style="width:90px"><button class="btn" data-act="cnt-cam">${icon('scan')}Camera</button></div>
  <p class="small muted" id="cntmsg" style="margin:6px 0 12px">${esc(ui.cntMsg || 'Each scan adds the qty on the right. You can also type the counted qty straight into the table.')}</p>
  <div class="grid kpis" style="margin-bottom:12px"><div class="card kpi"><div class="l">Counted</div><div class="v">${done.length} / ${items.length}</div><div class="d">items</div></div><div class="card kpi"><div class="l">Variance so far</div><div class="v ${varV < 0 ? 'down' : ''}">${peso(varV)}</div><div class="d">at cost</div></div></div>
  <div class="toolbar">${[['all', 'All'], ['todo', 'Not counted'], ['counted', 'Counted']].map(([k, l]) => `<button class="btn sm ${show === k ? 'pri' : ''}" data-act="cnt-show" data-a="${k}">${l}</button>`).join('')}<label class="ck"><input type="checkbox" data-ui="cntBlind" ${ui.cntBlind ? 'checked' : ''}> Hide system qty (blind count)</label></div>
  <div class="card">${table([{ h: 'Bin', v: i => `<b>${esc(i.bin || '—')}</b>` }, { h: 'Item', v: i => `${esc(i.code)}<div class="small muted">${esc(i.name)}</div>` }, ...(ui.cntBlind ? [] : [{ h: 'System', num: 1, v: i => qty(stockAt(i, W)) }]),
    { h: 'Counted', num: 1, v: i => `<input type="number" min="0" step="any" class="cntq ${i.code === ui.cntLast ? 'flash' : ''}" data-cnt="${esc(i.code)}" value="${c.lines[i.code] ?? ''}" style="width:96px">` },
    ...(ui.cntBlind ? [] : [{ h: 'Difference', num: 1, v: i => { if (c.lines[i.code] === undefined) return ''; const d = r2(c.lines[i.code] - stockAt(i, W)); return d ? `<span class="${d < 0 ? 'down' : 'up'}">${d > 0 ? '+' : ''}${qty(d)}</span>` : '✓'; } }])], rows, { empty: 'Nothing here.' })}</div>`;
}
function cntAdd(code) {
  const c = db.counts.find(x => x.no === ui.countNo), it = byBarcode(code) || item(String(code).trim().toUpperCase());
  if (!it) { ui.cntMsg = `No item matches “${code}”.`; render(); $('#cntin')?.focus(); return; }
  const step = +($('#cntstep')?.value) || 1; ui.cntStep = step; c.lines[it.code] = r2((c.lines[it.code] || 0) + step); ui.cntLast = it.code;
  ui.cntMsg = `${it.name}: ${qty(c.lines[it.code])} counted.`; save(); render(); setTimeout(() => $('#cntin')?.focus(), 0);
}
function cntNew() {
  const cats = [...new Set(db.items.map(i => i.desc))].sort();
  modal({ title: 'Start a stock count', narrow: true, body: `<form id="cnf" class="form"><label class="f"><span>Warehouse</span><select name="wh">${whOpts(defWh())}</select></label><label class="f"><span>Items</span><select name="cat"><option value="">All items</option>${cats.map(c => `<option>${esc(c)}</option>`).join('')}</select></label></form>
    <p class="small muted">Count during a quiet time. Deliveries and receipts made while counting change the system qty.</p>`, foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="cnf">Start</button>`,
    mount: m => $('#cnf', m).onsubmit = e => { e.preventDefault(); const f = e.target; const c = { no: nextNo('SC'), user: who(), at: new Date().toISOString(), date: todayISO(), wh: f.wh.value, cat: f.cat.value, status: 'Open', lines: {} };
      (db.counts ||= []).push(c); ui.countNo = c.no; ui.cntMsg = ''; closeModal(); commit(`${c.no} started.`); setTimeout(() => $('#cntin')?.focus(), 50); } });
}
function cntPost(no) {
  const c = db.counts.find(x => x.no === no), codes = Object.keys(c.lines); if (!codes.length) { toast('Nothing counted yet.'); return; }
  const diffs = codes.map(k => ({ it: item(k), d: r2(c.lines[k] - stockAt(item(k), c.wh)) })).filter(x => x.it && x.d), v = sum(diffs, x => x.d * x.it.cost);
  confirmBox(`Post ${c.no}? ${diffs.length} item${diffs.length === 1 ? '' : 's'} differ, ${peso(v)} at cost. Items you did not count stay as they are.`, () => {
    diffs.forEach(x => adjustStock(x.it.code, todayISO(), c.lines[x.it.code], `Count ${c.no}`, c.wh)); Object.assign(c, { status: 'Posted', posted: todayISO(), postedBy: who(), varV: r2(v), diffs: diffs.length });
    ui.countNo = null; closeModal(); commit(`${c.no} posted. ${diffs.length} adjustment${diffs.length === 1 ? '' : 's'}.`); });
}
document.addEventListener('keydown', e => { if (e.target.id === 'cntin' && e.key === 'Enter') { e.preventDefault(); const v = e.target.value.trim(); e.target.value = ''; if (v) cntAdd(v); } });
document.addEventListener('change', e => { const t = e.target; if (t.dataset?.cnt && !t.closest('.modal')) { const c = db.counts.find(x => x.no === ui.countNo); if (!c) return; if (t.value === '') delete c.lines[t.dataset.cnt]; else c.lines[t.dataset.cnt] = +t.value; ui.cntLast = t.dataset.cnt; save(); render(); } });

// ----- sales and profit analysis -----
function salesLines(from, to) {
  const out = [];
  db.invoices.filter(i => !i.void && i.date >= from && i.date <= to).forEach(i => { const so = db.sos.find(s => s.no === i.so); i.lines.forEach(l => out.push({ date: i.date, cust: i.customer, rep: so?.rep || cust(i.customer)?.rep || '', item: l.item, qty: l.qty, rev: exVat(l.qty * netPrice(l.price, l.disc)), cost: l.qty * l.cost })); });
  db.returns.filter(r => r.date >= from && r.date <= to).forEach(r => { const i = db.invoices.find(x => x.no === r.invoice), so = i && db.sos.find(s => s.no === i.so); r.lines.forEach(l => out.push({ date: r.date, cust: r.customer, rep: so?.rep || cust(r.customer)?.rep || '', item: l.item, qty: -l.qty, rev: -exVat(l.qty * netPrice(l.price, l.disc)), cost: -l.qty * l.cost })); });
  return out;
}
function groupBy(lines, key) { const g = {}; lines.forEach(l => { const k = l[key], o = g[k] ||= { k, qty: 0, rev: 0, cost: 0, n: new Set() }; o.qty += l.qty; o.rev += l.rev; o.cost += l.cost; o.n.add(l.cust); }); return Object.values(g).map(o => ({ ...o, gp: o.rev - o.cost, gm: o.rev ? (o.rev - o.cost) / o.rev * 100 : 0, custs: o.n.size })).sort((a, b) => b.rev - a.rev); }
function slowStock() {
  const T = todayISO(), last = {}, sold90 = {};
  db.invoices.filter(i => !i.void).forEach(i => i.lines.forEach(l => { if (!last[l.item] || i.date > last[l.item]) last[l.item] = i.date; if (daysBetween(i.date, T) <= 90) sold90[l.item] = (sold90[l.item] || 0) + l.qty; }));
  return db.items.filter(i => i.active && i.onHand > 0).map(i => { const ls = last[i.code], days = ls ? daysBetween(ls, T) : null, s90 = sold90[i.code] || 0, cover = s90 ? i.onHand / (s90 / 3) : Infinity;
    const flag = days === null || days > 180 ? 'Dead stock' : days > 90 ? 'Slow moving' : cover > 6 ? 'Overstocked' : ''; return { i, ls, days, s90, cover, value: i.onHand * i.cost, flag }; }).sort((a, b) => b.value - a.value);
}
function pageAnalysis() {
  const T = todayISO(); ui.an ||= { from: addDays(T, -89), to: T, tab: 'cust', all: false }; const a = ui.an;
  const L = salesLines(a.from, a.to), tot = { rev: sum(L, l => l.rev), cost: sum(L, l => l.cost) };
  const tabs = [['cust', 'Customers'], ['item', 'Items'], ['rep', 'Sales reps'], ['slow', 'Slow-moving stock']];
  let body = '';
  if (a.tab === 'cust') { const g = groupBy(L, 'cust');
    body = table([{ h: 'Customer', v: x => `<a href="#" data-doc="soa:${esc(x.k)}">${esc(cust(x.k)?.name || x.k)}</a>` }, { h: 'Sales', num: 1, v: x => peso(x.rev) }, { h: 'Cost', num: 1, v: x => peso(x.cost) }, { h: 'Gross profit', num: 1, v: x => `<b>${peso(x.gp)}</b>` },
      { h: 'Margin', num: 1, v: x => `<span class="${x.gm < 10 ? 'down' : ''}">${x.gm.toFixed(1)}%</span>` }, { h: 'Share', num: 1, v: x => tot.rev ? (x.rev / tot.rev * 100).toFixed(1) + '%' : '' }, { h: 'Balance', num: 1, v: x => peso(custBal(x.k)) }], g); }
  else if (a.tab === 'item') { const g = groupBy(L, 'item');
    body = table([{ h: 'Item', v: x => `<a href="#item-${esc(x.k)}">${esc(item(x.k)?.short || x.k)}</a><div class="small muted">${esc(x.k)} · ${esc(item(x.k)?.desc || '')}</div>` }, { h: 'Qty sold', num: 1, v: x => qty(x.qty) }, { h: 'Sales', num: 1, v: x => peso(x.rev) }, { h: 'Gross profit', num: 1, v: x => `<b>${peso(x.gp)}</b>` },
      { h: 'Margin', num: 1, v: x => `<span class="${x.gm < 10 ? 'down' : ''}">${x.gm.toFixed(1)}%</span>` }, { h: 'Customers', num: 1, v: x => x.custs }], g); }
  else if (a.tab === 'rep') { const g = groupBy(L, 'rep');
    const coll = r => sum(db.receipts.filter(o => !o.void && o.date >= a.from && o.date <= a.to && cust(o.customer)?.rep === r), o => o.amount), od = r => sum(db.invoices.filter(i => cust(i.customer)?.rep === r && invStatus(i) === 'Overdue'), invBal);
    body = table([{ h: 'Sales rep', v: x => `<b>${esc(emp(x.k)?.name || x.k || 'No rep')}</b>` }, { h: 'Customers', num: 1, v: x => x.custs }, { h: 'Sales', num: 1, v: x => peso(x.rev) }, { h: 'Gross profit', num: 1, v: x => peso(x.gp) }, { h: 'Margin', num: 1, v: x => x.gm.toFixed(1) + '%' },
      { h: 'Collected', num: 1, v: x => peso(coll(x.k)) }, { h: 'Overdue in their accounts', num: 1, v: x => { const v = od(x.k); return v ? `<span class="down">${peso(v)}</span>` : '—'; } }], g); }
  else { const s = slowStock(), rows = a.all ? s : s.filter(x => x.flag);
    body = `<div class="toolbar"><label class="ck"><input type="checkbox" data-an="all" ${a.all ? 'checked' : ''}> Show all items with stock</label><span class="small muted">Tied up in flagged stock: <b>${peso(sum(s.filter(x => x.flag), x => x.value))}</b> at cost</span></div>` +
      table([{ h: 'Item', v: x => `<a href="#item-${esc(x.i.code)}">${esc(x.i.short || x.i.name)}</a><div class="small muted">${esc(x.i.code)}</div>` }, { h: 'On hand', num: 1, v: x => `${qty(x.i.onHand)} ${esc(x.i.unit)}` }, { h: 'Value at cost', num: 1, v: x => peso(x.value) },
        { h: 'Last sold', v: x => x.ls ? `${fdate(x.ls)}<div class="small muted">${x.days} days ago</div>` : '<span class="muted">Never</span>' }, { h: 'Sold, 90 days', num: 1, v: x => qty(x.s90) }, { h: 'Months of stock', num: 1, v: x => x.cover === Infinity ? '∞' : x.cover.toFixed(1) },
        { h: '', v: x => x.flag ? `<span class="tag ${x.flag === 'Dead stock' ? 't-bad' : 't-warn'}">${x.flag}</span>` : '' }], rows, { empty: 'No slow-moving stock. Everything sold in the last 90 days and has under 6 months of cover.' }) +
      '<p class="small muted">Dead stock: no sale in 180 days. Slow moving: no sale in 90 days. Overstocked: more than 6 months of stock at the last 90 days\' pace. Consider promos, bundles or returns to the supplier.</p>'; }
  return `${pageHead('Sales and profit', 'Profit by customer, item and sales rep, and stock that is not moving. Sales are net of VAT and returns.', `<button class="btn" data-act="an-csv">Download</button><button class="btn" data-act="print">Print</button>`)}
  ${a.tab !== 'slow' ? `<div class="card noprint" style="margin-bottom:14px"><div class="form"><label class="f"><span>From</span><input type="date" data-an="from" value="${a.from}"></label><label class="f"><span>To</span><input type="date" data-an="to" value="${a.to}"></label></div>
    <div class="toolbar" style="margin:10px 0 0">${[['Last 30 days', addDays(T, -29), T], ['Last 90 days', addDays(T, -89), T], ['This month', monthKey(T) + '-01', T], ['This year', T.slice(0, 4) + '-01-01', T]].map(([l, f, t]) => `<button class="btn sm ${a.from === f && a.to === t ? 'pri' : ''}" data-act="an-range" data-a="${f}" data-b="${t}">${l}</button>`).join('')}</div></div>
  <div class="grid kpis" style="margin-bottom:14px"><div class="card kpi"><div class="l">Sales</div><div class="v">${pesoK(tot.rev)}</div></div><div class="card kpi"><div class="l">Gross profit</div><div class="v">${pesoK(tot.rev - tot.cost)}</div><div class="d">${tot.rev ? ((tot.rev - tot.cost) / tot.rev * 100).toFixed(1) : 0}% margin</div></div></div>` : ''}
  <div class="tabs" style="margin:0 0 12px">${tabs.map(([k, l]) => `<button class="${a.tab === k ? 'on' : ''}" data-act="an-tab" data-a="${k}">${l}</button>`).join('')}</div>
  <div class="card">${body}</div>`;
}
function anCSV() { const a = ui.an, L = salesLines(a.from, a.to);
  if (a.tab === 'slow') return toCSV([['Item code', 'Item', 'On hand', 'Unit', 'Value at cost', 'Last sold', 'Days since', 'Sold 90 days', 'Months of stock', 'Flag'], ...slowStock().map(x => [x.i.code, x.i.name, x.i.onHand, x.i.unit, r2(x.value), x.ls || '', x.days ?? '', x.s90, x.cover === Infinity ? '' : r2(x.cover), x.flag])]);
  const key = { cust: 'cust', item: 'item', rep: 'rep' }[a.tab], nm = k => a.tab === 'cust' ? cust(k)?.name : a.tab === 'item' ? item(k)?.name : emp(k)?.name;
  return toCSV([[`${{ cust: 'Customer', item: 'Item', rep: 'Sales rep' }[a.tab]} profit ${a.from} to ${a.to}`], ['Code', 'Name', 'Qty', 'Sales', 'Cost', 'Gross profit', 'Margin %'], ...groupBy(L, key).map(x => [x.k, nm(x.k), r2(x.qty), r2(x.rev), r2(x.cost), r2(x.gp), r2(x.gm)])]); }
document.addEventListener('change', e => { const t = e.target; if (t.dataset?.an && !t.closest('.modal')) { ui.an[t.dataset.an] = t.type === 'checkbox' ? t.checked : t.value; render(); } });

// ----- BIR invoice footer -----
function birFoot(i) { const s = db.settings;
  return `<div class="birfoot small muted">${s.ptu ? `${esc(s.ptuLabel || 'Acknowledgement Certificate / Permit to Use No.')}: ${esc(s.ptu)}${s.ptuDate ? ' · Date issued ' + fdate(s.ptuDate) : ''}<br>` : ''}${s.series ? `Series ${esc(s.series)}<br>` : ''}Printed ${i.prints ? `${i.prints} time${i.prints > 1 ? 's' : ''}, last` : 'not yet,'} ${i.lastPrint ? 'on ' + new Date(i.lastPrint.at).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) + ' by ' + esc(userName(i.lastPrint.by)) : ''} · ${esc(s.software || 'Warehouse Management System')}</div>`; }
// ----- VAT summary and books of accounts -----
function vatRows() {
  const m = {}, add = (d, k, v) => { const o = m[d.slice(0, 7)] ||= { out: 0, ret: 0, inp: 0 }; o[k] += v; };
  db.invoices.filter(i => !i.void).forEach(i => add(i.date, 'out', i.vat));
  db.returns.forEach(r => add(r.date, 'ret', r.amount - r.amount / (1 + db.settings.vat)));
  db.pos.forEach(p => (p.bills || []).forEach(b => add(b.date, 'inp', b.type === 'ivat' ? b.amount : b.vat || 0)));
  return Object.entries(m).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12).map(([k, o]) => ({ m: k, ...o, net: r2(o.out - o.ret - o.inp) }));
}
const BOOKS = { sales: ['Sales journal', /^SI-/], receipts: ['Cash receipts journal', /^OR-/], disb: ['Cash disbursements journal', /^(PV|IB|PR)-/], purch: ['Purchase journal', /^RR-/], gj: ['General journal', /^(?!SI-|OR-|PV-|IB-|PR-|RR-)/] };
function bookCSV(k) {
  const g = ui.gl, acct = c => db.accounts.find(a => a.code === c)?.name || c, E = journal().filter(e => e.date >= g.from && e.date <= g.to);
  if (k === 'gl') { const rows = [['General ledger', `${g.from} to ${g.to}`], ['Account', 'Account name', 'Date', 'Reference', 'Particulars', 'Debit', 'Credit', 'Running balance']], by = {};
    E.forEach(e => e.lines.forEach(l => (by[l.acct] ||= []).push({ e, l }))); Object.keys(by).sort().forEach(a => { let bal = 0; by[a].forEach(({ e, l }) => { bal = r2(bal + l.dr - l.cr); rows.push([a, acct(a), e.date, e.ref, e.memo, l.dr || '', l.cr || '', bal]); }); }); return toCSV(rows); }
  const [title, re] = BOOKS[k];
  return toCSV([[title, `${g.from} to ${g.to}`, db.settings.company, `TIN ${db.settings.tin}`], ['Date', 'Reference', 'Particulars', 'Account', 'Account name', 'Debit', 'Credit'], ...E.filter(e => re.test(e.ref)).flatMap(e => e.lines.map(l => [e.date, e.ref, e.memo, l.acct, acct(l.acct), l.dr || '', l.cr || '']))]);
}
function booksTab() {
  const v = vatRows();
  return `<h3 style="margin-top:0">Books of accounts</h3><p class="small muted" style="margin-top:0">Download each book for the dates above as a spreadsheet, for your accountant or for BIR.</p>
  <div class="toolbar">${[...Object.entries(BOOKS).map(([k, [t]]) => [k, t]), ['gl', 'General ledger']].map(([k, t]) => `<button class="btn sm" data-act="book-csv" data-a="${k}">${t}</button>`).join('')}</div>
  <h3 style="margin-top:18px">VAT by month</h3><div class="scroll"><table class="rep"><thead><tr><th>Month</th><th class="num">Output VAT on sales</th><th class="num">Less VAT on returns</th><th class="num">Input VAT (imports and bills)</th><th class="num">VAT payable</th></tr></thead><tbody>
  ${v.map(r => `<tr><td>${monthLabel(r.m)} ${r.m.slice(0, 4)}</td><td class="num">${peso(r.out)}</td><td class="num">−${peso(r.ret)}</td><td class="num">−${peso(r.inp)}</td><td class="num"><b>${peso(r.net)}</b></td></tr>`).join('')}</tbody></table></div>
  <p class="small muted">For BIR Form 2550Q. Input VAT only counts bills recorded on purchase orders. Add other purchases with VAT through your accountant.</p>`;
}
