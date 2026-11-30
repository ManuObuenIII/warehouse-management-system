// ===== Supplier payments (accounts payable) =====
function pagePayables() {
  const T = todayISO(), y0 = T.slice(0, 4) + '-01-01';
  const open = db.pos.filter(p => p.status !== 'Cancelled' && p.status !== 'Draft').map(p => ({ p, a: apOf(p) })).filter(x => x.a.bal > 0.009).sort((a, b) => a.a.due.localeCompare(b.a.due));
  const byCur = {}; open.forEach(x => byCur[x.p.currency] = (byCur[x.p.currency] || 0) + x.a.bal);
  const bookPHP = sum(open, x => x.a.bal * x.p.rate), nowPHP = sum(open, x => x.a.bal * (curr(x.p.currency)?.rate || x.p.rate));
  const pays = (db.apPays || []).filter(p => match('pv', `${p.no} ${p.po} ${supp(p.supplier)?.name} ${p.ref}`)).slice().reverse();
  const fxY = sum((db.apPays || []).filter(p => p.date >= y0), p => p.fx);
  return `${pageHead('Supplier payments', 'What you owe foreign suppliers for goods received, and the exchange gain or loss when you pay.')}
  ${flow('Receiving')}
  <div class="grid kpis" style="margin-bottom:14px">
    <div class="card kpi"><div class="l">Owed to suppliers (at PO rates)</div><div class="v">${pesoK(bookPHP)}</div><div class="d">${Object.entries(byCur).map(([c, v]) => `${esc(c)} ${fx(v, 2)}`).join(' · ') || 'Nothing owed'}</div></div>
    <div class="card kpi"><div class="l">Same balance at today's rates</div><div class="v">${pesoK(nowPHP)}</div><div class="d"><span class="${nowPHP > bookPHP ? 'down' : 'up'}">${nowPHP > bookPHP ? 'Loss' : 'Gain'} of ${peso(Math.abs(nowPHP - bookPHP))}</span> if paid today</div></div>
    <div class="card kpi"><div class="l">Realized FX gain (loss) this year</div><div class="v ${fxY < 0 ? 'down' : ''}">${fxY < 0 ? '−' : ''}${pesoK(Math.abs(fxY))}</div><div class="d">${(db.apPays || []).filter(p => p.date >= y0).length} payments</div></div>
    <div class="card kpi"><div class="l">Due in the next 14 days</div><div class="v">${pesoK(sum(open.filter(x => x.a.due <= addDays(T, 14)), x => x.a.bal * x.p.rate))}</div><div class="d">${open.filter(x => x.a.due < T).length} overdue</div></div></div>
  <div class="card" style="margin-bottom:14px"><h3>Open supplier bills</h3>${table([{ h: 'PO', v: x => `<a href="#" data-doc="po:${esc(x.p.no)}">${esc(x.p.no)}</a>` }, { h: 'Supplier', v: x => esc(supp(x.p.supplier)?.name) },
    { h: 'Billed', num: 1, v: x => `${esc(x.p.currency)} ${fx(x.a.fc, 2)}` }, { h: 'Paid', num: 1, v: x => fx(x.a.paid, 2) }, { h: 'Balance', num: 1, v: x => `<b>${esc(x.p.currency)} ${fx(x.a.bal, 2)}</b><div class="small muted">${peso(x.a.bal * x.p.rate)} at ${fx(x.p.rate)}</div>` },
    { h: 'Due', v: x => `${fdate(x.a.due)} ${x.a.due < T ? tag('Overdue') : ''}` }, { h: '', v: x => `<button class="btn sm pri" data-act="pv-new" data-no="${esc(x.p.no)}">Pay</button>` }], open, { empty: 'All supplier bills are paid.' })}</div>
  <div class="card"><h3>Payments made</h3>${listTools('pv')}${table([{ h: 'Voucher', v: p => `<b>${esc(p.no)}</b>` }, { h: 'Date', v: p => fdate(p.date) }, { h: 'Supplier', v: p => `${esc(supp(p.supplier)?.name)}<div class="small muted">${esc(p.po)} · ${esc(p.ref)}</div>` },
    { h: 'Paid', num: 1, v: p => `${esc(p.currency)} ${fx(p.fc, 2)}` }, { h: 'Rate (PO → paid)', num: 1, v: p => `${fx(db.pos.find(x => x.no === p.po)?.rate)} → ${fx(p.rate)}` }, { h: 'Pesos paid', num: 1, v: p => peso(p.php) },
    { h: 'FX gain (loss)', num: 1, v: p => `<span class="${p.fx < 0 ? 'down' : 'up'}">${p.fx < 0 ? '−' : ''}${peso(Math.abs(p.fx))}</span>` }], pays.slice(0, 200), { empty: 'No payments yet.' })}</div>`;
}
function pvForm(no) {
  const p = db.pos.find(x => x.no === no), a = apOf(p), c = curr(p.currency);
  const body = (amt, rate) => { const booked = amt * p.rate, paid = amt * rate, g = booked - paid;
    return `<p class="muted" style="margin-top:0">${esc(supp(p.supplier).name)} · ${esc(no)} · balance ${esc(p.currency)} ${fx(a.bal, 2)}</p><form id="pvf" class="form">
    <label class="f"><span>Amount (${esc(p.currency)})</span><input type="number" step="any" min="0" max="${a.bal}" name="fc" value="${amt}"></label>
    <label class="f"><span>Rate today (PHP per ${esc(p.currency)})</span><input type="number" step="any" min="0" name="rate" value="${rate}"></label>
    <label class="f"><span>Date</span><input type="date" name="date" value="${todayISO()}"></label><label class="f"><span>Method</span><select name="method"><option>Telegraphic transfer</option><option>Letter of credit</option><option>Check</option></select></label>
    <label class="f wide"><span>Bank reference</span><input name="ref"></label></form>
    <div class="totals" style="margin-top:12px"><div><span>Booked at PO rate ${fx(p.rate)}</span><span>${peso(booked)}</span></div><div><span>Pesos you pay at ${fx(rate)}</span><span>${peso(paid)}</span></div>
    <div class="g"><span>${g >= 0 ? 'Exchange gain' : 'Exchange loss'}</span><span class="${g < 0 ? 'down' : 'up'}">${peso(Math.abs(g))}</span></div></div>`; };
  const m = modal({ title: 'Pay supplier', narrow: true, body: body(a.bal, c?.rate || p.rate), foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="pvf">Record payment</button>` }), b = $('.body', m);
  b.addEventListener('input', e => { if (e.target.name === 'fc' || e.target.name === 'rate') { const f = $('#pvf', b), n = e.target.name, pos = e.target.selectionStart; const v = { fc: f.fc.value, rate: f.rate.value, date: f.date.value };
    b.innerHTML = body(v.fc, v.rate); const f2 = $('#pvf', b); f2.date.value = v.date; const el = f2[n]; el.focus(); try { el.setSelectionRange(pos, pos); } catch (er) { } } });
  b.addEventListener('submit', e => { e.preventDefault(); const f = e.target; const pv = createAPPay({ po: no, date: f.date.value, fc: +f.fc.value, rate: +f.rate.value, method: f.method.value, ref: f.ref.value });
    if (!pv) { toast('Enter an amount.'); return; } closeModal(); commit(`${pv.no} recorded. ${pv.fx >= 0 ? 'Gain' : 'Loss'} of ${peso(Math.abs(pv.fx))}.`); });
}
function reasonBox(title, text, ok) {
  modal({ title, narrow: true, body: `<p style="margin-top:0">${esc(text)}</p><form id="rsf"><label class="f"><span>Reason</span><input name="r" required placeholder="e.g. wrong customer, check bounced"></label></form>`,
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="rsf">Void it</button>`, mount: m => $('#rsf', m).onsubmit = e => { e.preventDefault(); ok(e.target.r.value.trim()); } });
}
// ===== General journal and trial balance, built from the documents =====
function cashAcct(method) { return method === 'Cash' ? '1010' : '1020'; }
function journal() {
  const E = [], add = (date, ref, memo, lines) => { lines = lines.filter(l => Math.abs(l[1]) > 0.004); if (lines.length) E.push({ date, ref, memo, lines: lines.map(([acct, amt]) => ({ acct, dr: amt > 0 ? r2(amt) : 0, cr: amt < 0 ? r2(-amt) : 0 })) }); };
  const vatIn = db.settings.vatInclusive;
  db.moves.filter(m => m.type === 'Opening').forEach(m => add(m.date, 'OPEN', `Opening stock ${m.item}`, [['1200', m.qty * m.cost], ['3000', -m.qty * m.cost]]));
  db.rrs.forEach(r => { const po = db.pos.find(p => p.no === r.po), goods = sum(r.lines, l => { const pl = po.lines.find(x => x.item === l.item); return l.qty * pl.fc * po.rate; }), landed = sum(r.lines, l => l.qty * l.landed);
    add(r.date, r.no, `Goods received, ${po.no}`, [['1200', landed], ['2010', -goods], ['2020', -(landed - goods)]]); });
  db.invoices.filter(i => !i.void).forEach(i => { const net = i.total - i.vat, cogs = sum(i.lines, l => l.qty * l.cost);
    add(i.date, i.no, `Sales, ${cust(i.customer)?.name}`, [['1100', i.total], ['4010', -net], ['2100', -i.vat], ['5010', cogs], ['1200', -cogs]]); });
  db.returns.forEach(r => { const vat = vatIn ? r.amount - r.amount / (1 + db.settings.vat) : r.amount - r.amount / (1 + db.settings.vat);
    const good = sum(r.lines.filter(l => l.cond === 'Good'), l => l.qty * l.cost), bad = sum(r.lines.filter(l => l.cond !== 'Good'), l => l.qty * l.cost);
    add(r.date, r.no, `Customer return, ${cust(r.customer)?.name}`, [['4020', r.amount - vat], ['2100', vat], ['1100', -(r.applied ?? r.amount)], ['2200', -(r.unapplied || 0)], ['1200', good], ['5040', bad], ['5010', -(good + bad)]]); });
  db.receipts.filter(r => !r.void).forEach(r => add(r.date, r.no, `Collection, ${cust(r.customer)?.name}`, [[cashAcct(r.method), r.amount], ['1100', -sum(r.applied, a => a.amt)], ['2200', -(r.unapplied || 0)]]));
  (db.creditApps || []).forEach(a => add(a.date, a.no, `Advance applied, ${cust(a.customer)?.name}`, [['2200', a.amount], ['1100', -a.amount]]));
  (db.apPays || []).forEach(p => add(p.date, p.no, `Payment to ${supp(p.supplier)?.name}`, [['2010', p.booked], ['1020', -p.php], ['5100', -p.fx]]));
  db.moves.filter(m => m.type === 'Adjustment').forEach(m => add(m.date, 'ADJ', `Stock ${m.qty > 0 ? 'found' : 'loss'} ${m.item} (${m.ref})`, [['1200', m.qty * m.cost], ['5040', -m.qty * m.cost]]));
  db.pos.forEach(p => { (p.bills || []).forEach(b => add(b.date, b.no, `${BILLT[b.type]}, ${p.no} · ${b.payee}`, b.type === 'ivat' ? [['1300', b.amount], [cashAcct(b.method), -b.amount]] : [['2020', b.amount], ['1300', b.vat || 0], [cashAcct(b.method), -(b.amount + (b.vat || 0))]]));
    if (p.costsClosed) add(p.costsClosed.date, p.no, `Import costs closed, ${p.no}`, [['2020', p.costsClosed.variance], ['5020', -p.costsClosed.variance]]); });
  (db.supReturns || []).forEach(s => { const po = db.pos.find(p => p.no === s.po), ap = s.fc * po.rate, inv = sum(s.lines, l => l.qty * l.cost); add(s.date, s.no, `Return to ${supp(s.supplier)?.name}`, [['2010', ap], ['1200', -inv], ['5020', inv - ap]]); });
  (db.payrolls || []).forEach(p => add(p.posted, p.no, `Payroll ${p.label}`, [['5200', p.gross], ['5210', p.er || 0], ['2300', -p.gov - (p.er || 0)], ['2310', -p.tax], ['1020', -p.net]]));
  return E.sort((a, b) => a.date.localeCompare(b.date));
}
function pageJournal() {
  const T = todayISO(); ui.gl ||= { from: monthKey(T) + '-01', to: T, tab: 'tb' };
  const g = ui.gl, E = journal(), acct = c => db.accounts.find(a => a.code === c)?.name || c;
  let body;
  if (g.tab === 'tb') {
    const bal = {}; E.filter(e => e.date <= g.to).forEach(e => e.lines.forEach(l => { const isPL = /^[45]/.test(l.acct); const k = isPL && e.date < g.from ? '3100' : l.acct; bal[k] = (bal[k] || 0) + l.dr - l.cr; }));
    const rows = Object.entries(bal).filter(([, v]) => Math.abs(v) > 0.004).sort((a, b) => a[0].localeCompare(b[0]));
    const dr = sum(rows, x => Math.max(x[1], 0)), cr = sum(rows, x => Math.max(-x[1], 0));
    body = `<p class="small muted" style="margin-top:0">Balance sheet accounts as of ${fdate(g.to)}; income and expense accounts for ${fdate(g.from)} to ${fdate(g.to)}. Earlier profit is in retained earnings.</p>
    <div class="scroll"><table class="rep"><thead><tr><th>Account</th><th>Type</th><th class="num">Debit</th><th class="num">Credit</th></tr></thead><tbody>${rows.map(([c, v]) => `<tr><td><b>${esc(c)}</b> ${esc(acct(c))}</td><td class="small muted">${esc(db.accounts.find(a => a.code === c)?.type || '')}</td><td class="num">${v > 0 ? peso(v) : ''}</td><td class="num">${v < 0 ? peso(-v) : ''}</td></tr>`).join('')}</tbody>
    <tfoot><tr><th colspan="2">Total ${Math.abs(dr - cr) < 0.05 ? tag('Balanced') : tag('Overdue')}</th><th class="num">${peso(dr)}</th><th class="num">${peso(cr)}</th></tr></tfoot></table></div>`;
  } else if (g.tab === 'books') { body = booksTab();
  } else {
    const list = E.filter(e => e.date >= g.from && e.date <= g.to && match('gl', `${e.ref} ${e.memo} ${e.lines.map(l => l.acct + ' ' + acct(l.acct)).join(' ')}`)).reverse();
    body = `${listTools('gl')}<div class="scroll"><table class="rep"><thead><tr><th>Date</th><th>Ref</th><th>Account</th><th class="num">Debit</th><th class="num">Credit</th></tr></thead><tbody>
    ${list.slice(0, 300).map(e => e.lines.map((l, k) => `<tr ${k === 0 ? 'class="jfirst"' : ''}><td>${k === 0 ? fdate(e.date) : ''}</td><td>${k === 0 ? `<b>${esc(e.ref)}</b><div class="small muted">${esc(e.memo)}</div>` : ''}</td><td style="padding-left:${l.cr ? 28 : 8}px">${esc(l.acct)} ${esc(acct(l.acct))}</td><td class="num">${l.dr ? peso(l.dr) : ''}</td><td class="num">${l.cr ? peso(l.cr) : ''}</td></tr>`).join('')).join('')}</tbody></table></div>
    ${list.length > 300 ? '<p class="small muted">Showing the latest 300 entries. Narrow the dates to see more.</p>' : ''}`;
  }
  return `${pageHead('Accounting', 'Journal entries posted automatically from every document, and the trial balance.', `<button class="btn" data-act="gl-csv">Download CSV</button><button class="btn" data-act="print">Print</button>`)}
  <div class="card noprint" style="margin-bottom:14px"><div class="form"><label class="f"><span>From</span><input type="date" data-gl="from" value="${g.from}"></label><label class="f"><span>To</span><input type="date" data-gl="to" value="${g.to}"></label></div>
  <div class="tabs" style="margin:12px 0 0">${[['tb', 'Trial balance'], ['je', 'General journal'], ['books', 'Books and VAT']].map(([k, l]) => `<button class="${g.tab === k ? 'on' : ''}" data-gltab="${k}">${l}</button>`).join('')}</div></div>
  <div class="card">${body}</div>
  <p class="small muted">Import charges are credited to "Accrued import charges" at receiving and cleared by the import bills recorded on each PO. Payroll shows the employee share of government contributions only.</p>`;
}
function glCSV() { const E = journal().filter(e => e.date >= ui.gl.from && e.date <= ui.gl.to), q = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v;
  return [['Date', 'Ref', 'Memo', 'Account', 'Account name', 'Debit', 'Credit'], ...E.flatMap(e => e.lines.map(l => [e.date, e.ref, e.memo, l.acct, db.accounts.find(a => a.code === l.acct)?.name || '', l.dr, l.cr]))].map(r => r.map(q).join(',')).join('\n'); }
