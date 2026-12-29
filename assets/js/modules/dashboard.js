/* =====================================================================
   Dashboard — live KPIs, charts, arrivals/departures, transactions
   ===================================================================== */
(function () {
  'use strict';
  const STATUS_COLORS = { Available: '#16a34a', Reserved: '#2563eb', Occupied: '#4338ca', Dirty: '#ea7a12', Cleaning: '#c98a04', Maintenance: '#dc2626', 'Out of Service': '#64748b' };

  function render(view) {
    const s = Engine.stats();
    const T = DU.today();
    const h = Number(DU.nowParts().time.slice(0, 2));
    const greet = h < 12 ? t('Good morning') : (h < 17 ? t('Good afternoon') : t('Good evening'));
    const arrivals = DB.bookings.filter(b => (b.checkIn === T || b.checkIn === DU.add(T, 1)) && ['Pending', 'Confirmed', 'Checked-in'].includes(b.status)).sort((a, b) => a.checkIn.localeCompare(b.checkIn) || (a.status === 'Checked-in') - (b.status === 'Checked-in'));
    const departures = DB.bookings.filter(b => (b.checkOut === T && ['Checked-in', 'Checked-out'].includes(b.status)) || (b.checkOut === DU.add(T, 1) && b.status === 'Checked-in')).sort((a, b) => a.checkOut.localeCompare(b.checkOut) || (a.status === 'Checked-out') - (b.status === 'Checked-out'));
    const txns = DB.payments.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
    const recent = DB.bookings.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);

    const card = (title, icon, body, extra = '', cls = '') => `<div class="card ${cls}"><div class="card-h"><h3><i class="bi ${icon}"></i>${esc(t(title))}</h3>${extra}</div>${body}</div>`;
    const bkItem = (b, mode) => {
      const g = Engine.guest(b); const c = Engine.calc(b);
      const done = mode === 'in' ? b.status === 'Checked-in' : b.status === 'Checked-out';
      const when = (mode === 'in' ? b.checkIn : b.checkOut) === T ? 'Today' : 'Tomorrow';
      return `<div class="list-item clickable" data-bk="${b.id}">${UI.avatar(g.name, 'avatar-sm')}<div class="li-main"><div class="li-t">${esc(g.name)}${UI.vip(g)}</div><div class="li-s">Room ${Engine.roomNumbers(b)} · ${esc(Engine.roomCats(b))} · ${when}${c.due > 0 ? ` · <span class="c-red">Due ${fmt.moneyShort(c.due)}</span>` : ''}</div></div><div class="li-r">${done ? UI.badge(b.status) : (when === 'Today' ? `<button class="btn btn-xs ${mode === 'in' ? 'btn-teal' : 'btn-primary'}" data-act="${mode === 'in' ? 'dash-ci' : 'dash-co'}" data-id="${b.id}">${mode === 'in' ? 'Check-in' : 'Check-out'}</button>` : UI.badge(b.status))}</div></div>`;
    };
    const statusOrder = C.ROOM_STATUSES;
    const counts = Object.fromEntries(statusOrder.map(st => [st, DB.rooms.filter(r => r.status === st).length]));

    view.innerHTML = `
      <div class="welcome">
        <div class="w-row">
          <div>
            <div class="small" style="color:#e6c378;letter-spacing:.6px;text-transform:uppercase;font-weight:600"><i class="bi bi-geo-alt"></i> ${esc(DB.settings.hotel.city)}, Bangladesh · ${fmt.day(T)}, ${fmt.dateLong(T)}</div>
            <h1 class="mt-1">${greet}, Tanvir 👋</h1>
            <p>${esc(DB.settings.hotel.name)} is <b style="color:#fff">${fmt.pct(s.occupancy, 0)} occupied</b> tonight with ${s.inHouse} in-house bookings and ${s.guestsInHouse} guests.</p>
            <div class="w-stats">
              <div class="w-stat"><div class="v">${s.arrivalsPending}</div><div class="l">Arrivals pending</div></div>
              <div class="w-stat"><div class="v">${s.departuresPending}</div><div class="l">Departures pending</div></div>
              <div class="w-stat"><div class="v">${s.available}</div><div class="l">Rooms to sell</div></div>
              <div class="w-stat"><div class="v">${fmt.moneyShort(s.todayCollection)}</div><div class="l">Collected today</div></div>
            </div>
          </div>
          <div class="flex gap-2 wrap">
            <button class="btn btn-light" data-act="dash-guide"><i class="bi bi-easel"></i>Demo Guide</button>
            <button class="btn btn-light" data-act="bk-walkin"><i class="bi bi-person-walking"></i>${t('Walk-in')}</button>
            <button class="btn btn-gold" data-act="bk-new"><i class="bi bi-calendar-plus"></i>${t('New Booking')}</button>
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        ${UI.kpi({ label: 'Total Rooms', value: s.total, icon: 'bi-buildings', tone: 'navy', foot: `${s.sellable} sellable · 7 floors`, nav: 'rooms' })}
        ${UI.kpi({ label: 'Available Rooms', value: s.available, icon: 'bi-door-open', tone: 'green', foot: 'Vacant & ready to sell', nav: 'rooms?status=Available' })}
        ${UI.kpi({ label: 'Occupied Rooms', value: s.occupied, icon: 'bi-person-check', tone: 'indigo', foot: `${s.guestsInHouse} guests in-house`, nav: 'rooms?status=Occupied' })}
        ${UI.kpi({ label: 'Reserved Rooms', value: s.reserved, icon: 'bi-bookmark-check', tone: 'blue', foot: 'Blocked for arrivals today', nav: 'rooms?status=Reserved' })}
        ${UI.kpi({ label: 'Dirty Rooms', value: s.dirty, icon: 'bi-bucket', tone: 'orange', foot: `${s.cleaning} being cleaned now`, nav: 'housekeeping' })}
        ${UI.kpi({ label: 'Maintenance Rooms', value: s.maintenance + s.oos, icon: 'bi-tools', tone: 'red', foot: `${s.oos} out of service`, nav: 'maintenance' })}
        ${UI.kpi({ label: "Today's Check-ins", value: s.arrivals, icon: 'bi-box-arrow-in-right', tone: 'teal', foot: `${s.arrivals - s.arrivalsPending} done · ${s.arrivalsPending} pending`, nav: 'frontdesk' })}
        ${UI.kpi({ label: "Today's Check-outs", value: s.departures, icon: 'bi-box-arrow-right', tone: 'amber', foot: `${s.departures - s.departuresPending} done · ${s.departuresPending} pending`, nav: 'frontdesk?tab=departures' })}
        ${UI.kpi({ label: 'Total Revenue', value: fmt.moneyShort(s.totalRevenue), icon: 'bi-graph-up-arrow', tone: 'gold', foot: 'Live period · all collections', dark: true, nav: 'reports' })}
        ${UI.kpi({ label: "Today's Collection", value: fmt.moneyShort(s.todayCollection), icon: 'bi-cash-stack', tone: 'green', foot: `${DB.payments.filter(p => p.date.slice(0, 10) === T && p.status === 'Success').length} transactions today`, nav: 'payments' })}
        ${UI.kpi({ label: 'Pending Payments', value: fmt.moneyShort(s.pending), icon: 'bi-hourglass-split', tone: 'red', foot: `${s.pendingCount} folios with balance`, nav: 'payments?tab=dues' })}
        ${UI.kpi({ label: 'Monthly Revenue', value: fmt.moneyShort(s.monthRevenue), icon: 'bi-calendar3', tone: 'purple', foot: fmt.month(T.slice(0, 7)) + ' to date', nav: 'reports' })}
        ${UI.kpi({ label: 'Occupancy Rate', value: fmt.pct(s.occupancy), icon: 'bi-pie-chart', tone: 'teal', foot: `<div class="progress flex-1"><span style="width:${s.occupancy}%"></span></div>` })}
        ${UI.kpi({ label: 'Average Daily Rate (ADR)', value: fmt.money(s.adr), icon: 'bi-tag', tone: 'blue', foot: 'Tonight · room revenue / occupied' })}
        ${UI.kpi({ label: 'RevPAR', value: fmt.money(s.revpar), icon: 'bi-bar-chart', tone: 'cyan', foot: 'Revenue per available room' })}
      </div>

      <div class="grid g-2-1 mb-3">
        ${card('Revenue Trend', 'bi-graph-up', `<div class="card-b"><div class="chart-box lg"><canvas id="chRev"></canvas></div></div>`, `<div class="seg" id="revSeg"><button class="active" data-r="12">12 months</button><button data-r="30">30 days</button></div>`)}
        ${card('Room Status Overview', 'bi-door-open', `<div class="card-b"><div class="chart-box sm"><canvas id="chStatus"></canvas></div><div class="mt-2">${statusOrder.map(st => `<div class="stat-row" style="cursor:pointer" data-nav="rooms?status=${encodeURIComponent(st)}"><span class="sr-l"><span class="dot" style="background:${STATUS_COLORS[st]}"></span>${st}</span><span class="sr-v">${counts[st]}</span></div>`).join('')}</div></div>`)}
      </div>

      <div class="grid g-3 mb-3">
        ${card('Occupancy Trend', 'bi-activity', `<div class="card-b"><div class="chart-box sm"><canvas id="chOcc"></canvas></div></div>`, '<span class="ch-sub">Last 14 days + 7-day forecast</span>')}
        ${card('Booking Sources', 'bi-diagram-3', `<div class="card-b"><div class="chart-box sm"><canvas id="chSrc"></canvas></div></div>`, '<span class="ch-sub">Last 30 days</span>')}
        ${card('Quick Actions', 'bi-lightning-charge', `<div class="card-b"><div class="quick-actions" style="grid-template-columns:repeat(3,1fr)">
          ${[['bk-new', 'bi-calendar-plus', 'New Booking', 'teal'], ['bk-walkin', 'bi-person-walking', 'Walk-in', 'gold'], ['dash-checkin', 'bi-box-arrow-in-right', 'Check-in', 'green'], ['dash-checkout', 'bi-box-arrow-right', 'Check-out', 'orange'], ['dash-charge', 'bi-bag-plus', 'Add Service', 'purple'], ['dash-pay', 'bi-cash-coin', 'Payment', 'blue'], ['dash-avail', 'bi-search', 'Availability', 'cyan'], ['dash-hk', 'bi-stars', 'Housekeeping', 'amber'], ['dash-report', 'bi-bar-chart-line', 'Reports', 'navy']].map(q => `<div class="qa" data-act="${q[0]}" style="padding:12px 6px"><div class="qa-ic tone-${q[3]}" style="width:36px;height:36px;font-size:16px"><i class="bi ${q[1]}"></i></div>${t(q[2])}</div>`).join('')}
        </div></div>`)}
      </div>

      <div class="grid g-3 mb-3">
        ${card('Upcoming Check-ins', 'bi-box-arrow-in-right', `<div class="list" style="max-height:380px;overflow:auto">${arrivals.length ? arrivals.slice(0, 12).map(b => bkItem(b, 'in')).join('') : UI.empty('bi-calendar-x', 'No arrivals today or tomorrow')}</div>`, `<a href="#/frontdesk" class="small fw-6">${t('View all')}</a>`)}
        ${card('Upcoming Check-outs', 'bi-box-arrow-right', `<div class="list" style="max-height:380px;overflow:auto">${departures.length ? departures.slice(0, 12).map(b => bkItem(b, 'out')).join('') : UI.empty('bi-calendar-x', 'No departures today or tomorrow')}</div>`, `<a href="#/frontdesk?tab=departures" class="small fw-6">${t('View all')}</a>`)}
        ${card('Recent Transactions', 'bi-wallet2', `<div class="list" style="max-height:380px;overflow:auto">${txns.map(p => { const g = find('guests', p.guestId) || { name: 'Walk-in' }; const meta = C.PAYMENT_METHOD_META[p.method] || {}; return `<div class="list-item clickable" data-pay="${p.id}"><div class="li-ic" style="background:${meta.color}1a;color:${meta.color}"><i class="bi ${meta.icon}"></i></div><div class="li-main"><div class="li-t">${esc(g.name)}</div><div class="li-s">${esc(p.method)} · ${p.type} · ${fmt.rel(p.date)}</div></div><div class="li-r"><div class="fw-7 small ${p.status === 'Failed' ? 'c-red' : (p.type === 'Refund' ? '' : 'c-green')}">${p.type === 'Refund' ? '−' : '+'}${fmt.money(p.amount)}</div><div class="xs muted">${p.status === 'Failed' ? 'Failed' : esc(p.receiptNo)}</div></div></div>`; }).join('')}</div>`, `<a href="#/payments" class="small fw-6">${t('View all')}</a>`)}
      </div>

      <div class="grid g-2-1 mb-3">
        ${card('Recent Bookings', 'bi-journal-bookmark', `<div class="table-wrap"><table class="dt"><thead><tr><th>Booking</th><th>Guest</th><th>Room</th><th>Stay</th><th>Source</th><th class="num">Amount</th><th>Status</th></tr></thead><tbody>${recent.map(b => { const g = Engine.guest(b); return `<tr class="clickable" data-bk="${b.id}"><td class="strong">${b.id}<div class="xs muted">${fmt.rel(b.createdAt)}</div></td><td>${UI.person(g.name, esc(g.nationality), UI.vip(g))}</td><td class="strong">${Engine.roomNumbers(b)}</td><td class="nowrap">${fmt.dateShort(b.checkIn)} → ${fmt.dateShort(b.checkOut)}</td><td><span class="chip">${esc(b.source)}</span></td><td class="num strong">${fmt.money(Engine.calc(b).grandTotal)}</td><td>${UI.badge(b.status)}</td></tr>`; }).join('')}</tbody></table></div>`, `<a href="#/bookings" class="small fw-6">${t('View all')}</a>`)}
        ${card('Live Floor Status', 'bi-grid-3x3-gap', `<div class="card-b">${DB.floors.filter(f => f.number > 0).sort((a, b) => b.number - a.number).map(f => { const rs = DB.rooms.filter(r => r.floorId === f.id); return `<div class="flex items-center gap-2 mb-1"><div class="xs fw-7 muted" style="width:26px">F${f.number}</div><div class="flex wrap" style="gap:3px">${rs.map(r => `<span title="Room ${r.number} · ${r.status}" data-room="${r.id}" style="width:15px;height:15px;border-radius:4px;background:${STATUS_COLORS[r.status]};cursor:pointer;display:inline-block"></span>`).join('')}</div></div>`; }).join('')}
          <div class="legend mt-2">${statusOrder.map(st => `<span><i class="sw" style="background:${STATUS_COLORS[st]}"></i>${st}</span>`).join('')}</div></div>`)}
      </div>`;

    // interactions
    view.addEventListener('click', e => {
      const bk = e.target.closest('[data-bk]'); if (bk && !e.target.closest('[data-act]')) return App.open.booking(bk.dataset.bk);
      const p = e.target.closest('[data-pay]'); if (p) return Docs.receipt(find('payments', p.dataset.pay));
      const r = e.target.closest('[data-room]'); if (r) return App.open.room(r.dataset.room);
    });
    // charts
    drawRevenue(12);
    $$('#revSeg button', view).forEach(b => b.onclick = () => { $$('#revSeg button', view).forEach(x => x.classList.toggle('active', x === b)); drawRevenue(+b.dataset.r); });
    UI.chart($('#chStatus'), { type: 'doughnut', data: { labels: statusOrder, datasets: [{ data: statusOrder.map(st => counts[st]), backgroundColor: statusOrder.map(st => STATUS_COLORS[st]), borderWidth: 2, borderColor: getComputedStyle(document.body).getPropertyValue('--surface') || '#fff' }] }, options: { cutout: '68%', plugins: { legend: { display: false } } } });
    const days = []; for (let i = -13; i <= 7; i++) days.push(DU.add(T, i));
    const occ = days.map(d => +Engine.occupancyOn(d).pct.toFixed(1));
    UI.chart($('#chOcc'), { type: 'line', data: { labels: days.map(d => fmt.dateShort(d)), datasets: [{ label: 'Occupancy %', data: occ, borderColor: '#0f9e99', backgroundColor: 'rgba(15,158,153,.12)', fill: true, tension: .35, pointRadius: days.map(d => d === T ? 5 : 2), pointBackgroundColor: days.map(d => d > T ? '#c39a45' : '#0f9e99'), segment: { borderDash: ctx => ctx.p0DataIndex >= 13 ? [5, 4] : undefined, borderColor: ctx => ctx.p0DataIndex >= 13 ? '#c39a45' : '#0f9e99' } }] }, options: { plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' } }, x: { ticks: { maxTicksLimit: 7 } } } } });
    const since = DU.add(T, -30);
    const src = groupBy(DB.bookings.filter(b => b.bookingDate >= since && b.status !== 'Cancelled'), 'source');
    const srcKeys = C.SOURCES.filter(k => src[k]).sort((a, b) => src[b].length - src[a].length);
    UI.chart($('#chSrc'), { type: 'doughnut', data: { labels: srcKeys, datasets: [{ data: srcKeys.map(k => src[k].length), backgroundColor: UI.colors, borderWidth: 2, borderColor: getComputedStyle(document.body).getPropertyValue('--surface') || '#fff' }] }, options: { cutout: '58%', plugins: { legend: { position: 'right', labels: { boxWidth: 8, font: { size: 11 } } } } } });
  }

  function drawRevenue(range) {
    const cv = $('#chRev'); if (!cv) return;
    const old = Chart.getChart ? Chart.getChart(cv) : null; if (old) old.destroy();
    if (range === 12) {
      const m = Engine.revenueByMonth(12);
      UI.chart(cv, { type: 'bar', data: { labels: m.map(x => fmt.monthShort(x.ym)), datasets: [{ label: 'Rooms', data: m.map(x => x.rooms), backgroundColor: '#102a4c', borderRadius: 4, stack: 's' }, { label: 'Food & Beverage', data: m.map(x => x.fnb), backgroundColor: '#0f9e99', borderRadius: 4, stack: 's' }, { label: 'Services', data: m.map(x => x.services), backgroundColor: '#c39a45', borderRadius: 4, stack: 's' }] }, options: { plugins: { tooltip: { callbacks: { label: c => c.dataset.label + ': ' + fmt.money(c.raw), footer: items => 'Total: ' + fmt.money(items.reduce((s, i) => s + i.raw, 0)) } } }, scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: UI.moneyTick } } } } });
    } else {
      const T = DU.today(); const from = DU.add(T, -29);
      const d = Engine.revenueByDay(from, T);
      const keys = Object.keys(d);
      UI.chart(cv, { type: 'line', data: { labels: keys.map(k => fmt.dateShort(k)), datasets: [{ label: 'Daily collection', data: keys.map(k => d[k]), borderColor: '#102a4c', backgroundColor: 'rgba(16,42,76,.08)', fill: true, tension: .3, pointRadius: 2 }] }, options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => fmt.money(c.raw) } } }, scales: { y: { ticks: { callback: UI.moneyTick } }, x: { ticks: { maxTicksLimit: 10 } } } } });
    }
  }

  App.register('dashboard', { title: 'Dashboard', sub: 'Live property overview', render });
  App.on('dash-ci', el => App.open.checkin(el.dataset.id));
  App.on('dash-co', el => App.open.checkout(el.dataset.id));
  App.on('dash-guide', () => App.presentationGuide());
  App.on('dash-checkin', () => App.go('checkin'));
  App.on('dash-checkout', () => App.go('checkout'));
  App.on('dash-charge', () => Charges.open({ onDone: () => App.refresh() }));
  App.on('dash-pay', () => Pay.open({ onDone: () => App.refresh() }));
  App.on('dash-avail', () => App.go('rooms', { tab: 'availability' }));
  App.on('dash-hk', () => App.go('housekeeping'));
  App.on('dash-report', () => App.go('reports'));
})();
