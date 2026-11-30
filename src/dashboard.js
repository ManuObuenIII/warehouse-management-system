// ===== Dashboard =====
function pageDashboard() {
  const T = todayISO(), mk = monthKey(T);
  const prev = monthKey(addDays(mk + '-01', -1));
  const dom = +T.slice(8, 10);
  const prevSame = prev + '-' + String(Math.min(dom, 28)).padStart(2, '0');
  const salesIn = (a, b) => db.invoices.filter(i => i.date >= a && i.date <= b);
  const net = list => sum(list, i => i.sub) - sum(db.returns.filter(r => list.some(i => i.no === r.invoice)), r => db.settings.vatInclusive ? r.amount : r.amount / (1 + db.settings.vat));
  const mtd = salesIn(mk + '-01', T), lmtd = salesIn(prev + '-01', prevSame);
  const sMTD = sum(mtd, i => i.sub), sL = sum(lmtd, i => i.sub);
  const cogs = sum(mtd, i => sum(i.lines, l => l.qty * l.cost));
  const gm = sMTD ? (sMTD - cogs) / sMTD : 0;
  const invVal = sum(db.items, i => Math.max(i.onHand, 0) * i.cost);
  const ar = sum(db.invoices, invBal), age = aging(T), overdue = ar - age['Current'];
  const colM = sum(db.receipts.filter(r => r.date >= mk + '-01'), r => r.amount), colL = sum(db.receipts.filter(r => r.date >= prev + '-01' && r.date <= prevSame), r => r.amount);
  const low = db.items.filter(i => i.active && i.onHand <= i.reorder).sort((a, b) => a.onHand / a.reorder - b.onHand / b.reorder);
  const transit = db.pos.filter(p => ['Ordered', 'Partially received'].includes(poStatus(p)));
  const transitVal = sum(transit, p => { const c = poCalc(p); return sum(c.lines, l => (l.qty - (l.recv || 0)) * l.landed); });
  const chg = (a, b) => b ? `<span class="${a >= b ? 'up' : 'down'}">${a >= b ? '▲' : '▼'} ${Math.abs((a - b) / b * 100).toFixed(1)}%</span> vs same days last month` : '';
  const k = (l, v, d) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
  // 90-day product and category performance
  const d90 = addDays(T, -90), rec = db.invoices.filter(i => i.date >= d90);
  const per = {}; rec.forEach(i => i.lines.forEach(l => { const p = per[l.item] ||= { amt: 0, qty: 0, gp: 0 }; const n = l.qty * netPrice(l.price, l.disc); p.amt += n; p.qty += l.qty; p.gp += n - l.qty * l.cost; }));
  const top = Object.entries(per).sort((a, b) => b[1].amt - a[1].amt).slice(0, 8);
  const catS = {}; Object.entries(per).forEach(([c, v]) => { const d = item(c)?.desc || 'Other'; catS[d] = (catS[d] || 0) + v.amt; });
  const cats = Object.entries(catS).sort((a, b) => b[1] - a[1]);
  const hb = (rows, max, fmt, color = 'var(--s1)') => rows.map(([lab, v, extra]) => `<div class="hbar"><span class="lab" title="${esc(lab)}">${esc(lab)}</span><span><i class="bar" style="display:block;width:${Math.max(1, v / max * 100)}%;background:${color}"></i></span><span class="val">${fmt(v)}${extra || ''}</span></div>`).join('');
  const custBal = db.customers.map(c => [c.name, sum(db.invoices.filter(i => i.customer === c.code), invBal), c]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const toBill = db.drs.filter(d => d.status === 'Delivered' && !d.invoice).length;
  const openSO = db.sos.filter(s => ['Open', 'Partially delivered'].includes(soStatus(s))).length;
  const onRoad = db.drs.filter(d => ['Loaded', 'In transit'].includes(d.status)).length;
  const ageMax = Math.max(...Object.values(age), 1);
  return `${pageHead(`Sales are ${sL ? (sMTD >= sL ? 'ahead of' : 'behind') : 'tracking'} last month; ${low.length} item${low.length === 1 ? '' : 's'} need re-ordering`, `${esc(db.settings.company)} · as of ${fdate(T)} · amounts in PHP, sales net of VAT`, `<a class="btn" href="#catalog">Open catalog</a><a class="btn pri" href="#sales-orders" data-new="so">New sales order</a>`)}
  ${currentUser?.role === 'Owner' ? '<div class="card" style="margin-bottom:14px;padding:10px 14px"><span class="small">You are signed in as <b>Owner</b>: you can open, print and download everything, but not change anything.</span></div>' : ''}${backupBanner()}${gettingStarted()}
  <div class="grid kpis">
    ${k('Sales this month', pesoK(sMTD), chg(sMTD, sL))}
    ${k('Gross margin this month', (gm * 100).toFixed(1) + '%', `${pesoK(sMTD - cogs)} gross profit`)}
    ${k('Collections this month', pesoK(colM), chg(colM, colL))}
    ${k('Receivables', pesoK(ar), `<span class="${overdue > 0 ? 'down' : ''}">${pesoK(overdue)} overdue</span>`)}
    ${k('Inventory at cost', pesoK(invVal), `${db.items.filter(i => i.active).length} active items`)}
    ${k('Goods in transit', pesoK(transitVal), `${transit.length} open import PO${transit.length === 1 ? '' : 's'}`)}
  </div>
  <div class="grid two" style="margin-top:14px">
    <div class="card"><h3>Billed vs collected, by month</h3>
      <div class="legend"><span><i style="background:var(--s1)"></i>Billed (VAT incl.)</span><span><i style="background:var(--s2)"></i>Collected</span></div>
      <div class="fig" id="chartBC"></div></div>
    <div class="card"><h3>Receivables aging</h3>
      ${hb(Object.entries(age).map(([b, v]) => [b === 'Current' ? 'Not yet due' : b + ' days late', v]), ageMax, pesoK)}
      <p class="small muted" style="margin:10px 0 0">${pesoK(overdue)} of ${pesoK(ar)} is past due. <a href="#receivables">See by customer</a></p>
      <h3 style="margin-top:16px">Pipeline today</h3>
      <table><tbody>
      <tr class="click" data-go="sales-orders"><td>Sales orders to deliver</td><td class="num"><b>${openSO}</b></td></tr>
      <tr class="click" data-go="deliveries"><td>Deliveries loaded or on the road</td><td class="num"><b>${onRoad}</b></td></tr>
      <tr class="click" data-go="invoices"><td>Delivered, not yet invoiced</td><td class="num"><b>${toBill}</b></td></tr>
      <tr class="click" data-go="purchase-orders"><td>Import POs awaiting arrival</td><td class="num"><b>${transit.length}</b></td></tr></tbody></table>
    </div>
  </div>
  <div class="grid two" style="margin-top:14px">
    <div class="card"><h3>Low stock vs re-order point</h3>
      ${low.length ? `<div class="scroll"><table><thead><tr><th>Item</th><th class="num">On hand</th><th class="num">Re-order pt</th><th class="num">On order</th><th style="width:22%">Level</th><th></th></tr></thead><tbody>
      ${low.slice(0, 8).map(i => { const oo = onOrder(i.code), pct = Math.min(100, i.onHand / i.reorder * 100);
        return `<tr><td><a href="#item-${esc(i.code)}">${esc(i.short || i.name)}</a><div class="small muted">${esc(i.code)}</div></td><td class="num">${qty(i.onHand)}</td><td class="num">${qty(i.reorder)}</td><td class="num">${oo ? qty(oo) : '—'}</td>
        <td><div class="meter" title="${pct.toFixed(0)}% of re-order point"><i style="width:${pct}%;background:${i.onHand <= 0 ? 'var(--bad)' : 'var(--warn)'}"></i></div></td>
        <td>${oo ? '<span class="small muted">Ordered</span>' : `<button class="btn sm" data-act="po-for" data-code="${esc(i.code)}">Re-order</button>`}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">Every item is above its re-order point.</div>'}
    </div>
    <div class="card"><h3>Largest balances</h3>
      ${hb(custBal.map(([n, v, c]) => [n, v, ` <span class="small muted">${Math.round(v / c.limit * 100)}% of limit</span>`]), custBal[0]?.[1] || 1, pesoK, 'var(--s2)')}
      <p class="small muted" style="margin:10px 0 0"><a href="#collections">Record a collection</a></p></div>
  </div>
  ${(() => { const ex = expiringLots(90); return ex.length ? `<div class="card" style="margin-top:14px"><h3>Lots expiring within 90 days <span class="small muted" style="font-weight:400">${ex.length} lot${ex.length > 1 ? 's' : ''}, ${pesoK(sum(ex, x => x.qty * x.it.cost))} at cost</span></h3>
    ${table([{ h: 'Item', v: x => `<a href="#item-${esc(x.it.code)}">${esc(x.it.short || x.it.name)}</a>` }, { h: 'Lot', v: x => esc(x.lot) }, { h: 'Warehouse', v: x => esc(x.wh) }, { h: 'Qty', num: 1, v: x => qty(x.qty) }, { h: 'Expiry', v: x => expTag(x.exp) }], ex.slice(0, 8))}
    ${ex.length > 8 ? `<p class="small muted" style="margin:8px 0 0">${ex.length - 8} more. Sell these first or return them to the supplier.</p>` : ''}</div>` : ''; })()}
  <div class="grid half" style="margin-top:14px">
    <div class="card"><h3>Top items, last 90 days</h3>
      ${hb(top.map(([c, v]) => [item(c)?.short || c, v.amt, ` <span class="small muted">${(v.gp / v.amt * 100).toFixed(0)}% GM</span>`]), top[0]?.[1].amt || 1, pesoK)}
    </div>
    <div class="card"><h3>Sales by category, last 90 days</h3>${hb(cats, cats[0]?.[1] || 1, pesoK)}</div>
  </div>
  <p class="small muted" style="margin-top:16px">Demo figures are generated sample data. Replace them under Settings, or start entering your own documents.</p>`;
}
function drawBC() {
  const box = $('#chartBC'); if (!box) return;
  const T = todayISO(); const months = []; let m = monthKey(T);
  for (let i = 0; i < 6; i++) { months.unshift(m); m = monthKey(addDays(m + '-01', -1)); }
  const data = months.map(k => ({ k, b: sum(db.invoices.filter(i => monthKey(i.date) === k), i => i.total), c: sum(db.receipts.filter(r => monthKey(r.date) === k), r => r.amount) }));
  const draw = () => {
    const W = box.clientWidth, H = box.clientHeight; if (W < 60 || H < 60) return; const L = W < 520 ? 54 : 62, B = 26, top = 10;
    const max = Math.max(...data.flatMap(d => [d.b, d.c]), 1), step = Math.pow(10, Math.floor(Math.log10(max))), nice = Math.ceil(max / step) * step;
    const y = v => top + (H - top - B) * (1 - v / nice), gw = (W - L) / data.length, bw = Math.min(28, gw / 3);
    let s = '';
    for (let t = 0; t <= 4; t++) { const v = nice * t / 4; s += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${pesoK(v)}</text>`; }
    data.forEach((d, i) => {
      const cx = L + gw * i + gw / 2;
      [[d.b, 'var(--s1)', -bw - 1], [d.c, 'var(--s2)', 1]].forEach(([v, col, off]) => { const h = Math.max(0, y(0) - y(v));
        s += `<path d="M${cx + off} ${y(0)}v-${Math.max(h - 4, 0)}q0-4 4-4h${bw - 8}q4 0 4 4v${Math.max(h - 4, 0)}z" fill="${col}"/>`; });
      s += `<text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="12" fill="var(--muted)">${monthLabel(d.k)}${d.k === monthKey(T) ? ' (MTD)' : ''}</text>`;
      s += `<rect x="${L + gw * i}" y="${top}" width="${gw}" height="${H - top - B}" fill="transparent" data-tip="${esc(`${monthLabel(d.k)} ${d.k.slice(0, 4)}: billed ${peso(d.b)}, collected ${peso(d.c)}`)}"/>`;
    });
    box.innerHTML = `<svg role="img" aria-label="Billed versus collected by month">${s}</svg>`;
  };
  const ro = new ResizeObserver(draw); ro.observe(box);
}
