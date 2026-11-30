// ===== Warehouses, lots, barcodes (forms that know about locations) =====
const whOpts = (sel, withAll) => (withAll ? `<option value="">All warehouses</option>` : '') + db.warehouses.map(w => `<option value="${esc(w.code)}" ${w.code === sel ? 'selected' : ''}>${esc(w.name)}</option>`).join('');
const expTag = exp => { const s = expiryState(exp); if (!s) return '<span class="muted">—</span>'; const d = daysBetween(todayISO(), exp);
  return `${fdate(exp)} ${s === 'Expired' ? tag('Expired') : s === 'Expiring' ? `<span class="tag t-warn">${d} days left</span>` : ''}`; };

function drForm(soNo, whSel) {
  const s = db.sos.find(x => x.no === soNo), c = cust(s.customer);
  const wh = whSel || c.wh || defWh();
  const busy = new Set(db.drs.filter(d => ['Loaded', 'In transit'].includes(d.status)).map(d => d.truck));
  const wt = s.lines.map((l, i) => ({ l, i, rem: l.qty - soDelivered(s, i) })).filter(x => x.rem > 0);
  modal({ title: `Deliver ${esc(soNo)}`, body: `<p class="muted" style="margin-top:0">${esc(c.name)} · ${esc(dest(s.destination)?.name)}</p><form id="drf"><div class="form">
    <label class="f"><span>Ship from</span><select id="drwh">${whOpts(wh)}</select></label>
    <label class="f"><span>Loading date</span><input type="date" name="date" value="${todayISO()}"></label>
    <label class="f"><span>Truck</span><select name="truck">${db.trucks.filter(t => t.status !== 'Retired').map(t => `<option value="${esc(t.plate)}">${esc(t.plate)} · ${esc(t.type)}${busy.has(t.plate) ? ' (on a trip)' : ''}${t.status === 'Under maintenance' ? ' (maintenance)' : ''}</option>`).join('')}</select></label>
    <label class="f"><span>Driver</span><select name="driver">${opts(db.employees.filter(e => e.role === 'Driver'), '')}</select></label><label class="f"><span>Helper</span><select name="helper"><option value="">—</option>${opts(db.employees.filter(e => e.role === 'Helper'), '')}</select></label>
    <label class="f"><span>Destination</span><select name="destination">${opts(db.destinations, s.destination, 'code', d => d.name)}</select></label></div>
    <div class="scroll" style="margin-top:12px"><table class="lines"><thead><tr><th>Item</th><th>Bin</th><th class="num">To deliver</th><th class="num">On hand here</th><th>Lot to pick (first to expire)</th><th class="num">Load now</th></tr></thead><tbody>
    ${wt.map(({ l, i, rem }) => { const it = item(l.item), oh = stockAt(it, wh), lots = it.lotTracked ? fefo(it, wh) : [];
      return `<tr><td>${esc(l.item)}<div class="small muted">${esc(it.name)}</div></td><td>${esc(it.bin)}</td><td class="num">${qty(rem)}</td><td class="num ${oh < rem ? 'down' : ''}">${qty(oh)}</td>
      <td class="small">${lots.length ? lots.slice(0, 2).map(x => `${esc(x.lot)} · ${qty(x.qty)}${x.exp ? ' · exp ' + fdate(x.exp) : ''}${expiryState(x.exp) === 'Expired' ? ' ' + tag('Expired') : ''}`).join('<br>') : '—'}</td>
      <td><input type="number" min="0" step="any" data-i="${i}" value="${Math.max(0, Math.min(rem, oh))}" style="width:90px"></td></tr>`; }).join('')}</tbody></table></div>
    <p class="small muted">Stock leaves the warehouse when the truck is loaded, oldest expiry first. Anything short stays open on the sales order.</p></form>`,
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="drf">Load truck</button>`,
    mount: m => { $('#drwh', m).onchange = e => drForm(soNo, e.target.value);
      $('#drf', m).onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const qtys = s.lines.map(() => 0); $$('[data-i]', m).forEach(x => qtys[+x.dataset.i] = +x.value || 0);
        const dr = createDR(soNo, { ...d, qtys, wh }); if (!dr) { toast('Nothing to load. Check quantities and stock in this warehouse.'); return; } closeModal(); commit(`${dr.no} loaded on ${d.truck}.`); }; } });
}
function rrForm(no) {
  const p = db.pos.find(x => x.no === no), c = poCalc(p);
  modal({ title: `Receive ${esc(no)}`, body: `<p class="muted" style="margin-top:0">${esc(supp(p.supplier).name)} · ETA ${fdate(p.eta)}</p><form id="rrf">
    <div class="form"><label class="f"><span>Receive into</span><select name="wh">${whOpts(defWh())}</select></label><label class="f"><span>Date received</span><input type="date" name="date" value="${todayISO()}"></label>
    <label class="f"><span>Received by</span><select name="by">${opts(db.employees.filter(e => e.role === 'Warehouse'), '', 'code')}</select></label>
    <label class="f"><span>Container / AWB / remarks</span><input name="notes"></label></div>
    <div class="scroll" style="margin-top:12px"><table class="lines"><thead><tr><th>Item</th><th class="num">Ordered</th><th class="num">Received before</th><th class="num">Received now</th><th>Lot no.</th><th>Expiry</th><th class="num">Landed / unit</th></tr></thead><tbody>
    ${p.lines.map((l, i) => { const it = item(l.item); return `<tr><td>${esc(l.item)}<div class="small muted">${esc(it.name)}</div></td><td class="num">${qty(l.qty)}</td><td class="num">${qty(l.recv || 0)}</td>
      <td><input type="number" min="0" step="any" max="${l.qty - (l.recv || 0)}" data-i="${i}" value="${l.qty - (l.recv || 0)}" style="width:96px"></td>
      <td>${it.lotTracked ? `<input data-lot="${i}" placeholder="from the carton" style="width:130px">` : '<span class="muted small">not tracked</span>'}</td>
      <td>${it.lotTracked ? `<input type="date" data-exp="${i}" style="width:150px">` : ''}</td><td class="num">${peso(c.lines[i].landed)}</td></tr>`; }).join('')}</tbody></table></div>
    <p class="small muted">Lot-tracked items without a lot number get the receiving report number as their lot.</p></form>`,
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="rrf">Post receiving report</button>`,
    mount: m => $('#rrf', m).onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const got = $$('[data-i]', m).map(x => +x.value || 0);
      const lots = p.lines.map((l, i) => $(`[data-lot="${i}"]`, m)?.value.trim() || ''), exps = p.lines.map((l, i) => $(`[data-exp="${i}"]`, m)?.value || '');
      const missing = p.lines.some((l, i) => item(l.item).lotTracked && got[i] > 0 && !exps[i]);
      const go = () => { const rr = receivePO(no, d.date, got, d.by, d.notes, { wh: d.wh, lots, exps }); if (!rr) { toast('Enter at least one received quantity.'); return; } closeModal(); commit(`${rr.no} posted into ${whName(d.wh)}.`); };
      if (missing) confirmBox('Some lot-tracked items have no expiry date. Post anyway?', go); else go(); } });
}
function adjustForm(code) {
  const i = item(code);
  const body = wh => `<p class="muted" style="margin-top:0">${esc(i.name)}</p><form id="adf" class="form">
  <label class="f"><span>Warehouse</span><select id="adwh">${whOpts(wh)}</select></label><label class="f"><span>System quantity here</span><input readonly value="${qty(stockAt(i, wh))} ${esc(i.unit)}"></label>
  <label class="f"><span>Counted quantity</span><input type="number" step="any" name="q" value="${stockAt(i, wh)}" required></label><label class="f"><span>Date</span><input type="date" name="date" value="${todayISO()}"></label>
  ${i.lotTracked ? `<label class="f"><span>Lot (for found stock)</span><input name="lot"></label><label class="f"><span>Expiry (for found stock)</span><input type="date" name="exp"></label>` : ''}
  <label class="f wide"><span>Reason</span><select name="r"><option>Physical count</option><option>Damaged in warehouse</option><option>Expired</option><option>Found stock</option><option>Sample / promo use</option></select></label></form>`;
  const m = modal({ title: 'Stock count / adjustment', narrow: true, body: body(defWh()), foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="adf">Post adjustment</button>` });
  const b = $('.body', m);
  b.addEventListener('change', e => { if (e.target.id === 'adwh') b.innerHTML = body(e.target.value); });
  b.addEventListener('submit', e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); adjustStock(code, d.date, +d.q, d.r, $('#adwh', b).value, d.lot || '', d.exp || ''); closeModal(); commit('Stock adjusted.'); });
}
// ----- item page extras: stock by warehouse, lots, barcode -----
function barcodeSVG(code) {
  if (!/^\d{13}$/.test(code || '')) return '';
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
  const R = L.map(x => x.replace(/./g, c => c === '0' ? '1' : '0'));
  const P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'][+code[0]];
  let bits = '101'; for (let i = 1; i <= 6; i++) bits += (P[i - 1] === 'L' ? L : G)[+code[i]]; bits += '01010'; for (let i = 7; i <= 12; i++) bits += R[+code[i]]; bits += '101';
  let x = 10, rects = ''; for (const b of bits) { if (b === '1') rects += `<rect x="${x}" y="4" width="2" height="60"/>`; x += 2; }
  return `<svg viewBox="0 0 ${x + 10} 80" class="bcode" role="img" aria-label="Barcode ${code}"><rect width="100%" height="100%" fill="#fff" rx="6"/><g fill="#000">${rects}</g><text x="${(x + 10) / 2}" y="76" text-anchor="middle" font-size="11" font-family="monospace" fill="#000" letter-spacing="3">${code}</text></svg>`;
}
function itemExtras(i) {
  const lots = (i.lots || []).filter(l => l.qty > 0).sort((a, b) => (a.exp || '9999').localeCompare(b.exp || '9999'));
  return `<div class="grid half" style="margin-top:16px"><div class="card"><h3>Stock by warehouse</h3>${table([{ h: 'Warehouse', v: w => esc(w.name) }, { h: 'On hand', num: 1, v: w => `${qty(stockAt(i, w.code))} ${esc(i.unit)}` }, { h: 'Value', num: 1, v: w => peso(stockAt(i, w.code) * i.cost) }], db.warehouses)}
    <h3 style="margin-top:16px">Barcode</h3>${i.barcode ? `<div style="max-width:260px">${barcodeSVG(i.barcode)}</div>` : '<p class="muted">No barcode. Add one in Edit item.</p>'}</div>
  <div class="card"><h3>Lots and expiry ${i.lotTracked ? '' : '<span class="tag t-mute">not tracked</span>'}</h3>${i.lotTracked ? table([{ h: 'Lot', v: l => `<b>${esc(l.lot)}</b>` }, { h: 'Warehouse', v: l => esc(whName(l.wh)) }, { h: 'Expiry', v: l => expTag(l.exp) }, { h: 'Qty', num: 1, v: l => qty(l.qty) }], lots, { empty: 'No stock on hand.' })
    : '<p class="muted">Turn on lot tracking in Edit item for products with expiry dates.</p>'}</div></div>`;
}
// ----- warehouses and transfers page -----
function pageWarehouses() {
  const rows = (db.transfers || []).filter(t => match('st', `${t.no} ${whName(t.from)} ${whName(t.to)} ${t.lines.map(l => l.item).join(' ')}`)).slice().reverse();
  const exp = expiringLots(90);
  return `${pageHead('Warehouses and transfers', 'Stock in each location, moves between them, and lots that expire soon.', '<button class="btn pri" data-act="st-new">New transfer</button>')}
  <div class="grid kpis" style="margin-bottom:14px">${db.warehouses.map(w => { const v = sum(db.items, i => Math.max(stockAt(i, w.code), 0) * i.cost), u = sum(db.items, i => Math.max(stockAt(i, w.code), 0)), low = db.items.filter(i => i.active && stockAt(i, w.code) <= 0).length;
    return `<div class="card kpi"><div class="l">${esc(w.name)}</div><div class="v">${pesoK(v)}</div><div class="d">${qty(u)} units · ${low} items out of stock here</div></div>`; }).join('')}
    <div class="card kpi"><div class="l">Expired or expiring in 90 days</div><div class="v">${exp.length} lots</div><div class="d">${pesoK(sum(exp, l => l.qty * l.it.cost))} at cost</div></div></div>
  <div class="grid two"><div class="card"><h3>Transfers</h3>${listTools('st')}${table([{ h: 'Transfer', v: t => `<b>${esc(t.no)}</b>` }, { h: 'Date', v: t => fdate(t.date) }, { h: 'From → to', v: t => `${esc(whName(t.from))} → ${esc(whName(t.to))}` }, { h: 'Lines', num: 1, v: t => t.lines.length }, { h: 'Units', num: 1, v: t => qty(sum(t.lines, l => l.qty)) }], rows, { click: t => 'st:' + t.no, empty: 'No transfers yet.' })}</div>
  <div class="card"><h3>Expiring soon</h3>${table([{ h: 'Item', v: l => `<a href="#item-${esc(l.it.code)}">${esc(l.it.short || l.it.name)}</a><div class="small muted">${esc(l.lot)} · ${esc(whName(l.wh))}</div>` }, { h: 'Expiry', v: l => expTag(l.exp) }, { h: 'Qty', num: 1, v: l => qty(l.qty) }], exp, { empty: 'Nothing expires in the next 90 days.' })}</div></div>`;
}
function stForm() {
  const st = { from: defWh(), to: db.warehouses.find(w => w.code !== defWh())?.code, lines: [{ item: '', qty: '' }] };
  const body = () => `<form id="stf"><div class="form"><label class="f"><span>From</span><select name="from">${whOpts(st.from)}</select></label><label class="f"><span>To</span><select name="to">${whOpts(st.to)}</select></label>
    <label class="f"><span>Date</span><input type="date" name="date" value="${todayISO()}"></label><label class="f"><span>Truck / shipping</span><input name="truck"></label></div>
    <div class="scroll" style="margin-top:12px"><table class="lines"><thead><tr><th style="min-width:240px">Item</th><th class="num">Available at source</th><th class="num">Qty</th><th></th></tr></thead><tbody>
    ${st.lines.map((l, i) => `<tr><td><select data-l="${i}" data-k="item"><option value="">Choose item…</option>${itemOpts(l.item)}</select></td><td class="num">${l.item ? qty(stockAt(item(l.item), st.from)) : ''}</td>
      <td><input type="number" min="0" step="any" data-l="${i}" data-k="qty" value="${l.qty}" style="width:90px"></td><td><button type="button" class="btn sm ghost" data-rm="${i}" aria-label="Remove line">✕</button></td></tr>`).join('')}</tbody></table></div>
    <label class="f" style="margin-top:10px"><span>Notes</span><input name="notes"></label></form>`;
  const m = modal({ title: 'Stock transfer', body: body(), foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="stf">Post transfer</button>` }), b = $('.body', m);
  b.addEventListener('change', e => { const t = e.target; if (t.name === 'from' || t.name === 'to') { st[t.name] = t.value; b.innerHTML = body(); }
    else if (t.dataset.k === 'item') { st.lines[t.dataset.l].item = t.value; if (t.dataset.l == st.lines.length - 1) st.lines.push({ item: '', qty: '' }); b.innerHTML = body(); } });
  b.addEventListener('input', e => { if (e.target.dataset.k === 'qty') st.lines[e.target.dataset.l].qty = e.target.value; });
  b.addEventListener('click', e => { const rm = e.target.closest('[data-rm]'); if (rm) { st.lines.splice(+rm.dataset.rm, 1); if (!st.lines.length) st.lines.push({ item: '', qty: '' }); b.innerHTML = body(); } });
  b.addEventListener('submit', e => { e.preventDefault(); const f = e.target; if (st.from === st.to) { toast('Choose two different warehouses.'); return; }
    const t = createTransfer({ date: f.date.value, from: st.from, to: st.to, truck: f.truck.value, notes: f.notes.value, lines: st.lines }); if (!t) { toast('Nothing to move. Check quantities at the source.'); return; } closeModal(); commit(`${t.no} posted.`); });
}
function docST(no) {
  const t = db.transfers.find(x => x.no === no);
  modal({ title: `Stock transfer ${esc(no)}`, body: `<div class="doc">${byLine(t)}<p><b>${esc(whName(t.from))}</b> → <b>${esc(whName(t.to))}</b><br><span class="small muted">${fdate(t.date)}${t.truck ? ' · ' + esc(t.truck) : ''}${t.notes ? ' · ' + esc(t.notes) : ''}</span></p>
    ${table([{ h: 'Item', v: l => `${esc(l.item)}<div class="small muted">${esc(item(l.item)?.name)}</div>` }, { h: 'Lots', v: l => (l.lots || []).map(x => esc(x.lot)).join(', ') || '—' }, { h: 'Qty', num: 1, v: l => qty(l.qty) }], t.lines)}</div>`, foot: '<button class="btn" data-act="print">Print</button>' });
}
// ----- barcode scanning: camera where the browser supports it, otherwise a scanner gun or typing -----
let scanStream = null;
function stopScan() { if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; } }
function scanBox(onCode, title = 'Scan a barcode') {
  modal({ title, narrow: true, body: `<div class="scanwrap"><video id="scv" playsinline muted></video><div class="scanline"></div></div><p class="small muted" id="scmsg">Point the camera at the barcode, or use a barcode scanner or type it below.</p>
    <form id="scf" class="form" style="grid-template-columns:1fr auto"><input id="sci" inputmode="numeric" placeholder="Barcode number" autocomplete="off"><button class="btn pri">Find</button></form>`,
    mount: async m => {
      const done = code => { const it = byBarcode(code) || item(code.toUpperCase()); if (!it) { $('#scmsg', m).textContent = `No item has barcode ${code}.`; return; } stopScan(); closeModal(); onCode(it); };
      $('#scf', m).onsubmit = e => { e.preventDefault(); const v = $('#sci', m).value.trim(); if (v) done(v); };
      const obs = new MutationObserver(() => { if (!document.body.contains(m)) { stopScan(); obs.disconnect(); } }); obs.observe(document.body, { childList: true });
      if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) { $('.scanwrap', m).remove(); $('#scmsg', m).textContent = 'This browser cannot read barcodes with the camera. Use a barcode scanner or type the number.'; $('#sci', m).focus(); return; }
      try { scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); const v = $('#scv', m); v.srcObject = scanStream; await v.play();
        const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'code_128', 'code_39', 'qr_code'] });
        const tick = async () => { if (!scanStream) return; try { const r = await det.detect(v); if (r[0]) { done(r[0].rawValue); return; } } catch (e) { } requestAnimationFrame(tick); }; tick();
      } catch (e) { $('.scanwrap', m)?.remove(); $('#scmsg', m).textContent = 'The camera is not available here. Use a barcode scanner or type the number.'; $('#sci', m).focus(); }
    } });
}
