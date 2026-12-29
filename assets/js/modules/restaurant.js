/* =====================================================================
   Restaurant & F&B — dashboard · POS · kitchen · orders · menu · tables
   ===================================================================== */
(function () {
  'use strict';
  const TABS = [
    { key: 'dashboard', label: 'Dashboard', icon: 'bi-speedometer2' }, { key: 'pos', label: 'New Order (POS)', icon: 'bi-cart-plus' },
    { key: 'kitchen', label: 'Kitchen Display', icon: 'bi-fire' }, { key: 'orders', label: 'All Orders', icon: 'bi-receipt' },
    { key: 'menu', label: 'Menu & Categories', icon: 'bi-journal-text' }, { key: 'tables', label: 'Tables', icon: 'bi-grid-3x3-gap' }
  ];
  const total = o => Engine.orderTotal(o);
  const catOf = n => DB.menuCategories.find(c => c.name === n) || { color: '#64748b', icon: 'bi-egg-fried' };
  const tableName = id => (find('tables', id) || {}).name || '—';
  const orderGuest = o => o.guestName || (o.bookingId ? Engine.guest(find('bookings', o.bookingId) || {}).name : 'Walk-in');
  let cart = null;
  const newCart = (pre = {}) => ({ type: pre.type || 'Dine-in', tableId: pre.tableId || '', bookingId: pre.bookingId || '', guestName: '', items: [], notes: '', billing: 'Unpaid', method: 'Cash', cat: '', q: '' });

  function render(view, params) {
    let tab = params.tab || 'dashboard';
    const T = DU.today();
    const todays = DB.orders.filter(o => o.date.slice(0, 10) === T && o.status !== 'Cancelled');
    const active = DB.orders.filter(o => ['Pending', 'Preparing', 'Ready'].includes(o.status));
    view.innerHTML = `
      <div class="page-head"><div><h1>Restaurant &amp; F&amp;B</h1><div class="ph-sub">Horizon All-Day Dining · room service · kitchen operations</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-rtab="kitchen"><i class="bi bi-fire"></i>Kitchen <span class="badge b-orange no-dot">${active.length}</span></button><button class="btn btn-primary" data-rtab="pos"><i class="bi bi-cart-plus"></i>New Order</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: "Today's F&B Sales", value: fmt.money(todays.reduce((s, o) => s + total(o), 0)), icon: 'bi-cash-stack', tone: 'green', foot: `${todays.length} orders today` })}
        ${UI.kpi({ label: 'Active Kitchen Orders', value: active.length, icon: 'bi-fire', tone: 'orange', foot: `${active.filter(o => o.status === 'Ready').length} ready to serve` })}
        ${UI.kpi({ label: 'Room Service Today', value: todays.filter(o => o.type === 'Room Service').length, icon: 'bi-bell', tone: 'indigo', foot: 'Orders delivered to rooms' })}
        ${UI.kpi({ label: 'Tables Occupied', value: `${DB.tables.filter(t => t.status === 'Occupied').length}/${DB.tables.length}`, icon: 'bi-grid-3x3-gap', tone: 'blue', foot: `${DB.tables.filter(t => t.status === 'Reserved').length} reserved` })}
        ${UI.kpi({ label: 'Unsettled Bills', value: fmt.money(DB.orders.filter(o => o.billing === 'Unpaid' && o.status !== 'Cancelled').reduce((s, o) => s + total(o), 0)), icon: 'bi-hourglass-split', tone: 'red', foot: `${DB.orders.filter(o => o.billing === 'Unpaid' && o.status !== 'Cancelled').length} open bills` })}
      </div>
      <div class="card">${UI.tabs(TABS, tab)}<div class="card-b" id="rBody"></div></div>`;
    const body = $('#rBody', view);
    const show = k => { tab = k; history.replaceState(null, '', '#/restaurant?tab=' + k); $$('.tab[data-tab]', view).forEach(x => x.classList.toggle('active', x.dataset.tab === k)); ({ dashboard, pos, kitchen, orders, menu, tables })[k](body); };
    UI.bindTabs(view, show);
    $$('[data-rtab]', view).forEach(b => b.onclick = () => show(b.dataset.rtab));
    if (params.table && tab === 'pos') cart = newCart({ tableId: params.table });
    show(tab);
  }

  /* ---------- dashboard ---------- */
  function dashboard(body) {
    const T = DU.today();
    const from = DU.add(T, -6);
    const live = DB.orders.filter(o => o.status !== 'Cancelled');
    const week = live.filter(o => o.date.slice(0, 10) >= from);
    const itemCount = {};
    week.forEach(o => o.items.forEach(i => { itemCount[i.name] = (itemCount[i.name] || 0) + i.qty; }));
    const top = Object.entries(itemCount).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const catSales = {};
    week.forEach(o => o.items.forEach(i => { const it = find('menuItems', i.itemId); const c = it ? it.category : 'Other'; catSales[c] = (catSales[c] || 0) + i.qty * i.price; }));
    const days = []; for (let d = from; d <= T; d = DU.add(d, 1)) days.push(d);
    const statusCounts = C.ORDER_STATUSES.map(s => DB.orders.filter(o => o.status === s && o.date.slice(0, 10) === T).length);
    body.innerHTML = `
      <div class="grid g-2-1 mb-3">
        <div class="card"><div class="card-h"><h3><i class="bi bi-graph-up"></i>F&amp;B Sales — last 7 days</h3><span class="ch-sub">Dine-in · Room service · Takeaway</span></div><div class="card-b"><div class="chart-box"><canvas id="rcSales"></canvas></div></div></div>
        <div class="card"><div class="card-h"><h3><i class="bi bi-pie-chart"></i>Today's orders by status</h3></div><div class="card-b"><div class="chart-box sm"><canvas id="rcStatus"></canvas></div></div></div>
      </div>
      <div class="grid g-2">
        <div class="card"><div class="card-h"><h3><i class="bi bi-trophy"></i>Top selling items (7 days)</h3></div><div class="card-b"><div class="chart-box"><canvas id="rcTop"></canvas></div></div></div>
        <div class="card"><div class="card-h"><h3><i class="bi bi-tags"></i>Sales by category (7 days)</h3></div><div class="card-b">${Object.entries(catSales).sort((a, b) => b[1] - a[1]).map(([c, v]) => { const max = Math.max(...Object.values(catSales)); return `<div class="mb-2"><div class="flex justify-between small mb-1"><span class="fw-6"><i class="bi ${catOf(c).icon}" style="color:${catOf(c).color}"></i> ${esc(c)}</span><span class="fw-7">${fmt.money(v)}</span></div><div class="progress"><span style="width:${v / max * 100}%;background:${catOf(c).color}"></span></div></div>`; }).join('') || UI.empty('bi-bar-chart', 'No sales yet')}</div></div>
      </div>`;
    const types = ['Dine-in', 'Room Service', 'Takeaway'];
    UI.chart($('#rcSales', body), { type: 'bar', data: { labels: days.map(d => fmt.dateShort(d)), datasets: types.map((ty, i) => ({ label: ty, data: days.map(d => live.filter(o => o.type === ty && o.date.slice(0, 10) === d).reduce((s, o) => s + total(o), 0)), backgroundColor: ['#102a4c', '#0f9e99', '#c39a45'][i], borderRadius: 4, stack: 's' })) }, options: { scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: UI.moneyTick } } }, plugins: { tooltip: { callbacks: { label: c => c.dataset.label + ': ' + fmt.money(c.raw) } } } } });
    UI.chart($('#rcStatus', body), { type: 'doughnut', data: { labels: C.ORDER_STATUSES, datasets: [{ data: statusCounts, backgroundColor: ['#c98a04', '#2563eb', '#0f9e99', '#16a34a', '#dc2626'], borderWidth: 2 }] }, options: { cutout: '62%', plugins: { legend: { position: 'right' } } } });
    UI.chart($('#rcTop', body), { type: 'bar', data: { labels: top.map(x => x[0]), datasets: [{ label: 'Qty sold', data: top.map(x => x[1]), backgroundColor: '#0f9e99', borderRadius: 5 }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } } } } });
  }

  /* ---------- POS ---------- */
  function pos(body) {
    if (!cart) cart = newCart();
    const inHouse = DB.bookings.filter(b => b.status === 'Checked-in').sort((a, b) => Number(find('rooms', a.rooms[0].roomId).number) - Number(find('rooms', b.rooms[0].roomId).number));
    const draw = () => {
      const items = DB.menuItems.filter(i => (!cart.cat || i.category === cart.cat) && (!cart.q || i.name.toLowerCase().includes(cart.q.toLowerCase())));
      const sub = cart.items.reduce((s, i) => s + i.qty * i.price, 0);
      const sc = Math.round(sub * DB.settings.serviceChargeRate / 100), vat = Math.round((sub + sc) * DB.settings.vatRate / 100);
      body.innerHTML = `<div class="grid" style="grid-template-columns:minmax(0,1.7fr) minmax(300px,1fr);gap:18px">
        <div>
          <div class="flex gap-2 wrap mb-2 items-center"><div class="search-box flex-1" style="min-width:200px"><i class="bi bi-search"></i><input class="input" id="posQ" placeholder="Search menu..." value="${esc(cart.q)}"></div></div>
          <div class="chips mb-3"><span class="chip" data-pc="" style="cursor:pointer;${!cart.cat ? 'background:var(--teal-50);color:var(--teal);border-color:var(--teal)' : ''}">All items</span>${DB.menuCategories.map(c => `<span class="chip" data-pc="${esc(c.name)}" style="cursor:pointer;${cart.cat === c.name ? 'background:var(--teal-50);color:var(--teal);border-color:var(--teal)' : ''}"><i class="bi ${c.icon}"></i>${esc(c.name)}</span>`).join('')}</div>
          <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px">${items.map(i => { const c = catOf(i.category); return `<div class="menu-item-card" style="cursor:${i.available ? 'pointer' : 'not-allowed'};opacity:${i.available ? 1 : .5}" data-add="${i.id}"><div class="mic-img" style="background:linear-gradient(135deg,${c.color},${c.color}aa);height:70px;font-size:26px"><i class="bi ${c.icon}"></i></div><div class="mic-b" style="padding:10px"><div class="fw-6 small" style="line-height:1.3;min-height:34px">${esc(i.name)}</div><div class="flex justify-between items-center mt-1"><span class="fw-7 c-teal">${fmt.money(i.price)}</span>${i.veg ? '<span class="badge b-green no-dot">Veg</span>' : ''}${i.popular ? '<i class="bi bi-star-fill c-gold"></i>' : ''}</div>${!i.available ? '<div class="xs c-red fw-6">Unavailable</div>' : `<div class="xs muted">${i.prepTime} min</div>`}</div></div>`; }).join('') || `<div style="grid-column:1/-1">${UI.empty('bi-search', 'No menu items found')}</div>`}</div>
        </div>
        <div><div class="card" style="position:sticky;top:80px"><div class="card-h"><h3><i class="bi bi-cart3"></i>Current Order</h3><span class="chip">${cart.items.reduce((s, i) => s + i.qty, 0)} items</span></div><div class="card-b">
          <div class="form-grid mb-2">
            ${UI.field({ name: 'otype', label: 'Order type', type: 'select', col: 12, value: cart.type, options: ['Dine-in', 'Room Service', 'Takeaway'] })}
            ${cart.type === 'Dine-in' ? UI.field({ name: 'otable', label: 'Table', type: 'select', col: 12, value: cart.tableId, options: DB.tables.map(t => ({ value: t.id, label: `${t.name} · ${t.seats} seats · ${t.status}` })), placeholderOpt: 'Select table' }) : ''}
            ${cart.type === 'Room Service' || (cart.type === 'Dine-in' && cart.billing === 'Room Folio') ? UI.field({ name: 'oroom', label: 'In-house room / guest', type: 'select', col: 12, value: cart.bookingId, options: inHouse.map(b => ({ value: b.id, label: `Room ${Engine.roomNumbers(b)} — ${Engine.guest(b).name}` })), placeholderOpt: 'Select in-house guest' }) : ''}
            ${cart.type !== 'Room Service' && cart.billing !== 'Room Folio' ? UI.field({ name: 'oguest', label: 'Guest name', col: 12, value: cart.guestName, placeholder: 'Walk-in diner' }) : ''}
          </div>
          <div style="max-height:260px;overflow:auto">${cart.items.length ? cart.items.map((i, k) => `<div class="flex items-center gap-2" style="padding:7px 0;border-bottom:1px dashed var(--border)"><div class="flex-1"><div class="small fw-6">${esc(i.name)}</div><div class="xs muted">${fmt.money(i.price)}</div></div><button class="act" data-q="${k}" data-d="-1"><i class="bi bi-dash"></i></button><b style="min-width:20px;text-align:center">${i.qty}</b><button class="act" data-q="${k}" data-d="1"><i class="bi bi-plus"></i></button><div class="fw-7 small text-right" style="min-width:70px">${fmt.money(i.qty * i.price)}</div></div>`).join('') : UI.empty('bi-cart', 'Cart is empty', 'Tap menu items to add them.')}</div>
          ${UI.field({ name: 'onotes', label: 'Kitchen notes', col: 12, value: cart.notes, placeholder: 'Less spicy, no onion...' })}
          <table class="sum-table mt-2"><tr><td>Sub-total</td><td>${fmt.money(sub)}</td></tr><tr><td>Service charge (${DB.settings.serviceChargeRate}%)</td><td>${fmt.money(sc)}</td></tr><tr><td>VAT (${DB.settings.vatRate}%)</td><td>${fmt.money(vat)}</td></tr><tr class="total"><td>Total</td><td>${fmt.money(sub + sc + vat)}</td></tr></table>
          <div class="lbl mt-2 mb-1">Billing</div>
          <div class="seg" style="width:100%;display:flex">${['Unpaid', 'Pay Now', 'Room Folio'].map(bm => `<button class="flex-1 ${cart.billing === bm ? 'active' : ''}" data-bill="${bm}">${bm === 'Unpaid' ? 'Settle later' : bm === 'Room Folio' ? 'Post to room' : 'Pay now'}</button>`).join('')}</div>
          ${cart.billing === 'Pay Now' ? `<div class="mt-2">${UI.field({ name: 'omethod', label: 'Payment method', type: 'select', col: 12, value: cart.method, options: C.PAYMENT_METHODS })}</div>` : ''}
          ${cart.billing === 'Room Folio' ? '<div class="xs muted mt-1"><i class="bi bi-info-circle"></i> Bill is posted to the guest folio when the order is served.</div>' : ''}
          <div class="flex gap-2 mt-3"><button class="btn btn-ghost" id="posClear"><i class="bi bi-trash"></i>Clear</button><button class="btn btn-teal flex-1" id="posSend"><i class="bi bi-send"></i>Send to Kitchen</button></div>
        </div></div></div></div>`;
      const sync = () => { const v = UI.readForm(body); if (v.otype) cart.type = v.otype; if ('otable' in v) cart.tableId = v.otable; if ('oroom' in v) cart.bookingId = v.oroom; if ('oguest' in v) cart.guestName = v.oguest; cart.notes = v.onotes || ''; if (v.omethod) cart.method = v.omethod; };
      $('#posQ', body).addEventListener('input', debounce(e => { cart.q = e.target.value; draw(); const q = $('#posQ', body); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 250));
      $$('[data-pc]', body).forEach(c => c.onclick = () => { sync(); cart.cat = c.dataset.pc; draw(); });
      $$('[data-add]', body).forEach(c => c.onclick = () => { const it = find('menuItems', c.dataset.add); if (!it.available) return UI.toast(it.name + ' is currently unavailable.', 'warning'); sync(); const ex = cart.items.find(x => x.itemId === it.id); if (ex) ex.qty++; else cart.items.push({ itemId: it.id, name: it.name, qty: 1, price: it.price }); draw(); });
      $$('[data-q]', body).forEach(b => b.onclick = () => { sync(); const i = cart.items[+b.dataset.q]; i.qty += +b.dataset.d; if (i.qty <= 0) cart.items.splice(+b.dataset.q, 1); draw(); });
      $$('[data-bill]', body).forEach(b => b.onclick = () => { sync(); cart.billing = b.dataset.bill; draw(); });
      $('select[name=otype]', body).onchange = () => { sync(); if (cart.type === 'Room Service') cart.billing = 'Room Folio'; draw(); };
      $('#posClear', body).onclick = () => { cart = newCart(); draw(); };
      $('#posSend', body).onclick = () => {
        sync();
        if (!cart.items.length) return UI.toast('Add at least one item to the order.', 'error');
        if (cart.type === 'Dine-in' && !cart.tableId) return UI.toast('Select a table for the dine-in order.', 'error');
        if ((cart.type === 'Room Service' || cart.billing === 'Room Folio') && !cart.bookingId) return UI.toast('Select the in-house guest room.', 'error');
        const b = cart.bookingId ? find('bookings', cart.bookingId) : null;
        const o = { id: 'ORD-' + Seq.next('order', 5000), date: DU.now(), type: cart.type, tableId: cart.type === 'Dine-in' ? cart.tableId : null, bookingId: b ? b.id : null, roomNumber: b ? find('rooms', b.rooms[0].roomId).number : '', guestName: b ? Engine.guest(b).name : (cart.guestName || 'Walk-in diner'), items: cart.items.map(x => ({ ...x })), status: 'Pending', billing: cart.billing === 'Room Folio' ? 'Room Folio (on serve)' : (cart.billing === 'Pay Now' ? 'Paid' : 'Unpaid'), paymentMethod: cart.billing === 'Pay Now' ? cart.method : '', subtotal: cart.items.reduce((s, x) => s + x.qty * x.price, 0), notes: cart.notes, waiter: 'EMP-013' };
        DB.orders.push(o);
        if (o.tableId) { const tb = find('tables', o.tableId); if (tb) tb.status = 'Occupied'; }
        App.log(`F&B order ${o.id} (${o.type}) sent to kitchen — ${fmt.money(o.subtotal)}.`, 'bi-cup-hot');
        Store.save();
        UI.toast(`Order ${o.id} sent to kitchen${o.billing === 'Paid' ? ' · paid by ' + o.paymentMethod : ''}.`, 'success', 'Order placed');
        cart = newCart();
        draw();
      };
    };
    draw();
  }

  /* ---------- kitchen ---------- */
  function advance(o, status) {
    o.status = status;
    if (status === 'Served' && o.billing === 'Room Folio (on serve)' && o.bookingId) {
      const b = find('bookings', o.bookingId);
      if (b && b.status === 'Checked-in') { Engine.addCharge(b.id, { category: o.type === 'Room Service' ? 'Room Service' : 'Restaurant', description: (o.type === 'Room Service' ? 'Room service' : 'Horizon Restaurant') + ' — ' + o.id + ' (' + o.items.length + ' items)', qty: 1, rate: total(o), ref: o.id }); o.billing = 'Room Folio'; UI.toast(`${fmt.money(total(o))} posted to Room ${o.roomNumber} folio.`, 'info', 'Folio updated'); }
      else o.billing = 'Unpaid';
    }
    if ((status === 'Served' && o.billing !== 'Unpaid') || status === 'Cancelled') freeTable(o);
    App.log(`Order ${o.id} → ${status}.`, 'bi-fire');
    Store.save();
  }
  function freeTable(o) { if (!o.tableId) return; const busy = DB.orders.some(x => x.id !== o.id && x.tableId === o.tableId && (['Pending', 'Preparing', 'Ready'].includes(x.status) || (x.status === 'Served' && x.billing === 'Unpaid'))); const tb = find('tables', o.tableId); if (tb && !busy && tb.status === 'Occupied') tb.status = 'Free'; }
  function kitchen(body) {
    const T = DU.today();
    const cols = [['Pending', 'b-amber', 'Preparing', 'Start Preparing'], ['Preparing', 'b-blue', 'Ready', 'Mark Ready'], ['Ready', 'b-teal', 'Served', 'Mark Served'], ['Served', 'b-green', null, null]];
    const draw = () => {
      body.innerHTML = `<div class="flex justify-between items-center mb-3 wrap gap-2"><div class="small muted"><i class="bi bi-clock"></i> Live kitchen board · ${fmt.time(DU.nowParts().time)}</div><button class="btn btn-sm btn-outline" id="kRef"><i class="bi bi-arrow-clockwise"></i>Refresh</button></div>
      <div class="kitchen-board">${cols.map(([st, cls, nx, lbl]) => { const list = DB.orders.filter(o => o.status === st && (st !== 'Served' || o.date.slice(0, 10) === T)).sort((a, b) => a.date.localeCompare(b.date)); return `<div class="kb-col"><div class="kb-col-h"><span>${UI.badge(st)}</span><span class="chip">${list.length}</span></div>${list.map(o => { const mins = Math.max(0, (Number(DU.nowParts().time.slice(0, 2)) * 60 + Number(DU.nowParts().time.slice(3, 5))) - (Number(o.date.slice(11, 13)) * 60 + Number(o.date.slice(14, 16)))); return `<div class="kb-card"><div class="kbc-h"><span>${o.id}</span><span class="xs ${mins > 30 && st !== 'Served' ? 'c-red' : 'muted'}">${o.date.slice(0, 10) === T ? mins + ' min' : fmt.dateShort(o.date)}</span></div><div class="xs muted">${o.type === 'Room Service' ? '<i class="bi bi-bell"></i> Room ' + esc(o.roomNumber) : o.type === 'Dine-in' ? '<i class="bi bi-grid-3x3-gap"></i> ' + esc(tableName(o.tableId)) : '<i class="bi bi-bag"></i> Takeaway'} · ${esc(orderGuest(o))}</div><ul>${o.items.map(i => `<li><b>${i.qty}×</b> ${esc(i.name)}</li>`).join('')}</ul>${o.notes ? `<div class="xs c-orange mb-1"><i class="bi bi-chat-left-text"></i> ${esc(o.notes)}</div>` : ''}<div class="flex justify-between items-center"><span class="fw-7 small">${fmt.money(total(o))}</span><span class="xs muted">${esc(o.billing)}</span></div>${nx ? `<div class="flex gap-1 mt-2"><button class="btn btn-xs btn-teal flex-1" data-adv="${o.id}" data-to="${nx}">${lbl}</button>${st !== 'Ready' ? `<button class="btn btn-xs btn-soft-danger" data-cancel="${o.id}"><i class="bi bi-x"></i></button>` : ''}</div>` : `<div class="mt-2"><button class="btn btn-xs btn-outline btn-block" data-bill="${o.id}"><i class="bi bi-printer"></i>Bill</button></div>`}</div>`; }).join('') || '<div class="xs muted text-center" style="padding:20px">No orders</div>'}</div>`; }).join('')}</div>`;
      $('#kRef', body).onclick = draw;
      $$('[data-adv]', body).forEach(b => b.onclick = () => { const o = find('orders', b.dataset.adv); advance(o, b.dataset.to); UI.toast(`Order ${o.id} marked ${b.dataset.to}.`); draw(); });
      $$('[data-cancel]', body).forEach(b => b.onclick = async () => { const o = find('orders', b.dataset.cancel); if (await UI.confirm({ title: 'Cancel order', heading: 'Cancel order ' + o.id + '?', message: 'The order will be voided and removed from the kitchen board.', danger: true, confirmText: 'Cancel Order' })) { advance(o, 'Cancelled'); UI.toast('Order cancelled.', 'warning'); draw(); } });
      $$('[data-bill]', body).forEach(b => b.onclick = () => Docs.orderBill(find('orders', b.dataset.bill)));
    };
    draw();
  }

  /* ---------- orders ---------- */
  function orders(body) {
    body.innerHTML = '<div id="roT" style="margin:-18px"></div>';
    const api = UI.table($('#roT', body), {
      data: () => DB.orders, pageSize: 12, exportName: 'restaurant_orders', defaultSort: { key: 'date', dir: 'desc' },
      search: o => o.id + ' ' + orderGuest(o) + ' ' + o.roomNumber + ' ' + o.items.map(i => i.name).join(' '), searchPlaceholder: 'Search order, guest, room, item...',
      filters: [{ key: 'status', label: 'All statuses', options: C.ORDER_STATUSES }, { key: 'type', label: 'All types', options: ['Dine-in', 'Room Service', 'Takeaway'] }, { key: 'billing', label: 'Billing', options: ['Paid', 'Unpaid', 'Room Folio', 'Room Folio (on serve)'] }, { key: 'day', label: 'Any date', options: [{ value: 'today', label: 'Today' }, { value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }], test: (o, v) => v === 'today' ? o.date.slice(0, 10) === DU.today() : o.date.slice(0, 10) >= DU.add(DU.today(), -Number(v)) }],
      columns: [
        { key: 'id', label: 'Order', render: o => `<div class="strong">${o.id}</div><div class="xs muted">${fmt.dt(o.date)}</div>` },
        { key: 'date', label: 'Date', render: o => fmt.dt(o.date) },
        { key: 'type', label: 'Type', render: o => `<span class="chip">${esc(o.type)}</span>` },
        { key: 'where', label: 'Table / Room', render: o => o.roomNumber ? 'Room ' + esc(o.roomNumber) : esc(tableName(o.tableId)) },
        { key: 'guest', label: 'Guest', sort: o => orderGuest(o), render: o => esc(orderGuest(o)) },
        { key: 'items', label: 'Items', sortable: false, render: o => `<span class="small">${o.items.map(i => i.qty + '× ' + esc(i.name)).join(', ')}</span>` },
        { key: 'amt', label: 'Amount', cls: 'num', sort: o => total(o), render: o => `<span class="strong">${fmt.money(total(o))}</span>`, csv: o => total(o) },
        { key: 'status', label: 'Status', render: o => UI.badge(o.status) },
        { key: 'billing', label: 'Billing', render: o => UI.badge(o.billing === 'Room Folio (on serve)' ? 'Room Folio' : o.billing, o.billing === 'Unpaid' ? 'red' : (o.billing === 'Paid' ? 'green' : 'indigo')) + (o.paymentMethod ? `<div class="xs muted">${esc(o.paymentMethod)}</div>` : '') },
        { key: 'act', label: '', sortable: false, csv: false, render: o => `<div class="act-group"><button class="act" data-obill="${o.id}" title="Print bill"><i class="bi bi-printer"></i></button>${o.billing === 'Unpaid' && o.status !== 'Cancelled' ? `<button class="act" data-osettle="${o.id}" title="Settle bill"><i class="bi bi-cash-coin"></i></button>` : ''}${['Pending', 'Preparing'].includes(o.status) ? `<button class="act danger" data-ocancel="${o.id}" title="Cancel"><i class="bi bi-x-lg"></i></button>` : ''}</div>` }
      ]
    });
    body.onclick = async e => {
      const b = e.target.closest('[data-obill]'); if (b) return Docs.orderBill(find('orders', b.dataset.obill));
      const s = e.target.closest('[data-osettle]'); if (s) return settle(find('orders', s.dataset.osettle), () => api.refresh());
      const c = e.target.closest('[data-ocancel]'); if (c) { const o = find('orders', c.dataset.ocancel); if (await UI.confirm({ title: 'Cancel order', heading: 'Cancel ' + o.id + '?', message: 'The order will be voided.', danger: true, confirmText: 'Cancel Order' })) { advance(o, 'Cancelled'); UI.toast('Order cancelled.', 'warning'); api.refresh(); } }
    };
  }
  function settle(o, done) {
    const inHouse = DB.bookings.filter(b => b.status === 'Checked-in');
    const sub = total(o); const sc = Math.round(sub * DB.settings.serviceChargeRate / 100), vat = Math.round((sub + sc) * DB.settings.vatRate / 100);
    const m = UI.modal({
      title: 'Settle Restaurant Bill', icon: 'bi-cash-coin', tone: 'green', sub: `${o.id} · ${esc(orderGuest(o))}`,
      body: `<div class="folio-total mb-3"><div class="l">Bill total (incl. SC &amp; VAT)</div><div class="v">${fmt.money(sub + sc + vat)}</div><div class="xs" style="color:#a6b8d2">Sub-total ${fmt.money(sub)} · SC ${fmt.money(sc)} · VAT ${fmt.money(vat)}</div></div>
        ${UI.form([{ name: 'mode', label: 'Settlement', type: 'select', col: 12, options: [{ value: 'pay', label: 'Collect payment now' }, { value: 'room', label: 'Post to in-house guest folio' }] }, { name: 'method', label: 'Payment method', type: 'select', col: 6, options: C.PAYMENT_METHODS }, { name: 'bk', label: 'In-house guest (for room posting)', type: 'select', col: 6, value: o.bookingId || '', options: inHouse.map(b => ({ value: b.id, label: 'Room ' + Engine.roomNumbers(b) + ' — ' + Engine.guest(b).name })), placeholderOpt: 'Select room' }])}`,
      buttons: [{ label: 'Cancel', onClick: x => x.close() }, {
        label: 'Settle Bill', cls: 'btn-success', icon: 'bi-check2-circle', onClick: x => {
          const v = UI.readForm(x.body);
          if (v.mode === 'room') {
            if (!v.bk) return UI.toast('Select the guest room.', 'error');
            const b = find('bookings', v.bk);
            Engine.addCharge(b.id, { category: 'Restaurant', description: 'Horizon Restaurant — ' + o.id, qty: 1, rate: sub, ref: o.id });
            o.billing = 'Room Folio'; o.bookingId = b.id; o.roomNumber = find('rooms', b.rooms[0].roomId).number;
            UI.toast(`Bill posted to Room ${o.roomNumber} folio.`, 'success', 'Posted to folio');
          } else { o.billing = 'Paid'; o.paymentMethod = v.method; UI.toast(`${fmt.money(sub + sc + vat)} received via ${v.method}${C.PAYMENT_METHOD_META[v.method].digital ? ' (simulated)' : ''}.`, 'success', 'Bill settled'); }
          if (o.status === 'Served') freeTable(o);
          App.log(`Restaurant bill ${o.id} settled (${o.billing}).`, 'bi-cash-coin');
          Store.save(); x.close(); done && done();
        }
      }]
    });
    return m;
  }

  /* ---------- menu ---------- */
  function menu(body) {
    body.innerHTML = `<div class="grid g-1-2" style="grid-template-columns:280px minmax(0,1fr);gap:18px">
      <div><div class="flex justify-between items-center mb-2"><div class="fw-7">Food categories</div><button class="btn btn-xs btn-soft" id="mcAdd"><i class="bi bi-plus"></i>Add</button></div><div class="list card" id="mcList"></div></div>
      <div><div class="card"><div id="miT"></div></div></div></div>`;
    const drawCats = () => { $('#mcList', body).innerHTML = DB.menuCategories.map(c => `<div class="list-item" style="padding:10px 12px"><div class="li-ic" style="background:${c.color}1f;color:${c.color}"><i class="bi ${c.icon}"></i></div><div class="li-main"><div class="li-t">${esc(c.name)}</div><div class="li-s">${DB.menuItems.filter(i => i.category === c.name).length} items</div></div><div class="act-group"><button class="act" data-mce="${c.id}"><i class="bi bi-pencil"></i></button><button class="act danger" data-mcd="${c.id}"><i class="bi bi-trash"></i></button></div></div>`).join(''); };
    drawCats();
    const api = UI.table($('#miT', body), {
      data: () => DB.menuItems, pageSize: 10, exportName: 'menu_items', searchPlaceholder: 'Search menu items...', search: i => i.name + ' ' + i.category,
      filters: [{ key: 'category', label: 'All categories', options: DB.menuCategories.map(c => c.name) }, { key: 'available', label: 'Availability', options: [{ value: 'true', label: 'Available' }, { value: 'false', label: 'Unavailable' }], test: (i, v) => String(i.available) === v }],
      toolbar: '<button class="btn btn-primary btn-sm" id="miAddBtn"><i class="bi bi-plus-lg"></i>Add Item</button>',
      columns: [
        { key: 'name', label: 'Item', render: i => { const c = catOf(i.category); return `<div class="person"><div class="li-ic" style="background:${c.color}1f;color:${c.color};width:32px;height:32px"><i class="bi ${c.icon}"></i></div><div><div class="p-name">${esc(i.name)} ${i.popular ? '<i class="bi bi-star-fill c-gold"></i>' : ''}</div><div class="p-sub">${i.id}${i.veg ? ' · Veg' : ''}</div></div></div>`; } },
        { key: 'category', label: 'Category' },
        { key: 'price', label: 'Price', cls: 'num', render: i => `<span class="strong">${fmt.money(i.price)}</span>` },
        { key: 'prepTime', label: 'Prep', render: i => i.prepTime + ' min' },
        { key: 'available', label: 'Available', render: i => `<label class="switch"><input type="checkbox" data-mav="${i.id}" ${i.available ? 'checked' : ''}><span class="sw"></span></label>`, csv: i => i.available ? 'Yes' : 'No' },
        { key: 'act', label: '', sortable: false, csv: false, render: i => `<div class="act-group"><button class="act" data-mie="${i.id}"><i class="bi bi-pencil"></i></button><button class="act danger" data-mid="${i.id}"><i class="bi bi-trash"></i></button></div>` }
      ]
    });
    const itemForm = (it) => {
      const isNew = !it; it = it || { name: '', category: DB.menuCategories[0].name, price: '', prepTime: 15, veg: false, available: true, popular: false, description: '' };
      UI.modal({
        title: isNew ? 'Add Menu Item' : 'Edit Menu Item', icon: 'bi-egg-fried',
        body: UI.form([{ name: 'name', label: 'Item name', required: true, col: 12, value: it.name }, { name: 'category', label: 'Category', type: 'select', col: 6, value: it.category, options: DB.menuCategories.map(c => c.name) }, { name: 'price', label: 'Price (৳)', type: 'number', required: true, col: 3, value: it.price, min: 0 }, { name: 'prepTime', label: 'Prep (min)', type: 'number', col: 3, value: it.prepTime, min: 1 }, { name: 'description', label: 'Description', type: 'textarea', col: 12, rows: 2, value: it.description }, { name: 'veg', label: 'Vegetarian', type: 'switch', col: 4, value: it.veg }, { name: 'available', label: 'Available', type: 'switch', col: 4, value: it.available }, { name: 'popular', label: 'Popular / chef special', type: 'switch', col: 4, value: it.popular }]),
        buttons: [{ label: 'Cancel', onClick: x => x.close() }, { label: 'Save Item', cls: 'btn-primary', icon: 'bi-check-lg', onClick: x => { if (!UI.validate(x.body)) return; const v = UI.readForm(x.body); if (isNew) { DB.menuItems.push(Object.assign({ id: 'MI-' + pad(Seq.next('menuItem', DB.menuItems.length), 3) }, v)); } else Object.assign(it, v); App.log(`Menu item ${v.name} ${isNew ? 'added' : 'updated'}.`, 'bi-egg-fried'); Store.save(); x.close(); UI.toast(`${v.name} ${isNew ? 'added to' : 'updated in'} the menu.`); api.refresh(); drawCats(); } }]
      });
    };
    const catForm = (c) => {
      const isNew = !c;
      UI.prompt({ title: isNew ? 'Add Food Category' : 'Rename Category', icon: 'bi-tags', fields: [{ name: 'name', label: 'Category name', required: true, col: 8, value: c ? c.name : '' }, { name: 'color', label: 'Colour', type: 'color', col: 4, value: c ? c.color : '#0f9e99' }] }).then(v => {
        if (!v) return;
        if (isNew) DB.menuCategories.push({ id: 'MC-' + Date.now().toString(36), name: v.name, icon: 'bi-egg-fried', color: v.color });
        else { DB.menuItems.filter(i => i.category === c.name).forEach(i => i.category = v.name); c.name = v.name; c.color = v.color; }
        Store.save(); UI.toast(`Category ${v.name} saved.`); drawCats(); api.refresh();
      });
    };
    body.onclick = async e => {
      if (e.target.closest('#miAddBtn')) return itemForm();
      if (e.target.closest('#mcAdd')) return catForm();
      const ie = e.target.closest('[data-mie]'); if (ie) return itemForm(find('menuItems', ie.dataset.mie));
      const ce = e.target.closest('[data-mce]'); if (ce) return catForm(DB.menuCategories.find(c => c.id === ce.dataset.mce));
      const idl = e.target.closest('[data-mid]'); if (idl) { const it = find('menuItems', idl.dataset.mid); if (await UI.confirm({ title: 'Delete item', heading: 'Delete ' + it.name + '?', message: 'The item will be removed from the menu. Past orders are not affected.', danger: true, confirmText: 'Delete' })) { DB.menuItems = DB.menuItems.filter(x => x !== it); Store.save(); UI.toast(it.name + ' deleted.', 'warning'); api.refresh(); drawCats(); } }
      const cd = e.target.closest('[data-mcd]'); if (cd) { const c = DB.menuCategories.find(x => x.id === cd.dataset.mcd); const n = DB.menuItems.filter(i => i.category === c.name).length; if (n) return UI.toast(`Move or delete the ${n} items in ${c.name} first.`, 'error', 'Category in use'); if (await UI.confirm({ title: 'Delete category', heading: 'Delete ' + c.name + '?', danger: true, confirmText: 'Delete' })) { DB.menuCategories = DB.menuCategories.filter(x => x !== c); Store.save(); drawCats(); UI.toast('Category deleted.', 'warning'); } }
    };
    body.onchange = e => { const a = e.target.closest('[data-mav]'); if (a) { const it = find('menuItems', a.dataset.mav); it.available = a.checked; Store.save(); UI.toast(`${it.name} marked ${it.available ? 'available' : 'unavailable'}.`, 'info'); } };
  }

  /* ---------- tables ---------- */
  function tables(body) {
    const draw = () => {
      const areas = groupBy(DB.tables, 'area');
      body.innerHTML = `<div class="flex justify-between items-center mb-3 wrap gap-2"><div class="legend"><span><i class="sw" style="background:var(--green)"></i>Free</span><span><i class="sw" style="background:var(--orange)"></i>Occupied</span><span><i class="sw" style="background:var(--blue)"></i>Reserved</span></div><button class="btn btn-sm btn-soft" id="tAdd"><i class="bi bi-plus"></i>Add Table</button></div>
        ${Object.entries(areas).map(([a, ts]) => `<div class="floor-block"><div class="fb-h"><h4><i class="bi bi-geo c-teal"></i>${esc(a)}</h4><span class="small muted">${ts.filter(t => t.status === 'Free').length}/${ts.length} free</span></div><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px">${ts.map(t => { const open = DB.orders.filter(o => o.tableId === t.id && (['Pending', 'Preparing', 'Ready'].includes(o.status) || (o.status === 'Served' && o.billing === 'Unpaid'))); return `<div class="table-tile ${t.status.toLowerCase()}" data-tb="${t.id}"><div class="tt-ic"><i class="bi bi-${t.seats > 4 ? 'people-fill' : 'person-fill'}"></i></div><div class="fw-7">${esc(t.name)}</div><div class="xs muted">${t.seats} seats</div><div class="mt-1">${UI.badge(t.status)}</div>${open.length ? `<div class="xs mt-1 fw-6">${open.length} open · ${fmt.money(open.reduce((s, o) => s + total(o), 0))}</div>` : ''}</div>`; }).join('')}</div></div>`).join('')}`;
      $$('[data-tb]', body).forEach(el => el.onclick = () => tableMenu(find('tables', el.dataset.tb), draw));
      $('#tAdd', body).onclick = () => UI.prompt({ title: 'Add Table', icon: 'bi-grid-3x3-gap', fields: [{ name: 'name', label: 'Table name', required: true, col: 6, value: 'Table ' + pad(DB.tables.length + 1, 2) }, { name: 'seats', label: 'Seats', type: 'number', col: 6, value: 4, min: 1 }, { name: 'area', label: 'Area', type: 'select', col: 12, options: ['Main Dining', 'Sea-view Terrace', 'Pool Deck', 'Private Dining'] }] }).then(v => { if (!v) return; DB.tables.push({ id: 'T-' + Date.now().toString(36).slice(-4).toUpperCase(), name: v.name, seats: v.seats || 4, area: v.area, status: 'Free' }); Store.save(); UI.toast(v.name + ' added.'); draw(); });
    };
    draw();
  }
  function tableMenu(t, done) {
    const open = DB.orders.filter(o => o.tableId === t.id && (['Pending', 'Preparing', 'Ready'].includes(o.status) || (o.status === 'Served' && o.billing === 'Unpaid')));
    const m = UI.modal({
      title: t.name, icon: 'bi-grid-3x3-gap', size: 'sm', sub: `${t.area} · ${t.seats} seats · ${t.status}`,
      body: `${open.length ? `<div class="lbl mb-1">Open orders</div>${open.map(o => `<div class="stat-row"><span class="sr-l">${o.id} · ${UI.badge(o.status)}</span><span class="sr-v">${fmt.money(total(o))} ${o.billing === 'Unpaid' && o.status === 'Served' ? `<button class="btn btn-xs btn-success" data-st="${o.id}">Settle</button>` : ''}</span></div>`).join('')}<hr>` : ''}
        <div class="lbl mb-1">Set table status</div><div class="seg" style="display:flex">${['Free', 'Occupied', 'Reserved'].map(s => `<button class="flex-1 ${t.status === s ? 'active' : ''}" data-ts="${s}">${s}</button>`).join('')}</div>`,
      footer: `<button class="btn btn-ghost" id="tDel"><i class="bi bi-trash"></i></button><button class="btn btn-outline" data-close>Close</button><button class="btn btn-teal" id="tOrder"><i class="bi bi-cart-plus"></i>Start Order</button>`
    });
    $$('[data-ts]', m.body).forEach(b => b.onclick = () => { t.status = b.dataset.ts; Store.save(); UI.toast(`${t.name} set to ${t.status}.`, 'info'); m.close(); done(); });
    $$('[data-st]', m.body).forEach(b => b.onclick = () => { m.close(); settle(find('orders', b.dataset.st), done); });
    $('#tOrder', m.el).onclick = () => { m.close(); cart = newCart({ tableId: t.id }); App.go('restaurant', { tab: 'pos' }); };
    $('#tDel', m.el).onclick = async () => { if (open.length) return UI.toast('Table has open orders.', 'error'); m.close(); if (await UI.confirm({ title: 'Delete table', heading: 'Delete ' + t.name + '?', danger: true, confirmText: 'Delete' })) { DB.tables = DB.tables.filter(x => x !== t); Store.save(); UI.toast('Table removed.', 'warning'); done(); } };
  }

  App.register('restaurant', { title: 'Restaurant & F&B', sub: 'Food & beverage operations', render });
})();
