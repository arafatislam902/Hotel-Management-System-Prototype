/* =====================================================================
   Suppliers & purchase management
   ===================================================================== */
(function () {
  'use strict';
  const TABS = [{ key: 'suppliers', label: 'Suppliers', icon: 'bi-truck' }, { key: 'orders', label: 'Purchase Orders', icon: 'bi-cart-check' }, { key: 'payments', label: 'Supplier Payments', icon: 'bi-cash-coin' }, { key: 'dues', label: 'Supplier Dues', icon: 'bi-exclamation-circle' }, { key: 'history', label: 'Purchase History', icon: 'bi-clock-history' }];
  const PO_FLOW = ['Draft', 'Ordered', 'Received', 'Cancelled'];
  const ensure = () => { if (!Array.isArray(DB.supplierPayments)) DB.supplierPayments = []; };
  const me = () => (DB.employees.find(e => e.name === 'Tanvir Ahmed') || DB.employees[0] || { id: 'EMP-001' }).id;
  const supName = id => (find('suppliers', id) || { name: '—' }).name;
  const empName = id => (find('employees', id) || { name: id || '—' }).name;
  const poDue = p => p.status === 'Received' ? Math.max(0, (p.total || 0) - (p.paid || 0)) : 0;
  const supDue = s => DB.purchases.filter(p => p.supplierId === s.id).reduce((t, p) => t + poDue(p), 0);
  const stars = n => `<span class="c-gold nowrap">${[1, 2, 3, 4, 5].map(i => `<i class="bi bi-star${i <= Math.round(+n || 0) ? '-fill' : ''}"></i>`).join('')}</span>`;
  const poBadge = s => UI.badge(s, { Draft: 'slate', Ordered: 'blue', Received: 'green', Cancelled: 'red' }[s]);

  function render(view, params) {
    ensure();
    let tab = params.tab || 'suppliers';
    const totalDue = DB.suppliers.reduce((t, s) => t + supDue(s), 0);
    const ym = DU.ym(DU.today());
    const monthPurch = DB.purchases.filter(p => p.status !== 'Cancelled' && p.date.slice(0, 7) === ym).reduce((t, p) => t + p.total, 0);
    const open = DB.purchases.filter(p => p.status === 'Draft' || p.status === 'Ordered').length;
    view.innerHTML = `
      <div class="page-head"><div><h1>Suppliers &amp; Purchases</h1><div class="ph-sub">Vendor master, purchase orders, goods receiving &amp; supplier payables</div></div>
        <div class="ph-actions"><button class="btn btn-outline" id="spPay"><i class="bi bi-cash-coin"></i>Pay Supplier</button><button class="btn btn-outline" id="spAdd"><i class="bi bi-person-plus"></i>Add Supplier</button><button class="btn btn-primary" id="spPO"><i class="bi bi-cart-plus"></i>New Purchase Order</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Active Suppliers', value: fmt.num(DB.suppliers.filter(s => s.status === 'Active').length), icon: 'bi-truck', tone: 'navy', foot: DB.suppliers.length + ' in vendor master' })}
        ${UI.kpi({ label: 'Purchases This Month', value: fmt.moneyShort(monthPurch), icon: 'bi-cart-check', tone: 'teal', foot: fmt.month(ym + '-01') })}
        ${UI.kpi({ label: 'Open POs', value: fmt.num(open), icon: 'bi-hourglass-split', tone: 'blue', foot: 'Draft & ordered' })}
        ${UI.kpi({ label: 'Supplier Dues', value: fmt.moneyShort(totalDue), icon: 'bi-exclamation-circle', tone: 'red', foot: DB.suppliers.filter(s => supDue(s) > 0).length + ' supplier(s) payable' })}
        ${UI.kpi({ label: 'Paid This Month', value: fmt.moneyShort(DB.supplierPayments.filter(p => p.date.slice(0, 7) === ym).reduce((t, p) => t + p.amount, 0)), icon: 'bi-cash-stack', tone: 'green', foot: 'Recorded supplier payments' })}
      </div>
      <div class="card">${UI.tabs(TABS, tab)}<div id="spBody"></div></div>`;
    const body = $('#spBody', view);
    const show = k => { tab = k; history.replaceState(null, '', '#/suppliers?tab=' + k); ({ suppliers, orders, payments, dues, history: hist })[k](body); };
    UI.bindTabs(view, show);
    $('#spAdd', view).onclick = () => supplierForm();
    $('#spPO', view).onclick = () => poForm();
    $('#spPay', view).onclick = () => payForm();
    show(tab);
  }

  /* ---------------- Suppliers ---------------- */
  function suppliers(body) {
    body.innerHTML = '<div id="suT"></div>';
    UI.table($('#suT', body), {
      data: () => DB.suppliers, pageSize: 12, exportName: 'suppliers', defaultSort: { key: 'name', dir: 'asc' },
      search: s => s.id + ' ' + s.name + ' ' + s.contact + ' ' + s.phone + ' ' + s.category, searchPlaceholder: 'Search supplier, contact, phone...',
      filters: [{ key: 'category', label: 'All categories', options: [...new Set(DB.suppliers.map(s => s.category))].sort() }, { key: 'status', label: 'All statuses', options: ['Active', 'Inactive'] }, { key: 'due', label: 'Dues', options: [{ value: 'y', label: 'Has dues' }, { value: 'n', label: 'No dues' }], test: (s, v) => v === 'y' ? supDue(s) > 0 : supDue(s) === 0 }],
      onRowClick: s => profile(s),
      columns: [
        { key: 'name', label: 'Supplier', render: s => UI.person(s.name, `${s.id} · ${esc(s.category)}`) },
        { key: 'contact', label: 'Contact', render: s => `${esc(s.contact)}<div class="xs muted">${esc(s.phone)}</div>` },
        { key: 'terms', label: 'Terms', render: s => `<span class="small">${esc(s.terms)}</span>` },
        { key: 'pos', label: 'POs', cls: 'num', sort: s => DB.purchases.filter(p => p.supplierId === s.id).length, render: s => DB.purchases.filter(p => p.supplierId === s.id).length },
        { key: 'purch', label: 'Total Purchases', cls: 'num', sort: s => sum(DB.purchases.filter(p => p.supplierId === s.id && p.status === 'Received'), 'total'), render: s => fmt.money(sum(DB.purchases.filter(p => p.supplierId === s.id && p.status === 'Received'), 'total')) },
        { key: 'due', label: 'Due', cls: 'num', sort: s => supDue(s), render: s => { const d = supDue(s); return d ? `<span class="c-red fw-6">${fmt.money(d)}</span>` : '<span class="c-green">—</span>'; }, csv: s => supDue(s) },
        { key: 'rating', label: 'Rating', render: s => stars(s.rating), csv: s => s.rating },
        { key: 'status', label: 'Status', render: s => UI.badge(s.status) },
        { key: 'act', label: '', sortable: false, csv: false, render: s => `<div class="act-group"><button class="act" data-spo="${s.id}" title="New PO"><i class="bi bi-cart-plus"></i></button>${supDue(s) ? `<button class="act" data-spay="${s.id}" title="Pay"><i class="bi bi-cash-coin"></i></button>` : ''}<button class="act" data-sed="${s.id}" title="Edit"><i class="bi bi-pencil"></i></button><button class="act danger" data-sdel="${s.id}" title="Delete"><i class="bi bi-trash"></i></button></div>` }
      ]
    });
    body.onclick = e => {
      const t = e.target.closest('[data-spo],[data-spay],[data-sed],[data-sdel]'); if (!t) return;
      e.stopPropagation();
      const d = t.dataset;
      if (d.spo) poForm({ supplierId: d.spo });
      else if (d.spay) payForm(d.spay);
      else if (d.sed) supplierForm(find('suppliers', d.sed));
      else if (d.sdel) delSupplier(find('suppliers', d.sdel));
    };
  }

  function supplierForm(s) {
    const isNew = !s;
    const v = s || { name: '', category: 'Housekeeping', contact: '', phone: '+880', email: '', address: '', bin: '', terms: '15 days credit', status: 'Active', rating: 4 };
    const cats = [...new Set(DB.suppliers.map(x => x.category).concat(['Food & Beverage', 'Housekeeping', 'Linen', 'Amenities', 'Maintenance', 'Stationery', 'Beverages']))].sort();
    UI.modal({
      title: isNew ? 'Add Supplier' : 'Edit Supplier · ' + s.name, icon: 'bi-truck', size: 'lg',
      body: UI.form([
        { name: 'name', label: 'Company name', required: true, value: v.name, col: 8 },
        { name: 'category', label: 'Category', type: 'select', options: cats, value: v.category, col: 4 },
        { name: 'contact', label: 'Contact person', required: true, value: v.contact, col: 4 },
        { name: 'phone', label: 'Phone', required: true, value: v.phone, col: 4 },
        { name: 'email', label: 'Email', value: v.email, col: 4 },
        { name: 'address', label: 'Address', value: v.address, col: 8 },
        { name: 'bin', label: 'BIN / VAT reg.', value: v.bin, col: 4 },
        { name: 'terms', label: 'Payment terms', type: 'select', options: ['Cash on delivery', '7 days credit', '15 days credit', '30 days credit', '45 days credit', 'Advance payment'], value: v.terms, col: 4 },
        { name: 'rating', label: 'Rating', type: 'select', options: ['5', '4', '3', '2', '1'].map(x => ({ value: x, label: x + ' ★' })), value: String(v.rating), col: 4 },
        { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'], value: v.status, col: 4 }
      ]),
      buttons: [{ label: 'Cancel' }, {
        label: isNew ? 'Add Supplier' : 'Save Changes', cls: 'btn-primary', icon: 'bi-check2', onClick: m => {
          if (!UI.validate(m.body)) return;
          const f = UI.readForm(m.body);
          if (!/^\+?[0-9 -]{10,16}$/.test(f.phone.trim())) return UI.toast('Enter a valid phone number, e.g. +8801712345678.', 'error');
          if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) return UI.toast('Enter a valid email address.', 'error');
          if (DB.suppliers.some(x => x !== s && x.name.toLowerCase() === f.name.trim().toLowerCase())) return UI.toast('A supplier with this name already exists.', 'error');
          const data = { name: f.name.trim(), category: f.category, contact: f.contact.trim(), phone: f.phone.trim(), email: f.email.trim(), address: f.address.trim(), bin: f.bin.trim(), terms: f.terms, rating: +f.rating, status: f.status };
          if (isNew) {
            const id = 'SUP-' + pad(Seq.next('supplier', DB.suppliers.length), 3);
            DB.suppliers.push(Object.assign({ id }, data));
            App.log('Supplier added: ' + data.name, 'bi-truck'); UI.toast(data.name + ' added to vendor master.', 'success', 'Supplier created');
          } else {
            Object.assign(s, data); App.log('Supplier updated: ' + data.name, 'bi-truck'); UI.toast('Supplier details saved.', 'success');
          }
          Store.save(); m.close(); App.refresh();
        }
      }]
    });
  }

  async function delSupplier(s) {
    const pos = DB.purchases.filter(p => p.supplierId === s.id);
    if (pos.some(p => p.status === 'Draft' || p.status === 'Ordered')) return UI.toast(s.name + ' has open purchase orders. Cancel or receive them first.', 'warning', 'Cannot delete');
    if (supDue(s) > 0) return UI.toast(`${s.name} has ${fmt.money(supDue(s))} outstanding. Settle dues before deleting, or mark the supplier Inactive.`, 'warning', 'Cannot delete');
    const ok = await UI.confirm({ title: 'Delete supplier', heading: 'Delete ' + s.name + '?', message: pos.length ? `${pos.length} historical purchase order(s) will stay on record for audit.` : 'This supplier will be removed from the vendor master.', danger: true, confirmText: 'Delete Supplier', icon: 'bi-trash' });
    if (!ok) return;
    DB.suppliers.splice(DB.suppliers.indexOf(s), 1);
    DB.inventory.forEach(i => { if (i.supplierId === s.id) i.supplierId = ''; });
    Store.save(); App.log('Supplier deleted: ' + s.name, 'bi-trash'); UI.toast(s.name + ' deleted.', 'success'); App.refresh();
  }

  function profile(s) {
    const pos = DB.purchases.filter(p => p.supplierId === s.id).sort((a, b) => b.date.localeCompare(a.date));
    const pays = DB.supplierPayments.filter(p => p.supplierId === s.id).sort((a, b) => b.date.localeCompare(a.date));
    const items = DB.inventory.filter(i => i.supplierId === s.id);
    const d = supDue(s);
    UI.drawer({
      title: s.name, sub: s.id + ' · ' + s.category, icon: 'bi-truck', size: 'lg',
      body: `<div class="grid g-3 mb-3" style="gap:10px"><div class="mini-stat"><div class="l">Total purchased</div><div class="v">${fmt.money(sum(pos.filter(p => p.status === 'Received'), 'total'))}</div></div><div class="mini-stat"><div class="l">Paid</div><div class="v c-green">${fmt.money(sum(pos.filter(p => p.status === 'Received'), 'paid'))}</div></div><div class="mini-stat"><div class="l">Due</div><div class="v ${d ? 'c-red' : ''}">${fmt.money(d)}</div></div></div>
        <div class="kv mb-3"><div class="k">Contact</div><div class="v">${esc(s.contact)}</div><div class="k">Phone</div><div class="v">${esc(s.phone)}</div><div class="k">Email</div><div class="v">${esc(s.email || '—')}</div><div class="k">Address</div><div class="v">${esc(s.address || '—')}</div><div class="k">BIN</div><div class="v">${esc(s.bin || '—')}</div><div class="k">Terms</div><div class="v">${esc(s.terms)}</div><div class="k">Rating</div><div class="v">${stars(s.rating)}</div><div class="k">Status</div><div class="v">${UI.badge(s.status)}</div></div>
        <h4 class="mb-2">Supplied items (${items.length})</h4><div class="chips mb-3">${items.map(i => `<span class="chip">${esc(i.name)}</span>`).join('') || '<span class="muted small">None linked</span>'}</div>
        <h4 class="mb-2">Purchase orders</h4>${pos.length ? `<table class="dt compact mb-3"><thead><tr><th>PO</th><th>Date</th><th>Status</th><th class="num">Total</th><th class="num">Due</th></tr></thead><tbody>${pos.map(p => `<tr><td class="strong">${p.id}</td><td>${fmt.date(p.date)}</td><td>${poBadge(p.status)}</td><td class="num">${fmt.money(p.total)}</td><td class="num ${poDue(p) ? 'c-red' : ''}">${fmt.money(poDue(p))}</td></tr>`).join('')}</tbody></table>` : UI.empty('bi-cart', 'No purchase orders')}
        <h4 class="mb-2">Payments</h4>${pays.length ? `<table class="dt compact"><thead><tr><th>Date</th><th>PO</th><th>Method</th><th class="num">Amount</th></tr></thead><tbody>${pays.map(p => `<tr><td>${fmt.dt(p.date)}</td><td>${esc(p.poId)}</td><td>${esc(p.method)}</td><td class="num">${fmt.money(p.amount)}</td></tr>`).join('')}</tbody></table>` : '<div class="muted small">No payments recorded in this system yet.</div>'}`,
      footer: `<button class="btn btn-outline" data-close>Close</button><button class="btn btn-outline" id="pfEd"><i class="bi bi-pencil"></i>Edit</button>${d ? '<button class="btn btn-outline" id="pfPay"><i class="bi bi-cash-coin"></i>Pay</button>' : ''}<button class="btn btn-primary" id="pfPO"><i class="bi bi-cart-plus"></i>New PO</button>`,
      onOpen: m => {
        $('#pfEd', m.el).onclick = () => { m.close(); supplierForm(s); };
        $('#pfPO', m.el).onclick = () => { m.close(); poForm({ supplierId: s.id }); };
        const p = $('#pfPay', m.el); if (p) p.onclick = () => { m.close(); payForm(s.id); };
      }
    });
  }

  /* ---------------- Purchase orders ---------------- */
  function poForm(prefill, po) {
    prefill = prefill || {};
    const isNew = !po;
    if (!DB.suppliers.length) return UI.toast('Add a supplier first.', 'warning');
    const src = po || prefill;
    let lines = (src.items || []).map(x => ({ itemId: x.itemId, name: x.name, qty: x.qty, price: x.price }));
    const sups = DB.suppliers.filter(s => s.status === 'Active' || s.id === src.supplierId).map(s => ({ value: s.id, label: s.name + ' — ' + s.category }));
    const invOpts = sid => { const all = DB.inventory.slice().sort((a, b) => (b.supplierId === sid) - (a.supplierId === sid) || a.name.localeCompare(b.name)); return all.map(i => ({ value: i.id, label: `${i.name} (${i.qty} ${i.unit})${i.supplierId === sid ? ' ★' : ''}` })); };
    const T = DU.today();
    const m = UI.modal({
      title: isNew ? 'New Purchase Order' : 'Edit Purchase Order · ' + po.id, icon: 'bi-cart-plus', size: 'xl',
      body: UI.form([
        { name: 'supplierId', label: 'Supplier', type: 'select', options: sups, value: src.supplierId || '', placeholderOpt: '— Select supplier —', required: true, col: 6 },
        { name: 'date', label: 'Order date', type: 'date', value: src.date || T, required: true, col: 3 },
        { name: 'expectedDate', label: 'Expected delivery', type: 'date', value: src.expectedDate || DU.add(T, 3), required: true, col: 3 }
      ]) + `<div class="flex items-center justify-between mt-3 mb-2"><h4>Order lines</h4><div class="flex gap-1"><button class="btn btn-sm btn-outline" id="poLow"><i class="bi bi-lightning"></i>Add supplier's low stock</button><button class="btn btn-sm btn-soft" id="poAddL"><i class="bi bi-plus-lg"></i>Add line</button></div></div>
        <table class="dt compact po-lines"><thead><tr><th style="width:44%">Item</th><th class="num" style="width:14%">Qty</th><th class="num" style="width:18%">Unit price (৳)</th><th class="num">Amount</th><th style="width:40px"></th></tr></thead><tbody id="poL"></tbody><tfoot><tr><td colspan="3" class="num fw-7">Order total</td><td class="num fw-7" id="poTot">৳0</td><td></td></tr></tfoot></table>
        <div class="mt-3">${UI.form([{ name: 'notes', label: 'Notes / delivery instructions', type: 'textarea', rows: 2, value: src.notes || '', col: 12 }])}</div>`,
      buttons: [{ label: 'Cancel' }, { label: 'Save as Draft', cls: 'btn-outline', icon: 'bi-file-earmark', onClick: mm => save(mm, 'Draft') }, { label: isNew ? 'Place Order' : 'Save & Mark Ordered', cls: 'btn-primary', icon: 'bi-send', onClick: mm => save(mm, 'Ordered') }]
    });
    const supSel = $('[name=supplierId]', m.body);
    const tb = $('#poL', m.body);
    const draw = () => {
      const opts = invOpts(supSel.value);
      tb.innerHTML = lines.length ? lines.map((l, i) => `<tr data-i="${i}"><td><select class="select" data-f="itemId">${UI.options(opts, l.itemId, '— Select item —')}</select></td><td><input class="input num" type="number" min="1" data-f="qty" value="${l.qty || ''}"></td><td><input class="input num" type="number" min="0" data-f="price" value="${l.price || ''}"></td><td class="num fw-6" data-amt>${fmt.money((+l.qty || 0) * (+l.price || 0))}</td><td><button class="act danger" data-rm="${i}" title="Remove"><i class="bi bi-x-lg"></i></button></td></tr>`).join('') : `<tr><td colspan="5">${UI.empty('bi-cart', 'No lines yet', 'Add items from inventory')}</td></tr>`;
      total();
    };
    const total = () => { $('#poTot', m.body).textContent = fmt.money(lines.reduce((s, l) => s + (+l.qty || 0) * (+l.price || 0), 0)); };
    tb.addEventListener('change', e => {
      const tr = e.target.closest('tr[data-i]'); if (!tr) return; const l = lines[+tr.dataset.i]; const f = e.target.dataset.f;
      if (f === 'itemId') { const it = find('inventory', e.target.value); l.itemId = e.target.value; l.name = it ? it.name : ''; if (it && !l.price) { l.price = it.purchasePrice; } if (it && !l.qty) l.qty = Math.max(1, it.reorderLevel * 3 - it.qty); draw(); }
    });
    tb.addEventListener('input', e => {
      const tr = e.target.closest('tr[data-i]'); if (!tr) return; const l = lines[+tr.dataset.i]; const f = e.target.dataset.f;
      if (f === 'qty' || f === 'price') { l[f] = e.target.value === '' ? '' : +e.target.value; $('[data-amt]', tr).textContent = fmt.money((+l.qty || 0) * (+l.price || 0)); total(); }
    });
    tb.addEventListener('click', e => { const r = e.target.closest('[data-rm]'); if (r) { lines.splice(+r.dataset.rm, 1); draw(); } });
    $('#poAddL', m.body).onclick = () => { lines.push({ itemId: '', name: '', qty: '', price: '' }); draw(); };
    $('#poLow', m.body).onclick = () => {
      if (!supSel.value) return UI.toast('Select a supplier first.', 'warning');
      const low = DB.inventory.filter(i => i.supplierId === supSel.value && i.qty <= i.reorderLevel && !lines.some(l => l.itemId === i.id));
      if (!low.length) return UI.toast('No low-stock items for this supplier.', 'info');
      low.forEach(i => lines.push({ itemId: i.id, name: i.name, qty: Math.max(1, i.reorderLevel * 3 - i.qty), price: i.purchasePrice }));
      draw(); UI.toast(low.length + ' low-stock item(s) added.', 'success');
    };
    supSel.addEventListener('change', draw);
    if (!lines.length) lines.push({ itemId: '', name: '', qty: '', price: '' });
    draw();

    function save(mm, status) {
      if (!UI.validate(mm.body)) return;
      const f = UI.readForm(mm.body);
      const clean = lines.filter(l => l.itemId);
      if (!clean.length) return UI.toast('Add at least one item line.', 'error');
      if (clean.some(l => !(+l.qty > 0))) return UI.toast('Every line needs a quantity of at least 1.', 'error');
      if (clean.some(l => !(+l.price >= 0) || l.price === '')) return UI.toast('Every line needs a unit price.', 'error');
      if (new Set(clean.map(l => l.itemId)).size !== clean.length) return UI.toast('The same item appears on more than one line. Merge them.', 'error');
      if (f.expectedDate < f.date) return UI.toast('Expected delivery cannot be before the order date.', 'error');
      const items = clean.map(l => ({ itemId: l.itemId, name: (find('inventory', l.itemId) || {}).name || l.name, qty: Math.floor(+l.qty), price: +l.price }));
      const tot = items.reduce((s, x) => s + x.qty * x.price, 0);
      const data = { supplierId: f.supplierId, date: f.date, expectedDate: f.expectedDate, items, total: tot, notes: f.notes || '', status };
      let rec;
      if (isNew) {
        rec = Object.assign({ id: 'PO-' + Seq.next('po', 2200), paid: 0, invoiceNo: '' }, data);
        DB.purchases.push(rec);
        App.log(`Purchase order ${rec.id} ${status === 'Draft' ? 'drafted' : 'placed'} with ${supName(rec.supplierId)}`, 'bi-cart-plus');
        UI.toast(`${rec.id} · ${fmt.money(tot)} · ${supName(rec.supplierId)}`, 'success', status === 'Draft' ? 'Draft saved' : 'Purchase order placed');
      } else {
        rec = Object.assign(po, data);
        App.log('Purchase order updated: ' + po.id, 'bi-cart'); UI.toast(po.id + ' updated.', 'success');
      }
      Store.save(); mm.close();
      if (location.hash.indexOf('#/suppliers') === 0) App.go('suppliers', { tab: 'orders' }); else App.refresh();
    }
  }

  function orders(body) {
    body.innerHTML = '<div id="poT"></div>';
    UI.table($('#poT', body), {
      data: () => DB.purchases, pageSize: 12, exportName: 'purchase_orders', defaultSort: { key: 'date', dir: 'desc' },
      search: p => p.id + ' ' + supName(p.supplierId) + ' ' + (p.invoiceNo || '') + ' ' + p.items.map(i => i.name).join(' '), searchPlaceholder: 'Search PO, supplier, item, invoice...',
      filters: [{ key: 'status', label: 'All statuses', options: PO_FLOW }, { key: 'supplierId', label: 'All suppliers', options: DB.suppliers.map(s => ({ value: s.id, label: s.name })) }, { key: 'pay', label: 'Payment', options: [{ value: 'due', label: 'Has due' }, { value: 'paid', label: 'Fully paid' }], test: (p, v) => p.status === 'Received' && (v === 'due' ? poDue(p) > 0 : poDue(p) === 0) }],
      onRowClick: p => poView(p),
      footer: rows => `<tr><td colspan="5">${rows.length} order(s)</td><td class="num">${fmt.money(rows.filter(p => p.status !== 'Cancelled').reduce((s, p) => s + p.total, 0))}</td><td class="num">${fmt.money(rows.reduce((s, p) => s + (p.paid || 0), 0))}</td><td class="num c-red">${fmt.money(rows.reduce((s, p) => s + poDue(p), 0))}</td><td colspan="2"></td></tr>`,
      columns: [
        { key: 'id', label: 'PO No', render: p => `<span class="strong">${p.id}</span>${p.invoiceNo ? `<div class="xs muted">Inv ${esc(p.invoiceNo)}</div>` : ''}` },
        { key: 'supplier', label: 'Supplier', sort: p => supName(p.supplierId), render: p => esc(supName(p.supplierId)), csv: p => supName(p.supplierId) },
        { key: 'date', label: 'Order Date', render: p => fmt.date(p.date) },
        { key: 'expectedDate', label: 'Expected', render: p => `<span class="${(p.status === 'Ordered' && p.expectedDate < DU.today()) ? 'c-red fw-6' : ''}">${fmt.date(p.expectedDate)}</span>` },
        { key: 'lines', label: 'Items', sort: p => p.items.length, render: p => `<span class="small">${p.items.length} line(s)</span><div class="xs muted" style="max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.items.map(i => i.name).join(', '))}</div>`, csv: p => p.items.map(i => i.name + ' x' + i.qty).join('; ') },
        { key: 'total', label: 'Total', cls: 'num', render: p => `<span class="strong">${fmt.money(p.total)}</span>` },
        { key: 'paid', label: 'Paid', cls: 'num', render: p => fmt.money(p.paid || 0) },
        { key: 'due', label: 'Due', cls: 'num', sort: p => poDue(p), render: p => poDue(p) ? `<span class="c-red fw-6">${fmt.money(poDue(p))}</span>` : '—', csv: p => poDue(p) },
        { key: 'status', label: 'Status', render: p => poBadge(p.status) },
        { key: 'act', label: '', sortable: false, csv: false, render: p => `<div class="act-group">${p.status === 'Draft' ? `<button class="act" data-ord="${p.id}" title="Mark ordered"><i class="bi bi-send"></i></button>` : ''}${p.status === 'Ordered' ? `<button class="act" data-rcv="${p.id}" title="Receive goods"><i class="bi bi-box-arrow-in-down"></i></button>` : ''}${poDue(p) ? `<button class="act" data-ppay="${p.id}" title="Pay"><i class="bi bi-cash-coin"></i></button>` : ''}<button class="act" data-prt="${p.id}" title="Print"><i class="bi bi-printer"></i></button>${p.status === 'Draft' || p.status === 'Ordered' ? `<button class="act" data-ped="${p.id}" title="Edit"><i class="bi bi-pencil"></i></button><button class="act danger" data-pcan="${p.id}" title="Cancel PO"><i class="bi bi-x-circle"></i></button>` : ''}</div>` }
      ]
    });
    body.onclick = e => {
      const t = e.target.closest('[data-ord],[data-rcv],[data-ppay],[data-prt],[data-ped],[data-pcan]'); if (!t) return;
      e.stopPropagation();
      const d = t.dataset;
      if (d.ord) markOrdered(find('purchases', d.ord));
      else if (d.rcv) receive(find('purchases', d.rcv));
      else if (d.ppay) payForm(null, d.ppay);
      else if (d.prt) Docs.purchaseOrder(find('purchases', d.prt));
      else if (d.ped) { const p = find('purchases', d.ped); poForm(null, p); }
      else if (d.pcan) cancelPO(find('purchases', d.pcan));
    };
  }

  function poView(p) {
    const s = find('suppliers', p.supplierId) || {};
    const pays = DB.supplierPayments.filter(x => x.poId === p.id);
    const steps = ['Draft', 'Ordered', 'Received'];
    const idx = p.status === 'Cancelled' ? -1 : steps.indexOf(p.status);
    UI.drawer({
      title: p.id, sub: esc(s.name || '—') + ' · ' + fmt.date(p.date), icon: 'bi-cart-check', size: 'lg',
      body: `<div class="flex items-center gap-2 mb-3">${p.status === 'Cancelled' ? UI.badge('Cancelled', 'red') : steps.map((st, i) => `<span class="badge ${i <= idx ? 'b-teal' : 'b-slate'} no-dot">${i < idx ? '<i class="bi bi-check2"></i> ' : ''}${st}</span>${i < steps.length - 1 ? '<i class="bi bi-chevron-right muted"></i>' : ''}`).join('')}</div>
        <div class="grid g-3 mb-3" style="gap:10px"><div class="mini-stat"><div class="l">Total</div><div class="v">${fmt.money(p.total)}</div></div><div class="mini-stat"><div class="l">Paid</div><div class="v c-green">${fmt.money(p.paid || 0)}</div></div><div class="mini-stat"><div class="l">Due</div><div class="v ${poDue(p) ? 'c-red' : ''}">${fmt.money(poDue(p))}</div></div></div>
        <div class="kv mb-3"><div class="k">Supplier</div><div class="v">${esc(s.name || '—')}</div><div class="k">Expected delivery</div><div class="v">${fmt.date(p.expectedDate)}</div><div class="k">Supplier invoice</div><div class="v">${esc(p.invoiceNo || '—')}</div><div class="k">Terms</div><div class="v">${esc(s.terms || '—')}</div>${p.notes ? `<div class="k">Notes</div><div class="v">${esc(p.notes)}</div>` : ''}</div>
        <table class="dt compact mb-3"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Amount</th></tr></thead><tbody>${p.items.map(i => `<tr><td>${esc(i.name)}</td><td class="num">${i.qty}</td><td class="num">${fmt.money(i.price)}</td><td class="num">${fmt.money(i.qty * i.price)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3" class="num fw-7">Total</td><td class="num fw-7">${fmt.money(p.total)}</td></tr></tfoot></table>
        ${pays.length ? `<h4 class="mb-2">Payments</h4><table class="dt compact"><thead><tr><th>Date</th><th>Method</th><th>Reference</th><th class="num">Amount</th></tr></thead><tbody>${pays.map(x => `<tr><td>${fmt.dt(x.date)}</td><td>${esc(x.method)}</td><td class="small">${esc(x.reference || '—')}</td><td class="num">${fmt.money(x.amount)}</td></tr>`).join('')}</tbody></table>` : ''}`,
      footer: `<button class="btn btn-outline" data-close>Close</button><button class="btn btn-outline" id="pvPrt"><i class="bi bi-printer"></i>Print PO</button>${p.status === 'Draft' ? '<button class="btn btn-primary" id="pvOrd"><i class="bi bi-send"></i>Mark Ordered</button>' : ''}${p.status === 'Ordered' ? '<button class="btn btn-primary" id="pvRcv"><i class="bi bi-box-arrow-in-down"></i>Receive Goods</button>' : ''}${poDue(p) ? '<button class="btn btn-primary" id="pvPay"><i class="bi bi-cash-coin"></i>Record Payment</button>' : ''}`,
      onOpen: m => {
        $('#pvPrt', m.el).onclick = () => Docs.purchaseOrder(p);
        const o = $('#pvOrd', m.el); if (o) o.onclick = () => { m.close(); markOrdered(p); };
        const r = $('#pvRcv', m.el); if (r) r.onclick = () => { m.close(); receive(p); };
        const y = $('#pvPay', m.el); if (y) y.onclick = () => { m.close(); payForm(null, p.id); };
      }
    });
  }

  async function markOrdered(p) {
    const ok = await UI.confirm({ title: 'Place order', heading: 'Send ' + p.id + ' to ' + supName(p.supplierId) + '?', message: `${p.items.length} line(s), total <b>${fmt.money(p.total)}</b>. Status changes from Draft to Ordered.`, confirmText: 'Mark Ordered', icon: 'bi-send' });
    if (!ok) return;
    p.status = 'Ordered'; Store.save();
    App.log(`Purchase order ${p.id} sent to ${supName(p.supplierId)}`, 'bi-send');
    UI.toast(p.id + ' marked as ordered.', 'success', 'Order placed'); App.refresh();
  }

  async function receive(p) {
    const r = await UI.prompt({
      title: 'Receive Goods · ' + p.id, icon: 'bi-box-arrow-in-down', size: 'md',
      message: `Confirm delivery from <b>${esc(supName(p.supplierId))}</b>. Stock will increase for:<ul class="small mt-1" style="padding-left:18px">${p.items.map(i => { const it = find('inventory', i.itemId); return `<li>${esc(i.name)} — <b>+${i.qty}</b> ${it ? esc(it.unit) + ` (now ${it.qty})` : '<span class="c-red">item no longer in inventory, skipped</span>'}</li>`; }).join('')}</ul>`,
      fields: [{ name: 'invoiceNo', label: 'Supplier invoice / challan no.', required: true, placeholder: 'e.g. SI-482910', col: 6 }, { name: 'date', label: 'Received on', type: 'date', value: DU.today(), required: true, col: 6 }],
      confirmText: 'Receive & Update Stock'
    });
    if (!r) return;
    const when = r.date === DU.today() ? DU.now() : r.date + 'T12:00';
    let n = 0;
    p.items.forEach(i => {
      const it = find('inventory', i.itemId); if (!it) return;
      it.qty += i.qty; n++;
      if (i.price && it.purchasePrice !== i.price) it.purchasePrice = i.price;
      DB.stockMoves.push({ id: 'SM-' + Seq.next('move', 0), itemId: it.id, date: when, type: 'In', qty: i.qty, ref: p.id, note: 'Purchase received · ' + r.invoiceNo, by: me() });
    });
    p.status = 'Received'; p.invoiceNo = r.invoiceNo.trim(); p.receivedAt = when;
    Store.save();
    App.log(`Goods received against ${p.id} (${n} item(s)), invoice ${p.invoiceNo}`, 'bi-box-arrow-in-down');
    App.notify(`${p.id} received from ${supName(p.supplierId)} — ${fmt.money(p.total)} payable.`, 'bi-truck', 'teal', 'suppliers');
    UI.toast(`${n} item(s) added to stock. ${fmt.money(p.total)} now payable to ${supName(p.supplierId)}.`, 'success', 'Goods received');
    App.refresh();
  }

  async function cancelPO(p) {
    const ok = await UI.confirm({ title: 'Cancel purchase order', heading: 'Cancel ' + p.id + '?', message: `The ${p.status.toLowerCase()} order of <b>${fmt.money(p.total)}</b> with ${esc(supName(p.supplierId))} will be cancelled. No stock will be received.`, danger: true, confirmText: 'Cancel PO', icon: 'bi-x-circle' });
    if (!ok) return;
    p.status = 'Cancelled'; Store.save();
    App.log('Purchase order cancelled: ' + p.id, 'bi-x-circle'); UI.toast(p.id + ' cancelled.', 'success'); App.refresh();
  }

  /* ---------------- Payments ---------------- */
  function payForm(supplierId, poId) {
    ensure();
    const duePOs = () => DB.purchases.filter(p => poDue(p) > 0);
    if (!duePOs().length) return UI.toast('No outstanding supplier dues.', 'info');
    const po0 = poId ? find('purchases', poId) : null;
    const sid0 = po0 ? po0.supplierId : (supplierId || '');
    const supOpts = DB.suppliers.filter(s => supDue(s) > 0).map(s => ({ value: s.id, label: `${s.name} — due ${fmt.money(supDue(s))}` }));
    const poOpts = sid => duePOs().filter(p => !sid || p.supplierId === sid).map(p => ({ value: p.id, label: `${p.id} · ${fmt.date(p.date)} · due ${fmt.money(poDue(p))}` }));
    UI.modal({
      title: 'Pay Supplier', sub: 'Record payment against a received purchase order', icon: 'bi-cash-coin', tone: 'green',
      body: UI.form([
        { name: 'supplierId', label: 'Supplier', type: 'select', options: supOpts, value: sid0, placeholderOpt: '— Select supplier —', required: true, col: 12 },
        { name: 'poId', label: 'Purchase order', type: 'select', options: poOpts(sid0), value: po0 ? po0.id : '', placeholderOpt: '— Select PO —', required: true, col: 12 },
        { name: 'amount', label: 'Amount', type: 'money', min: 1, required: true, value: po0 ? poDue(po0) : '', col: 6 },
        { name: 'method', label: 'Method', type: 'select', options: ['Cash', 'Bank Transfer', 'Cheque', 'bKash', 'Nagad'], value: 'Bank Transfer', col: 6 },
        { name: 'reference', label: 'Reference / cheque no.', col: 6, placeholder: 'e.g. DBBL-TRX-88231' },
        { name: 'date', label: 'Payment date', type: 'date', value: DU.today(), required: true, col: 6 },
        { name: 'note', label: 'Note', col: 12 }
      ]) + '<div id="ppInfo"></div>',
      onOpen: m => {
        const sSel = $('[name=supplierId]', m.body), pSel = $('[name=poId]', m.body), amt = $('[name=amount]', m.body);
        const info = () => { const p = find('purchases', pSel.value); $('#ppInfo', m.body).innerHTML = p ? `<div class="alert alert-info small mt-2"><i class="bi bi-info-circle"></i><span>${p.id}: total ${fmt.money(p.total)} · paid ${fmt.money(p.paid || 0)} · <b>due ${fmt.money(poDue(p))}</b></span></div>` : ''; };
        sSel.addEventListener('change', () => { pSel.innerHTML = UI.options(poOpts(sSel.value), '', '— Select PO —'); const o = poOpts(sSel.value); if (o.length === 1) { pSel.value = o[0].value; amt.value = poDue(find('purchases', o[0].value)); } info(); });
        pSel.addEventListener('change', () => { const p = find('purchases', pSel.value); if (p) amt.value = poDue(p); info(); });
        info();
      },
      buttons: [{ label: 'Cancel' }, {
        label: 'Record Payment', cls: 'btn-success', icon: 'bi-check2', onClick: m => {
          if (!UI.validate(m.body)) return;
          const f = UI.readForm(m.body);
          const p = find('purchases', f.poId); if (!p) return;
          const a = Math.round(+f.amount || 0);
          if (a <= 0) return UI.toast('Enter an amount greater than zero.', 'error');
          if (a > poDue(p)) return UI.toast(`Amount exceeds the due of ${fmt.money(poDue(p))} on ${p.id}.`, 'error', 'Overpayment');
          p.paid = (p.paid || 0) + a;
          const rec = { id: 'SP-' + Seq.next('supPay', 5000), supplierId: p.supplierId, poId: p.id, date: f.date === DU.today() ? DU.now() : f.date + 'T12:00', amount: a, method: f.method, reference: f.reference || '', note: f.note || '', by: me() };
          DB.supplierPayments.push(rec);
          Store.save();
          App.log(`Supplier payment ${fmt.money(a)} to ${supName(p.supplierId)} against ${p.id}`, 'bi-cash-coin');
          UI.toast(`${fmt.money(a)} paid to ${supName(p.supplierId)} via ${f.method}. Remaining due on ${p.id}: ${fmt.money(poDue(p))}.`, 'success', 'Payment recorded');
          m.close(); App.refresh();
        }
      }]
    });
  }

  function payments(body) {
    ensure();
    body.innerHTML = `<div class="card-b" style="padding-bottom:0"><div class="alert alert-info small"><i class="bi bi-info-circle"></i><span>Payments recorded here reduce the due on each purchase order. Opening paid amounts from before go-live are included in PO totals but have no individual payment entry.</span></div></div><div id="ppT"></div>`;
    UI.table($('#ppT', body), {
      data: () => DB.supplierPayments, pageSize: 12, exportName: 'supplier_payments', defaultSort: { key: 'date', dir: 'desc' },
      search: p => p.id + ' ' + supName(p.supplierId) + ' ' + p.poId + ' ' + (p.reference || ''), searchPlaceholder: 'Search payment, supplier, PO, reference...',
      filters: [{ key: 'method', label: 'All methods', options: ['Cash', 'Bank Transfer', 'Cheque', 'bKash', 'Nagad'] }],
      toolbar: '<button class="btn btn-sm btn-primary" id="ppNew"><i class="bi bi-plus-lg"></i>Record Payment</button>',
      footer: rows => `<tr><td colspan="5">${rows.length} payment(s)</td><td class="num">${fmt.money(rows.reduce((s, p) => s + p.amount, 0))}</td><td></td></tr>`,
      columns: [
        { key: 'id', label: 'Voucher', render: p => `<span class="strong">${p.id}</span>` },
        { key: 'date', label: 'Date', render: p => fmt.dt(p.date) },
        { key: 'supplier', label: 'Supplier', sort: p => supName(p.supplierId), render: p => esc(supName(p.supplierId)), csv: p => supName(p.supplierId) },
        { key: 'poId', label: 'PO' },
        { key: 'method', label: 'Method', render: p => `${esc(p.method)}${p.reference ? `<div class="xs muted">${esc(p.reference)}</div>` : ''}` },
        { key: 'amount', label: 'Amount', cls: 'num', render: p => `<span class="strong">${fmt.money(p.amount)}</span>` },
        { key: 'by', label: 'By', sort: p => empName(p.by), render: p => `<span class="small">${esc(empName(p.by))}</span>`, csv: p => empName(p.by) }
      ]
    });
    const b = $('#ppNew', body); if (b) b.onclick = () => payForm();
  }

  function dues(body) {
    const list = DB.suppliers.map(s => { const pos = DB.purchases.filter(p => p.supplierId === s.id && poDue(p) > 0); return { s, pos, due: pos.reduce((t, p) => t + poDue(p), 0), oldest: pos.length ? pos.map(p => p.date).sort()[0] : null }; }).filter(x => x.due > 0).sort((a, b) => b.due - a.due);
    const total = list.reduce((t, x) => t + x.due, 0);
    if (!list.length) { body.innerHTML = `<div class="card-b">${UI.empty('bi-check2-circle', 'No supplier dues', 'All received purchase orders are fully paid.')}</div>`; return; }
    const ageBucket = d => { const n = DU.diff(d, DU.today()); return n <= 15 ? '0–15 days' : n <= 30 ? '16–30 days' : '30+ days'; };
    const aging = { '0–15 days': 0, '16–30 days': 0, '30+ days': 0 };
    list.forEach(x => x.pos.forEach(p => { aging[ageBucket(p.date)] += poDue(p); }));
    body.innerHTML = `<div class="card-b"><div class="grid g-4 mb-3" style="gap:10px"><div class="mini-stat"><div class="l">Total payable</div><div class="v c-red">${fmt.money(total)}</div></div>${Object.entries(aging).map(([k, v]) => `<div class="mini-stat"><div class="l">${k}</div><div class="v">${fmt.money(v)}</div></div>`).join('')}</div>
      <table class="dt"><thead><tr><th>Supplier</th><th>Terms</th><th class="num">Open POs</th><th>Oldest</th><th class="num">Due</th><th>Share</th><th></th></tr></thead><tbody>${list.map(x => `<tr><td>${UI.person(x.s.name, esc(x.s.phone))}</td><td class="small">${esc(x.s.terms)}</td><td class="num">${x.pos.length}</td><td>${fmt.date(x.oldest)}<div class="xs muted">${ageBucket(x.oldest)}</div></td><td class="num c-red fw-7">${fmt.money(x.due)}</td><td style="min-width:120px"><div class="progress"><span style="width:${Math.round(x.due / total * 100)}%"></span></div></td><td><button class="btn btn-xs btn-success" data-dp="${x.s.id}"><i class="bi bi-cash-coin"></i>Pay</button></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="4" class="fw-7">Total</td><td class="num fw-7 c-red">${fmt.money(total)}</td><td colspan="2"></td></tr></tfoot></table>
      <div class="flex justify-end mt-3"><button class="btn btn-sm btn-outline" id="duePrt"><i class="bi bi-printer"></i>Print Dues Statement</button></div></div>`;
    body.onclick = e => { const p = e.target.closest('[data-dp]'); if (p) payForm(p.dataset.dp); };
    $('#duePrt', body).onclick = () => Docs.report('Supplier Dues Statement', 'As of ' + fmt.date(DU.today()), ['Supplier', 'Terms', 'Open POs', 'Oldest PO', 'Due (BDT)'], list.map(x => [x.s.name, x.s.terms, x.pos.length, fmt.date(x.oldest), fmt.money(x.due)]), `<b>Total payable:</b> ${fmt.money(total)}`);
  }

  function hist(body) {
    const rec = DB.purchases.filter(p => p.status === 'Received');
    const months = []; for (let i = 5; i >= 0; i--) months.push(DU.ym(DU.addMonths(DU.today(), -i)));
    const byMonth = months.map(m => rec.filter(p => p.date.slice(0, 7) === m).reduce((t, p) => t + p.total, 0));
    const byCat = {}; rec.forEach(p => p.items.forEach(i => { const c = (find('inventory', i.itemId) || {}).category || 'Other'; byCat[c] = (byCat[c] || 0) + i.qty * i.price; }));
    body.innerHTML = `<div class="card-b"><div class="grid g-2 mb-3" style="gap:14px"><div class="card"><div class="card-h"><h3><i class="bi bi-bar-chart"></i>Purchases by month</h3></div><div class="card-b"><div style="height:220px"><canvas id="phM"></canvas></div></div></div><div class="card"><div class="card-h"><h3><i class="bi bi-pie-chart"></i>Spend by category</h3></div><div class="card-b"><div style="height:220px"><canvas id="phC"></canvas></div></div></div></div></div><div id="phT"></div>`;
    UI.chart($('#phM', body), { type: 'bar', data: { labels: months.map(m => fmt.monthShort(m + '-01')), datasets: [{ label: 'Received purchases', data: byMonth, backgroundColor: UI.colors[0], borderRadius: 6 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: UI.moneyTick } } } } });
    const cats = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);
    UI.chart($('#phC', body), { type: 'doughnut', data: { labels: cats, datasets: [{ data: cats.map(c => byCat[c]), backgroundColor: UI.colors }] }, options: { cutout: '62%', plugins: { legend: { position: 'right' } } } });
    UI.table($('#phT', body), {
      data: () => { const rows = []; DB.purchases.filter(p => p.status === 'Received').forEach(p => p.items.forEach(i => rows.push({ p, i }))); return rows; }, pageSize: 15, exportName: 'purchase_history', defaultSort: { key: 'date', dir: 'desc' },
      search: r => r.p.id + ' ' + r.i.name + ' ' + supName(r.p.supplierId), searchPlaceholder: 'Search item, supplier, PO...',
      filters: [{ key: 'sup', label: 'All suppliers', options: DB.suppliers.map(s => ({ value: s.id, label: s.name })), test: (r, v) => r.p.supplierId === v }],
      columns: [
        { key: 'date', label: 'Date', sort: r => r.p.date, render: r => fmt.date(r.p.date), csv: r => fmt.date(r.p.date) },
        { key: 'po', label: 'PO', sort: r => r.p.id, render: r => `<span class="strong">${r.p.id}</span>`, csv: r => r.p.id },
        { key: 'sup', label: 'Supplier', sort: r => supName(r.p.supplierId), render: r => esc(supName(r.p.supplierId)), csv: r => supName(r.p.supplierId) },
        { key: 'item', label: 'Item', sort: r => r.i.name, render: r => esc(r.i.name), csv: r => r.i.name },
        { key: 'qty', label: 'Qty', cls: 'num', sort: r => r.i.qty, render: r => r.i.qty, csv: r => r.i.qty },
        { key: 'price', label: 'Unit Price', cls: 'num', sort: r => r.i.price, render: r => fmt.money(r.i.price), csv: r => r.i.price },
        { key: 'amt', label: 'Amount', cls: 'num', sort: r => r.i.qty * r.i.price, render: r => `<span class="strong">${fmt.money(r.i.qty * r.i.price)}</span>`, csv: r => r.i.qty * r.i.price },
        { key: 'inv', label: 'Supplier Inv.', sort: r => r.p.invoiceNo, render: r => `<span class="small">${esc(r.p.invoiceNo || '—')}</span>`, csv: r => r.p.invoiceNo }
      ]
    });
  }

  /* ---------------- Public API ---------------- */
  window.Purchases = {
    newPO(prefill) { ensure(); poForm(prefill || {}); },
    pay(supplierId, poId) { payForm(supplierId, poId); },
    due: supDue
  };

  App.register('suppliers', { title: 'Suppliers & Purchases', sub: 'Vendors & purchase orders', render });
})();
