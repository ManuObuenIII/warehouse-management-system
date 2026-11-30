// ===== Billing, returns, collections, receivables =====
function pageInvoices() {
  const st = ['Unpaid', 'Partially paid', 'Overdue', 'Paid', 'Credited', 'Void'];
  const rows = db.invoices.filter(i => (!ui.f.inv || invStatus(i) === ui.f.inv) && match('inv', `${i.no} ${i.dr} ${i.so} ${cust(i.customer)?.name}`)).slice().reverse();
  const toBill = db.drs.filter(d => d.status === 'Delivered' && !d.invoice);
  return `${pageHead('Sales invoices', `Billed from delivered DRs. VAT ${db.settings.vat * 100}% ${db.settings.vatInclusive ? 'included in prices' : 'added on top of prices'}.`, toBill.length ? `<button class="btn pri" data-act="bill-all">Invoice ${toBill.length} delivered DR${toBill.length > 1 ? 's' : ''}</button>` : '')}
  ${flow('Invoice')}${listTools('inv', st)}
  ${table([{ h: 'Invoice', v: i => `<b>${esc(i.no)}</b>` }, { h: 'Date', v: i => fdate(i.date) }, { h: 'Customer', v: i => esc(cust(i.customer)?.name) }, { h: 'Due', v: i => fdate(i.due) },
    { h: 'Total', num: 1, v: i => i.void ? `<s class="muted">${peso(i.void.orig.total)}</s>` : peso(i.total) }, { h: 'Balance', num: 1, v: i => peso(invBal(i)) }, { h: 'Status', v: i => tag(invStatus(i)) }], rows.slice(0, 300), { click: i => 'inv:' + i.no })}`;
}
function docInv(no) {
  const i = db.invoices.find(x => x.no === no), c = cust(i.customer), s = db.settings;
  const pays = db.receipts.filter(r => r.applied.some(a => a.inv === no)), cms = db.returns.filter(r => r.invoice === no), cas = (db.creditApps || []).filter(a => a.applied.some(x => x.inv === no));
  const V = i.void, L = V ? V.orig.lines : i.lines, T0 = V ? V.orig : i;
  modal({ title: `Sales invoice ${esc(no)}`, body: `<div class="doc ${V ? 'voided' : ''}">${byLine(i)}${V ? `<div class="voidbar">VOID · ${esc(V.reason)} · by ${esc(userName(V.by))} ${new Date(V.at).toLocaleDateString('en-PH')}</div>` : ''}<div class="hd"><div><h3 style="margin-bottom:2px">${esc(s.company)}</h3><div class="small muted">${s.businessStyle ? esc(s.businessStyle) + '<br>' : ''}${esc(s.address)}<br>${s.vatReg === 'Non-VAT' ? 'Non-VAT reg.' : 'VAT reg.'} TIN ${esc(s.tin)}${s.branch ? '-' + esc(s.branch) : ''}</div>
    <div class="sititle">SALES INVOICE${i.prints > 1 ? ' <span class="reprint">REPRINT</span>' : ''}</div>
    <p style="margin:8px 0 0"><b>Sold to:</b> ${esc(c.name)}<br><span class="small muted">${esc(c.address)}${c.tin ? `<br>TIN ${esc(c.tin)}` : ''}${c.style ? `<br>${esc(c.style)}` : ''}</span></p></div>
    <div class="small" style="text-align:right">${tag(invStatus(i))}<br>Date ${fdate(i.date)}<br>Terms ${esc(term(i.terms)?.name)}<br>Due ${fdate(i.due)}<br>DR <a href="#" data-doc="dr:${esc(i.dr)}">${esc(i.dr)}</a> · SO <a href="#" data-doc="so:${esc(i.so)}">${esc(i.so)}</a></div></div>
    ${table([{ h: 'Item', v: l => `${esc(l.item)}<div class="small muted">${esc(item(l.item)?.name)}</div>` }, { h: 'Qty', num: 1, v: l => `${qty(l.qty)} ${esc(item(l.item)?.unit)}` }, { h: 'Unit price', num: 1, v: l => peso(l.price) },
      { h: 'Disc', v: l => discLabel(l.disc) || '—' }, { h: 'Amount', num: 1, v: l => peso(l.qty * netPrice(l.price, l.disc)) }], L, { cls: 'stack' })}
    <div class="totals" style="margin-top:10px"><div><span>Gross</span><span>${peso(T0.gross)}</span></div><div><span>Less discounts</span><span>−${peso(T0.disc)}</span></div>
      <div><span>VATable sales</span><span>${peso(s.vatInclusive ? T0.sub - T0.vat : T0.sub)}</span></div><div><span>VAT-exempt sales</span><span>${peso(0)}</span></div><div><span>Zero-rated sales</span><span>${peso(0)}</span></div><div><span>VAT (${(s.vat * 100).toFixed(0)}%)</span><span>${peso(T0.vat)}</span></div><div class="g"><span>Amount due</span><span>${peso(T0.total)}</span></div>
      ${pays.map(r => `<div><span>Paid · <a href="#" data-doc="or:${esc(r.no)}">${esc(r.no)}</a> ${fdate(r.date)}</span><span>−${peso(r.applied.find(a => a.inv === no).amt)}</span></div>`).join('')}
      ${cas.map(a => `<div><span>Advance applied · ${esc(a.no)} ${fdate(a.date)}</span><span>−${peso(a.applied.find(x => x.inv === no).amt)}</span></div>`).join('')}
      ${cms.map(r => `<div><span>Credit · <a href="#" data-doc="cm:${esc(r.no)}">${esc(r.no)}</a></span><span>−${peso(r.applied ?? r.amount)}</span></div>`).join('')}
      <div class="g"><span>Balance</span><span>${peso(invBal(i))}</span></div></div>${birFoot(i)}</div>`,
    foot: `<button class="btn" data-act="inv-print" data-no="${esc(no)}">Print</button>${!V && !i.paid && !i.credited ? `<button class="btn" data-act="void-inv" data-no="${esc(no)}">Void</button>` : ''}${V ? '' : `<button class="btn" data-act="ret-new" data-no="${esc(no)}">Return items</button>`}${invBal(i) > 0 ? `<button class="btn pri" data-act="or-new" data-cust="${esc(i.customer)}">Record payment</button>` : ''}` });
}
function pageReturns() {
  const rows = db.returns.filter(r => match('cm', `${r.no} ${r.invoice} ${cust(r.customer)?.name} ${r.reason}`)).slice().reverse();
  return `${pageHead('Returns and credit memos', 'Goods returned by customers. Good stock goes back on the shelf; damaged stock is written off. The credit reduces the invoice balance.', '<button class="btn pri" data-act="ret-new">New return</button>')}
  ${listTools('cm')}
  ${table([{ h: 'Credit memo', v: r => `<b>${esc(r.no)}</b>` }, { h: 'Date', v: r => fdate(r.date) }, { h: 'Customer', v: r => esc(cust(r.customer)?.name) }, { h: 'Invoice', v: r => esc(r.invoice) }, { h: 'Reason', v: r => esc(r.reason) },
    { h: 'Condition', v: r => [...new Set(r.lines.map(l => l.cond))].map(tag).join(' ') }, { h: 'Amount', num: 1, v: r => peso(r.amount) }], rows, { click: r => 'cm:' + r.no, empty: 'No returns recorded.' })}`;
}
function retForm(invNo) {
  const custs = db.customers.filter(c => db.invoices.some(i => i.customer === c.code));
  let inv = invNo ? db.invoices.find(i => i.no === invNo) : null; let cc = inv ? inv.customer : custs[0]?.code;
  const body = () => { const list = db.invoices.filter(i => i.customer === cc).slice(-40).reverse(); if (!inv || inv.customer !== cc) inv = list[0];
    return `<form id="rtf"><div class="form"><label class="f"><span>Customer</span><select id="rc">${opts(custs, cc)}</select></label>
    <label class="f"><span>Invoice</span><select id="ri">${list.map(i => `<option value="${esc(i.no)}" ${i === inv ? 'selected' : ''}>${esc(i.no)} · ${fdate(i.date)} · ${peso(i.total)}</option>`).join('')}</select></label>
    <label class="f"><span>Date</span><input type="date" name="date" value="${todayISO()}"></label><label class="f"><span>Reason</span><select name="reason"><option>Damaged in transit</option><option>Near expiry</option><option>Wrong item delivered</option><option>Excess quantity</option><option>Customer changed order</option></select></label></div>
    ${inv ? `<div class="scroll" style="margin-top:12px"><table class="lines"><thead><tr><th>Item</th><th class="num">Invoiced</th><th class="num">Already returned</th><th class="num">Return qty</th><th>Condition</th></tr></thead><tbody>
    ${inv.lines.map((l, i) => `<tr><td>${esc(l.item)}<div class="small muted">${esc(item(l.item)?.name)}</div></td><td class="num">${qty(l.qty)}</td><td class="num">${qty(returnedQty(inv, i))}</td>
      <td><input type="number" min="0" step="any" max="${l.qty - returnedQty(inv, i)}" data-q="${i}" value="0" style="width:90px"></td><td><select data-c="${i}" style="width:auto"><option>Good</option><option>Damaged</option></select></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">This customer has no invoices.</p>'}</form>`; };
  const m = modal({ title: 'Customer return', body: body(), foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="rtf">Post credit memo</button>` });
  const b = $('.body', m);
  b.addEventListener('change', e => { if (e.target.id === 'rc') { cc = e.target.value; inv = null; b.innerHTML = body(); } if (e.target.id === 'ri') { inv = db.invoices.find(i => i.no === e.target.value); b.innerHTML = body(); } });
  b.addEventListener('submit', e => { e.preventDefault(); if (!inv) return; const f = e.target;
    const rt = createReturn({ invoice: inv.no, date: f.date.value, reason: f.reason.value, qtys: inv.lines.map((l, i) => +$(`[data-q="${i}"]`, b).value || 0), conds: inv.lines.map((l, i) => $(`[data-c="${i}"]`, b).value) });
    if (!rt) { toast('Enter a quantity to return.'); return; } closeModal(); commit(`${rt.no} posted for ${peso(rt.amount)}.`); });
}
function docCM(no) {
  const r = db.returns.find(x => x.no === no);
  modal({ title: `Credit memo ${esc(no)}`, body: `<div class="doc">${byLine(r)}<div class="hd"><div><b>${esc(cust(r.customer)?.name)}</b><div class="small muted">Against <a href="#" data-doc="inv:${esc(r.invoice)}">${esc(r.invoice)}</a><br>Reason: ${esc(r.reason)}</div></div><div class="small" style="text-align:right">${fdate(r.date)}</div></div>
    ${table([{ h: 'Item', v: l => `${esc(l.item)}<div class="small muted">${esc(item(l.item)?.name)}</div>` }, { h: 'Qty', num: 1, v: l => qty(l.qty) }, { h: 'Condition', v: l => tag(l.cond) }, { h: 'Amount', num: 1, v: l => peso(l.qty * netPrice(l.price, l.disc)) }], r.lines, { cls: 'stack' })}
    <div class="totals" style="margin-top:10px"><div class="g"><span>Credit (VAT incl.)</span><span>${peso(r.amount)}</span></div>${r.unapplied ? `<div><span>Unapplied credit</span><span>${peso(r.unapplied)}</span></div>` : ''}</div></div>`, foot: '<button class="btn" data-act="print">Print</button>' });
}
function pageCollections() {
  const rows = db.receipts.filter(r => (!ui.f.or || r.method === ui.f.or) && match('or', `${r.no} ${cust(r.customer)?.name} ${r.ref} ${r.applied.map(a => a.inv).join(' ')}`)).slice().reverse();
  const T = todayISO(), mk = monthKey(T);
  const dueWeek = db.invoices.filter(i => invBal(i) > 0 && i.due >= T && i.due <= addDays(T, 7));
  return `${pageHead('Collections', `${peso(sum(db.receipts.filter(r => r.date >= mk + '-01'), r => r.amount))} collected this month · ${peso(sum(dueWeek, invBal))} falls due in the next 7 days`, '<a class="btn" href="#receivables">Receivables by customer</a><button class="btn pri" data-act="or-new">Record collection</button>')}
  ${flow('Collection')}${(() => { const cr = db.customers.map(c => [c, custCredit(c.code)]).filter(x => x[1] > 0.009); return cr.length ? `<div class="card" style="margin-bottom:14px"><h3>Customer advances and credits</h3><p class="small muted" style="margin-top:0">Overpayments and credit memos not yet used. Apply them to the customer's oldest open invoices.</p>
    ${table([{ h: 'Customer', v: x => esc(x[0].name) }, { h: 'Available credit', num: 1, v: x => peso(x[1]) }, { h: 'Open invoices', num: 1, v: x => peso(custBal(x[0].code)) }, { h: '', v: x => custBal(x[0].code) > 0 ? `<button class="btn sm pri" data-act="credit-apply" data-cust="${esc(x[0].code)}">Apply credit</button>` : '<span class="small muted">No open invoices</span>' }], cr)}</div>` : ''; })()}
  ${listTools('or', ['Cash', 'Check', 'Bank transfer'])}
  ${table([{ h: 'OR no.', v: r => `<b>${esc(r.no)}</b>` }, { h: 'Date', v: r => fdate(r.date) }, { h: 'Customer', v: r => esc(cust(r.customer)?.name) }, { h: 'Method', v: r => `${esc(r.method)}${r.void ? ' ' + tag('Void') : ''}<div class="small muted">${esc(r.ref)}</div>` },
    { h: 'Applied to', v: r => r.applied.map(a => esc(a.inv)).join(', ') }, { h: 'Amount', num: 1, v: r => peso(r.amount) }], rows.slice(0, 300), { click: r => 'or:' + r.no })}`;
}
function orForm(custCode) {
  const withBal = db.customers.filter(c => custBal(c.code) > 0);
  let cc = custCode || withBal[0]?.code || db.customers[0].code, amount = '';
  const body = () => { const open = db.invoices.filter(i => i.customer === cc && invBal(i) > 0.009).sort((a, b) => a.due.localeCompare(b.due));
    return `<form id="orf"><div class="form"><label class="f"><span>Customer</span><select id="oc">${opts(db.customers, cc, 'code', c => `${c.name}${custBal(c.code) > 0 ? ' · ' + pesoK(custBal(c.code)) : ''}`)}</select></label>
    <label class="f"><span>Date</span><input type="date" name="date" value="${todayISO()}"></label>
    <label class="f"><span>Method</span><select name="method"><option>Check</option><option>Bank transfer</option><option>Cash</option></select></label>
    <label class="f"><span>Check / reference no.</span><input name="ref"></label><label class="f"><span>Bank</span><input name="bank"></label>
    <label class="f"><span>Amount received</span><input type="number" min="0" step="any" id="oa" value="${amount}"></label><label class="f"><span>Collector</span><select name="by">${opts(db.employees.filter(e => e.role === 'Collector'), '')}</select></label></div>
    <h3 style="margin:16px 0 6px">Open invoices <button type="button" class="btn sm" id="auto">Apply to oldest first</button></h3>
    ${open.length ? `<div class="scroll"><table class="lines"><thead><tr><th>Invoice</th><th>Due</th><th class="num">Balance</th><th class="num">Apply</th></tr></thead><tbody>${open.map(i => `<tr><td>${esc(i.no)}</td><td>${fdate(i.due)} ${invStatus(i) === 'Overdue' ? tag('Overdue') : ''}</td><td class="num">${peso(invBal(i))}</td><td><input type="number" min="0" step="any" max="${invBal(i)}" data-inv="${esc(i.no)}" value="0" style="width:120px"></td></tr>`).join('')}</tbody></table></div>
    <p class="small muted" id="osum"></p>` : '<p class="muted">No open invoices for this customer.</p>'}</form>`; };
  const m = modal({ title: 'Record collection (official receipt)', body: body(), foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="orf">Post receipt</button>` });
  const b = $('.body', m);
  const upd = () => { const ap = sum($$('[data-inv]', b), x => +x.value); const s = $('#osum', b); if (s) s.textContent = `Applied ${peso(ap)} of ${peso(+$('#oa', b).value || 0)}.`; };
  b.addEventListener('change', e => { if (e.target.id === 'oc') { cc = e.target.value; amount = $('#oa', b).value; b.innerHTML = body(); upd(); } });
  b.addEventListener('input', upd);
  b.addEventListener('click', e => { if (e.target.id !== 'auto') return; const a = +$('#oa', b).value || 0; if (!a) { const tot = sum(db.invoices.filter(i => i.customer === cc), invBal); $('#oa', b).value = r2(tot); }
    autoApply(cc, +$('#oa', b).value).forEach(x => { const el = $(`[data-inv="${x.inv}"]`, b); if (el) el.value = x.amt; }); upd(); });
  b.addEventListener('submit', e => { e.preventDefault(); const f = e.target; const applied = $$('[data-inv]', b).map(x => ({ inv: x.dataset.inv, amt: +x.value || 0 }));
    const amt = +$('#oa', b).value || sum(applied, a => a.amt); if (!amt) { toast('Enter the amount received.'); return; }
    if (sum(applied, a => a.amt) > amt + 0.01) { toast('Applied amounts are more than the amount received.'); return; }
    const or = createReceipt({ customer: cc, date: f.date.value, method: f.method.value, ref: f.ref.value, bank: f.bank.value, amount: amt, applied, by: f.by.value });
    closeModal(); commit(`${or.no} posted for ${peso(or.amount)}.`); });
  upd();
}
function docOR(no) {
  const r = db.receipts.find(x => x.no === no);
  modal({ title: `Official receipt ${esc(no)}`, narrow: true, body: `<div class="doc ${r.void ? 'voided' : ''}">${byLine(r)}${r.void ? `<div class="voidbar">VOID · ${esc(r.void.reason)} · was ${peso(r.void.orig.amount)} · by ${esc(userName(r.void.by))}</div>` : ''}<p><b>${esc(cust(r.customer)?.name)}</b><br><span class="small muted">${fdate(r.date)} · ${esc(r.method)} ${esc(r.ref)} ${esc(r.bank)}<br>Collected by ${esc(emp(r.by)?.name || '—')}</span></p>
    ${table([{ h: 'Invoice', v: a => `<a href="#" data-doc="inv:${esc(a.inv)}">${esc(a.inv)}</a>` }, { h: 'Applied', num: 1, v: a => peso(a.amt) }], r.applied, { cls: 'stack' })}
    <div class="totals" style="margin-top:10px"><div class="g"><span>Amount received</span><span>${peso(r.amount)}</span></div>${r.unapplied > 0 ? `<div><span>Unapplied (advance)</span><span>${peso(r.unapplied)}</span></div>` : ''}</div></div>`, foot: `${r.void ? '' : `<button class="btn" data-act="void-or" data-no="${esc(no)}">Void receipt</button>`}<button class="btn" data-act="print">Print</button>` });
}
function pageReceivables() {
  const T = todayISO(); const keys = ['Current', '1–30', '31–60', '61–90', 'Over 90'];
  const rows = db.customers.map(c => ({ c, a: aging(T, i => i.customer === c.code) })).map(x => ({ ...x, tot: sum(Object.values(x.a)) })).filter(x => x.tot > 0 || ui.showZero).sort((a, b) => b.tot - a.tot);
  const all = aging(T);
  return `${pageHead('Receivables aging', `As of ${fdate(T)} · days past due date`, '<button class="btn pri" data-act="or-new">Record collection</button>')}
  <label class="ck"><input type="checkbox" data-ui="showZero" ${ui.showZero ? 'checked' : ''}> Show customers with no balance</label>
  ${table([{ h: 'Customer', v: x => `<b>${esc(x.c.name)}</b><div class="small muted">${esc(term(x.c.terms)?.name)}</div>` }, ...keys.map(k => ({ h: k === 'Current' ? 'Not yet due' : k, num: 1, v: x => x.a[k] ? peso(x.a[k]) : '—' })),
    { h: 'Total', num: 1, v: x => `<b>${peso(x.tot)}</b>` }, { h: 'Credit used', v: x => { const p = Math.min(100, x.tot / x.c.limit * 100); return `<div class="meter" title="${p.toFixed(0)}%"><i style="width:${p}%;background:${p > 90 ? 'var(--bad)' : p > 70 ? 'var(--warn)' : 'var(--s1)'}"></i></div><span class="small muted">${p.toFixed(0)}% of ${pesoK(x.c.limit)}</span>`; } }],
    rows, { click: x => 'soa:' + x.c.code, empty: 'No open balances.' })}
  <div class="totals" style="margin-top:12px">${keys.map(k => `<div><span>${k === 'Current' ? 'Not yet due' : k + ' days'}</span><span>${peso(all[k])}</span></div>`).join('')}<div class="g"><span>Total receivables</span><span>${peso(sum(Object.values(all)))}</span></div></div>`;
}
function docSOA(code) {
  const c = cust(code), T = todayISO(); const open = db.invoices.filter(i => i.customer === code && invBal(i) > 0.009).sort((a, b) => a.date.localeCompare(b.date));
  modal({ title: 'Statement of account', body: `<div class="doc"><div class="hd"><div><b>${esc(c.name)}</b><div class="small muted">${esc(c.address)}<br>${esc(term(c.terms)?.name)} · credit limit ${peso(c.limit)}</div></div><div class="small" style="text-align:right">As of ${fdate(T)}${custCredit(code) > 0 ? `<br><b>Available credit ${peso(custCredit(code))}</b>` : ''}</div></div>
    ${table([{ h: 'Invoice', v: i => `<a href="#" data-doc="inv:${esc(i.no)}">${esc(i.no)}</a>` }, { h: 'Date', v: i => fdate(i.date) }, { h: 'Due', v: i => fdate(i.due) }, { h: 'Days late', num: 1, v: i => Math.max(0, daysBetween(i.due, T)) || '—' },
      { h: 'Amount', num: 1, v: i => peso(i.total) }, { h: 'Paid / credited', num: 1, v: i => peso(i.paid + i.credited) }, { h: 'Balance', num: 1, v: i => `<b>${peso(invBal(i))}</b>` }], open, { cls: 'stack', empty: 'No open invoices.' })}
    <div class="totals" style="margin-top:10px"><div class="g"><span>Total due</span><span>${peso(sum(open, invBal))}</span></div></div></div>`,
    foot: `<button class="btn" data-act="print">Print</button>${custCredit(code) > 0 && open.length ? `<button class="btn" data-act="credit-apply" data-cust="${esc(code)}">Apply credit ${peso(custCredit(code))}</button>` : ''}<button class="btn pri" data-act="or-new" data-cust="${esc(code)}">Record payment</button>` });
}
