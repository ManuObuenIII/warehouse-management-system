// ===== Payroll: holidays, rest days, night differential, leave, 13th month, employer shares and remittances =====
const HOLIDAYS_2026 = [['2026-01-01', "New Year's Day", 'Regular'], ['2026-02-17', 'Chinese New Year', 'Special'], ['2026-03-20', "Eid'l Fitr (date to be confirmed)", 'Regular'],
  ['2026-04-02', 'Maundy Thursday', 'Regular'], ['2026-04-03', 'Good Friday', 'Regular'], ['2026-04-04', 'Black Saturday', 'Special'], ['2026-04-09', 'Araw ng Kagitingan', 'Regular'],
  ['2026-05-01', 'Labor Day', 'Regular'], ['2026-05-27', "Eid'l Adha (date to be confirmed)", 'Regular'], ['2026-06-12', 'Independence Day', 'Regular'], ['2026-08-21', 'Ninoy Aquino Day', 'Special'],
  ['2026-08-31', 'National Heroes Day', 'Regular'], ['2026-11-01', "All Saints' Day", 'Special'], ['2026-11-02', "All Souls' Day", 'Special'], ['2026-11-30', 'Bonifacio Day', 'Regular'],
  ['2026-12-08', 'Feast of the Immaculate Conception', 'Special'], ['2026-12-24', 'Christmas Eve', 'Special'], ['2026-12-25', 'Christmas Day', 'Regular'], ['2026-12-30', 'Rizal Day', 'Regular'],
  ['2026-12-31', 'Last day of the year', 'Special']].map(([date, name, type]) => ({ date, name, type }));
const holidayOf = d => (db.holidays || []).find(h => h.date === d);
const isSun = d => new Date(d + 'T00:00:00').getDay() === 0;
// pay multiplier for a day worked (DOLE rules)
function dayFactor(d) { const h = holidayOf(d), rest = isSun(d);
  if (h?.type === 'Regular') return rest ? 2.6 : 2; if (h?.type === 'Special') return rest ? 1.5 : 1.3; return rest ? 1.3 : 1; }
function leaveUsed(e, year) { return (db.attendance || []).filter(r => r.emp === e.code && r.type === 'Leave' && r.date.startsWith(year)).length; }
function leaveLeft(e, year) { return Math.max(0, (e.leave ?? 5) - leaveUsed(e, year)); }

// Contribution rates. Checked in November 2026: the same in 2026 as in 2025. They can be changed in
// Payroll > Rates when SSS, PhilHealth or Pag-IBIG publish new ones, without changing the program.
const RATE_DEFAULTS = { year: 2026, sssMin: 5000, sssMax: 35000, sssStep: 500, sssEE: 5, sssER: 10, ecLow: 10, ecHigh: 30, ecAt: 15000, philRate: 5, philFloor: 10000, philCeil: 100000, hdmfRate: 2, hdmfMax: 10000 };
const RATES = () => ({ ...RATE_DEFAULTS, ...(db.settings.payRates || {}) });
const msc = monthly => { const R = RATES(); return Math.min(R.sssMax, Math.max(R.sssMin, Math.round(monthly / R.sssStep) * R.sssStep)); };
const sssEE = monthly => msc(monthly) * RATES().sssEE / 100, sssER = monthly => msc(monthly) * RATES().sssER / 100, sssEC = monthly => msc(monthly) < RATES().ecAt ? RATES().ecLow : RATES().ecHigh;
const philEE = monthly => { const R = RATES(); return Math.min(R.philCeil, Math.max(R.philFloor, monthly)) * R.philRate / 100 / 2; }, philER = philEE;
const hdmfEE = monthly => Math.min(monthly, RATES().hdmfMax) * RATES().hdmfRate / 100, hdmfER = hdmfEE;
// BIR withholding tax, semi-monthly (TRAIN law table in force since January 2023, unchanged in 2026)
function wtaxSemi(t) { const B = [[10417, 0, 0], [16667, 0, .15], [33333, 937.5, .2], [83333, 4270.7, .25], [333333, 16770.7, .3], [Infinity, 91770.7, .35]];
  let lo = 0; for (const [hi, base, r] of B) { if (t < hi) return r ? base + (t - lo) * r : 0; lo = hi; } return 0; }

function payCalc(e, c) {
  const p = empPay(e), T = todayISO(), end = c.to < T ? c.to : T, mon = monthlyRate(e), daily = dailyRate(e), hourly = daily / 8;
  const recs = (db.attendance || []).filter(r => r.emp === e.code && r.date >= c.from && r.date <= end), byDay = {}; recs.forEach(r => byDay[r.date] = r);
  let days = 0, leaveDays = 0, absent = 0, late = 0, ut = 0, ot = 0, nd = 0, basic = 0, holPay = 0, otPay = 0, ndPay = 0, holDays = 0;
  for (let d = c.from; d <= end; d = addDays(d, 1)) {
    const r = byDay[d], h = holidayOf(d), rest = isSun(d), f = dayFactor(d);
    if (r && r.type === 'Leave') { leaveDays++; if (p.rateType === 'Daily') basic += daily; continue; }
    if (r && r.in && (!r.type || r.type === 'Work')) {
      const k = attCalc(r, e); days++; late += k.late; ut += k.ut; ot += k.ot; nd += k.nd;
      if (p.rateType === 'Daily') { basic += daily; holPay += daily * (f - 1); } else holPay += daily * (f - (rest ? 0 : 1));
      if (f > 1) holDays++;
      otPay += hourly * f * (f > 1 ? 1.3 : 1.25) * k.ot / 60; ndPay += hourly * f * 0.10 * k.nd / 60;
      continue;
    }
    // no work that day
    if (h?.type === 'Regular' && !rest) { if (p.rateType === 'Daily') holPay += daily; continue; }
    if (!rest && !h && p.rateType === 'Monthly') absent++;
  }
  if (p.rateType === 'Monthly') basic = p.rate / 2 - absent * daily;
  const lateUT = hourly / 60 * (late + ut);
  const gross = r2(Math.max(0, basic + holPay + otPay + ndPay - lateUT));
  const sss = r2(sssEE(mon) / 2), phil = r2(philEE(mon) / 2), hdmf = r2(hdmfEE(mon) / 2), gov = r2(sss + phil + hdmf);
  const ssser = r2(sssER(mon) / 2), ec = r2(sssEC(mon) / 2), philer = r2(philER(mon) / 2), hdmfer = r2(hdmfER(mon) / 2), er = r2(ssser + ec + philer + hdmfer);
  const tax = r2(wtaxSemi(Math.max(0, gross - gov)));
  return { e, days, leaveDays, holDays, absent, late, ut, ot, nd, daily: r2(daily), basic: r2(basic), holPay: r2(holPay), otPay: r2(otPay), ndPay: r2(ndPay), lateUT: r2(lateUT), gross,
    sss, phil, hdmf, gov, tax, net: r2(gross - gov - tax), ssser, ec, philer, hdmfer, er };
}
// employer share for lines posted before employer shares were recorded
const erOf = l => { if (l.ssser !== undefined) return l; const e = emp(l.emp), mon = e ? monthlyRate(e) : 0; return { ...l, ssser: r2(sssER(mon) / 2), ec: r2(sssEC(mon) / 2), philer: r2(philER(mon) / 2), hdmfer: r2(hdmfER(mon) / 2) }; };
const regPayrolls = () => (db.payrolls || []).filter(p => p.kind !== '13M');
function payRows(c) { const posted = regPayrolls().find(p => p.from === c.from); return posted ? posted.lines.map(l => ({ ...erOf(l), e: emp(l.emp) })) : db.employees.filter(e => e.active !== false).map(e => payCalc(e, c)); }
function postPayroll(c, date = todayISO()) {
  if (regPayrolls().some(p => p.from === c.from)) return null;
  const lines = db.employees.filter(e => e.active !== false).map(e => { const r = payCalc(e, c); delete r.e; return { emp: e.code, ...r }; });
  const t = f => r2(sum(lines, l => l[f]));
  const p = { no: nextNo('PR'), user: who(), at: new Date().toISOString(), from: c.from, to: c.to, label: c.label, posted: date, lines, gross: t('gross'), gov: t('gov'), er: t('er'), tax: t('tax'), net: t('net') };
  (db.payrolls ||= []).push(p); return p;
}

// ----- 13th month -----
function thirteenth(year) {
  const pr = regPayrolls().filter(p => p.from.startsWith(year));
  return db.employees.filter(e => e.active !== false || pr.some(p => p.lines.some(l => l.emp === e.code))).map(e => {
    const base = r2(sum(pr, p => sum(p.lines.filter(l => l.emp === e.code), l => Math.max(0, l.basic - (l.lateUT || 0)))));
    const amt = r2(base / 12); return { e, base, cuts: pr.filter(p => p.lines.some(l => l.emp === e.code)).length, amt, tax: 0, net: amt, over: amt > 90000 };
  });
}
function post13(year, date = todayISO()) {
  if ((db.payrolls || []).some(p => p.kind === '13M' && p.from === year + '-13M')) return null;
  const lines = thirteenth(year).filter(r => r.amt > 0).map(r => ({ emp: r.e.code, base: r.base, basic: 0, gross: r.amt, sss: 0, phil: 0, hdmf: 0, gov: 0, er: 0, tax: 0, net: r.amt }));
  const p = { no: nextNo('PR'), kind: '13M', user: who(), at: new Date().toISOString(), from: year + '-13M', to: year + '-12-31', label: `13th month pay ${year}`, posted: date, lines,
    gross: r2(sum(lines, l => l.gross)), gov: 0, er: 0, tax: 0, net: r2(sum(lines, l => l.net)) };
  db.payrolls.push(p); return p;
}

// ----- remittances (per month) -----
function remRows(month) {
  const pr = regPayrolls().filter(p => p.from.startsWith(month)), out = {};
  pr.forEach(p => p.lines.forEach(l0 => { const l = erOf(l0), o = out[l.emp] ||= { e: emp(l.emp), sss: 0, ssser: 0, ec: 0, phil: 0, philer: 0, hdmf: 0, hdmfer: 0, tax: 0, gross: 0 };
    ['sss', 'ssser', 'ec', 'phil', 'philer', 'hdmf', 'hdmfer', 'tax', 'gross'].forEach(k => o[k] = r2(o[k] + (l[k] || 0))); }));
  return { rows: Object.values(out).sort((a, b) => (a.e?.name || '').localeCompare(b.e?.name || '')), cuts: pr.length };
}
function remCSV() { const m = ui.remM, { rows } = remRows(m), q = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v;
  return [[`Government remittances ${monthLabel(m)} ${m.slice(0, 4)}`], ['Employee', 'Gross', 'SSS EE', 'SSS ER', 'SSS EC', 'SSS total', 'PhilHealth EE', 'PhilHealth ER', 'PhilHealth total', 'Pag-IBIG EE', 'Pag-IBIG ER', 'Pag-IBIG total', 'Tax withheld'],
    ...rows.map(r => [r.e?.name, r.gross, r.sss, r.ssser, r.ec, r2(r.sss + r.ssser + r.ec), r.phil, r.philer, r2(r.phil + r.philer), r.hdmf, r.hdmfer, r2(r.hdmf + r.hdmfer), r.tax])].map(l => l.map(q).join(',')).join('\n'); }

// ----- page -----
function pagePayroll() {
  ui.pay ||= prevCutoff(cutoff(todayISO())); ui.payTab ||= 'run'; const c = ui.pay, tab = ui.payTab;
  const tabs = `<div class="tabs" style="margin:0 0 14px">${[['run', 'Payroll'], ['13m', '13th month'], ['rem', 'Remittances'], ['hol', 'Holidays'], ['rates', 'Rates']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="pay-tab" data-a="${k}">${l}</button>`).join('')}</div>`;
  if (tab === '13m') return payPage13(tabs);
  if (tab === 'rem') return payPageRem(tabs);
  if (tab === 'hol') return payPageHol(tabs);
  if (tab === 'rates') return payPageRates(tabs);
  const posted = regPayrolls().find(p => p.from === c.from), rows = payRows(c);
  const cuts = []; let k = cutoff(todayISO()); for (let n = 0; n < 8; n++) { cuts.push(k); k = prevCutoff(k); }
  const tot = f => sum(rows, r => r[f] || 0), hols = (db.holidays || []).filter(h => h.date >= c.from && h.date <= c.to);
  return `${pageHead('Payroll', `Semi-monthly payroll from attendance. ${posted ? `Posted ${fdate(posted.posted)} as ${esc(posted.no)}.` : 'Not posted yet.'}`, `<button class="btn" data-act="pay-csv">Download register</button>${posted ? '' : `<button class="btn pri" data-act="pay-post">Post payroll</button>`}`)}
  ${tabs}
  <div class="toolbar">${cuts.map(x => `<button class="btn sm ${x.from === c.from ? 'pri' : ''}" data-act="pay-cut" data-a="${x.from}">${esc(x.label)}${regPayrolls().some(p => p.from === x.from) ? ' ✓' : ''}</button>`).join('')}</div>
  ${hols.length ? `<p class="small" style="margin:0 0 12px">Holidays this period: ${hols.map(h => `<span class="tag t-warn">${fdate(h.date)} · ${esc(h.name)} (${h.type === 'Regular' ? 'regular' : 'special'})</span>`).join(' ')}</p>` : ''}
  <div class="grid kpis" style="margin-bottom:14px">${[['Gross pay', 'gross', 'employees'], ['Employee contributions', 'gov', 'SSS, PhilHealth, Pag-IBIG'], ['Employer share', 'er', 'paid by the company'], ['Net pay', 'net', `tax withheld ${peso(tot('tax'))}`]].map(([l, f, d]) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${pesoK(tot(f))}</div><div class="d">${f === 'gross' ? rows.length + ' ' : ''}${d}</div></div>`).join('')}</div>
  <div class="card">${table([{ h: 'Employee', v: r => `<a href="#" data-act="payslip" data-emp="${esc(r.e?.code)}" title="Open payslip" style="white-space:nowrap;font-weight:600">${esc(r.e?.name)}</a><div class="small muted" style="white-space:nowrap">${esc(r.e?.role)} · ${peso(empPay(r.e).rate)}/${empPay(r.e).rateType === 'Monthly' ? 'mo' : 'day'}</div>` },
    { h: 'Days', num: 1, v: r => r.days + (r.leaveDays ? `<div class="small muted">+${r.leaveDays} leave</div>` : '') + (r.absent ? `<div class="small down">${r.absent} absent</div>` : '') },
    { h: 'Basic', num: 1, v: r => peso(r.basic) }, { h: 'Holiday pay', num: 1, v: r => r.holPay ? `${peso(r.holPay)}${r.holDays ? `<div class="small muted">${r.holDays} day${r.holDays > 1 ? 's' : ''} worked</div>` : ''}` : '—' },
    { h: 'Overtime', num: 1, v: r => r.ot ? `${peso(r.otPay)}<div class="small muted">${hrs(r.ot)} h</div>` : '—' }, { h: 'Night diff', num: 1, v: r => r.nd ? `${peso(r.ndPay)}<div class="small muted">${hrs(r.nd)} h</div>` : '—' },
    { h: 'Late', num: 1, v: r => r.lateUT ? `<span class="down">−${peso(r.lateUT)}</span><div class="small muted">${r.late + r.ut} min</div>` : '—' },
    { h: 'Gross', num: 1, v: r => `<b>${peso(r.gross)}</b>` }, { h: 'Contributions', num: 1, v: r => `<span title="SSS ${peso(r.sss)} · PhilHealth ${peso(r.phil)} · Pag-IBIG ${peso(r.hdmf)}">${peso(r.gov)}</span>` }, { h: 'Tax', num: 1, v: r => r.tax ? peso(r.tax) : '—' },
    { h: 'Net pay', num: 1, v: r => `<b>${peso(r.net)}</b>` }], rows, { cls: 'stack tight' })}
  <p class="small muted">Click a name for the payslip. Monthly-paid staff get half their monthly rate each cut-off, less absences at monthly × 12 ÷ 313 per day. Work on a rest day (Sunday) is paid 130%, a special day 130%, a regular holiday 200%, and on a rest day 150% and 260%. An unworked regular holiday is paid for daily-paid staff. Overtime is 125%, or 130% of the day rate on holidays and rest days, in 30-minute blocks. Night differential is 10% for 10 PM to 6 AM. Contributions are split equally between the two cut-offs. Check the tables against the latest SSS, PhilHealth, Pag-IBIG and BIR circulars.</p></div>`;
}
function payPage13(tabs) {
  const Y = ui.y13 ||= todayISO().slice(0, 4), rows = thirteenth(Y), posted = (db.payrolls || []).find(p => p.kind === '13M' && p.from === Y + '-13M');
  return `${pageHead('13th month pay', `One twelfth of the basic pay earned in ${Y}, from posted payrolls. Pay it on or before December 24. ${posted ? `Posted ${fdate(posted.posted)} as ${esc(posted.no)}.` : ''}`, `${posted ? '' : `<button class="btn pri" data-act="13m-post">Post 13th month pay</button>`}`)}
  ${tabs}
  <div class="toolbar">${[+Y - 1, +Y, +Y + 1].filter(y => y <= +todayISO().slice(0, 4)).map(y => `<button class="btn sm ${String(y) === Y ? 'pri' : ''}" data-act="13m-year" data-a="${y}">${y}</button>`).join('')}</div>
  <div class="grid kpis" style="margin-bottom:14px"><div class="card kpi"><div class="l">Total 13th month</div><div class="v">${pesoK(sum(posted ? posted.lines : rows, r => posted ? r.gross : r.amt))}</div><div class="d">${rows.length} employees</div></div>
    <div class="card kpi"><div class="l">Payrolls counted</div><div class="v">${regPayrolls().filter(p => p.from.startsWith(Y)).length}</div><div class="d">of 24 cut-offs in a year</div></div></div>
  <div class="card">${table([{ h: 'Employee', v: r => `<b>${esc(r.e.name)}</b><div class="small muted">${esc(r.e.role)}</div>` }, { h: 'Cut-offs', num: 1, v: r => r.cuts }, { h: 'Basic pay earned', num: 1, v: r => peso(r.base) },
    { h: '13th month', num: 1, v: r => `<b>${peso(posted ? (posted.lines.find(l => l.emp === r.e.code)?.gross || 0) : r.amt)}</b>${r.over ? '<div class="small down">Over ₱90,000: part is taxable</div>' : ''}` }], rows)}
  <p class="small muted">Basic pay excludes overtime, holiday premiums and night differential, and is net of late and undertime. Up to ₱90,000 of 13th month pay and other benefits is tax-free. ${posted ? 'Payrolls posted after this are not included.' : 'Post the December 1–15 payroll first so it is counted.'}</p></div>`;
}
function payPageRem(tabs) {
  const ms = []; let m = monthKey(todayISO()); for (let n = 0; n < 12; n++) { ms.push(m); const d = new Date(m + '-01T00:00:00'); d.setMonth(d.getMonth() - 1); m = monthKey(iso(d)); }
  ui.remM ||= ms[1]; const M = ui.remM, { rows, cuts } = remRows(M), t = f => sum(rows, r => r[f]);
  const nx = new Date(M + '-01T00:00:00'); nx.setMonth(nx.getMonth() + 1); const due = monthLabel(monthKey(iso(nx))) + ' 10';
  return `${pageHead('Government remittances', 'Employee and employer shares to pay SSS, PhilHealth and Pag-IBIG, and tax withheld for BIR Form 1601-C, by month.', `<button class="btn" data-act="rem-csv">Download</button><button class="btn" data-act="print">Print</button>`)}
  ${tabs}
  <div class="toolbar"><select data-ui="remM" style="width:auto" aria-label="Month">${ms.map(x => `<option value="${x}" ${x === M ? 'selected' : ''}>${monthLabel(x)} ${x.slice(0, 4)}</option>`).join('')}</select>
    ${cuts < 2 ? `<span class="tag t-warn">${cuts} of 2 payrolls posted for this month</span>` : '<span class="tag t-good">Both payrolls posted</span>'}</div>
  <div class="grid kpis" style="margin-bottom:14px">${[['SSS', r2(t('sss') + t('ssser') + t('ec')), `EE ${peso(t('sss'))} · ER ${peso(t('ssser') + t('ec'))}`], ['PhilHealth', r2(t('phil') + t('philer')), `EE ${peso(t('phil'))} · ER ${peso(t('philer'))}`],
    ['Pag-IBIG', r2(t('hdmf') + t('hdmfer')), `EE ${peso(t('hdmf'))} · ER ${peso(t('hdmfer'))}`], ['Tax withheld (1601-C)', t('tax'), `file by ${due}`]].map(([l, v, d]) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${peso(v)}</div><div class="d">${d}</div></div>`).join('')}</div>
  <div class="card">${table([{ h: 'Employee', v: r => `<b>${esc(r.e?.name)}</b>` }, { h: 'Gross', num: 1, v: r => peso(r.gross) },
    { h: 'SSS EE', num: 1, v: r => peso(r.sss) }, { h: 'SSS ER + EC', num: 1, v: r => peso(r.ssser + r.ec) }, { h: 'PhilHealth EE', num: 1, v: r => peso(r.phil) }, { h: 'PhilHealth ER', num: 1, v: r => peso(r.philer) },
    { h: 'Pag-IBIG EE', num: 1, v: r => peso(r.hdmf) }, { h: 'Pag-IBIG ER', num: 1, v: r => peso(r.hdmfer) }, { h: 'Tax', num: 1, v: r => peso(r.tax) }], rows, { empty: 'No posted payroll for this month yet.' })}
  <p class="small muted">${ratesLine()} <a href="#" data-act="pay-tab" data-a="rates">See or change the rates</a>. Check deadlines on each agency's schedule; BIR 1601-C is due on the 10th of the next month.</p></div>`;
}
function payPageHol(tabs) {
  const Y = ui.yHol ||= todayISO().slice(0, 4), list = (db.holidays || []).filter(h => h.date.startsWith(Y)).sort((a, b) => a.date.localeCompare(b.date));
  return `${pageHead('Holidays', 'Regular holidays and special non-working days used for holiday pay. Update this list each year from the Proclamation of Malacañang.', `<button class="btn pri" data-act="hol-new">Add holiday</button>`)}
  ${tabs}
  <div class="toolbar">${[+Y - 1, +Y, +Y + 1].map(y => `<button class="btn sm ${String(y) === Y ? 'pri' : ''}" data-act="hol-year" data-a="${y}">${y}</button>`).join('')}${!(db.holidays || []).some(h => h.date.startsWith(String(+Y + 1))) ? `<button class="btn sm" data-act="hol-next" data-a="${Y}">Fill in ${+Y + 1} from ${Y}</button>` : ''}</div>
  <div class="card">${table([{ h: 'Date', v: h => `${fdate(h.date)} <span class="small muted">${new Date(h.date + 'T00:00:00').toLocaleDateString('en-PH', { weekday: 'short' })}</span>` }, { h: 'Holiday', v: h => esc(h.name) },
    { h: 'Type', v: h => h.type === 'Regular' ? '<span class="tag t-warn">Regular holiday</span>' : '<span class="tag t-info">Special non-working</span>' }, { h: '', v: h => `<button class="btn sm ghost" data-act="hol-del" data-d="${h.date}">Remove</button>` }], list, { empty: `No holidays entered for ${Y}. Add them from the official proclamation.` })}
  <p class="small muted">Islamic holidays (Eid'l Fitr and Eid'l Adha) are announced shortly before the date. Adjust them here when the government confirms. Local holidays, such as a city's founding day, can be added as special days.</p></div>`;
}
function holForm() {
  modal({ title: 'Add holiday', narrow: true, body: `<form id="hf" class="form"><label class="f"><span>Date</span><input type="date" name="date" required></label><label class="f"><span>Type</span><select name="type"><option value="Regular">Regular holiday</option><option value="Special">Special non-working day</option></select></label>
    <label class="f wide"><span>Name</span><input name="name" required></label></form>`, foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="hf">Save</button>`,
    mount: m => $('#hf', m).onsubmit = e => { e.preventDefault(); const f = e.target; if (holidayOf(f.date.value)) { toast('There is already a holiday on that date.'); return; }
      (db.holidays ||= []).push({ date: f.date.value, name: f.name.value.trim(), type: f.type.value }); closeModal(); commit('Holiday added.'); } });
}
function payslip(code) {
  const c = ui.pay, r = payRows(c).find(x => x.e?.code === code), e = emp(code), s = db.settings, Y = c.from.slice(0, 4);
  const L = (l, v, neg) => v ? `<div><span>${l}</span><span>${neg ? '−' : ''}${peso(v)}</span></div>` : '';
  modal({ title: 'Payslip', narrow: true, body: `<div class="doc payslip"><div class="hd"><div><b>${esc(s.company)}</b><div class="small muted">${esc(s.address)}</div></div></div>
    <p><b>${esc(e.name)}</b> · ${esc(e.role)}<br><span class="small muted">Pay period ${esc(c.label)} · ${esc(empPay(e).rateType)} rate ${peso(empPay(e).rate)} · Leave left ${leaveLeft(e, Y)} of ${e.leave ?? 5} days</span></p>
    <div class="totals" style="width:100%"><div><span>Days worked</span><span>${r.days}${r.leaveDays ? ` + ${r.leaveDays} paid leave` : ''}${r.absent ? ` (${r.absent} absent)` : ''}</span></div>
    <div><span>Basic pay</span><span>${peso(r.basic)}</span></div>${L('Holiday and rest day pay', r.holPay)}${L(`Overtime (${hrs(r.ot)} h)`, r.otPay)}${L(`Night differential (${hrs(r.nd || 0)} h)`, r.ndPay)}
    ${L(`Late and undertime (${r.late + r.ut} min)`, r.lateUT, 1)}
    <div class="g"><span>Gross pay</span><span>${peso(r.gross)}</span></div><div><span>SSS</span><span>−${peso(r.sss)}</span></div><div><span>PhilHealth</span><span>−${peso(r.phil)}</span></div><div><span>Pag-IBIG</span><span>−${peso(r.hdmf)}</span></div>
    <div><span>Withholding tax</span><span>−${peso(r.tax)}</span></div><div class="g"><span>Net pay</span><span>${peso(r.net)}</span></div></div>
    <p class="small muted">Employer also paid: SSS ${peso((r.ssser || 0) + (r.ec || 0))}, PhilHealth ${peso(r.philer || 0)}, Pag-IBIG ${peso(r.hdmfer || 0)}.</p>
    <p class="small muted" style="margin-top:18px">Received by: ____________________ &nbsp; Date: __________</p></div>`, foot: '<button class="btn" data-act="print">Print</button>' });
}
function payCSV() { const c = ui.pay, q = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v;
  return [[`Payroll register ${c.label}`], ['Employee', 'Role', 'Days', 'Paid leave', 'Absent', 'Basic', 'Holiday/rest day pay', 'OT hours', 'OT pay', 'Night hours', 'Night diff', 'Late/UT minutes', 'Late/UT deduction', 'Gross', 'SSS', 'PhilHealth', 'Pag-IBIG', 'Tax', 'Net', 'SSS ER+EC', 'PhilHealth ER', 'Pag-IBIG ER'],
    ...payRows(c).map(r => [r.e?.name, r.e?.role, r.days, r.leaveDays || 0, r.absent, r.basic, r.holPay || 0, hrs(r.ot), r.otPay, hrs(r.nd || 0), r.ndPay || 0, r.late + r.ut, r.lateUT, r.gross, r.sss, r.phil, r.hdmf, r.tax, r.net, r2((r.ssser || 0) + (r.ec || 0)), r.philer || 0, r.hdmfer || 0])].map(l => l.map(q).join(',')).join('\n'); }
