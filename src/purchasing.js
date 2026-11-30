// ===== Purchasing: import POs with FX and landed cost, receiving =====
function pagePOs() {
  const st = ['Draft', 'Ordered', 'Partially received', 'Received', 'Cancelled'];
  const rows = db.pos.filter(p => (!ui.f.po || poStatus(p) === ui.f.po) && match('po', `${p.no} ${supp(p.supplier)?.name} ${p.ref} ${p.lines.map(l => l.item).join(' ')}`)).slice().reverse();
  const open = db.pos.filter(p => ['Ordered', 'Partially received'].includes(poStatus(p)));
  return `${pageHead('Purchase orders', `Imports from foreign suppliers, converted to pesos at the PO rate, with freight, insurance, duty and brokerage spread into each item's landed cost. ${open.length} open.`, '<button class="btn pri" data-act="po-new">New purchase order</button>')}
  ${flow('Purchase order')}${listTools('po', st)}
  ${table([{ h: 'PO no.', v: p => `<b>${esc(p.no)}</b>` }, { h: 'Date', v: p => fdate(p.date) }, { h: 'Supplier', v: p => `${esc(supp(p.supplier)?.name)}<div class="small muted">${esc(supp(p.supplier)?.country)}</div>` },
    { h: 'Amount (foreign)', num: 1, v: p => `${esc(p.currency)} ${fx(poCalc(p).fcTotal, 2)}` }, { h: 'Rate', num: 1, v: p => fx(p.rate) }, { h: 'Landed cost (PHP)', num: 1, v: p => peso(poCalc(p).landed) },
    { h: 'ETA', v: p => fdate(p.eta) }, { h: 'Status', v: p => tag(poStatus(p)) }], rows, { click: p => 'po:' + p.no, empty: 'No purchase orders match.' })}`;
}
function poForm(no, preset) {
  const ex = no ? db.pos.find(p => p.no === no) : null;
  const s0 = ex ? ex.supplier : preset?.supplier || db.suppliers[0].code;
  const st = { supplier: s0, currency: ex?.currency || supp(s0).currency, rate: ex?.rate || curr(supp(s0).currency).rate, date: ex?.date || todayISO(), eta: ex?.eta || addDays(todayISO(), supp(s0).lead || 21), ref: ex?.ref || '', notes: ex?.notes || '',
    charges: { ...(ex?.charges || { freight: 0, insurance: 0, duty: 0, brokerage: 0, other: 0 }) }, lines: ex ? ex.lines.map(l => ({ ...l })) : preset?.lines || [{ item: '', qty: '', fc: '' }] };
  const defFc = (code, cur, rate) => { const it = item(code); const last = db.pos.slice().reverse().find(p => p.currency === cur && p.lines.some(l => l.item === code)); return last ? last.lines.find(l => l.item === code).fc : r2(it.cost / 1.17 / rate); };
  st.lines.forEach(l => { if (l.item && !l.fc) l.fc = defFc(l.item, st.currency, st.rate); });
  const body = () => { const c = poCalc({ ...st, lines: st.lines.map(l => ({ ...l, qty: +l.qty || 0, fc: +l.fc || 0 })) });
    return `<form id="pof"><div class="form">
    <label class="f"><span>Supplier</span><select name="supplier">${opts(db.suppliers, st.supplier, 'code', s => `${s.name} (${s.country})`)}</select></label>
    <label class="f"><span>Currency</span><select name="currency">${opts(db.currencies, st.currency, 'code', x => `${x.code} — ${x.name}`)}</select></label>
    <label class="f"><span>Rate (PHP per 1 ${esc(st.currency)})</span><input type="number" step="any" min="0" name="rate" value="${st.rate}"></label>
    <label class="f"><span>PO date</span><input type="date" name="date" value="${st.date}"></label><label class="f"><span>ETA at warehouse</span><input type="date" name="eta" value="${st.eta}"></label>
    <label class="f"><span>Supplier ref / proforma</span><input name="ref" value="${esc(st.ref)}"></label></div>
    <h3 style="margin:18px 0 8px">Items</h3><div class="scroll"><table class="lines"><thead><tr><th style="min-width:240px">Item</th><th class="num">Qty</th><th class="num">Unit price (${esc(st.currency)})</th><th class="num">Amount (${esc(st.currency)})</th><th class="num">Peso value</th><th class="num">Landed / unit</th><th class="num">Current cost</th><th></th></tr></thead><tbody>
    ${st.lines.map((l, i) => { const cl = c.lines[i]; const it = item(l.item); return `<tr><td><select data-l="${i}" data-k="item"><option value="">Choose item…</option>${itemOpts(l.item)}</select></td>
      <td><input type="number" step="any" min="0" data-l="${i}" data-k="qty" value="${l.qty}" style="width:90px"></td><td><input type="number" step="any" min="0" data-l="${i}" data-k="fc" value="${l.fc}" style="width:110px"></td>
      <td class="num">${fx(cl.fcAmt, 2)}</td><td class="num">${peso(cl.php)}</td><td class="num"><b>${peso(cl.landed)}</b></td><td class="num">${it ? peso(it.cost) : ''}</td><td><button type="button" class="btn sm ghost" data-rm="${i}" aria-label="Remove line">✕</button></td></tr>`; }).join('')}
    </tbody></table></div><button type="button" class="btn sm" id="addl" style="margin-top:8px">Add line</button>
    <div class="grid half" style="margin-top:18px"><div><h3 style="margin-bottom:8px">Import charges (PHP)</h3><div class="form">
      ${[['freight', 'Freight'], ['insurance', 'Insurance'], ['duty', 'Customs duty'], ['brokerage', 'Brokerage & arrastre'], ['other', 'Other (trucking, permits)']].map(([k, l]) => `<label class="f"><span>${l}</span><input type="number" step="any" min="0" data-c="${k}" value="${st.charges[k] || 0}"></label>`).join('')}</div>
      <p class="small muted">Charges are spread to the items by their share of the peso value.</p></div>
    <div class="totals"><div><span>Goods (${esc(st.currency)})</span><b>${fx(c.fcTotal, 2)}</b></div><div><span>Goods in PHP @ ${fx(st.rate)}</span><span>${peso(c.goods)}</span></div><div><span>Import charges</span><span>${peso(c.charges)}</span></div>
      <div class="g"><span>Total landed cost</span><span>${peso(c.landed)}</span></div><div class="small muted"><span>Charges add</span><span>${c.goods ? (c.charges / c.goods * 100).toFixed(1) : 0}% to goods</span></div></div></div>
    <label class="f" style="margin-top:12px"><span>Notes</span><textarea name="notes">${esc(st.notes)}</textarea></label></form>`; };
  const m = modal({ title: ex ? `Edit ${ex.no}` : 'New purchase order', body: body(),
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn" id="podraft">Save as draft</button><button class="btn pri" id="poorder">Save and send order</button>` });
  const b = $('.body', m);
  const rerender = (focusSel) => { const a = document.activeElement; const sel = a && a.dataset.l !== undefined ? `[data-l="${a.dataset.l}"][data-k="${a.dataset.k}"]` : a?.dataset.c ? `[data-c="${a.dataset.c}"]` : null; b.innerHTML = body(); const f = $(focusSel || sel, b); if (f) { f.focus(); try { const v = f.value; f.value = ''; f.value = v; } catch (e) { } } };
  b.addEventListener('change', e => { const t = e.target;
    if (t.name === 'supplier') { st.supplier = t.value; const s = supp(t.value); st.currency = s.currency; st.rate = curr(s.currency).rate; st.eta = addDays(st.date, s.lead || 21); st.lines.forEach(l => l.item && (l.fc = defFc(l.item, st.currency, st.rate))); rerender(); }
    else if (t.name === 'currency') { st.currency = t.value; st.rate = curr(t.value).rate; st.lines.forEach(l => l.item && (l.fc = defFc(l.item, st.currency, st.rate))); rerender(); }
    else if (t.dataset.k === 'item') { const l = st.lines[t.dataset.l]; l.item = t.value; if (t.value) { l.fc = defFc(t.value, st.currency, st.rate); l.qty = l.qty || Math.ceil(item(t.value).reorder * 3 / 10) * 10; } if (t.dataset.l == st.lines.length - 1) st.lines.push({ item: '', qty: '', fc: '' }); rerender(); }
    else if (t.name) { st[t.name] = t.name === 'rate' ? +t.value : t.value; if (t.name === 'rate') rerender(); } });
  b.addEventListener('input', e => { const t = e.target;
    if (t.dataset.k === 'qty' || t.dataset.k === 'fc') { st.lines[t.dataset.l][t.dataset.k] = t.value; rerender(); }
    else if (t.dataset.c) { st.charges[t.dataset.c] = +t.value || 0; rerender(); } else if (t.name === 'rate') { st.rate = +t.value; rerender(); } });
  b.addEventListener('click', e => { if (e.target.id === 'addl') { st.lines.push({ item: '', qty: '', fc: '' }); rerender(); } const rm = e.target.closest('[data-rm]'); if (rm) { st.lines.splice(+rm.dataset.rm, 1); if (!st.lines.length) st.lines.push({ item: '', qty: '', fc: '' }); rerender(); } });
  const saveAs = status => { st.notes = $('[name=notes]', b).value; st.ref = $('[name=ref]', b).value; st.date = $('[name=date]', b).value; st.eta = $('[name=eta]', b).value;
    const lines = st.lines.filter(l => l.item && +l.qty > 0);
    if (!lines.length) { toast('Add at least one item with a quantity.'); return; } if (!(st.rate > 0)) { toast('Enter the exchange rate.'); return; }
    if (ex) { Object.assign(ex, { supplier: st.supplier, currency: st.currency, rate: +st.rate, date: st.date, eta: st.eta, ref: st.ref, notes: st.notes, charges: st.charges, status, lines: lines.map(l => ({ item: l.item, qty: +l.qty, fc: +l.fc, recv: l.recv || 0 })) }); closeModal(); commit(`${ex.no} saved.`); return; }
    const po = createPO({ ...st, lines, status }); closeModal(); commit(`${po.no} ${status === 'Draft' ? 'saved as draft' : 'created'}.`); };
  $('#podraft', m).onclick = () => saveAs('Draft'); $('#poorder', m).onclick = () => saveAs('Ordered');
}
function docPO(no) {
  const p = db.pos.find(x => x.no === no), s = supp(p.supplier), c = poCalc(p), status = poStatus(p);
  const rrs = db.rrs.filter(r => r.po === no);
  const editable = status === 'Draft' || (status === 'Ordered' && !rrs.length);
  modal({ title: `Purchase order ${esc(no)}`, body: `<div class="doc">${byLine(p)}<div class="hd"><div><b>${esc(s.name)}</b><div class="muted small">${esc(s.country)} · ${esc(s.contact)} · ${esc(s.email)}<br>Terms ${esc(term(s.terms)?.name || s.terms)}</div></div>
    <div class="small" style="text-align:right">${tag(status)}<br>PO date ${fdate(p.date)}<br>ETA ${fdate(p.eta)}<br>Ref ${esc(p.ref || '—')}<br>Rate ${esc(p.currency)} 1 = ₱${fx(p.rate)}</div></div>
    ${table([{ h: 'Item', v: l => `${esc(l.item)}<div class="small muted">${esc(item(l.item)?.name)}</div>` }, { h: 'Qty', num: 1, v: l => qty(l.qty) }, { h: 'Received', num: 1, v: l => qty(l.recv || 0) }, { h: `Price (${esc(p.currency)})`, num: 1, v: l => fx(l.fc, 4) },
      { h: `Amount (${esc(p.currency)})`, num: 1, v: l => fx(l.fcAmt, 2) }, { h: 'Peso value', num: 1, v: l => peso(l.php) }, { h: 'Charges', num: 1, v: l => peso(l.alloc) }, { h: 'Landed / unit', num: 1, v: l => `<b>${peso(l.landed)}</b>` }], c.lines, { cls: 'stack' })}
    <div class="grid half" style="margin-top:14px"><div><h3 style="margin-bottom:6px">Import charges</h3>${Object.entries(p.charges).map(([k, v]) => `<div class="hbar" style="grid-template-columns:1fr auto"><span>${{ freight: 'Freight', insurance: 'Insurance', duty: 'Customs duty', brokerage: 'Brokerage & arrastre', other: 'Other' }[k]}</span><span class="val">${peso(v)}</span></div>`).join('')}
      ${p.notes ? `<p class="small muted">${esc(p.notes)}</p>` : ''}</div>
    <div class="totals"><div><span>Goods (${esc(p.currency)})</span><b>${fx(c.fcTotal, 2)}</b></div><div><span>Goods in PHP</span><span>${peso(c.goods)}</span></div><div><span>Import charges</span><span>${peso(c.charges)}</span></div><div class="g"><span>Landed cost</span><span>${peso(c.landed)}</span></div></div></div>
    ${poBillsBlock(p)}
    ${(db.supReturns || []).filter(x => x.po === no).length ? `<h3 style="margin:14px 0 6px">Returns to supplier</h3>${db.supReturns.filter(x => x.po === no).map(x => `<a href="#" data-doc="dm:${esc(x.no)}">${esc(x.no)}</a> · ${fdate(x.date)} · ${esc(p.currency)} ${fx(x.fc, 2)}`).join('<br>')}` : ''}
    ${rrs.length ? `<h3 style="margin:14px 0 6px">Receiving reports</h3>${rrs.map(r => `<a href="#" data-doc="rr:${esc(r.no)}">${esc(r.no)}</a> · ${fdate(r.date)}`).join('<br>')}` : ''}</div>`,
    foot: `${status === 'Draft' ? `<button class="btn" data-act="po-status" data-no="${esc(no)}" data-s="Ordered">Mark as ordered</button>` : ''}
      ${editable ? `<button class="btn" data-act="po-edit" data-no="${esc(no)}">Edit</button><button class="btn" data-act="po-status" data-no="${esc(no)}" data-s="Cancelled">Cancel PO</button>` : ''}
      <button class="btn" data-act="print">Print</button>${['Ordered', 'Partially received'].includes(status) ? `<button class="btn pri" data-act="rr-new" data-no="${esc(no)}">Receive items</button>` : ''}` });
}
function pageReceiving() {
  const rows = db.rrs.filter(r => match('rr', `${r.no} ${r.po} ${supp(r.supplier)?.name} ${r.lines.map(l => l.item).join(' ')}`)).slice().reverse();
  const open = db.pos.filter(p => ['Ordered', 'Partially received'].includes(poStatus(p))).sort((a, b) => a.eta.localeCompare(b.eta));
  return `${pageHead('Receiving', 'Count what arrived against the PO. Received stock is valued at landed cost and re-averages the item cost.')}
  ${flow('Receiving')}
  <div class="card" style="margin-bottom:14px"><h3>Arriving shipments</h3>${table([{ h: 'PO', v: p => `<b>${esc(p.no)}</b>` }, { h: 'Supplier', v: p => esc(supp(p.supplier)?.name) }, { h: 'ETA', v: p => `${fdate(p.eta)} ${p.eta < todayISO() ? tag('Overdue') : ''}` },
    { h: 'Lines', num: 1, v: p => p.lines.length }, { h: 'Outstanding qty', num: 1, v: p => qty(sum(p.lines, l => l.qty - (l.recv || 0))) }, { h: 'Status', v: p => tag(poStatus(p)) }, { h: '', v: p => `<button class="btn sm pri" data-act="rr-new" data-no="${esc(p.no)}">Receive</button>` }], open, { empty: 'Nothing is waiting to arrive.' })}</div>
  ${listTools('rr')}
  ${table([{ h: 'RR no.', v: r => `<b>${esc(r.no)}</b>` }, { h: 'Date', v: r => fdate(r.date) }, { h: 'PO', v: r => esc(r.po) }, { h: 'Supplier', v: r => esc(supp(r.supplier)?.name) }, { h: 'Lines', num: 1, v: r => r.lines.length },
    { h: 'Quantity', num: 1, v: r => qty(sum(r.lines, l => l.qty)) }, { h: 'Value at landed cost', num: 1, v: r => peso(sum(r.lines, l => l.qty * l.landed)) }], rows, { click: r => 'rr:' + r.no })}`;
}
function docRR(no) {
  const r = db.rrs.find(x => x.no === no);
  modal({ title: `Receiving report ${esc(no)}`, body: `<div class="doc">${byLine(r)}<div class="hd"><div><b>${esc(supp(r.supplier)?.name)}</b><div class="small muted">Against <a href="#" data-doc="po:${esc(r.po)}">${esc(r.po)}</a></div></div><div class="small" style="text-align:right">Received ${fdate(r.date)}<br>By ${esc(emp(r.by)?.name || '—')}${r.notes ? '<br>' + esc(r.notes) : ''}</div></div>
    ${table([{ h: 'Item', v: l => `${esc(l.item)}<div class="small muted">${esc(item(l.item)?.name)}</div>` }, { h: 'Qty', num: 1, v: l => qty(l.qty) }, { h: 'Landed / unit', num: 1, v: l => peso(l.landed) }, { h: 'Value', num: 1, v: l => peso(l.qty * l.landed) }], r.lines, { cls: 'stack' })}
    <div class="totals" style="margin-top:10px"><div class="g"><span>Total</span><span>${peso(sum(r.lines, l => l.qty * l.landed))}</span></div></div></div>`, foot: `<button class="btn" data-act="sr-new" data-no="${esc(r.no)}">Return to supplier</button><button class="btn" data-act="print">Print</button>` });
}
