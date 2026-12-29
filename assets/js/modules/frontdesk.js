/* =====================================================================
   Front Desk — arrivals, departures, in-house, walk-in, guest requests
   ===================================================================== */
(function () {
  'use strict';
  const roomOf = id => find('rooms', id);
  const REQ_TYPES = { 'Housekeeping': 'bi-stars', 'Maintenance': 'bi-tools', 'Amenity': 'bi-gift', 'Wake-up call': 'bi-alarm', 'Transport': 'bi-car-front', 'Other': 'bi-chat-dots' };
  const DEPTS = ['Housekeeping', 'Maintenance', 'Reception', 'Restaurant', 'Security', 'Management'];

  function ensureRequests() {
    if (Array.isArray(DB.guestRequests)) return;
    const T = DU.today();
    const ih = DB.bookings.filter(b => b.status === 'Checked-in').slice(0, 8);
    const demo = [
      ['Amenity', 'Extra pillows and blanket', 'Medium', 'Housekeeping', 'Open'],
      ['Wake-up call', 'Wake-up call at 5:30 AM for sunrise at Himchari', 'High', 'Reception', 'Open'],
      ['Maintenance', 'Bathroom tap leaking', 'High', 'Maintenance', 'In Progress'],
      ['Transport', 'Car to Inani beach at 10:00 AM', 'Medium', 'Reception', 'Open'],
      ['Housekeeping', 'Room cleaning requested after 3 PM', 'Low', 'Housekeeping', 'Completed'],
      ['Amenity', 'Baby cot required', 'Medium', 'Housekeeping', 'Completed'],
      ['Other', 'Birthday cake arrangement at 8 PM', 'Medium', 'Restaurant', 'Open']
    ];
    DB.guestRequests = demo.map((d, i) => {
      const b = ih[i % Math.max(1, ih.length)];
      return { id: 'GR-' + (501 + i), bookingId: b ? b.id : null, roomNumber: b ? Engine.roomNumbers(b) : '', guestName: b ? Engine.guest(b).name : 'Guest', type: d[0], description: d[1], priority: d[2], dept: d[3], status: d[4], createdAt: T + 'T' + pad(8 + i, 2) + ':' + pad((i * 13) % 60, 2), completedAt: d[4] === 'Completed' ? T + 'T' + pad(10 + i, 2) + ':10' : null, assignedTo: '' };
    });
    DB.meta.seq.request = 507;
    Store.save();
  }

  function render(view, params) {
    ensureRequests();
    const T = DU.today();
    const tab = params.tab || 'arrivals';
    const B = DB.bookings;
    const arrToday = B.filter(b => b.checkIn === T && ['Pending', 'Confirmed', 'Checked-in'].includes(b.status));
    const depToday = B.filter(b => b.checkOut === T && ['Checked-in', 'Checked-out'].includes(b.status));
    const inhouse = B.filter(b => b.status === 'Checked-in');
    const vipIn = inhouse.filter(b => Engine.guest(b).vip).length;
    const availNow = DB.rooms.filter(r => r.status === 'Available').length;
    const openReq = DB.guestRequests.filter(r => r.status !== 'Completed').length;
    const expArr = B.filter(b => b.checkIn > T && b.checkIn <= DU.add(T, 3) && ['Pending', 'Confirmed'].includes(b.status)).length;
    const expDep = B.filter(b => b.checkOut > T && b.checkOut <= DU.add(T, 3) && b.status === 'Checked-in').length;

    view.innerHTML = `
      <div class="page-head"><div><h1>Front Desk</h1><div class="ph-sub">Arrivals, departures, in-house guests and walk-in registration · ${fmt.day(T)}, ${fmt.dateLong(T)}</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-act="fd-req-new"><i class="bi bi-chat-square-text"></i>Guest Request</button><button class="btn btn-outline" data-nav="checkin"><i class="bi bi-box-arrow-in-right"></i>Check-in</button><button class="btn btn-outline" data-nav="checkout"><i class="bi bi-box-arrow-right"></i>Check-out</button><button class="btn btn-gold" data-act="bk-walkin"><i class="bi bi-person-walking"></i>Walk-in</button><button class="btn btn-primary" data-act="bk-new"><i class="bi bi-plus-lg"></i>New Booking</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: "Today's Arrivals", value: `${arrToday.filter(b => b.status === 'Checked-in').length}<span class="muted" style="font-size:15px"> / ${arrToday.length}</span>`, icon: 'bi-box-arrow-in-right', tone: 'teal', foot: `${arrToday.filter(b => b.status !== 'Checked-in').length} awaiting · ${expArr} expected next 3 days` })}
        ${UI.kpi({ label: "Today's Departures", value: `${depToday.filter(b => b.status === 'Checked-out').length}<span class="muted" style="font-size:15px"> / ${depToday.length}</span>`, icon: 'bi-box-arrow-right', tone: 'amber', foot: `${depToday.filter(b => b.status === 'Checked-in').length} pending · ${expDep} expected next 3 days` })}
        ${UI.kpi({ label: 'In-house Guests', value: inhouse.reduce((s, b) => s + b.adults + b.children, 0), icon: 'bi-people', tone: 'indigo', foot: `${inhouse.length} bookings · ${inhouse.reduce((s, b) => s + b.rooms.length, 0)} rooms` })}
        ${UI.kpi({ label: 'VIP In-house', value: vipIn, icon: 'bi-star', tone: 'gold', foot: `${arrToday.filter(b => Engine.guest(b).vip).length} VIP arrival(s) today` })}
        ${UI.kpi({ label: 'Available Now', value: availNow, icon: 'bi-door-open', tone: 'green', foot: 'Clean & vacant for walk-ins', nav: 'frontdesk?tab=walkin' })}
        ${UI.kpi({ label: 'Open Requests', value: openReq, icon: 'bi-chat-square-text', tone: 'red', foot: 'Guest requests pending', nav: 'frontdesk?tab=requests' })}
      </div>
      <div class="card">
        ${UI.tabs([
          { key: 'arrivals', label: 'Arrivals', icon: 'bi-box-arrow-in-right', count: arrToday.filter(b => b.status !== 'Checked-in').length },
          { key: 'departures', label: 'Departures', icon: 'bi-box-arrow-right', count: depToday.filter(b => b.status === 'Checked-in').length },
          { key: 'inhouse', label: 'In-house', icon: 'bi-house-check', count: inhouse.length },
          { key: 'walkin', label: 'Walk-in Registration', icon: 'bi-person-walking' },
          { key: 'requests', label: 'Guest Requests', icon: 'bi-chat-square-text', count: openReq }
        ], tab)}
        <div id="fdBody"></div>
      </div>`;
    const body = $('#fdBody', view);
    const draw = k => {
      history.replaceState(null, '', '#/frontdesk?tab=' + k);
      ({ arrivals, departures, inhouse: inHouseTab, walkin, requests })[k](body);
    };
    UI.bindTabs(view, draw);
    draw(tab);
  }

  const guestCell = b => { const g = Engine.guest(b); return UI.person(g.name, `${esc(g.phone)} · ${esc(g.nationality)}`, UI.vip(g)); };
  const balCell = b => { const c = Engine.calc(b); return c.due > 0 ? `<span class="c-red fw-6">${fmt.money(c.due)}</span>` : `<span class="c-green fw-6">${c.due < 0 ? 'Refund ' + fmt.money(-c.due) : 'Settled'}</span>`; };
  const roomCell = b => `<div class="strong">${Engine.roomNumbers(b)}</div><div class="xs muted">${esc(Engine.roomCats(b))}</div>${b.rooms.map(r => roomOf(r.roomId)).filter(r => ['Dirty', 'Cleaning'].includes(r.status)).map(r => `<span class="badge b-orange no-dot" style="margin-top:2px">${r.number} ${r.status.toLowerCase()}</span>`).join('')}`;

  /* ---------- Arrivals ---------- */
  function arrivals(body) {
    const T = DU.today();
    UI.table(body, {
      data: () => DB.bookings.filter(b => b.checkIn >= T && b.checkIn <= DU.add(T, 7) && ['Pending', 'Confirmed', 'Checked-in'].includes(b.status) && !(b.status === 'Checked-in' && b.checkIn !== T)),
      search: b => { const g = Engine.guest(b); return b.id + ' ' + g.name + ' ' + g.phone + ' ' + Engine.roomNumbers(b); },
      searchPlaceholder: 'Search arrival by guest, booking, room...',
      filters: [
        { key: 'when', label: 'Any date', value: 'today', options: [{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }, { value: 'week', label: 'Next 7 days' }], test: (b, v) => v === 'today' ? b.checkIn === T : v === 'tomorrow' ? b.checkIn === DU.add(T, 1) : true },
        { key: 'status', label: 'All statuses', options: ['Pending', 'Confirmed', 'Checked-in'] },
        { key: 'vip', label: 'All guests', options: [{ value: 'vip', label: 'VIP only' }], test: b => Engine.guest(b).vip }
      ],
      defaultSort: { key: 'checkIn', dir: 'asc' }, pageSize: 10, exportName: 'arrivals',
      onRowClick: b => App.open.booking(b.id),
      rowClass: b => Engine.guest(b).vip ? 'vip-row' : '',
      columns: [
        { key: 'guest', label: 'Guest', sort: b => Engine.guest(b).name, render: guestCell, csv: b => Engine.guest(b).name },
        { key: 'id', label: 'Booking', render: b => `<div class="strong">${b.id}</div><div class="xs muted">${esc(b.source)}</div>` },
        { key: 'rooms', label: 'Room', render: roomCell, csv: b => Engine.roomNumbers(b) },
        { key: 'checkIn', label: 'Arrival', render: b => `<div class="nowrap strong">${b.checkIn === T ? 'Today' : fmt.dateShort(b.checkIn)} · ${fmt.time(b.checkInTime)}</div><div class="xs muted">${Engine.nights(b)} night(s) · ${b.adults}A${b.children ? ' ' + b.children + 'C' : ''}</div>`, csv: b => fmt.date(b.checkIn) },
        { key: 'req', label: 'Requests', sortable: false, render: b => b.specialRequests ? `<span class="small" title="${esc(b.specialRequests)}"><i class="bi bi-star c-gold"></i> ${esc(b.specialRequests.slice(0, 28))}${b.specialRequests.length > 28 ? '…' : ''}</span>` : '<span class="muted">—</span>', csv: b => b.specialRequests },
        { key: 'due', label: 'Balance', cls: 'num', sort: b => Engine.calc(b).due, render: balCell, csv: b => Engine.calc(b).due },
        { key: 'status', label: 'Status', render: b => UI.badge(b.status) },
        {
          key: 'act', label: 'Actions', sortable: false, csv: false, render: b => b.status === 'Checked-in' ? `<div class="act-group"><button class="btn btn-xs btn-outline" data-act="fd-slip" data-id="${b.id}"><i class="bi bi-card-checklist"></i>Slip</button><button class="act" data-act="bk-view" data-id="${b.id}" title="View"><i class="bi bi-eye"></i></button></div>`
            : `<div class="act-group">${b.checkIn === T ? `<button class="btn btn-xs btn-teal" data-act="fd-checkin" data-id="${b.id}"><i class="bi bi-box-arrow-in-right"></i>Check-in</button>` : `<button class="btn btn-xs btn-outline" data-act="fd-early" data-id="${b.id}" title="Early check-in"><i class="bi bi-alarm"></i>Early</button>`}<button class="act" data-act="fd-room" data-id="${b.id}" title="Change room"><i class="bi bi-arrow-left-right"></i></button><button class="act" data-act="bk-view" data-id="${b.id}" title="View"><i class="bi bi-eye"></i></button></div>`
        }
      ]
    });
  }

  /* ---------- Departures ---------- */
  function departures(body) {
    const T = DU.today();
    UI.table(body, {
      data: () => DB.bookings.filter(b => (b.checkOut === T && ['Checked-in', 'Checked-out'].includes(b.status)) || (b.checkOut > T && b.checkOut <= DU.add(T, 7) && b.status === 'Checked-in')),
      search: b => { const g = Engine.guest(b); return b.id + ' ' + g.name + ' ' + Engine.roomNumbers(b); },
      searchPlaceholder: 'Search departure by guest, booking, room...',
      filters: [
        { key: 'when', label: 'Any date', value: 'today', options: [{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }, { value: 'week', label: 'Next 7 days' }], test: (b, v) => v === 'today' ? b.checkOut === T : v === 'tomorrow' ? b.checkOut === DU.add(T, 1) : true },
        { key: 'status', label: 'All statuses', options: ['Checked-in', 'Checked-out'] },
        { key: 'bal', label: 'Any balance', options: [{ value: 'due', label: 'With balance due' }], test: b => Engine.calc(b).due > 0 }
      ],
      defaultSort: { key: 'status', dir: 'asc' }, pageSize: 10, exportName: 'departures',
      onRowClick: b => App.open.booking(b.id),
      columns: [
        { key: 'rooms', label: 'Room', sort: b => Number(roomOf(b.rooms[0].roomId).number), render: roomCell, csv: b => Engine.roomNumbers(b) },
        { key: 'guest', label: 'Guest', sort: b => Engine.guest(b).name, render: guestCell, csv: b => Engine.guest(b).name },
        { key: 'checkOut', label: 'Departure', render: b => `<div class="nowrap strong">${b.checkOut === T ? 'Today' : fmt.dateShort(b.checkOut)} · ${fmt.time(b.checkOutTime)}</div><div class="xs muted">Arrived ${fmt.dateShort(b.checkIn)} · ${Engine.nights(b)} night(s)</div>`, csv: b => fmt.date(b.checkOut) },
        { key: 'charges', label: 'Extras', cls: 'num', sort: b => Engine.calc(b).chargesTotal, render: b => fmt.money(Engine.calc(b).chargesTotal), csv: b => Engine.calc(b).chargesTotal },
        { key: 'total', label: 'Folio', cls: 'num', sort: b => Engine.calc(b).grandTotal, render: b => `<span class="strong">${fmt.money(Engine.calc(b).grandTotal)}</span>`, csv: b => Engine.calc(b).grandTotal },
        { key: 'due', label: 'Balance', cls: 'num', sort: b => Engine.calc(b).due, render: balCell, csv: b => Engine.calc(b).due },
        { key: 'status', label: 'Status', render: b => UI.badge(b.status) },
        {
          key: 'act', label: 'Actions', sortable: false, csv: false, render: b => b.status === 'Checked-out' ? `<div class="act-group"><button class="btn btn-xs btn-outline" data-act="fd-invoice" data-id="${b.id}"><i class="bi bi-printer"></i>Invoice</button>${Engine.calc(b).due > 0 ? `<button class="act" data-act="fd-pay" data-id="${b.id}" title="Collect due"><i class="bi bi-cash-coin"></i></button>` : ''}</div>`
            : `<div class="act-group">${b.checkOut === T ? `<button class="btn btn-xs btn-primary" data-act="fd-checkout" data-id="${b.id}"><i class="bi bi-box-arrow-right"></i>Check-out</button>` : `<button class="btn btn-xs btn-outline" data-act="fd-checkout" data-id="${b.id}" title="Early check-out"><i class="bi bi-box-arrow-right"></i>Early out</button>`}<button class="act" data-act="fd-late" data-id="${b.id}" title="Late check-out"><i class="bi bi-clock-history"></i></button><button class="act" data-act="fd-folio" data-id="${b.id}" title="Add charge"><i class="bi bi-bag-plus"></i></button></div>`
        }
      ]
    });
  }

  /* ---------- In-house ---------- */
  function inHouseTab(body) {
    const T = DU.today();
    UI.table(body, {
      data: () => DB.bookings.filter(b => b.status === 'Checked-in'),
      search: b => { const g = Engine.guest(b); return b.id + ' ' + g.name + ' ' + g.phone + ' ' + Engine.roomNumbers(b) + ' ' + (g.company || ''); },
      searchPlaceholder: 'Search in-house guest, room, company...',
      filters: [
        { key: 'floor', label: 'All floors', options: DB.floors.filter(f => f.number > 0).map(f => ({ value: f.id, label: f.name })), test: (b, v) => b.rooms.some(r => roomOf(r.roomId).floorId === v) },
        { key: 'gtype', label: 'Guest type', options: C.GUEST_TYPES, test: (b, v) => Engine.guest(b).type === v },
        { key: 'vip', label: 'All guests', options: [{ value: 'vip', label: 'VIP only' }, { value: 'due', label: 'Balance due' }], test: (b, v) => v === 'vip' ? Engine.guest(b).vip : Engine.calc(b).due > 0 }
      ],
      defaultSort: { key: 'rooms', dir: 'asc' }, pageSize: 12, exportName: 'in_house_guests',
      onRowClick: b => App.open.booking(b.id),
      columns: [
        { key: 'rooms', label: 'Room', sort: b => Number(roomOf(b.rooms[0].roomId).number), render: b => `<div class="strong" style="font-size:15px">${Engine.roomNumbers(b)}</div><div class="xs muted">${esc(Engine.roomCats(b))}</div>`, csv: b => Engine.roomNumbers(b) },
        { key: 'guest', label: 'Guest', sort: b => Engine.guest(b).name, render: b => { const g = Engine.guest(b); return UI.person(g.name, `${esc(g.type)}${g.company ? ' · ' + esc(g.company) : ''}`, UI.vip(g)); }, csv: b => Engine.guest(b).name },
        { key: 'stay', label: 'Stay', sort: b => b.checkOut, render: b => `<div class="nowrap">${fmt.dateShort(b.checkIn)} → ${fmt.dateShort(b.checkOut)}</div><div class="xs muted">${b.adults}A${b.children ? ' ' + b.children + 'C' : ''} · ${esc(b.source)}</div>`, csv: b => fmt.date(b.checkIn) + ' - ' + fmt.date(b.checkOut) },
        { key: 'left', label: 'Nights Left', cls: 'num', sort: b => DU.diff(T, b.checkOut), render: b => { const n = DU.diff(T, b.checkOut); return n <= 0 ? '<span class="badge b-amber">Departs today</span>' : `<span class="strong">${n}</span>`; }, csv: b => DU.diff(T, b.checkOut) },
        { key: 'charges', label: 'Extras', cls: 'num', sort: b => Engine.calc(b).chargesTotal, render: b => `${fmt.money(Engine.calc(b).chargesTotal)}<div class="xs muted">${b.charges.length} item(s)</div>`, csv: b => Engine.calc(b).chargesTotal },
        { key: 'due', label: 'Balance', cls: 'num', sort: b => Engine.calc(b).due, render: balCell, csv: b => Engine.calc(b).due },
        {
          key: 'act', label: 'Actions', sortable: false, csv: false, render: b => `<div class="act-group"><button class="btn btn-xs btn-soft" data-act="fd-folio" data-id="${b.id}"><i class="bi bi-bag-plus"></i>Folio</button><button class="act" data-act="fd-pay" data-id="${b.id}" title="Payment"><i class="bi bi-cash-coin"></i></button><button class="act" data-act="fd-room" data-id="${b.id}" title="Room change"><i class="bi bi-arrow-left-right"></i></button><button class="act" data-act="fd-extend" data-id="${b.id}" title="Extend stay"><i class="bi bi-calendar-plus"></i></button><button class="act" data-act="fd-req-new" data-id="${b.id}" title="Guest request"><i class="bi bi-chat-square-text"></i></button><button class="act" data-act="fd-checkout" data-id="${b.id}" title="Check-out"><i class="bi bi-box-arrow-right"></i></button></div>`
        }
      ]
    });
  }

  /* ---------- Walk-in ---------- */
  function walkin(body) {
    const T = DU.today();
    let cat = '';
    body.innerHTML = `<div class="card-b"><div class="fd-hero">
      <div class="walkin-cta">
        <div class="small" style="color:#e6c378;text-transform:uppercase;letter-spacing:.8px;font-weight:700"><i class="bi bi-person-walking"></i> Walk-in Registration</div>
        <h2>Register a walk-in guest in under two minutes</h2>
        <p>Pick an available room, capture guest identity, collect payment and check in — all in one guided flow.</p>
        <div class="wc-steps">
          <div><i class="bi bi-door-open"></i>Select an available room</div>
          <div><i class="bi bi-person-vcard"></i>Register guest with NID / Passport</div>
          <div><i class="bi bi-cash-coin"></i>Collect payment (cash, bKash, card...)</div>
          <div><i class="bi bi-box-arrow-in-right"></i>Complete check-in & print slip</div>
        </div>
        <div class="flex gap-2 wrap mt-1"><button class="btn btn-gold btn-lg" data-act="bk-walkin"><i class="bi bi-person-plus"></i>Start Walk-in Registration</button></div>
        <div class="xs" style="color:#8ea3c2">Tonight's rack rate applies · check-out tomorrow ${fmt.time(DB.settings.checkOutTime)} by default</div>
      </div>
      <div>
        <div class="flex justify-between items-center mb-2 wrap gap-2"><div><div class="fw-7"><i class="bi bi-door-open c-teal"></i> Available now</div><div class="xs muted">Clean, vacant rooms free for tonight — click a room to register</div></div><select class="select" id="wiCat" style="width:auto;min-width:180px"></select></div>
        <div id="wiRooms" class="room-pick-grid" style="max-height:440px"></div>
      </div></div></div>`;
    const free = () => DB.rooms.filter(r => r.status === 'Available' && Engine.isFree(r.id, T, DU.add(T, 1))).sort((a, b) => Number(a.number) - Number(b.number));
    const cats = groupBy(free(), 'category');
    $('#wiCat', body).innerHTML = UI.options([{ value: '', label: `All categories (${free().length})` }].concat(Object.keys(cats).map(c => ({ value: c, label: `${c} (${cats[c].length})` }))), cat);
    const draw = () => {
      const list = free().filter(r => !cat || r.category === cat);
      $('#wiRooms', body).innerHTML = list.length ? list.map(r => `<div class="rp-card" data-wi="${r.id}"><div class="rp-no">${r.number}</div><div class="rp-cat">${esc(r.category)}</div><div class="xs muted">${esc(r.type)} · ${esc(r.bedType)} · <i class="bi bi-person"></i>${r.maxOcc}</div><div class="rp-price">${fmt.money(r.basePrice)}<span class="xs muted fw-6">/night</span></div></div>`).join('') : `<div style="grid-column:1/-1">${UI.empty('bi-door-closed', 'No rooms available right now', 'Check housekeeping for rooms being cleaned.')}</div>`;
    };
    $('#wiCat', body).onchange = e => { cat = e.target.value; draw(); };
    $('#wiRooms', body).addEventListener('click', e => { const c = e.target.closest('[data-wi]'); if (c) App.open.walkin({ roomId: c.dataset.wi }); });
    draw();
  }

  /* ---------- Guest requests ---------- */
  function requests(body) {
    UI.table(body, {
      data: () => DB.guestRequests,
      search: r => r.id + ' ' + r.guestName + ' ' + r.roomNumber + ' ' + r.type + ' ' + r.description,
      searchPlaceholder: 'Search requests...',
      filters: [
        { key: 'status', label: 'All requests', value: 'open', options: [{ value: 'open', label: 'Open & in progress' }, { value: 'Completed', label: 'Completed' }], test: (r, v) => v === 'open' ? r.status !== 'Completed' : r.status === v },
        { key: 'type', label: 'All types', options: Object.keys(REQ_TYPES) },
        { key: 'dept', label: 'All departments', options: DEPTS }
      ],
      toolbar: '<button class="btn btn-primary btn-sm" data-act="fd-req-new"><i class="bi bi-plus-lg"></i>New Request</button>',
      defaultSort: { key: 'createdAt', dir: 'desc' }, pageSize: 10, exportName: 'guest_requests', emptyIcon: 'bi-chat-square-text', empty: 'No guest requests',
      columns: [
        { key: 'id', label: 'Request', render: r => `<div class="strong">${r.id}</div><div class="xs muted">${fmt.rel(r.createdAt)}</div>` },
        { key: 'roomNumber', label: 'Room', render: r => `<span class="strong">${esc(r.roomNumber || '—')}</span>` },
        { key: 'guestName', label: 'Guest', render: r => esc(r.guestName) },
        { key: 'type', label: 'Type', render: r => `<span class="req-type"><i class="bi ${REQ_TYPES[r.type] || 'bi-chat-dots'} c-teal"></i>${esc(r.type)}</span>` },
        { key: 'description', label: 'Details', render: r => `<span class="small">${esc(r.description)}</span>` },
        { key: 'dept', label: 'Department', render: r => `<span class="chip">${esc(r.dept)}</span>` },
        { key: 'priority', label: 'Priority', sort: r => C.PRIORITIES.indexOf(r.priority), render: r => UI.badge(r.priority) },
        { key: 'status', label: 'Status', render: r => UI.badge(r.status) },
        { key: 'act', label: '', sortable: false, csv: false, render: r => `<div class="act-group">${r.status === 'Open' ? `<button class="act" data-act="fd-req-start" data-id="${r.id}" title="Start"><i class="bi bi-play"></i></button>` : ''}${r.status !== 'Completed' ? `<button class="act" data-act="fd-req-done" data-id="${r.id}" title="Mark done"><i class="bi bi-check-lg"></i></button>` : ''}<button class="act danger" data-act="fd-req-del" data-id="${r.id}" title="Delete"><i class="bi bi-trash"></i></button></div>` }
      ]
    });
  }

  function newRequest(bookingId) {
    ensureRequests();
    const ih = DB.bookings.filter(b => b.status === 'Checked-in').sort((a, b) => Number(roomOf(a.rooms[0].roomId).number) - Number(roomOf(b.rooms[0].roomId).number));
    UI.prompt({
      title: 'New Guest Request', icon: 'bi-chat-square-text', size: 'lg', confirmText: 'Log Request',
      fields: [
        { name: 'bookingId', label: 'Room / guest', type: 'select', col: 12, required: true, value: bookingId || '', placeholderOpt: 'Select in-house room...', options: ih.map(b => ({ value: b.id, label: `Room ${Engine.roomNumbers(b)} — ${Engine.guest(b).name}` })) },
        { name: 'type', label: 'Request type', type: 'select', col: 4, options: Object.keys(REQ_TYPES) },
        { name: 'priority', label: 'Priority', type: 'select', col: 4, value: 'Medium', options: C.PRIORITIES },
        { name: 'dept', label: 'Assign to department', type: 'select', col: 4, options: DEPTS },
        { name: 'description', label: 'Request details', type: 'textarea', col: 12, required: true, rows: 3, placeholder: 'e.g. Extra towels, wake-up call at 6:00 AM, airport car at 4 PM...' }
      ]
    }).then(v => {
      if (!v) return;
      const b = find('bookings', v.bookingId);
      const r = { id: 'GR-' + Seq.next('request', 500), bookingId: b.id, roomNumber: Engine.roomNumbers(b), guestName: Engine.guest(b).name, type: v.type, description: v.description, priority: v.priority, dept: v.dept, status: 'Open', createdAt: DU.now(), completedAt: null, assignedTo: '' };
      DB.guestRequests.unshift(r);
      App.log(`Guest request ${r.id} (${r.type}) logged for Room ${r.roomNumber}.`, 'bi-chat-square-text');
      if (v.priority === 'High' || v.priority === 'Critical') App.notify(`${v.priority} priority request from Room ${r.roomNumber}: ${v.description}`, 'bi-chat-square-text', 'red', 'frontdesk?tab=requests');
      if (v.type === 'Maintenance') {
        const rm = b.rooms[0].roomId;
        DB.maintenance.push({ id: 'MT-' + Seq.next('mt', 400), roomId: rm, equipment: '', title: v.description, category: 'Other', priority: v.priority, status: 'Open', estimatedCost: 0, actualCost: 0, technicianId: '', reportedAt: DU.now(), dueDate: DU.today(), completedAt: null, outOfService: false, reportedBy: 'EMP-003', description: 'Raised from guest request ' + r.id, notes: '' });
      }
      Store.save();
      UI.toast(`Request ${r.id} sent to ${v.dept}${v.type === 'Maintenance' ? ' (maintenance ticket created)' : ''}.`, 'success', 'Request logged');
      App.go('frontdesk', { tab: 'requests' });
    });
  }

  function lateCheckout(b) {
    const fee = Math.round(b.rooms.reduce((s, r) => s + r.rate, 0) * (DB.settings.lateCheckOutFee || 50) / 100);
    UI.prompt({
      title: 'Late Check-out', icon: 'bi-clock-history', tone: 'amber', confirmText: 'Approve Late Check-out',
      message: `${esc(Engine.guest(b).name)} · Room ${Engine.roomNumbers(b)} · standard check-out ${fmt.time(DB.settings.checkOutTime)} on ${fmt.date(b.checkOut)}.`,
      fields: [
        { name: 'time', label: 'New check-out time', type: 'time', col: 6, value: '16:00', required: true },
        { name: 'fee', label: `Late check-out fee (৳) — ${DB.settings.lateCheckOutFee}% policy`, type: 'number', col: 6, value: fee, min: 0 },
        { name: 'waive', label: 'Waive fee (VIP / manager approval)', type: 'checkbox', col: 12, value: Engine.guest(b).vip }
      ]
    }).then(v => {
      if (!v) return;
      b.checkOutTime = v.time;
      if (!v.waive && v.fee > 0) Engine.addCharge(b.id, { category: 'Miscellaneous', description: `Late check-out until ${fmt.time(v.time)}`, qty: 1, rate: v.fee });
      App.log(`Late check-out approved for ${b.id} until ${fmt.time(v.time)}.`, 'bi-clock-history');
      Store.save();
      UI.toast(`Late check-out until ${fmt.time(v.time)} approved${!v.waive && v.fee > 0 ? ' · ' + fmt.money(v.fee) + ' posted to folio' : ' · fee waived'}.`, 'success', 'Late check-out');
      App.refresh();
    });
  }

  function earlyCheckin(b) {
    const T = DU.today();
    const fee = Math.round(b.rooms.reduce((s, r) => s + r.rate, 0) * (DB.settings.earlyCheckInFee || 50) / 100);
    const future = b.checkIn > T;
    UI.prompt({
      title: 'Early Check-in', icon: 'bi-alarm', tone: 'teal', confirmText: 'Continue to Check-in',
      message: future ? `Booking arrives on <b>${fmt.date(b.checkIn)}</b>. Checking in today moves the arrival to ${fmt.date(T)} and adds ${DU.diff(T, b.checkIn)} night(s) to the stay (subject to room availability).` : `Guest is arriving before the standard check-in time of ${fmt.time(DB.settings.checkInTime)}.`,
      fields: [
        { name: 'fee', label: `Early check-in fee (৳) — ${DB.settings.earlyCheckInFee}% policy`, type: 'number', col: 6, value: future ? 0 : fee, min: 0 },
        { name: 'waive', label: 'Waive fee', type: 'checkbox', col: 6, value: false }
      ]
    }).then(v => {
      if (!v) return;
      if (future) {
        const blocked = b.rooms.find(r => !Engine.isFree(r.roomId, T, b.checkOut, b.id));
        if (blocked) return UI.toast(`Room ${roomOf(blocked.roomId).number} is not free from today. Change the room first.`, 'error', 'Early check-in not possible');
      }
      App.open.checkin(b.id, { earlyFee: v.waive ? 0 : (v.fee || 0) });
    });
  }

  App.register('frontdesk', { title: 'Front Desk', sub: 'Arrivals, departures & in-house guests', render });
  App.open.newRequest = newRequest;
  App.on('fd-checkin', el => App.open.checkin(el.dataset.id));
  App.on('fd-checkout', el => App.open.checkout(el.dataset.id));
  App.on('fd-early', el => earlyCheckin(find('bookings', el.dataset.id)));
  App.on('fd-late', el => lateCheckout(find('bookings', el.dataset.id)));
  App.on('fd-room', el => App.open.changeRoom(el.dataset.id, () => App.refresh()));
  App.on('fd-extend', el => App.open.modifyBooking(el.dataset.id, () => App.refresh()));
  App.on('fd-folio', el => Charges.open({ bookingId: el.dataset.id, onDone: () => App.refresh() }));
  App.on('fd-pay', el => Pay.open({ bookingId: el.dataset.id, onDone: () => App.refresh() }));
  App.on('fd-slip', el => Docs.checkinSlip(find('bookings', el.dataset.id)));
  App.on('fd-invoice', el => Docs.invoice(find('bookings', el.dataset.id)));
  App.on('fd-req-new', el => newRequest(el.dataset.id));
  App.on('fd-req-start', el => { const r = DB.guestRequests.find(x => x.id === el.dataset.id); r.status = 'In Progress'; Store.save(); UI.toast(`${r.id} is now in progress.`, 'info', 'Request updated'); App.refresh(); });
  App.on('fd-req-done', el => { const r = DB.guestRequests.find(x => x.id === el.dataset.id); r.status = 'Completed'; r.completedAt = DU.now(); App.log(`Guest request ${r.id} completed (Room ${r.roomNumber}).`, 'bi-check2-circle'); Store.save(); UI.toast(`${r.id} marked as completed.`, 'success', 'Request completed'); App.refresh(); });
  App.on('fd-req-del', async el => { if (await UI.confirm({ title: 'Delete request', heading: 'Delete this guest request?', message: 'This removes the request from the log.', danger: true, confirmText: 'Delete' })) { DB.guestRequests = DB.guestRequests.filter(x => x.id !== el.dataset.id); Store.save(); UI.toast('Request deleted.', 'success'); App.refresh(); } });
})();
