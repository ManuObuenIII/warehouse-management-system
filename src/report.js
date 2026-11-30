// ===== Inventory movement report (custom date range) =====
// Replays the stock ledger per item. Values use the moving-average cost in force at each point in time.
function invReport(from, to) {
  const moves = db.moves.map((m, i) => ({ ...m, i })).sort((a, b) => a.date.localeCompare(b.date) || a.i - b.i);
  const st = {};
  const W = ui.rep?.wh || '';
  db.items.forEach(it => st[it.code] = { q: 0, avg: it.cost, begQ: 0, begV: 0, rec: 0, recV: 0, del: 0, delV: 0, ret: 0, retV: 0, wo: 0, woV: 0, adj: 0, adjV: 0, trf: 0, trfV: 0, endQ: 0, endV: 0, began: false });
  const snapBeg = s => { if (!s.began) { s.begQ = s.q; s.begV = s.q * s.avg; s.began = true; } };
  for (const m of moves) {
    const s = st[m.item]; if (!s) continue;
    if (m.date > to) break;
    if (m.date >= from) snapBeg(s);
    if (m.type === 'Opening' && s.q <= 0) s.avg = m.cost;
    if ((m.type === 'Receipt' || m.type === 'Opening') && m.qty > 0) { s.tot = s.tot || 0; const oh = Math.max(s.tot, 0); s.avg = (oh * s.avg + m.qty * m.cost) / (oh + m.qty); }
    s.tot = r2((s.tot || 0) + m.qty);
    if (W && (m.wh || defWh()) !== W) continue;
    s.q = r2(s.q + m.qty);
    if (m.date < from) continue;
    const v = m.qty * (m.type === 'Receipt' ? m.cost : s.avg);
    if (m.type === 'Receipt' || m.type === 'Opening') { s.rec += m.qty; s.recV += v; }
    else if (m.type === 'Delivery') { s.del -= m.qty; s.delV -= v; }
    else if (m.type === 'Return') { s.ret += m.qty; s.retV += v; }
    else if (m.type === 'Write-off') { s.wo -= m.qty; s.woV -= v; }
    else if (m.type === 'Transfer in' || m.type === 'Transfer out') { s.trf += m.qty; s.trfV += v; }
    else { s.adj += m.qty; s.adjV += v; }
  }
  return db.items.map(it => { const s = st[it.code]; snapBeg(s); s.endQ = s.q; s.endV = s.q * s.avg; return { it, ...s }; });
}
function repRows() {
  const r = ui.rep; let rows = invReport(r.from, r.to);
  rows = rows.filter(x => (r.cat === 'All' || x.it.desc === r.cat) && match('rep', `${x.it.code} ${x.it.name} ${x.it.brand}`));
  if (r.moving) rows = rows.filter(x => x.rec || x.del || x.ret || x.wo || x.adj || x.trf);
  return rows;
}
function pageReport() {
  const T = todayISO(); ui.rep ||= { from: monthKey(T) + '-01', to: T, cat: 'All', moving: false, show: 'both' };
  const r = ui.rep; if (r.from > r.to) [r.from, r.to] = [r.to, r.from];
  const rows = repRows(), tot = k => sum(rows, x => x[k]);
  const cats = [...new Set(db.items.map(i => i.desc))];
  const presets = [['This month', monthKey(T) + '-01', T], ['Last month', monthKey(addDays(monthKey(T) + '-01', -1)) + '-01', addDays(monthKey(T) + '-01', -1)],
    ['Last 30 days', addDays(T, -29), T], ['Year to date', T.slice(0, 4) + '-01-01', T]];
  const cell = (q, v) => `${r.show !== 'value' ? `<div>${q ? qty(q) : '—'}</div>` : ''}${r.show !== 'qty' ? `<div class="${r.show === 'both' ? 'small muted' : ''}">${v ? peso(v) : '—'}</div>` : ''}`;
  const cols = [['Beginning', 'begQ', 'begV'], ['Received', 'rec', 'recV'], ['Delivered', 'del', 'delV'], ['Customer returns', 'ret', 'retV'], ['Written off', 'wo', 'woV'], ['Transfers in/out', 'trf', 'trfV'], ['Adjustments', 'adj', 'adjV'], ['Ending', 'endQ', 'endV']];
  return `${pageHead('Inventory report', `Beginning to ending inventory from ${fdate(r.from)} to ${fdate(r.to)}. Values at moving-average landed cost.`, `<button class="btn" data-act="rep-csv">Download CSV</button><button class="btn" data-act="rep-copy">Copy for Excel</button><button class="btn pri" data-act="print">Print</button>`)}
  <div class="card noprint" style="margin-bottom:14px"><div class="form">
    <label class="f"><span>From</span><input type="date" data-rep="from" value="${r.from}"></label><label class="f"><span>To</span><input type="date" data-rep="to" value="${r.to}"></label>
    <label class="f"><span>Warehouse</span><select data-rep="wh">${whOpts(r.wh || '', true)}</select></label>
    <label class="f"><span>Category</span><select data-rep="cat"><option>All</option>${cats.map(c => `<option ${c === r.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label class="f"><span>Show</span><select data-rep="show">${[['both', 'Quantity and value'], ['qty', 'Quantity only'], ['value', 'Value only']].map(([v, l]) => `<option value="${v}" ${r.show === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="f"><span>Search</span><input type="search" data-q="rep" value="${esc(ui.q.rep || '')}" placeholder="Code or name"></label>
    <label class="ck"><input type="checkbox" data-rep="moving" ${r.moving ? 'checked' : ''}> Only items that moved</label></div>
    <div class="toolbar" style="margin:10px 0 0">${presets.map(([l, a, b]) => `<button class="btn sm ${r.from === a && r.to === b ? 'pri' : ''}" data-act="rep-preset" data-a="${a}" data-b="${b}">${l}</button>`).join('')}</div></div>
  <div class="printhead"><h2>${esc(db.settings.company)} · Inventory report</h2><p>${fdate(r.from)} to ${fdate(r.to)}${r.cat !== 'All' ? ' · ' + esc(r.cat) : ''} · printed ${fdate(T)}</p></div>
  <div class="grid kpis" style="margin-bottom:14px">${[['Beginning inventory', 'begV', 'begQ'], ['Received', 'recV', 'rec'], ['Delivered (cost of sales)', 'delV', 'del'], ['Ending inventory', 'endV', 'endQ']].map(([l, v, q]) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${pesoK(tot(v))}</div><div class="d">${qty(tot(q))} units</div></div>`).join('')}</div>
  <div class="card"><div class="scroll"><table class="rep"><thead><tr><th>Item</th><th>Unit</th>${cols.map(c => `<th class="num">${c[0]}</th>`).join('')}</tr></thead><tbody>
  ${rows.map(x => `<tr><td><a href="#item-${esc(x.it.code)}">${esc(x.it.code)}</a><div class="small muted">${esc(x.it.name)}</div></td><td>${esc(x.it.unit)}</td>${cols.map((c, i) => { const [, q, v] = c; return `<td class="num ${i === 0 || i === 7 ? 'strong' : ''}" data-l="${c[0]}">${cell(x[q], x[v])}</td>`; }).join('')}</tr>`).join('')}
  </tbody><tfoot><tr><th colspan="2">Total · ${rows.length} item${rows.length === 1 ? '' : 's'}</th>${cols.map(([, q, v]) => `<th class="num">${r.show !== 'value' ? `<div>${qty(tot(q))}</div>` : ''}${r.show !== 'qty' ? `<div>${peso(tot(v))}</div>` : ''}</th>`).join('')}</tr></tfoot></table></div>
  ${rows.length ? '' : '<div class="empty">No items match.</div>'}
  <p class="small muted">Beginning + received − delivered + returns − written off ± transfers ± adjustments = ending. With all warehouses, transfers net to zero. Damaged returns appear in both returns and written off.</p></div>`;
}
function repCSV() {
  const r = ui.rep, rows = repRows();
  const head = ['Code', 'Name', 'Category', 'Unit', 'Beginning qty', 'Beginning value', 'Received qty', 'Received value', 'Delivered qty', 'Delivered value', 'Returns qty', 'Returns value', 'Written off qty', 'Written off value', 'Transfer qty', 'Transfer value', 'Adjustment qty', 'Adjustment value', 'Ending qty', 'Ending value'];
  const q = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v;
  const lines = [[`Inventory report ${r.from} to ${r.to}`], head, ...rows.map(x => [x.it.code, x.it.name, x.it.desc, x.it.unit, ...[['begQ', 'begV'], ['rec', 'recV'], ['del', 'delV'], ['ret', 'retV'], ['wo', 'woV'], ['trf', 'trfV'], ['adj', 'adjV'], ['endQ', 'endV']].flatMap(([a, b]) => [r2(x[a]), r2(x[b])])])];
  return lines.map(l => l.map(q).join(',')).join('\n');
}
