/* =====================================================================
   Hotel Services — catalogue management, posting to folios, usage analytics
   ===================================================================== */
(function () {
  'use strict';
  const TONE = { 'Transport': 'blue', 'Spa & Wellness': 'pink', 'Laundry': 'cyan', 'Room Service': 'orange', 'Banquet & Events': 'gold', 'Tour': 'green', 'Restaurant': 'orange', 'Minibar': 'purple', 'Extra Bed': 'navy', 'Telephone': 'slate', 'Miscellaneous': 'slate', 'Damage': 'red' };
  const ICONS = ['bi-airplane', 'bi-airplane-engines', 'bi-car-front', 'bi-bus-front', 'bi-water', 'bi-heart-pulse', 'bi-flower1', 'bi-person-arms-up', 'bi-basket', 'bi-lightning', 'bi-bell', 'bi-easel', 'bi-people', 'bi-stars', 'bi-signpost-2', 'bi-tsunami', 'bi-plus-square', 'bi-cup-hot', 'bi-egg-fried', 'bi-fire', 'bi-cup-straw', 'bi-balloon-heart', 'bi-camera', 'bi-bicycle', 'bi-telephone', 'bi-wifi', 'bi-scissors', 'bi-gift', 'bi-umbrella', 'bi-tools'];
  const tone = c => TONE[c] || 'teal';
  const cats = () => [...new Set([...DB.services.map(s => s.category), ...C.CHARGE_CATEGORIES])];

  /* all folio charges that came from a catalogue service */
  function usage() {
    const byName = {}; DB.services.forEach(s => byName[s.name.toLowerCase()] = s);
    const out = [];
    DB.bookings.forEach(b => (b.charges || []).forEach(ch => {
      const s = find('services', ch.ref) || byName[String(ch.description || '').split(' — ')[0].toLowerCase()];
      if (s) out.push({ ch, b, s, date: ch.date, amount: ch.amount });
    }));
    return out;
  }

  /* ======================= ROUTE PAGE ======================= */
  const ui = { tab: 'catalogue', q: '', cat: '', status: '', period: 'month' };
  function render(view, params) {
    params = params || {};
    if (params.tab) ui.tab = params.tab;
    const T = DU.today(), ms = T.slice(0, 8) + '01';
    const U = usage();
    const month = U.filter(u => u.date >= ms && u.date <= T);
    const revM = month.reduce((s, u) => s + u.amount, 0);
    const bySvc = groupBy(month, u => u.s.id);
    const top = Object.entries(bySvc).map(([id, l]) => ({ s: find('services', id), amt: sum(l, 'amount') })).sort((a, b) => b.amt - a.amt)[0];
    const active = DB.services.filter(s => s.status === 'Active').length;
    view.innerHTML = `
      <div class="page-head"><div><h1>Hotel Services</h1><div class="ph-sub">Manage the service catalogue, post services to guest folios and track usage</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-act="sv-post"><i class="bi bi-bag-plus"></i>Post to Guest</button><button class="btn btn-primary" data-act="sv-new"><i class="bi bi-plus-lg"></i>Add Service</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Active Services', value: `${active}<span class="small muted"> / ${DB.services.length}</span>`, icon: 'bi-grid', tone: 'teal', foot: `${cats().filter(c => DB.services.some(s => s.category === c)).length} categories` })}
        ${UI.kpi({ label: 'Service Revenue (MTD)', value: fmt.moneyShort(revM), icon: 'bi-cash-coin', tone: 'green', foot: `${month.length} postings this month` })}
        ${UI.kpi({ label: 'Top Service (MTD)', value: top ? esc(top.s.name) : '—', icon: 'bi-trophy', tone: 'gold', foot: top ? fmt.money(top.amt) : 'No usage yet' })}
        ${UI.kpi({ label: 'All-time Postings', value: fmt.num(U.length), icon: 'bi-receipt', tone: 'purple', foot: `${fmt.moneyShort(sum(U, 'amount'))} lifetime` })}
      </div>
      ${UI.tabs([{ key: 'catalogue', label: 'Service Catalogue', icon: 'bi-grid-3x3-gap', count: DB.services.length }, { key: 'usage', label: 'Service Usage', icon: 'bi-graph-up', count: U.length }], ui.tab)}
      <div id="svBody" class="mt-3"></div>`;
    const body = $('#svBody', view);
    const show = t => { ui.tab = t; t === 'usage' ? usageTab(body, U, params) : catalogue(body, U); };
    UI.bindTabs(view, show);
    show(ui.tab);
  }

  function catalogue(body, U) {
    const cnt = {}; U.forEach(u => { cnt[u.s.id] = cnt[u.s.id] || { n: 0, amt: 0 }; cnt[u.s.id].n++; cnt[u.s.id].amt += u.amount; });
    const usedCats = cats().filter(c => DB.services.some(s => s.category === c));
    body.innerHTML = `
      <div class="card mb-3"><div class="card-b flex gap-2 wrap items-center">
        <div class="dt-search" style="flex:1;min-width:220px"><i class="bi bi-search"></i><input type="text" class="input" id="svQ" placeholder="Search services..." value="${esc(ui.q)}"></div>
        <select class="select" id="svS" style="width:auto"><option value="">All statuses</option>${UI.options(['Active', 'Inactive'], ui.status)}</select>
      </div><div class="card-b" style="padding-top:0"><div class="chips" id="svCats"><button class="chip ${!ui.cat ? 'chip-active' : ''}" data-cat="">All <b>${DB.services.length}</b></button>${usedCats.map(c => `<button class="chip ${ui.cat === c ? 'chip-active' : ''}" data-cat="${esc(c)}"><i class="bi bi-circle-fill c-${tone(c)}" style="font-size:7px"></i>${esc(c)} <b>${DB.services.filter(s => s.category === c).length}</b></button>`).join('')}</div></div></div>
      <div id="svGrid"></div>`;
    const draw = () => {
      const q = ui.q.toLowerCase();
      const list = DB.services.filter(s => (!ui.cat || s.category === ui.cat) && (!ui.status || s.status === ui.status) && (!q || (s.name + ' ' + s.category + ' ' + s.description).toLowerCase().includes(q)));
      $('#svGrid', body).innerHTML = list.length ? `<div class="svc-grid">${list.map(s => { const u = cnt[s.id]; return `<div class="svc-card ${s.status === 'Active' ? '' : 'inactive'}">
        <div class="svc-top"><div class="svc-ic tone-${tone(s.category)}"><i class="bi ${s.icon || 'bi-bag'}"></i></div><div class="flex-1" style="min-width:0"><div class="svc-name">${esc(s.name)}</div><div class="xs muted">${esc(s.category)} · ${s.id}</div></div>
          <label class="switch" title="${s.status === 'Active' ? 'Deactivate' : 'Activate'}"><input type="checkbox" data-tg="${s.id}" ${s.status === 'Active' ? 'checked' : ''}><span class="sw"></span></label></div>
        <div class="svc-desc">${esc(s.description || '')}</div>
        <div class="flex justify-between items-end"><div><div class="svc-price">${s.price ? fmt.money(s.price) : 'Complimentary'}</div><div class="xs muted">${esc(s.pricingType)}${s.vat ? ` · +${s.vat}% VAT` : ' · VAT exempt'}</div></div>${UI.badge(s.status)}</div>
        <div class="svc-meta"><span><i class="bi bi-clock"></i> ${esc(s.availability || '—')}</span><span>${u ? `${u.n} uses · ${fmt.moneyShort(u.amt)}` : 'Not used yet'}</span></div>
        <div class="svc-actions"><button class="btn btn-soft btn-sm flex-1" data-act="sv-post" data-id="${s.id}" ${s.status === 'Active' ? '' : 'disabled'}><i class="bi bi-bag-plus"></i>Post to guest</button><button class="act" data-act="sv-hist" data-id="${s.id}" title="Usage history"><i class="bi bi-graph-up"></i></button><button class="act" data-act="sv-edit" data-id="${s.id}" title="Edit"><i class="bi bi-pencil"></i></button><button class="act" data-act="sv-del" data-id="${s.id}" title="Delete"><i class="bi bi-trash"></i></button></div>
      </div>`; }).join('')}</div>` : `<div class="card">${UI.empty('bi-search', 'No services match your filters', 'Try a different category or search term.')}</div>`;
    };
    draw();
    $('#svQ', body).addEventListener('input', debounce(e => { ui.q = e.target.value.trim(); draw(); }, 150));
    $('#svS', body).onchange = e => { ui.status = e.target.value; draw(); };
    $('#svCats', body).onclick = e => { const c = e.target.closest('[data-cat]'); if (!c) return; ui.cat = c.dataset.cat; $$('[data-cat]', body).forEach(x => x.classList.toggle('chip-active', x === c)); draw(); };
    $('#svGrid', body).addEventListener('change', e => { const t = e.target.closest('[data-tg]'); if (t) toggle(t.dataset.tg); });
  }

  function usageTab(body, U, params) {
    const T = DU.today();
    body.innerHTML = `
      <div class="grid g-2-1 mb-3">
        <div class="card"><div class="card-h"><h3><i class="bi bi-bar-chart"></i>Revenue by Service</h3><span class="ch-sub" id="svChSub">Top 10 · filtered period</span></div><div class="card-b"><div class="chart-box"><canvas id="svCh1"></canvas></div></div></div>
        <div class="card"><div class="card-h"><h3><i class="bi bi-pie-chart"></i>By Category</h3></div><div class="card-b"><div class="chart-box"><canvas id="svCh2"></canvas></div></div></div>
      </div>
      <div class="card" id="svUse"></div>`;
    let ch1 = null, ch2 = null, lastKey = '';
    const drawCharts = rows => {
      const key = rows.length + ':' + sum(rows, 'amount'); if (key === lastKey) return; lastKey = key;
      const bySvc = Object.entries(groupBy(rows, u => u.s.name)).map(([n, l]) => [n, sum(l, 'amount')]).sort((a, b) => b[1] - a[1]).slice(0, 10);
      const byCat = Object.entries(groupBy(rows, u => u.s.category)).map(([n, l]) => [n, sum(l, 'amount')]).sort((a, b) => b[1] - a[1]);
      if (ch1) ch1.destroy(); if (ch2) ch2.destroy();
      ch1 = UI.chart($('#svCh1', body), { type: 'bar', data: { labels: bySvc.map(x => x[0]), datasets: [{ label: 'Revenue', data: bySvc.map(x => x[1]), backgroundColor: UI.colors[0], borderRadius: 6, maxBarThickness: 22 }] }, options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + fmt.money(c.raw) } } }, scales: { x: { ticks: { callback: UI.moneyTick }, grid: { display: true } }, y: { grid: { display: false } } } } });
      ch2 = UI.chart($('#svCh2', body), { type: 'doughnut', data: { labels: byCat.map(x => x[0]), datasets: [{ data: byCat.map(x => x[1]), backgroundColor: UI.colors, borderWidth: 0 }] }, options: { cutout: '64%', plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: c => ` ${c.label}: ${fmt.money(c.raw)}` } } } } });
    };
    UI.table($('#svUse', body), {
      data: () => U,
      search: u => [u.s.name, u.s.category, Engine.guest(u.b).name, Engine.roomNumbers(u.b), u.b.id, u.ch.description].join(' '),
      searchPlaceholder: 'Search guest, room, service...',
      filters: [
        { key: 'period', label: 'All time', value: params.period != null ? params.period : ui.period, options: [{ value: 'today', label: 'Today' }, { value: '7', label: 'Last 7 days' }, { value: 'month', label: 'This month' }, { value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }],
          test: (u, v) => v === 'today' ? u.date === T : v === 'month' ? u.date >= T.slice(0, 8) + '01' && u.date <= T : u.date > DU.add(T, -Number(v)) && u.date <= T },
        { key: 'svc', label: 'All services', value: params.service || '', options: DB.services.map(s => ({ value: s.id, label: s.name })), test: (u, v) => u.s.id === v },
        { key: 'cat', label: 'All categories', options: [...new Set(DB.services.map(s => s.category))], test: (u, v) => u.s.category === v }
      ],
      defaultSort: { key: 'date', dir: 'desc' }, pageSize: 12, exportName: 'service-usage',
      onRender: rows => { drawCharts(rows); const sel = $('.dt-f[data-k=period]', body); ui.period = sel ? sel.value : ui.period; $('#svChSub', body).textContent = `Top 10 · ${sel && sel.value ? sel.options[sel.selectedIndex].text : 'All time'} · ${fmt.money(sum(rows, 'amount'))}`; },
      onRowClick: u => App.open.booking(u.b.id),
      footer: rows => `<tr><td colspan="6" class="text-right fw-7">Total (${rows.length} postings)</td><td class="num fw-7">${fmt.num(sum(rows, u => u.ch.qty))}</td><td></td><td class="num fw-7">${fmt.money(sum(rows, 'amount'))}</td></tr>`,
      columns: [
        { key: 'date', label: 'Date', sort: u => u.date, render: u => `<span class="nowrap">${fmt.dateShort(u.date)}</span>`, csv: u => u.date },
        { key: 'guest', label: 'Guest', sort: u => Engine.guest(u.b).name, render: u => { const g = Engine.guest(u.b); return UI.person(g.name, u.b.id, UI.vip(g)); }, csv: u => Engine.guest(u.b).name },
        { key: 'room', label: 'Room', sort: u => Number(Engine.roomNumbers(u.b).split(',')[0]) || 0, render: u => `<b>${Engine.roomNumbers(u.b)}</b>`, csv: u => Engine.roomNumbers(u.b) },
        { key: 'svc', label: 'Service', sort: u => u.s.name, render: u => `<div class="flex items-center gap-1"><span class="li-ic tone-${tone(u.s.category)}" style="width:26px;height:26px;font-size:12px;border-radius:7px"><i class="bi ${u.s.icon || 'bi-bag'}"></i></span><div><div class="fw-6 small">${esc(u.s.name)}</div>${u.ch.description && u.ch.description !== u.s.name ? `<div class="xs muted">${esc(u.ch.description)}</div>` : ''}</div></div>`, csv: u => u.s.name },
        { key: 'cat', label: 'Category', sort: u => u.s.category, render: u => `<span class="small">${esc(u.s.category)}</span>`, csv: u => u.s.category },
        { key: 'status', label: 'Folio', sort: u => u.b.status, render: u => UI.badge(u.b.status), csv: u => u.b.status },
        { key: 'qty', label: 'Qty', cls: 'num', sort: u => u.ch.qty, render: u => u.ch.qty, csv: u => u.ch.qty },
        { key: 'rate', label: 'Rate', cls: 'num', sort: u => u.ch.rate, render: u => fmt.money(u.ch.rate), csv: u => u.ch.rate },
        { key: 'amount', label: 'Amount', cls: 'num', sort: u => u.amount, render: u => `<b>${fmt.money(u.amount)}</b>`, csv: u => u.amount }
      ]
    });
  }

  /* ======================= CRUD ======================= */
  function editService(id) {
    const ex = id ? find('services', id) : null;
    const s = ex || { category: 'Spa & Wellness', pricingType: 'Fixed', vat: DB.settings.vatRate || 15, status: 'Active', availability: '24 Hours', icon: 'bi-bag' };
    const iconOpts = [...new Set([s.icon, ...ICONS])].filter(Boolean);
    const m = UI.modal({
      title: ex ? 'Edit Service' : 'Add New Service', sub: ex ? ex.id : 'Add a service guests can be charged for', icon: ex ? 'bi-pencil-square' : 'bi-plus-square', tone: 'teal', size: 'lg',
      body: `<div class="grid" style="grid-template-columns:minmax(0,1fr) 230px;gap:18px"><div>${UI.form([
        { name: 'name', label: 'Service name', required: true, col: 8, value: s.name, placeholder: 'e.g. Sunset Boat Cruise' },
        { name: 'category', label: 'Category', type: 'select', col: 4, value: s.category, options: cats() },
        { name: 'description', label: 'Description', type: 'textarea', col: 12, rows: 2, value: s.description, placeholder: 'What the guest gets, duration, inclusions...' },
        { name: 'pricingType', label: 'Pricing type', type: 'select', col: 4, value: s.pricingType, options: C.SERVICE_PRICING },
        { name: 'price', label: 'Price', type: 'money', col: 4, value: s.price, required: true, min: 0 },
        { name: 'vat', label: 'VAT %', type: 'number', col: 4, value: s.vat, min: 0, max: 100 },
        { name: 'availability', label: 'Availability', col: 8, value: s.availability, placeholder: 'e.g. 9:00 AM – 6:00 PM, on request' },
        { name: 'status', label: 'Status', type: 'select', col: 4, value: s.status, options: ['Active', 'Inactive'] },
        { name: 'icon', label: 'Icon', type: 'select', col: 12, value: s.icon, options: iconOpts.map(i => ({ value: i, label: i.replace('bi-', '').replace(/-/g, ' ') })) }
      ])}</div><div><div class="lbl mb-1">Preview</div><div id="svPrev"></div></div></div>`,
      buttons: [{ label: 'Cancel', onClick: mm => mm.close() }, { label: ex ? 'Save Changes' : 'Add Service', cls: 'btn-primary', icon: 'bi-check-lg', onClick: mm => save(mm) }]
    });
    const prev = () => {
      const v = UI.readForm(m.body);
      $('#svPrev', m.body).innerHTML = `<div class="svc-card"><div class="svc-top"><div class="svc-ic tone-${tone(v.category)}"><i class="bi ${v.icon}"></i></div><div class="flex-1" style="min-width:0"><div class="svc-name">${esc(v.name || 'Service name')}</div><div class="xs muted">${esc(v.category)}</div></div></div><div class="svc-desc">${esc(v.description || 'Description')}</div><div><div class="svc-price">${+v.price ? fmt.money(v.price) : 'Complimentary'}</div><div class="xs muted">${esc(v.pricingType)} · ${+v.vat ? '+' + v.vat + '% VAT' : 'VAT exempt'}</div></div><div class="svc-meta"><span><i class="bi bi-clock"></i> ${esc(v.availability || '—')}</span>${UI.badge(v.status)}</div></div>`;
    };
    m.body.addEventListener('input', prev); m.body.addEventListener('change', prev); prev();
    function save(mm) {
      if (!UI.validate(m.body)) return;
      const v = UI.readForm(m.body);
      if (+v.price < 0) return UI.toast('Price cannot be negative.', 'error');
      const dup = DB.services.find(x => x.name.toLowerCase() === v.name.toLowerCase() && x.id !== (ex && ex.id));
      if (dup) return UI.toast(`A service named "${dup.name}" already exists (${dup.id}).`, 'error', 'Duplicate service');
      const data = { name: v.name, category: v.category, description: v.description, pricingType: v.pricingType, price: Math.round(+v.price || 0), vat: v.vat === '' ? 0 : +v.vat, availability: v.availability, status: v.status, icon: v.icon };
      if (ex) {
        const priceChanged = ex.price !== data.price;
        Object.assign(ex, data);
        App.log(`Service updated: ${ex.name}${priceChanged ? ` — new price ${fmt.money(ex.price)}` : ''}.`, 'bi-pencil-square');
        UI.toast(`${ex.name} has been updated.${priceChanged ? ' New price applies to future postings only.' : ''}`, 'success', 'Service saved');
      } else {
        const n = DB.services.reduce((mx, x) => Math.max(mx, parseInt(String(x.id).replace(/\D/g, ''), 10) || 0), 0) + 1;
        const ns = Object.assign({ id: 'SV-' + pad(n, 3) }, data);
        DB.services.push(ns);
        App.log(`New service added: ${ns.name} (${fmt.money(ns.price)} ${ns.pricingType.toLowerCase()}).`, 'bi-plus-square');
        UI.toast(`${ns.name} added to the catalogue as ${ns.id}.`, 'success', 'Service created');
      }
      Store.save(); mm.close(); App.refresh();
    }
  }

  function toggle(id) {
    const s = find('services', id); if (!s) return;
    s.status = s.status === 'Active' ? 'Inactive' : 'Active'; Store.save();
    App.log(`Service ${s.name} ${s.status === 'Active' ? 'activated' : 'deactivated'}.`, 'bi-toggle-on');
    UI.toast(s.status === 'Active' ? `${s.name} is now available for posting.` : `${s.name} is deactivated and hidden from the posting list.`, s.status === 'Active' ? 'success' : 'info', 'Service ' + (s.status === 'Active' ? 'activated' : 'deactivated'));
    App.refresh();
  }

  async function del(id) {
    const s = find('services', id); if (!s) return;
    const used = usage().filter(u => u.s.id === id).length;
    const ok = await UI.confirm({ title: 'Delete Service', heading: `Delete ${s.name}?`, message: used ? `This service has been posted <b>${used}</b> time(s). Existing folio charges will be kept, but the service will no longer be available. Consider <b>deactivating</b> it instead.` : 'The service will be permanently removed from the catalogue.', confirmText: 'Delete', danger: true });
    if (!ok) return;
    DB.services.splice(DB.services.indexOf(s), 1); Store.save();
    App.log(`Service deleted: ${s.name}.`, 'bi-trash');
    UI.toast(`${s.name} removed from the service catalogue.`, 'success', 'Service deleted');
    App.refresh();
  }

  function post(id) {
    const s = id ? find('services', id) : null;
    if (s && s.status !== 'Active') return UI.toast(`${s.name} is inactive. Activate it before posting.`, 'error');
    if (!DB.bookings.some(b => b.status === 'Checked-in')) return UI.toast('There are no in-house guests to charge.', 'info');
    Charges.open({ serviceId: id || undefined, tab: 'service', onDone: () => { if (App.route === 'services') App.refresh(); } });
  }

  App.register('services', { title: 'Hotel Services', sub: 'Service catalogue & usage', render });
  App.on('sv-new', () => editService(null));
  App.on('sv-edit', el => editService(el.dataset.id));
  App.on('sv-del', el => del(el.dataset.id));
  App.on('sv-post', el => post(el.dataset.id));
  App.on('sv-hist', el => App.go('services', { tab: 'usage', service: el.dataset.id, period: '' }));
})();
