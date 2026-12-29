/* =====================================================================
   Reports & Analytics — 21 operational and financial reports
   ===================================================================== */
(function () {
  'use strict';
  const st = { key: 'daily-revenue', preset: 'last30', from: null, to: null, category: '' };
  const F = { money: v => fmt.money(v), num: v => fmt.num(v), pct: v => fmt.pct(v), date: v => fmt.date(v), dt: v => fmt.dt(v), text: v => v == null ? '' : String(v) };
  const isFin = p => p.status === 'Success';
  const net = p => p.type === 'Refund' ? -p.amount : p.amount;
  const inR = (d, r) => d && d.slice(0, 10) >= r.from && d.slice(0, 10) <= r.to;
  const FNB = ['Restaurant', 'Room Service', 'Minibar'];

  function presets() {
    const T = DU.today();
    const ms = DU.monthStart(T);
    const lmEnd = DU.add(ms, -1), lmStart = DU.monthStart(lmEnd);
    return {
      today: ['Today', T, T], yesterday: ['Yesterday', DU.add(T, -1), DU.add(T, -1)], last7: ['Last 7 days', DU.add(T, -6), T],
      mtd: ['This month', ms, T], last30: ['Last 30 days', DU.add(T, -29), T], lastmonth: ['Last month', lmStart, lmEnd],
      next7: ['Next 7 days', T, DU.add(T, 6)], ytd: ['This year', T.slice(0, 4) + '-01-01', T], custom: ['Custom range', st.from || DU.add(T, -29), st.to || T]
    };
  }
  function range() { const p = presets()[st.preset]; return { from: st.preset === 'custom' ? (st.from || p[1]) : p[1], to: st.preset === 'custom' ? (st.to || p[2]) : p[2], label: p[0] }; }
  function days(r) { const out = []; for (let d = r.from; d <= r.to && out.length < 400; d = DU.add(d, 1)) out.push(d); return out; }
  function split(p) {
    const amt = net(p);
    const b = DB.bookings.find(x => x.id === p.bookingId);
    if (!b) return { rooms: amt, fnb: 0, services: 0 };
    const c = Engine.calc(b); const base = c.subtotal || 1;
    const fb = (b.charges || []).filter(x => FNB.includes(x.category)).reduce((s, x) => s + x.amount, 0);
    const sv = c.chargesTotal - fb;
    return { rooms: amt * (base - fb - sv) / base, fnb: amt * fb / base, services: amt * sv / base };
  }
  /* room nights sold per date (accrual) */
  function nightsMap(r, category) {
    const map = {}; days(r).forEach(d => map[d] = { rooms: 0, rev: 0 });
    DB.bookings.filter(b => ['Checked-in', 'Checked-out'].includes(b.status) || (['Confirmed', 'Pending'].includes(b.status) && b.checkIn > DU.today())).forEach(b => {
      for (let d = b.checkIn; d < b.checkOut; d = DU.add(d, 1)) {
        if (!map[d]) continue;
        b.rooms.forEach(x => { const rm = find('rooms', x.roomId); if (category && rm.category !== category) return; map[d].rooms++; map[d].rev += x.rate; });
      }
    });
    return map;
  }
  const liveNote = r => r.from < (DB.meta.liveStart || r.from) ? `Detailed transaction records start on ${fmt.date(DB.meta.liveStart)}; earlier periods are summarised in the Monthly and Yearly Revenue reports.` : '';

  /* ---------------- Report definitions ---------------- */
  const R = [
    { key: 'daily-revenue', group: 'Revenue', name: 'Daily Revenue', icon: 'bi-calendar-day', run(r) {
      const rows = days(r).map(d => ({ d, n: 0, rooms: 0, fnb: 0, services: 0, refunds: 0 }));
      const idx = Object.fromEntries(rows.map((x, i) => [x.d, i]));
      DB.payments.filter(isFin).forEach(p => { const i = idx[p.date.slice(0, 10)]; if (i == null) return; const s = split(p); const x = rows[i]; x.n++; if (p.type === 'Refund') x.refunds += p.amount; x.rooms += s.rooms; x.fnb += s.fnb; x.services += s.services; });
      DB.orders.filter(o => o.billing === 'Paid' && o.status !== 'Cancelled').forEach(o => { const i = idx[o.date.slice(0, 10)]; if (i == null) return; rows[i].fnb += Engine.orderTotal(o); rows[i].n++; });
      const tot = k => sum(rows, k);
      return {
        note: liveNote(r),
        kpis: [['Net collection', fmt.money(tot('rooms') + tot('fnb') + tot('services'))], ['Room revenue', fmt.money(tot('rooms'))], ['F&B revenue', fmt.money(tot('fnb'))], ['Services', fmt.money(tot('services'))], ['Transactions', fmt.num(tot('n'))]],
        chart: { type: 'bar', data: { labels: rows.map(x => fmt.dateShort(x.d)), datasets: [{ label: 'Rooms', data: rows.map(x => Math.round(x.rooms)), backgroundColor: '#102a4c', stack: 's', borderRadius: 3 }, { label: 'F&B', data: rows.map(x => Math.round(x.fnb)), backgroundColor: '#0f9e99', stack: 's', borderRadius: 3 }, { label: 'Services', data: rows.map(x => Math.round(x.services)), backgroundColor: '#c39a45', stack: 's', borderRadius: 3 }] }, options: { scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: UI.moneyTick } } } } },
        cols: [['Date', 'date'], ['Transactions', 'num'], ['Rooms', 'money'], ['F&B', 'money'], ['Services', 'money'], ['Refunds', 'money'], ['Net Total', 'money']],
        rows: rows.slice().reverse().map(x => [x.d, x.n, x.rooms, x.fnb, x.services, x.refunds, x.rooms + x.fnb + x.services]),
        total: ['Total', tot('n'), tot('rooms'), tot('fnb'), tot('services'), tot('refunds'), tot('rooms') + tot('fnb') + tot('services')]
      };
    } },
    { key: 'monthly-revenue', group: 'Revenue', name: 'Monthly Revenue', icon: 'bi-calendar3', noRange: true, run() {
      const m = Engine.revenueByMonth(12);
      return {
        kpis: [['12-month revenue', fmt.moneyShort(sum(m, 'total'))], ['Best month', fmt.month(m.slice().sort((a, b) => b.total - a.total)[0].ym)], ['Average / month', fmt.moneyShort(sum(m, 'total') / 12)], ['Room share', fmt.pct(sum(m, 'rooms') / sum(m, 'total') * 100)]],
        chart: { type: 'bar', data: { labels: m.map(x => fmt.monthShort(x.ym)), datasets: [{ label: 'Rooms', data: m.map(x => x.rooms), backgroundColor: '#102a4c', stack: 's', borderRadius: 4 }, { label: 'F&B', data: m.map(x => x.fnb), backgroundColor: '#0f9e99', stack: 's', borderRadius: 4 }, { label: 'Services', data: m.map(x => x.services), backgroundColor: '#c39a45', stack: 's', borderRadius: 4 }] }, options: { scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: UI.moneyTick } } } } },
        cols: [['Month', 'text'], ['Rooms', 'money'], ['F&B', 'money'], ['Services', 'money'], ['Total', 'money'], ['Data', 'text']],
        rows: m.slice().reverse().map(x => [fmt.month(x.ym), x.rooms, x.fnb, x.services, x.total, x.archived ? (x.ym === DU.today().slice(0, 7) || DB.revenueArchive.find(a => a.ym === x.ym && a.days < DU.daysInMonth(x.ym)) ? 'Archived + Live' : 'Closed (archived)') : 'Live']),
        total: ['Total', sum(m, 'rooms'), sum(m, 'fnb'), sum(m, 'services'), sum(m, 'total'), '']
      };
    } },
    { key: 'yearly-revenue', group: 'Revenue', name: 'Yearly Revenue', icon: 'bi-calendar-range', noRange: true, run() {
      const T = DU.today(); const arch = HMSData.archive(DB.meta.liveStart);
      const live = Engine.revenueByMonth(13);
      const monthTotal = ym => { const l = live.find(x => x.ym === ym); if (l) return l.total; const a = arch.find(x => x.ym === ym); return a ? a.rooms + a.fnb + a.services : 0; };
      const y = Number(T.slice(0, 4));
      const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
      const cur = months.map(m => (y + '-' + m) <= T.slice(0, 7) ? monthTotal(y + '-' + m) : null);
      const prev = months.map(m => monthTotal((y - 1) + '-' + m));
      const sc = cur.reduce((s, v) => s + (v || 0), 0), sp = prev.reduce((s, v) => s + v, 0);
      const spYtd = prev.slice(0, Number(T.slice(5, 7))).reduce((s, v) => s + v, 0);
      return {
        kpis: [[y + ' YTD', fmt.moneyShort(sc)], [(y - 1) + ' full year', fmt.moneyShort(sp)], [(y - 1) + ' same period', fmt.moneyShort(spYtd)], ['YoY growth', fmt.pct(spYtd ? (sc - spYtd) / spYtd * 100 : 0)]],
        chart: { type: 'line', data: { labels: months.map(m => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1]), datasets: [{ label: String(y), data: cur, borderColor: '#0f9e99', backgroundColor: 'rgba(15,158,153,.12)', fill: true, tension: .35 }, { label: String(y - 1), data: prev, borderColor: '#c39a45', borderDash: [5, 4], tension: .35 }] }, options: { scales: { y: { ticks: { callback: UI.moneyTick } } } } },
        cols: [['Month', 'text'], [String(y - 1), 'money'], [String(y), 'money'], ['Change', 'pct']],
        rows: months.map((m, i) => [['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][i], prev[i], cur[i] == null ? '' : cur[i], cur[i] == null || !prev[i] ? '' : (cur[i] - prev[i]) / prev[i] * 100]),
        total: ['Total', sp, sc, '']
      };
    } },
    { key: 'occupancy', group: 'Rooms & Bookings', name: 'Room Occupancy', icon: 'bi-pie-chart', category: true, run(r) {
      const map = nightsMap(r, st.category);
      const cap = st.category ? DB.rooms.filter(x => x.category === st.category).length : DB.rooms.length;
      const rows = Object.keys(map).map(d => { const x = map[d]; return [d, x.rooms, cap - x.rooms, cap ? x.rooms / cap * 100 : 0, x.rooms ? x.rev / x.rooms : 0, cap ? x.rev / cap : 0, x.rev]; });
      const tn = sum(rows, x => x[1]), trev = sum(rows, x => x[6]);
      return {
        note: liveNote(r),
        kpis: [['Average occupancy', fmt.pct(rows.length ? tn / (cap * rows.length) * 100 : 0)], ['Room nights sold', fmt.num(tn)], ['ADR', fmt.money(tn ? trev / tn : 0)], ['RevPAR', fmt.money(rows.length ? trev / (cap * rows.length) : 0)], ['Room revenue', fmt.moneyShort(trev)]],
        chart: { type: 'line', data: { labels: rows.map(x => fmt.dateShort(x[0])), datasets: [{ label: 'Occupancy %', data: rows.map(x => +x[3].toFixed(1)), borderColor: '#0f9e99', backgroundColor: 'rgba(15,158,153,.12)', fill: true, tension: .3, yAxisID: 'y' }, { label: 'ADR', data: rows.map(x => Math.round(x[4])), borderColor: '#c39a45', tension: .3, yAxisID: 'y1' }] }, options: { scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' } }, y1: { position: 'right', grid: { display: false }, ticks: { callback: UI.moneyTick } } } } },
        cols: [['Date', 'date'], ['Occupied', 'num'], ['Vacant', 'num'], ['Occupancy', 'pct'], ['ADR', 'money'], ['RevPAR', 'money'], ['Room Revenue', 'money']],
        rows: rows.slice().reverse()
      };
    } },
    { key: 'category', group: 'Rooms & Bookings', name: 'Room Category Performance', icon: 'bi-grid-3x2-gap', run(r) {
      const n = days(r).length;
      const rows = DB.categories.map(cat => {
        const map = nightsMap(r, cat.name); const cnt = DB.rooms.filter(x => x.category === cat.name).length;
        const nights = sum(Object.values(map), 'rooms'), rev = sum(Object.values(map), 'rev');
        return [cat.name, cnt, nights, cnt ? nights / (cnt * n) * 100 : 0, nights ? rev / nights : 0, rev];
      });
      const tot = sum(rows, x => x[5]);
      return {
        kpis: [['Top category', rows.slice().sort((a, b) => b[5] - a[5])[0][0]], ['Highest occupancy', rows.slice().sort((a, b) => b[3] - a[3])[0][0]], ['Room revenue', fmt.moneyShort(tot)], ['Categories', rows.length]],
        chart: { type: 'bar', data: { labels: rows.map(x => x[0]), datasets: [{ label: 'Revenue', data: rows.map(x => Math.round(x[5])), backgroundColor: DB.categories.map(c => c.color), borderRadius: 5 }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { ticks: { callback: UI.moneyTick } } } } },
        cols: [['Category', 'text'], ['Rooms', 'num'], ['Room Nights', 'num'], ['Occupancy', 'pct'], ['ADR', 'money'], ['Revenue', 'money'], ['Share', 'pct']],
        rows: rows.map(x => x.concat(tot ? x[5] / tot * 100 : 0)).sort((a, b) => b[5] - a[5]),
        total: ['Total', sum(rows, x => x[1]), sum(rows, x => x[2]), '', '', tot, 100]
      };
    } },
    { key: 'bookings', group: 'Rooms & Bookings', name: 'Booking Report', icon: 'bi-journal-bookmark', run(r) {
      const bs = DB.bookings.filter(b => inR(b.bookingDate, r));
      const by = groupBy(bs, 'source'); const val = sum(bs, b => Engine.calc(b).grandTotal);
      const lead = bs.length ? sum(bs, b => Math.max(0, DU.diff(b.bookingDate, b.checkIn))) / bs.length : 0;
      return {
        kpis: [['Bookings', fmt.num(bs.length)], ['Booking value', fmt.moneyShort(val)], ['Avg. lead time', lead.toFixed(1) + ' days'], ['Avg. stay', (bs.length ? sum(bs, b => Engine.nights(b)) / bs.length : 0).toFixed(1) + ' nights'], ['Top source', Object.keys(by).sort((a, b) => by[b].length - by[a].length)[0] || '—']],
        chart: { type: 'doughnut', data: { labels: Object.keys(by), datasets: [{ data: Object.values(by).map(x => x.length), backgroundColor: UI.colors }] }, options: { cutout: '60%', plugins: { legend: { position: 'right' } } } },
        cols: [['Booking', 'text'], ['Booked', 'date'], ['Guest', 'text'], ['Room(s)', 'text'], ['Check-in', 'date'], ['Nights', 'num'], ['Source', 'text'], ['Amount', 'money'], ['Status', 'text']],
        rows: bs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(b => [b.id, b.bookingDate, Engine.guest(b).name, Engine.roomNumbers(b), b.checkIn, Engine.nights(b), b.source, Engine.calc(b).grandTotal, b.status]),
        link: 0
      };
    } },
    { key: 'cancellations', group: 'Rooms & Bookings', name: 'Cancellation Report', icon: 'bi-x-octagon', run(r) {
      const bs = DB.bookings.filter(b => ['Cancelled', 'No-show'].includes(b.status) && inR(b.cancelledAt, r));
      const made = DB.bookings.filter(b => inR(b.bookingDate, r)).length;
      const lost = sum(bs, b => b.rooms.reduce((s, x) => s + x.rate, 0) * Engine.nights(b));
      const reasons = groupBy(bs, 'cancelReason');
      return {
        kpis: [['Cancellations', fmt.num(bs.filter(b => b.status === 'Cancelled').length)], ['No-shows', fmt.num(bs.filter(b => b.status === 'No-show').length)], ['Cancellation rate', fmt.pct(made ? bs.length / made * 100 : 0)], ['Lost room revenue', fmt.money(lost)], ['Fees retained', fmt.money(sum(bs, 'cancellationFee'))]],
        chart: { type: 'bar', data: { labels: Object.keys(reasons), datasets: [{ label: 'Bookings', data: Object.values(reasons).map(x => x.length), backgroundColor: '#dc2626', borderRadius: 5 }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } },
        cols: [['Booking', 'text'], ['Status', 'text'], ['Cancelled on', 'dt'], ['Guest', 'text'], ['Stay', 'text'], ['Source', 'text'], ['Reason', 'text'], ['Fee', 'money'], ['Refunded', 'money']],
        rows: bs.map(b => [b.id, b.status, b.cancelledAt, Engine.guest(b).name, fmt.date(b.checkIn) + ' → ' + fmt.date(b.checkOut), b.source, b.cancelReason, b.cancellationFee, Engine.calc(b).refunded]), link: 0
      };
    } },
    { key: 'checkins', group: 'Rooms & Bookings', name: 'Check-in Report', icon: 'bi-box-arrow-in-right', run(r) {
      const bs = DB.bookings.filter(b => inR(b.checkedInAt, r));
      const byDay = groupBy(bs, b => b.checkedInAt.slice(0, 10));
      return {
        kpis: [['Check-ins', fmt.num(bs.length)], ['Rooms', fmt.num(sum(bs, b => b.rooms.length))], ['Guests', fmt.num(sum(bs, b => b.adults + b.children))], ['ID verified', fmt.pct(bs.length ? bs.filter(b => b.idVerified).length / bs.length * 100 : 0)], ['Walk-ins', fmt.num(bs.filter(b => b.source === 'Walk-in').length)]],
        chart: { type: 'bar', data: { labels: days(r).map(d => fmt.dateShort(d)), datasets: [{ label: 'Check-ins', data: days(r).map(d => (byDay[d] || []).length), backgroundColor: '#0f9e99', borderRadius: 4 }] }, options: { plugins: { legend: { display: false } } } },
        cols: [['Booking', 'text'], ['Checked in', 'dt'], ['Guest', 'text'], ['Nationality', 'text'], ['Room(s)', 'text'], ['Guests', 'num'], ['Source', 'text'], ['ID', 'text'], ['Staff', 'text']],
        rows: bs.sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt)).map(b => { const g = Engine.guest(b); return [b.id, b.checkedInAt, g.name, g.nationality, Engine.roomNumbers(b), b.adults + b.children, b.source, b.idVerified ? b.idType + ' ✓' : 'Pending', (find('employees', b.staffId) || {}).name || '']; }), link: 0
      };
    } },
    { key: 'checkouts', group: 'Rooms & Bookings', name: 'Check-out Report', icon: 'bi-box-arrow-right', run(r) {
      const bs = DB.bookings.filter(b => b.status === 'Checked-out' && inR(b.checkedOutAt, r));
      const cs = bs.map(b => Engine.calc(b));
      return {
        kpis: [['Check-outs', fmt.num(bs.length)], ['Invoiced', fmt.moneyShort(sum(cs, 'grandTotal'))], ['Collected', fmt.moneyShort(sum(cs, 'paid'))], ['Left with balance', fmt.num(cs.filter(c => c.due > 0).length)], ['Avg. stay', (bs.length ? sum(bs, b => Engine.nights(b)) / bs.length : 0).toFixed(1) + ' nights']],
        cols: [['Invoice', 'text'], ['Booking', 'text'], ['Checked out', 'dt'], ['Guest', 'text'], ['Room(s)', 'text'], ['Nights', 'num'], ['Total', 'money'], ['Paid', 'money'], ['Due', 'money']],
        rows: bs.sort((a, b) => b.checkedOutAt.localeCompare(a.checkedOutAt)).map((b, i) => { const c = Engine.calc(b); return [b.invoiceNo, b.id, b.checkedOutAt, Engine.guest(b).name, Engine.roomNumbers(b), c.nights, c.grandTotal, c.paid, Math.max(0, c.due)]; }), link: 1,
        total: ['Total', '', '', '', '', sum(cs, 'nights'), sum(cs, 'grandTotal'), sum(cs, 'paid'), sum(cs, c => Math.max(0, c.due))]
      };
    } },
    { key: 'guests', group: 'Guests', name: 'Guest Report', icon: 'bi-people', run(r) {
      const bs = DB.bookings.filter(b => ['Checked-in', 'Checked-out'].includes(b.status) && b.checkIn <= r.to && b.checkOut > r.from);
      const by = groupBy(bs, 'guestId');
      const rows = Object.keys(by).map(gid => { const g = find('guests', gid); const list = by[gid]; return [g.id, g.name, g.nationality, g.type, list.length, sum(list, b => Engine.nights(b)), sum(list, b => Engine.calc(b).paid), g.vip ? 'VIP' : '']; });
      const nat = groupBy(rows, x => x[2] === 'Bangladeshi' ? 'Bangladeshi' : x[2]);
      return {
        kpis: [['Unique guests', fmt.num(rows.length)], ['Foreign guests', fmt.num(rows.filter(x => x[2] !== 'Bangladeshi').length)], ['Corporate', fmt.num(rows.filter(x => x[3] === 'Corporate').length)], ['VIP guests', fmt.num(rows.filter(x => x[7]).length)], ['Guest nights', fmt.num(sum(rows, x => x[5]))]],
        chart: { type: 'doughnut', data: { labels: Object.keys(nat), datasets: [{ data: Object.values(nat).map(x => x.length), backgroundColor: UI.colors }] }, options: { cutout: '60%', plugins: { legend: { position: 'right' } } } },
        cols: [['Guest ID', 'text'], ['Name', 'text'], ['Nationality', 'text'], ['Type', 'text'], ['Stays', 'num'], ['Nights', 'num'], ['Spend', 'money'], ['VIP', 'text']],
        rows: rows.sort((a, b) => b[6] - a[6]), linkGuest: 0
      };
    } },
    { key: 'repeat', group: 'Guests', name: 'Repeat Guest Report', icon: 'bi-arrow-repeat', noRange: true, run() {
      const rows = DB.guests.map(g => ({ g, s: Engine.guestStats(g.id) })).filter(x => x.s.stays > 1).map(x => [x.g.id, x.g.name, x.g.phone, x.g.type, x.s.stays, x.s.nights, x.s.lastVisit, x.s.spend, x.g.vip ? 'VIP' : '']);
      const total = DB.guests.filter(g => Engine.guestStats(g.id).stays > 0).length;
      return {
        kpis: [['Repeat guests', fmt.num(rows.length)], ['Repeat rate', fmt.pct(total ? rows.length / total * 100 : 0)], ['Repeat revenue', fmt.moneyShort(sum(rows, x => x[7]))], ['Avg. stays', (rows.length ? sum(rows, x => x[4]) / rows.length : 0).toFixed(1)]],
        cols: [['Guest ID', 'text'], ['Name', 'text'], ['Phone', 'text'], ['Type', 'text'], ['Stays', 'num'], ['Nights', 'num'], ['Last visit', 'date'], ['Lifetime spend', 'money'], ['VIP', 'text']],
        rows: rows.sort((a, b) => b[4] - a[4] || b[7] - a[7]), linkGuest: 0
      };
    } },
    { key: 'payments', group: 'Finance', name: 'Payment Report', icon: 'bi-wallet2', run(r) {
      const ps = DB.payments.filter(p => inR(p.date, r));
      const ok = ps.filter(isFin); const by = groupBy(ok.filter(p => p.type !== 'Refund'), 'method');
      return {
        kpis: [['Received', fmt.moneyShort(sum(ok.filter(p => p.type !== 'Refund'), 'amount'))], ['Refunds', fmt.money(sum(ok.filter(p => p.type === 'Refund'), 'amount'))], ['Net', fmt.moneyShort(sum(ok, net))], ['Transactions', fmt.num(ps.length)], ['Failed', fmt.num(ps.filter(p => p.status === 'Failed').length)]],
        chart: { type: 'doughnut', data: { labels: Object.keys(by), datasets: [{ data: Object.values(by).map(x => sum(x, 'amount')), backgroundColor: Object.keys(by).map(k => C.PAYMENT_METHOD_META[k].color) }] }, options: { cutout: '58%', plugins: { legend: { position: 'right' }, tooltip: { callbacks: { label: c => c.label + ': ' + fmt.money(c.raw) } } } } },
        cols: [['Date', 'dt'], ['Receipt', 'text'], ['Txn ID', 'text'], ['Guest', 'text'], ['Booking', 'text'], ['Method', 'text'], ['Type', 'text'], ['Reference', 'text'], ['Amount', 'money'], ['Status', 'text']],
        rows: ps.sort((a, b) => b.date.localeCompare(a.date)).map(p => [p.date, p.receiptNo, p.id, (find('guests', p.guestId) || {}).name || '', p.bookingId || '', p.method, p.type, p.reference, p.type === 'Refund' ? -p.amount : p.amount, p.status]), link: 4
      };
    } },
    { key: 'dues', group: 'Finance', name: 'Due Collection Report', icon: 'bi-hourglass-split', run(r) {
      const open = DB.bookings.filter(b => ['Checked-in', 'Checked-out'].includes(b.status)).map(b => ({ b, c: Engine.calc(b) })).filter(x => x.c.due > 0);
      const collected = DB.payments.filter(p => isFin(p) && inR(p.date, r) && p.type === 'Due Collection');
      return {
        kpis: [['Outstanding (now)', fmt.money(sum(open, x => x.c.due))], ['Folios with dues', fmt.num(open.length)], ['Checked-out dues', fmt.money(sum(open.filter(x => x.b.status === 'Checked-out'), x => x.c.due))], ['Collected in period', fmt.money(sum(collected, 'amount'))]],
        cols: [['Booking', 'text'], ['Guest', 'text'], ['Company', 'text'], ['Room(s)', 'text'], ['Status', 'text'], ['Check-out', 'date'], ['Folio', 'money'], ['Paid', 'money'], ['Due', 'money'], ['Age (days)', 'num']],
        rows: open.sort((a, b) => b.c.due - a.c.due).map(x => { const g = Engine.guest(x.b); return [x.b.id, g.name, g.company || '', Engine.roomNumbers(x.b), x.b.status, x.b.checkOut, x.c.grandTotal, x.c.paid, x.c.due, Math.max(0, DU.diff(x.b.checkOut, DU.today()))]; }), link: 0,
        total: ['Total', '', '', '', '', '', sum(open, x => x.c.grandTotal), sum(open, x => x.c.paid), sum(open, x => x.c.due), '']
      };
    } },
    { key: 'discounts', group: 'Finance', name: 'Discount Report', icon: 'bi-ticket-perforated', run(r) {
      const bs = DB.bookings.filter(b => (b.discount || b.adjustment) && inR(b.checkIn, r) && !['Cancelled', 'No-show'].includes(b.status)).map(b => ({ b, c: Engine.calc(b) }));
      const by = groupBy(bs.filter(x => x.b.discount), x => x.b.discount.code);
      return {
        kpis: [['Discounted bookings', fmt.num(bs.length)], ['Total discount', fmt.money(sum(bs, x => x.c.discount + x.c.adjustment))], ['Avg. discount', fmt.money(bs.length ? sum(bs, x => x.c.discount + x.c.adjustment) / bs.length : 0)], ['Codes used', Object.keys(by).length]],
        chart: { type: 'bar', data: { labels: Object.keys(by), datasets: [{ label: 'Discount given', data: Object.values(by).map(l => sum(l, x => x.c.discount)), backgroundColor: '#16a34a', borderRadius: 5 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: UI.moneyTick } } } } },
        cols: [['Booking', 'text'], ['Check-in', 'date'], ['Guest', 'text'], ['Code', 'text'], ['Offer', 'text'], ['Sub-total', 'money'], ['Discount', 'money'], ['Adjustment', 'money'], ['Net', 'money']],
        rows: bs.map(x => [x.b.id, x.b.checkIn, Engine.guest(x.b).name, x.b.discount ? x.b.discount.code : 'Manual', x.b.discount ? x.b.discount.name : (x.b.adjustmentReason || 'Manual adjustment'), x.c.subtotal, x.c.discount, x.c.adjustment, x.c.taxable]), link: 0,
        total: ['Total', '', '', '', '', sum(bs, x => x.c.subtotal), sum(bs, x => x.c.discount), sum(bs, x => x.c.adjustment), sum(bs, x => x.c.taxable)]
      };
    } },
    { key: 'vat', group: 'Finance', name: 'VAT Report', icon: 'bi-bank', run(r) {
      const bs = DB.bookings.filter(b => b.status === 'Checked-out' && inR(b.checkedOutAt, r)).map(b => ({ b, c: Engine.calc(b) }));
      return {
        note: `VAT @ ${DB.settings.vatRate}% on (net + service charge + SD). BIN ${DB.settings.hotel.bin}. Figures are indicative for demonstration (Mushak-9.1 style summary).`,
        kpis: [['Taxable value', fmt.moneyShort(sum(bs, x => x.c.taxable + x.c.serviceCharge + x.c.sd))], ['VAT collected', fmt.money(sum(bs, x => x.c.vat))], ['Supplementary duty', fmt.money(sum(bs, x => x.c.sd))], ['Invoices', fmt.num(bs.length)]],
        cols: [['Invoice', 'text'], ['Date', 'dt'], ['Guest', 'text'], ['Net', 'money'], ['Service Charge', 'money'], ['SD', 'money'], ['VAT', 'money'], ['Invoice Total', 'money']],
        rows: bs.sort((a, b) => b.b.checkedOutAt.localeCompare(a.b.checkedOutAt)).map(x => [x.b.invoiceNo, x.b.checkedOutAt, Engine.guest(x.b).name, x.c.taxable, x.c.serviceCharge, x.c.sd, x.c.vat, x.c.grandTotal]),
        total: ['Total', '', '', sum(bs, x => x.c.taxable), sum(bs, x => x.c.serviceCharge), sum(bs, x => x.c.sd), sum(bs, x => x.c.vat), sum(bs, x => x.c.grandTotal)]
      };
    } },
    { key: 'service-charge', group: 'Finance', name: 'Service Charge Report', icon: 'bi-percent', run(r) {
      const bs = DB.bookings.filter(b => b.status === 'Checked-out' && inR(b.checkedOutAt, r)).map(b => ({ b, c: Engine.calc(b) }));
      const byDay = groupBy(bs, x => x.b.checkedOutAt.slice(0, 10));
      const total = sum(bs, x => x.c.serviceCharge);
      const staff = DB.employees.filter(e => e.status === 'Active').length;
      return {
        note: 'Distribution shown as a demonstration: 70% staff pool shared equally among active employees, 30% retained for breakage & welfare fund.',
        kpis: [['Service charge', fmt.money(total)], ['Staff pool (70%)', fmt.money(total * 0.7)], ['Per employee', fmt.money(staff ? total * 0.7 / staff : 0)], ['Welfare fund (30%)', fmt.money(total * 0.3)]],
        chart: { type: 'bar', data: { labels: days(r).map(d => fmt.dateShort(d)), datasets: [{ label: 'Service charge', data: days(r).map(d => sum(byDay[d] || [], x => x.c.serviceCharge)), backgroundColor: '#c39a45', borderRadius: 4 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: UI.moneyTick } } } } },
        cols: [['Date', 'date'], ['Invoices', 'num'], ['Net Sales', 'money'], ['Service Charge', 'money']],
        rows: days(r).slice().reverse().filter(d => byDay[d]).map(d => [d, byDay[d].length, sum(byDay[d], x => x.c.taxable), sum(byDay[d], x => x.c.serviceCharge)]),
        total: ['Total', bs.length, sum(bs, x => x.c.taxable), total]
      };
    } },
    { key: 'restaurant', group: 'F&B & Services', name: 'Restaurant Sales', icon: 'bi-cup-hot', run(r) {
      const os = DB.orders.filter(o => o.status !== 'Cancelled' && inR(o.date, r));
      const items = {};
      os.forEach(o => o.items.forEach(i => { const m = find('menuItems', i.itemId) || { category: 'Other' }; const k = i.name; items[k] = items[k] || { name: k, cat: m.category, qty: 0, rev: 0 }; items[k].qty += i.qty; items[k].rev += i.qty * i.price; }));
      const byCat = groupBy(Object.values(items), 'cat');
      const rev = sum(os, o => Engine.orderTotal(o));
      return {
        kpis: [['F&B sales', fmt.money(rev)], ['Orders', fmt.num(os.length)], ['Avg. order value', fmt.money(os.length ? rev / os.length : 0)], ['Room service', fmt.num(os.filter(o => o.type === 'Room Service').length) + ' orders'], ['Posted to folio', fmt.money(sum(os.filter(o => /Folio/.test(o.billing)), o => Engine.orderTotal(o)))]],
        chart: { type: 'doughnut', data: { labels: Object.keys(byCat), datasets: [{ data: Object.values(byCat).map(l => sum(l, 'rev')), backgroundColor: Object.keys(byCat).map(c => (DB.menuCategories.find(x => x.name === c) || {}).color || '#64748b') }] }, options: { cutout: '58%', plugins: { legend: { position: 'right' }, tooltip: { callbacks: { label: c => c.label + ': ' + fmt.money(c.raw) } } } } },
        cols: [['Item', 'text'], ['Category', 'text'], ['Qty Sold', 'num'], ['Revenue', 'money'], ['Share', 'pct']],
        rows: Object.values(items).sort((a, b) => b.rev - a.rev).map(x => [x.name, x.cat, x.qty, x.rev, rev ? x.rev / rev * 100 : 0]),
        total: ['Total', '', sum(Object.values(items), 'qty'), rev, 100]
      };
    } },
    { key: 'services', group: 'F&B & Services', name: 'Extra Services Revenue', icon: 'bi-bag-plus', run(r) {
      const ch = []; DB.bookings.forEach(b => (b.charges || []).forEach(c => { if (inR(c.date, r) && !['Restaurant', 'Room Service'].includes(c.category) && !['Cancelled', 'No-show'].includes(b.status)) ch.push({ b, c }); }));
      const byCat = groupBy(ch, x => x.c.category);
      const bySvc = groupBy(ch, x => x.c.description.split(' — ')[0]);
      return {
        kpis: [['Service revenue', fmt.money(sum(ch, x => x.c.amount))], ['Charges posted', fmt.num(ch.length)], ['Top category', Object.keys(byCat).sort((a, b) => sum(byCat[b], x => x.c.amount) - sum(byCat[a], x => x.c.amount))[0] || '—'], ['Guests served', fmt.num(new Set(ch.map(x => x.b.guestId)).size)]],
        chart: { type: 'bar', data: { labels: Object.keys(byCat), datasets: [{ label: 'Revenue', data: Object.values(byCat).map(l => sum(l, x => x.c.amount)), backgroundColor: UI.colors, borderRadius: 5 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: UI.moneyTick } } } } },
        cols: [['Service', 'text'], ['Category', 'text'], ['Times Used', 'num'], ['Quantity', 'num'], ['Revenue', 'money']],
        rows: Object.keys(bySvc).map(k => [k, bySvc[k][0].c.category, bySvc[k].length, sum(bySvc[k], x => x.c.qty), sum(bySvc[k], x => x.c.amount)]).sort((a, b) => b[4] - a[4]),
        total: ['Total', '', ch.length, sum(ch, x => x.c.qty), sum(ch, x => x.c.amount)]
      };
    } },
    { key: 'housekeeping', group: 'Operations', name: 'Housekeeping Report', icon: 'bi-stars', run(r) {
      const ts = DB.hkTasks.filter(t => inR(t.createdAt, r));
      const done = ts.filter(t => t.completedAt);
      const mins = t => { const a = t.startedAt || t.createdAt, b = t.completedAt; return (DU.diff(a.slice(0, 10), b.slice(0, 10)) * 1440) + (Number(b.slice(11, 13)) * 60 + Number(b.slice(14, 16))) - (Number(a.slice(11, 13)) * 60 + Number(a.slice(14, 16))); };
      const byStaff = groupBy(ts.filter(t => t.assignedTo), 'assignedTo');
      return {
        kpis: [['Tasks', fmt.num(ts.length)], ['Completed', fmt.num(done.length)], ['Open now', fmt.num(DB.hkTasks.filter(t => !['Clean', 'Inspected'].includes(t.status)).length)], ['Avg. cleaning time', (done.length ? Math.round(sum(done, mins) / done.length) : 0) + ' min'], ['Inspected', fmt.num(ts.filter(t => t.status === 'Inspected').length)]],
        chart: { type: 'bar', data: { labels: Object.keys(byStaff).map(id => (find('employees', id) || {}).name || id), datasets: [{ label: 'Completed', data: Object.values(byStaff).map(l => l.filter(t => t.completedAt).length), backgroundColor: '#16a34a', borderRadius: 4 }, { label: 'Open', data: Object.values(byStaff).map(l => l.filter(t => !t.completedAt).length), backgroundColor: '#ea7a12', borderRadius: 4 }] }, options: { scales: { x: { stacked: true }, y: { stacked: true } } } },
        cols: [['Task', 'text'], ['Created', 'dt'], ['Room', 'text'], ['Type', 'text'], ['Priority', 'text'], ['Assigned to', 'text'], ['Status', 'text'], ['Duration (min)', 'num']],
        rows: ts.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(t => [t.id, t.createdAt, (find('rooms', t.roomId) || {}).number, t.type, t.priority, (find('employees', t.assignedTo) || {}).name || 'Unassigned', t.status, t.completedAt ? mins(t) : ''])
      };
    } },
    { key: 'inventory', group: 'Operations', name: 'Inventory Report', icon: 'bi-box-seam', run(r) {
      const mv = DB.stockMoves.filter(m => inR(m.date, r));
      const rows = DB.inventory.map(i => { const ms = mv.filter(m => m.itemId === i.id); const inQ = sum(ms.filter(m => m.type === 'In'), 'qty'), outQ = sum(ms.filter(m => m.type === 'Out'), 'qty'), adj = sum(ms.filter(m => m.type === 'Adjustment'), 'qty'); return [i.sku, i.name, i.category, inQ, outQ, adj, i.qty, i.reorderLevel, i.qty * i.purchasePrice, i.qty <= 0 ? 'Out of Stock' : (i.qty <= i.reorderLevel ? 'Low Stock' : 'In Stock')]; });
      const byCat = groupBy(rows, x => x[2]);
      return {
        kpis: [['Stock value', fmt.moneyShort(sum(rows, x => x[8]))], ['Items', fmt.num(rows.length)], ['Low / out of stock', fmt.num(rows.filter(x => x[9] !== 'In Stock').length)], ['Units issued', fmt.num(sum(rows, x => x[4]))], ['Units received', fmt.num(sum(rows, x => x[3]))]],
        chart: { type: 'bar', data: { labels: Object.keys(byCat), datasets: [{ label: 'Stock value', data: Object.values(byCat).map(l => sum(l, x => x[8])), backgroundColor: '#102a4c', borderRadius: 5 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: UI.moneyTick } } } } },
        cols: [['SKU', 'text'], ['Item', 'text'], ['Category', 'text'], ['In', 'num'], ['Out', 'num'], ['Adjust', 'num'], ['Closing Qty', 'num'], ['Reorder', 'num'], ['Value', 'money'], ['Status', 'text']],
        rows, total: ['Total', '', '', sum(rows, x => x[3]), sum(rows, x => x[4]), sum(rows, x => x[5]), '', '', sum(rows, x => x[8]), '']
      };
    } },
    { key: 'staff', group: 'Operations', name: 'Staff Performance', icon: 'bi-person-badge', run(r) {
      const rows = DB.employees.map(e => {
        const bks = DB.bookings.filter(b => b.staffId === e.id && inR(b.bookingDate, r)).length;
        const cis = DB.bookings.filter(b => b.staffId === e.id && inR(b.checkedInAt, r)).length;
        const col = sum(DB.payments.filter(p => isFin(p) && p.staffId === e.id && inR(p.date, r)), net);
        const hk = DB.hkTasks.filter(t => t.assignedTo === e.id && inR(t.completedAt, r)).length;
        const mt = DB.maintenance.filter(m => m.technicianId === e.id && inR(m.completedAt, r)).length;
        return [e.id, e.name, e.department, e.designation, bks, cis, col, hk, mt, Number(e.rating)];
      });
      const act = rows.filter(x => x[4] + x[5] + x[7] + x[8] > 0 || x[6] > 0);
      return {
        kpis: [['Active staff', fmt.num(DB.employees.filter(e => e.status === 'Active').length)], ['Bookings handled', fmt.num(sum(rows, x => x[4]))], ['Collections by staff', fmt.moneyShort(sum(rows, x => x[6]))], ['HK tasks done', fmt.num(sum(rows, x => x[7]))], ['Avg. rating', (sum(rows, x => x[9]) / rows.length).toFixed(2) + ' / 5']],
        chart: { type: 'bar', data: { labels: act.map(x => x[1].split(' ')[0]), datasets: [{ label: 'Bookings', data: act.map(x => x[4]), backgroundColor: '#102a4c', borderRadius: 4 }, { label: 'HK tasks', data: act.map(x => x[7]), backgroundColor: '#0f9e99', borderRadius: 4 }, { label: 'Maintenance jobs', data: act.map(x => x[8]), backgroundColor: '#c39a45', borderRadius: 4 }] } },
        cols: [['ID', 'text'], ['Name', 'text'], ['Department', 'text'], ['Designation', 'text'], ['Bookings', 'num'], ['Check-ins', 'num'], ['Collections', 'money'], ['HK Tasks', 'num'], ['Maint. Jobs', 'num'], ['Rating', 'text']],
        rows: rows.sort((a, b) => b[6] - a[6] || b[7] - a[7])
      };
    } }
  ];

  /* ---------------- Rendering ---------------- */
  function render(view, params) {
    if (params.r && R.find(x => x.key === params.r)) st.key = params.r;
    const groups = groupBy(R, 'group');
    view.innerHTML = `
      <div class="page-head"><div><h1>Reports &amp; Analytics</h1><div class="ph-sub">${R.length} operational, guest and financial reports · live data with date-range filters, CSV export and print</div></div>
        <div class="ph-actions"><button class="btn btn-outline" id="rpCsv"><i class="bi bi-filetype-csv"></i>Export CSV</button><button class="btn btn-outline" id="rpXls"><i class="bi bi-file-earmark-excel"></i>Excel</button><button class="btn btn-primary" id="rpPrint"><i class="bi bi-printer"></i>Print Report</button></div></div>
      <div class="settings-layout">
        <div class="card settings-nav report-nav">${Object.keys(groups).map(g => `<div class="rn-group">${esc(g)}</div>${groups[g].map(x => `<div class="sn-item ${x.key === st.key ? 'active' : ''}" data-rk="${x.key}"><i class="bi ${x.icon}"></i>${esc(x.name)}</div>`).join('')}`).join('')}</div>
        <div id="rpMain"></div>
      </div>`;
    $$('[data-rk]', view).forEach(el => el.onclick = () => { st.key = el.dataset.rk; $$('[data-rk]', view).forEach(x => x.classList.toggle('active', x === el)); history.replaceState(null, '', '#/reports?r=' + st.key); draw(); });
    let current = null;
    const draw = () => {
      const def = R.find(x => x.key === st.key);
      const r = range();
      let res;
      try { res = def.run(r); } catch (e) { console.error(e); res = { kpis: [], cols: [['Info', 'text']], rows: [['This report could not be generated for the selected filters.']] }; }
      current = { def, r, res };
      const ps = presets();
      const main = $('#rpMain', view);
      main.innerHTML = `
        <div class="card mb-3"><div class="card-h"><h3><i class="bi ${def.icon}"></i>${esc(def.name)}</h3>
          <div class="flex gap-2 wrap items-center">
            ${def.noRange ? '<span class="chip"><i class="bi bi-infinity"></i>Full history</span>' : `<select class="select" id="rpPreset" style="width:auto">${Object.keys(ps).map(k => `<option value="${k}" ${k === st.preset ? 'selected' : ''}>${ps[k][0]}</option>`).join('')}</select>
            <input type="date" class="input" id="rpFrom" value="${r.from}" style="width:auto"><span class="muted">→</span><input type="date" class="input" id="rpTo" value="${r.to}" style="width:auto">`}
            ${def.category ? `<select class="select" id="rpCat" style="width:auto"><option value="">All categories</option>${DB.categories.map(c => `<option ${c.name === st.category ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : ''}
          </div></div>
          <div class="card-b">
            ${res.note ? `<div class="alert alert-info small mb-3"><i class="bi bi-info-circle"></i><span>${esc(res.note)}</span></div>` : ''}
            <div class="mini-stats mb-3">${(res.kpis || []).map(k => `<div class="mini-stat"><div class="l">${esc(k[0])}</div><div class="v" style="font-size:17px">${esc(k[1])}</div></div>`).join('')}</div>
            ${res.chart ? '<div class="chart-box"><canvas id="rpChart"></canvas></div>' : ''}
          </div></div>
        <div class="card" id="rpTable"></div>`;
      if (res.chart) UI.chart($('#rpChart', main), res.chart);
      const cols = res.cols.map(([label, f], i) => ({
        key: String(i), label, cls: ['money', 'num', 'pct'].includes(f) ? 'num' : '', sort: row => row[i],
        render: row => { const v = row[i]; if (v === '' || v == null) return '<span class="muted">—</span>'; const txt = esc(F[f](v)); if (i === res.link && v) return `<a href="#" data-bk="${esc(v)}" class="fw-6">${txt}</a>`; if (i === res.linkGuest && v) return `<a href="#" data-g="${esc(v)}" class="fw-6">${txt}</a>`; if (label === 'Status' || label === 'Type' && f === 'text' && TONES.includes(v)) return UI.badge(v); return f === 'money' && v < 0 ? `<span class="c-red">${txt}</span>` : txt; },
        csv: row => (f === 'money' || f === 'num' || f === 'pct') && typeof row[i] === 'number' ? Math.round(row[i] * 100) / 100 : (f === 'date' || f === 'dt' ? F[f](row[i]) : row[i])
      }));
      UI.table($('#rpTable', main), {
        columns: cols, data: res.rows, pageSize: 15, exportName: def.key + '_report', searchPlaceholder: 'Search in report...',
        search: row => row.join(' '),
        footer: res.total ? () => `<tr>${res.total.map((v, i) => `<td class="${cols[i].cls}">${v === '' || v == null ? '' : esc(typeof v === 'number' ? F[res.cols[i][1]](v) : v)}</td>`).join('')}</tr>` : null
      });
      main.addEventListener('click', e => { const b = e.target.closest('[data-bk]'); if (b) { e.preventDefault(); const bk = DB.bookings.find(x => x.id === b.dataset.bk || x.invoiceNo === b.dataset.bk); if (bk) App.open.booking(bk.id); } const g = e.target.closest('[data-g]'); if (g) { e.preventDefault(); App.open.guest(g.dataset.g); } });
      const pre = $('#rpPreset', main);
      if (pre) {
        pre.onchange = () => { st.preset = pre.value; draw(); };
        const custom = () => { st.preset = 'custom'; st.from = $('#rpFrom', main).value; st.to = $('#rpTo', main).value; if (st.to < st.from) st.to = st.from; draw(); };
        $('#rpFrom', main).onchange = custom; $('#rpTo', main).onchange = custom;
      }
      const cat = $('#rpCat', main); if (cat) cat.onchange = () => { st.category = cat.value; draw(); };
    };
    const TONES = ['Individual', 'Corporate', 'Group', 'Advance', 'Partial', 'Full', 'Due Collection', 'Refund'];
    const exportRows = () => { const { def, r, res } = current; const header = res.cols.map(c => c[0]); const rows = res.rows.map(row => row.map((v, i) => { const f = res.cols[i][1]; return (f === 'date' || f === 'dt') && v ? F[f](v) : (typeof v === 'number' ? Math.round(v * 100) / 100 : v); })); if (res.total) rows.push(res.total.map(v => typeof v === 'number' ? Math.round(v * 100) / 100 : v)); return { def, r, header, rows }; };
    $('#rpCsv', view).onclick = () => { const x = exportRows(); UI.downloadCSV(x.def.key + '_report', x.header, x.rows); };
    $('#rpXls', view).onclick = () => {
      const x = exportRows();
      const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><h3>${esc(DB.settings.hotel.name)} — ${esc(x.def.name)}</h3><p>${x.def.noRange ? 'Full history' : fmt.date(x.r.from) + ' to ' + fmt.date(x.r.to)}</p><table border="1"><tr>${x.header.map(h => `<th style="background:#102a4c;color:#fff">${esc(h)}</th>`).join('')}</tr>${x.rows.map(rw => `<tr>${rw.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'application/vnd.ms-excel' })); a.download = `${x.def.key}_report_${DU.today()}.xls`; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 200);
      UI.toast(`${x.rows.length} rows exported to Excel.`, 'success', 'Export complete');
    };
    $('#rpPrint', view).onclick = () => {
      const { def, r, res } = current;
      const x = exportRows();
      const rows = x.rows.slice(0, 400).map(rw => rw.map((v, i) => { const f = (res.cols[i] || [])[1]; return typeof v === 'number' ? (f === 'money' ? fmt.money(v) : f === 'pct' ? fmt.pct(v) : fmt.num(v)) : (v == null ? '' : String(v)); }));
      const summary = `<div style="display:grid;grid-template-columns:repeat(${Math.min(5, (res.kpis || []).length || 1)},1fr);gap:8px">${(res.kpis || []).map(k => `<div style="border:1px solid #dfe5ee;border-radius:8px;padding:8px 10px"><div style="font-size:10px;color:#6b7a90;text-transform:uppercase">${esc(k[0])}</div><div style="font-size:14px;font-weight:800;color:#102a4c">${esc(k[1])}</div></div>`).join('')}</div>`;
      Docs.report(def.name, def.noRange ? 'Full history' : `${fmt.date(r.from)} – ${fmt.date(r.to)} (${r.label})`, x.header, rows, summary);
    };
    draw();
  }

  App.register('reports', { title: 'Reports & Analytics', sub: 'Business intelligence', render });
})();
