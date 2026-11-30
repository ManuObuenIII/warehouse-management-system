// ===== Inventory: catalog, item page, item form, stock ledger =====
function soldMap() { const m = {}; db.invoices.forEach(i => i.lines.forEach(l => m[l.item] = (m[l.item] || 0) + l.qty)); return m; }
const soldTxt = n => n >= 1000 ? (n / 1000).toFixed(1) + 'k sold' : qty(n) + ' sold';
function pageCatalog() {
  const sold = soldMap();
  const catsAll = [...new Set(db.items.map(i => i.desc))];
  let list = db.items.filter(i => (ui.showInactive || i.active) && (ui.cat === 'All' || i.desc === ui.cat) && match('catalog', `${i.code} ${i.name} ${i.brand} ${i.desc} ${i.bin}`));
  if (ui.stock !== 'all') list = list.filter(i => stockState(i) === ui.stock);
  const W = ui.catWh || '';
  const sorts = { best: (a, b) => (sold[b.code] || 0) - (sold[a.code] || 0), plh: (a, b) => netPrice(a.price, a.disc) - netPrice(b.price, b.disc), phl: (a, b) => netPrice(b.price, b.disc) - netPrice(a.price, a.disc),
    stock: (a, b) => a.onHand / a.reorder - b.onHand / b.reorder, name: (a, b) => a.name.localeCompare(b.name) };
  list.sort(sorts[ui.sort]);
  const card = i => { const np = netPrice(i.price, i.disc), st = stockState(i), off = i.price ? Math.round((1 - np / i.price) * 100) : 0;
    return `<button class="prod" data-go="item-${esc(i.code)}" aria-label="${esc(i.name)}"><span class="pimg">${art(i)}${off > 0 ? `<span class="badge">-${off}%</span>` : ''}${st !== 'In stock' ? `<span class="flag">${tag(st)}</span>` : ''}</span>
    <span class="pbody"><span class="pname">${esc(i.name)}</span><span class="price">${peso(np)}${off > 0 ? `<span class="was">${peso(i.price)}</span>` : ''}</span>
    <span class="small muted">per ${esc(i.unit)} · ${esc(i.brand)}</span>
    <span class="pmeta"><span>${qty(stockAt(i, W))} in stock</span><span>${soldTxt(sold[i.code] || 0)}</span></span></span></button>`; };
  const catBtn = (c, it) => `<button class="cat ${ui.cat === c ? 'on' : ''}" data-cat="${esc(c)}"><span class="ic">${it ? art(it, { drawn: true }) : '<svg viewBox="0 0 40 40" width="34"><g fill="var(--accent)"><rect x="4" y="4" width="14" height="14" rx="3"/><rect x="22" y="4" width="14" height="14" rx="3"/><rect x="4" y="22" width="14" height="14" rx="3"/><rect x="22" y="22" width="14" height="14" rx="3"/></g></svg>'}</span>${esc(c)}</button>`;
  const low = db.items.filter(i => i.active && i.onHand <= i.reorder).length;
  return `${pageHead('Inventory', `${db.items.filter(i => i.active).length} active items · ${peso(sum(db.items, i => Math.max(i.onHand, 0) * i.cost))} at cost · ${low} at or below re-order point`, `<a class="btn" href="#ledger">Stock ledger</a><label class="btn" title="Choose many photos at once; each file name should be the item code, e.g. BANDAID01.png">Upload photos<input type="file" id="bulkphoto" accept="image/*" multiple hidden></label><button class="btn pri" data-act="item-new">New item</button>`)}
  <div class="cats" role="list">${catBtn('All')}${catsAll.map(c => catBtn(c, db.items.find(i => i.desc === c))).join('')}</div>
  <div class="toolbar"><input class="grow" type="search" placeholder="Search items, brands, codes, bin locations…" value="${esc(ui.q.catalog || '')}" data-q="catalog" aria-label="Search items">
    <select data-ui="sort" aria-label="Sort" style="width:auto">${[['best', 'Best selling'], ['plh', 'Price: low to high'], ['phl', 'Price: high to low'], ['stock', 'Lowest stock first'], ['name', 'Name']].map(([v, l]) => `<option value="${v}" ${ui.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select data-ui="stock" aria-label="Stock filter" style="width:auto">${[['all', 'All stock levels'], ['In stock', 'In stock'], ['Low stock', 'Low stock'], ['Out of stock', 'Out of stock']].map(([v, l]) => `<option value="${v}" ${ui.stock === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select data-ui="catWh" aria-label="Warehouse" style="width:auto">${whOpts(ui.catWh || '', true)}</select>
    <button class="btn" data-act="scan" title="Scan a barcode">${icon('scan')}Scan</button>
    <label class="ck"><input type="checkbox" data-ui="showInactive" ${ui.showInactive ? 'checked' : ''}> Show inactive</label></div>
  <p class="small muted" style="margin:-4px 0 12px">Tip: Upload photos takes many PNG or JPG files at once and matches each file to an item by its code, for example BANDAID01.png. ${db.items.filter(i => photoOf(i)).length} of ${db.items.length} items have a photo.</p>
  ${list.length ? `<div class="prods">${list.map(card).join('')}</div>` : '<div class="empty">No items match. Try another search or category.</div>'}`;
}

function pageItem(code) {
  const i = item(code); if (!i) return `<div class="empty">Item ${esc(code)} was not found. <a href="#catalog">Back to inventory</a></div>`;
  const sold = soldMap()[i.code] || 0, np = netPrice(i.price, i.disc), oo = onOrder(i.code), st = stockState(i);
  const margin = np ? (np - i.cost) / np * 100 : 0;
  const mv = db.moves.filter(m => m.item === i.code).slice(-40).reverse();
  const T = todayISO(); const months = []; let m = monthKey(T); for (let k = 0; k < 6; k++) { months.unshift(m); m = monthKey(addDays(m + '-01', -1)); }
  const ms = months.map(k => [monthLabel(k), sum(db.invoices.filter(x => monthKey(x.date) === k), x => sum(x.lines.filter(l => l.item === i.code), l => l.qty))]);
  const mmax = Math.max(...ms.map(x => x[1]), 1);
  const s = supp(i.supplier);
  const spec = [['Code', i.code], ['Name', i.name], ['Description', i.desc], ['Item type', i.type], ['Brand', i.brand], ['Packs per unit', qty(i.packs)], ['Pcs', qty(i.pcs)], ['Unit', i.unit],
    ['Cost price (moving average, landed)', peso(i.cost)], ['Cost of sales', peso(i.cos)], ['Unit price', peso(i.price)], ['Discounts 1–5', i.disc.map(d => (+d || 0) + '%').join(' · ')],
    ['Re-order point', qty(i.reorder)], ['Bin location', i.bin || '—'], ['Barcode', i.barcode || '—'], ['Lot / expiry tracking', i.lotTracked ? 'Yes' : 'No'], ['Main supplier', s ? `${s.name} (${s.country})` : '—'], ['Lock price', i.lockPrice ? 'Yes' : 'No'], ['Non-loc', i.nonloc ? 'Yes' : 'No'], ['Active', i.active ? 'Yes' : 'No'], ['Comment', i.comment || '—']];
  return `<p class="small"><a href="#catalog">Inventory</a> › ${esc(i.desc)}</p>
  <div class="detail"><div><label class="bigimg drop" data-drop="${esc(i.code)}" title="Click or drop a PNG or JPG photo">${art(i)}<input type="file" accept="image/*" class="photo-in" data-code="${esc(i.code)}" hidden>
      <span class="dropcue"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0-5 5m5-5 5 5M4 20h16" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>${photoOf(i) ? 'Change photo' : 'Upload photo'}</span></label>
    <p class="small muted" style="margin:8px 0 0">Click the picture or drag a PNG or JPG onto it. On a phone, take a picture or pick one from your gallery.${photoOf(i) ? ` <button class="btn sm ghost" data-act="photo-del" data-code="${esc(i.code)}">Remove photo</button>` : ''}</p></div>
  <div><h1>${esc(i.name)}</h1><p class="muted" style="margin:6px 0">${esc(i.brand)} · ${esc(i.code)} · ${soldTxt(sold)} · ${tag(st)}</p>
    <div class="pricebox"><div class="price">${peso(np)} <small class="muted">per ${esc(i.unit)}</small>${np < i.price ? `<span class="was">${peso(i.price)}</span>` : ''}</div>
      ${discText(i.disc) ? `<div class="small muted">Less ${discLabel(i.disc)} trade discount</div>` : ''}<div class="small muted">Cost ${peso(i.cost)} · margin ${margin.toFixed(1)}%${i.lockPrice ? ' · price locked' : ''}</div></div>
    <div class="grid kpis"><div class="card kpi"><div class="l">On hand</div><div class="v">${qty(i.onHand)}</div><div class="d">${esc(i.unit)} · bin ${esc(i.bin || '—')}</div></div>
      <div class="card kpi"><div class="l">Re-order point</div><div class="v">${qty(i.reorder)}</div><div class="d">${i.onHand <= i.reorder ? '<span class="down">Below — re-order</span>' : `${qty(i.onHand - i.reorder)} above`}</div></div>
      <div class="card kpi"><div class="l">On order</div><div class="v">${qty(oo)}</div><div class="d">from import POs</div></div></div>
    <div class="toolbar" style="margin-top:12px"><button class="btn pri" data-act="item-edit" data-code="${esc(i.code)}">Edit item</button><button class="btn" data-act="adjust" data-code="${esc(i.code)}">Stock count / adjust</button><button class="btn" data-act="po-for" data-code="${esc(i.code)}">Re-order</button><button class="btn" data-act="so-for" data-code="${esc(i.code)}">Sell</button></div>
  </div></div>
  ${itemExtras(i)}
  <div class="grid half" style="margin-top:16px"><div class="card"><h3>Item details</h3><table class="specs"><tbody>${spec.map(([a, b]) => `<tr><td>${a}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div>
  <div class="card"><h3>Units sold per month</h3>${ms.map(([l, v]) => `<div class="hbar"><span class="lab">${l}</span><span><i class="bar" style="display:block;width:${Math.max(1, v / mmax * 100)}%"></i></span><span class="val">${qty(v)}</span></div>`).join('')}
    <h3 style="margin-top:16px">Recent stock movements</h3>${table([{ h: 'Date', v: r => fdate(r.date) }, { h: 'Type', v: r => esc(r.type) }, { h: 'Reference', v: r => esc(r.ref) }, { h: 'In / out', num: 1, v: r => `<span class="${r.qty < 0 ? 'down' : 'up'}">${r.qty > 0 ? '+' : ''}${qty(r.qty)}</span>` }, { h: 'Balance', num: 1, v: r => qty(r.bal) }], mv.slice(0, 12))}
    <p class="small"><a href="#ledger" data-ledger="${esc(i.code)}">Full ledger for this item</a></p></div></div>`;
}

function itemForm(code) {
  const i = code ? item(code) : { code: '', name: '', short: '', brand: '', desc: db.items[0]?.desc || 'Others', type: 'Saleable Items', unit: 'PACK', packs: 1, pcs: 1, cost: 0, cos: 0, price: 0, disc: [0, 0, 0, 0, 0], reorder: 0, active: true, lockPrice: false, nonloc: false, comment: '', supplier: '', bin: '', img: '', art: { shape: 'box', c1: '#1f7fbf', c2: '#ffd23f' }, onHand: 0 };
  const cats = [...new Set(db.items.map(x => x.desc))];
  const f = (k, l, t = 'text', extra = '') => `<label class="f"><span>${l}</span><input type="${t}" name="${k}" value="${esc(i[k])}" ${t === 'number' ? 'step="any" min="0"' : ''} ${extra}></label>`;
  let pending = code ? undefined : null; // undefined = unchanged, '' = removed, data URL = new photo
  const prev = () => { const url = pending === undefined ? photoOf(i) : pending; return url ? `<img class="photo" src="${esc(url)}" alt="">` : art(i, { drawn: true }); };
  modal({ title: code ? 'Edit item' : 'New item', body: `<form id="itf" class="form">
    <div class="wide photofield"><label class="thumb drop" id="itthumb" title="Click or drop a PNG or JPG">${prev()}<input type="file" id="itphoto" accept="image/*" hidden></label>
      <div><b>Product photo</b><p class="small muted" style="margin:2px 0 8px">PNG or JPG. Transparent PNGs keep their see-through background. Without a photo, a drawn package is shown.</p>
      <label class="btn sm" for="itphoto">Choose photo</label> <button type="button" class="btn sm ghost" id="itnophoto">Remove photo</button></div></div>
    ${f('code', 'Code', 'text', code ? 'readonly' : 'required')}${f('name', 'Name', 'text', 'required class="wide"')}
    <label class="f"><span>Description (category)</span><input name="desc" list="catl" value="${esc(i.desc)}"><datalist id="catl">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
    <label class="f"><span>Item type</span><select name="type">${['Saleable Items', 'Non-trade', 'Raw materials', 'Supplies'].map(t => `<option ${t === i.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    ${f('brand', 'Brand')}${f('short', 'Short label (for picture)')}
    ${f('packs', 'Packs per unit', 'number')}${f('pcs', 'Pcs', 'number')}
    <label class="f"><span>Unit</span><select name="unit">${opts(db.units, i.unit, 'code', u => u.code)}</select></label>
    ${f('cost', 'Cost price', 'number')}${f('cos', 'Cost of sales', 'number')}${f('price', 'Unit price', 'number')}
    ${[0, 1, 2, 3, 4].map(n => `<label class="f"><span>Disc ${n + 1} %</span><input type="number" step="any" min="0" max="99" name="d${n}" value="${+i.disc[n] || 0}"></label>`).join('')}
    ${f('reorder', 'Re-order point', 'number')}${f('bin', 'Bin location')}${f('barcode', 'Barcode (EAN / UPC)', 'text', 'inputmode="numeric"')}
    <label class="f"><span>Main supplier</span><select name="supplier"><option value="">—</option>${opts(db.suppliers, i.supplier)}</select></label>
    <label class="f"><span>Picture shape</span><select name="shape">${['box', 'bottle', 'can', 'pouch', 'jar', 'tube', 'roll', 'carton'].map(s => `<option ${s === i.art.shape ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="f"><span>Picture colours</span><span style="display:flex;gap:8px"><input type="color" name="c1" value="${esc(i.art.c1)}" style="height:40px;width:50%"><input type="color" name="c2" value="${esc(i.art.c2)}" style="height:40px;width:50%"></span></label>
    <label class="ck"><input type="checkbox" name="active" ${i.active ? 'checked' : ''}> Active</label><label class="ck"><input type="checkbox" name="lockPrice" ${i.lockPrice ? 'checked' : ''}> Lock price</label><label class="ck"><input type="checkbox" name="nonloc" ${i.nonloc ? 'checked' : ''}> Non-loc</label><label class="ck"><input type="checkbox" name="lotTracked" ${i.lotTracked ? 'checked' : ''}> Track lots and expiry</label>
    <label class="f wide"><span>Comment</span><textarea name="comment">${esc(i.comment)}</textarea></label>
    ${code ? '' : `${f('onHand', 'Opening quantity', 'number')}`}</form>`,
    foot: `<button class="btn" data-act="close">Cancel</button><button class="btn pri" form="itf">Save item</button>`,
    mount: m => {
      const showPrev = () => { $('#itthumb', m).firstElementChild.outerHTML = prev(); };
      const take = async file => { try { pending = await readPhoto(file); showPrev(); } catch (er) { toast('That file is not a PNG or JPG image.'); } };
      $('#itphoto', m).onchange = e => e.target.files[0] && take(e.target.files[0]);
      $('#itnophoto', m).onclick = () => { pending = ''; showPrev(); };
      dropZone($('#itthumb', m), take);
      $('#itf', m).onsubmit = async e => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const fd = e.target;
      const c = (d.code || '').trim().toUpperCase();
      if (!code && (!c || item(c))) { toast(c ? 'That code is already used.' : 'Enter a code.'); return; }
      if ((d.barcode || '').trim() && db.items.some(x => x.barcode === d.barcode.trim() && x.code !== (code || c))) { toast('Another item already uses that barcode.'); return; }
      const t = code ? i : { code: c, onHand: 0, img: '', stock: {}, lots: [] };
      Object.assign(t, { name: d.name.trim(), short: d.short.trim(), brand: d.brand.trim(), desc: d.desc.trim() || 'Others', type: d.type, unit: d.unit, packs: +d.packs, pcs: +d.pcs, cost: +d.cost, cos: +d.cos || +d.cost, price: +d.price,
        disc: [0, 1, 2, 3, 4].map(n => +d['d' + n] || 0), reorder: +d.reorder, bin: d.bin.trim(), supplier: d.supplier, active: fd.active.checked, lockPrice: fd.lockPrice.checked, nonloc: fd.nonloc.checked, lotTracked: fd.lotTracked.checked, barcode: (d.barcode || '').trim(), comment: d.comment, art: { shape: d.shape, c1: d.c1, c2: d.c2 } });
      if (!code) { db.items.push(t); if (+d.onHand) move(todayISO(), c, 'Opening', 'Opening balance', +d.onHand, t.cost); }
      if (pending !== undefined && pending !== null) await setPhoto(t.code, pending, true);
      closeModal(); commit(code ? 'Item saved.' : 'Item added.'); if (!code) location.hash = 'item-' + c;
    }; } });
}
function pageLedger() {
  const types = ['Opening', 'Receipt', 'Delivery', 'Return', 'Write-off', 'Adjustment'];
  const rows = db.moves.filter(m => (!ui.f.ledger || m.type === ui.f.ledger) && (!ui.ledgerItem || m.item === ui.ledgerItem) && match('ledger', `${m.item} ${item(m.item)?.name} ${m.ref}`)).slice().reverse().slice(0, 400);
  return `${pageHead('Stock ledger', 'Every quantity in and out of the warehouse, newest first.', '<a class="btn" href="#catalog">Back to inventory</a>')}
  ${listTools('ledger', types, `<select data-ui="ledgerItem" aria-label="Item" style="width:auto;max-width:280px"><option value="">All items</option>${itemOpts(ui.ledgerItem)}</select>`)}
  ${table([{ h: 'Date', v: r => fdate(r.date) }, { h: 'Item', v: r => `<a href="#item-${esc(r.item)}">${esc(r.item)}</a> <span class="small muted">${esc(item(r.item)?.short || '')}</span>` }, { h: 'Type', v: r => esc(r.type) }, { h: 'Reference', v: r => esc(r.ref) },
    { h: 'In / out', num: 1, v: r => `<span class="${r.qty < 0 ? 'down' : 'up'}">${r.qty > 0 ? '+' : ''}${qty(r.qty)}</span>` }, { h: 'Unit cost', num: 1, v: r => peso(r.cost) }, { h: 'Balance', num: 1, v: r => qty(r.bal) }, { h: 'By', v: r => `<span class="small muted">${esc(userName(r.user))}</span>` }], rows)}
  ${rows.length === 400 ? '<p class="small muted">Showing the latest 400 movements. Filter to see more.</p>' : ''}`;
}
