// ===== Utilities =====
// Some browsers block storage for pages inside another site (the Google Apps Script web link is one).
// Then the app keeps its data in memory for this visit and gets everything back from the Google Sheet.
const memStore = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
const safeStore = n => { try { const s = window[n]; s.setItem('wms-t', '1'); s.removeItem('wms-t'); return s; } catch (e) { return null; } };
const STORE_OK = !!safeStore('localStorage');
const localStorage = safeStore('localStorage') || memStore(), sessionStorage = safeStore('sessionStorage') || memStore();
const indexedDB = (() => { try { return window.indexedDB; } catch (e) { return undefined; } })();
const KEY = 'wms-ph-v1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = n => Math.round((+n || 0) * 100) / 100;
const peso = n => '₱' + (+n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pesoK = n => { n = +n || 0; const a = Math.abs(n); return '₱' + (a >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : a >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : n.toLocaleString('en-PH', { maximumFractionDigits: 0 })); };
const qty = n => (+n || 0).toLocaleString('en-PH', { maximumFractionDigits: 2 });
const fx = (n, d = 4) => (+n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: d });
const pad = (n, l = 6) => String(n).padStart(l, '0');
const iso = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const todayISO = () => iso(new Date());
const addDays = (d, n) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return iso(x); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
const fdate = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const monthKey = d => d.slice(0, 7);
const monthLabel = k => new Date(k + '-01T00:00:00').toLocaleDateString('en-PH', { month: 'short' });
const sum = (a, f = x => x) => a.reduce((s, x) => s + (+f(x) || 0), 0);
const by = (a, k) => Object.fromEntries(a.map(x => [x[k], x]));

let db = null;
const who = () => (typeof currentUser !== 'undefined' && currentUser) ? currentUser.username : 'system';
function save() { if (!db) return false; try { localStorage.setItem(KEY, JSON.stringify(db)); if (typeof scheduleSnap === 'function' && currentUser) scheduleSnap(); if (typeof SYNC !== 'undefined' && SYNC.on) schedulePush(); return true; } catch (e) { if (e && /quota/i.test(e.name + e.message) && typeof toast === 'function') toast('Browser storage is full. Copy a backup and remove some photos.'); return false; } }
function nextNo(p) { db.seq[p] = (db.seq[p] || 0) + 1; return p + '-' + pad(db.seq[p]); }
const item = c => db.items.find(i => i.code === c);
const cust = c => db.customers.find(x => x.code === c);
const supp = c => db.suppliers.find(x => x.code === c);
const curr = c => db.currencies.find(x => x.code === c);
const term = c => db.terms.find(x => x.code === c);
const dest = c => db.destinations.find(x => x.code === c);
const truck = c => db.trucks.find(x => x.plate === c);
const emp = c => db.employees.find(x => x.code === c);

// chain discount: price less disc1..disc5 applied one after another
const netPrice = (price, disc = []) => r2(disc.reduce((p, d) => p * (1 - (+d || 0) / 100), +price || 0));
const discLabel = disc => disc.filter(d => +d).map(d => d + '%').join(' + ');

// ===== Inventory movement =====
// Every quantity change goes through move(): it keeps the total, the per-warehouse stock and, for lot-tracked
// items, the lots (consumed first-expiry-first-out). It returns the lots it took, so they can travel with a delivery.
const defWh = () => db.settings.defWh || db.warehouses?.[0]?.code || 'MAIN';
const whName = c => db.warehouses.find(w => w.code === c)?.name || c;
const stockAt = (it, wh) => wh ? (it.stock?.[wh] || 0) : it.onHand;
function fefo(it, wh) { return (it.lots || []).filter(l => l.wh === wh && l.qty > 0).sort((a, b) => (a.exp || '9999').localeCompare(b.exp || '9999') || (a.lot || '').localeCompare(b.lot || '')); }
function move(date, code, type, ref, q, cost, o = {}) {
  const it = item(code); if (!it) return [];
  const wh = o.wh || defWh(); it.stock ||= {};
  it.onHand = r2(it.onHand + q); it.stock[wh] = r2((it.stock[wh] || 0) + q);
  let took = [];
  if (it.lotTracked) {
    it.lots ||= [];
    if (q > 0) { const lot = o.lot || ref, exp = o.exp || ''; const ex = it.lots.find(l => l.wh === wh && l.lot === lot && l.exp === exp); if (ex) ex.qty = r2(ex.qty + q); else it.lots.push({ wh, lot, exp, qty: q }); took = [{ lot, exp, qty: q }]; }
    else if (q < 0) { let need = -q; for (const l of (o.lot ? it.lots.filter(x => x.wh === wh && x.lot === o.lot && x.qty > 0) : []).concat(fefo(it, wh))) { if (need <= 0) break; const t = Math.min(need, l.qty); if (t <= 0) continue; l.qty = r2(l.qty - t); need = r2(need - t); took.push({ lot: l.lot, exp: l.exp, qty: t }); }
      it.lots = it.lots.filter(l => l.qty > 0.0001); }
  }
  db.moves.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date, item: code, type, ref, qty: q, cost: r2(cost ?? it.cost), bal: it.onHand, wh, lot: took.map(t => t.lot).join(', '), user: who() });
  return took;
}

// ===== Purchasing =====
// Landed cost: each line's peso value = qty x foreign price x rate; charges (freight, insurance, duty, brokerage, other)
// are allocated to lines by their share of the peso value.
function poCalc(po) {
  const rate = +po.rate || 1;
  const lines = po.lines.map(l => ({ ...l, fcAmt: r2(l.qty * l.fc), php: r2(l.qty * l.fc * rate) }));
  const goods = sum(lines, l => l.php), fcTotal = sum(lines, l => l.fcAmt);
  const ch = typeof poCharges === 'function' ? poCharges(po) : po.charges || {}; const charges = r2(sum(Object.values(ch)));
  lines.forEach(l => { l.alloc = goods ? r2(charges * l.php / goods) : 0; l.landed = l.qty ? r2((l.php + l.alloc) / l.qty) : 0; });
  return { lines, goods: r2(goods), fcTotal: r2(fcTotal), charges, landed: r2(goods + charges) };
}
function poStatus(po) {
  if (po.status === 'Cancelled' || po.status === 'Draft') return po.status;
  const t = sum(po.lines, l => l.qty), r = sum(po.lines, l => l.recv || 0);
  return r <= 0 ? 'Ordered' : r < t ? 'Partially received' : 'Received';
}
function createPO(d) {
  const po = { no: nextNo('PO'), user: who(), at: new Date().toISOString(), date: d.date, supplier: d.supplier, currency: d.currency, rate: +d.rate, eta: d.eta, status: d.status || 'Ordered', ref: d.ref || '', notes: d.notes || '',
    charges: { freight: +d.charges?.freight || 0, insurance: +d.charges?.insurance || 0, duty: +d.charges?.duty || 0, brokerage: +d.charges?.brokerage || 0, other: +d.charges?.other || 0 },
    lines: d.lines.filter(l => l.item && +l.qty > 0).map(l => ({ item: l.item, qty: +l.qty, fc: +l.fc, recv: 0 })) };
  db.pos.push(po); return po;
}
function receivePO(no, date, got, by = '', notes = '', opt = {}) {
  const po = db.pos.find(p => p.no === no); const calc = poCalc(po);
  const lines = [];
  po.lines.forEach((l, i) => {
    const q = Math.min(+got[i] || 0, l.qty - (l.recv || 0)); if (q <= 0) return;
    const landed = calc.lines[i].landed, it = item(l.item);
    // moving weighted average cost
    const oh = Math.max(it.onHand, 0); it.cost = r2((oh * it.cost + q * landed) / (oh + q)); it.cos = it.cost;
    l.recv = (l.recv || 0) + q; lines.push({ item: l.item, qty: q, landed, lot: (opt.lots || [])[i] || '', exp: (opt.exps || [])[i] || '' });
  });
  if (!lines.length) return null;
  const rr = { no: nextNo('RR'), user: who(), at: new Date().toISOString(), date, po: no, supplier: po.supplier, by, notes, lines, wh: opt.wh || defWh() };
  db.rrs.push(rr); lines.forEach(l => { if (item(l.item).lotTracked && !l.lot) l.lot = rr.no; move(date, l.item, 'Receipt', rr.no, l.qty, l.landed, { wh: rr.wh, lot: l.lot, exp: l.exp }); });
  return rr;
}

// ===== Sales and delivery =====
function soDelivered(so, li) { return sum(db.drs.filter(d => d.so === so.no && d.status !== 'Cancelled'), d => sum(d.lines.filter(x => x.li === li), x => x.qty)); }
function soStatus(so) {
  if (so.status === 'Cancelled') return 'Cancelled';
  if (so.hold) return 'Credit hold';
  const t = sum(so.lines, l => l.qty), d = so.lines.reduce((a, l, i) => a + soDelivered(so, i), 0);
  return d <= 0 ? 'Open' : d < t ? 'Partially delivered' : 'Delivered';
}
function createSO(d) {
  const c = cust(d.customer);
  const so = { no: nextNo('SO'), user: who(), at: new Date().toISOString(), date: d.date, customer: d.customer, terms: d.terms || c.terms, destination: d.destination || c.destination, deliver: d.deliver || d.date, po: d.po || '', rep: d.rep || c.rep || '', notes: d.notes || '', status: 'Open',
    lines: d.lines.filter(l => l.item && +l.qty > 0).map(l => { const it = item(l.item); return { item: l.item, qty: +l.qty, price: +(l.price ?? it.price), disc: (l.disc || it.disc).map(Number) }; }) };
  db.sos.push(so); return so;
}
// Loading a delivery deducts stock (stock leaves the warehouse on the truck).
function createDR(soNo, d) {
  const so = db.sos.find(s => s.no === soNo); const lines = [];
  so.lines.forEach((l, i) => {
    const rem = l.qty - soDelivered(so, i); const want = d.qtys ? Math.min(+d.qtys[i] || 0, rem) : rem;
    const wh = d.wh || defWh();
    const q = Math.min(want, Math.max(stockAt(item(l.item), wh), 0)); if (q > 0) lines.push({ li: i, item: l.item, qty: q, price: l.price, disc: l.disc, cost: item(l.item).cost });
  });
  if (!lines.length) return null;
  const dr = { no: nextNo('DR'), user: who(), at: new Date().toISOString(), date: d.date, so: soNo, customer: so.customer, truck: d.truck, driver: d.driver, helper: d.helper || '', destination: d.destination || so.destination, status: 'Loaded', delivered: '', received_by: '', invoice: '', lines, wh: d.wh || defWh() };
  db.drs.push(dr); lines.forEach(l => { l.lots = move(d.date, l.item, 'Delivery', dr.no, -l.qty, l.cost, { wh: dr.wh }); });
  return dr;
}
function setDR(no, status, date, recBy = '') {
  const dr = db.drs.find(x => x.no === no); dr.status = status; (dr.log ||= []).push({ status, user: who(), at: new Date().toISOString() });
  if (status === 'Delivered') { dr.delivered = date; dr.received_by = recBy; }
  return dr;
}

// ===== Billing =====
function invCalc(lines) {
  const sub = r2(sum(lines, l => l.qty * netPrice(l.price, l.disc)));
  const gross = r2(sum(lines, l => l.qty * l.price));
  const vat = db.settings.vatInclusive ? r2(sub - sub / (1 + db.settings.vat)) : r2(sub * db.settings.vat);
  const total = db.settings.vatInclusive ? sub : r2(sub + vat);
  return { gross, disc: r2(gross - sub), sub, vat, total };
}
function createInvoice(drNo, date) {
  const dr = db.drs.find(x => x.no === drNo); if (dr.invoice) return null;
  const so = db.sos.find(s => s.no === dr.so); const t = term(so.terms) || { days: 0 };
  const lines = dr.lines.map(l => ({ item: l.item, qty: l.qty, price: l.price, disc: l.disc, cost: l.cost }));
  const c = invCalc(lines);
  const inv = { no: nextNo('SI'), user: who(), at: new Date().toISOString(), date, dr: drNo, so: so.no, customer: dr.customer, terms: so.terms, due: addDays(date, t.days), lines, ...c, paid: 0, credited: 0 };
  db.invoices.push(inv); dr.invoice = inv.no; return inv;
}
const invBal = i => i.void ? 0 : r2(i.total - i.paid - i.credited);
function invStatus(i, today = todayISO()) {
  if (i.void) return 'Void';
  const b = invBal(i); if (b <= 0.009) return i.credited >= i.total - 0.01 && !i.paid ? 'Credited' : 'Paid';
  if (i.due < today) return 'Overdue'; return i.paid || i.credited ? 'Partially paid' : 'Unpaid';
}
function returnedQty(inv, idx) { return sum(db.returns.filter(r => r.invoice === inv.no), r => sum(r.lines.filter(l => l.li === idx), l => l.qty)); }
// Customer return: credit memo against the invoice. Good stock goes back on the shelf; damaged is written off.
function createReturn(d) {
  const inv = db.invoices.find(i => i.no === d.invoice); const lines = [];
  inv.lines.forEach((l, i) => {
    const q = Math.min(+d.qtys[i] || 0, l.qty - returnedQty(inv, i)); if (q <= 0) return;
    lines.push({ li: i, item: l.item, qty: q, price: l.price, disc: l.disc, cost: l.cost, cond: d.conds[i] || 'Good' });
  });
  if (!lines.length) return null;
  const c = invCalc(lines);
  const rt = { no: nextNo('CM'), user: who(), at: new Date().toISOString(), date: d.date, invoice: inv.no, customer: inv.customer, reason: d.reason || '', lines, amount: c.total };
  db.returns.push(rt);
  const apply = Math.min(rt.amount, invBal(inv)); inv.credited = r2(inv.credited + apply); rt.applied = r2(apply); rt.unapplied = r2(rt.amount - apply);
  const dr = db.drs.find(x => x.no === inv.dr), wh = d.wh || dr?.wh || defWh();
  lines.forEach(l => { const src = dr?.lines.find(x => x.item === l.item)?.lots?.[0] || {}; const o = { wh, lot: src.lot || rt.no, exp: src.exp || '' };
    move(d.date, l.item, 'Return', rt.no, l.qty, l.cost, o); if (l.cond !== 'Good') move(d.date, l.item, 'Write-off', rt.no, -l.qty, l.cost, o); });
  rt.wh = wh;
  return rt;
}

// ===== Collections =====
function createReceipt(d) {
  const applied = d.applied.filter(a => +a.amt > 0).map(a => ({ inv: a.inv, amt: r2(a.amt) }));
  applied.forEach(a => { const i = db.invoices.find(x => x.no === a.inv); a.amt = Math.min(a.amt, invBal(i)); i.paid = r2(i.paid + a.amt); });
  const amt = r2(+d.amount || sum(applied, a => a.amt));
  const or = { no: nextNo('OR'), user: who(), at: new Date().toISOString(), date: d.date, customer: d.customer, method: d.method, ref: d.ref || '', bank: d.bank || '', amount: amt, applied, unapplied: r2(amt - sum(applied, a => a.amt)), by: d.by || '' };
  db.receipts.push(or); return or;
}
function autoApply(custCode, amount) {
  let left = +amount || 0;
  return db.invoices.filter(i => i.customer === custCode && invBal(i) > 0.009).sort((a, b) => a.due.localeCompare(b.due))
    .map(i => { const a = Math.min(left, invBal(i)); left = r2(left - a); return { inv: i.no, amt: r2(a) }; });
}
function aging(today = todayISO(), filter = () => true) {
  const b = { 'Current': 0, '1–30': 0, '31–60': 0, '61–90': 0, 'Over 90': 0 };
  db.invoices.filter(filter).forEach(i => {
    const bal = invBal(i); if (bal <= 0.009) return; const od = daysBetween(i.due, today);
    b[od <= 0 ? 'Current' : od <= 30 ? '1–30' : od <= 60 ? '31–60' : od <= 90 ? '61–90' : 'Over 90'] += bal;
  });
  return b;
}
function adjustStock(code, date, newQty, reason, wh = defWh(), lot = '', exp = '') {
  const it = item(code); const diff = r2(newQty - stockAt(it, wh)); if (!diff) return;
  move(date, code, 'Adjustment', reason || 'Count', diff, it.cost, { wh, lot: diff > 0 ? (lot || 'ADJ-' + date) : lot, exp });
}
// ===== Warehouse transfers =====
function createTransfer(d) {
  const lines = d.lines.filter(l => l.item && +l.qty > 0).map(l => ({ item: l.item, qty: Math.min(+l.qty, Math.max(stockAt(item(l.item), d.from), 0)) })).filter(l => l.qty > 0);
  if (!lines.length || d.from === d.to) return null;
  const t = { no: nextNo('ST'), user: who(), at: new Date().toISOString(), date: d.date, from: d.from, to: d.to, truck: d.truck || '', notes: d.notes || '', lines };
  lines.forEach(l => { const it = item(l.item); const took = move(d.date, l.item, 'Transfer out', t.no, -l.qty, it.cost, { wh: d.from });
    if (it.lotTracked && took.length) took.forEach(k => move(d.date, l.item, 'Transfer in', t.no, k.qty, it.cost, { wh: d.to, lot: k.lot, exp: k.exp }));
    else move(d.date, l.item, 'Transfer in', t.no, l.qty, it.cost, { wh: d.to }); l.lots = took; });
  (db.transfers ||= []).push(t); return t;
}
// ===== Accounts payable (foreign suppliers) =====
// The supplier bill is the received goods at the PO's foreign price. Paying at a different rate gives a realized FX gain or loss.
function apOf(po) {
  const fc = r2(sum(po.lines, l => (l.recv || 0) * l.fc) - sum((db.supReturns || []).filter(s => s.po === po.no), s => s.fc));
  const paid = r2(sum((db.apPays || []).filter(p => p.po === po.no && !p.void), p => p.fc));
  const rr = db.rrs.filter(r => r.po === po.no).map(r => r.date).sort()[0] || po.date;
  return { fc, paid, bal: r2(fc - paid), due: addDays(rr, term(supp(po.supplier)?.terms)?.days || 30), first: rr };
}
function createAPPay(d) {
  const po = db.pos.find(p => p.no === d.po), a = apOf(po); const fc = r2(Math.min(+d.fc, a.bal)); if (!(fc > 0)) return null;
  const booked = r2(fc * po.rate), php = r2(fc * +d.rate);
  const p = { no: nextNo('PV'), user: who(), at: new Date().toISOString(), date: d.date, supplier: po.supplier, po: po.no, currency: po.currency, fc, rate: +d.rate, php, booked, fx: r2(booked - php), method: d.method || 'Bank transfer', ref: d.ref || '' };
  (db.apPays ||= []).push(p); return p;
}
// ===== Customer advances (unapplied receipts and credit memos) =====
const custCredit = c => r2(sum(db.receipts.filter(r => r.customer === c && !r.void), r => r.unapplied || 0) + sum(db.returns.filter(r => r.customer === c), r => r.unapplied || 0) - sum((db.creditApps || []).filter(a => a.customer === c), a => a.amount));
function applyCredit(customer, date) {
  const avail = custCredit(customer); if (avail <= 0.009) return null;
  const applied = autoApply(customer, avail).filter(a => a.amt > 0); if (!applied.length) return null;
  applied.forEach(a => { const i = db.invoices.find(x => x.no === a.inv); i.paid = r2(i.paid + a.amt); });
  const ca = { no: nextNo('CA'), user: who(), at: new Date().toISOString(), date, customer, applied, amount: r2(sum(applied, a => a.amt)) };
  (db.creditApps ||= []).push(ca); return ca;
}
// ===== Voids =====
function voidInvoice(no, reason) {
  const i = db.invoices.find(x => x.no === no);
  if (i.void || i.paid > 0 || i.credited > 0) return 'Only an invoice with no payments or returns can be voided.';
  i.void = { by: who(), at: new Date().toISOString(), reason, orig: { lines: i.lines, gross: i.gross, disc: i.disc, sub: i.sub, vat: i.vat, total: i.total } };
  Object.assign(i, { lines: [], gross: 0, disc: 0, sub: 0, vat: 0, total: 0 });
  const dr = db.drs.find(d => d.no === i.dr); if (dr) dr.invoice = '';
  return '';
}
function voidReceipt(no, reason) {
  const r = db.receipts.find(x => x.no === no); if (r.void) return 'Already void.';
  if ((r.unapplied || 0) > 0.009 && custCredit(r.customer) < r.unapplied - 0.01) return 'The advance on this receipt was already applied to invoices.';
  r.applied.forEach(a => { const i = db.invoices.find(x => x.no === a.inv); i.paid = r2(i.paid - a.amt); });
  r.void = { by: who(), at: new Date().toISOString(), reason, orig: { amount: r.amount, applied: r.applied, unapplied: r.unapplied } };
  Object.assign(r, { amount: 0, applied: [], unapplied: 0 });
  return '';
}
// ===== Barcodes =====
function ean13(seed) { let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0; const body = '480' + String(h % 1e9).padStart(9, '0');
  const ck = (10 - body.split('').reduce((s, d, i) => s + (+d) * (i % 2 ? 3 : 1), 0) % 10) % 10; return body + ck; }
const byBarcode = code => db.items.find(i => i.barcode && i.barcode === String(code).trim());
// ===== Lots and expiry =====
const SHELF = { 'First aid': 900, 'Personal care': 720, Beverages: 300, Snacks: 240, 'Baby care': 540 };
function expiryState(exp, today = todayISO()) { if (!exp) return ''; const d = daysBetween(today, exp); return d < 0 ? 'Expired' : d <= 90 ? 'Expiring' : 'OK'; }
function expiringLots(days = 90) { const T = todayISO(), out = []; db.items.forEach(it => (it.lots || []).forEach(l => { if (l.exp && l.qty > 0 && daysBetween(T, l.exp) <= days) out.push({ it, ...l, days: daysBetween(T, l.exp) }); })); return out.sort((a, b) => a.exp.localeCompare(b.exp)); }
// ===== Upgrade data saved by earlier versions =====
function migrate() {
  if (!db.warehouses) db.warehouses = [{ code: 'MAIN', name: 'Main warehouse – Muntinlupa', address: db.settings.address }, { code: 'CEB', name: 'Cebu branch – Mandaue', address: 'A. S. Fortuna St., Mandaue City, Cebu' }];
  if (db.users?.some(u => u.demo) && !db.users.some(u => u.role === 'Owner') && typeof makeUser === 'function') db.users.push(makeUser('owner', 'Business Owner', 'Owner', 'owner123', 1));
  db.transfers ||= []; db.apPays ||= []; db.creditApps ||= []; db.supReturns ||= []; db.counts ||= []; db.audit ||= [];
  db.items.forEach(it => {
    if (!it.stock) it.stock = { [defWh()]: it.onHand };
    if (it.lotTracked === undefined) { it.lotTracked = !!SHELF[it.desc]; if (it.lotTracked && it.onHand > 0) it.lots = [{ wh: defWh(), lot: 'BEG-BAL', exp: '', qty: it.onHand }]; }
    if (!it.barcode) it.barcode = ean13(it.code);
  });
  db.moves.forEach(m => { m.wh ||= defWh(); });
  db.attendance ||= []; db.payrolls ||= []; db.holidays ||= HOLIDAYS_2026.map(h => ({ ...h }));
  const RATE = { Driver: ['Daily', 750, '05:00', '14:00'], Helper: ['Daily', 695, '05:00', '14:00'], Sales: ['Monthly', 24000, '08:00', '17:00'], Warehouse: ['Monthly', 21000, '07:00', '16:00'], Collector: ['Daily', 720, '08:00', '17:00'] };
  db.employees.forEach(e => { if (!e.rateType) { const r = RATE[e.role] || ['Daily', 695, '08:00', '17:00']; Object.assign(e, { rateType: r[0], rate: r[1], shiftIn: r[2], shiftOut: r[3] }); }
    if (e.leave === undefined) e.leave = 5; }); // new employees have no PIN until one is set (Attendance > Set PIN)
  [['2020', 'Accrued import charges', 'Liability'], ['2200', 'Customer advances', 'Liability'], ['2300', 'SSS, PhilHealth and Pag-IBIG payable', 'Liability'], ['2310', 'Withholding tax payable', 'Liability'], ['3000', 'Owner\'s equity – opening balances', 'Equity'], ['3100', 'Retained earnings', 'Equity'], ['5200', 'Salaries and wages', 'Expense'], ['5210', 'Employer SSS, PhilHealth and Pag-IBIG', 'Expense']].forEach(([code, name, type]) => { if (!db.accounts.some(a => a.code === code)) db.accounts.push({ code, name, type }); });
  db.accounts.sort((a, b) => a.code.localeCompare(b.code));
}
