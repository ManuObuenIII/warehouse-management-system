// ===== Attendance (time clock) and payroll =====
// Rates and tables are set for the Philippines (2025): SSS 5% employee share of the monthly salary credit (₱5,000–₱35,000),
// PhilHealth 5% split equally (salary floor ₱10,000, ceiling ₱100,000), Pag-IBIG 2% up to ₱200, BIR semi-monthly withholding table.
// Check them against the current circulars before relying on them.
const toMin = t => { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const nowHHMM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const hrs = m => (m / 60).toFixed(m % 60 ? 2 : 0);
const empPay = e => ({ rateType: e.rateType || 'Daily', rate: +e.rate || 695, shiftIn: e.shiftIn || '08:00', shiftOut: e.shiftOut || '17:00' });
const dailyRate = e => { const p = empPay(e); return p.rateType === 'Monthly' ? p.rate * 12 / 313 : p.rate; };
const monthlyRate = e => { const p = empPay(e); return p.rateType === 'Monthly' ? p.rate : p.rate * 26; };
function attCalc(rec, e) {
  const p = empPay(e), s = toMin(p.shiftIn), en = toMin(p.shiftOut), i = toMin(rec.in), o = toMin(rec.out);
  if (rec.type && rec.type !== 'Work') return { worked: 0, late: 0, ut: 0, ot: 0, nd: 0, open: false, leave: rec.type };
  if (i == null) return { worked: 0, late: 0, ut: 0, ot: 0, nd: 0, open: false };
  const late = Math.max(0, i - s - 5) ? Math.max(0, i - s) : 0;
  if (o == null) return { worked: 0, late, ut: 0, ot: 0, open: true };
  const ut = Math.max(0, en - o), otRaw = Math.max(0, o - en), ot = otRaw >= 30 ? Math.floor(otRaw / 30) * 30 : 0;
  const brk = Math.min(o, 13 * 60) > Math.max(i, 12 * 60) ? 60 : 0;
  const a = Math.max(i, s), z = Math.min(o, en + ot), ov = (x, y) => Math.max(0, Math.min(z, y) - Math.max(a, x)), nd = ov(0, 360) + ov(1320, 1440);
  return { worked: Math.max(0, Math.min(o, en) - Math.max(i, s) - brk), late, ut, ot, nd, open: false };
}
function clock(empCode, when = new Date()) {
  const date = iso(when), t = String(when.getHours()).padStart(2, '0') + ':' + String(when.getMinutes()).padStart(2, '0');
  db.attendance ||= []; let r = db.attendance.find(a => a.emp === empCode && a.date === date);
  if (!r) { r = { emp: empCode, date, in: t, out: '', src: 'Time clock' }; db.attendance.push(r); return { r, action: 'in' }; }
  if (r.type && r.type !== 'Work') return { r, action: 'leave' };
  if (!r.out) { r.out = t; return { r, action: 'out' }; }
  return { r, action: 'done' };
}
const setPin = (e, pin) => { e.pinSalt = newSalt(); e.pinHash = hashPw(pin, e.pinSalt); e.pinDemo = pin === '1234'; };
const pinOk = (e, pin) => e.pinHash && hashPw(pin, e.pinSalt) === e.pinHash;

// ----- the time clock screen (no sign-in needed; employee number and PIN) -----
let kioskT;
function showKiosk() {
  document.body.classList.add('locked'); closeModal(); clearInterval(kioskT);
  let sel = null, pin = '';
  const draw = (msg = '', ok) => {
    const d = new Date();
    $('#login').innerHTML = `<div class="loginwrap"><div class="loginart" aria-hidden="true"><span></span><span></span><span></span></div><div class="logincard kiosk">
      <div class="kclock"><b id="kt">${d.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })}</b><span>${d.toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' })}</span></div>
      ${!sel ? `<h2 style="margin:18px 0 10px">Who are you?</h2><div class="kpeople">${db.employees.filter(e => e.active !== false).map(e => { const r = (db.attendance || []).find(a => a.emp === e.code && a.date === iso(d));
        return `<button class="kp" data-emp="${esc(e.code)}"><span class="av">${esc(initials(e.name))}</span><span><b>${esc(e.name)}</b><span class="small muted">${esc(e.role)} · ${r ? (r.type && r.type !== 'Work' ? 'on leave' : r.out ? 'done ' + r.out : 'in since ' + r.in) : 'not in yet'}</span></span></button>`; }).join('')}</div>`
      : `<h2 style="margin:18px 0 2px">${esc(emp(sel).name)}</h2><p class="muted small" style="margin:0 0 12px">Enter your 4-digit PIN</p>
        <div class="pindots">${[0, 1, 2, 3].map(k => `<i class="${k < pin.length ? 'on' : ''}"></i>`).join('')}</div>
        <div class="pinpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '⌫'].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>`}
      <p class="lerr" style="color:${ok ? 'var(--good)' : 'var(--bad)'};font-size:16px;text-align:center">${esc(msg)}</p>
      <div class="toolbar" style="justify-content:center;margin:4px 0 0">${sel ? '<button class="btn" data-k="back">Back</button>' : ''}<button class="btn ghost" id="kexit">Staff sign-in</button></div></div></div>`;
    $('#kexit').onclick = () => { clearInterval(kioskT); if (serverAuth() && SYNC.token) push().finally(serverLogout); showLogin(); };
    $$('[data-emp]').forEach(b => b.onclick = () => { sel = b.dataset.emp; pin = ''; draw(); });
    $$('.logincard [data-k]').forEach(b => b.onclick = () => press(b.dataset.k));
  };
  const press = k => {
    if (k === 'back') { sel = null; pin = ''; draw(); return; }
    if (k === 'C') pin = ''; else if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < 4) pin += k;
    if (pin.length < 4) { draw(); return; }
    const e = emp(sel);
    if (!pinOk(e, pin)) { pin = ''; draw('Wrong PIN. Try again.'); $('.logincard').classList.add('shake'); return; }
    const { r, action } = clock(sel); save();
    const msg = action === 'in' ? `Good ${new Date().getHours() < 12 ? 'morning' : 'day'}, ${e.name.split(' ')[0]}. Timed in at ${r.in}.` : action === 'out' ? `Timed out at ${r.out}. Ingat pauwi, ${e.name.split(' ')[0]}!` : action === 'leave' ? 'You are on leave today. Ask the office if this is wrong.' : `You already timed in (${r.in}) and out (${r.out}) today.`;
    sel = null; pin = ''; draw(msg, action === 'in' || action === 'out'); setTimeout(() => { if (!sel) draw(); }, 6000);
  };
  document.onkeydown = e => { if (!document.body.classList.contains('locked') || !sel) return; if (/^\d$/.test(e.key)) press(e.key); if (e.key === 'Backspace') press('⌫'); };
  draw(); kioskT = setInterval(() => { const t = $('#kt'); if (t) t.textContent = new Date().toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' }); else clearInterval(kioskT); }, 10000);
}

// ----- attendance page -----
function cutoff(d = todayISO()) { const y = d.slice(0, 7), day = +d.slice(8, 10); const end = iso(new Date(+y.slice(0, 4), +y.slice(5, 7), 0));
  return day <= 15 ? { from: y + '-01', to: y + '-15', label: `${monthLabel(y)} 1–15, ${y.slice(0, 4)}` } : { from: y + '-16', to: end, label: `${monthLabel(y)} 16–${end.slice(8)}, ${y.slice(0, 4)}` }; }
function prevCutoff(c) { return cutoff(addDays(c.from, -1)); }
function workdays(from, to) { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) if (new Date(d + 'T00:00:00').getDay() !== 0) out.push(d); return out; }
function pageAttendance() {
  const T = todayISO(); ui.att ||= { ...cutoff(T) }; const a = ui.att;
  const recs = (db.attendance || []).filter(r => r.date >= a.from && r.date <= a.to && (!ui.f.att || r.emp === ui.f.att)).sort((x, y) => y.date.localeCompare(x.date) || x.emp.localeCompare(y.emp));
  const today = (db.attendance || []).filter(r => r.date === T);
  const pinDemo = db.employees.filter(e => e.pinDemo).length;
  return `${pageHead('Attendance', 'Time in and out from the time clock. Late, undertime, overtime and night hours are worked out from each person\'s shift. Add leave here too.', `<button class="btn" data-act="kiosk">${icon('clock')}Open time clock</button><button class="btn" data-act="att-new">Add entry</button><button class="btn pri" data-go="payroll">Payroll</button>`)}
  ${pinDemo ? `<div class="card warnbox" style="margin-bottom:14px">${pinDemo} employee${pinDemo > 1 ? 's still use' : ' still uses'} the demo PIN 1234. Set each person's PIN below so no one can clock in for someone else.</div>` : ''}
  <div class="grid kpis" style="margin-bottom:14px">${db.employees.filter(e => e.active !== false).map(e => { const r = today.find(x => x.emp === e.code), c = r ? attCalc(r, e) : null;
    return `<div class="card kpi"><div class="l">${esc(e.name)} · ${esc(e.role)}</div><div class="v" style="font-size:18px">${r?.type && r.type !== 'Work' ? '<span class="muted">On leave</span>' : !r ? '<span class="muted">Not in</span>' : r.out ? `${r.in}–${r.out}` : `In since ${r.in}`}</div><div class="d">${c?.leave ? 'On leave' : c?.late ? `<span class="down">${c.late} min late</span>` : r ? 'On time' : ''}${c?.ot ? ` · OT ${hrs(c.ot)} h` : ''}<div class="small muted">Leave left ${leaveLeft(e, T.slice(0, 4))} of ${e.leave ?? 5} days</div>
      <button class="btn sm ghost" data-act="pin-set" data-emp="${esc(e.code)}" style="float:right">${e.pinDemo || !e.pinHash ? 'Set PIN' : 'PIN set'}</button></div></div>`; }).join('')}</div>
  <div class="card"><div class="form noprint" style="margin-bottom:10px"><label class="f"><span>From</span><input type="date" data-att="from" value="${a.from}"></label><label class="f"><span>To</span><input type="date" data-att="to" value="${a.to}"></label>
    <label class="f"><span>Employee</span><select data-fs="att"><option value="">Everyone</option>${opts(db.employees, ui.f.att || '')}</select></label></div>
  ${table([{ h: 'Date', v: r => fdate(r.date) }, { h: 'Employee', v: r => `${esc(emp(r.emp)?.name)}<div class="small muted">${esc(emp(r.emp)?.role)}</div>` }, { h: 'In', v: r => r.type && r.type !== 'Work' ? `<span class="tag t-info">${r.type === 'Leave' ? 'Paid leave' : 'Unpaid leave'}</span>` : esc(r.in) }, { h: 'Out', v: r => r.type && r.type !== 'Work' ? '' : r.out ? esc(r.out) : tag('Open') },
    { h: 'Hours', num: 1, v: r => hrs(attCalc(r, emp(r.emp)).worked) }, { h: 'Late', num: 1, v: r => { const c = attCalc(r, emp(r.emp)); return c.late ? `<span class="down">${c.late}m</span>` : '—'; } },
    { h: 'Undertime', num: 1, v: r => { const c = attCalc(r, emp(r.emp)); return c.ut ? `<span class="down">${c.ut}m</span>` : '—'; } }, { h: 'Overtime', num: 1, v: r => { const c = attCalc(r, emp(r.emp)); return c.ot ? `<span class="up">${hrs(c.ot)}h</span>` : '—'; } }, { h: 'Night', num: 1, v: r => { const c = attCalc(r, emp(r.emp)); return c.nd ? `${hrs(c.nd)}h` : '—'; } },
    { h: 'Day', v: r => { const h = holidayOf(r.date), sun = new Date(r.date + 'T00:00:00').getDay() === 0; return h ? `<span class="tag t-warn" title="${esc(h.name)}">${h.type === 'Regular' ? 'Reg. holiday' : 'Special day'}</span>` : sun ? '<span class="tag t-mute">Rest day</span>' : ''; } },
    { h: 'Source', v: r => `<span class="small muted">${esc(r.src || '')}${r.editedBy ? ' · edited by ' + esc(userName(r.editedBy)) : ''}</span>` }, { h: '', v: r => `<button class="btn sm" data-act="att-edit" data-emp="${esc(r.emp)}" data-d="${r.date}">Edit</button>` }], recs.slice(0, 400), { empty: 'No time records in this period.' })}</div>`;
}
function attForm(empCode, date) {
  const r = empCode ? db.attendance.find(a => a.emp === empCode && a.date === date) : null;
  modal({ title: r ? 'Edit time record' : 'Add time record', narrow: true, body: `<form id="atf" class="form">
    <label class="f wide"><span>Employee</span><select name="emp" ${r ? 'disabled' : ''}>${opts(db.employees, r?.emp || '')}</select></label>
    <label class="f"><span>Date</span><input type="date" name="date" value="${r?.date || todayISO()}" ${r ? 'readonly' : ''}></label><span></span>
    <label class="f wide"><span>Type</span><select name="type">${[['Work', 'Worked'], ['Leave', 'Paid leave (uses leave credits)'], ['Unpaid', 'Unpaid leave']].map(([v, l]) => `<option value="${v}" ${(r?.type || 'Work') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="f"><span>Time in</span><input type="time" name="in" value="${r?.in || '08:00'}"></label><label class="f"><span>Time out</span><input type="time" name="out" value="${r?.out || ''}"></label>
    <label class="f wide"><span>Reason for the change</span><input name="note" value="${esc(r?.note || '')}" required placeholder="e.g. forgot to time out, official business"></label></form>`,
    foot: `${r ? '<button class="btn" id="atdel">Delete</button>' : ''}<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="atf">Save</button>`,
    mount: m => { if (r) $('#atdel', m).onclick = () => confirmBox('Delete this time record?', () => { db.attendance.splice(db.attendance.indexOf(r), 1); commit('Time record deleted.'); });
      $('#atf', m).onsubmit = e => { e.preventDefault(); const f = e.target; const code = r ? r.emp : f.emp.value, date = f.date.value;
        if (!r && db.attendance.some(a => a.emp === code && a.date === date)) { toast('That person already has a record that day. Edit it instead.'); return; }
        const ty = f.type.value, lv = ty !== 'Work';
        if (!lv && !f.in.value) { toast('Enter the time in.'); return; }
        if (!lv && f.out.value && f.out.value < f.in.value) { toast('Time out is before time in.'); return; }
        if (ty === 'Leave' && leaveLeft(emp(code), date.slice(0, 4)) <= 0 && r?.type !== 'Leave') { toast(`${emp(code).name} has no leave credits left this year. Use unpaid leave.`); return; }
        const t = r || { emp: code, date, src: 'Manual' }; Object.assign(t, { type: ty, in: lv ? '' : f.in.value, out: lv ? '' : f.out.value, note: f.note.value, editedBy: who() }); if (!r) db.attendance.push(t); closeModal(); commit('Time record saved.'); }; } });
}
function pinForm(code) {
  const e = emp(code);
  modal({ title: `PIN for ${esc(e.name)}`, narrow: true, body: `<form id="pnf" class="form"><label class="f wide"><span>New 4-digit PIN</span><input name="p" inputmode="numeric" pattern="\\d{4}" maxlength="4" required autocomplete="off"></label></form><p class="small muted">Give the PIN to the employee privately. They use it on the time clock.</p>`,
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="pnf">Save PIN</button>`,
    mount: m => $('#pnf', m).onsubmit = ev => { ev.preventDefault(); const p = ev.target.p.value; if (!/^\d{4}$/.test(p)) { toast('Use exactly 4 digits.'); return; } setPin(e, p); closeModal(); commit('PIN saved.'); } });
}

