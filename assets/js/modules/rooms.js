/* =====================================================================
   Room Management — list · floor grid · availability · room drawer
   ===================================================================== */
(function () {
  'use strict';
  const slug = s => String(s || '').toLowerCase().replace(/ /g, '-');
  const floorName = id => (find('floors', id) || {}).name || id;
  const catOf = name => DB.categories.find(c => c.name === name) || { grad: 'linear-gradient(135deg,#64748b,#94a3b8)', icon: 'bi-door-open', size: '' };
  const ST_ICON = { Available: 'bi-check-circle', Reserved: 'bi-bookmark-fill', Occupied: 'bi-person-fill', Dirty: 'bi-bucket', Cleaning: 'bi-stars', Maintenance: 'bi-tools', 'Out of Service': 'bi-slash-circle' };
  const ST_HEX = { Available: '#16a34a', Reserved: '#2563eb', Occupied: '#4338ca', Dirty: '#ea7a12', Cleaning: '#c98a04', Maintenance: '#dc2626', 'Out of Service': '#64748b' };
  const hasHistory = id => DB.bookings.some(b => b.rooms.some(x => x.roomId === id));
  const activeOn = id => DB.bookings.some(b => Engine.ACTIVE.includes(b.status) && b.rooms.some(x => x.roomId === id));

  /* ---------- tile (shared with floors) ---------- */
  function tile(r, opts = {}) {
    const b = r.status === 'Occupied' ? Engine.currentBooking(r.id) : (r.status === 'Reserved' ? Engine.nextBooking(r.id) : null);
    const g = b ? Engine.guest(b) : null;
    return `<div class="room-tile rs-${slug(r.status)}${opts.selected ? ' selected' : ''}" data-room="${r.id}" title="Room ${r.number} · ${esc(r.category)} · ${r.status}${g ? ' · ' + esc(g.name) : ''}">
      <i class="bi ${ST_ICON[r.status] || 'bi-door-open'} rt-ic"></i><div class="rt-no">${r.number}</div><div class="rt-cat">${esc(r.category)}</div>
      <div class="rt-st">${esc(r.status)}</div>${g ? `<div class="rt-guest">${esc(g.name)}${g.vip ? ' ★' : ''}</div>` : `<div class="rt-guest">${fmt.moneyShort(r.basePrice)}</div>`}</div>`;
  }
  const legend = () => `<div class="legend">${C.ROOM_STATUSES.map(s => `<span><i class="sw" style="background:${ST_HEX[s]}"></i>${s}</span>`).join('')}</div>`;

  /* ======================= PAGE ======================= */
  function render(view, params) {
    let tab = params.tab || (params.status ? 'list' : 'list');
    const by = s => DB.rooms.filter(r => r.status === s).length;
    view.innerHTML = `
      <div class="page-head"><div><h1>Room Management</h1><div class="ph-sub">${DB.rooms.length} rooms across ${DB.floors.filter(f => DB.rooms.some(r => r.floorId === f.id)).length} floors · ${DB.categories.length} categories</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-act="rm-cats"><i class="bi bi-tags"></i>Room Categories</button><button class="btn btn-outline" data-nav="calendar"><i class="bi bi-calendar-week"></i>Calendar</button><button class="btn btn-primary" data-act="rm-add"><i class="bi bi-plus-lg"></i>Add Room</button></div></div>
      <div class="mini-stats mb-3" id="rmStats">${C.ROOM_STATUSES.map(s => `<div class="mini-stat" style="cursor:pointer;border-left:3px solid ${ST_HEX[s]}" data-stf="${s}"><div class="l"><i class="bi ${ST_ICON[s]}" style="color:${ST_HEX[s]}"></i> ${s}</div><div class="v">${by(s)}</div></div>`).join('')}</div>
      <div class="card">
        ${UI.tabs([{ key: 'list', label: 'Room List', icon: 'bi-list-ul' }, { key: 'grid', label: 'Floor-wise Overview', icon: 'bi-grid-3x3-gap' }, { key: 'availability', label: 'Availability Search', icon: 'bi-search' }, { key: 'calendar', label: 'Availability Calendar', icon: 'bi-calendar3' }], tab)}
        <div id="rmBody"></div>
      </div>`;
    const body = $('#rmBody', view);
    let api = null;
    const draw = (initStatus) => {
      history.replaceState(null, '', '#/rooms?tab=' + tab);
      body.innerHTML = '';
      if (tab === 'list') api = listTab(body, initStatus != null ? initStatus : (params.status || ''));
      else if (tab === 'grid') gridTab(body, initStatus || '');
      else if (tab === 'availability') availTab(body);
      else calTab(body);
    };
    UI.bindTabs(view, k => { tab = k; draw(); });
    $$('[data-stf]', view).forEach(el => el.onclick = () => {
      if (tab === 'list' && api) { api.setFilter('status', el.dataset.stf); return; }
      tab = tab === 'grid' ? 'grid' : 'list';
      $$('.tab[data-tab]', view).forEach(x => x.classList.toggle('active', x.dataset.tab === tab));
      draw(el.dataset.stf);
    });
    draw();
  }

  function listTab(body, status) {
    return UI.table(body, {
      data: () => DB.rooms,
      search: r => r.number + ' ' + r.name + ' ' + r.category + ' ' + r.type,
      searchPlaceholder: 'Search room number, name, category...',
      filters: [
        { key: 'floorId', label: 'All floors', options: DB.floors.filter(f => DB.rooms.some(r => r.floorId === f.id)).map(f => ({ value: f.id, label: f.name })) },
        { key: 'category', label: 'All categories', options: DB.categories.map(c => c.name) },
        { key: 'status', label: 'All statuses', options: C.ROOM_STATUSES, value: status },
        { key: 'wing', label: 'All wings', options: C.WINGS }
      ],
      defaultSort: { key: 'number', dir: 'asc' }, pageSize: 15, exportName: 'rooms',
      onRowClick: r => openRoom(r.id),
      columns: [
        { key: 'number', label: 'Room', sort: r => Number(r.number), render: r => { const c = catOf(r.category); return `<div class="flex items-center gap-2"><div class="li-ic" style="width:34px;height:34px;background:${c.grad};color:#fff"><i class="bi ${c.icon}"></i></div><div><div class="strong" style="font-size:14px">${r.number}</div><div class="xs muted">${esc(r.name)}</div></div></div>`; }, csv: r => r.number },
        { key: 'floorId', label: 'Floor', sort: r => Number(r.floorId.slice(2)), render: r => esc(floorName(r.floorId)), csv: r => floorName(r.floorId) },
        { key: 'wing', label: 'Wing', render: r => `<span class="small">${esc(r.wing)}</span>` },
        { key: 'category', label: 'Category', render: r => `<span class="strong">${esc(r.category)}</span><div class="xs muted">${esc(r.type)}</div>`, csv: r => r.category },
        { key: 'bedType', label: 'Bed' },
        { key: 'maxOcc', label: 'Occupancy', render: r => `<span class="nowrap"><i class="bi bi-person"></i> ${r.adults}A + ${r.children}C</span><div class="xs muted">Max ${r.maxOcc}</div>`, csv: r => r.maxOcc },
        { key: 'basePrice', label: 'Rate / night', cls: 'num', render: r => `<span class="strong">${fmt.money(r.basePrice)}</span>`, csv: r => r.basePrice },
        { key: 'hkStatus', label: 'HK', render: r => UI.badge(r.hkStatus) },
        { key: 'status', label: 'Status', render: r => UI.badge(r.status) },
        { key: 'act', label: '', sortable: false, csv: false, render: r => `<div class="act-group"><button class="act" data-act="rm-view" data-id="${r.id}" title="View"><i class="bi bi-eye"></i></button><button class="act" data-act="rm-edit" data-id="${r.id}" title="Edit"><i class="bi bi-pencil"></i></button><button class="act danger" data-act="rm-del" data-id="${r.id}" title="Delete"><i class="bi bi-trash"></i></button></div>` }
      ]
    });
  }

  function gridTab(body, status) {
    const st = { floor: '', cat: '', status: status || '' };
    body.innerHTML = `<div class="dt-toolbar"><select id="gFloor"><option value="">All floors</option>${DB.floors.filter(f => DB.rooms.some(r => r.floorId === f.id)).map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select>
      <select id="gCat"><option value="">All categories</option>${DB.categories.map(c => `<option>${esc(c.name)}</option>`).join('')}</select>
      <select id="gSt"><option value="">All statuses</option>${C.ROOM_STATUSES.map(s => `<option ${s === st.status ? 'selected' : ''}>${s}</option>`).join('')}</select><div class="dt-spacer"></div>${legend()}</div><div class="card-b" id="gBody"></div>`;
    const draw = () => {
      const floors = DB.floors.filter(f => (!st.floor || f.id === st.floor)).sort((a, b) => b.number - a.number);
      const html = floors.map(f => {
        const rs = DB.rooms.filter(r => r.floorId === f.id && (!st.cat || r.category === st.cat) && (!st.status || r.status === st.status)).sort((a, b) => Number(a.number) - Number(b.number));
        if (!rs.length) return '';
        const all = DB.rooms.filter(r => r.floorId === f.id);
        const occ = all.filter(r => r.status === 'Occupied').length;
        return `<div class="floor-block"><div class="fb-h"><h4><i class="bi bi-layers c-teal"></i>${esc(f.name)} <span class="small muted fw-6">· ${all.length} rooms · ${all.length ? Math.round(occ / all.length * 100) : 0}% occupied</span></h4>
          <div class="status-bar" style="width:220px">${C.ROOM_STATUSES.map(s => { const n = all.filter(r => r.status === s).length; return n ? `<span title="${s}: ${n}" style="width:${n / all.length * 100}%;background:${ST_HEX[s]}"></span>` : ''; }).join('')}</div></div>
          <div class="room-grid">${rs.map(r => tile(r)).join('')}</div></div>`;
      }).join('');
      $('#gBody', body).innerHTML = html || UI.empty('bi-door-closed', 'No rooms match the filters');
    };
    $('#gFloor', body).onchange = e => { st.floor = e.target.value; draw(); };
    $('#gCat', body).onchange = e => { st.cat = e.target.value; draw(); };
    $('#gSt', body).onchange = e => { st.status = e.target.value; draw(); };
    body.addEventListener('click', e => { const t = e.target.closest('[data-room]'); if (t) openRoom(t.dataset.room); });
    draw();
  }

  function availTab(body) {
    const T = DU.today();
    const st = { from: T, to: DU.add(T, 2), cat: '', adults: 2 };
    body.innerHTML = `<div class="card-b"><div class="form-grid" style="align-items:end">
      ${UI.field({ name: 'from', label: 'Check-in', type: 'date', col: 3, value: st.from, min: T })}
      ${UI.field({ name: 'to', label: 'Check-out', type: 'date', col: 3, value: st.to, min: DU.add(T, 1) })}
      ${UI.field({ name: 'cat', label: 'Category', type: 'select', col: 3, options: [{ value: '', label: 'All categories' }].concat(DB.categories.map(c => c.name)) })}
      ${UI.field({ name: 'adults', label: 'Adults', type: 'number', col: 2, value: 2, min: 1 })}
      <div class="col-1"><button class="btn btn-primary btn-block" id="avGo" title="Search"><i class="bi bi-search"></i></button></div></div><div id="avRes" class="mt-3"></div></div>`;
    const run = () => {
      const v = UI.readForm(body);
      st.from = v.from || T; st.to = v.to > st.from ? v.to : DU.add(st.from, 1); st.cat = v.cat; st.adults = v.adults || 1;
      $('input[name=to]', body).value = st.to;
      const list = Engine.available(st.from, st.to, { category: st.cat || undefined }).filter(r => r.maxOcc >= Math.min(st.adults, 6) || st.adults > 6);
      const nights = DU.diff(st.from, st.to);
      const byCat = groupBy(list, 'category');
      $('#avRes', body).innerHTML = `
        <div class="grid g-1-2" style="gap:18px">
          <div><div class="lbl mb-1">Summary by category · ${nights} night(s)</div>
            <table class="dt compact"><thead><tr><th>Category</th><th class="num">Free</th><th class="num">From</th><th></th></tr></thead><tbody>
            ${DB.categories.map(c => { const rs = byCat[c.name] || []; return `<tr><td class="strong">${esc(c.name)}</td><td class="num">${rs.length ? `<span class="c-green fw-7">${rs.length}</span>` : '<span class="muted">0</span>'}</td><td class="num">${rs.length ? fmt.money(Math.min(...rs.map(r => r.basePrice))) : '—'}</td><td class="text-right">${rs.length ? `<button class="btn btn-xs btn-soft" data-bookcat="${esc(c.name)}">Book</button>` : ''}</td></tr>`; }).join('')}
            </tbody></table></div>
          <div><div class="flex justify-between items-center mb-1"><div class="lbl">${list.length} rooms available · ${fmt.date(st.from)} → ${fmt.date(st.to)}</div><span class="xs muted">Click a room to start a booking</span></div>
            <div class="room-pick-grid" style="max-height:480px">${list.map(r => `<div class="rp-card" data-bookroom="${r.id}"><div class="rp-no">${r.number}</div><div class="rp-cat">${esc(r.category)}</div><div class="xs muted">${esc(r.type)} · ${esc(r.bedType)} · <i class="bi bi-person"></i>${r.maxOcc}</div><div class="rp-price">${fmt.money(r.basePrice)}<span class="xs muted"> × ${nights} = ${fmt.moneyShort(r.basePrice * nights)}</span></div></div>`).join('') || UI.empty('bi-door-closed', 'No rooms available', 'Try other dates or categories.')}</div></div>
        </div>`;
    };
    $('#avGo', body).onclick = run;
    $$('input,select', body).forEach(el => el.addEventListener('change', run));
    body.addEventListener('click', e => {
      const r = e.target.closest('[data-bookroom]'); if (r) return App.open.newBooking({ roomId: r.dataset.bookroom, checkIn: st.from, checkOut: st.to });
      const c = e.target.closest('[data-bookcat]'); if (c) return App.open.newBooking({ category: c.dataset.bookcat, checkIn: st.from, checkOut: st.to });
    });
    run();
  }

  function calTab(body) {
    const T = DU.today();
    const st = { floor: DB.floors.find(f => DB.rooms.some(r => r.floorId === f.id)).id, start: T, days: 14 };
    body.innerHTML = `<div class="dt-toolbar"><select id="cFloor">${DB.floors.filter(f => DB.rooms.some(r => r.floorId === f.id)).map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select>
      <div class="seg" id="cDays"><button class="active" data-d="14">14 days</button><button data-d="30">30 days</button></div>
      <input type="date" id="cStart" value="${T}" style="width:auto">
      <div class="dt-spacer"></div><div class="legend"><span><i class="sw" style="background:var(--green-50);border:1px solid var(--green)"></i>Free</span><span><i class="sw" style="background:#2563eb"></i>Reserved</span><span><i class="sw" style="background:#0f9e99"></i>In-house</span><span><i class="sw" style="background:#94a3b8"></i>Departed</span><span><i class="sw" style="background:#dc2626"></i>Blocked</span></div>
      <button class="btn btn-outline btn-sm" data-nav="calendar"><i class="bi bi-calendar-week"></i>Full Calendar</button></div><div class="table-wrap" id="cBody"></div>`;
    const draw = () => {
      const rooms = DB.rooms.filter(r => r.floorId === st.floor).sort((a, b) => Number(a.number) - Number(b.number));
      const days = []; for (let i = 0; i < st.days; i++) days.push(DU.add(st.start, i));
      const cell = (r, d) => {
        const b = Engine.roomBookingOn(r.id, d);
        if (b) { const col = b.status === 'Checked-in' ? '#0f9e99' : (b.status === 'Checked-out' ? '#94a3b8' : '#2563eb'); return `<td class="ac-cell" data-bk="${b.id}" title="${b.id} · ${esc(Engine.guest(b).name)}" style="background:${col}"></td>`; }
        if (['Maintenance', 'Out of Service'].includes(r.status) && d >= T && d <= DU.add(T, 2)) return `<td class="ac-cell" title="${r.status}" style="background:repeating-linear-gradient(45deg,#dc2626,#dc2626 3px,#f87171 3px,#f87171 6px)"></td>`;
        return `<td class="ac-cell ac-free" data-free="${r.id}|${d}" title="Free — click to book"></td>`;
      };
      $('#cBody', body).innerHTML = `<table class="dt compact avail-cal"><thead><tr><th style="min-width:130px">Room</th>${days.map(d => `<th class="text-center ${d === T ? 'ac-today' : ''}" style="padding:6px 2px">${fmt.day(d).slice(0, 2)}<div style="font-size:12px;color:var(--text)">${d.slice(8)}</div></th>`).join('')}</tr></thead>
        <tbody>${rooms.map(r => `<tr><td><span class="strong">${r.number}</span> <span class="xs muted">${esc(r.category)}</span></td>${days.map(d => cell(r, d)).join('')}</tr>`).join('')}</tbody>
        <tfoot><tr><td>Free rooms</td>${days.map(d => `<td class="text-center small">${rooms.filter(r => !Engine.roomBookingOn(r.id, d)).length}</td>`).join('')}</tr></tfoot></table>`;
    };
    $('#cFloor', body).onchange = e => { st.floor = e.target.value; draw(); };
    $('#cStart', body).onchange = e => { st.start = e.target.value || T; draw(); };
    $$('#cDays button', body).forEach(b => b.onclick = () => { $$('#cDays button', body).forEach(x => x.classList.toggle('active', x === b)); st.days = +b.dataset.d; draw(); });
    body.addEventListener('click', e => {
      const b = e.target.closest('[data-bk]'); if (b) return App.open.booking(b.dataset.bk);
      const f = e.target.closest('[data-free]'); if (f) { const [rid, d] = f.dataset.free.split('|'); if (d < T) return UI.toast('Bookings cannot be created for past dates.', 'warning'); App.open.newBooking({ roomId: rid, checkIn: d, checkOut: DU.add(d, 1) }); }
    });
    draw();
  }

  /* ======================= ROOM DRAWER ======================= */
  function openRoom(id) {
    if (!find('rooms', id)) return UI.toast('Room not found.', 'error');
    const m = UI.drawer({ size: 'lg', title: 'Room', icon: 'bi-door-open', body: '<div id="rdB"></div>', footer: '<div id="rdF" class="flex wrap gap-1" style="width:100%;justify-content:flex-end"></div>' });
    const draw = () => {
      const r = find('rooms', id); if (!r) { m.close(); return; }
      const c = catOf(r.category), T = DU.today();
      const cur = Engine.currentBooking(r.id), nxt = Engine.nextBooking(r.id);
      const tickets = DB.maintenance.filter(x => x.roomId === r.id && x.status !== 'Completed');
      const hist = DB.bookings.filter(b => b.rooms.some(x => x.roomId === r.id) && ['Checked-out', 'Checked-in'].includes(b.status)).sort((a, b) => b.checkIn.localeCompare(a.checkIn)).slice(0, 5);
      m.setTitle(`Room ${r.number} ${UI.badge(r.status)}<div class="mh-sub">${esc(r.name)} · ${esc(floorName(r.floorId))} · ${esc(r.wing)}</div>`);
      const photos = r.photos || [];
      const days = []; for (let i = 0; i < 14; i++) days.push(DU.add(T, i));
      const bookCard = (b, label) => { const g = Engine.guest(b); const cc = Engine.calc(b); return `<div class="card hoverable mb-2" data-bk="${b.id}"><div class="card-b flex items-center gap-2" style="padding:12px">${UI.avatar(g.name, 'avatar-sm')}<div class="flex-1"><div class="xs muted fw-6" style="text-transform:uppercase;letter-spacing:.5px">${label}</div><div class="fw-7">${esc(g.name)}${UI.vip(g)}</div><div class="xs muted">${b.id} · ${fmt.date(b.checkIn)} → ${fmt.date(b.checkOut)} · ${b.adults}A${b.children ? ' ' + b.children + 'C' : ''}</div></div><div class="text-right">${UI.badge(b.status)}<div class="xs fw-7 mt-1 ${cc.due > 0 ? 'c-red' : 'c-green'}">${cc.due > 0 ? 'Due ' + fmt.money(cc.due) : 'Settled'}</div></div></div></div>`; };
      $('#rdB', m.body).innerHTML = `
        <div class="grid g-3-2 mb-3" style="gap:14px">
          <div>${photos.length ? `<div class="room-img" style="background:url(${photos[0]}) center/cover"><span class="ri-label">Room ${r.number}</span></div>` : `<div class="room-img" style="background:${c.grad}"><i class="bi ${c.icon}"></i><span class="ri-label">${esc(r.category)} · ${esc(r.type)}</span></div>`}
            <div class="thumbs">${[0, 1, 2, 3].map(i => photos[i + 1] ? `<div style="background:url(${photos[i + 1]}) center/cover"></div>` : `<div style="background:${c.grad};filter:hue-rotate(${i * 12}deg) brightness(${0.9 + i * 0.05})"><i class="bi ${['bi-tv', 'bi-droplet', 'bi-water', 'bi-cup-hot'][i]}"></i></div>`).join('')}</div></div>
          <div><div class="kv-grid" style="grid-template-columns:1fr 1fr">
            <div><div class="k">Category</div><div class="v">${esc(r.category)}</div></div><div><div class="k">Room type</div><div class="v">${esc(r.type)}</div></div>
            <div><div class="k">Bed type</div><div class="v">${esc(r.bedType)}</div></div><div><div class="k">Size</div><div class="v">${c.size ? c.size + ' sq ft' : '—'}</div></div>
            <div><div class="k">Capacity</div><div class="v">${r.adults} adults · ${r.children} child</div></div><div><div class="k">Max occupancy</div><div class="v">${r.maxOcc} persons</div></div>
            <div><div class="k">Rate / night</div><div class="v c-teal">${fmt.money(r.basePrice)}</div></div><div><div class="k">Extra person</div><div class="v">${fmt.money(r.extraPersonCharge)}</div></div>
            <div><div class="k">Extra bed</div><div class="v">${r.extraBedCharge ? fmt.money(r.extraBedCharge) : 'N/A'}</div></div><div><div class="k">Housekeeping</div><div class="v">${UI.badge(r.hkStatus)}</div></div>
          </div>
          <div class="field mt-3"><label>Change room status</label><div class="input-group"><select class="select" id="rdSt" style="border-radius:9px 0 0 9px">${C.ROOM_STATUSES.map(s => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}</select><button class="btn btn-teal" id="rdStGo">Update</button></div></div></div>
        </div>
        ${cur ? bookCard(cur, 'Current guest (in-house)') : ''}${nxt ? bookCard(nxt, 'Next reservation') : ''}
        ${!cur && !nxt ? '<div class="alert alert-teal small mb-2"><i class="bi bi-calendar-check"></i><span>No current guest or upcoming reservation for this room.</span></div>' : ''}
        <div class="lbl mb-1 mt-2">Next 14 days</div>
        <div class="avail-strip mb-3">${days.map(d => { const b = Engine.roomBookingOn(r.id, d); const blocked = !b && ['Maintenance', 'Out of Service'].includes(r.status) && d <= DU.add(T, 2); const cls = b ? (b.status === 'Checked-in' ? 'as-in' : 'as-res') : (blocked ? 'as-block' : 'as-free'); return `<div class="as-day ${cls}" ${b ? `data-bk="${b.id}"` : `data-freeday="${d}"`} title="${fmt.date(d)}${b ? ' · ' + esc(Engine.guest(b).name) : (blocked ? ' · ' + r.status : ' · Free')}"><div class="as-dw">${fmt.day(d).slice(0, 2)}</div><div class="as-dn">${d.slice(8)}</div></div>`; }).join('')}</div>
        ${tickets.length ? `<div class="lbl mb-1">Open maintenance</div>${tickets.map(t => `<div class="alert alert-danger small mb-1" style="cursor:pointer" data-mt="${t.id}"><i class="bi bi-tools"></i><span class="flex-1"><b>${esc(t.title)}</b> · ${esc(t.category)} · ${t.priority} · ${t.status}</span></div>`).join('')}` : ''}
        <div class="lbl mb-1 mt-2">Amenities</div><div class="chips mb-3">${(r.amenities || []).map(a => `<span class="chip"><i class="bi bi-check2 c-teal"></i>${esc(a)}</span>`).join('') || '<span class="muted small">None listed</span>'}</div>
        <div class="lbl mb-1">Description</div><p class="text-2 small mb-3">${esc(r.description || '—')}</p>
        ${hist.length ? `<div class="lbl mb-1">Recent stays</div><div class="list">${hist.map(b => `<div class="list-item clickable" data-bk="${b.id}" style="padding:8px 4px"><div class="li-main"><div class="li-t">${esc(Engine.guest(b).name)}</div><div class="li-s">${b.id} · ${fmt.date(b.checkIn)} → ${fmt.date(b.checkOut)}</div></div>${UI.badge(b.status)}</div>`).join('')}</div>` : ''}`;
      const body = $('#rdB', m.body);
      body.onclick = e => {
        const b = e.target.closest('[data-bk]'); if (b) return App.open.booking(b.dataset.bk);
        const f = e.target.closest('[data-freeday]'); if (f) return App.open.newBooking({ roomId: r.id, checkIn: f.dataset.freeday, checkOut: DU.add(f.dataset.freeday, 1) });
        const t = e.target.closest('[data-mt]'); if (t && App.open.maintenance) return App.open.maintenance(t.dataset.mt, after);
      };
      $('#rdStGo', body).onclick = () => setStatus(r, $('#rdSt', body).value, after);
      const btn = (idd, label, icon, cls = 'btn-outline') => `<button class="btn btn-sm ${cls}" id="${idd}"><i class="bi ${icon}"></i>${label}</button>`;
      const acts = [btn('rdDel', 'Delete', 'bi-trash', 'btn-soft-danger'), btn('rdEdit', 'Edit', 'bi-pencil'), btn('rdMt', 'Maintenance Request', 'bi-tools')];
      if (!['Out of Service', 'Occupied'].includes(r.status)) acts.push(btn('rdOos', 'Mark Out of Service', 'bi-slash-circle'));
      if (['Dirty', 'Cleaning', 'Maintenance', 'Out of Service'].includes(r.status)) acts.push(btn('rdAvail', 'Mark Available', 'bi-check-circle', 'btn-success'));
      if (!['Maintenance', 'Out of Service'].includes(r.status)) acts.push(btn('rdBook', 'Book this Room', 'bi-calendar-plus', 'btn-primary'));
      $('#rdF', m.el).innerHTML = acts.join('');
      const on = (k, fn) => { const el = m.el.querySelector('#' + k); if (el) el.onclick = fn; };
      on('rdDel', () => deleteRoom(r.id, () => { m.close(); App.refresh(); }));
      on('rdEdit', () => roomForm(r.id, after));
      on('rdMt', () => App.open.newMaintenance ? App.open.newMaintenance({ roomId: r.id }, after) : App.go('maintenance'));
      on('rdOos', () => markOOS(r, after));
      on('rdAvail', () => markAvailable(r, after));
      on('rdBook', () => { m.close(); App.open.newBooking({ roomId: r.id }); });
    };
    const after = () => { draw(); App.refresh(); };
    draw();
    return m;
  }

  function setStatus(r, status, done) {
    if (status === r.status) return UI.toast('Room is already ' + status + '.', 'info');
    if (status === 'Occupied' && !Engine.currentBooking(r.id)) return UI.toast('A room becomes Occupied only through guest check-in.', 'warning', 'Use check-in');
    if (r.status === 'Occupied' && status !== 'Occupied') return UI.toast('Room is occupied by an in-house guest. Check the guest out or move them first.', 'error', 'Room occupied');
    if (status === 'Reserved') return UI.toast('Rooms are reserved automatically by today\'s bookings.', 'warning');
    const res = Engine.setRoomStatus(r.id, status, 'manual update');
    if (!res.ok) return UI.toast(res.error || 'Could not update status.', 'error');
    if (status === 'Dirty') Engine.createHkTask(r.id, 'Checkout Cleaning', 'Medium', 'Marked dirty manually');
    Store.save();
    UI.toast(`Room ${r.number} is now ${r.status}.`, 'success', 'Status updated');
    done && done();
  }
  async function markOOS(r, done) {
    if (Engine.currentBooking(r.id)) return UI.toast('Room is occupied — move or check out the guest first.', 'error');
    const v = await UI.prompt({ title: 'Mark Out of Service', icon: 'bi-slash-circle', tone: 'red', confirmText: 'Mark Out of Service', danger: true, message: `Room <b>${r.number}</b> will be removed from sale. Upcoming reservations should be moved to another room.`, fields: [{ name: 'reason', label: 'Reason', type: 'select', col: 12, options: ['Renovation', 'Major repair', 'Pest control', 'Deep cleaning', 'Water damage', 'Safety inspection', 'Other'] }, { name: 'ticket', label: 'Create maintenance ticket', type: 'checkbox', col: 12, value: true }] });
    if (!v) return;
    Engine.setRoomStatus(r.id, 'Out of Service', v.reason);
    if (v.ticket) {
      DB.maintenance.push({ id: 'MT-' + Seq.next('mt', 400), roomId: r.id, equipment: '', title: v.reason + ' — Room ' + r.number, category: 'Civil / Structural', priority: 'High', status: 'Open', estimatedCost: 0, actualCost: 0, technicianId: 'EMP-014', reportedAt: DU.now(), dueDate: DU.add(DU.today(), 3), completedAt: null, outOfService: true, reportedBy: 'EMP-001', description: '', notes: '' });
      Store.save();
    }
    const up = DB.bookings.filter(b => ['Pending', 'Confirmed'].includes(b.status) && b.rooms.some(x => x.roomId === r.id) && b.checkIn <= DU.add(DU.today(), 7));
    UI.toast(`Room ${r.number} marked Out of Service.${up.length ? ' ' + up.length + ' upcoming booking(s) need a room change.' : ''}`, up.length ? 'warning' : 'success', 'Room blocked');
    App.notify(`Room ${r.number} marked Out of Service (${v.reason}).`, 'bi-slash-circle', 'red', 'maintenance');
    done && done();
  }
  async function markAvailable(r, done) {
    const tickets = DB.maintenance.filter(x => x.roomId === r.id && x.status !== 'Completed');
    const ok = await UI.confirm({ title: 'Mark Available', heading: `Return Room ${r.number} to sale?`, message: tickets.length ? `${tickets.length} open maintenance ticket(s) will be marked <b>Completed</b>.` : 'The room will be shown as vacant and ready to sell.', confirmText: 'Mark Available', icon: 'bi-check-circle' });
    if (!ok) return;
    tickets.forEach(t => { t.status = 'Completed'; t.completedAt = DU.now(); t.actualCost = t.actualCost || t.estimatedCost; t.outOfService = false; });
    const res = Engine.setRoomStatus(r.id, 'Available', 'returned to service');
    if (!res.ok) return UI.toast(res.error, 'error');
    r.hkStatus = 'Inspected';
    DB.hkTasks.filter(t => t.roomId === r.id && !['Clean', 'Inspected'].includes(t.status)).forEach(t => { t.status = 'Inspected'; t.completedAt = t.completedAt || DU.now(); t.inspectedAt = DU.now(); t.inspectedBy = 'EMP-011'; });
    Store.save();
    UI.toast(`Room ${r.number} is now ${r.status} and ready to sell.`, 'success', 'Room available');
    done && done();
  }

  /* ======================= ADD / EDIT ======================= */
  function resizeImage(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => { const img = new Image(); img.onload = () => { const s = Math.min(1, 640 / img.width); const cv = document.createElement('canvas'); cv.width = img.width * s; cv.height = img.height * s; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); res(cv.toDataURL('image/jpeg', 0.72)); }; img.onerror = rej; img.src = fr.result; };
      fr.onerror = rej; fr.readAsDataURL(file);
    });
  }
  function roomForm(id, done) {
    const r = id ? find('rooms', id) : null;
    const cat0 = DB.categories[0];
    const v0 = r || { number: '', name: '', floorId: 'F-1', wing: C.WINGS[0], category: cat0.name, type: 'Sea View', bedType: cat0.bed, maxOcc: cat0.maxOcc, adults: cat0.adults, children: cat0.children, basePrice: cat0.basePrice, extraPersonCharge: cat0.extraPerson, extraBedCharge: cat0.extraBed, amenities: cat0.amenities.slice(), description: cat0.description, status: 'Available', smoking: false, photos: [] };
    let photos = (v0.photos || []).slice();
    const occupied = r && ['Occupied', 'Reserved'].includes(r.status);
    const m = UI.modal({
      title: r ? 'Edit Room ' + r.number : 'Add New Room', icon: r ? 'bi-pencil-square' : 'bi-plus-square', size: 'lg',
      body: UI.form([
        { section: 'Identification', icon: 'bi-door-open' },
        { name: 'number', label: 'Room number', required: true, col: 3, value: v0.number, placeholder: 'e.g. 121' },
        { name: 'name', label: 'Room name', col: 5, value: v0.name, placeholder: 'e.g. Sea View Deluxe' },
        { name: 'floorId', label: 'Floor', type: 'select', col: 4, value: v0.floorId, options: DB.floors.slice().sort((a, b) => a.number - b.number).map(f => ({ value: f.id, label: f.name })) },
        { name: 'wing', label: 'Building / wing', type: 'select', col: 4, value: v0.wing, options: C.WINGS.concat(['Main Building', 'Garden Villa Block']) },
        { name: 'category', label: 'Room category', type: 'select', col: 4, value: v0.category, options: DB.categories.map(c => c.name) },
        { name: 'type', label: 'Room type / view', type: 'select', col: 4, value: v0.type, options: C.ROOM_TYPES },
        { section: 'Capacity & beds', icon: 'bi-people' },
        { name: 'bedType', label: 'Bed type', type: 'select', col: 3, value: v0.bedType, options: C.BED_TYPES },
        { name: 'maxOcc', label: 'Max occupancy', type: 'number', col: 3, value: v0.maxOcc, min: 1 },
        { name: 'adults', label: 'Adult capacity', type: 'number', col: 3, value: v0.adults, min: 1 },
        { name: 'children', label: 'Child capacity', type: 'number', col: 3, value: v0.children, min: 0 },
        { section: 'Pricing (BDT)', icon: 'bi-cash' },
        { name: 'basePrice', label: 'Base price / night', type: 'money', col: 4, value: v0.basePrice, required: true, min: 0 },
        { name: 'extraPersonCharge', label: 'Extra person charge', type: 'money', col: 4, value: v0.extraPersonCharge, min: 0 },
        { name: 'extraBedCharge', label: 'Extra bed charge', type: 'money', col: 4, value: v0.extraBedCharge, min: 0 },
        { section: 'Status & details', icon: 'bi-info-circle' },
        { name: 'status', label: 'Room status', type: 'select', col: 4, value: v0.status, options: occupied ? [v0.status] : ['Available', 'Dirty', 'Cleaning', 'Maintenance', 'Out of Service'], hint: occupied ? 'Status is controlled by the active booking' : '' },
        { name: 'smoking', label: 'Smoking room', type: 'switch', col: 4, value: v0.smoking, text: 'Smoking permitted' },
        { name: 'description', label: 'Room description', type: 'textarea', col: 12, rows: 2, value: v0.description },
        { name: 'amenities', label: 'Room amenities', type: 'checks', col: 12, value: v0.amenities, options: C.AMENITIES },
        `<div class="field col-12"><label>Room images</label><div class="upload-zone" id="upZone"><i class="bi bi-cloud-arrow-up" style="font-size:26px"></i><div class="fw-6 mt-1">Click to upload room photos</div><div class="xs">JPG / PNG · up to 5 images · resized automatically</div></div><input type="file" id="upFile" accept="image/*" multiple hidden><div class="thumbs" id="upThumbs"></div></div>`
      ]),
      buttons: [{ label: 'Cancel', onClick: x => x.close() }, { label: r ? 'Save Changes' : 'Add Room', cls: 'btn-primary', icon: 'bi-check-lg', onClick: x => save(x) }]
    });
    const drawThumbs = () => { $('#upThumbs', m.body).innerHTML = photos.map((p, i) => `<div style="background:url(${p}) center/cover;position:relative"><button class="act danger" data-rmp="${i}" style="position:absolute;top:3px;right:3px;width:22px;height:22px;font-size:11px"><i class="bi bi-x"></i></button></div>`).join(''); };
    drawThumbs();
    $('#upZone', m.body).onclick = () => $('#upFile', m.body).click();
    $('#upFile', m.body).onchange = async e => {
      const files = Array.from(e.target.files).slice(0, 5 - photos.length);
      for (const f of files) { try { photos.push(await resizeImage(f)); } catch (err) { UI.toast('One image could not be read.', 'warning'); } }
      drawThumbs(); e.target.value = '';
    };
    $('#upThumbs', m.body).onclick = e => { const b = e.target.closest('[data-rmp]'); if (b) { photos.splice(+b.dataset.rmp, 1); drawThumbs(); } };
    $('select[name=category]', m.body).onchange = e => {
      const c = DB.categories.find(x => x.name === e.target.value); if (!c) return;
      const set = (n, v) => { const el = $(`[name=${n}]`, m.body); if (el) el.value = v; };
      set('bedType', c.bed); set('maxOcc', c.maxOcc); set('adults', c.adults); set('children', c.children); set('basePrice', c.basePrice); set('extraPersonCharge', c.extraPerson); set('extraBedCharge', c.extraBed);
      if (!r) set('description', c.description);
      $$('input[name=amenities]', m.body).forEach(cb => cb.checked = c.amenities.includes(cb.value));
      const nm = $('[name=name]', m.body); if (!nm.value || !r) nm.value = $('[name=type]', m.body).value + ' ' + c.name;
    };
    function save(x) {
      if (!UI.validate(x.body)) return;
      const v = UI.readForm(x.body);
      v.number = String(v.number).trim();
      if (DB.rooms.some(o => o.number === v.number && o.id !== (r && r.id))) return UI.toast(`Room number ${v.number} already exists.`, 'error', 'Duplicate room');
      if (v.adults > v.maxOcc) return UI.toast('Adult capacity cannot exceed maximum occupancy.', 'error');
      const data = { number: v.number, name: v.name || (v.type + ' ' + v.category), floorId: v.floorId, wing: v.wing, category: v.category, type: v.type, bedType: v.bedType, maxOcc: v.maxOcc || 1, adults: v.adults || 1, children: v.children || 0, basePrice: v.basePrice || 0, extraPersonCharge: v.extraPersonCharge || 0, extraBedCharge: v.extraBedCharge || 0, amenities: v.amenities || [], description: v.description, smoking: !!v.smoking, photos };
      if (r) {
        const prev = r.status;
        Object.assign(r, data);
        if (!occupied && v.status !== prev) Engine.setRoomStatus(r.id, v.status, 'edited');
        App.log(`Room ${r.number} details updated.`, 'bi-pencil-square');
        UI.toast(`Room ${r.number} updated successfully.`, 'success', 'Room saved');
      } else {
        const nr = Object.assign({ id: 'R-' + v.number + (find('rooms', 'R-' + v.number) ? '-' + Date.now().toString(36) : ''), images: 4, status: v.status, hkStatus: v.status === 'Available' ? 'Inspected' : 'Dirty', notes: '' }, data);
        DB.rooms.push(nr);
        App.log(`New room ${nr.number} (${nr.category}) added to ${floorName(nr.floorId)}.`, 'bi-plus-square');
        UI.toast(`Room ${nr.number} added to ${floorName(nr.floorId)}.`, 'success', 'Room created');
      }
      try { Store.save(); } catch (e) { /* storage warning shown by store */ }
      x.close(); done && done();
    }
  }
  async function deleteRoom(id, done) {
    const r = find('rooms', id); if (!r) return;
    if (activeOn(id)) return UI.toast(`Room ${r.number} has active or upcoming reservations and cannot be deleted.`, 'error', 'Delete blocked');
    if (hasHistory(id)) {
      const ok = await UI.confirm({ title: 'Room has booking history', heading: `Room ${r.number} cannot be deleted`, message: 'This room has past bookings linked to financial records. You can mark it <b>Out of Service</b> instead to remove it from sale.', confirmText: 'Mark Out of Service', icon: 'bi-shield-lock' });
      if (ok) markOOS(r, done);
      return;
    }
    const ok = await UI.confirm({ title: 'Delete room', heading: `Delete Room ${r.number}?`, message: 'This room will be permanently removed from the inventory. This cannot be undone.', confirmText: 'Delete Room', danger: true });
    if (!ok) return;
    DB.rooms = DB.rooms.filter(x => x.id !== id);
    DB.hkTasks = DB.hkTasks.filter(t => t.roomId !== id);
    App.log(`Room ${r.number} deleted.`, 'bi-trash');
    Store.save();
    UI.toast(`Room ${r.number} deleted.`, 'success', 'Room removed');
    done && done();
  }

  /* ---------- categories ---------- */
  function categories() {
    const m = UI.modal({
      title: 'Room Categories & Rates', icon: 'bi-tags', size: 'xl', sub: 'Default pricing and capacity per category',
      body: `<div class="table-wrap"><table class="dt compact"><thead><tr><th>Category</th><th class="num">Rooms</th><th>Base price</th><th>Extra person</th><th>Extra bed</th><th>Max occ.</th><th>Default bed</th></tr></thead><tbody>
        ${DB.categories.map((c, i) => `<tr><td><div class="flex items-center gap-2"><span class="li-ic" style="width:30px;height:30px;background:${c.grad};color:#fff"><i class="bi ${c.icon}"></i></span><span class="strong">${esc(c.name)}</span></div></td><td class="num">${DB.rooms.filter(r => r.category === c.name).length}</td>
          <td><input class="input" type="number" data-i="${i}" data-k="basePrice" value="${c.basePrice}" style="width:110px"></td><td><input class="input" type="number" data-i="${i}" data-k="extraPerson" value="${c.extraPerson}" style="width:100px"></td>
          <td><input class="input" type="number" data-i="${i}" data-k="extraBed" value="${c.extraBed}" style="width:100px"></td><td><input class="input" type="number" data-i="${i}" data-k="maxOcc" value="${c.maxOcc}" style="width:70px"></td>
          <td><select class="select" data-i="${i}" data-k="bed" style="width:110px">${UI.options(C.BED_TYPES, c.bed)}</select></td></tr>`).join('')}</tbody></table></div>
        <div class="flex justify-between items-center mt-3 wrap gap-2"><label class="check"><input type="checkbox" id="catApply"> Apply new base prices to existing rooms (Sea View rooms +10%)</label><button class="btn btn-outline btn-sm" id="catAdd"><i class="bi bi-plus"></i>Add Category</button></div>`,
      buttons: [{ label: 'Cancel', onClick: x => x.close() }, {
        label: 'Save Categories', cls: 'btn-primary', icon: 'bi-check-lg', onClick: x => {
          $$('[data-k]', x.body).forEach(el => { const c = DB.categories[+el.dataset.i]; c[el.dataset.k] = el.dataset.k === 'bed' ? el.value : (Number(el.value) || 0); });
          let n = 0;
          if ($('#catApply', x.body).checked) DB.rooms.forEach(r => { const c = DB.categories.find(k => k.name === r.category); if (!c) return; r.basePrice = Math.round(c.basePrice * (r.type === 'Sea View' ? 1.1 : 1) / 100) * 100; r.extraPersonCharge = c.extraPerson; r.extraBedCharge = c.extraBed; n++; });
          App.log('Room category rates updated' + (n ? ` (${n} rooms repriced)` : '') + '.', 'bi-tags');
          Store.save(); x.close(); UI.toast(`Category settings saved${n ? ' and ' + n + ' room rates updated' : ''}.`, 'success', 'Categories updated'); App.refresh();
        }
      }]
    });
    $('#catAdd', m.body).onclick = async () => {
      const v = await UI.prompt({ title: 'Add Room Category', icon: 'bi-tag', fields: [{ name: 'name', label: 'Category name', required: true, col: 12 }, { name: 'basePrice', label: 'Base price', type: 'number', required: true, col: 6 }, { name: 'maxOcc', label: 'Max occupancy', type: 'number', value: 2, col: 6 }, { name: 'bed', label: 'Default bed', type: 'select', options: C.BED_TYPES, value: 'King', col: 6 }, { name: 'extraBed', label: 'Extra bed charge', type: 'number', value: 2000, col: 6 }] });
      if (!v) return;
      if (DB.categories.some(c => c.name.toLowerCase() === v.name.toLowerCase())) return UI.toast('A category with this name already exists.', 'error');
      DB.categories.push({ id: 'CAT-' + (DB.categories.length + 1) + '-' + Date.now().toString(36), name: v.name, basePrice: v.basePrice, maxOcc: v.maxOcc || 2, adults: Math.min(2, v.maxOcc || 2), children: 1, bed: v.bed, size: 400, extraPerson: 1500, extraBed: v.extraBed || 0, color: '#0f9e99', grad: 'linear-gradient(135deg,#0f766e,#5eead4)', icon: 'bi-door-open', amenities: ['Air Conditioning', 'Smart TV', 'Free Wi-Fi'], description: '' });
      Store.save(); m.close(); UI.toast(`Category "${v.name}" added.`, 'success'); categories();
    };
  }

  App.register('rooms', { title: 'Rooms', sub: 'Room inventory & status', render });
  App.open.room = id => openRoom(id);
  App.open.roomForm = (id, done) => roomForm(id, done);
  window.RoomUI = { tile, legend, ST_HEX, ST_ICON, slug, setStatus, markAvailable, markOOS };
  App.on('rm-add', () => roomForm(null, () => App.refresh()));
  App.on('rm-cats', () => categories());
  App.on('rm-view', el => openRoom(el.dataset.id));
  App.on('rm-edit', el => roomForm(el.dataset.id, () => App.refresh()));
  App.on('rm-del', el => deleteRoom(el.dataset.id, () => App.refresh()));
})();
