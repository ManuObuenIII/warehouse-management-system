// ===== Navigation, routing and events =====
const IC = {
  dashboard: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 8h6V4h-6z', catalog: 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10', 'inventory-report': 'M5 3h10l4 4v14H5zM9 13h6M9 17h6M9 9h2',
  ledger: 'M4 6h16M4 12h16M4 18h10', 'purchase-orders': 'M3 5h2l2 11h11l2-8H7M9 20a1 1 0 1 0 .01 0M17 20a1 1 0 1 0 .01 0', receiving: 'M12 3v12m0 0-4-4m4 4 4-4M4 17v3h16v-3',
  'sales-orders': 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', deliveries: 'M2 7h11v9H2zM13 10h4l4 4v2h-8M6 19a2 2 0 1 0 .01 0M17 19a2 2 0 1 0 .01 0', invoices: 'M6 2h9l4 4v16H6zM9 12h7M9 16h7M9 8h3',
  returns: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3', collections: 'M3 7h18v10H3zM12 12a2 2 0 1 0 .01 0M6 10v4M18 10v4', receivables: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  masters: 'M4 5h16v4H4zM4 11h16v4H4zM4 17h16v3H4z', setup: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  warehouses: 'M3 21V8l9-5 9 5v13M7 21v-8h10v8M7 17h10', payables: 'M3 6h18v12H3zM3 10h18M7 15h3', accounting: 'M5 3h14v18H5zM8 7h8M8 11h2M12 11h2M16 11h0M8 15h2M12 15h2M8 18h6',
  attendance: 'M4 5h16v15H4zM4 9h16M8 3v4M16 3v4M8 13l2 2 4-4', payroll: 'M2 7h20v10H2zM12 9.5a2.5 2.5 0 1 0 .01 0M6 12h.01M18 12h.01', clock: 'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2',
  scan: 'M3 7V4h3M18 4h3v3M21 17v3h-3M6 20H3v-3M7 8v8M10 8v8M13 8v8M16 8v8',
  counts: 'M9 4h6v3H9zM6 5H4v16h16V5h-2M8 12l2 2 4-4M8 17h8', analysis: 'M4 20V4M4 20h16M8 16l4-5 3 3 5-7', audit: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6zM9 12l2 2 4-4',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10', key: 'M15 7a4 4 0 1 1-3.5 6L5 19.5V22H2v-3l6.5-6.5A4 4 0 0 1 15 7z', more: 'M5 12h.01M12 12h.01M19 12h.01'
};
const icon = (k, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[k] || IC.more}" stroke="currentColor" stroke-width="${k === 'more' ? 3.5 : 1.8}" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const NAV = [
  ['Overview', [['dashboard', 'Dashboard']]],
  ['Inventory', [['catalog', 'Catalog'], ['warehouses', 'Warehouses & transfers'], ['counts', 'Stock counts'], ['inventory-report', 'Inventory report'], ['ledger', 'Stock ledger']]],
  ['Purchasing', [['purchase-orders', 'Purchase orders'], ['receiving', 'Receiving'], ['payables', 'Supplier payments']]],
  ['Sales', [['sales-orders', 'Sales orders'], ['deliveries', 'Deliveries'], ['analysis', 'Sales and profit']]],
  ['Billing & collection', [['invoices', 'Invoices'], ['returns', 'Returns'], ['collections', 'Collections'], ['receivables', 'Receivables aging']]],
  ['Accounting', [['accounting', 'Journal & trial balance']]],
  ['People', [['attendance', 'Attendance'], ['payroll', 'Payroll']]],
  ['Setup', [['masters', 'Master files'], ['setup', 'Settings'], ['audit', 'Audit trail']]]];
const PAGES = { dashboard: pageDashboard, catalog: pageCatalog, ledger: pageLedger, 'inventory-report': pageReport, 'purchase-orders': pagePOs, receiving: pageReceiving, 'sales-orders': pageSOs, deliveries: pageDeliveries,
  invoices: pageInvoices, returns: pageReturns, collections: pageCollections, receivables: pageReceivables, masters: pageMasters, setup: pageSettings,
  warehouses: pageWarehouses, payables: pagePayables, accounting: pageJournal, attendance: pageAttendance, payroll: pagePayroll, counts: pageCounts, analysis: pageAnalysis, audit: pageAudit };
function badge(k) {
  if (k === 'catalog') return db.items.filter(i => i.active && i.onHand <= i.reorder).length;
  if (k === 'receiving') return db.pos.filter(p => ['Ordered', 'Partially received'].includes(poStatus(p)) && p.eta <= todayISO()).length;
  if (k === 'sales-orders') return db.sos.filter(s => ['Open', 'Partially delivered'].includes(soStatus(s))).length;
  if (k === 'deliveries') return db.drs.filter(d => ['Loaded', 'In transit'].includes(d.status)).length;
  if (k === 'invoices') return db.drs.filter(d => d.status === 'Delivered' && !d.invoice).length;
  if (k === 'receivables') return db.invoices.filter(i => invStatus(i) === 'Overdue').length;
  if (k === 'payables') return db.pos.filter(p => { const a = apOf(p); return a.bal > 0.009 && a.due && a.due <= todayISO(); }).length;
  if (k === 'warehouses') return expiringLots(30).length;
  return 0;
}
function render() {
  if (!currentUser) return;
  let h = decodeURIComponent(location.hash.slice(1)) || 'dashboard';
  let isItem = h.startsWith('item-'); let key = isItem ? 'catalog' : PAGES[h] ? h : 'dashboard';
  if (!can(key)) { if (h !== 'dashboard' && render.last !== undefined) toast(`The ${currentUser.role} role cannot open that page.`); h = 'dashboard'; isItem = false; key = 'dashboard'; try { history.replaceState(null, '', '#dashboard'); } catch (e) { } }
  $('#uchip').innerHTML = userChip() + '<span id="syncdot" class="syncdot"></span>'; syncBadge();
  $('#nav').innerHTML = NAV.map(([g, items]) => [g, items.filter(([k]) => can(k))]).filter(([, items]) => items.length).map(([g, items]) => `<div class="grp">${g}</div>${items.map(([k, l]) => { const n = badge(k); return `<a href="#${k}" class="${k === key ? 'on' : ''}" ${k === key ? 'aria-current="page"' : ''}>${icon(k)}${l}${n ? `<span class="n">${n}</span>` : ''}</a>`; }).join('')}`).join('');
  const y = window.scrollY, same = render.last === h;
  $('#bnav').innerHTML = [['dashboard', 'Home'], ['catalog', 'Inventory'], ['sales-orders', 'Sales'], ['deliveries', 'Deliver'], ['collections', 'Collect']].filter(([k]) => can(k)).slice(0, 4).map(([k, l]) => `<a href="#${k}" class="${k === key ? 'on' : ''}">${icon(k, 20)}${l}</a>`).join('') + `<button data-act="menu">${icon('more', 20)}More</button>`;
  const mn = $('#main'); mn.innerHTML = isItem ? pageItem(h.slice(5)) : PAGES[key]();
  if (!same) { mn.classList.remove('enter'); void mn.offsetWidth; mn.classList.add('enter'); }
  document.body.classList.remove('navopen');
  render.last = h; window.scrollTo(0, same ? y : 0);
  if (key === 'dashboard') drawBC();
}
function openDoc(ref) {
  const i = ref.indexOf(':'), t = ref.slice(0, i), no = ref.slice(i + 1);
  ({ po: docPO, rr: docRR, so: docSO, dr: docDR, inv: docInv, cm: docCM, or: docOR, soa: docSOA, st: docST, dm: docDM, item: c => { closeModal(); location.hash = 'item-' + c; } })[t]?.(no);
}
const ACTS = {
  close: closeModal,
  umenu: userMenu, logout: () => confirmBox('Sign out of the warehouse system?', logout), 'pw-change': () => pwForm(), 'user-new': () => userForm(), 'user-edit': b => userForm(b.dataset.u),
  menu: () => document.body.classList.add('navopen'), 'menu-close': () => document.body.classList.remove('navopen'),
  qnew: () => { const m = $('#qmenu'); if (m.innerHTML) { m.innerHTML = ''; return; }
    const list = [['so-new', 'sales-orders', 'Sales order', 'S'], ['po-new', 'purchase-orders', 'Purchase order', 'P'], ['or-new', 'collections', 'Collection (OR)', 'C'], ['ret-new', 'returns', 'Customer return', 'R'], ['item-new', 'catalog', 'Item', 'I']].filter(([a]) => canAct(a));
    m.innerHTML = `<div class="qmenu" role="menu">${list.map(([a, k, l, sc]) => `<button role="menuitem" data-act="${a}" data-closeq="1">${icon(k)}${l}<span style="margin-left:auto;color:var(--muted);font-size:12px">${sc}</span></button>`).join('') || '<div class="empty" style="padding:14px">Nothing to create for your role</div>'}</div>`; }, print: () => { try { window.print(); } catch (e) { toast('Printing is not available here.'); } },
  'item-new': () => itemForm(), 'item-edit': b => itemForm(b.dataset.code), adjust: b => adjustForm(b.dataset.code),
  'photo-del': async b => { await setPhoto(b.dataset.code, ''); commit('Photo removed. Showing the drawn picture.'); },
  'po-new': () => poForm(), 'po-edit': b => poForm(b.dataset.no),
  'po-for': b => { const it = item(b.dataset.code); const s = it.supplier || db.suppliers[0].code; const more = db.items.filter(x => x.supplier === s && x.code !== it.code && x.active && x.onHand <= x.reorder && !onOrder(x.code));
    poForm(null, { supplier: s, lines: [it, ...more].map(x => ({ item: x.code, qty: Math.ceil(x.reorder * 3 / 10) * 10, fc: 0 })).concat([{ item: '', qty: '', fc: '' }]) }); },
  'po-status': b => { const p = db.pos.find(x => x.no === b.dataset.no); const go = () => { p.status = b.dataset.s; closeModal(); commit(`${p.no} ${b.dataset.s.toLowerCase()}.`); }; b.dataset.s === 'Cancelled' ? confirmBox(`Cancel ${p.no}?`, go) : go(); },
  'rr-new': b => rrForm(b.dataset.no),
  'credit-ok': b => { const s = db.sos.find(x => x.no === b.dataset.no); confirmBox(`Approve ${s.no} for ${cust(s.customer).name}? (${s.hold.reason})`, () => { s.creditOk = { ...s.hold, by: who(), at: new Date().toISOString() }; delete s.hold; closeModal(); commit(`${s.no} approved for delivery.`); }); },
  pick: b => pickList(b.dataset.no), 'ib-new': b => billForm(b.dataset.no), 'po-close': b => closeCosts(b.dataset.no), 'sr-new': b => supRetForm(b.dataset.no),
  'cnt-new': () => cntNew(), 'cnt-open': b => { ui.countNo = b.dataset.no; ui.cntMsg = ''; render(); setTimeout(() => $('#cntin')?.focus(), 50); }, 'cnt-close': () => { ui.countNo = null; render(); },
  'cnt-show': b => { ui.cntShow = b.dataset.a; render(); }, 'cnt-post': b => cntPost(b.dataset.no), 'cnt-cam': () => scanBox(it => cntAdd(it.code), 'Scan to count'),
  'an-tab': b => { ui.an.tab = b.dataset.a; render(); }, 'an-range': b => { ui.an.from = b.dataset.a; ui.an.to = b.dataset.b; render(); },
  'an-csv': () => saveFile(`sales-analysis_${ui.an.tab}_${ui.an.from}_to_${ui.an.to}.csv`, anCSV()), 'aud-csv': () => saveFile(`audit-trail_${todayISO()}.csv`, audCSV()),
  'book-csv': b => saveFile(`${b.dataset.a}_${ui.gl.from}_to_${ui.gl.to}.csv`, bookCSV(b.dataset.a)),
  'inv-print': b => { const i = db.invoices.find(x => x.no === b.dataset.no); i.prints = (i.prints || 0) + 1; i.lastPrint = { by: who(), at: new Date().toISOString() }; audit(i.prints > 1 ? 'Reprinted invoice' : 'Printed invoice', i.no); save(); openDoc('inv:' + i.no); setTimeout(() => { try { window.print(); } catch (e) { } }, 120); },
  'st-new': () => stForm(), scan: () => scanBox(it => { location.hash = 'item-' + it.code; }),
  'pv-new': b => pvForm(b.dataset.no),
  'void-inv': b => reasonBox(`Void invoice ${b.dataset.no}?`, 'The invoice stays on file marked VOID, its number is kept, and the delivery can be billed again.', r => { const err = voidInvoice(b.dataset.no, r); if (err) { toast(err); return; } closeModal(); commit(`${b.dataset.no} voided.`); }),
  'void-or': b => reasonBox(`Void receipt ${b.dataset.no}?`, 'Payments it applied go back to the invoices as unpaid. Use this for bounced checks or receipts entered by mistake.', r => { const err = voidReceipt(b.dataset.no, r); if (err) { toast(err); return; } closeModal(); commit(`${b.dataset.no} voided.`); }),
  'credit-apply': b => { const c = b.dataset.cust, amt = custCredit(c); confirmBox(`Apply ${peso(amt)} of credit to ${cust(c).name}'s oldest open invoices?`, () => { const a = applyCredit(c, todayISO()); closeModal(); commit(a ? `${a.no}: ${peso(a.amount)} applied.` : 'Nothing to apply.'); }); },
  'gl-csv': () => saveFile(`journal_${ui.gl.from}_to_${ui.gl.to}.csv`, '\ufeff' + glCSV()),
  kiosk: () => confirmBox('Open the time clock on this device? Staff will need to sign in again afterwards.', () => { closeModal(); if (serverAuth()) { audit('Opened the time clock', ''); save(); currentUser = null; try { sessionStorage.removeItem('wms-session'); localStorage.removeItem('wms-remember'); } catch (e) { } showKiosk(); } else { logout(); showKiosk(); } }),
  'att-new': () => attForm(), 'att-edit': b => attForm(b.dataset.emp, b.dataset.d), 'pin-set': b => pinForm(b.dataset.emp),
  'pay-cut': b => { ui.pay = cutoff(b.dataset.a); render(); }, 'pay-post': () => confirmBox(`Post payroll for ${ui.pay.label}? Attendance for this period is then locked into the payroll.`, () => { const p = postPayroll(ui.pay); closeModal(); commit(p ? `${p.no} posted. Net pay ${peso(p.net)}.` : 'Already posted.'); }),
  'sync-off': () => confirmBox(serverAuth() ? 'Disconnect this device from the Google Sheet? It keeps a copy of the data but stops sharing changes. Passwords stay in the sheet, so you choose a password for this device next, and other people cannot sign in here until an Admin sets theirs.' : 'Disconnect this device from the server? It keeps a copy of the data but stops sharing changes.', () => {
    const sa = serverAuth(); if (sa) { serverLogout(); forgetBase(); } localStorage.removeItem('wms-sync'); SYNC.on = false; SYNC.offline = false; clearInterval(SYNC.poll); commit('Disconnected. This device now works on its own.');
    if (sa && currentUser) { try { sessionStorage.setItem('wms-session', currentUser.username); } catch (e) { } forcePw(currentUser, null, 'This device now works on its own and checks passwords itself.'); } }),
  'sync-clock': async () => { try { const link = await syncClockLink();
    modal({ title: 'Time clock for phones', narrow: true, body: `<p style="margin-top:0">Send this link to drivers and staff. On their phone it opens only the time clock: they tap their name and enter their PIN. It cannot see any other data.</p><textarea readonly style="height:80px;font-family:monospace;font-size:13px">${esc(link)}</textarea><p class="small muted">Clock-ins use the server's Philippine time, and the phone's location if the employee allows it.</p>`,
      foot: `<button class="btn" data-act="close">Close</button><button class="btn pri" id="cpl">Copy link</button>`, mount: m => $('#cpl', m).onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link copied.'); } catch (e) { toast('Select the link and copy it.'); } } }); } catch (e) { toast('Cannot reach the server.'); } },
  'pay-tab': b => { ui.payTab = b.dataset.a; render(); }, '13m-year': b => { ui.y13 = b.dataset.a; render(); }, 'hol-year': b => { ui.yHol = b.dataset.a; render(); },
  '13m-post': () => confirmBox(`Post 13th month pay for ${ui.y13}? It is worked out from the payrolls posted so far this year.`, () => { const p = post13(ui.y13); closeModal(); commit(p ? `${p.no} posted. Total ${peso(p.gross)}.` : 'Already posted for this year.'); }),
  'rem-csv': () => saveFile(`remittances_${ui.remM}.csv`, '\ufeff' + remCSV()),
  'hol-new': () => holForm(), 'hol-del': b => confirmBox('Remove this holiday?', () => { db.holidays = db.holidays.filter(h => h.date !== b.dataset.d); commit('Holiday removed.'); }),
  'imp-x': b => importForm(b.dataset.k || 'items'), 'bk-dl': () => downloadBackup(), 'bk-file': () => $('#bkfile')?.click(),
  'bk-snap': b => confirmBox(`Go back to the copy from ${fdate(b.dataset.d)}? Changes made after it are lost, so save a backup file first if unsure.`, async () => { const x = await bkDo('readonly', s => s.get(b.dataset.d)); try { await restoreData(JSON.parse(x.data)); } catch (e) { toast('That copy could not be restored.'); } }),
  'pay-csv': () => saveFile(`payroll_${ui.pay.from}_to_${ui.pay.to}.csv`, '\ufeff' + payCSV()), payslip: b => payslip(b.dataset.emp),
  'so-new': () => soForm(), 'so-for': b => soForm({ lines: [{ item: b.dataset.code, qty: 1 }, { item: '', qty: '', price: '', disc: '' }] }),
  'so-cancel': b => confirmBox(`Cancel ${b.dataset.no}?`, () => { db.sos.find(s => s.no === b.dataset.no).status = 'Cancelled'; commit('Order cancelled.'); }),
  'dr-new': b => { const s = db.sos.find(x => x.no === b.dataset.no); if (s?.hold) { toast('This order is on credit hold. Accounting must approve it first.'); return; } drForm(b.dataset.no); }, 'dr-status': b => { setDR(b.dataset.no, b.dataset.s, todayISO()); closeModal(); commit(`${b.dataset.no} is on the road.`); },
  'dr-done': b => drDoneForm(b.dataset.no),
  bill: b => { const inv = createInvoice(b.dataset.no, todayISO()); closeModal(); commit(`Invoice ${inv.no} created.`); },
  'bill-all': () => { const l = db.drs.filter(d => d.status === 'Delivered' && !d.invoice); l.forEach(d => createInvoice(d.no, d.delivered || todayISO())); commit(`${l.length} invoice${l.length > 1 ? 's' : ''} created.`); },
  'ret-new': b => retForm(b.dataset.no), 'or-new': b => orForm(b.dataset.cust),
  'm-new': () => masterForm(), 'm-edit': b => masterForm(b.dataset.k),
  'rep-preset': b => { ui.rep.from = b.dataset.a; ui.rep.to = b.dataset.b; render(); },
  'rep-csv': () => saveFile(`inventory-report_${ui.rep.from}_to_${ui.rep.to}.csv`, '\ufeff' + repCSV()),
  'rep-copy': async () => { const t = repCSV().split('\n').map(l => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).filter(x => x !== '').map(c => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')).join('\t')).join('\n'); try { await navigator.clipboard.writeText(t); toast('Copied. Paste into Excel or Google Sheets.'); } catch (e) { modal({ title: 'Copy the report', body: `<textarea style="height:260px;font-family:monospace;font-size:12px">${esc(t)}</textarea>` }); } },
  export: exportBox, import: importBox,
  reset: () => confirmBox('Replace everything with the demo data again? Users stay. Use this only to try the app.', () => { const cu = currentUser.username, us = db.users; currentUser = null; seed(); db.users = us; currentUser = us.find(u => u.username === cu); commit('Demo data reloaded.'); location.hash = 'dashboard'; }),
  fresh: () => freshForm(), 'gs-hide': () => { db.settings.setupDone = todayISO(); commit('Getting started list hidden. You can show it again in Settings.'); }, 'gs-show': () => { delete db.settings.setupDone; commit(''); location.hash = 'dashboard'; },
  'gs-bk': async () => { try { const r = await sheetCall({ action: 'backup' }); ui.bk = r; toast('Backup saved in your Google Drive.'); render(); } catch (e) { toast(e.status ? e.message : 'Cannot reach the Google Sheet.'); } },
  'gs-rep': async () => { try { await sheetCall({ action: 'reports' }); toast('The report tabs in the spreadsheet are up to date.'); } catch (e) { toast(e.status ? e.message : 'Cannot reach the Google Sheet.'); } },
  'rates-edit': () => ratesForm(), 'hol-next': () => holNextYear()
};
document.addEventListener('click', e => {
  if (!e.target.closest('.qnew') || e.target.closest('[data-closeq]')) { const q = $('#qmenu'); if (q) q.innerHTML = ''; }
  if (!e.target.closest('.gsearch')) { const g = $('#gres'); if (g) g.innerHTML = ''; }
  if (!e.target.closest('.uchip')) { const u = $('#umenu'); if (u) u.remove(); }
  const a = e.target.closest('[data-act]'); if (a) { e.preventDefault(); if (a.disabled) return; if (!canAct(a.dataset.act)) { toast(`Not available for the ${currentUser.role} role.`); return; } ACTS[a.dataset.act]?.(a); return; }
  const d = e.target.closest('[data-doc]'); if (d) { e.preventDefault(); openDoc(d.dataset.doc); return; }
  const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); location.hash = g.dataset.go; return; }
  const c = e.target.closest('[data-cat]'); if (c) { ui.cat = c.dataset.cat; render(); return; }
  const t = e.target.closest('[data-tab]'); if (t) { ui.tab = t.dataset.tab; render(); return; }
  const gt = e.target.closest('[data-gltab]'); if (gt) { ui.gl.tab = gt.dataset.gltab; render(); return; }
  const n = e.target.closest('[data-new]'); if (n) { e.preventDefault(); if (!canAct('so-new')) { toast(`Not available for the ${currentUser.role} role.`); return; } location.hash = 'sales-orders'; soForm(); return; }
  const l = e.target.closest('[data-ledger]'); if (l) { ui.ledgerItem = l.dataset.ledger; }
});
// global search across items, customers, suppliers and every document number
function gsearch(q) {
  q = q.trim().toLowerCase(); if (q.length < 2) return [];
  const bc = /^\d{8,14}$/.test(q) && byBarcode(q); if (bc && can('catalog')) return [{ go: 'item-' + bc.code, pic: art(bc), t: bc.name, s: `Barcode ${bc.barcode} · ${qty(bc.onHand)} ${bc.unit}`, k: 'Item' }];
  const out = [], has = (...t) => t.join(' ').toLowerCase().includes(q);
  if (can('catalog')) db.items.forEach(i => has(i.code, i.name, i.brand, i.desc, i.barcode) && out.push({ go: 'item-' + i.code, pic: art(i), t: i.name, s: `${i.code} · ${qty(i.onHand)} ${i.unit} · ${peso(netPrice(i.price, i.disc))}`, k: 'Item' }));
  if (can('receivables')) db.customers.forEach(c => has(c.code, c.name, c.address) && out.push({ doc: 'soa:' + c.code, t: c.name, s: `Balance ${peso(custBal(c.code))}`, k: 'Customer' }));
  const docs = [['po', db.pos, 'Purchase order', p => supp(p.supplier)?.name, 'purchase-orders'], ['rr', db.rrs, 'Receiving', r => r.po, 'receiving'], ['so', db.sos, 'Sales order', x => cust(x.customer)?.name, 'sales-orders'], ['dr', db.drs, 'Delivery', x => cust(x.customer)?.name, 'deliveries'],
    ['inv', db.invoices, 'Invoice', x => cust(x.customer)?.name + ' · balance ' + peso(invBal(x)), 'invoices'], ['cm', db.returns, 'Credit memo', x => cust(x.customer)?.name, 'returns'], ['or', db.receipts, 'Receipt', x => cust(x.customer)?.name + ' · ' + peso(x.amount), 'collections']];
  docs.forEach(([t, arr, k, d, pg]) => can(pg) && arr.slice().reverse().forEach(x => (x.no.toLowerCase().includes(q) || String(x.ref || x.po || '').toLowerCase().includes(q)) && out.push({ doc: t + ':' + x.no, t: x.no, s: d(x), k })));
  return out.slice(0, 14);
}
let gsel = 0;
function showG() {
  const inp = $('#gq'), box = $('#gres'); const r = gsearch(inp.value);
  if (!inp.value.trim()) { box.innerHTML = ''; return; }
  gsel = Math.min(gsel, Math.max(r.length - 1, 0));
  box.innerHTML = `<div class="gres" role="listbox">${r.length ? r.map((x, i) => `<a href="#" class="${i === gsel ? 'sel' : ''}" ${x.go ? `data-go="${esc(x.go)}"` : `data-doc="${esc(x.doc)}"`}>${x.pic ? `<span class="gi">${x.pic}</span>` : ''}<span style="min-width:0"><b>${esc(x.t)}</b><div class="small muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.s)}</div></span><span class="k">${x.k}</span></a>`).join('') : `<div class="empty" style="padding:18px">${inp.value.trim().length < 2 ? 'Keep typing…' : 'No matches'}</div>`}</div>`;
}
document.addEventListener('input', e => { if (e.target.id === 'gq') { gsel = 0; showG(); } });
document.addEventListener('click', e => { if (e.target.closest('#gres a')) { $('#gq').value = ''; setTimeout(() => { $('#gres').innerHTML = ''; }, 0); } }, true);
document.addEventListener('keydown', e => {
  if (!currentUser) return;
  const typing = e.target.matches('input,textarea,select');
  if (e.target.id === 'gq') {
    const items = $$('#gres a');
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) { e.preventDefault(); gsel = (gsel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; showG(); }
    if (e.key === 'Enter' && items[gsel]) { e.preventDefault(); items[gsel].click(); }
    if (e.key === 'Escape') { e.target.value = ''; showG(); e.target.blur(); }
    return;
  }
  if (!typing && !$('#modal') && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === '/') { e.preventDefault(); $('#gq').focus(); return; }
    const sc = { s: 'so-new', p: 'po-new', c: 'or-new', r: 'ret-new', i: 'item-new' }[e.key.toLowerCase()];
    if (sc && canAct(sc)) { e.preventDefault(); ACTS[sc]({ dataset: {} }); return; }
    const g = { d: 'dashboard', v: 'catalog' }[e.key.toLowerCase()]; if (g) { location.hash = g; return; }
    if (e.key === '?') { modal({ title: 'Keyboard shortcuts', narrow: true, body: `<table><tbody>${[['/', 'Search everything'], ['S', 'New sales order'], ['P', 'New purchase order'], ['C', 'Record a collection'], ['R', 'Customer return'], ['I', 'New item'], ['D', 'Dashboard'], ['V', 'Inventory catalog'], ['Esc', 'Close a window']].map(([k, l]) => `<tr><td style="width:70px"><span class="tag t-mute">${k}</span></td><td>${l}</td></tr>`).join('')}</tbody></table>` }); return; }
  }
  if (e.key === 'Escape') { closeModal(); document.body.classList.remove('navopen'); const q = $('#qmenu'); if (q) q.innerHTML = ''; }
  if (e.key === 'Enter' && e.target.matches('tr[data-doc]')) openDoc(e.target.dataset.doc);
});
let qTimer;
document.addEventListener('input', e => {
  const q = e.target.dataset?.q; if (!q || e.target.closest('.modal')) return;
  ui.q[q] = e.target.value; clearTimeout(qTimer);
  qTimer = setTimeout(() => { const pos = e.target.selectionStart; render(); const f = $(`[data-q="${q}"]`); if (f) { f.focus(); try { f.setSelectionRange(pos, pos); } catch (er) { } } }, 180);
});
document.addEventListener('change', async e => {
  const t = e.target; if (t.closest('.modal')) return;
  if (t.dataset.fs) { ui.f[t.dataset.fs] = t.value; render(); }
  else if (t.dataset.rep) { ui.rep[t.dataset.rep] = t.type === 'checkbox' ? t.checked : t.value; render(); }
  else if (t.dataset.gl) { if (t.value) ui.gl[t.dataset.gl] = t.value; render(); }
  else if (t.dataset.att) { if (t.value) ui.att[t.dataset.att] = t.value; render(); }
  else if (t.dataset.ui) { ui[t.dataset.ui] = t.type === 'checkbox' ? t.checked : t.value; render(); }
  else if ((t.classList.contains('photo-in') || t.id === 'bulkphoto') && !canAct('photo')) toast('Your role cannot change photos.');
  else if (t.classList.contains('photo-in') && t.files[0]) await uploadOne(t.dataset.code, t.files[0]);
  else if (t.id === 'bulkphoto' && t.files.length) await uploadMany([...t.files]);
  else if (t.id === 'bkfile' && t.files[0]) { const f = t.files[0]; let d; try { d = JSON.parse(await f.text()); } catch (er) { toast('That file is not a backup.'); return; }
    if (!d.items || !d.invoices) { toast('That file is not a backup.'); return; } confirmBox(`Restore ${f.name}? Everything in this browser is replaced by the backup.`, () => restoreData(d).catch(() => toast('That backup could not be restored.'))); }
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'setf') return; e.preventDefault(); const f = e.target; if (currentUser?.role === 'Owner') { toast('Owners can view settings but not change them.'); return; }
  Object.assign(db.settings, { company: f.company.value, address: f.address.value, tin: f.tin.value, vat: (+f.vat.value || 0) / 100, vatInclusive: f.vatInclusive.checked, businessStyle: f.businessStyle.value, branch: f.branch.value, vatReg: f.vatReg.value, series: f.series.value, ptu: f.ptu.value, ptuDate: f.ptuDate.value }); commit('Settings saved.');
});
// file saving: inside the claude.ai preview use its download permission, otherwise a normal browser download
async function saveFile(name, text) {
  let dl = null; try { if (window.claude && window.claude.use) dl = await window.claude.use('downloads'); } catch (e) { dl = null; }
  if (dl) { try { await dl.save({ filename: name, data: text }); toast('File saved.'); } catch (e) { if (e && e.code !== 'declined') toast('Could not save here. Use Copy for Excel instead.'); } return; }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; document.body.append(a); a.click(); a.remove(); toast('File downloaded.'); } catch (e) { toast('Download is blocked here. Use Copy for Excel.'); }
}
// photo uploads
async function uploadOne(code, file) {
  try { const url = await readPhoto(file); const ok = await setPhoto(code, url); commit(ok === false ? '' : 'Photo saved.'); } catch (er) { toast('That file is not a PNG or JPG image.'); }
}
async function uploadMany(files) {
  const norm = x => String(x).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const map = {}; db.items.forEach(i => { map[norm(i.code)] = i.code; });
  let ok = 0; const miss = [];
  for (const f of files) {
    const base = f.name.replace(/\.[^.]+$/, ''); const code = map[norm(base)] || db.items.find(i => norm(i.name) === norm(base))?.code;
    if (!code) { miss.push(f.name); continue; }
    try { await setPhoto(code, await readPhoto(f), true); ok++; } catch (er) { miss.push(f.name); }
  }
  save(); render();
  modal({ title: 'Photos uploaded', narrow: true, body: `<p style="margin-top:0"><b>${ok}</b> photo${ok === 1 ? '' : 's'} matched to items.</p>${miss.length ? `<p class="muted">${miss.length} file${miss.length === 1 ? '' : 's'} did not match an item code. Rename them to the item code (for example BANDAID01.png), or upload them from the item's page:</p><ul class="small">${miss.slice(0, 30).map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}`,
    foot: '<button class="btn pri" data-act="close">Done</button>' });
}
function dropZone(el, onFile) {
  ['dragenter', 'dragover'].forEach(ev => el.addEventListener(ev, e => { e.preventDefault(); el.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => el.addEventListener(ev, e => { e.preventDefault(); el.classList.remove('over'); }));
  el.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) onFile(f); });
}
document.addEventListener('dragover', e => { if (e.target.closest?.('[data-drop]')) { e.preventDefault(); e.target.closest('[data-drop]').classList.add('over'); } });
document.addEventListener('dragleave', e => e.target.closest?.('[data-drop]')?.classList.remove('over'));
document.addEventListener('drop', e => { const z = e.target.closest?.('[data-drop]'); if (!z) return; e.preventDefault(); if (!canAct('photo')) { toast('Your role cannot change photos.'); return; } z.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) uploadOne(z.dataset.drop, f); });
// chart tooltips
const tip = document.createElement('div'); tip.className = 'tip'; document.body.append(tip);
document.addEventListener('mousemove', e => { const t = e.target.closest?.('[data-tip]'); if (!t) { tip.style.display = 'none'; return; } tip.textContent = t.dataset.tip; tip.style.display = 'block';
  const w = tip.offsetWidth; tip.style.left = Math.min(e.clientX + 14, innerWidth - w - 8) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; });
window.addEventListener('hashchange', () => { closeModal(); render(); });
// sign out after 30 minutes without activity
let idleT; const bump = () => { clearTimeout(idleT); idleT = setTimeout(() => { if (currentUser && !localStorage.getItem('wms-remember')) { logout(); setTimeout(() => { const e = $('#lerr'); if (e) e.textContent = 'Signed out after 30 minutes of no activity.'; }, 60); } }, 30 * 60 * 1000); };
['click', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, bump, { passive: true })); bump();
// boot
try { const s = localStorage.getItem(KEY); if (s) db = JSON.parse(s); } catch (e) { db = null; }
const SA = serverAuth();
if (!SA) { if (!db || !db.items) seed(); else { migrate(); save(); } ensureUsers(); }
else if (db && db.items) { try { migrate(); } catch (e) { db = null; } } else db = null;
const wantClock = new URLSearchParams(location.search).has('clock') || (!syncCfg() && localStorage.getItem('wms-clock'));
if (SA && !wantClock) waitScreen('Connecting to your Google Sheet…');
else if (!wantClock) { if (resumeSession()) render(); else showLogin(); }
Promise.all([loadPhotos(), gasParams()]).then(async () => {
  if (wantClock && await phoneClock()) return;
  if (SA) { await serverBoot(); return; }
  if (syncCfg() && await syncStart()) { if (currentUser || resumeSession()) render(); else showLogin(); } else { save(); if (currentUser) render(); }
});
setTimeout(() => { if (db?.items) snapshot(); }, 4000);
window.wms = { get db() { return db; }, get user() { return currentUser; }, get sync() { return SYNC; }, pull, push, item, poStatus, invBal, invStatus, snapshot, snapList }; // console access for power users
