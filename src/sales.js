// ===== Sales orders and deliveries =====
const soAmount = so => invCalc(so.lines).total;
const custBal = code => sum(db.invoices.filter(i => i.customer === code), invBal);
function pageSOs() {
  const st = ['Open', 'Partially delivered', 'Delivered', 'Cancelled'];
  const rows = db.sos.filter(s => (!ui.f.so || soStatus(s) === ui.f.so) && match('so', `${s.no} ${cust(s.customer)?.name} ${s.po} ${s.lines.map(l => l.item).join(' ')}`)).slice().reverse();
  return `${pageHead('Sales orders', 'Customer orders priced from the price list with up to five chained discounts. Deliver them from here.', '<button class="btn pri" data-act="so-new">New sales order</button>')}
  ${flow('Sales order')}${listTools('so', st)}
  ${table([{ h: 'SO no.', v: s => `<b>${esc(s.no)}</b>` }, { h: 'Date', v: s => fdate(s.date) }, { h: 'Customer', v: s => `${esc(cust(s.customer)?.name)}<div class="small muted">${esc(dest(s.destination)?.name || '')}</div>` },
    { h: 'Customer PO', v: s => esc(s.po) }, { h: 'Amount', num: 1, v: s => peso(soAmount(s)) }, { h: 'Status', v: s => tag(soStatus(s)) }], rows.slice(0, 300), { click: s => 'so:' + s.no })}`;
}
function soForm(preset) {
  const c0 = db.customers[0];
  const st = { customer: c0.code, date: todayISO(), deliver: addDays(todayISO(), 1), po: '', terms: c0.terms, destination: c0.destination, rep: c0.rep, notes: '', lines: preset?.lines || [{ item: '', qty: '', price: '', disc: '' }] };
  st.lines.forEach(l => { if (l.item && l.price === undefined) { const it = item(l.item); l.price = it.price; l.disc = discText(it.disc); } });
  const body = () => { const lines = st.lines.filter(l => l.item).map(l => ({ item: l.item, qty: +l.qty || 0, price: +l.price || 0, disc: parseDisc(l.disc) }));
    const t = invCalc(lines), c = cust(st.customer), bal = custBal(c.code), over = bal + t.total > c.limit;
    return `<form id="sof"><div class="form">
    <label class="f"><span>Customer</span><select name="customer">${opts(db.customers, st.customer)}</select></label>
    <label class="f"><span>Order date</span><input type="date" name="date" value="${st.date}"></label><label class="f"><span>Deliver on</span><input type="date" name="deliver" value="${st.deliver}"></label>
    <label class="f"><span>Customer PO no.</span><input name="po" value="${esc(st.po)}"></label>
    <label class="f"><span>Terms</span><select name="terms">${opts(db.terms.filter(x => !x.code.startsWith('TT') && !x.code.startsWith('LC')), st.terms)}</select></label>
    <label class="f"><span>Destination</span><select name="destination">${opts(db.destinations, st.destination, 'code', d => `${d.name} (${d.km} km)`)}</select></label>
    <label class="f"><span>Sales rep</span><select name="rep">${opts(db.employees.filter(e => e.role === 'Sales'), st.rep)}</select></label></div>
    ${(() => { const k = creditCheck(c.code, t.total), m = creditMsg(k); return `<p class="small ${m ? 'down' : 'muted'}">Balance ${peso(k.bal)} · open orders ${peso(k.open)} · this order ${peso(t.total)} · limit ${k.limit ? peso(k.limit) : 'none'}${m ? ` · <b>${esc(m)}</b>. ${canAct('credit-ok') ? 'You can approve it when saving.' : 'It will be saved on credit hold for Accounting to approve.'}` : ''}</p>`; })()}
    <div class="scroll"><table class="lines"><thead><tr><th style="min-width:240px">Item</th><th class="num">Available</th><th class="num">Qty</th><th class="num">Unit price</th><th>Disc % (e.g. 10+5)</th><th class="num">Net price</th><th class="num">Amount</th><th></th></tr></thead><tbody>
    ${st.lines.map((l, i) => { const it = item(l.item), np = netPrice(+l.price || 0, parseDisc(l.disc)); const short = it && +l.qty > it.onHand;
      return `<tr><td><select data-l="${i}" data-k="item"><option value="">Choose item…</option>${itemOpts(l.item)}</select></td><td class="num">${it ? `<span class="${short ? 'down' : ''}">${qty(it.onHand)}</span>` : ''}</td>
      <td><input type="number" min="0" step="any" data-l="${i}" data-k="qty" value="${l.qty}" style="width:80px"></td><td><input type="number" min="0" step="any" data-l="${i}" data-k="price" value="${l.price}" style="width:100px" ${it?.lockPrice ? 'readonly title="Price is locked"' : ''}></td>
      <td><input data-l="${i}" data-k="disc" value="${esc(l.disc)}" style="width:100px"></td><td class="num">${it ? peso(np) : ''}</td><td class="num">${it ? peso(np * (+l.qty || 0)) : ''}</td><td><button type="button" class="btn sm ghost" data-rm="${i}" aria-label="Remove line">✕</button></td></tr>`; }).join('')}
    </tbody></table></div><button type="button" class="btn sm" id="addl" style="margin-top:8px">Add line</button>
    <div class="totals"><div><span>Gross</span><span>${peso(t.gross)}</span></div><div><span>Less discounts</span><span>−${peso(t.disc)}</span></div><div><span>${db.settings.vatInclusive ? 'Net sales (VAT incl.)' : 'Net of VAT'}</span><span>${peso(t.sub)}</span></div>
    <div><span>VAT ${db.settings.vat * 100}%</span><span>${peso(t.vat)}</span></div><div class="g"><span>Total</span><span>${peso(t.total)}</span></div></div>
    <label class="f"><span>Notes</span><textarea name="notes">${esc(st.notes)}</textarea></label></form>`; };
  const m = modal({ title: 'New sales order', body: body(), foot: `<button class="btn" data-act="close">Cancel</button><button class="btn" id="sosave">Save order</button><button class="btn pri" id="sodeliver">Save and deliver</button>` });
  const b = $('.body', m);
  const rerender = () => { const a = document.activeElement; const sel = a && a.dataset.l !== undefined ? `[data-l="${a.dataset.l}"][data-k="${a.dataset.k}"]` : null; b.innerHTML = body(); const f = sel && $(sel, b); if (f) { f.focus(); if (f.type !== 'number') try { f.setSelectionRange(f.value.length, f.value.length); } catch (e) { } } };
  b.addEventListener('change', e => { const t = e.target;
    if (t.name === 'customer') { const c = cust(t.value); Object.assign(st, { customer: c.code, terms: c.terms, destination: c.destination, rep: c.rep }); rerender(); }
    else if (t.dataset.k === 'item') { const l = st.lines[t.dataset.l], it = item(t.value); l.item = t.value; if (it) { l.price = it.price; l.disc = discText(it.disc); l.qty = l.qty || 1; } if (t.dataset.l == st.lines.length - 1) st.lines.push({ item: '', qty: '', price: '', disc: '' }); rerender(); }
    else if (t.name) st[t.name] = t.value; });
  b.addEventListener('input', e => { const t = e.target; if (['qty', 'price', 'disc'].includes(t.dataset.k)) { st.lines[t.dataset.l][t.dataset.k] = t.value; rerender(); } });
  b.addEventListener('click', e => { if (e.target.id === 'addl') { st.lines.push({ item: '', qty: '', price: '', disc: '' }); rerender(); } const rm = e.target.closest('[data-rm]'); if (rm) { st.lines.splice(+rm.dataset.rm, 1); if (!st.lines.length) st.lines.push({ item: '', qty: '', price: '', disc: '' }); rerender(); } });
  const go = deliver => { ['date', 'deliver', 'po', 'notes', 'terms', 'destination', 'rep'].forEach(k => st[k] = $(`[name=${k}]`, b).value);
    const lines = st.lines.filter(l => l.item && +l.qty > 0).map(l => ({ item: l.item, qty: +l.qty, price: +l.price, disc: parseDisc(l.disc) }));
    if (!lines.length) { toast('Add at least one item with a quantity.'); return; }
    const amt = withVat(sum(lines, l => l.qty * netPrice(l.price, l.disc))), k = creditCheck(st.customer, amt), why = creditMsg(k);
    const make = hold => { const so = createSO({ ...st, lines }); if (hold) so.hold = { reason: why, by: who(), at: new Date().toISOString() }; else if (why) so.creditOk = { reason: why, by: who(), at: new Date().toISOString() };
      closeModal(); commit(hold ? `${so.no} saved on credit hold: ${why}. Accounting must approve it before delivery.` : `${so.no} created.`); if (deliver && !hold) drForm(so.no); };
    if (!why) { make(false); return; }
    if (canAct('credit-ok')) confirmBox(`${cust(st.customer).name} is ${why}. Approve this order anyway?`, () => make(false), 'Approve and save');
    else confirmBox(`${cust(st.customer).name} is ${why}. The order will be saved on credit hold until Accounting approves it.`, () => make(true), 'Save on hold'); };
  $('#sosave', m).onclick = () => go(false); $('#sodeliver', m).onclick = () => go(true);
}
function docSO(no) {
  const s = db.sos.find(x => x.no === no), c = cust(s.customer), status = soStatus(s), t = invCalc(s.lines), drs = db.drs.filter(d => d.so === no);
  modal({ title: `Sales order ${esc(no)}`, body: `<div class="doc">${byLine(s)}<div class="hd"><div><b>${esc(c.name)}</b><div class="small muted">${esc(c.address)}<br>Deliver to ${esc(dest(s.destination)?.name)} · ${esc(term(s.terms)?.name)}<br>Rep ${esc(emp(s.rep)?.name || '—')}</div></div>
    ${s.hold ? `<div class="voidbar" style="background:var(--warnbg);color:var(--warn)">CREDIT HOLD · ${esc(s.hold.reason)}</div>` : s.creditOk ? `<p class="small muted">Approved over credit (${esc(s.creditOk.reason)}) by ${esc(userName(s.creditOk.by))}</p>` : ''}
    <div class="small" style="text-align:right">${tag(status)}<br>Ordered ${fdate(s.date)}<br>Deliver ${fdate(s.deliver)}<br>Customer PO ${esc(s.po || '—')}</div></div>
    ${table([{ h: 'Item', v: l => `${esc(l.item)}<div class="small muted">${esc(item(l.item)?.name)}</div>` }, { h: 'Ordered', num: 1, v: l => qty(l.qty) }, { h: 'Delivered', num: 1, v: l => qty(soDelivered(s, s.lines.indexOf(l))) }, { h: 'Price', num: 1, v: l => peso(l.price) },
      { h: 'Disc', v: l => discLabel(l.disc) || '—' }, { h: 'Amount', num: 1, v: l => peso(l.qty * netPrice(l.price, l.disc)) }], s.lines, { cls: 'stack' })}
    <div class="totals" style="margin-top:10px"><div><span>Gross</span><span>${peso(t.gross)}</span></div><div><span>Discounts</span><span>−${peso(t.disc)}</span></div><div><span>VAT</span><span>${peso(t.vat)}</span></div><div class="g"><span>Total</span><span>${peso(t.total)}</span></div></div>
    ${drs.length ? `<h3 style="margin:10px 0 6px">Deliveries</h3>${drs.map(d => `<a href="#" data-doc="dr:${esc(d.no)}">${esc(d.no)}</a> · ${fdate(d.date)} · ${esc(d.status)}${d.invoice ? ` · <a href="#" data-doc="inv:${esc(d.invoice)}">${esc(d.invoice)}</a>` : ''}`).join('<br>')}` : ''}</div>`,
    foot: `${s.hold ? `<button class="btn pri" data-act="credit-ok" data-no="${esc(no)}">Approve credit</button>` : ''}${['Open', 'Credit hold'].includes(status) ? `<button class="btn" data-act="so-cancel" data-no="${esc(no)}">Cancel order</button>` : ''}<button class="btn" data-act="print">Print</button>${['Open', 'Partially delivered'].includes(status) ? `<button class="btn pri" data-act="dr-new" data-no="${esc(no)}">Create delivery</button>` : ''}` });
}
function pageDeliveries() {
  const st = ['Loaded', 'In transit', 'Delivered', 'Cancelled'];
  const rows = db.drs.filter(d => (!ui.f.dr || d.status === ui.f.dr) && match('dr', `${d.no} ${d.so} ${cust(d.customer)?.name} ${d.truck} ${emp(d.driver)?.name} ${dest(d.destination)?.name}`)).slice().reverse();
  const live = db.drs.filter(d => ['Loaded', 'In transit'].includes(d.status));
  const toBill = db.drs.filter(d => d.status === 'Delivered' && !d.invoice);
  return `${pageHead('Deliveries', 'Trucks, drivers and destinations. Mark trips delivered, then bill them.', toBill.length ? `<button class="btn pri" data-act="bill-all">Invoice ${toBill.length} delivered</button>` : '')}
  ${flow('Delivery')}
  <div class="grid kpis" style="margin-bottom:14px">${db.trucks.map(t => { const d = live.filter(x => x.truck === t.plate); return `<div class="card kpi"><div class="l">${esc(t.plate)} · ${esc(t.type)}</div><div class="v" style="font-size:18px">${d.length ? `${d.length} trip${d.length > 1 ? 's' : ''} out` : 'In yard'}</div><div class="d">${d.length ? d.map(x => `${esc(dest(x.destination)?.name)} (${esc(x.status.toLowerCase())})`).join(', ') : `${qty(t.capacity)} kg capacity`}</div></div>`; }).join('')}</div>
  ${listTools('dr', st)}
  ${table([{ h: 'DR no.', v: d => `<b>${esc(d.no)}</b>` }, { h: 'Date', v: d => fdate(d.date) }, { h: 'Customer', v: d => esc(cust(d.customer)?.name) }, { h: 'Destination', v: d => esc(dest(d.destination)?.name) },
    { h: 'Truck / driver', v: d => `${esc(d.truck)}<div class="small muted">${esc(emp(d.driver)?.name)}</div>` }, { h: 'Status', v: d => tag(d.status) }, { h: 'Invoice', v: d => d.invoice ? esc(d.invoice) : d.status === 'Delivered' ? '<span class="tag t-warn">To bill</span>' : '' }], rows.slice(0, 300), { click: d => 'dr:' + d.no })}`;
}
function docDR(no) {
  const d = db.drs.find(x => x.no === no), c = cust(d.customer);
  modal({ title: `Delivery receipt ${esc(no)}`, body: `<div class="doc">${byLine(d)}${(d.log || []).map(l => `<p class="small muted byline">${esc(l.status)} by ${esc(userName(l.user))} · ${new Date(l.at).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}</p>`).join('')}<div class="hd"><div><b>${esc(c.name)}</b><div class="small muted">${esc(c.address)}<br>Destination ${esc(dest(d.destination)?.name)} (${esc(dest(d.destination)?.region)})<br>Sales order <a href="#" data-doc="so:${esc(d.so)}">${esc(d.so)}</a></div></div>
    <div class="small" style="text-align:right">${tag(d.status)}<br>Loaded ${fdate(d.date)}<br>Truck ${esc(d.truck)}<br>Driver ${esc(emp(d.driver)?.name)}${d.helper ? '<br>Helper ' + esc(emp(d.helper)?.name) : ''}${d.delivered ? `<br>Delivered ${fdate(d.delivered)}<br>Received by ${esc(d.received_by)}` : ''}</div></div>
    ${table([{ h: 'Item', v: l => `${esc(l.item)}<div class="small muted">${esc(item(l.item)?.name)}</div>` }, { h: 'Unit', v: l => esc(item(l.item)?.unit) }, { h: 'Qty', num: 1, v: l => qty(l.qty) }], d.lines, { cls: 'stack' })}
    ${podView(d)}
    ${d.invoice ? `<p>Billed on <a href="#" data-doc="inv:${esc(d.invoice)}">${esc(d.invoice)}</a></p>` : ''}</div>`,
    foot: `<button class="btn" data-act="pick" data-no="${esc(no)}">Pick list</button><button class="btn" data-act="print">Print</button>${d.status === 'Loaded' ? `<button class="btn" data-act="dr-status" data-no="${esc(no)}" data-s="In transit">Dispatch (in transit)</button>` : ''}
      ${['Loaded', 'In transit'].includes(d.status) ? `<button class="btn pri" data-act="dr-done" data-no="${esc(no)}">Mark delivered</button>` : ''}${d.status === 'Delivered' && !d.invoice ? `<button class="btn pri" data-act="bill" data-no="${esc(no)}">Create invoice</button>` : ''}` });
}
