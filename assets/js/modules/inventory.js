/* =====================================================================
   Inventory & stock management
   ===================================================================== */
(function () {
  'use strict';
  const TABS = [{ key: 'items', label: 'Stock Items', icon: 'bi-box-seam' }, { key: 'alerts', label: 'Low Stock Alerts', icon: 'bi-exclamation-triangle' }, { key: 'moves', label: 'Stock Movements', icon: 'bi-arrow-left-right' }, { key: 'categories', label: 'Categories', icon: 'bi-tags' }];
  const me = () => (DB.employees.find(e => e.name === 'Tanvir Ahmed') || DB.employees[0] || { id: 'EMP-001' }).id;
  const empName = id => (find('employees', id) || { name: id || '—' }).name;
  const supName = id => (find('suppliers', id) || { name: '—' }).name;
  const stockState = i => i.qty <= 0 ? 'Out of Stock' : (i.qty <= i.reorderLevel ? 'Low Stock' : 'In Stock');
  const stockBadge = i => { const s = stockState(i); return s === 'Out of Stock' ? UI.badge('Out of Stock', 'red') : (s === 'Low Stock' ? UI.badge('Low Stock', 'amber') : UI.badge('In Stock', 'green')); };
  const lowItems = () => DB.inventory.filter(i => i.qty <= i.reorderLevel).sort((a, b) => (a.qty / Math.max(1, a.reorderLevel)) - (b.qty / Math.max(1, b.reorderLevel)));

  function render(view, params) {
    let tab = params.tab || 'items';
    const inv = DB.inventory;
    const value = inv.reduce((s, i) => s + i.qty * i.purchasePrice, 0);
    const low = inv.filter(i => i.qty > 0 && i.qty <= i.reorderLevel).length, out = inv.filter(i => i.qty <= 0).length;
    const T = DU.today();
    const movesToday = DB.stockMoves.filter(m => m.date.slice(0, 10) === T).length;
    TABS[1].count = low + out;
    view.innerHTML = `
      <div class="page-head"><div><h1>Inventory</h1><div class="ph-sub">Stores, linen, amenities, F&amp;B ingredients &amp; spares — stock levels, movements &amp; reorder alerts</div></div>
        <div class="ph-actions"><button class="btn btn-outline" id="ivIn"><i class="bi bi-box-arrow-in-down"></i>Stock In</button><button class="btn btn-outline" id="ivOut"><i class="bi bi-box-arrow-up"></i>Stock Out</button><button class="btn btn-outline" id="ivAdj"><i class="bi bi-sliders"></i>Adjustment</button><button class="btn btn-primary" id="ivAdd"><i class="bi bi-plus-lg"></i>Add Item</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Stock Items', value: fmt.num(inv.length), icon: 'bi-box-seam', tone: 'navy', foot: DB.inventoryCategories.length + ' categories' })}
        ${UI.kpi({ label: 'Stock Value', value: fmt.moneyShort(value), icon: 'bi-cash-stack', tone: 'green', foot: 'At purchase price' })}
        ${UI.kpi({ label: 'Low Stock', value: fmt.num(low), icon: 'bi-exclamation-triangle', tone: 'amber', foot: 'At or below reorder level' })}
        ${UI.kpi({ label: 'Out of Stock', value: fmt.num(out), icon: 'bi-x-octagon', tone: 'red', foot: 'Immediate reorder needed' })}
        ${UI.kpi({ label: 'Movements Today', value: fmt.num(movesToday), icon: 'bi-arrow-left-right', tone: 'blue', foot: DB.stockMoves.length + ' total records' })}
      </div>
      ${low + out ? `<div class="alert alert-warn mb-3"><i class="bi bi-exclamation-triangle"></i><span><b>${low + out} item(s)</b> need reordering: ${lowItems().slice(0, 4).map(i => esc(i.name)).join(', ')}${low + out > 4 ? ' and more' : ''}.</span><button class="btn btn-sm btn-outline" style="margin-left:auto" data-gotab="alerts">Review</button></div>` : ''}
      <div class="card">${UI.tabs(TABS, tab)}<div id="ivBody"></div></div>`;
    const body = $('#ivBody', view);
    const show = k => { tab = k; history.replaceState(null, '', '#/inventory?tab=' + k); ({ items, alerts, moves, categories })[k](body); };
    UI.bindTabs(view, show);
    $('#ivAdd', view).onclick = () => itemForm();
    $('#ivIn', view).onclick = () => moveForm('In');
    $('#ivOut', view).onclick = () => moveForm('Out');
    $('#ivAdj', view).onclick = () => moveForm('Adjustment');
    const gt = $('[data-gotab]', view); if (gt) gt.onclick = () => App.go('inventory', { tab: 'alerts' });
    show(tab);
  }

  /* ---------------- Items ---------------- */
  function items(body) {
    body.innerHTML = '<div id="itT"></div>';
    UI.table($('#itT', body), {
      data: () => DB.inventory, pageSize: 15, exportName: 'inventory', defaultSort: { key: 'name', dir: 'asc' },
      search: i => i.sku + ' ' + i.name + ' ' + i.category + ' ' + supName(i.supplierId) + ' ' + i.location, searchPlaceholder: 'Search SKU, item, supplier, location...',
      filters: [{ key: 'category', label: 'All categories', options: DB.inventoryCategories }, { key: 'stock', label: 'Stock status', options: ['In Stock', 'Low Stock', 'Out of Stock'], test: (i, v) => stockState(i) === v }],
      footer: rows => `<tr><td colspan="10">${rows.length} item(s)</td><td class="num">${fmt.money(rows.reduce((s, i) => s + i.qty * i.purchasePrice, 0))}</td><td></td></tr>`,
      columns: [
        { key: 'sku', label: 'SKU', render: i => `<span class="mono xs">${esc(i.sku)}</span>` },
        { key: 'name', label: 'Item', render: i => `<div class="strong">${esc(i.name)}</div>` },
        { key: 'category', label: 'Category', render: i => `<span class="chip">${esc(i.category)}</span>` },
        { key: 'unit', label: 'Unit' },
        { key: 'qty', label: 'Qty', cls: 'num', render: i => `<span class="fw-7 ${i.qty <= 0 ? 'c-red' : (i.qty <= i.reorderLevel ? 'c-amber' : '')}">${fmt.num(i.qty)}</span><div>${stockBadge(i)}</div>`, csv: i => i.qty },
        { key: 'reorderLevel', label: 'Reorder', cls: 'num' },
        { key: 'purchasePrice', label: 'Cost', cls: 'num', render: i => fmt.money(i.purchasePrice) },
        { key: 'unitPrice', label: 'Sell / Unit', cls: 'num', render: i => fmt.money(i.unitPrice) },
        { key: 'supplier', label: 'Supplier', sort: i => supName(i.supplierId), render: i => `<span class="small">${esc(supName(i.supplierId))}</span>`, csv: i => supName(i.supplierId) },
        { key: 'location', label: 'Location', render: i => `<span class="small muted">${esc(i.location || '—')}</span>` },
        { key: 'value', label: 'Value', cls: 'num', sort: i => i.qty * i.purchasePrice, render: i => `<span class="strong">${fmt.money(i.qty * i.purchasePrice)}</span>`, csv: i => i.qty * i.purchasePrice },
        { key: 'act', label: '', sortable: false, csv: false, render: i => `<div class="act-group"><button class="act" data-in="${i.id}" title="Stock in"><i class="bi bi-box-arrow-in-down"></i></button><button class="act" data-out="${i.id}" title="Stock out"><i class="bi bi-box-arrow-up"></i></button><button class="act" data-hist="${i.id}" title="History"><i class="bi bi-clock-history"></i></button><button class="act" data-ed="${i.id}" title="Edit"><i class="bi bi-pencil"></i></button><button class="act danger" data-del="${i.id}" title="Delete"><i class="bi bi-trash"></i></button></div>` }
      ]
    });
    body.onclick = e => {
      const t = e.target.closest('[data-in],[data-out],[data-hist],[data-ed],[data-del]'); if (!t) return;
      const d = t.dataset;
      if (d.in) moveForm('In', d.in);
      else if (d.out) moveForm('Out', d.out);
      else if (d.hist) itemHistory(find('inventory', d.hist));
      else if (d.ed) itemForm(find('inventory', d.ed));
      else if (d.del) delItem(find('inventory', d.del));
    };
  }

  function itemForm(it) {
    const isNew = !it;
    const v = it || { sku: '', name: '', category: DB.inventoryCategories[0], unit: 'Pcs', qty: 0, reorderLevel: 10, purchasePrice: 0, unitPrice: 0, supplierId: '', location: 'Central Store' };
    const sups = DB.suppliers.filter(s => s.status !== 'Inactive' || s.id === v.supplierId).map(s => ({ value: s.id, label: s.name }));
    UI.modal({
      title: isNew ? 'Add Inventory Item' : 'Edit Item · ' + it.name, icon: 'bi-box-seam', size: 'lg',
      body: UI.form([
        { name: 'name', label: 'Item name', required: true, value: v.name, col: 8 },
        { name: 'sku', label: 'SKU', value: v.sku, col: 4, placeholder: 'Auto if blank' },
        { name: 'category', label: 'Category', type: 'select', options: DB.inventoryCategories, value: v.category, required: true, col: 4 },
        { name: 'unit', label: 'Unit', type: 'select', options: ['Pcs', 'Set', 'Kg', 'Gram', 'Litre', 'ml', 'Bottle', 'Can', 'Pack', 'Box', 'Roll', 'Dozen', 'Pair', 'Carton'].concat(v.unit && !['Pcs', 'Set', 'Kg', 'Gram', 'Litre', 'ml', 'Bottle', 'Can', 'Pack', 'Box', 'Roll', 'Dozen', 'Pair', 'Carton'].includes(v.unit) ? [v.unit] : []), value: v.unit, col: 4 },
        { name: 'location', label: 'Store location', type: 'select', options: ['Central Store', 'Main Kitchen Store', 'F&B Store', 'Housekeeping Store', 'Engineering Store', 'Front Office'], value: v.location, col: 4 },
        isNew ? { name: 'qty', label: 'Opening stock', type: 'number', min: 0, value: v.qty, col: 3 } : { name: 'qtyRO', label: 'Current stock', value: v.qty + ' ' + v.unit, readonly: true, col: 3, hint: 'Use Stock In/Out/Adjustment' },
        { name: 'reorderLevel', label: 'Reorder level', type: 'number', min: 0, value: v.reorderLevel, required: true, col: 3 },
        { name: 'purchasePrice', label: 'Purchase price', type: 'money', value: v.purchasePrice, required: true, col: 3 },
        { name: 'unitPrice', label: 'Selling / issue price', type: 'money', value: v.unitPrice, col: 3 },
        { name: 'supplierId', label: 'Preferred supplier', type: 'select', options: sups, value: v.supplierId, placeholderOpt: '— None —', col: 12 }
      ]),
      buttons: [{ label: 'Cancel' }, {
        label: isNew ? 'Add Item' : 'Save Changes', cls: 'btn-primary', icon: 'bi-check2', onClick: m => {
          if (!UI.validate(m.body)) return;
          const f = UI.readForm(m.body);
          const name = f.name.trim();
          if (DB.inventory.some(x => x.name.toLowerCase() === name.toLowerCase() && x !== it)) return UI.toast('An item with this name already exists.', 'error');
          const sku = (f.sku || '').trim();
          if (sku && DB.inventory.some(x => x.sku === sku && x !== it)) return UI.toast('SKU ' + sku + ' is already in use.', 'error');
          const data = { name, category: f.category, unit: f.unit, location: f.location, reorderLevel: +f.reorderLevel || 0, purchasePrice: +f.purchasePrice || 0, unitPrice: +f.unitPrice || +f.purchasePrice || 0, supplierId: f.supplierId || '' };
          if (isNew) {
            const n = Seq.next('inventory', DB.inventory.length);
            const rec = Object.assign({ id: 'INV-' + pad(n, 3), qty: 0, sku: sku || 'GH-' + f.category.slice(0, 3).toUpperCase() + '-' + pad(n, 3) }, data);
            DB.inventory.push(rec);
            const q = Math.max(0, +f.qty || 0);
            if (q) { rec.qty = q; DB.stockMoves.push({ id: 'SM-' + Seq.next('move', 0), itemId: rec.id, date: DU.now(), type: 'In', qty: q, ref: 'OPENING', note: 'Opening stock', by: me() }); }
            App.log('Inventory item added: ' + name, 'bi-box-seam');
            UI.toast(name + ' added to inventory.', 'success', 'Item created');
          } else {
            Object.assign(it, data); if (sku) it.sku = sku;
            App.log('Inventory item updated: ' + name, 'bi-box-seam');
            UI.toast('Changes to ' + name + ' saved.', 'success');
          }
          Store.save(); m.close(); App.refresh();
        }
      }]
    });
  }

  async function delItem(it) {
    const used = DB.purchases.some(p => p.status !== 'Cancelled' && p.status !== 'Received' && p.items.some(x => x.itemId === it.id));
    if (used) return UI.toast(it.name + ' is on an open purchase order. Cancel or receive the PO first.', 'warning', 'Cannot delete');
    const ok = await UI.confirm({ title: 'Delete item', heading: 'Delete ' + it.name + '?', message: `Current stock <b>${it.qty} ${esc(it.unit)}</b> (${fmt.money(it.qty * it.purchasePrice)}) will be removed from the books. Movement history is kept for audit.`, danger: true, confirmText: 'Delete Item', icon: 'bi-trash' });
    if (!ok) return;
    DB.inventory.splice(DB.inventory.indexOf(it), 1);
    Store.save(); App.log('Inventory item deleted: ' + it.name, 'bi-trash');
    UI.toast(it.name + ' deleted.', 'success'); App.refresh();
  }

  /* ---------------- Stock movement ---------------- */
  function moveForm(type, itemId) {
    if (!DB.inventory.length) return UI.toast('Add an inventory item first.', 'warning');
    const meta = { In: ['Stock In', 'bi-box-arrow-in-down', 'green', 'Receive goods into store'], Out: ['Stock Out / Issue', 'bi-box-arrow-up', 'amber', 'Issue goods to a department'], Adjustment: ['Stock Adjustment', 'bi-sliders', 'blue', 'Correct stock after physical count, damage or loss'] }[type];
    const opts = DB.inventory.slice().sort((a, b) => a.name.localeCompare(b.name)).map(i => ({ value: i.id, label: `${i.name} — ${i.qty} ${i.unit} in stock` }));
    const fields = [{ name: 'itemId', label: 'Item', type: 'select', options: opts, value: itemId || '', placeholderOpt: '— Select item —', required: true, col: 12 }];
    if (type === 'Adjustment') {
      fields.push({ name: 'mode', label: 'Adjustment', type: 'select', options: [{ value: 'set', label: 'Set counted quantity' }, { value: 'minus', label: 'Reduce (damage / loss)' }, { value: 'plus', label: 'Increase (found / correction)' }], value: 'set', col: 6 });
      fields.push({ name: 'qty', label: 'Quantity', type: 'number', min: 0, required: true, col: 6 });
      fields.push({ name: 'note', label: 'Reason', type: 'select', options: ['Physical count variance', 'Damaged / write-off', 'Expired', 'Lost / missing', 'Found in store', 'Data correction'], col: 12 });
    } else {
      fields.push({ name: 'qty', label: 'Quantity', type: 'number', min: 1, required: true, col: 4 });
      fields.push({ name: 'ref', label: type === 'In' ? 'Reference (PO / challan)' : 'Issued to', type: type === 'In' ? 'text' : 'select', options: type === 'In' ? undefined : ['Housekeeping', 'Main Kitchen', 'Restaurant', 'Minibar', 'Engineering', 'Front Office', 'Banquet', 'Laundry'], col: 8 });
      fields.push({ name: 'note', label: 'Note', type: 'text', placeholder: type === 'In' ? 'e.g. Direct purchase from local market' : 'e.g. Floor 3 linen replenishment', col: 12 });
    }
    UI.modal({
      title: meta[0], sub: meta[3], icon: meta[1], tone: meta[2],
      body: UI.form(fields) + '<div id="mvInfo" class="mt-2"></div>',
      onOpen: m => {
        const info = () => { const it = find('inventory', $('[name=itemId]', m.body).value); $('#mvInfo', m.body).innerHTML = it ? `<div class="alert alert-info small"><i class="bi bi-info-circle"></i><span>${esc(it.name)}: <b>${it.qty} ${esc(it.unit)}</b> in stock · reorder level ${it.reorderLevel} · ${esc(it.location || '')}</span></div>` : ''; };
        $('[name=itemId]', m.body).addEventListener('change', info); info();
      },
      buttons: [{ label: 'Cancel' }, {
        label: 'Post ' + (type === 'Adjustment' ? 'Adjustment' : type === 'In' ? 'Stock In' : 'Stock Out'), cls: 'btn-primary', icon: 'bi-check2', onClick: m => {
          if (!UI.validate(m.body)) return;
          const f = UI.readForm(m.body);
          const it = find('inventory', f.itemId); if (!it) return;
          let q = Math.floor(+f.qty || 0), delta;
          if (type === 'In') { if (q <= 0) return UI.toast('Quantity must be at least 1.', 'error'); delta = q; }
          else if (type === 'Out') {
            if (q <= 0) return UI.toast('Quantity must be at least 1.', 'error');
            if (q > it.qty) return UI.toast(`Only ${it.qty} ${it.unit} of ${it.name} in stock — cannot issue ${q}.`, 'error', 'Insufficient stock');
            delta = -q;
          } else {
            delta = f.mode === 'set' ? q - it.qty : (f.mode === 'minus' ? -q : q);
            if (it.qty + delta < 0) return UI.toast('Adjustment would make stock negative.', 'error', 'Invalid adjustment');
            if (!delta) return UI.toast('No change — counted quantity equals current stock.', 'info');
          }
          it.qty += delta;
          DB.stockMoves.push({ id: 'SM-' + Seq.next('move', 0), itemId: it.id, date: DU.now(), type, qty: type === 'Adjustment' ? delta : q, ref: f.ref || '', note: f.note || '', by: me() });
          Store.save();
          App.log(`${type === 'In' ? 'Stock in' : type === 'Out' ? 'Stock issued' : 'Stock adjusted'}: ${it.name} ${delta > 0 ? '+' : ''}${delta} ${it.unit}`, 'bi-box-seam');
          UI.toast(`${it.name}: ${delta > 0 ? '+' : ''}${delta} ${it.unit}. New balance ${it.qty} ${it.unit}.`, 'success', type === 'Adjustment' ? 'Adjustment posted' : 'Stock ' + (type === 'In' ? 'received' : 'issued'));
          if (it.qty <= it.reorderLevel && it.qty - delta > it.reorderLevel) App.notify(`Low stock: ${it.name} is down to ${it.qty} ${it.unit}.`, 'bi-box-seam', 'amber', 'inventory');
          m.close(); App.refresh();
        }
      }]
    });
  }

  function itemHistory(it) {
    const mv = DB.stockMoves.filter(m => m.itemId === it.id).slice().reverse();
    UI.drawer({
      title: it.name, sub: `${it.sku} · ${it.category}`, icon: 'bi-clock-history', size: 'lg',
      body: `<div class="grid g-3 mb-3" style="gap:10px"><div class="mini-stat"><div class="l">In stock</div><div class="v">${it.qty} ${esc(it.unit)}</div></div><div class="mini-stat"><div class="l">Reorder level</div><div class="v">${it.reorderLevel}</div></div><div class="mini-stat"><div class="l">Stock value</div><div class="v">${fmt.money(it.qty * it.purchasePrice)}</div></div></div>
        <div class="kv mb-3"><div class="k">Supplier</div><div class="v">${esc(supName(it.supplierId))}</div><div class="k">Location</div><div class="v">${esc(it.location || '—')}</div><div class="k">Purchase price</div><div class="v">${fmt.money(it.purchasePrice)}</div><div class="k">Status</div><div class="v">${stockBadge(it)}</div></div>
        <h4 class="mb-2">Movement history</h4>${mv.length ? `<table class="dt compact"><thead><tr><th>Date</th><th>Type</th><th class="num">Qty</th><th>Ref / Note</th><th>By</th></tr></thead><tbody>${mv.map(m => `<tr><td class="nowrap">${fmt.dt(m.date)}</td><td>${typeBadge(m.type)}</td><td class="num fw-6 ${signed(m) < 0 ? 'c-red' : 'c-green'}">${signed(m) > 0 ? '+' : ''}${signed(m)}</td><td class="small">${esc(m.ref || '')}${m.ref && m.note ? ' · ' : ''}${esc(m.note || '')}</td><td class="small">${esc(empName(m.by))}</td></tr>`).join('')}</tbody></table>` : UI.empty('bi-clock-history', 'No movements yet')}`,
      footer: `<button class="btn btn-outline" data-close>Close</button><button class="btn btn-primary" id="hIn"><i class="bi bi-box-arrow-in-down"></i>Stock In</button>`,
      onOpen: d => { $('#hIn', d.el).onclick = () => { d.close(); moveForm('In', it.id); }; }
    });
  }
  const signed = m => m.type === 'Out' ? -Math.abs(m.qty) : (m.type === 'In' ? Math.abs(m.qty) : m.qty);
  const typeBadge = t => t === 'In' ? UI.badge('Stock In', 'green', true) : (t === 'Out' ? UI.badge('Stock Out', 'amber', true) : UI.badge('Adjustment', 'blue', true));

  /* ---------------- Alerts ---------------- */
  function alerts(body) {
    const list = lowItems();
    if (!list.length) { body.innerHTML = `<div class="card-b">${UI.empty('bi-check2-circle', 'All stock above reorder level', 'Nothing to reorder right now.')}</div>`; return; }
    const bySup = groupBy(list, i => i.supplierId || '');
    body.innerHTML = `<div class="card-b"><div class="flex items-center justify-between mb-3"><div class="small muted">${list.length} item(s) at or below reorder level, grouped by preferred supplier. Suggested quantity restores stock to 3× reorder level.</div></div>
      ${Object.entries(bySup).map(([sid, its]) => `<div class="card mb-3"><div class="card-h"><h3><i class="bi bi-truck"></i>${esc(sid ? supName(sid) : 'No preferred supplier')}</h3><button class="btn btn-sm btn-primary" data-po="${sid}"><i class="bi bi-cart-plus"></i>Create PO (${its.length})</button></div>
        <div class="card-b" style="padding:0"><table class="dt compact"><thead><tr><th>Item</th><th>Category</th><th class="num">In stock</th><th class="num">Reorder</th><th>Level</th><th class="num">Suggested</th><th class="num">Est. cost</th><th></th></tr></thead><tbody>${its.map(i => { const sug = suggest(i); const pc = Math.min(100, Math.round(i.qty / Math.max(1, i.reorderLevel) * 100)); return `<tr><td class="strong">${esc(i.name)}<div class="xs muted mono">${esc(i.sku)}</div></td><td>${esc(i.category)}</td><td class="num fw-7 ${i.qty <= 0 ? 'c-red' : 'c-amber'}">${i.qty} ${esc(i.unit)}</td><td class="num">${i.reorderLevel}</td><td style="min-width:110px"><div class="progress"><span style="width:${pc}%;background:${i.qty <= 0 ? 'var(--red)' : 'var(--amber)'}"></span></div></td><td class="num">${sug}</td><td class="num">${fmt.money(sug * i.purchasePrice)}</td><td><button class="act" data-in1="${i.id}" title="Stock in"><i class="bi bi-box-arrow-in-down"></i></button></td></tr>`; }).join('')}</tbody></table></div></div>`).join('')}</div>`;
    body.onclick = e => {
      const p = e.target.closest('[data-po]');
      if (p) {
        const its = bySup[p.dataset.po] || [];
        if (!window.Purchases || !window.Purchases.newPO) return UI.toast('Purchases module not loaded.', 'error');
        return window.Purchases.newPO({ supplierId: p.dataset.po || '', items: its.map(i => ({ itemId: i.id, name: i.name, qty: suggest(i), price: i.purchasePrice })), notes: 'Auto-generated from low stock alert' });
      }
      const s = e.target.closest('[data-in1]'); if (s) moveForm('In', s.dataset.in1);
    };
  }
  const suggest = i => Math.max(1, i.reorderLevel * 3 - i.qty);

  /* ---------------- Movements ---------------- */
  function moves(body) {
    body.innerHTML = '<div id="mvT"></div>';
    UI.table($('#mvT', body), {
      data: () => DB.stockMoves, pageSize: 15, exportName: 'stock_movements', defaultSort: { key: 'date', dir: 'desc' },
      search: m => { const i = find('inventory', m.itemId); return m.id + ' ' + (i ? i.name : m.itemId) + ' ' + (m.ref || '') + ' ' + (m.note || ''); }, searchPlaceholder: 'Search item, reference, note...',
      filters: [{ key: 'type', label: 'All types', options: ['In', 'Out', 'Adjustment'] }, { key: 'cat', label: 'All categories', options: DB.inventoryCategories, test: (m, v) => (find('inventory', m.itemId) || {}).category === v }, { key: 'period', label: 'Any time', options: [{ value: '1', label: 'Today' }, { value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }], test: (m, v) => m.date.slice(0, 10) >= DU.add(DU.today(), -(+v - 1)) }],
      columns: [
        { key: 'date', label: 'Date & Time', render: m => `<span class="nowrap">${fmt.dt(m.date)}</span>` },
        { key: 'id', label: 'Ref ID', render: m => `<span class="mono xs">${m.id}</span>` },
        { key: 'item', label: 'Item', sort: m => (find('inventory', m.itemId) || {}).name || '', render: m => { const i = find('inventory', m.itemId); return i ? `<div class="strong">${esc(i.name)}</div><div class="xs muted">${esc(i.category)}</div>` : `<span class="muted">${esc(m.itemId)} (deleted)</span>`; }, csv: m => (find('inventory', m.itemId) || { name: m.itemId }).name },
        { key: 'type', label: 'Type', render: m => typeBadge(m.type) },
        { key: 'qty', label: 'Qty', cls: 'num', sort: m => signed(m), render: m => { const s = signed(m), i = find('inventory', m.itemId); return `<span class="fw-7 ${s < 0 ? 'c-red' : 'c-green'}">${s > 0 ? '+' : ''}${s}</span> <span class="xs muted">${i ? esc(i.unit) : ''}</span>`; }, csv: m => signed(m) },
        { key: 'ref', label: 'Reference', render: m => esc(m.ref || '—') },
        { key: 'note', label: 'Note', render: m => `<span class="small">${esc(m.note || '')}</span>` },
        { key: 'by', label: 'By', sort: m => empName(m.by), render: m => `<span class="small">${esc(empName(m.by))}</span>`, csv: m => empName(m.by) }
      ]
    });
  }

  /* ---------------- Categories ---------------- */
  function categories(body) {
    const cats = DB.inventoryCategories;
    body.innerHTML = `<div class="card-b"><div class="flex items-center justify-between mb-3"><div class="small muted">${cats.length} categories. Renaming updates every item in the category.</div><button class="btn btn-sm btn-primary" id="catAdd"><i class="bi bi-plus-lg"></i>Add Category</button></div>
      <div class="grid g-4" style="gap:14px">${cats.map((c, i) => { const its = DB.inventory.filter(x => x.category === c); const low = its.filter(x => x.qty <= x.reorderLevel).length; return `<div class="card"><div class="card-b"><div class="flex items-center gap-2 mb-2"><div class="li-ic tone-${['teal', 'blue', 'indigo', 'green', 'purple', 'amber', 'orange', 'navy'][i % 8]}"><i class="bi bi-tag"></i></div><div class="flex-1 fw-7">${esc(c)}</div><div class="act-group"><button class="act" data-ren="${i}" title="Rename"><i class="bi bi-pencil"></i></button><button class="act danger" data-cdel="${i}" title="Delete"><i class="bi bi-trash"></i></button></div></div>
        <div class="stat-row"><span class="sr-l">Items</span><span class="sr-v">${its.length}</span></div><div class="stat-row"><span class="sr-l">Stock value</span><span class="sr-v">${fmt.money(its.reduce((s, x) => s + x.qty * x.purchasePrice, 0))}</span></div><div class="stat-row"><span class="sr-l">Low / out</span><span class="sr-v ${low ? 'c-amber' : ''}">${low}</span></div></div></div>`; }).join('')}</div></div>`;
    $('#catAdd', body).onclick = async () => {
      const r = await UI.prompt({ title: 'Add Category', icon: 'bi-tag', fields: [{ name: 'name', label: 'Category name', required: true }], confirmText: 'Add' });
      if (!r) return; const n = r.name.trim(); if (!n) return;
      if (cats.some(c => c.toLowerCase() === n.toLowerCase())) return UI.toast('Category already exists.', 'error');
      cats.push(n); Store.save(); App.log('Inventory category added: ' + n, 'bi-tag'); UI.toast('Category "' + n + '" added.', 'success'); App.refresh();
    };
    body.onclick = async e => {
      const r = e.target.closest('[data-ren]'), d = e.target.closest('[data-cdel]');
      if (r) {
        const old = cats[+r.dataset.ren];
        const v = await UI.prompt({ title: 'Rename Category', icon: 'bi-pencil', fields: [{ name: 'name', label: 'Category name', value: old, required: true }], confirmText: 'Rename' });
        if (!v) return; const n = v.name.trim(); if (!n || n === old) return;
        if (cats.some(c => c.toLowerCase() === n.toLowerCase() && c !== old)) return UI.toast('Category already exists.', 'error');
        cats[cats.indexOf(old)] = n; let k = 0; DB.inventory.forEach(x => { if (x.category === old) { x.category = n; k++; } });
        Store.save(); App.log(`Inventory category renamed: ${old} → ${n}`, 'bi-tag'); UI.toast(`Renamed to "${n}" (${k} item(s) updated).`, 'success'); App.refresh();
      } else if (d) {
        const c = cats[+d.dataset.cdel]; const n = DB.inventory.filter(x => x.category === c).length;
        if (n) return UI.toast(`"${c}" has ${n} item(s). Move or delete them first.`, 'warning', 'Category in use');
        if (!await UI.confirm({ title: 'Delete category', heading: 'Delete "' + c + '"?', message: 'This category has no items and will be removed.', danger: true, confirmText: 'Delete', icon: 'bi-trash' })) return;
        cats.splice(cats.indexOf(c), 1); Store.save(); App.log('Inventory category deleted: ' + c, 'bi-trash'); UI.toast('Category deleted.', 'success'); App.refresh();
      }
    };
  }

  App.register('inventory', { title: 'Inventory', sub: 'Stock & stores', render });
})();
