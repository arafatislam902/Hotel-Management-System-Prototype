/* =====================================================================
   Discount & promotional management
   ===================================================================== */
(function () {
  'use strict';
  const T = () => DU.today();
  const validity = d => { const t = T(); if (d.status !== 'Active') return 'Inactive'; if (d.endDate && t > d.endDate) return 'Expired'; if (d.startDate && t < d.startDate) return 'Scheduled'; if (d.usageLimit && d.used >= d.usageLimit) return 'Expired'; return 'Active'; };
  const valueText = d => d.kind === 'percent' ? d.value + '%' : fmt.money(d.value);
  const genCode = () => { const w = ['SEA', 'HORIZON', 'COX', 'STAY', 'BAY', 'SUN', 'GOLD', 'DEAL']; return w[Math.floor(Math.random() * w.length)] + Math.floor(Math.random() * 90 + 10); };

  function render(view) {
    const ds = DB.discounts;
    const active = ds.filter(d => validity(d) === 'Active');
    const given = DB.bookings.filter(b => !['Cancelled', 'No-show'].includes(b.status)).reduce((s, b) => { const c = Engine.calc(b); return s + c.discount + c.adjustment; }, 0);
    const discounted = DB.bookings.filter(b => b.discount && !['Cancelled', 'No-show'].includes(b.status));
    const byCode = groupBy(discounted, b => b.discount.code);
    view.innerHTML = `
      <div class="page-head"><div><h1>Discounts &amp; Promotions</h1><div class="ph-sub">Coupons, seasonal offers, corporate &amp; VIP rates — applied automatically during booking and checkout</div></div>
        <div class="ph-actions"><button class="btn btn-outline" id="dTest"><i class="bi bi-ticket-detailed"></i>Test Coupon</button><button class="btn btn-primary" id="dNew"><i class="bi bi-plus-lg"></i>Create Offer</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Active Offers', value: active.length, icon: 'bi-ticket-perforated', tone: 'teal', foot: `${ds.length} offers configured` })}
        ${UI.kpi({ label: 'Coupon Codes', value: ds.filter(d => ['Coupon Code', 'Fixed Amount Discount', 'Promotional Offer'].includes(d.type)).length, icon: 'bi-upc', tone: 'gold', foot: `${ds.filter(d => d.auto).length} auto-applied rules` })}
        ${UI.kpi({ label: 'Total Redemptions', value: fmt.num(ds.reduce((s, d) => s + (d.used || 0), 0)), icon: 'bi-check2-all', tone: 'blue', foot: `${discounted.length} bookings in live period` })}
        ${UI.kpi({ label: 'Discount Given', value: fmt.moneyShort(given), icon: 'bi-percent', tone: 'red', foot: 'Live period · bookings & adjustments' })}
      </div>
      <div class="grid g-2-1 mb-3" style="grid-template-columns:minmax(0,2.3fr) minmax(280px,1fr)">
        <div class="card"><div id="dT"></div></div>
        <div class="card"><div class="card-h"><h3><i class="bi bi-bar-chart"></i>Top performing offers</h3></div><div class="card-b"><div class="chart-box sm"><canvas id="dChart"></canvas></div>
          <div class="mt-2">${Object.entries(byCode).sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([code, bs]) => `<div class="stat-row"><span class="sr-l"><span class="chip">${esc(code)}</span></span><span class="sr-v">${bs.length} bookings · ${fmt.moneyShort(bs.reduce((s, b) => s + Engine.calc(b).discount, 0))}</span></div>`).join('') || UI.empty('bi-ticket', 'No redemptions yet')}</div></div></div>
      </div>`;
    const api = UI.table($('#dT', view), {
      data: () => DB.discounts, pageSize: 12, exportName: 'discounts', searchPlaceholder: 'Search offer or code...', search: d => d.name + ' ' + d.code + ' ' + d.type,
      filters: [{ key: 'type', label: 'All types', options: C.DISCOUNT_TYPES }, { key: 'val', label: 'All statuses', options: ['Active', 'Scheduled', 'Expired', 'Inactive'], test: (d, v) => validity(d) === v }],
      columns: [
        { key: 'name', label: 'Offer', render: d => `<div class="strong">${esc(d.name)}</div><div class="xs muted">${esc(d.type)}${d.auto ? ' · <span class="c-teal">Auto-apply</span>' : ''}</div>` },
        { key: 'code', label: 'Code', render: d => `<span class="chip mono">${esc(d.code)}</span>` },
        { key: 'value', label: 'Value', render: d => `<span class="strong">${valueText(d)}</span>${d.maxDiscount ? `<div class="xs muted">max ${fmt.moneyShort(d.maxDiscount)}</div>` : ''}`, csv: d => valueText(d) },
        { key: 'endDate', label: 'Validity', render: d => `<div class="nowrap small">${fmt.date(d.startDate)} → ${fmt.date(d.endDate)}</div>`, csv: d => fmt.date(d.startDate) + ' - ' + fmt.date(d.endDate) },
        { key: 'minAmount', label: 'Min. amount', cls: 'num', render: d => d.minAmount ? fmt.money(d.minAmount) : '—' },
        { key: 'cats', label: 'Applies to', sortable: false, render: d => `<span class="small">${d.roomsExcluded ? 'Services: ' + esc((d.services || []).join(', ') || '—') : (d.categories.length ? esc(d.categories.join(', ')) : 'All rooms')}</span>`, csv: d => d.categories.join('; ') || 'All' },
        { key: 'used', label: 'Usage', render: d => d.usageLimit ? `<div class="small">${d.used}/${d.usageLimit}</div><div class="progress" style="width:90px"><span style="width:${Math.min(100, d.used / d.usageLimit * 100)}%;background:${d.used >= d.usageLimit ? 'var(--red)' : 'var(--teal)'}"></span></div>` : `<div class="small">${d.used} <span class="muted">/ ∞</span></div>`, csv: d => d.used + '/' + (d.usageLimit || 'unlimited') },
        { key: 'status', label: 'Status', sort: d => validity(d), render: d => UI.badge(validity(d)) },
        { key: 'act', label: '', sortable: false, csv: false, render: d => `<div class="act-group"><button class="act" data-de="${d.id}" title="Edit"><i class="bi bi-pencil"></i></button><button class="act" data-dt="${d.id}" title="${d.status === 'Active' ? 'Deactivate' : 'Activate'}"><i class="bi ${d.status === 'Active' ? 'bi-pause-circle' : 'bi-play-circle'}"></i></button><button class="act" data-dd="${d.id}" title="Duplicate"><i class="bi bi-copy"></i></button><button class="act danger" data-dx="${d.id}" title="Delete"><i class="bi bi-trash"></i></button></div>` }
      ]
    });
    const top = Object.entries(byCode).sort((a, b) => b[1].length - a[1].length).slice(0, 6);
    UI.chart($('#dChart', view), { type: 'doughnut', data: { labels: top.map(x => x[0]), datasets: [{ data: top.map(x => x[1].length), backgroundColor: UI.colors, borderWidth: 2 }] }, options: { cutout: '60%', plugins: { legend: { position: 'right' } } } });
    $('#dNew', view).onclick = () => form(null, () => App.refresh());
    $('#dTest', view).onclick = () => tester();
    view.addEventListener('click', async e => {
      const g = (a) => { const el = e.target.closest(`[data-${a}]`); return el ? find('discounts', el.dataset[a]) : null; };
      let d;
      if ((d = g('de'))) return form(d, () => App.refresh());
      if ((d = g('dt'))) { d.status = d.status === 'Active' ? 'Inactive' : 'Active'; Store.save(); App.log(`Offer ${d.code} ${d.status === 'Active' ? 'activated' : 'deactivated'}.`, 'bi-ticket-perforated'); UI.toast(`${d.name} is now ${d.status.toLowerCase()}.`, 'info'); return App.refresh(); }
      if ((d = g('dd'))) { const copy = JSON.parse(JSON.stringify(d)); copy.id = 'DS-' + pad(Seq.next('discount', DB.discounts.length), 3); copy.code = d.code + '2'; copy.name = d.name + ' (Copy)'; copy.used = 0; copy.status = 'Inactive'; DB.discounts.push(copy); Store.save(); UI.toast(`Duplicated as ${copy.code} (inactive).`); return App.refresh(); }
      if ((d = g('dx'))) { if (await UI.confirm({ title: 'Delete offer', heading: `Delete ${d.name}?`, message: `Code <b>${esc(d.code)}</b> will no longer be accepted. Existing bookings keep their applied discount.`, danger: true, confirmText: 'Delete Offer' })) { DB.discounts = DB.discounts.filter(x => x !== d); App.log(`Offer ${d.code} deleted.`, 'bi-trash'); Store.save(); UI.toast(`${d.name} deleted.`, 'warning'); App.refresh(); } }
    });
  }

  function form(d, done) {
    const isNew = !d;
    const t = T();
    d = d || { name: '', code: genCode(), type: 'Coupon Code', kind: 'percent', value: 10, startDate: t, endDate: DU.add(t, 30), minAmount: 0, categories: [], services: [], maxDiscount: 0, usageLimit: 100, used: 0, minNights: 0, minAdvance: 0, guestType: '', vip: false, auto: false, roomsExcluded: false, status: 'Active', description: '' };
    const m = UI.modal({
      title: isNew ? 'Create Discount / Offer' : 'Edit Offer', icon: 'bi-ticket-perforated', size: 'lg', sub: isNew ? 'Configure a coupon, seasonal or rule-based discount' : esc(d.code),
      body: UI.form([
        { section: 'Offer details', icon: 'bi-info-circle' },
        { name: 'name', label: 'Discount name', required: true, col: 6, value: d.name, placeholder: 'e.g. Winter Getaway' },
        `<div class="field col-6"><label>Discount code<span class="req">*</span></label><div class="input-group"><input class="input mono" name="code" required value="${esc(d.code)}" style="text-transform:uppercase"><button class="btn btn-outline" type="button" id="genC" title="Generate"><i class="bi bi-magic"></i></button></div></div>`,
        { name: 'type', label: 'Discount type', type: 'select', col: 4, value: d.type, options: C.DISCOUNT_TYPES },
        { name: 'kind', label: 'Calculation', type: 'select', col: 4, value: d.kind, options: [{ value: 'percent', label: 'Percentage (%)' }, { value: 'fixed', label: 'Fixed amount (৳)' }] },
        { name: 'value', label: 'Value', type: 'number', required: true, col: 4, value: d.value, min: 0 },
        { name: 'startDate', label: 'Start date', type: 'date', col: 3, value: d.startDate },
        { name: 'endDate', label: 'Expiry date', type: 'date', col: 3, value: d.endDate },
        { name: 'minAmount', label: 'Min. booking amount (৳)', type: 'number', col: 3, value: d.minAmount, min: 0 },
        { name: 'maxDiscount', label: 'Max. discount (৳, 0 = none)', type: 'number', col: 3, value: d.maxDiscount, min: 0 },
        { name: 'usageLimit', label: 'Usage limit (0 = unlimited)', type: 'number', col: 3, value: d.usageLimit, min: 0 },
        { name: 'minNights', label: 'Min. nights', type: 'number', col: 3, value: d.minNights || 0, min: 0 },
        { name: 'minAdvance', label: 'Min. days in advance', type: 'number', col: 3, value: d.minAdvance || 0, min: 0 },
        { name: 'guestType', label: 'Guest type', type: 'select', col: 3, value: d.guestType || '', options: [{ value: '', label: 'Any guest' }].concat(C.GUEST_TYPES) },
        { section: 'Applicability', icon: 'bi-funnel' },
        { name: 'categories', label: 'Applicable room categories (none selected = all rooms)', type: 'checks', col: 12, value: d.categories, options: DB.categories.map(c => c.name) },
        { name: 'services', label: 'Applicable services / charges', type: 'checks', col: 12, value: d.services || [], options: C.CHARGE_CATEGORIES },
        { name: 'roomsExcluded', label: 'Services only', type: 'switch', col: 3, value: d.roomsExcluded, text: 'Exclude room charges' },
        { name: 'vip', label: 'VIP only', type: 'switch', col: 3, value: d.vip, text: 'VIP guests' },
        { name: 'auto', label: 'Auto-apply', type: 'switch', col: 3, value: d.auto, text: 'Suggest automatically' },
        { name: 'status', label: 'Status', type: 'switch', col: 3, value: d.status === 'Active', text: 'Active' },
        { name: 'description', label: 'Description / terms', type: 'textarea', col: 12, rows: 2, value: d.description }
      ]),
      buttons: [{ label: 'Cancel', onClick: x => x.close() }, {
        label: isNew ? 'Create Offer' : 'Save Changes', cls: 'btn-primary', icon: 'bi-check-lg', onClick: x => {
          if (!UI.validate(x.body)) return;
          const v = UI.readForm(x.body);
          v.code = v.code.toUpperCase().replace(/\s+/g, '');
          if (DB.discounts.some(o => o !== d && o.code.toUpperCase() === v.code)) return UI.toast('This code already exists. Choose a unique code.', 'error', 'Duplicate code');
          if (v.endDate && v.startDate && v.endDate < v.startDate) return UI.toast('Expiry date must be after start date.', 'error');
          if (v.kind === 'percent' && v.value > 100) return UI.toast('Percentage cannot exceed 100%.', 'error');
          const patch = { name: v.name, code: v.code, type: v.type, kind: v.kind, value: +v.value || 0, startDate: v.startDate, endDate: v.endDate, minAmount: +v.minAmount || 0, maxDiscount: +v.maxDiscount || 0, usageLimit: +v.usageLimit || 0, minNights: +v.minNights || 0, minAdvance: +v.minAdvance || 0, guestType: v.guestType, categories: v.categories || [], services: v.services || [], roomsExcluded: v.roomsExcluded, vip: v.vip, auto: v.auto, status: v.status ? 'Active' : 'Inactive', description: v.description };
          if (isNew) DB.discounts.push(Object.assign({ id: 'DS-' + pad(Seq.next('discount', DB.discounts.length), 3), used: 0 }, patch));
          else Object.assign(d, patch);
          App.log(`Offer ${patch.code} ${isNew ? 'created' : 'updated'}.`, 'bi-ticket-perforated');
          Store.save(); x.close();
          UI.toast(`${patch.name} (${patch.code}) ${isNew ? 'created — it can now be applied during booking' : 'updated'}.`, 'success', isNew ? 'Offer created' : 'Offer saved');
          done && done();
        }
      }]
    });
    $('#genC', m.body).onclick = () => { $('input[name=code]', m.body).value = genCode(); };
  }

  function tester() {
    const m = UI.modal({
      title: 'Test Coupon', icon: 'bi-ticket-detailed', tone: 'gold', sub: 'Validate a code against a sample booking',
      body: UI.form([
        { name: 'code', label: 'Coupon code', required: true, col: 6, value: 'VICTORY16', attrs: ' style="text-transform:uppercase"' },
        { name: 'amount', label: 'Room charges (৳)', type: 'number', col: 6, value: 22000, min: 0 },
        { name: 'category', label: 'Room category', type: 'select', col: 4, options: DB.categories.map(c => c.name), value: 'Deluxe' },
        { name: 'nights', label: 'Nights', type: 'number', col: 4, value: 2, min: 1 },
        { name: 'advance', label: 'Days before arrival', type: 'number', col: 4, value: 3, min: 0 },
        { name: 'gtype', label: 'Guest type', type: 'select', col: 6, options: C.GUEST_TYPES },
        { name: 'vip', label: 'VIP guest', type: 'switch', col: 6, value: false }
      ]) + '<div id="tRes" class="mt-3"></div>',
      buttons: [{ label: 'Close', onClick: x => x.close() }, {
        label: 'Validate', cls: 'btn-teal', icon: 'bi-check2-circle', onClick: x => {
          if (!UI.validate(x.body)) return;
          const v = UI.readForm(x.body);
          const ctx = { subtotal: +v.amount, roomTotal: +v.amount, categories: [v.category], nights: +v.nights, guest: { type: v.gtype, vip: v.vip }, bookingDate: T(), checkIn: DU.add(T(), +v.advance || 0) };
          const r = Engine.validateCode(v.code, ctx);
          let html;
          if (r.ok) {
            const d = r.def; let save = d.kind === 'percent' ? Math.round(+v.amount * d.value / 100) : Math.min(+v.amount, d.value); if (d.maxDiscount) save = Math.min(save, d.maxDiscount);
            if (d.roomsExcluded) save = 0;
            html = `<div class="alert alert-success"><i class="bi bi-patch-check-fill"></i><div><b>${esc(d.name)}</b> is valid.<br>Discount ${valueText(d)}${d.maxDiscount ? ' (max ' + fmt.money(d.maxDiscount) + ')' : ''} → guest saves <b>${fmt.money(save)}</b>${d.roomsExcluded ? ' on eligible services only' : ''}. New room total: <b>${fmt.money(+v.amount - save)}</b>.</div></div>`;
          } else html = `<div class="alert alert-danger"><i class="bi bi-x-octagon"></i><div><b>Not applicable.</b> ${esc(r.reason)}</div></div>`;
          $('#tRes', x.body).innerHTML = html;
        }
      }]
    });
    return m;
  }

  App.register('discounts', { title: 'Discounts & Promos', sub: 'Offers & coupon management', render });
})();
