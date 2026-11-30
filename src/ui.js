// ===== UI helpers =====
const ui = { q: {}, f: {}, cat: 'All', sort: 'best', stock: 'all', tab: 'customers' };
const tag = (s) => {
  const m = { Paid: 'good', Received: 'good', Delivered: 'good', Credited: 'mute', Ordered: 'info', Open: 'info', Loaded: 'info', 'In transit': 'warn', Unpaid: 'info', 'Partially paid': 'warn',
    'Partially received': 'warn', 'Partially delivered': 'warn', Overdue: 'bad', Cancelled: 'mute', Draft: 'mute', 'Out of stock': 'bad', 'Low stock': 'warn', 'In stock': 'good', Inactive: 'mute', Good: 'good', Damaged: 'bad', 'Credit hold': 'bad', Posted: 'good', Closed: 'good', Approved: 'good' };
  return `<span class="tag t-${m[s] || 'mute'}">${esc(s)}</span>`;
};
const stockState = it => !it.active ? 'Inactive' : it.onHand <= 0 ? 'Out of stock' : it.onHand <= it.reorder ? 'Low stock' : 'In stock';
const onOrder = code => sum(db.pos.filter(p => ['Ordered', 'Partially received'].includes(poStatus(p))), p => sum(p.lines.filter(l => l.item === code), l => l.qty - (l.recv || 0)));
const itemOpts = (sel, filter = () => true) => db.items.filter(i => i.active || i.code === sel).filter(filter).map(i => `<option value="${esc(i.code)}" ${i.code === sel ? 'selected' : ''}>${esc(i.code)} — ${esc(i.name)}</option>`).join('');
const opts = (arr, val, key = 'code', lab = x => x.name) => arr.map(x => `<option value="${esc(x[key])}" ${x[key] === val ? 'selected' : ''}>${esc(lab(x))}</option>`).join('');
const parseDisc = s => { const a = String(s || '').split(/[+,\s]+/).map(Number).filter(x => x > 0 && x < 100).slice(0, 5); while (a.length < 5) a.push(0); return a; };
const discText = d => (d || []).filter(x => +x).join('+');

function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 2600); }
function modal({ title, body, foot = '', narrow = false, mount }) {
  if ($('#modal.must')) return $('#modal.must'); // a required step (like choosing a password) stays on top
  closeModal();
  const m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
  m.innerHTML = `<div class="dlg ${narrow ? 'narrow' : ''}" role="dialog" aria-modal="true" aria-labelledby="mt"><header><h2 id="mt">${title}</h2><button class="x" data-act="close" aria-label="Close">×</button></header><div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}</div>`;
  m.addEventListener('mousedown', e => { if (e.target === m) closeModal(); });
  document.body.append(m); mount && mount(m);
  const f = m.querySelector('input:not([type=hidden]),select'); f && f.focus();
  return m;
}
function closeModal(force) { const m = $('#modal'); if (m && (force === true || !m.classList.contains('must'))) m.remove(); }
function confirmBox(text, ok, label = 'Confirm') {
  modal({ title: 'Please confirm', narrow: true, body: `<p>${esc(text)}</p>`, foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" id="cfm">${esc(label)}</button>`,
    mount: m => $('#cfm', m).onclick = () => { closeModal(); ok(); } });
}
function commit(msg) { if (msg && typeof audit === 'function') audit('Change', msg); save(); render(); if (msg) toast(msg); }

// Generic searchable list
function table(cols, rows, { click, empty = 'Nothing here yet.', cls = 'stack' } = {}) {
  if (!rows.length) return `<div class="empty">${empty}</div>`;
  return `<div class="scroll"><table class="${cls}"><thead><tr>${cols.map(c => `<th class="${c.num ? 'num' : ''}">${c.h}</th>`).join('')}</tr></thead><tbody>${rows.map(r =>
    `<tr ${click ? `class="click" data-doc="${esc(click(r))}" tabindex="0"` : ''}>${cols.map(c => `<td class="${c.num ? 'num' : ''}" data-l="${esc(String(c.h).replace(/<[^>]*>/g, ''))}">${c.v(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function listTools(key, statuses, extra = '') {
  return `<div class="toolbar"><input class="grow" type="search" placeholder="Search number, name, reference…" value="${esc(ui.q[key] || '')}" data-q="${key}" aria-label="Search">
  ${statuses ? `<select data-fs="${key}" aria-label="Filter by status" style="width:auto"><option value="">All statuses</option>${statuses.map(s => `<option ${ui.f[key] === s ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}${extra}</div>`;
}
const match = (key, text) => { const q = (ui.q[key] || '').toLowerCase().trim(); return !q || text.toLowerCase().includes(q); };
const pageHead = (title, sub, actions = '') => `<div class="top"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="toolbar" style="margin:0">${actions}</div></div>`;
const flow = on => `<div class="flow" aria-label="Order-to-cash flow">${['Purchase order', 'Receiving', 'Inventory', 'Sales order', 'Delivery', 'Invoice', 'Collection'].map(s => `<b class="${s === on ? 'on' : ''}">${s}</b>`).join('›')}</div>`;
