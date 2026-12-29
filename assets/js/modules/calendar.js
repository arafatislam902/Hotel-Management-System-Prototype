/* =====================================================================
   Reservation Calendar — room-wise timeline, day/week/month, drag & drop
   ===================================================================== */
(function () {
  'use strict';
  const slug = s => String(s || '').toLowerCase().replace(/ /g, '-');
  const SHOWN = ['Pending', 'Confirmed', 'Checked-in', 'Checked-out', 'No-show'];
  const DRAGGABLE = ['Pending', 'Confirmed', 'Checked-in'];
  const st = { view: 'week', start: null, floor: '', cat: '', status: '', q: '' };

  function render(view, params) {
    const T = DU.today();
    if (params.date) st.start = params.date;
    if (!st.start) st.start = DU.add(T, -1);
    if (params.view) st.view = params.view;
    view.innerHTML = `
      <div class="page-head"><div><h1>Reservation Calendar</h1><div class="ph-sub">Room-wise booking timeline · drag a reservation to move it to another room or date</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-nav="bookings"><i class="bi bi-list-ul"></i>List View</button><button class="btn btn-primary" data-act="bk-new"><i class="bi bi-plus-lg"></i>New Booking</button></div></div>
      <div class="card">
        <div class="dt-toolbar">
          <div class="seg" id="calView"><button data-v="day">Day</button><button data-v="week">Week</button><button data-v="month">Month</button></div>
          <div class="flex items-center gap-1"><button class="btn btn-outline btn-sm btn-icon" id="calPrev" title="Previous"><i class="bi bi-chevron-left"></i></button><button class="btn btn-outline btn-sm" id="calToday">Today</button><button class="btn btn-outline btn-sm btn-icon" id="calNext" title="Next"><i class="bi bi-chevron-right"></i></button></div>
          <input type="date" id="calDate" style="width:auto">
          <div class="fw-7" id="calRange"></div>
          <div class="dt-spacer"></div>
          <div class="dt-search" style="min-width:160px;max-width:200px"><i class="bi bi-search"></i><input class="input" id="calQ" placeholder="Room / guest..."></div>
          <select id="calFloor"><option value="">All floors</option>${DB.floors.filter(f => DB.rooms.some(r => r.floorId === f.id)).sort((a, b) => a.number - b.number).map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select>
          <select id="calCat"><option value="">All categories</option>${DB.categories.map(c => `<option>${esc(c.name)}</option>`).join('')}</select>
          <select id="calSt"><option value="">All room statuses</option>${C.ROOM_STATUSES.map(s => `<option>${s}</option>`).join('')}</select>
        </div>
        <div class="flex justify-between items-center wrap gap-2" style="padding:10px 18px;border-bottom:1px solid var(--border)">
          <div class="legend"><span><i class="sw" style="background:#2563eb"></i>Confirmed</span><span><i class="sw" style="background:#c98a04"></i>Pending</span><span><i class="sw" style="background:#0f9e99"></i>Checked-in</span><span><i class="sw" style="background:#8391a7"></i>Checked-out</span><span><i class="sw" style="background:#8b3fd1"></i>No-show</span><span><i class="sw" style="background:repeating-linear-gradient(45deg,#fdecec,#fdecec 3px,#dc2626 3px,#dc2626 4px)"></i>Blocked</span></div>
          <div class="small muted" id="calStats"></div>
        </div>
        <div id="calBody"></div>
      </div>`;
    $('#calFloor', view).value = st.floor; $('#calCat', view).value = st.cat; $('#calSt', view).value = st.status; $('#calQ', view).value = st.q;
    const len = () => st.view === 'day' ? 1 : (st.view === 'week' ? 7 : 30);
    const draw = () => {
      $$('#calView button', view).forEach(b => b.classList.toggle('active', b.dataset.v === st.view));
      $('#calDate', view).value = st.start;
      const end = DU.add(st.start, len() - 1);
      $('#calRange', view).textContent = st.view === 'day' ? `${fmt.day(st.start)}, ${fmt.dateLong(st.start)}` : `${fmt.dateShort(st.start)} – ${fmt.dateLong(end)}`;
      if (st.view === 'day') dayView($('#calBody', view), view); else timeline($('#calBody', view), view, len());
    };
    $$('#calView button', view).forEach(b => b.onclick = () => { st.view = b.dataset.v; if (st.view === 'day' && st.start < T && DU.diff(st.start, T) < 2) st.start = T; draw(); });
    $('#calPrev', view).onclick = () => { st.start = DU.add(st.start, -len()); draw(); };
    $('#calNext', view).onclick = () => { st.start = DU.add(st.start, len()); draw(); };
    $('#calToday', view).onclick = () => { st.start = st.view === 'day' ? T : DU.add(T, -1); draw(); };
    $('#calDate', view).onchange = e => { if (e.target.value) { st.start = e.target.value; draw(); } };
    $('#calFloor', view).onchange = e => { st.floor = e.target.value; draw(); };
    $('#calCat', view).onchange = e => { st.cat = e.target.value; draw(); };
    $('#calSt', view).onchange = e => { st.status = e.target.value; draw(); };
    $('#calQ', view).oninput = debounce(e => { st.q = e.target.value.trim().toLowerCase(); draw(); }, 200);
    draw();
  }

  function filteredRooms() {
    return DB.rooms.filter(r => (!st.floor || r.floorId === st.floor) && (!st.cat || r.category === st.cat) && (!st.status || r.status === st.status) && (!st.q || r.number.includes(st.q) || r.category.toLowerCase().includes(st.q) || DB.bookings.some(b => SHOWN.includes(b.status) && b.rooms.some(x => x.roomId === r.id) && Engine.guest(b).name.toLowerCase().includes(st.q))))
      .sort((a, b) => Number(a.number) - Number(b.number));
  }

  /* ---------- timeline (week / month) ---------- */
  function timeline(el, view, n) {
    const T = DU.today();
    const W = n <= 7 ? 128 : 46;
    const RW = 168;
    const days = []; for (let i = 0; i < n; i++) days.push(DU.add(st.start, i));
    const end = DU.add(st.start, n);
    const rooms = filteredRooms();
    const byRoom = {};
    DB.bookings.forEach(b => { if (!SHOWN.includes(b.status) || !(b.checkIn < end && b.checkOut > st.start)) return; b.rooms.forEach(r => { (byRoom[r.roomId] = byRoom[r.roomId] || []).push(b); }); });
    const floors = DB.floors.slice().sort((a, b) => a.number - b.number);
    const freeOn = d => rooms.filter(r => !(byRoom[r.id] || []).some(b => ['Pending', 'Confirmed', 'Checked-in'].includes(b.status) && b.checkIn <= d && b.checkOut > d) && !(['Maintenance', 'Out of Service'].includes(r.status) && d <= DU.add(T, 2) && d >= T)).length;

    let html = `<div class="tl-wrap"><div class="tl" style="grid-template-columns:${RW}px repeat(${n}, ${W}px)">`;
    html += `<div class="tl-corner">Room <span class="xs muted fw-6" style="margin-left:6px">(${rooms.length})</span></div>`;
    html += days.map(d => `<div class="tl-head ${d === T ? 'today' : ''}">${n <= 7 ? fmt.day(d) : fmt.day(d).slice(0, 2)}<span class="d">${n <= 7 ? fmt.dateShort(d) : d.slice(8)}</span></div>`).join('');
    html += `<div class="tl-room tl-availrow"><i class="bi bi-door-open c-green"></i><span class="fw-7 small">Available</span></div>` + days.map(d => { const f = freeOn(d); return `<div class="tl-cell tl-availcell ${d === T ? 'today' : ''}"><span class="${f ? 'c-green' : 'c-red'} fw-7">${f}</span>${n <= 7 ? '<span class="xs muted"> free</span>' : ''}</div>`; }).join('');
    floors.forEach(f => {
      const rs = rooms.filter(r => r.floorId === f.id);
      if (!rs.length) return;
      html += `<div class="tl-floor"><i class="bi bi-layers"></i> ${esc(f.name)} · ${rs.length} rooms</div>`;
      rs.forEach(r => {
        html += `<div class="tl-room" data-room="${r.id}" title="${esc(r.name)} · ${r.status}"><span class="no">${r.number}</span><span class="cat">${esc(r.category)}</span><span class="dot" style="background:${RoomUI.ST_HEX[r.status]};margin-left:auto" title="${r.status}"></span></div>`;
        days.forEach((d, i) => {
          let inner = '';
          if (i === 0) {
            // bars
            (byRoom[r.id] || []).forEach(b => {
              const s = Math.max(-0.5, DU.diff(st.start, b.checkIn)) + 0.5, e = Math.min(n + 0.5, DU.diff(st.start, b.checkOut) + 0.5);
              const left = Math.max(0, s) * W, right = Math.min(n, e) * W;
              if (right - left < 4) return;
              const g = Engine.guest(b);
              const contL = DU.diff(st.start, b.checkIn) < 0, contR = DU.diff(st.start, b.checkOut) >= n;
              const drag = DRAGGABLE.includes(b.status);
              inner += `<div class="tl-bar st-${slug(b.status)} ${contL ? 'cont-left' : ''} ${contR ? 'cont-right' : ''}" data-bk="${b.id}" data-from="${r.id}" ${drag ? 'draggable="true"' : ''} style="left:${left + 2}px;width:${right - left - 4}px" title="${b.id} · ${esc(g.name)} · ${fmt.date(b.checkIn)} → ${fmt.date(b.checkOut)} · ${b.status}">${g.vip ? '<i class="bi bi-star-fill" style="color:#ffd773"></i>' : ''}${b.status === 'Checked-in' ? '<i class="bi bi-person-fill"></i>' : ''}<span>${esc(g.name)}</span>${W * (e - s) > 200 ? `<span style="opacity:.8;font-weight:500">· ${Engine.nights(b)}N · ${esc(b.source)}</span>` : ''}</div>`;
            });
            if (['Maintenance', 'Out of Service'].includes(r.status)) {
              const mt = DB.maintenance.find(x => x.roomId === r.id && x.status !== 'Completed');
              const until = mt && mt.dueDate > T ? mt.dueDate : DU.add(T, 2);
              const s = Math.max(0, DU.diff(st.start, T)), e = Math.min(n, DU.diff(st.start, until) + 1);
              if (e > s) inner += `<div class="tl-block" style="left:${s * W + 3}px;width:${(e - s) * W - 6}px;right:auto" title="${r.status}${mt ? ' · ' + esc(mt.title) : ''}"><i class="bi bi-tools"></i>&nbsp;${W * (e - s) > 90 ? r.status : ''}</div>`;
            }
          }
          html += `<div class="tl-cell ${d === T ? 'today' : ''} ${[5, 6].includes(DU.dow(d)) ? 'weekend' : ''}" data-cell="${r.id}|${d}">${inner}</div>`;
        });
      });
    });
    html += '</div></div>';
    el.innerHTML = rooms.length ? html : UI.empty('bi-calendar-x', 'No rooms match the filters');
    const occ = days.map(d => rooms.length - freeOn(d));
    $('#calStats', view).innerHTML = `${rooms.length} rooms · avg. occupancy ${rooms.length ? Math.round(occ.reduce((a, b) => a + b, 0) / n / rooms.length * 100) : 0}% for this period · <i class="bi bi-arrows-move"></i> drag to move`;
    bindTimeline(el, n, W);
  }

  function bindTimeline(el, n, W) {
    const T = DU.today();
    let drag = null;
    el.addEventListener('click', e => {
      const bar = e.target.closest('.tl-bar'); if (bar) return App.open.booking(bar.dataset.bk);
      const rm = e.target.closest('.tl-room[data-room]'); if (rm) return App.open.room(rm.dataset.room);
      const cell = e.target.closest('[data-cell]');
      if (cell && !e.target.closest('.tl-block')) {
        const [rid, d] = cell.dataset.cell.split('|');
        if (d < T) return UI.toast('Bookings cannot be created for past dates.', 'warning');
        const r = find('rooms', rid);
        if (['Maintenance', 'Out of Service'].includes(r.status) && d <= DU.add(T, 2)) return UI.toast(`Room ${r.number} is ${r.status.toLowerCase()}.`, 'warning');
        if (!Engine.isFree(rid, d, DU.add(d, 1))) return UI.toast(`Room ${r.number} is already booked on ${fmt.date(d)}.`, 'warning');
        App.open.newBooking({ roomId: rid, checkIn: d, checkOut: DU.add(d, 1) });
      }
    });
    el.addEventListener('dragstart', e => {
      const bar = e.target.closest('.tl-bar'); if (!bar) return;
      const b = find('bookings', bar.dataset.bk);
      const rect = bar.getBoundingClientRect();
      const barLeftDay = DU.diff(st.start, b.checkIn); // may be negative
      const visibleStart = Math.max(0, barLeftDay + 0.5);
      const grabCol = Math.floor(visibleStart + (e.clientX - rect.left) / W); // day column under the cursor
      drag = { id: b.id, from: bar.dataset.from, offset: Math.max(0, Math.min(Engine.nights(b) - 1, grabCol - barLeftDay)) };
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', b.id); } catch (err) { }
      setTimeout(() => bar.classList.add('dragging'), 0);
    });
    el.addEventListener('dragend', e => { const bar = e.target.closest('.tl-bar'); if (bar) bar.classList.remove('dragging'); $$('.drop-hover', el).forEach(c => c.classList.remove('drop-hover')); });
    el.addEventListener('dragover', e => { if (!drag) return; const c = e.target.closest('[data-cell]'); if (!c) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; $$('.drop-hover', el).forEach(x => x !== c && x.classList.remove('drop-hover')); c.classList.add('drop-hover'); });
    el.addEventListener('drop', e => {
      const c = e.target.closest('[data-cell]'); if (!c || !drag) return;
      e.preventDefault();
      c.classList.remove('drop-hover');
      const [rid, d] = c.dataset.cell.split('|');
      const b = find('bookings', drag.id);
      const map = rid !== drag.from ? { [drag.from]: rid } : null;
      let ci = b.status === 'Checked-in' ? b.checkIn : DU.add(d, -drag.offset);
      if (b.status === 'Checked-in' && !map) { drag = null; return UI.toast('In-house stays can only be moved to another room.', 'info'); }
      if (!map && ci === b.checkIn) { drag = null; return; }
      const oldNo = find('rooms', drag.from).number;
      const res = Engine.moveBooking(b.id, ci, map);
      drag = null;
      if (!res.ok) return UI.toast(res.error, 'error', 'Move not possible');
      UI.toast(`${b.id} (${Engine.guest(b).name}) moved${map ? ` from Room ${oldNo} to ${find('rooms', rid).number}` : ''}${ci !== d || !map ? ' · ' + fmt.date(b.checkIn) + ' → ' + fmt.date(b.checkOut) : ''}.`, 'success', 'Reservation moved');
      App.refresh();
    });
  }

  /* ---------- day view ---------- */
  function dayView(el, view) {
    const d = st.start, T = DU.today();
    const rooms = filteredRooms();
    const rows = rooms.map(r => {
      const bs = DB.bookings.filter(b => SHOWN.includes(b.status) && b.rooms.some(x => x.roomId === r.id) && b.checkIn <= d && b.checkOut >= d);
      const stay = bs.find(b => b.checkIn <= d && b.checkOut > d);
      const arr = bs.find(b => b.checkIn === d && ['Pending', 'Confirmed', 'Checked-in'].includes(b.status));
      const dep = bs.find(b => b.checkOut === d);
      return { r, stay, arr, dep };
    });
    const cnt = { occ: rows.filter(x => x.stay).length, arr: rows.filter(x => x.arr).length, dep: rows.filter(x => x.dep).length };
    $('#calStats', view).innerHTML = `${fmt.dateLong(d)} · ${cnt.occ} occupied · ${cnt.arr} arrivals · ${cnt.dep} departures · ${rooms.length - cnt.occ} free`;
    el.innerHTML = `<div class="grid g-4" style="padding:16px 18px 0;gap:12px">
        <div class="mini-stat"><div class="l">Occupied / booked</div><div class="v">${cnt.occ}</div></div><div class="mini-stat"><div class="l">Arrivals</div><div class="v c-teal">${cnt.arr}</div></div>
        <div class="mini-stat"><div class="l">Departures</div><div class="v c-orange">${cnt.dep}</div></div><div class="mini-stat"><div class="l">Free rooms</div><div class="v c-green">${rooms.length - cnt.occ}</div></div></div>
      <div class="table-wrap mt-2"><table class="dt"><thead><tr><th>Room</th><th>Category</th><th>Room status</th><th>Guest / booking</th><th>Stay</th><th>Movement</th><th></th></tr></thead><tbody>
      ${rows.map(({ r, stay, arr, dep }) => { const b = stay || arr || dep; const g = b ? Engine.guest(b) : null; return `<tr class="clickable" ${b ? `data-bk="${b.id}"` : `data-free="${r.id}"`}><td class="strong" style="font-size:14px">${r.number}</td><td>${esc(r.category)}<div class="xs muted">${esc(r.type)}</div></td><td>${UI.badge(r.status)}</td>
        <td>${g ? UI.person(g.name, b.id + ' · ' + esc(b.source), UI.vip(g)) : '<span class="c-green fw-6"><i class="bi bi-check-circle"></i> Free</span>'}</td>
        <td>${b ? `<span class="nowrap">${fmt.dateShort(b.checkIn)} → ${fmt.dateShort(b.checkOut)}</span><div class="xs">${UI.badge(b.status)}</div>` : '—'}</td>
        <td>${arr ? '<span class="badge b-teal">Arrival</span> ' : ''}${dep ? '<span class="badge b-orange">Departure</span>' : ''}${!arr && !dep && stay ? '<span class="badge b-indigo">Stay-over</span>' : ''}</td>
        <td class="text-right">${b ? '<i class="bi bi-chevron-right muted"></i>' : (d >= T && !['Maintenance', 'Out of Service'].includes(r.status) ? `<button class="btn btn-xs btn-soft" data-bookfree="${r.id}">Book</button>` : '')}</td></tr>`; }).join('') || `<tr><td colspan="7">${UI.empty('bi-calendar-x', 'No rooms match the filters')}</td></tr>`}
      </tbody></table></div>`;
    el.onclick = e => {
      const bf = e.target.closest('[data-bookfree]'); if (bf) return App.open.newBooking({ roomId: bf.dataset.bookfree, checkIn: d, checkOut: DU.add(d, 1) });
      const tr = e.target.closest('[data-bk]'); if (tr) return App.open.booking(tr.dataset.bk);
      const fr = e.target.closest('[data-free]'); if (fr) return App.open.room(fr.dataset.free);
    };
  }

  App.register('calendar', { title: 'Reservation Calendar', sub: 'Room-wise booking timeline', render });
})();
