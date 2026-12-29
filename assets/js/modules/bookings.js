/* =====================================================================
   Reservations: list · booking wizard · booking details · modify/cancel
   ===================================================================== */
(function () {
  'use strict';
  let tableApi = null;
  const roomOf = id => find('rooms', id);

  /* ======================= LIST PAGE ======================= */
  function render(view, params) {
    const T = DU.today();
    const all = DB.bookings;
    const cnt = s => all.filter(b => b.status === s).length;
    const upcoming = all.filter(b => ['Pending', 'Confirmed'].includes(b.status));
    const tab = params.tab || 'all';
    const monthCancel = all.filter(b => b.status === 'Cancelled' && (b.cancelledAt || '').slice(0, 7) === T.slice(0, 7)).length;
    const newToday = all.filter(b => b.bookingDate === T).length;
    view.innerHTML = `
      <div class="page-head"><div><h1>Reservations</h1><div class="ph-sub">Manage bookings, modifications, cancellations and confirmations</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-nav="calendar"><i class="bi bi-calendar-week"></i>Calendar View</button><button class="btn btn-gold" data-act="bk-walkin"><i class="bi bi-person-walking"></i>Walk-in</button><button class="btn btn-primary" data-act="bk-new"><i class="bi bi-plus-lg"></i>New Booking</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Upcoming Reservations', value: fmt.num(upcoming.length), icon: 'bi-calendar-check', tone: 'blue', foot: `${cnt('Pending')} pending confirmation` })}
        ${UI.kpi({ label: "Today's Arrivals", value: fmt.num(all.filter(b => b.checkIn === T && ['Pending', 'Confirmed', 'Checked-in'].includes(b.status)).length), icon: 'bi-box-arrow-in-right', tone: 'teal', foot: `${all.filter(b => b.checkIn === T && ['Pending', 'Confirmed'].includes(b.status)).length} awaiting check-in`, nav: 'frontdesk' })}
        ${UI.kpi({ label: 'In-house Bookings', value: fmt.num(cnt('Checked-in')), icon: 'bi-house-check', tone: 'green', foot: `${all.filter(b => b.checkOut === T && b.status === 'Checked-in').length} departing today` })}
        ${UI.kpi({ label: 'New Bookings Today', value: fmt.num(newToday), icon: 'bi-stars', tone: 'gold', foot: 'Across all channels' })}
        ${UI.kpi({ label: 'Cancellations (MTD)', value: fmt.num(monthCancel), icon: 'bi-x-octagon', tone: 'red', foot: `${cnt('No-show')} no-shows on record` })}
      </div>
      <div class="card">
        ${UI.tabs([{ key: 'all', label: 'All', count: all.length }, { key: 'upcoming', label: 'Upcoming', count: upcoming.length }, { key: 'arrivals', label: "Today's Arrivals", count: all.filter(b => b.checkIn === T && ['Pending', 'Confirmed'].includes(b.status)).length }, { key: 'inhouse', label: 'In-house', count: cnt('Checked-in') }, { key: 'out', label: 'Checked-out', count: cnt('Checked-out') }, { key: 'cancelled', label: 'Cancelled / No-show', count: cnt('Cancelled') + cnt('No-show') }], tab)}
        <div id="bkTable"></div>
      </div>`;
    const tabTest = {
      all: () => true, upcoming: b => ['Pending', 'Confirmed'].includes(b.status), arrivals: b => b.checkIn === T && ['Pending', 'Confirmed'].includes(b.status),
      inhouse: b => b.status === 'Checked-in', out: b => b.status === 'Checked-out', cancelled: b => ['Cancelled', 'No-show'].includes(b.status)
    };
    let curTab = tab;
    tableApi = UI.table($('#bkTable', view), {
      data: () => DB.bookings.filter(tabTest[curTab]),
      search: b => { const g = Engine.guest(b); return b.id + ' ' + g.name + ' ' + g.phone + ' ' + Engine.roomNumbers(b) + ' ' + b.source + ' ' + (g.company || ''); },
      searchPlaceholder: 'Search booking ID, guest, phone, room...',
      filters: [
        { key: 'status', label: 'All statuses', options: C.BOOKING_STATUSES },
        { key: 'source', label: 'All sources', options: C.SOURCES },
        { key: 'gtype', label: 'Guest type', options: C.GUEST_TYPES, test: (b, v) => Engine.guest(b).type === v },
        { key: 'pay', label: 'Payment', options: ['Paid', 'Partial', 'Unpaid'], test: (b, v) => Engine.calc(b).payStatus === v }
      ],
      defaultSort: { key: 'checkIn', dir: tab === 'out' ? 'desc' : 'desc' },
      exportName: 'reservations', pageSize: 12,
      onRowClick: b => App.open.booking(b.id),
      columns: [
        { key: 'id', label: 'Booking', render: b => `<div class="strong">${b.id}</div><div class="xs muted">Booked ${fmt.date(b.bookingDate)}</div>`, csv: b => b.id },
        { key: 'guest', label: 'Guest', sort: b => Engine.guest(b).name, render: b => { const g = Engine.guest(b); return UI.person(g.name, esc(g.phone), UI.vip(g)); }, csv: b => Engine.guest(b).name },
        { key: 'rooms', label: 'Room(s)', sort: b => Number(roomOf(b.rooms[0].roomId).number), render: b => `<div class="strong">${Engine.roomNumbers(b)}</div><div class="xs muted">${esc(Engine.roomCats(b))}</div>`, csv: b => Engine.roomNumbers(b) },
        { key: 'checkIn', label: 'Stay', render: b => `<div class="nowrap">${fmt.date(b.checkIn)} → ${fmt.date(b.checkOut)}</div><div class="xs muted">${Engine.nights(b)} night(s) · ${b.adults}A${b.children ? ' ' + b.children + 'C' : ''}</div>`, csv: b => fmt.date(b.checkIn) + ' to ' + fmt.date(b.checkOut) },
        { key: 'source', label: 'Source', render: b => `<span class="chip">${esc(b.source)}</span>` },
        { key: 'total', label: 'Total', cls: 'num', sort: b => Engine.calc(b).grandTotal, render: b => `<span class="strong">${fmt.money(Engine.calc(b).grandTotal)}</span>`, csv: b => Engine.calc(b).grandTotal },
        { key: 'due', label: 'Balance', cls: 'num', sort: b => Engine.calc(b).due, render: b => { const c = Engine.calc(b); return c.due > 0 ? `<span class="c-red fw-6">${fmt.money(c.due)}</span>` : `<span class="c-green fw-6">${c.due < 0 ? 'Refund ' + fmt.money(-c.due) : 'Paid'}</span>`; }, csv: b => Engine.calc(b).due },
        { key: 'status', label: 'Status', render: b => UI.badge(b.status) },
        { key: 'act', label: '', sortable: false, csv: false, render: b => `<div class="act-group"><button class="act" data-act="bk-view" data-id="${b.id}" title="View"><i class="bi bi-eye"></i></button>${['Pending', 'Confirmed'].includes(b.status) ? `<button class="act" data-act="bk-edit" data-id="${b.id}" title="Modify"><i class="bi bi-pencil"></i></button>` : ''}<button class="act" data-act="bk-print" data-id="${b.id}" title="Print"><i class="bi bi-printer"></i></button></div>` }
      ]
    });
    UI.bindTabs(view, k => { curTab = k; history.replaceState(null, '', '#/bookings?tab=' + k); tableApi.refresh(); });
  }

  /* ======================= BOOKING WIZARD ======================= */
  function wizard(pre = {}) {
    const T = DU.today();
    const st = {
      step: 1, walkin: !!pre.walkin,
      checkIn: pre.checkIn || T, checkOut: pre.checkOut || DU.add(pre.checkIn || T, pre.walkin ? 1 : 2),
      inTime: pre.walkin ? DU.nowParts().time : DB.settings.checkInTime, outTime: DB.settings.checkOutTime,
      adults: 2, children: 0, category: pre.category || '', selected: pre.roomId ? [pre.roomId] : [], extraBeds: {},
      guestMode: pre.guestId ? 'existing' : 'search', guestId: pre.guestId || null, guestQ: '', ng: { nationality: 'Bangladeshi', type: 'Individual', gender: 'Male' },
      services: [], discount: null, coupon: '', couponMsg: '', manualDisc: 0, source: pre.walkin ? 'Walk-in' : (pre.source || DB.settings.booking.defaultSource || 'Phone'), staffId: 'EMP-003', requests: '', notes: '',
      advance: 0, method: 'Cash', ref: '', advanceTouched: false
    };
    if (pre.roomId) { const r = roomOf(pre.roomId); if (r) { st.adults = Math.min(2, r.adults); } }
    const steps = ['Stay & Rooms', 'Guest Details', 'Extras & Discounts', 'Payment & Confirm'];
    const m = UI.modal({
      title: st.walkin ? 'Walk-in Registration' : 'New Reservation', icon: st.walkin ? 'bi-person-walking' : 'bi-calendar-plus', tone: st.walkin ? 'gold' : 'teal', size: 'xl', dismissible: false,
      sub: st.walkin ? 'Register a walk-in guest and check in immediately' : 'Create a booking in four quick steps',
      body: `<div class="steps" id="wzSteps"></div><div class="grid g-3-2" style="grid-template-columns:minmax(0,1.75fr) minmax(300px,1fr);gap:22px"><div id="wzPane"></div><div><div class="card" style="position:sticky;top:0"><div class="card-h"><h3><i class="bi bi-receipt"></i>Booking Summary</h3><span class="chip" id="wzNights"></span></div><div class="card-b" id="wzSum"></div></div></div></div>`,
      footer: `<div class="mf-left"><button class="btn btn-ghost" data-close>Cancel</button></div><button class="btn btn-outline" id="wzBack"><i class="bi bi-arrow-left"></i>Back</button><button class="btn btn-primary" id="wzNext">Next<i class="bi bi-arrow-right"></i></button>`
    });
    const pane = $('#wzPane', m.body);
    const guestObj = () => st.guestId ? find('guests', st.guestId) : (st.guestMode === 'new' ? Object.assign({ vip: false }, st.ng) : null);
    const nights = () => Math.max(1, DU.diff(st.checkIn, st.checkOut));
    const extraGuest = () => {
      if (!st.selected.length) return 0;
      const rs = st.selected.map(roomOf);
      const cap = rs.reduce((s, r) => s + r.adults, 0);
      const excess = Math.max(0, st.adults - cap - Object.values(st.extraBeds).reduce((s, n) => s + n, 0));
      return excess * Math.max(...rs.map(r => r.extraPersonCharge)) * nights();
    };
    const draft = () => ({
      checkIn: st.checkIn, checkOut: st.checkOut, status: 'Pending',
      rooms: st.selected.map(id => ({ roomId: id, rate: roomOf(id).basePrice, extraBeds: st.extraBeds[id] || 0 })),
      extraGuestCharge: extraGuest(), discount: st.discount, adjustment: st.manualDisc || 0,
      charges: st.services.map(s => { const sv = find('services', s.serviceId); return { id: 'tmp', category: sv.category, description: sv.name, qty: s.qty, rate: s.rate, amount: s.qty * s.rate, date: st.checkIn, ref: sv.id }; })
    });
    const ctx = () => { const c = Engine.quote(draft()); return { subtotal: c.subtotal, roomTotal: c.roomTotal, categories: st.selected.map(id => roomOf(id).category), nights: nights(), guest: guestObj(), bookingDate: T, checkIn: st.checkIn }; };

    function drawSteps() {
      $('#wzSteps', m.body).innerHTML = steps.map((s, i) => `<div class="step ${i + 1 === st.step ? 'active' : ''} ${i + 1 < st.step ? 'done' : ''}"><div class="s-n">${i + 1 < st.step ? '<i class="bi bi-check-lg"></i>' : i + 1}</div><div class="s-l">${s}</div></div>`).join('');
      $('#wzBack', m.el).style.visibility = st.step === 1 ? 'hidden' : 'visible';
      const nx = $('#wzNext', m.el);
      nx.innerHTML = st.step === 4 ? `<i class="bi bi-check2-circle"></i>${st.walkin ? 'Register & Check-in' : 'Confirm Booking'}` : 'Next<i class="bi bi-arrow-right"></i>';
      nx.className = 'btn ' + (st.step === 4 ? 'btn-success' : 'btn-primary');
    }
    function drawSummary() {
      const d = draft(); const c = Engine.quote(d); const g = guestObj();
      $('#wzNights', m.body).textContent = nights() + ' night' + (nights() > 1 ? 's' : '');
      $('#wzSum', m.body).innerHTML = `
        <div class="stat-row"><span class="sr-l"><i class="bi bi-calendar-event"></i>Check-in</span><span class="sr-v">${fmt.date(st.checkIn)} · ${fmt.time(st.inTime)}</span></div>
        <div class="stat-row"><span class="sr-l"><i class="bi bi-calendar-x"></i>Check-out</span><span class="sr-v">${fmt.date(st.checkOut)} · ${fmt.time(st.outTime)}</span></div>
        <div class="stat-row"><span class="sr-l"><i class="bi bi-people"></i>Guests</span><span class="sr-v">${st.adults} Adult${st.adults > 1 ? 's' : ''}${st.children ? ', ' + st.children + ' Child' : ''}</span></div>
        <div class="stat-row"><span class="sr-l"><i class="bi bi-person"></i>Guest</span><span class="sr-v">${g && g.name ? esc(g.name) + UI.vip(g) : '<span class="muted">Not selected</span>'}</span></div>
        <div class="mt-2">${st.selected.length ? st.selected.map(id => { const r = roomOf(id); return `<div class="flex justify-between small" style="padding:4px 0"><span><b>Room ${r.number}</b> · ${esc(r.category)}</span><span>${fmt.money(r.basePrice)} × ${nights()}</span></div>`; }).join('') : '<div class="alert alert-warn small"><i class="bi bi-door-open"></i><span>No room selected yet</span></div>'}</div>
        ${st.services.length ? `<div class="mt-1">${st.services.map(s => `<div class="flex justify-between small muted" style="padding:2px 0"><span>${esc(find('services', s.serviceId).name)} × ${s.qty}</span><span>${fmt.money(s.qty * s.rate)}</span></div>`).join('')}</div>` : ''}
        <hr style="margin:10px 0">
        <table class="sum-table">
          <tr><td>Room charges</td><td>${fmt.money(c.roomTotal + c.extraBedTotal)}</td></tr>
          ${c.extraGuest ? `<tr><td>Extra person</td><td>${fmt.money(c.extraGuest)}</td></tr>` : ''}
          ${c.chargesTotal ? `<tr><td>Extra services</td><td>${fmt.money(c.chargesTotal)}</td></tr>` : ''}
          ${c.discount ? `<tr class="disc"><td>Discount ${st.discount ? '<span class="chip">' + esc(st.discount.code) + '</span>' : ''}</td><td>- ${fmt.money(c.discount)}</td></tr>` : ''}
          ${c.adjustment ? `<tr class="disc"><td>Manual discount</td><td>- ${fmt.money(c.adjustment)}</td></tr>` : ''}
          <tr><td>Service charge (${c.scRate}%)</td><td>${fmt.money(c.serviceCharge)}</td></tr>
          ${c.sd ? `<tr><td>SD (${c.sdRate}%)</td><td>${fmt.money(c.sd)}</td></tr>` : ''}
          <tr><td>VAT (${c.vatRate}%)</td><td>${fmt.money(c.vat)}</td></tr>
          <tr class="total"><td>Grand total</td><td>${fmt.money(c.grandTotal)}</td></tr>
          ${st.advance ? `<tr><td>Advance</td><td class="c-green">- ${fmt.money(st.advance)}</td></tr><tr class="due"><td>Due at hotel</td><td>${fmt.money(Math.max(0, c.grandTotal - st.advance))}</td></tr>` : ''}
        </table>`;
      return c;
    }

    /* ---- Step 1: stay & rooms ---- */
    function step1() {
      const avail = Engine.available(st.checkIn, st.checkOut);
      st.selected = st.selected.filter(id => avail.some(r => r.id === id));
      const byCat = groupBy(avail, 'category');
      const list = avail.filter(r => !st.category || r.category === st.category);
      pane.innerHTML = `
        <div class="form-grid">
          ${UI.field({ name: 'checkIn', label: 'Check-in date', type: 'date', col: 3, value: st.checkIn, min: st.walkin ? T : DU.add(T, -0), readonly: st.walkin })}
          ${UI.field({ name: 'inTime', label: 'Check-in time', type: 'time', col: 3, value: st.inTime })}
          ${UI.field({ name: 'checkOut', label: 'Check-out date', type: 'date', col: 3, value: st.checkOut, min: DU.add(st.checkIn, 1) })}
          ${UI.field({ name: 'outTime', label: 'Check-out time', type: 'time', col: 3, value: st.outTime })}
          ${UI.field({ name: 'adults', label: 'Adults', type: 'number', col: 3, value: st.adults, min: 1, max: 30 })}
          ${UI.field({ name: 'children', label: 'Children', type: 'number', col: 3, value: st.children, min: 0, max: 20 })}
          ${UI.field({ name: 'category', label: 'Room category', type: 'select', col: 6, value: st.category, options: [{ value: '', label: 'All categories' }].concat(DB.categories.map(c => ({ value: c.name, label: `${c.name} (${(byCat[c.name] || []).length} available)` }))) })}
        </div>
        <div class="flex items-center justify-between mt-3 mb-2 wrap gap-2">
          <div class="fw-7"><i class="bi bi-door-open c-teal"></i> ${list.length} rooms available <span class="muted fw-6 small">· ${fmt.date(st.checkIn)} → ${fmt.date(st.checkOut)} (${nights()} night${nights() > 1 ? 's' : ''})</span></div>
          <div class="small muted">${st.selected.length ? `<b class="c-teal">${st.selected.length} selected</b> · click to toggle` : 'Click rooms to select (multiple allowed)'}</div>
        </div>
        <div class="chips mb-2">${DB.categories.filter(c => byCat[c.name]).map(c => `<span class="chip" style="cursor:pointer;${st.category === c.name ? 'background:var(--teal-50);color:var(--teal);border-color:var(--teal)' : ''}" data-cat="${esc(c.name)}">${esc(c.name)} · from ${fmt.moneyShort(Math.min(...byCat[c.name].map(r => r.basePrice)))}</span>`).join('')}</div>
        <div class="room-pick-grid">${list.length ? list.map(r => `<div class="rp-card ${st.selected.includes(r.id) ? 'selected' : ''}" data-room="${r.id}"><div class="rp-no">${r.number}</div><div class="rp-cat">${esc(r.category)}</div><div class="xs muted">${esc(r.type)} · ${esc(r.bedType)} · <i class="bi bi-person"></i>${r.maxOcc}</div><div class="rp-price">${fmt.money(r.basePrice)}<span class="xs muted fw-6">/night</span></div></div>`).join('') : `<div style="grid-column:1/-1">${UI.empty('bi-door-closed', 'No rooms available', 'Try different dates or another category.')}</div>`}</div>
        ${st.selected.length ? `<div class="mt-3"><div class="lbl mb-1">Extra beds</div><div class="flex wrap gap-2">${st.selected.map(id => { const r = roomOf(id); return `<label class="chip" style="padding:6px 10px">Room ${r.number} <input type="number" min="0" max="2" value="${st.extraBeds[id] || 0}" data-eb="${id}" class="input" style="width:58px;height:28px;margin-left:6px"> <span class="xs muted">${r.extraBedCharge ? fmt.money(r.extraBedCharge) + '/night' : 'N/A'}</span></label>`; }).join('')}</div></div>` : ''}
        ${extraGuest() ? `<div class="alert alert-warn small mt-2"><i class="bi bi-people"></i><span>${st.adults} adults exceed the standard capacity of the selected room(s). An extra person charge of ${fmt.money(extraGuest())} has been added. Add another room or extra beds to adjust.</span></div>` : ''}`;
      const reread = () => {
        const v = UI.readForm(pane);
        st.checkIn = v.checkIn || st.checkIn; st.inTime = v.inTime; st.outTime = v.outTime;
        st.checkOut = v.checkOut > st.checkIn ? v.checkOut : DU.add(st.checkIn, 1);
        st.adults = Math.max(1, v.adults || 1); st.children = Math.max(0, v.children || 0); st.category = v.category;
      };
      $$('input[name=checkIn],input[name=checkOut],select[name=category]', pane).forEach(el => el.addEventListener('change', () => { reread(); step1(); drawSummary(); }));
      $$('input[name=adults],input[name=children],input[name=inTime],input[name=outTime]', pane).forEach(el => el.addEventListener('change', () => { reread(); step1(); drawSummary(); }));
      $$('[data-cat]', pane).forEach(el => el.onclick = () => { st.category = st.category === el.dataset.cat ? '' : el.dataset.cat; step1(); });
      $$('[data-room]', pane).forEach(el => el.onclick = () => { const id = el.dataset.room; st.selected = st.selected.includes(id) ? st.selected.filter(x => x !== id) : st.selected.concat(id); step1(); drawSummary(); });
      $$('[data-eb]', pane).forEach(el => el.onchange = () => { st.extraBeds[el.dataset.eb] = Math.max(0, Math.min(2, +el.value || 0)); step1(); drawSummary(); });
    }

    /* ---- Step 2: guest ---- */
    function step2() {
      const g = st.guestId ? find('guests', st.guestId) : null;
      pane.innerHTML = `
        <div class="seg mb-3"><button data-gm="search" class="${st.guestMode !== 'new' ? 'active' : ''}"><i class="bi bi-search"></i> Existing guest</button><button data-gm="new" class="${st.guestMode === 'new' ? 'active' : ''}"><i class="bi bi-person-plus"></i> New guest</button></div>
        <div id="gArea"></div>`;
      const area = $('#gArea', pane);
      if (st.guestMode !== 'new') {
        area.innerHTML = `${g ? `<div class="profile-hero">${UI.avatar(g.name, 'avatar-lg')}<div class="flex-1"><div class="fw-7" style="font-size:16px">${esc(g.name)}${UI.vip(g)}</div><div class="small muted">${g.id} · ${esc(g.phone)} · ${esc(g.email || '')}</div><div class="small muted">${esc(g.nationality)} · ${g.nid ? 'NID ' + esc(g.nid) : 'Passport ' + esc(g.passport)} · ${esc(g.type)}${g.company ? ' · ' + esc(g.company) : ''}</div>${(() => { const s = Engine.guestStats(g.id); return `<div class="chips mt-1"><span class="chip">${s.stays} past stay(s)</span>${s.repeat ? '<span class="chip" style="color:var(--teal)">Repeat guest</span>' : ''}${s.outstanding ? `<span class="chip" style="color:var(--red)">Outstanding ${fmt.money(s.outstanding)}</span>` : ''}${(g.preferences || []).map(p => `<span class="chip">${esc(p)}</span>`).join('')}</div>`; })()}</div><button class="btn btn-outline btn-sm" id="gChange">Change</button></div>${g.blacklisted ? `<div class="alert alert-danger small"><i class="bi bi-slash-circle"></i><span><b>Blacklisted guest.</b> ${esc(g.notes)}</span></div>` : ''}` :
          `<div class="search-box"><i class="bi bi-search"></i><input class="input" id="gq" placeholder="Search by name, phone, NID, passport or company..." value="${esc(st.guestQ)}"></div><div id="gRes" class="mt-2" style="max-height:330px;overflow:auto"></div>`}`;
        if (!g) {
          const res = () => {
            const q = st.guestQ.toLowerCase();
            const list = (q ? DB.guests.filter(x => (x.name + ' ' + x.phone + ' ' + x.nid + ' ' + x.passport + ' ' + x.company + ' ' + x.id).toLowerCase().includes(q)) : DB.guests.filter(x => x.vip || Engine.guestStats(x.id).repeat)).slice(0, 12);
            $('#gRes', area).innerHTML = `${!q ? '<div class="xs muted mb-1 fw-6" style="text-transform:uppercase;letter-spacing:.6px">Frequent &amp; VIP guests</div>' : ''}<div class="list">${list.map(x => `<div class="list-item clickable" data-g="${x.id}" style="padding:10px 6px">${UI.avatar(x.name, 'avatar-sm')}<div class="li-main"><div class="li-t">${esc(x.name)}${UI.vip(x)}</div><div class="li-s">${x.id} · ${esc(x.phone)} · ${esc(x.nationality)}${x.company ? ' · ' + esc(x.company) : ''}</div></div><span class="chip">${esc(x.type)}</span></div>`).join('') || UI.empty('bi-person-x', 'No guest found', 'Create a new guest profile instead.')}</div>`;
          };
          res();
          $('#gq', area).addEventListener('input', debounce(e => { st.guestQ = e.target.value; res(); }, 150));
          setTimeout(() => $('#gq', area) && $('#gq', area).focus(), 50);
          area.addEventListener('click', e => { const it = e.target.closest('[data-g]'); if (!it) return; st.guestId = it.dataset.g; st.guestMode = 'existing'; autoDiscount(); step2(); drawSummary(); });
        } else $('#gChange', area).onclick = () => { st.guestId = null; st.guestMode = 'search'; step2(); drawSummary(); };
      } else {
        const n = st.ng;
        area.innerHTML = UI.form([
          { section: 'Personal information', icon: 'bi-person' },
          { name: 'name', label: 'Full name', required: true, col: 6, value: n.name, placeholder: 'e.g. Md. Rafiqul Islam' },
          { name: 'phone', label: 'Mobile number', type: 'tel', required: true, col: 6, value: n.phone, placeholder: '+8801XXXXXXXXX' },
          { name: 'email', label: 'Email', type: 'email', col: 6, value: n.email, placeholder: 'guest@email.com' },
          { name: 'type', label: 'Guest type', type: 'select', col: 3, value: n.type, options: C.GUEST_TYPES },
          { name: 'gender', label: 'Gender', type: 'select', col: 3, value: n.gender, options: ['Male', 'Female', 'Other'] },
          { name: 'company', label: 'Company / group name', col: 6, value: n.company, placeholder: 'For corporate or group guests' },
          { name: 'dob', label: 'Date of birth', type: 'date', col: 6, value: n.dob },
          { section: 'Identity & nationality', icon: 'bi-person-vcard' },
          { name: 'nationality', label: 'Nationality', type: 'select', col: 4, value: n.nationality, options: C.NATIONALITIES },
          { name: 'nid', label: 'NID number', col: 4, value: n.nid, placeholder: '10 or 17 digits', wrapAttrs: 'data-nid' },
          { name: 'passport', label: 'Passport number', col: 4, value: n.passport, placeholder: 'Required for foreigners' },
          { name: 'address', label: 'Address', col: 12, value: n.address, placeholder: 'House, road, area, city' }
        ]);
        $$('input,select', area).forEach(el => el.addEventListener('input', () => { Object.assign(st.ng, UI.readForm(area)); if (el.name === 'phone') { const ex = Engine.findGuestByPhone(el.value); $('#dupWarn', pane) && $('#dupWarn', pane).remove(); if (ex) area.insertAdjacentHTML('afterbegin', `<div class="alert alert-info small col-12 mb-2" id="dupWarn" style="grid-column:1/-1"><i class="bi bi-person-check"></i><span>A guest with this phone already exists: <b>${esc(ex.name)}</b> (${ex.id}). <a href="#" data-use="${ex.id}">Use existing profile</a></span></div>`); } drawSummary(); }));
        area.addEventListener('click', e => { const u = e.target.closest('[data-use]'); if (u) { e.preventDefault(); st.guestId = u.dataset.use; st.guestMode = 'existing'; step2(); drawSummary(); } });
      }
      $$('[data-gm]', pane).forEach(b => b.onclick = () => { st.guestMode = b.dataset.gm; if (st.guestMode === 'new') st.guestId = null; step2(); drawSummary(); });
    }
    function autoDiscount() {
      if (st.discount) return;
      const el = Engine.eligible(ctx());
      if (el.length) { st.discount = el[0].discount; }
    }

    /* ---- Step 3: extras, discounts ---- */
    function step3() {
      const elig = Engine.eligible(ctx());
      const svcs = DB.services.filter(s => s.status === 'Active');
      pane.innerHTML = `
        <div class="form-section mb-2"><i class="bi bi-bag-plus"></i>Extra services &amp; add-ons</div>
        <div class="form-grid" style="align-items:end">${UI.field({ name: 'svc', label: 'Service', type: 'select', col: 6, options: svcs.map(s => ({ value: s.id, label: `${s.name} — ${fmt.money(s.price)} (${s.pricingType})` })) })}${UI.field({ name: 'sq', label: 'Qty', type: 'number', col: 2, value: 1, min: 1 })}${UI.field({ name: 'sr', label: 'Rate', type: 'number', col: 2, value: svcs[0].price })}<div class="col-2"><button class="btn btn-outline btn-block" id="svAdd"><i class="bi bi-plus"></i>Add</button></div></div>
        <div class="mt-2">${st.services.length ? `<table class="dt compact"><tbody>${st.services.map((s, i) => { const sv = find('services', s.serviceId); return `<tr><td><i class="bi ${sv.icon} c-teal"></i> ${esc(sv.name)}</td><td class="num">${s.qty} × ${fmt.money(s.rate)}</td><td class="num strong">${fmt.money(s.qty * s.rate)}</td><td class="text-right"><button class="act danger" data-rs="${i}"><i class="bi bi-x"></i></button></td></tr>`; }).join('')}</tbody></table>` : '<div class="chips">' + ['Airport Pickup', 'Breakfast Buffet', 'Extra Bed', 'Inani & Himchari Tour', 'Signature Spa Therapy'].map(n => { const s = svcs.find(x => x.name === n); return s ? `<span class="chip" style="cursor:pointer" data-qs="${s.id}"><i class="bi bi-plus"></i>${esc(n)}</span>` : ''; }).join('') + '</div>'}</div>
        <div class="form-section mt-3 mb-2"><i class="bi bi-ticket-perforated"></i>Discounts &amp; promotions</div>
        ${st.discount ? `<div class="alert alert-success mb-2"><i class="bi bi-patch-check-fill"></i><div class="flex-1"><b>${esc(st.discount.name)}</b> (${esc(st.discount.code)}) applied — ${st.discount.kind === 'percent' ? st.discount.value + '%' : fmt.money(st.discount.value)} off${st.discount.max ? ', max ' + fmt.money(st.discount.max) : ''}.</div><button class="btn btn-sm btn-ghost" id="dRemove">Remove</button></div>` : ''}
        ${elig.length ? `<div class="lbl mb-1">Eligible offers for this booking</div><div class="grid g-2 mb-2" style="gap:8px">${elig.slice(0, 4).map(e => `<div class="sel-card ${st.discount && st.discount.id === e.def.id ? 'selected' : ''}" data-disc="${e.def.id}" style="padding:10px 12px"><div class="flex justify-between"><b class="small">${esc(e.def.name)}</b><span class="chip">${esc(e.def.code)}</span></div><div class="xs muted mt-1">${esc(e.def.type)} · saves approx. ${fmt.money(e.estimate)}</div></div>`).join('')}</div>` : '<div class="small muted mb-2">No automatic offers apply to this booking.</div>'}
        <div class="form-grid" style="align-items:end">
          <div class="field col-6"><label>Coupon code</label><div class="input-group"><input class="input" id="cpn" placeholder="e.g. WELCOME10" value="${esc(st.coupon)}" style="text-transform:uppercase"><button class="btn btn-teal" id="cpnApply">Apply</button></div>${st.couponMsg ? `<div class="hint" style="color:${st.couponMsg.ok ? 'var(--green)' : 'var(--red)'}">${esc(st.couponMsg.text)}</div>` : '<div class="hint">Try VICTORY16, WELCOME10, FLAT2000 or HONEYMOON</div>'}</div>
          ${UI.field({ name: 'manualDisc', label: 'Manual discount (৳, manager approval)', type: 'number', col: 6, value: st.manualDisc || '', min: 0 })}
        </div>
        <div class="form-section mt-3 mb-2"><i class="bi bi-info-circle"></i>Booking details</div>
        <div class="form-grid">
          ${UI.field({ name: 'source', label: 'Booking source', type: 'select', col: 4, value: st.source, options: C.SOURCES })}
          ${UI.field({ name: 'staffId', label: 'Assigned staff', type: 'select', col: 4, value: st.staffId, options: DB.employees.filter(e => ['Reception', 'Management'].includes(e.department)).map(e => ({ value: e.id, label: e.name })) })}
          ${UI.field({ name: 'bdate', label: 'Booking date', col: 4, value: fmt.date(T), readonly: true })}
          ${UI.field({ name: 'requests', label: 'Special requests', type: 'textarea', col: 6, rows: 2, value: st.requests, placeholder: 'High floor, airport pickup, honeymoon décor...' })}
          ${UI.field({ name: 'notes', label: 'Internal booking notes', type: 'textarea', col: 6, rows: 2, value: st.notes, placeholder: 'Visible to staff only' })}
        </div>`;
      const sel = $('select[name=svc]', pane), sr = $('input[name=sr]', pane), sq = $('input[name=sq]', pane);
      sel.onchange = () => { const s = find('services', sel.value); sr.value = s.price; sq.value = s.pricingType === 'Per Night' ? nights() : (s.pricingType === 'Per Person' ? st.adults : 1); };
      $('#svAdd', pane).onclick = () => { st.services.push({ serviceId: sel.value, qty: Math.max(1, +sq.value || 1), rate: +sr.value || 0 }); step3(); drawSummary(); };
      $$('[data-qs]', pane).forEach(c => c.onclick = () => { const s = find('services', c.dataset.qs); st.services.push({ serviceId: s.id, qty: s.pricingType === 'Per Night' ? nights() : (s.pricingType === 'Per Person' ? st.adults : 1), rate: s.price }); step3(); drawSummary(); });
      $$('[data-rs]', pane).forEach(b => b.onclick = () => { st.services.splice(+b.dataset.rs, 1); step3(); drawSummary(); });
      $$('[data-disc]', pane).forEach(c => c.onclick = () => { const e = elig.find(x => x.def.id === c.dataset.disc); st.discount = e.discount; st.couponMsg = ''; step3(); drawSummary(); });
      const rm = $('#dRemove', pane); if (rm) rm.onclick = () => { st.discount = null; st.couponMsg = ''; step3(); drawSummary(); };
      $('#cpnApply', pane).onclick = () => {
        st.coupon = $('#cpn', pane).value.trim().toUpperCase();
        const r = Engine.validateCode(st.coupon, ctx());
        if (r.ok) { st.discount = r.discount; st.couponMsg = { ok: true, text: `Coupon applied: ${r.def.name}` }; UI.toast(`Coupon ${st.coupon} applied — invoice recalculated.`, 'success', 'Discount applied'); }
        else { st.couponMsg = { ok: false, text: r.reason }; UI.toast(r.reason, 'error', 'Coupon not applied'); }
        step3(); drawSummary();
      };
      $('#cpn', pane).addEventListener('keydown', e => { if (e.key === 'Enter') $('#cpnApply', pane).click(); });
      $('input[name=manualDisc]', pane).oninput = e => { st.manualDisc = Math.max(0, +e.target.value || 0); drawSummary(); };
      $$('select[name=source],select[name=staffId],textarea', pane).forEach(el => el.addEventListener('input', () => { const v = UI.readForm(pane); st.source = v.source; st.staffId = v.staffId; st.requests = v.requests; st.notes = v.notes; }));
    }

    /* ---- Step 4: payment & confirm ---- */
    function step4() {
      const c = Engine.quote(draft());
      const minAdv = Math.round(c.grandTotal * (DB.settings.booking.minAdvancePercent || 0) / 100 / 100) * 100;
      if (!st.advanceTouched) st.advance = st.walkin ? Math.round(c.grandTotal / 100) * 100 : minAdv;
      const g = guestObj();
      pane.innerHTML = `
        <div class="grid g-2" style="gap:14px">
          <div class="card"><div class="card-b"><div class="lbl mb-1"><i class="bi bi-person"></i> Guest</div><div class="fw-7">${esc(g.name)}${UI.vip(g)}</div><div class="small muted">${esc(g.phone)} · ${esc(g.nationality || '')} · ${esc(g.type || '')}</div></div></div>
          <div class="card"><div class="card-b"><div class="lbl mb-1"><i class="bi bi-door-open"></i> Room(s)</div><div class="fw-7">${st.selected.map(id => roomOf(id).number).join(', ')}</div><div class="small muted">${[...new Set(st.selected.map(id => roomOf(id).category))].join(', ')} · ${nights()} night(s)</div></div></div>
        </div>
        <div class="form-section mt-3 mb-2"><i class="bi bi-cash-coin"></i>${st.walkin ? 'Payment at check-in' : 'Advance payment'}</div>
        <div class="form-grid">
          ${UI.field({ name: 'advance', label: st.walkin ? 'Amount received (৳)' : 'Advance amount (৳)', type: 'number', col: 4, value: st.advance, min: 0, hint: `Minimum advance policy: ${DB.settings.booking.minAdvancePercent}% (${fmt.money(minAdv)})` })}
          ${UI.field({ name: 'method', label: 'Payment method', type: 'select', col: 4, value: st.method, options: C.PAYMENT_METHODS })}
          ${UI.field({ name: 'ref', label: 'Transaction ID / reference', col: 4, value: st.ref, placeholder: 'Auto-generated for digital payments' })}
        </div>
        <div class="chips mt-2">${[0, minAdv, Math.round(c.grandTotal * 0.5 / 100) * 100, c.grandTotal].filter((v, i, a) => a.indexOf(v) === i).map(v => `<span class="chip" style="cursor:pointer" data-adv="${v}">${v === 0 ? 'No advance' : v === c.grandTotal ? 'Full payment ' + fmt.money(v) : fmt.money(v)}</span>`).join('')}</div>
        <div class="alert alert-teal mt-3 small"><i class="bi bi-shield-check"></i><span>${st.walkin ? 'The guest will be checked in immediately and the room status set to <b>Occupied</b>.' : `Booking status will be <b>${DB.settings.booking.autoConfirm ? 'Confirmed' : 'Pending'}</b>. Rooms are blocked for the selected dates and overlapping reservations are prevented.`} Digital payments are simulated (demo).</span></div>
        <label class="check mt-2"><input type="checkbox" id="sendConf" checked> Send booking confirmation via SMS &amp; email <span class="demo-label">Simulation</span></label>`;
      $('input[name=advance]', pane).oninput = e => { st.advance = Math.max(0, +e.target.value || 0); st.advanceTouched = true; drawSummary(); };
      $('select[name=method]', pane).onchange = e => st.method = e.target.value;
      $('input[name=ref]', pane).oninput = e => st.ref = e.target.value;
      $$('[data-adv]', pane).forEach(ch => ch.onclick = () => { st.advance = +ch.dataset.adv; st.advanceTouched = true; $('input[name=advance]', pane).value = st.advance; drawSummary(); });
    }

    function show() { drawSteps(); [step1, step2, step3, step4][st.step - 1](); drawSummary(); m.body.scrollTop = 0; }
    async function next() {
      if (st.step === 1) {
        if (st.checkOut <= st.checkIn) return UI.toast('Check-out must be after check-in.', 'error');
        if (!st.selected.length) return UI.toast('Please select at least one available room.', 'error', 'No room selected');
      }
      if (st.step === 2) {
        if (st.guestMode === 'new') {
          const area = $('#gArea', pane); if (!UI.validate(area)) return; Object.assign(st.ng, UI.readForm(area));
          if (st.ng.nationality !== 'Bangladeshi' && !st.ng.passport) return UI.toast('Passport number is required for foreign nationals.', 'error', 'Passport required');
          if (st.walkin && st.ng.nationality === 'Bangladeshi' && !st.ng.nid && !st.ng.passport) return UI.toast('NID or passport number is required for walk-in check-in.', 'error', 'ID required');
        } else if (!st.guestId) return UI.toast('Select an existing guest or create a new profile.', 'error', 'Guest required');
        const g = guestObj();
        if (g.blacklisted) { const ok = await UI.confirm({ title: 'Blacklisted guest', heading: g.name + ' is blacklisted', message: esc(g.notes || 'This guest is on the hotel blacklist.') + '<br><br>Proceed only with manager approval.', confirmText: 'Proceed (Manager override)', danger: true, icon: 'bi-slash-circle' }); if (!ok) return; }
        autoDiscount();
      }
      if (st.step === 3) { const v = UI.readForm(pane); st.source = v.source || st.source; st.staffId = v.staffId || st.staffId; st.requests = v.requests || ''; st.notes = v.notes || ''; }
      if (st.step === 4) return finish();
      st.step++; show();
    }
    function finish() {
      let gid = st.guestId;
      if (!gid) { const ng = Object.assign({}, st.ng); const city = (ng.address || '').split(',').pop().trim(); ng.city = city; gid = Engine.createGuest(ng).id; }
      const d = draft();
      const res = Engine.createBooking({
        guestId: gid, checkIn: st.checkIn, checkOut: st.checkOut, checkInTime: st.inTime, checkOutTime: st.outTime, adults: st.adults, children: st.children,
        rooms: d.rooms, extraGuestCharge: d.extraGuestCharge, discount: st.discount, adjustment: st.manualDisc || 0, adjustmentReason: st.manualDisc ? 'Manual discount at booking' : '',
        charges: d.charges.map(ch => Engine.makeCharge({ category: ch.category, description: ch.description, qty: ch.qty, rate: ch.rate, date: st.checkIn, ref: ch.ref })),
        source: st.source, staffId: st.staffId, specialRequests: st.requests, notes: st.notes, idType: (find('guests', gid).nid ? 'NID' : 'Passport'), groupName: find('guests', gid).type !== 'Individual' ? find('guests', gid).company : ''
      });
      if (!res.ok) { UI.toast(res.error, 'error', 'Booking not created'); st.step = 1; show(); return; }
      const b = res.booking;
      let pay = null;
      if (st.advance > 0) pay = Engine.addPayment({ bookingId: b.id, guestId: gid, amount: st.advance, method: st.method, type: st.walkin ? (st.advance >= Engine.calc(b).grandTotal ? 'Full' : 'Advance') : 'Advance', reference: st.ref || Engine.trxId(st.method), note: st.walkin ? 'Payment at walk-in check-in' : 'Advance at booking' });
      if (st.walkin) { const r = Engine.checkIn(b.id, { idVerified: true, agreement: true }); if (!r.ok) UI.toast(r.error, 'error'); }
      const c = Engine.calc(b);
      const sent = $('#sendConf', pane) && $('#sendConf', pane).checked;
      m.setTitle(`${st.walkin ? 'Guest Checked In' : 'Booking Confirmed'}<div class="mh-sub">${b.id} · ${esc(Engine.guest(b).name)}</div>`);
      m.setBody(`<div class="processing" style="padding:20px 10px 6px"><div class="success-burst"><i class="bi bi-check-lg"></i></div><div class="fw-7" style="font-size:20px">${st.walkin ? 'Walk-in registered & checked in!' : 'Reservation confirmed!'}</div><div class="muted mt-1">Booking <b>${b.id}</b> · Room ${Engine.roomNumbers(b)} · ${fmt.date(b.checkIn)} → ${fmt.date(b.checkOut)}</div></div>
        <div class="mini-stats mt-3" style="max-width:720px;margin:16px auto 0">
          <div class="mini-stat"><div class="l">Grand total</div><div class="v">${fmt.money(c.grandTotal)}</div></div>
          <div class="mini-stat"><div class="l">${st.walkin ? 'Paid' : 'Advance paid'}</div><div class="v c-green">${fmt.money(c.paid)}</div></div>
          <div class="mini-stat"><div class="l">Balance due</div><div class="v ${c.due > 0 ? 'c-red' : ''}">${fmt.money(Math.max(0, c.due))}</div></div>
          <div class="mini-stat"><div class="l">Status</div><div class="v" style="font-size:15px">${UI.badge(b.status)}</div></div>
        </div>
        ${sent ? `<div class="alert alert-info small mt-3" style="max-width:720px;margin:16px auto 0"><i class="bi bi-send-check"></i><span>Confirmation SMS sent to ${esc(Engine.guest(b).phone)}${Engine.guest(b).email ? ' and email to ' + esc(Engine.guest(b).email) : ''} (simulated).</span></div>` : ''}`);
      m.setFooter(`<div class="mf-left"><button class="btn btn-ghost" id="fDone">Close</button></div>${pay ? '<button class="btn btn-outline" id="fRc"><i class="bi bi-receipt"></i>Payment Receipt</button>' : ''}${st.walkin ? '<button class="btn btn-outline" id="fSlip"><i class="bi bi-card-checklist"></i>Check-in Slip</button>' : ''}<button class="btn btn-outline" id="fInv"><i class="bi bi-file-earmark-text"></i>Invoice</button><button class="btn btn-primary" id="fConf"><i class="bi bi-printer"></i>Print Confirmation</button><button class="btn btn-teal" id="fView"><i class="bi bi-eye"></i>View Booking</button>`);
      m.el.querySelector('#fDone').onclick = () => { m.close(); App.refresh(); };
      m.el.querySelector('#fConf').onclick = () => Docs.bookingConfirmation(b);
      m.el.querySelector('#fInv').onclick = () => Docs.invoice(b);
      m.el.querySelector('#fView').onclick = () => { m.close(); App.refresh(); App.open.booking(b.id); };
      if (pay) m.el.querySelector('#fRc').onclick = () => Docs.receipt(pay);
      if (st.walkin) m.el.querySelector('#fSlip').onclick = () => Docs.checkinSlip(b);
      UI.toast(`${b.id} ${st.walkin ? 'checked in' : 'confirmed'} for ${Engine.guest(b).name}.`, 'success', st.walkin ? 'Walk-in checked in' : 'Booking created');
      App.updateChrome();
    }
    $('#wzNext', m.el).onclick = next;
    $('#wzBack', m.el).onclick = () => { if (st.step > 1) { if (st.step === 2 && st.guestMode === 'new') Object.assign(st.ng, UI.readForm($('#gArea', pane))); st.step--; show(); } };
    if (pre.guestId && pre.roomId) st.step = 1;
    show();
    return m;
  }

  /* ======================= BOOKING DETAILS ======================= */
  function details(id) {
    const b = find('bookings', id); if (!b) return UI.toast('Booking not found.', 'error');
    let tab = 'overview';
    const m = UI.drawer({ size: 'lg', title: b.id, icon: 'bi-journal-bookmark', sub: '', body: '<div id="bdBody"></div>', footer: '<div id="bdFoot" class="flex wrap gap-1" style="width:100%;justify-content:flex-end"></div>' });
    const draw = () => {
      const g = Engine.guest(b), c = Engine.calc(b), T = DU.today();
      m.setTitle(`${b.id} ${UI.badge(b.status)}<div class="mh-sub">${esc(g.name)} · Room ${Engine.roomNumbers(b)} · ${fmt.date(b.checkIn)} → ${fmt.date(b.checkOut)}</div>`);
      const pays = Engine.payments(b.id);
      $('#bdBody', m.body).innerHTML = `
        <div class="grid g-4 mb-3" style="gap:10px">
          <div class="mini-stat"><div class="l">Grand total</div><div class="v">${fmt.money(c.grandTotal)}</div></div>
          <div class="mini-stat"><div class="l">Paid</div><div class="v c-green">${fmt.money(c.paid)}</div></div>
          <div class="mini-stat"><div class="l">${c.due >= 0 ? 'Balance due' : 'Refundable'}</div><div class="v ${c.due > 0 ? 'c-red' : ''}">${fmt.money(Math.abs(c.due))}</div></div>
          <div class="mini-stat"><div class="l">Nights</div><div class="v">${c.nights}</div></div>
        </div>
        ${UI.tabs([{ key: 'overview', label: 'Overview', icon: 'bi-info-circle' }, { key: 'folio', label: 'Folio & Charges', icon: 'bi-receipt', count: b.charges.length }, { key: 'payments', label: 'Payments', icon: 'bi-wallet2', count: pays.length }, { key: 'history', label: 'History', icon: 'bi-clock-history' }], tab)}
        <div class="mt-3" id="bdTab"></div>`;
      const tb = $('#bdTab', m.body);
      if (tab === 'overview') {
        tb.innerHTML = `
          <div class="profile-hero" style="cursor:pointer" data-guest="${g.id}">${UI.avatar(g.name, 'avatar-lg')}<div class="flex-1"><div class="fw-7" style="font-size:16px">${esc(g.name)}${UI.vip(g)}</div><div class="small muted">${g.id} · ${esc(g.phone)}${g.email ? ' · ' + esc(g.email) : ''}</div><div class="small muted">${esc(g.nationality)} · ${g.nid ? 'NID ' + esc(g.nid) : ''}${g.passport ? ' Passport ' + esc(g.passport) : ''} · ${esc(g.type)}${g.company ? ' · ' + esc(g.company) : ''}</div></div><i class="bi bi-chevron-right muted"></i></div>
          <div class="kv-grid mb-3">
            <div><div class="k">Check-in</div><div class="v">${fmt.date(b.checkIn)} · ${fmt.time(b.checkInTime)}</div></div>
            <div><div class="k">Check-out</div><div class="v">${fmt.date(b.checkOut)} · ${fmt.time(b.checkOutTime)}</div></div>
            <div><div class="k">Guests</div><div class="v">${b.adults} Adult(s)${b.children ? ', ' + b.children + ' Child(ren)' : ''}</div></div>
            <div><div class="k">Source</div><div class="v">${esc(b.source)}</div></div>
            <div><div class="k">Booked on</div><div class="v">${fmt.dt(b.createdAt)}</div></div>
            <div><div class="k">Assigned staff</div><div class="v">${esc((find('employees', b.staffId) || {}).name || '—')}</div></div>
            <div><div class="k">ID verification</div><div class="v">${b.idVerified ? '<span class="c-green"><i class="bi bi-patch-check-fill"></i> Verified (' + esc(b.idType) + ')</span>' : '<span class="muted">Pending</span>'}</div></div>
            <div><div class="k">Payment</div><div class="v">${UI.badge(c.payStatus)}</div></div>
            ${b.checkedInAt ? `<div><div class="k">Checked in</div><div class="v">${fmt.dt(b.checkedInAt)}</div></div>` : ''}
            ${b.checkedOutAt ? `<div><div class="k">Checked out</div><div class="v">${fmt.dt(b.checkedOutAt)}</div></div>` : ''}
            ${b.invoiceNo ? `<div><div class="k">Invoice</div><div class="v">${b.invoiceNo}</div></div>` : ''}
            ${b.discount ? `<div><div class="k">Discount</div><div class="v">${esc(b.discount.name)} (${esc(b.discount.code)})</div></div>` : ''}
          </div>
          <div class="lbl mb-1">Room(s)</div>
          <div class="grid g-2 mb-3" style="gap:10px">${b.rooms.map(r => { const rm = roomOf(r.roomId); const cat = DB.categories.find(x => x.name === rm.category) || {}; return `<div class="card hoverable" data-room="${rm.id}"><div class="card-b flex items-center gap-2" style="padding:12px"><div class="li-ic" style="background:${cat.grad};color:#fff"><i class="bi ${cat.icon || 'bi-door-open'}"></i></div><div class="flex-1"><div class="fw-7">Room ${rm.number} <span class="small muted fw-6">· Floor ${rm.floorId.slice(2)}</span></div><div class="xs muted">${esc(rm.category)} · ${esc(rm.bedType)} · ${esc(rm.type)}</div></div><div class="text-right"><div class="fw-7 small">${fmt.money(r.rate)}</div><div class="xs">${UI.badge(rm.status)}</div></div></div></div>`; }).join('')}</div>
          ${b.specialRequests ? `<div class="alert alert-warn small mb-2"><i class="bi bi-star"></i><span><b>Special requests:</b> ${esc(b.specialRequests)}</span></div>` : ''}
          ${b.notes ? `<div class="alert alert-info small mb-2"><i class="bi bi-sticky"></i><span><b>Notes:</b> ${esc(b.notes)}</span></div>` : ''}
          ${b.cancelReason ? `<div class="alert alert-danger small mb-2"><i class="bi bi-x-octagon"></i><span><b>${b.status}:</b> ${esc(b.cancelReason)} · ${fmt.dt(b.cancelledAt)}${b.cancellationFee ? ' · Fee ' + fmt.money(b.cancellationFee) : ''}</span></div>` : ''}
          ${(b.additionalGuests || []).length ? `<div class="lbl mb-1">Accompanying guests</div><div class="chips">${b.additionalGuests.map(a => `<span class="chip"><i class="bi bi-person"></i>${esc(a.name)}${a.relation ? ' · ' + esc(a.relation) : ''}</span>`).join('')}</div>` : ''}`;
        tb.querySelector('[data-guest]').onclick = () => App.open.guest(g.id);
        $$('[data-room]', tb).forEach(x => x.onclick = () => App.open.room(x.dataset.room));
      } else if (tab === 'folio') {
        const editable = ['Checked-in', 'Confirmed', 'Pending'].includes(b.status);
        tb.innerHTML = `${editable ? `<div class="flex justify-between items-center mb-2"><div class="small muted">Itemised guest folio</div><button class="btn btn-soft btn-sm" id="bdAddCh"><i class="bi bi-plus-lg"></i>Add Charge / Service</button></div>` : ''}<div class="card mb-3">${Folio.lines(b, { editable })}</div><div class="card"><div class="card-b">${Folio.summary(b)}</div></div>`;
        Folio.bind(tb, b, draw);
        const ab = $('#bdAddCh', tb); if (ab) ab.onclick = () => Charges.open({ bookingId: b.id, onDone: draw });
      } else if (tab === 'payments') {
        tb.innerHTML = `<div class="flex justify-between items-center mb-2"><div class="small muted">${pays.length} transaction(s)</div>${b.status !== 'Cancelled' || c.due < 0 ? `<button class="btn btn-soft btn-sm" id="bdPay"><i class="bi bi-cash-coin"></i>${c.due < 0 ? 'Refund' : 'Receive Payment'}</button>` : ''}</div>${Folio.payments(b)}`;
        Folio.bind(tb, b, draw);
        const pb = $('#bdPay', tb); if (pb) pb.onclick = () => Pay.open({ bookingId: b.id, onDone: draw });
      } else {
        const ev = [];
        ev.push([b.createdAt, 'Booking created', `${b.source} · by ${(find('employees', b.staffId) || {}).name || 'staff'}`]);
        pays.forEach(p => ev.push([p.date, `${p.status === 'Failed' ? 'Failed payment' : p.type} ${fmt.money(p.amount)}`, `${p.method}${p.reference ? ' · ' + p.reference : ''}`]));
        b.charges.forEach(ch => ev.push([ch.date + 'T12:00', 'Charge posted: ' + ch.description, fmt.money(ch.amount)]));
        if (b.checkedInAt) ev.push([b.checkedInAt, 'Guest checked in', 'Room ' + Engine.roomNumbers(b)]);
        if (b.checkedOutAt) ev.push([b.checkedOutAt, 'Guest checked out', b.invoiceNo || '']);
        if (b.cancelledAt) ev.push([b.cancelledAt, b.status, b.cancelReason]);
        ev.sort((x, y) => y[0].localeCompare(x[0]));
        tb.innerHTML = `<div class="timeline">${ev.map(e => `<div class="tl-item"><div class="tli-t">${esc(e[1])}</div><div class="tli-s">${fmt.dt(e[0])}${e[2] ? ' · ' + esc(e[2]) : ''}</div></div>`).join('')}</div>`;
      }
      UI.bindTabs(m.body, k => { tab = k; draw(); });
      // footer actions
      const btn = (idd, label, icon, cls = 'btn-outline') => `<button class="btn btn-sm ${cls}" id="${idd}"><i class="bi ${icon}"></i>${label}</button>`;
      const acts = [];
      if (['Pending', 'Confirmed'].includes(b.status)) {
        acts.push(btn('aCancel', 'Cancel', 'bi-x-circle', 'btn-soft-danger'));
        if (b.checkIn <= T) acts.push(btn('aNoShow', 'No-show', 'bi-person-x'));
        acts.push(btn('aEdit', 'Modify', 'bi-pencil'), btn('aRoom', 'Change Room', 'bi-arrow-left-right'));
        if (b.status === 'Pending') acts.push(btn('aConfirm', 'Confirm', 'bi-check2-circle', 'btn-teal'));
        acts.push(btn('aConf', 'Confirmation', 'bi-printer'), btn('aPay', 'Advance', 'bi-cash-coin'));
        if (b.checkIn <= DU.add(T, 1)) acts.push(btn('aCheckin', 'Check-in', 'bi-box-arrow-in-right', 'btn-success'));
      } else if (b.status === 'Checked-in') {
        acts.push(btn('aRoom', 'Room Change', 'bi-arrow-left-right'), btn('aEdit', 'Extend / Modify', 'bi-calendar-range'), btn('aCharge', 'Add Charge', 'bi-bag-plus'), btn('aPay', 'Payment', 'bi-cash-coin'), btn('aSlip', 'Check-in Slip', 'bi-card-checklist'), btn('aInv', 'Interim Bill', 'bi-file-earmark-text'), btn('aCheckout', 'Check-out', 'bi-box-arrow-right', 'btn-primary'));
      } else if (b.status === 'Checked-out') {
        if (c.due > 0) acts.push(btn('aPay', 'Collect Due', 'bi-cash-coin', 'btn-soft-danger'));
        if (c.due < 0) acts.push(btn('aPay', 'Refund', 'bi-arrow-return-left'));
        acts.push(btn('aCorp', 'Corporate Invoice', 'bi-building'), btn('aInv', 'Final Invoice', 'bi-printer', 'btn-primary'));
      } else {
        if (c.due < 0) acts.push(btn('aPay', 'Process Refund', 'bi-arrow-return-left', 'btn-soft-danger'));
        acts.push(btn('aInv', 'Cancellation Invoice', 'bi-printer'));
      }
      $('#bdFoot', m.el).innerHTML = acts.join('');
      const on = (idd, fn) => { const el = m.el.querySelector('#' + idd); if (el) el.onclick = fn; };
      const after = () => { draw(); App.refresh(); };
      on('aCancel', () => cancelFlow(b, after));
      on('aNoShow', async () => { if (await UI.confirm({ title: 'Mark no-show', heading: 'Mark this booking as no-show?', message: `One night's charge (${fmt.money(b.rooms.reduce((s, r) => s + r.rate, 0))}) will be applied as a no-show fee and the room(s) released.`, confirmText: 'Mark No-show', danger: true, icon: 'bi-person-x' })) { Engine.noShow(b.id); UI.toast('Booking marked as no-show and rooms released.', 'warning', 'No-show'); after(); } });
      on('aEdit', () => modify(b, after));
      on('aRoom', () => changeRoom(b, after));
      on('aConfirm', () => { Engine.confirm(b.id); UI.toast(`Booking ${b.id} confirmed.`); after(); });
      on('aConf', () => Docs.bookingConfirmation(b));
      on('aPay', () => Pay.open({ bookingId: b.id, onDone: after }));
      on('aCharge', () => Charges.open({ bookingId: b.id, onDone: after }));
      on('aSlip', () => Docs.checkinSlip(b));
      on('aInv', () => Docs.invoice(b));
      on('aCorp', () => Docs.invoice(b, { corporate: true, title: 'Corporate Invoice' }));
      on('aCheckin', () => { m.close(); App.open.checkin(b.id); });
      on('aCheckout', () => { m.close(); App.open.checkout(b.id); });
    };
    draw();
    return m;
  }

  /* ---------- modify ---------- */
  function modify(b, done) {
    const inHouse = b.status === 'Checked-in';
    const m = UI.modal({
      title: inHouse ? 'Extend / Modify Stay' : 'Modify Booking', icon: 'bi-pencil-square', size: 'lg', sub: `${b.id} · ${esc(Engine.guest(b).name)}`,
      body: UI.form([
        { section: 'Stay', icon: 'bi-calendar-range' },
        { name: 'checkIn', label: 'Check-in date', type: 'date', col: 3, value: b.checkIn, readonly: inHouse },
        { name: 'checkInTime', label: 'Check-in time', type: 'time', col: 3, value: b.checkInTime },
        { name: 'checkOut', label: 'Check-out date', type: 'date', col: 3, value: b.checkOut, min: DU.add(b.checkIn, 1) },
        { name: 'checkOutTime', label: 'Check-out time', type: 'time', col: 3, value: b.checkOutTime, hint: 'Late check-out after ' + fmt.time(DB.settings.checkOutTime) + ' may incur a fee' },
        { name: 'adults', label: 'Adults', type: 'number', col: 3, value: b.adults, min: 1 },
        { name: 'children', label: 'Children', type: 'number', col: 3, value: b.children, min: 0 },
        { name: 'source', label: 'Source', type: 'select', col: 3, value: b.source, options: C.SOURCES },
        { name: 'staffId', label: 'Assigned staff', type: 'select', col: 3, value: b.staffId, options: DB.employees.filter(e => ['Reception', 'Management'].includes(e.department)).map(e => ({ value: e.id, label: e.name })) },
        { section: 'Room rates', icon: 'bi-cash' },
        ...b.rooms.map((r, i) => ({ name: 'rate' + i, label: `Room ${roomOf(r.roomId).number} rate / night (৳)`, type: 'number', col: 4, value: r.rate, min: 0 })),
        ...b.rooms.map((r, i) => ({ name: 'eb' + i, label: `Room ${roomOf(r.roomId).number} extra beds`, type: 'number', col: 2, value: r.extraBeds || 0, min: 0, max: 2 })),
        { section: 'Notes', icon: 'bi-sticky' },
        { name: 'specialRequests', label: 'Special requests', type: 'textarea', col: 6, rows: 2, value: b.specialRequests },
        { name: 'notes', label: 'Internal notes', type: 'textarea', col: 6, rows: 2, value: b.notes }
      ]),
      buttons: [{ label: 'Cancel', onClick: x => x.close() }, {
        label: 'Save Changes', cls: 'btn-primary', icon: 'bi-check-lg', onClick: x => {
          const v = UI.readForm(x.body);
          const rooms = b.rooms.map((r, i) => ({ ...r, rate: Number(v['rate' + i]) || r.rate, extraBeds: Number(v['eb' + i]) || 0 }));
          const res = Engine.updateBooking(b.id, { checkIn: v.checkIn, checkOut: v.checkOut, checkInTime: v.checkInTime, checkOutTime: v.checkOutTime, adults: v.adults || 1, children: v.children || 0, source: v.source, staffId: v.staffId, specialRequests: v.specialRequests, notes: v.notes, rooms });
          if (!res.ok) return UI.toast(res.error, 'error', 'Cannot save changes');
          x.close(); UI.toast(`Booking ${b.id} updated. New total ${fmt.money(Engine.calc(b).grandTotal)}.`, 'success', 'Booking modified'); done && done();
        }
      }]
    });
    return m;
  }
  /* ---------- change room ---------- */
  function changeRoom(b, done) {
    let lineIdx = 0, target = null;
    const m = UI.modal({ title: 'Change Room', icon: 'bi-arrow-left-right', size: 'lg', sub: `${b.id} · ${esc(Engine.guest(b).name)} · ${b.status === 'Checked-in' ? 'in-house room move' : 'reservation room change'}`, body: '<div id="crB"></div>', footer: '<button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="crGo"><i class="bi bi-check-lg"></i>Confirm Room Change</button>' });
    const draw = () => {
      const cur = roomOf(b.rooms[lineIdx].roomId);
      const from = b.status === 'Checked-in' ? DU.today() : b.checkIn;
      const avail = Engine.available(from, b.checkOut, { exclude: b.id }).filter(r => !b.rooms.some(x => x.roomId === r.id));
      $('#crB', m.body).innerHTML = `<div class="form-grid mb-2">${UI.field({ name: 'line', label: 'Room to change', type: 'select', col: 6, value: lineIdx, options: b.rooms.map((r, i) => ({ value: i, label: 'Room ' + roomOf(r.roomId).number + ' — ' + roomOf(r.roomId).category })) })}${UI.field({ name: 'reason', label: 'Reason', type: 'select', col: 6, options: ['Guest request', 'Upgrade (complimentary)', 'Upgrade (chargeable)', 'Maintenance issue', 'Noise complaint', 'Overbooking adjustment'] })}
        <div class="col-12"><label class="check"><input type="checkbox" id="keepRate" checked> Keep current rate (${fmt.money(b.rooms[lineIdx].rate)}/night)</label></div></div>
        <div class="lbl mb-1">Available rooms (${avail.length}) · ${fmt.date(from)} → ${fmt.date(b.checkOut)}</div>
        <div class="room-pick-grid">${avail.map(r => `<div class="rp-card ${target === r.id ? 'selected' : ''}" data-r="${r.id}"><div class="rp-no">${r.number}</div><div class="rp-cat">${esc(r.category)}</div><div class="xs muted">${esc(r.type)} · ${esc(r.bedType)}</div><div class="rp-price">${fmt.money(r.basePrice)}${r.basePrice > cur.basePrice ? ' <span class="badge b-gold no-dot">Upgrade</span>' : ''}</div></div>`).join('') || UI.empty('bi-door-closed', 'No rooms available')}</div>`;
      $('select[name=line]', m.body).onchange = e => { lineIdx = +e.target.value; target = null; draw(); };
      $$('[data-r]', m.body).forEach(x => x.onclick = () => { target = x.dataset.r; draw(); });
    };
    draw();
    $('#crGo', m.el).onclick = () => {
      if (!target) return UI.toast('Select the new room.', 'error');
      const reason = $('select[name=reason]', m.body).value;
      const keep = $('#keepRate', m.body).checked;
      const oldNo = roomOf(b.rooms[lineIdx].roomId).number;
      const r = Engine.changeRoom(b.id, b.rooms[lineIdx].roomId, target, { keepRate: keep, reason });
      if (!r.ok) return UI.toast(r.error, 'error');
      m.close(); UI.toast(`Room changed from ${oldNo} to ${roomOf(target).number}.`, 'success', 'Room changed'); done && done();
    };
  }
  /* ---------- cancel ---------- */
  function cancelFlow(b, done) {
    const c = Engine.calc(b);
    const within = DU.diff(DU.today(), b.checkIn) * 24 < DB.settings.booking.cancellationHours;
    const fee = within ? b.rooms.reduce((s, r) => s + r.rate, 0) * (DB.settings.booking.cancellationFeeNights || 1) : 0;
    UI.prompt({
      title: 'Cancel Reservation', icon: 'bi-x-octagon', tone: 'red', danger: true, confirmText: 'Cancel Booking', size: '',
      message: `Cancelling <b>${b.id}</b> for ${esc(Engine.guest(b).name)}. ${within ? `<span class="c-red">Arrival is within ${DB.settings.booking.cancellationHours} hours — policy fee applies.</span>` : 'Free cancellation window.'} Advance paid: <b>${fmt.money(c.paid)}</b>.`,
      fields: [
        { name: 'reason', label: 'Cancellation reason', type: 'select', col: 12, options: ['Change of travel plans', 'Flight cancelled', 'Found alternative accommodation', 'Family emergency', 'Duplicate booking', 'Visa not approved', 'Hotel initiated', 'Other'] },
        { name: 'fee', label: 'Cancellation fee (৳)', type: 'number', col: 6, value: fee, min: 0 },
        { name: 'refund', label: 'Refund excess to guest', type: 'checkbox', col: 6, value: c.paid > fee }
      ]
    }).then(v => {
      if (!v) return;
      Engine.cancelBooking(b.id, v.reason, v.fee || 0);
      UI.toast(`Booking ${b.id} cancelled.`, 'warning', 'Reservation cancelled');
      done && done();
      const c2 = Engine.calc(b);
      if (v.refund && c2.due < 0) Pay.open({ bookingId: b.id, type: 'Refund', lockType: true, amount: -c2.due, onDone: done });
    });
  }

  App.register('bookings', { title: 'Reservations', sub: 'Bookings & reservations', render });
  App.open.newBooking = (pre) => wizard(pre || {});
  App.open.walkin = (pre) => wizard(Object.assign({ walkin: true }, pre || {}));
  App.open.booking = (id) => details(id);
  App.open.modifyBooking = (id, done) => modify(find('bookings', id), done);
  App.open.changeRoom = (id, done) => changeRoom(find('bookings', id), done);
  App.open.cancelBooking = (id, done) => cancelFlow(find('bookings', id), done);
  App.on('bk-new', () => wizard({}));
  App.on('bk-walkin', () => wizard({ walkin: true }));
  App.on('bk-view', el => details(el.dataset.id));
  App.on('bk-edit', el => modify(find('bookings', el.dataset.id), () => App.refresh()));
  App.on('bk-print', el => { const b = find('bookings', el.dataset.id); b.status === 'Checked-out' || b.status === 'Checked-in' ? Docs.invoice(b) : Docs.bookingConfirmation(b); });
})();
