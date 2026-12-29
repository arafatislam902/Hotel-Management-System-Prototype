/* =====================================================================
   Check-in Management — 10-step guided check-in workflow
   ===================================================================== */
(function () {
  'use strict';
  const roomOf = id => find('rooms', id);
  const STEPS = ['Find booking', 'Verify guest details', 'Verify NID / Passport', 'Confirm guests', 'Assign room', 'Additional guests', 'Advance payment', 'Guest agreement', 'Complete check-in', 'Check-in slip'];

  /* ======================= ROUTE PAGE ======================= */
  function render(view) {
    const T = DU.today();
    const pending = DB.bookings.filter(b => ['Pending', 'Confirmed'].includes(b.status) && b.checkIn <= DU.add(T, 1) && b.checkOut > T);
    const today = pending.filter(b => b.checkIn <= T);
    const doneToday = DB.bookings.filter(b => b.status === 'Checked-in' && (b.checkedInAt || '').slice(0, 10) === T).sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt));
    const vip = today.filter(b => Engine.guest(b).vip).length;
    const roomsNotReady = today.filter(b => b.rooms.some(r => { const rm = roomOf(r.roomId); return ['Dirty', 'Cleaning', 'Occupied', 'Maintenance', 'Out of Service'].includes(rm.status); })).length;
    view.innerHTML = `
      <div class="page-head"><div><h1>Check-in</h1><div class="ph-sub">Guided 10-step check-in with ID verification, room assignment, payment and guest agreement</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-nav="frontdesk"><i class="bi bi-person-workspace"></i>Front Desk</button><button class="btn btn-gold" data-act="bk-walkin"><i class="bi bi-person-walking"></i>Walk-in Check-in</button><button class="btn btn-primary" data-act="ci-start"><i class="bi bi-box-arrow-in-right"></i>Start Check-in</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Awaiting Check-in Today', value: today.length, icon: 'bi-hourglass-split', tone: 'teal', foot: `${pending.length - today.length} arriving tomorrow` })}
        ${UI.kpi({ label: 'Checked in Today', value: doneToday.length, icon: 'bi-check2-circle', tone: 'green', foot: doneToday.length ? 'Last at ' + fmt.time(doneToday[0].checkedInAt.slice(11, 16)) : 'No check-ins yet' })}
        ${UI.kpi({ label: 'VIP Arrivals', value: vip, icon: 'bi-star', tone: 'gold', foot: 'Prepare welcome amenities' })}
        ${UI.kpi({ label: 'Rooms Not Ready', value: roomsNotReady, icon: 'bi-exclamation-triangle', tone: 'orange', foot: 'Dirty / occupied — reassign or expedite', nav: 'housekeeping' })}
      </div>
      <div class="grid g-2-1">
        <div class="card"><div class="card-h"><h3><i class="bi bi-box-arrow-in-right"></i>Pending Arrivals</h3><span class="ch-sub">Today & tomorrow</span></div><div id="ciTable"></div></div>
        <div class="card"><div class="card-h"><h3><i class="bi bi-clock-history"></i>Recent Check-ins Today</h3></div>
          <div class="list" style="max-height:620px;overflow:auto">${doneToday.length ? doneToday.map(b => { const g = Engine.guest(b); return `<div class="list-item clickable" data-bk="${b.id}">${UI.avatar(g.name, 'avatar-sm')}<div class="li-main"><div class="li-t">${esc(g.name)}${UI.vip(g)}</div><div class="li-s">Room ${Engine.roomNumbers(b)} · ${fmt.time(b.checkedInAt.slice(11, 16))} · ${b.id}</div></div><button class="act" data-act="ci-slip" data-id="${b.id}" title="Check-in slip"><i class="bi bi-card-checklist"></i></button></div>`; }).join('') : UI.empty('bi-calendar-check', 'No check-ins yet today')}</div></div>
      </div>`;
    UI.table($('#ciTable', view), {
      data: () => DB.bookings.filter(b => ['Pending', 'Confirmed'].includes(b.status) && b.checkIn <= DU.add(DU.today(), 1) && b.checkOut > DU.today()),
      search: b => { const g = Engine.guest(b); return b.id + ' ' + g.name + ' ' + g.phone + ' ' + g.nid + ' ' + g.passport + ' ' + Engine.roomNumbers(b); },
      searchPlaceholder: 'Find booking by ID, guest, phone, NID, room...',
      defaultSort: { key: 'checkIn', dir: 'asc' }, pageSize: 10,
      onRowClick: b => wizard(b.id),
      columns: [
        { key: 'guest', label: 'Guest', sort: b => Engine.guest(b).name, render: b => { const g = Engine.guest(b); return UI.person(g.name, `${b.id} · ${esc(g.phone)}`, UI.vip(g)); } },
        { key: 'rooms', label: 'Room', render: b => `<div class="strong">${Engine.roomNumbers(b)}</div>${b.rooms.map(r => roomOf(r.roomId)).map(r => r.status !== 'Reserved' && r.status !== 'Available' ? `<span class="badge b-${UI.tone(r.status)} no-dot">${r.number} ${esc(r.status)}</span>` : '').join(' ')}` },
        { key: 'checkIn', label: 'Arrival', render: b => `<div class="nowrap">${b.checkIn === DU.today() ? 'Today' : (b.checkIn < DU.today() ? '<span class="c-red">Overdue</span>' : 'Tomorrow')}</div><div class="xs muted">${Engine.nights(b)} night(s) · ${b.adults}A${b.children ? ' ' + b.children + 'C' : ''}</div>` },
        { key: 'due', label: 'Balance', cls: 'num', sort: b => Engine.calc(b).due, render: b => { const c = Engine.calc(b); return `<span class="fw-6 ${c.due > 0 ? 'c-red' : 'c-green'}">${fmt.money(Math.max(0, c.due))}</span>`; } },
        { key: 'act', label: '', sortable: false, render: b => `<button class="btn btn-xs btn-teal" data-act="ci-go" data-id="${b.id}"><i class="bi bi-play-fill"></i>Start check-in</button>` }
      ]
    });
    view.addEventListener('click', e => { const it = e.target.closest('[data-bk]'); if (it && !e.target.closest('[data-act]')) App.open.booking(it.dataset.bk); });
  }

  /* ======================= WIZARD ======================= */
  function wizard(bookingId, opts = {}) {
    const T = DU.today();
    const st = { step: bookingId ? 2 : 1, bookingId: bookingId || null, q: '', earlyFee: opts.earlyFee || 0, docType: 'NID', docNo: '', visa: '', scanned: false, verified: false, adults: 1, children: 0, swaps: {}, override: false, extra: [], agreement: false, signed: false, done: false };
    const m = UI.modal({
      title: 'Guest Check-in', icon: 'bi-box-arrow-in-right', tone: 'green', size: 'xl', dismissible: false,
      body: `<div class="vwz"><div class="vsteps" id="ciSteps"></div><div class="vwz-pane" id="ciPane"></div></div>`,
      footer: `<div class="mf-left"><button class="btn btn-ghost" id="ciCancel">Cancel</button></div><button class="btn btn-outline" id="ciBack"><i class="bi bi-arrow-left"></i>Back</button><button class="btn btn-primary" id="ciNext">Next<i class="bi bi-arrow-right"></i></button>`
    });
    const pane = $('#ciPane', m.body);
    const bk = () => find('bookings', st.bookingId);
    const gu = () => Engine.guest(bk());
    const initFromBooking = () => {
      const b = bk(); if (!b) return;
      const g = Engine.guest(b);
      st.adults = b.adults; st.children = b.children;
      st.docType = g.nationality === 'Bangladeshi' ? (g.nid ? 'NID' : 'Passport') : 'Passport';
      st.docNo = st.docType === 'NID' ? (g.nid || '') : (g.passport || '');
      st.extra = (b.additionalGuests || []).map(a => ({ ...a }));
      m.setTitle(`Guest Check-in<div class="mh-sub">${b.id} · ${esc(g.name)} · Room ${Engine.roomNumbers(b)}</div>`);
    };
    if (st.bookingId) initFromBooking();

    const head = (title, sub) => `<h4>${title}</h4><div class="pane-sub">${sub}</div>`;
    function drawSteps() {
      $('#ciSteps', m.body).innerHTML = STEPS.map((s, i) => `<div class="vstep ${i + 1 === st.step ? 'active' : ''} ${i + 1 < st.step ? 'done' : ''}"><span class="vs-n">${i + 1 < st.step ? '<i class="bi bi-check"></i>' : i + 1}</span>${s}</div>`).join('');
      const back = $('#ciBack', m.el), next = $('#ciNext', m.el);
      back.style.visibility = st.step > 1 && !st.done ? 'visible' : 'hidden';
      $('#ciCancel', m.el).style.visibility = st.done ? 'hidden' : 'visible';
      if (st.step === 9) { next.className = 'btn btn-success'; next.innerHTML = '<i class="bi bi-check2-circle"></i>Complete Check-in'; }
      else if (st.step === 10) { next.className = 'btn btn-primary'; next.innerHTML = '<i class="bi bi-check-lg"></i>Done'; }
      else { next.className = 'btn btn-primary'; next.innerHTML = 'Next<i class="bi bi-arrow-right"></i>'; }
    }

    const steps = {
      1() {
        const list = () => {
          const q = st.q.toLowerCase();
          return DB.bookings.filter(b => ['Pending', 'Confirmed'].includes(b.status) && b.checkOut > T && b.checkIn <= DU.add(T, q ? 30 : 1))
            .filter(b => { const g = Engine.guest(b); return !q || (b.id + ' ' + g.name + ' ' + g.phone + ' ' + g.nid + ' ' + g.passport + ' ' + Engine.roomNumbers(b)).toLowerCase().includes(q); })
            .sort((a, b) => a.checkIn.localeCompare(b.checkIn)).slice(0, 30);
        };
        pane.innerHTML = head('Find booking', 'Search the reservation by booking ID, guest name, phone, NID/passport or room number.') +
          `<div class="search-box mb-2"><i class="bi bi-search"></i><input class="input" id="ciq" value="${esc(st.q)}" placeholder="Booking ID, guest, phone, NID, room..."></div><div id="ciRes" style="max-height:400px;overflow:auto"></div>`;
        const drawRes = () => {
          const l = list();
          $('#ciRes', pane).innerHTML = l.length ? `<div class="list">${l.map(b => { const g = Engine.guest(b); return `<div class="list-item clickable ${st.bookingId === b.id ? 'tone-teal' : ''}" data-pick="${b.id}" style="padding:10px 8px;border-radius:10px">${UI.avatar(g.name, 'avatar-sm')}<div class="li-main"><div class="li-t">${esc(g.name)}${UI.vip(g)}</div><div class="li-s">${b.id} · Room ${Engine.roomNumbers(b)} · ${fmt.date(b.checkIn)} → ${fmt.date(b.checkOut)}</div></div><div class="li-r">${UI.badge(b.status)}${b.checkIn > T ? '<div class="xs muted mt-1">Early arrival</div>' : ''}</div></div>`; }).join('')}</div>` : UI.empty('bi-search', 'No matching reservation', 'For guests without a booking use Walk-in registration.');
        };
        drawRes();
        $('#ciq', pane).addEventListener('input', debounce(e => { st.q = e.target.value; drawRes(); }, 150));
        setTimeout(() => $('#ciq', pane) && $('#ciq', pane).focus(), 50);
        $('#ciRes', pane).addEventListener('click', e => { const it = e.target.closest('[data-pick]'); if (!it) return; st.bookingId = it.dataset.pick; initFromBooking(); st.step = 2; show(); });
      },
      2() {
        const g = gu(), b = bk();
        pane.innerHTML = head('Verify guest details', 'Confirm the guest’s contact details. Corrections are saved to the guest profile.') +
          `${g.blacklisted ? `<div class="alert alert-danger small mb-2"><i class="bi bi-slash-circle"></i><span><b>Blacklisted guest.</b> ${esc(g.notes)}</span></div>` : ''}
           ${g.vip ? `<div class="alert alert-teal small mb-2"><i class="bi bi-star-fill"></i><span><b>VIP guest</b> — offer welcome drink, fruit basket and escort to room.</span></div>` : ''}
           ${b.specialRequests ? `<div class="alert alert-warn small mb-2"><i class="bi bi-star"></i><span><b>Special requests:</b> ${esc(b.specialRequests)}</span></div>` : ''}` +
          UI.form([
            { name: 'name', label: 'Full name', required: true, col: 6, value: g.name },
            { name: 'phone', label: 'Mobile number', required: true, col: 6, value: g.phone },
            { name: 'email', label: 'Email', type: 'email', col: 6, value: g.email },
            { name: 'nationality', label: 'Nationality', type: 'select', col: 3, value: g.nationality, options: C.NATIONALITIES },
            { name: 'gender', label: 'Gender', type: 'select', col: 3, value: g.gender, options: ['Male', 'Female', 'Other'] },
            { name: 'dob', label: 'Date of birth', type: 'date', col: 4, value: g.dob },
            { name: 'company', label: 'Company', col: 4, value: g.company },
            { name: 'emergencyContact', label: 'Emergency contact', col: 4, value: g.emergencyContact || '', placeholder: 'Name & phone' },
            { name: 'address', label: 'Address', col: 12, value: g.address }
          ]);
      },
      3() {
        const g = gu();
        const foreign = g.nationality !== 'Bangladeshi';
        pane.innerHTML = head('Verify NID / Passport', foreign ? 'Foreign nationals must present a valid passport and visa. Record details as per police (SB) reporting requirements.' : 'Bangladeshi nationals must present their National ID card (or passport).') +
          UI.form([
            { name: 'docType', label: 'Document type', type: 'select', col: 4, value: st.docType, options: foreign ? ['Passport'] : ['NID', 'Passport', 'Driving Licence', 'Birth Certificate'] },
            { name: 'docNo', label: 'Document number', required: true, col: 4, value: st.docNo, placeholder: st.docType === 'NID' ? '10 or 17 digits' : 'e.g. A01234567' },
            foreign ? { name: 'visa', label: 'Visa number / type', col: 4, value: st.visa, placeholder: 'e.g. Tourist visa T-883421' } : { name: 'dob2', label: 'Date of birth on document', col: 4, value: fmt.date(g.dob), readonly: true }
          ]) +
          `<div class="grid g-2 mt-3" style="gap:14px">
            <div class="upload-zone" id="scanZone">${st.scanned ? `<i class="bi bi-file-earmark-check" style="font-size:30px;color:var(--green)"></i><div class="fw-6 mt-1" style="color:var(--green)">${esc(st.docType)}_${esc(g.id)}_front.jpg</div><div class="xs">Scanned ${fmt.time(DU.nowParts().time)} · 412 KB</div>` : `<i class="bi bi-upc-scan" style="font-size:30px"></i><div class="fw-6 mt-1">Scan or upload ${esc(st.docType)} (front & back)</div><div class="xs">Click to simulate document scanner · JPG/PDF</div>`}</div>
            <div class="card"><div class="card-b"><div class="lbl mb-1">On-file identity</div><div class="kv" style="grid-template-columns:110px 1fr"><div class="k">NID</div><div class="v">${esc(g.nid || '—')}</div><div class="k">Passport</div><div class="v">${esc(g.passport || '—')}</div><div class="k">Nationality</div><div class="v">${esc(g.nationality)}</div><div class="k">Match</div><div class="v" id="idMatch"></div></div></div></div>
          </div>
          <label class="check mt-3" style="font-size:13.5px"><input type="checkbox" id="idVer" ${st.verified ? 'checked' : ''}> <b>I have physically verified the original document and the photo matches the guest.</b></label>
          ${foreign ? '<div class="alert alert-info small mt-2"><i class="bi bi-shield-check"></i><span>Foreign guest details will be included in the daily Special Branch (SB) police report <span class="demo-label">Demo</span></span></div>' : ''}`;
        const upd = () => { const v = UI.readForm(pane); st.docType = v.docType; st.docNo = v.docNo; st.visa = v.visa || st.visa; const onFile = st.docType === 'NID' ? g.nid : (st.docType === 'Passport' ? g.passport : ''); $('#idMatch', pane).innerHTML = !onFile ? '<span class="muted">New document — will be saved</span>' : (onFile === st.docNo ? '<span class="c-green"><i class="bi bi-check-circle-fill"></i> Matches profile</span>' : '<span class="c-orange"><i class="bi bi-exclamation-triangle"></i> Differs from profile</span>'); };
        $$('input,select', pane).forEach(el => el.addEventListener('input', upd));
        $('select[name=docType]', pane).addEventListener('change', () => { st.docNo = st.docType === 'NID' ? (g.nid || '') : (st.docType === 'Passport' ? (g.passport || '') : ''); steps[3](); });
        $('#scanZone', pane).onclick = () => { st.scanned = true; UI.toast(`${st.docType} scanned and attached to the guest profile.`, 'success', 'Document captured'); steps[3](); };
        $('#idVer', pane).onchange = e => st.verified = e.target.checked;
        upd();
      },
      4() {
        const b = bk();
        const cap = b.rooms.reduce((s, r) => s + roomOf(r.roomId).adults + (r.extraBeds || 0), 0);
        const maxOcc = b.rooms.reduce((s, r) => s + roomOf(r.roomId).maxOcc + (r.extraBeds || 0), 0);
        pane.innerHTML = head('Confirm number of guests', `Booked for ${b.adults} adult(s) and ${b.children} child(ren). Standard capacity ${cap} adults · maximum occupancy ${maxOcc}.`) +
          UI.form([{ name: 'adults', label: 'Adults arriving', type: 'number', col: 4, value: st.adults, min: 1 }, { name: 'children', label: 'Children arriving', type: 'number', col: 4, value: st.children, min: 0 }]) +
          `<div id="occWarn" class="mt-3"></div>`;
        const upd = () => {
          const v = UI.readForm(pane); st.adults = Math.max(1, v.adults || 1); st.children = Math.max(0, v.children || 0);
          const excess = st.adults - cap;
          $('#occWarn', pane).innerHTML = (st.adults + st.children > maxOcc ? `<div class="alert alert-danger small"><i class="bi bi-exclamation-octagon"></i><span>Total guests (${st.adults + st.children}) exceed the maximum occupancy of ${maxOcc}. Add an extra bed or another room.</span></div>` : '') +
            (excess > 0 ? `<div class="alert alert-warn small mt-1"><i class="bi bi-people"></i><span>${excess} extra adult(s) — an extra person charge of ${fmt.money(excess * Math.max(...b.rooms.map(r => roomOf(r.roomId).extraPersonCharge)))} per night will be posted.</span></div>` : '<div class="alert alert-success small"><i class="bi bi-check-circle"></i><span>Guest count is within room capacity.</span></div>');
        };
        $$('input', pane).forEach(el => el.addEventListener('input', upd)); upd();
      },
      5() {
        const b = bk();
        const rows = b.rooms.map(r => {
          const rm = roomOf(r.roomId); const cur = Engine.currentBooking(rm.id);
          const blocked = (cur && cur.id !== b.id) || ['Maintenance', 'Out of Service'].includes(rm.status);
          const dirty = ['Dirty', 'Cleaning'].includes(rm.status);
          return { r, rm, blocked, dirty, cur };
        });
        const avail = Engine.available(T, b.checkOut, { exclude: b.id }).filter(x => ['Available', 'Reserved'].includes(x.status) && !b.rooms.some(y => y.roomId === x.id));
        pane.innerHTML = head('Assign room', 'Confirm the room is vacant and clean. Reassign if it is still occupied, dirty or under maintenance.') +
          rows.map(x => `<div class="card mb-2"><div class="card-b flex items-center gap-3 wrap" style="padding:14px">
            <div class="li-ic tone-${x.blocked ? 'red' : x.dirty ? 'orange' : 'green'}" style="width:46px;height:46px;font-size:20px"><i class="bi bi-door-${x.blocked ? 'closed' : 'open'}"></i></div>
            <div class="flex-1"><div class="fw-7" style="font-size:15px">Room ${x.rm.number} · ${esc(x.rm.category)}</div><div class="xs muted">${esc(x.rm.type)} · ${esc(x.rm.bedType)} · Floor ${x.rm.floorId.slice(2)} · ${fmt.money(x.r.rate)}/night</div>
              ${x.blocked ? `<div class="small c-red mt-1"><i class="bi bi-x-octagon"></i> ${x.cur && x.cur.id !== b.id ? 'Still occupied by ' + esc(Engine.guest(x.cur).name) + ' (departs ' + fmt.date(x.cur.checkOut) + ')' : 'Room is under ' + esc(x.rm.status.toLowerCase())} — please reassign.</div>` : x.dirty ? `<div class="small c-orange mt-1"><i class="bi bi-exclamation-triangle"></i> Room is ${esc(x.rm.status.toLowerCase())} — housekeeping not completed.</div>` : '<div class="small c-green mt-1"><i class="bi bi-check-circle"></i> Vacant & ready</div>'}</div>
            <div>${UI.badge(x.rm.status)}</div>
            <select class="select" data-swap="${x.rm.id}" style="width:auto;min-width:230px">${UI.options([{ value: '', label: x.blocked ? 'Select replacement room…' : 'Keep this room' }].concat((av => av.filter(a => a.category === x.rm.category).concat(av.filter(a => a.category !== x.rm.category)))(avail.filter(a => !Object.entries(st.swaps).some(([k, v]) => k !== x.rm.id && v === a.id))).slice(0, 40).map(a => ({ value: a.id, label: `${a.number} · ${a.category} · ${fmt.money(a.basePrice)}${a.category !== x.rm.category ? (a.basePrice > x.rm.basePrice ? ' (upgrade)' : '') : ''}` }))), st.swaps[x.rm.id] || '')}</select>
          </div></div>`).join('') +
          (rows.some(x => x.dirty && !x.blocked) ? `<label class="check mt-1"><input type="checkbox" id="ovr" ${st.override ? 'checked' : ''}> Override: check in to the room while housekeeping finishes (guest informed)</label>` : '') +
          `<div class="small muted mt-2"><i class="bi bi-info-circle"></i> ${avail.length} alternative rooms available for ${fmt.date(T)} → ${fmt.date(b.checkOut)}. Original rate is kept on reassignment.</div>`;
        $$('[data-swap]', pane).forEach(s => s.onchange = () => { if (s.value) st.swaps[s.dataset.swap] = s.value; else delete st.swaps[s.dataset.swap]; steps[5](); });
        const o = $('#ovr', pane); if (o) o.onchange = e => st.override = e.target.checked;
      },
      6() {
        pane.innerHTML = head('Additional guests', 'Register accompanying guests staying in the room(s). Adults should provide an ID number.') +
          `<div id="xg"></div><button class="btn btn-outline btn-sm mt-2" id="xgAdd"><i class="bi bi-person-plus"></i>Add guest</button>`;
        const draw = () => {
          $('#xg', pane).innerHTML = st.extra.length ? st.extra.map((a, i) => `<div class="form-grid mb-2" style="align-items:end" data-x="${i}">
            ${UI.field({ name: 'n' + i, label: i ? '' : 'Full name', col: 4, value: a.name, placeholder: 'Guest name' })}
            ${UI.field({ name: 'r' + i, label: i ? '' : 'Relation', type: 'select', col: 3, value: a.relation, options: ['Spouse', 'Child', 'Parent', 'Sibling', 'Friend', 'Colleague', 'Other'] })}
            ${UI.field({ name: 'id' + i, label: i ? '' : 'NID / Passport / Birth reg.', col: 4, value: a.idNo, placeholder: 'Optional for children' })}
            <div class="col-1"><button class="act danger" data-rx="${i}" style="margin-bottom:4px"><i class="bi bi-x-lg"></i></button></div></div>`).join('') : UI.empty('bi-people', 'No additional guests', `${st.adults + st.children - 1} accompanying guest(s) expected based on guest count.`);
          $$('input,select', pane).forEach(el => el.addEventListener('input', sync));
        };
        const sync = () => { st.extra = st.extra.map((a, i) => ({ name: ($(`input[name=n${i}]`, pane) || {}).value || '', relation: ($(`select[name=r${i}]`, pane) || {}).value || '', idNo: ($(`input[name=id${i}]`, pane) || {}).value || '' })); };
        $('#xgAdd', pane).onclick = () => { sync(); st.extra.push({ name: '', relation: 'Spouse', idNo: '' }); draw(); };
        $('#xg', pane).onclick = e => { const r = e.target.closest('[data-rx]'); if (r) { sync(); st.extra.splice(+r.dataset.rx, 1); draw(); } };
        if (!st.extra.length && st.adults + st.children > 1) { for (let i = 1; i < Math.min(4, st.adults + st.children); i++) st.extra.push({ name: '', relation: i < st.adults ? 'Spouse' : 'Child', idNo: '' }); }
        draw();
      },
      7() {
        const b = bk(); const c = Engine.calc(b);
        const minAdv = Math.round(c.grandTotal * (DB.settings.booking.minAdvancePercent || 30) / 100);
        pane.innerHTML = head('Advance payment', 'Collect an advance or security deposit before handing over the key card.') +
          `<div class="grid g-2" style="gap:16px"><div><div class="folio-total mb-2"><div class="l">Balance due</div><div class="v">${fmt.money(Math.max(0, c.due))}</div><div class="xs" style="color:#a6b8d2">Folio ${fmt.money(c.grandTotal)} · Paid ${fmt.money(c.paid)}</div></div>
            ${c.paid >= minAdv ? '<div class="alert alert-success small"><i class="bi bi-check-circle"></i><span>Advance policy satisfied. You can proceed or collect more.</span></div>' : `<div class="alert alert-warn small"><i class="bi bi-exclamation-triangle"></i><span>Policy requires at least ${DB.settings.booking.minAdvancePercent}% advance (${fmt.money(minAdv)}) at check-in.</span></div>`}
            <div class="flex gap-2 wrap mt-2"><button class="btn btn-success" id="ciPay"><i class="bi bi-cash-coin"></i>Receive Payment</button><button class="btn btn-outline" id="ciPayFull"><i class="bi bi-wallet2"></i>Collect Full ${fmt.moneyShort(Math.max(0, c.due))}</button></div>
            <div class="mt-3" id="ciPays">${Folio.payments(b)}</div></div>
            <div class="card"><div class="card-b">${Folio.summary(b)}</div></div></div>`;
        Folio.bind($('#ciPays', pane), b);
        $('#ciPay', pane).onclick = () => Pay.open({ bookingId: b.id, type: 'Advance', amount: Math.max(0, Math.min(c.due, Math.max(minAdv - c.paid, 0) || c.due)), onDone: () => steps[7]() });
        $('#ciPayFull', pane).onclick = () => Pay.open({ bookingId: b.id, type: 'Full', amount: Math.max(0, c.due), onDone: () => steps[7]() });
      },
      8() {
        const g = gu();
        pane.innerHTML = head('Guest agreement', 'The guest reads and accepts the house rules, then signs the registration card.') +
          `<ol class="terms-box"><li>Check-in time is ${fmt.time(DB.settings.checkInTime)} and check-out time is ${fmt.time(DB.settings.checkOutTime)}. Late check-out is subject to availability and charges.</li><li>All charges incurred during the stay must be settled before departure. Corporate billing requires prior written authorisation.</li><li>The hotel is not responsible for valuables not deposited in the in-room safe or front-desk locker.</li><li>Smoking inside rooms is prohibited — a cleaning fee of ৳5,000 will be charged.</li><li>Visitors are not permitted in guest rooms after 10:00 PM. Valid ID is required for all visitors.</li><li>Damage to hotel property will be charged to the guest folio at replacement cost.</li><li>Guest information is collected in accordance with Bangladesh law enforcement reporting requirements and kept confidential.</li><li>${esc(DB.settings.invoice.terms)}</li></ol>
          <div class="lbl mt-3 mb-1">Guest signature — ${esc(g.name)}</div>
          <div class="sig-wrap"><canvas class="sig-pad" id="sig"></canvas><span class="sig-hint" id="sigHint">${st.signed ? '' : 'Sign here with mouse, pen or finger'}</span></div>
          <div class="flex justify-between items-center mt-2 wrap gap-2"><label class="check" style="font-size:13.5px"><input type="checkbox" id="agr" ${st.agreement ? 'checked' : ''}> <b>Guest has read and accepts the terms &amp; conditions</b></label><button class="btn btn-ghost btn-sm" id="sigClear"><i class="bi bi-eraser"></i>Clear signature</button></div>`;
        const cv = $('#sig', pane);
        const ratio = window.devicePixelRatio || 1;
        cv.width = cv.offsetWidth * ratio; cv.height = cv.offsetHeight * ratio;
        const ctx = cv.getContext('2d'); ctx.scale(ratio, ratio); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#102a4c';
        if (st.sigData) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, cv.offsetWidth, cv.offsetHeight); img.src = st.sigData; }
        let drawing = false;
        const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
        cv.addEventListener('pointerdown', e => { drawing = true; cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); });
        cv.addEventListener('pointermove', e => { if (!drawing) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); if (!st.signed) { st.signed = true; $('#sigHint', pane).textContent = ''; } });
        cv.addEventListener('pointerup', () => { drawing = false; st.sigData = cv.toDataURL(); });
        $('#sigClear', pane).onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); st.signed = false; st.sigData = null; $('#sigHint', pane).textContent = 'Sign here with mouse, pen or finger'; };
        $('#agr', pane).onchange = e => st.agreement = e.target.checked;
      },
      9() {
        const b = bk(), g = gu(), c = Engine.calc(b);
        const finalRooms = b.rooms.map(r => roomOf(st.swaps[r.roomId] || r.roomId).number).join(', ');
        pane.innerHTML = head('Complete check-in', 'Review the details below and complete the check-in. The room will be marked Occupied.') +
          `<div class="kv-grid mb-3">
            <div><div class="k">Guest</div><div class="v">${esc(g.name)}${UI.vip(g)}</div></div>
            <div><div class="k">Booking</div><div class="v">${b.id}</div></div>
            <div><div class="k">Room(s)</div><div class="v">${finalRooms}${Object.keys(st.swaps).length ? ' <span class="badge b-blue no-dot">Reassigned</span>' : ''}</div></div>
            <div><div class="k">Stay</div><div class="v">${fmt.date(b.checkIn < T ? b.checkIn : T)} → ${fmt.date(b.checkOut)}</div></div>
            <div><div class="k">Guests</div><div class="v">${st.adults} Adult(s)${st.children ? ', ' + st.children + ' Child(ren)' : ''}</div></div>
            <div><div class="k">ID verified</div><div class="v c-green"><i class="bi bi-patch-check-fill"></i> ${esc(st.docType)} ${esc(st.docNo)}</div></div>
            <div><div class="k">Additional guests</div><div class="v">${st.extra.filter(a => a.name).length}</div></div>
            <div><div class="k">Agreement</div><div class="v c-green"><i class="bi bi-pen"></i> Signed &amp; accepted</div></div>
            <div><div class="k">Paid</div><div class="v">${fmt.money(c.paid)}</div></div>
            <div><div class="k">Balance</div><div class="v ${c.due > 0 ? 'c-red' : ''}">${fmt.money(Math.max(0, c.due))}</div></div>
            ${st.earlyFee ? `<div><div class="k">Early check-in fee</div><div class="v">${fmt.money(st.earlyFee)}</div></div>` : ''}
          </div>
          <div class="alert alert-teal small"><i class="bi bi-key"></i><span>On completion: room status → <b>Occupied</b>, booking → <b>Checked-in</b>, guest added to the in-house list and dashboard statistics updated. RFID key cards will be encoded <span class="demo-label">Simulation</span></span></div>`;
      },
      10() {
        const b = bk(), g = gu();
        pane.innerHTML = `<div class="processing" style="padding:24px 10px"><div class="success-burst"><i class="bi bi-check-lg"></i></div><div class="fw-7" style="font-size:20px">Welcome to Grand Horizon, ${esc(g.name.split(' ')[0])}!</div><div class="muted mt-1">${esc(g.name)} is checked in to Room <b>${Engine.roomNumbers(b)}</b> until ${fmt.dateLong(b.checkOut)}, ${fmt.time(b.checkOutTime)}.</div></div>
          <div class="quick-actions" style="max-width:640px;margin:0 auto;grid-template-columns:repeat(4,1fr)">
            <div class="qa" id="aSlip"><div class="qa-ic tone-teal"><i class="bi bi-card-checklist"></i></div>Print Check-in Slip</div>
            <div class="qa" id="aKey"><div class="qa-ic tone-gold"><i class="bi bi-key"></i></div>Encode Key Cards</div>
            <div class="qa" id="aFolio"><div class="qa-ic tone-purple"><i class="bi bi-bag-plus"></i></div>Add Service</div>
            <div class="qa" id="aView"><div class="qa-ic tone-blue"><i class="bi bi-eye"></i></div>View Booking</div>
          </div>
          <div class="alert alert-info small mt-3" style="max-width:640px;margin:16px auto 0"><i class="bi bi-send-check"></i><span>Welcome SMS with Wi-Fi details sent to ${esc(g.phone)} (simulated).</span></div>`;
        $('#aSlip', pane).onclick = () => Docs.checkinSlip(b);
        $('#aKey', pane).onclick = () => UI.toast(`${b.rooms.length * 2} key cards encoded for Room ${Engine.roomNumbers(b)} (valid until ${fmt.date(b.checkOut)} ${fmt.time(b.checkOutTime)}).`, 'success', 'Key cards ready');
        $('#aFolio', pane).onclick = () => Charges.open({ bookingId: b.id });
        $('#aView', pane).onclick = () => { m.close(); App.refresh(); App.open.booking(b.id); };
      }
    };

    function show() { drawSteps(); steps[st.step](); }
    function validate() {
      const b = bk();
      if (st.step === 1) { if (!b) { UI.toast('Select a booking to check in.', 'error', 'No booking selected'); return false; } return true; }
      if (st.step === 2) {
        if (!UI.validate(pane)) return false;
        const v = UI.readForm(pane); const g = gu();
        Object.assign(g, { name: v.name, phone: v.phone, email: v.email, nationality: v.nationality, gender: v.gender, dob: v.dob, company: v.company, emergencyContact: v.emergencyContact, address: v.address });
        Store.save();
        if (g.nationality !== 'Bangladeshi') st.docType = 'Passport';
        return true;
      }
      if (st.step === 3) {
        const v = UI.readForm(pane); st.docType = v.docType; st.docNo = (v.docNo || '').trim(); st.visa = v.visa || '';
        if (!st.docNo) { UI.toast('Enter the document number.', 'error', 'ID required'); return false; }
        if (st.docType === 'NID' && !/^\d{10}$|^\d{13}$|^\d{17}$/.test(st.docNo)) { UI.toast('NID must be 10, 13 or 17 digits.', 'error', 'Invalid NID'); return false; }
        if (!st.verified) { UI.toast('Confirm that the original document has been verified.', 'error', 'Verification pending'); return false; }
        const g = gu(); if (st.docType === 'NID') g.nid = st.docNo; if (st.docType === 'Passport') g.passport = st.docNo; Store.save();
        return true;
      }
      if (st.step === 4) {
        const maxOcc = b.rooms.reduce((s, r) => s + roomOf(r.roomId).maxOcc + (r.extraBeds || 0), 0);
        if (st.adults + st.children > maxOcc) { UI.toast('Guest count exceeds maximum occupancy. Add extra beds or rooms from the booking first.', 'error', 'Over capacity'); return false; }
        return true;
      }
      if (st.step === 5) {
        for (const r of b.rooms) {
          if (st.swaps[r.roomId]) continue;
          const rm = roomOf(r.roomId); const cur = Engine.currentBooking(rm.id);
          if ((cur && cur.id !== b.id) || ['Maintenance', 'Out of Service'].includes(rm.status)) { UI.toast(`Room ${rm.number} is not available — select a replacement room.`, 'error', 'Room not ready'); return false; }
          if (['Dirty', 'Cleaning'].includes(rm.status) && !st.override) { UI.toast(`Room ${rm.number} is ${rm.status.toLowerCase()}. Reassign or tick the override option.`, 'warning', 'Room not clean'); return false; }
        }
        for (const [oldId, newId] of Object.entries(st.swaps)) {
          const r = Engine.changeRoom(b.id, oldId, newId, { keepRate: true, reason: 'Reassigned at check-in' });
          if (!r.ok) { UI.toast(r.error, 'error'); return false; }
          UI.toast(`Room ${roomOf(oldId).number} reassigned to ${roomOf(newId).number}.`, 'info', 'Room assigned');
        }
        st.swaps = {};
        m.setTitle(`Guest Check-in<div class="mh-sub">${b.id} · ${esc(gu().name)} · Room ${Engine.roomNumbers(b)}</div>`);
        return true;
      }
      if (st.step === 6) { st.extra = st.extra.filter(a => a.name.trim()); return true; }
      if (st.step === 8) {
        if (!st.agreement) { UI.toast('The guest must accept the terms & conditions.', 'error', 'Agreement required'); return false; }
        if (!st.signed) { UI.toast('Please capture the guest signature.', 'error', 'Signature required'); return false; }
        return true;
      }
      return true;
    }
    function complete() {
      const b = bk();
      const cap = b.rooms.reduce((s, r) => s + roomOf(r.roomId).adults + (r.extraBeds || 0), 0);
      if (st.adults > cap && st.adults > b.adults) {
        const n = Engine.nights(b);
        b.extraGuestCharge = (st.adults - cap) * Math.max(...b.rooms.map(r => roomOf(r.roomId).extraPersonCharge)) * n;
      }
      b.adults = st.adults; b.children = st.children; b.idType = st.docType; b.additionalGuests = st.extra; b.agreement = true;
      if (st.override) b.rooms.forEach(r => { const rm = roomOf(r.roomId); if (['Dirty', 'Cleaning'].includes(rm.status)) Engine.createHkTask(rm.id, 'Stayover Service', 'High', 'Guest checked in before cleaning completed'); });
      const r = Engine.checkIn(b.id, { idVerified: true, agreement: true, earlyFee: st.earlyFee });
      if (!r.ok) { UI.toast(r.error, 'error', 'Check-in failed'); return false; }
      st.done = true;
      UI.toast(`${Engine.guest(b).name} checked in to Room ${Engine.roomNumbers(b)}.`, 'success', 'Check-in complete');
      App.updateChrome();
      return true;
    }
    $('#ciNext', m.el).onclick = () => {
      if (st.step === 10) { m.close(); App.refresh(); return; }
      if (!validate()) return;
      if (st.step === 9 && !complete()) return;
      st.step++; show();
    };
    $('#ciBack', m.el).onclick = () => { if (st.step > 1 && !st.done) { st.step--; show(); } };
    $('#ciCancel', m.el).onclick = async () => { if (st.step <= 1 || await UI.confirm({ title: 'Cancel check-in', heading: 'Leave the check-in process?', message: 'Guest details already saved will be kept, but the guest will not be checked in.', confirmText: 'Leave' })) m.close(); };
    show();
    return m;
  }

  App.register('checkin', { title: 'Check-in', sub: 'Guest check-in workflow', render });
  App.open.checkin = (id, opts) => wizard(id || null, opts || {});
  App.on('ci-start', () => wizard(null));
  App.on('ci-go', el => wizard(el.dataset.id));
  App.on('ci-slip', el => Docs.checkinSlip(find('bookings', el.dataset.id)));
})();
