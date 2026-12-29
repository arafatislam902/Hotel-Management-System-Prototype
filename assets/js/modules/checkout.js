/* =====================================================================
   Check-out Management — folio review, discount, VAT, payment, invoice
   ===================================================================== */
(function () {
  'use strict';
  const roomOf = id => find('rooms', id);
  const STEPS = ['Select guest', 'Review stay', 'Itemised charges', 'Discount', 'Taxes & payable', 'Payment', 'Complete & invoice'];
  const GROUPS = [
    { key: 'room', label: 'Room charges', icon: 'bi-door-open', tone: 'navy' },
    { key: 'fnb', label: 'Restaurant & F&B', icon: 'bi-cup-hot', tone: 'orange', cats: ['Restaurant', 'Room Service'] },
    { key: 'laundry', label: 'Laundry', icon: 'bi-basket', tone: 'cyan', cats: ['Laundry'] },
    { key: 'minibar', label: 'Minibar', icon: 'bi-cup-straw', tone: 'purple', cats: ['Minibar'] },
    { key: 'services', label: 'Services & extras', icon: 'bi-bag-plus', tone: 'teal', cats: ['Spa & Wellness', 'Transport', 'Tour', 'Banquet & Events', 'Extra Bed', 'Telephone'] },
    { key: 'misc', label: 'Miscellaneous', icon: 'bi-three-dots', tone: 'slate', cats: ['Miscellaneous', 'Damage'] }
  ];
  function groupTotals(b) {
    const c = Engine.calc(b);
    const out = GROUPS.map(g => ({ ...g, amount: 0, n: 0 }));
    out[0].amount = c.roomTotal + c.extraBedTotal + c.extraGuest; out[0].n = c.roomLines.length;
    c.charges.forEach(ch => { const g = out.find(x => x.cats && x.cats.includes(ch.category)) || out[5]; g.amount += ch.amount; g.n++; });
    return out;
  }

  /* ======================= ROUTE PAGE ======================= */
  function render(view) {
    const T = DU.today();
    const inhouse = DB.bookings.filter(b => b.status === 'Checked-in');
    const depToday = inhouse.filter(b => b.checkOut <= T);
    const outToday = DB.bookings.filter(b => b.status === 'Checked-out' && (b.checkedOutAt || '').slice(0, 10) === T).sort((a, b) => b.checkedOutAt.localeCompare(a.checkedOutAt));
    let outstanding = 0; inhouse.forEach(b => { const c = Engine.calc(b); if (c.due > 0) outstanding += c.due; });
    const late = inhouse.filter(b => b.checkOut === T && b.checkOutTime > DB.settings.checkOutTime).length;
    view.innerHTML = `
      <div class="page-head"><div><h1>Check-out</h1><div class="ph-sub">Review folios, apply discounts, settle payments and issue final invoices</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-nav="frontdesk?tab=departures"><i class="bi bi-person-workspace"></i>Departures Board</button><button class="btn btn-primary" data-act="co-start"><i class="bi bi-box-arrow-right"></i>Start Check-out</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Departing Today', value: depToday.length, icon: 'bi-box-arrow-right', tone: 'amber', foot: 'Pending check-out' })}
        ${UI.kpi({ label: 'Checked out Today', value: outToday.length, icon: 'bi-check2-circle', tone: 'green', foot: `${fmt.money(outToday.reduce((s, b) => s + Engine.calc(b).grandTotal, 0))} invoiced` })}
        ${UI.kpi({ label: 'In-house Outstanding', value: fmt.moneyShort(outstanding), icon: 'bi-hourglass-split', tone: 'red', foot: `${inhouse.length} open folios` })}
        ${UI.kpi({ label: 'Late Check-outs', value: late, icon: 'bi-clock-history', tone: 'purple', foot: 'Approved for today' })}
      </div>
      <div class="grid g-2-1">
        <div class="card"><div class="card-h"><h3><i class="bi bi-house-check"></i>In-house Guests</h3><span class="ch-sub">Departures today shown first</span></div><div id="coTable"></div></div>
        <div class="card"><div class="card-h"><h3><i class="bi bi-receipt"></i>Checked out Today</h3></div>
          <div class="list" style="max-height:640px;overflow:auto">${outToday.length ? outToday.map(b => { const g = Engine.guest(b); const c = Engine.calc(b); return `<div class="list-item clickable" data-bk="${b.id}">${UI.avatar(g.name, 'avatar-sm')}<div class="li-main"><div class="li-t">${esc(g.name)}</div><div class="li-s">Room ${Engine.roomNumbers(b)} · ${fmt.time(b.checkedOutAt.slice(11, 16))} · ${esc(b.invoiceNo || '')}</div></div><div class="li-r"><div class="small fw-7">${fmt.money(c.grandTotal)}</div>${c.due > 0 ? `<div class="xs c-red">Due ${fmt.money(c.due)}</div>` : '<div class="xs c-green">Paid</div>'}</div><button class="act" data-act="co-inv" data-id="${b.id}" title="Final invoice"><i class="bi bi-printer"></i></button></div>`; }).join('') : UI.empty('bi-receipt', 'No check-outs yet today')}</div></div>
      </div>`;
    UI.table($('#coTable', view), {
      data: () => DB.bookings.filter(b => b.status === 'Checked-in'),
      search: b => { const g = Engine.guest(b); return b.id + ' ' + g.name + ' ' + g.phone + ' ' + Engine.roomNumbers(b); },
      searchPlaceholder: 'Search room, guest or booking...',
      filters: [{ key: 'when', label: 'All in-house', options: [{ value: 'today', label: 'Departing today' }, { value: 'tomorrow', label: 'Departing tomorrow' }, { value: 'due', label: 'With balance due' }], test: (b, v) => v === 'today' ? b.checkOut <= T : v === 'tomorrow' ? b.checkOut === DU.add(T, 1) : Engine.calc(b).due > 0 }],
      defaultSort: { key: 'checkOut', dir: 'asc' }, pageSize: 12,
      onRowClick: b => wizard(b.id),
      columns: [
        { key: 'rooms', label: 'Room', sort: b => Number(roomOf(b.rooms[0].roomId).number), render: b => `<div class="strong" style="font-size:15px">${Engine.roomNumbers(b)}</div><div class="xs muted">${esc(Engine.roomCats(b))}</div>` },
        { key: 'guest', label: 'Guest', sort: b => Engine.guest(b).name, render: b => { const g = Engine.guest(b); return UI.person(g.name, b.id, UI.vip(g)); } },
        { key: 'checkOut', label: 'Departure', render: b => `<div class="nowrap ${b.checkOut <= T ? 'fw-7' : ''}">${b.checkOut <= T ? 'Today' : fmt.dateShort(b.checkOut)} · ${fmt.time(b.checkOutTime)}</div><div class="xs muted">${Engine.nights(b)} night(s)</div>` },
        { key: 'total', label: 'Folio', cls: 'num', sort: b => Engine.calc(b).grandTotal, render: b => fmt.money(Engine.calc(b).grandTotal) },
        { key: 'due', label: 'Balance', cls: 'num', sort: b => Engine.calc(b).due, render: b => { const c = Engine.calc(b); return `<span class="fw-6 ${c.due > 0 ? 'c-red' : 'c-green'}">${c.due > 0 ? fmt.money(c.due) : 'Settled'}</span>`; } },
        { key: 'act', label: '', sortable: false, render: b => `<button class="btn btn-xs ${b.checkOut <= T ? 'btn-primary' : 'btn-outline'}" data-act="co-go" data-id="${b.id}"><i class="bi bi-box-arrow-right"></i>${b.checkOut <= T ? 'Check-out' : 'Early out'}</button>` }
      ]
    });
    view.addEventListener('click', e => { const it = e.target.closest('[data-bk]'); if (it && !e.target.closest('[data-act]')) App.open.booking(it.dataset.bk); });
  }

  /* ======================= WIZARD ======================= */
  function wizard(bookingId) {
    const T = DU.today();
    const st = { step: bookingId ? 2 : 1, bookingId: bookingId || null, q: '', billMode: 'actual', lateFee: false, cityLedger: false, ledgerNote: '', couponMsg: null, done: false, rating: 0 };
    const m = UI.modal({
      title: 'Guest Check-out', icon: 'bi-box-arrow-right', tone: 'orange', size: 'xl', dismissible: false,
      body: `<div class="vwz"><div class="vsteps" id="coSteps"></div><div class="vwz-pane" id="coPane"></div></div>`,
      footer: `<div class="mf-left"><button class="btn btn-ghost" id="coCancel">Cancel</button><span class="small muted" id="coDue"></span></div><button class="btn btn-outline" id="coBack"><i class="bi bi-arrow-left"></i>Back</button><button class="btn btn-primary" id="coNext">Next<i class="bi bi-arrow-right"></i></button>`
    });
    const pane = $('#coPane', m.body);
    const bk = () => find('bookings', st.bookingId);
    const head = (title, sub) => `<h4>${title}</h4><div class="pane-sub">${sub}</div>`;
    const setHeader = () => { const b = bk(); if (b) m.setTitle(`Guest Check-out<div class="mh-sub">${b.id} · ${esc(Engine.guest(b).name)} · Room ${Engine.roomNumbers(b)}</div>`); };
    const lateApplicable = b => b.checkOut <= T && DU.nowParts().time > DB.settings.checkOutTime && b.checkOutTime <= DB.settings.checkOutTime && !b.charges.some(c => /Late check-out/i.test(c.description));
    if (st.bookingId) setHeader();

    function drawSteps() {
      $('#coSteps', m.body).innerHTML = STEPS.map((s, i) => `<div class="vstep ${i + 1 === st.step ? 'active' : ''} ${i + 1 < st.step ? 'done' : ''}"><span class="vs-n">${i + 1 < st.step ? '<i class="bi bi-check"></i>' : i + 1}</span>${s}</div>`).join('');
      $('#coBack', m.el).style.visibility = st.step > 1 && !st.done ? 'visible' : 'hidden';
      $('#coCancel', m.el).style.visibility = st.done ? 'hidden' : 'visible';
      const nx = $('#coNext', m.el);
      if (st.done) { nx.className = 'btn btn-primary'; nx.innerHTML = '<i class="bi bi-check-lg"></i>Done'; }
      else if (st.step === 7) { nx.className = 'btn btn-success'; nx.innerHTML = '<i class="bi bi-check2-circle"></i>Complete Check-out'; }
      else { nx.className = 'btn btn-primary'; nx.innerHTML = 'Next<i class="bi bi-arrow-right"></i>'; }
      const b = bk();
      $('#coDue', m.el).innerHTML = b && st.step > 1 ? (() => { const c = Engine.calc(b); return `Folio <b>${fmt.money(c.grandTotal)}</b> · ${c.due > 0 ? `<span class="c-red">Due <b>${fmt.money(c.due)}</b></span>` : `<span class="c-green">${c.due < 0 ? 'Refundable ' + fmt.money(-c.due) : 'Settled'}</span>`}`; })() : '';
    }
    const steps = {
      1() {
        pane.innerHTML = head('Select guest', 'Search by room number, guest name or booking ID. Today’s departures are listed first.') + `<div class="search-box mb-2"><i class="bi bi-search"></i><input class="input" id="coq" value="${esc(st.q)}" placeholder="Room, guest, booking..."></div><div id="coRes" style="max-height:420px;overflow:auto"></div>`;
        const draw = () => {
          const q = st.q.toLowerCase();
          const l = DB.bookings.filter(b => b.status === 'Checked-in').filter(b => !q || (b.id + ' ' + Engine.guest(b).name + ' ' + Engine.roomNumbers(b)).toLowerCase().includes(q)).sort((a, b) => a.checkOut.localeCompare(b.checkOut) || Number(roomOf(a.rooms[0].roomId).number) - Number(roomOf(b.rooms[0].roomId).number));
          $('#coRes', pane).innerHTML = `<div class="room-pick-grid" style="max-height:none">${l.map(b => { const g = Engine.guest(b); const c = Engine.calc(b); return `<div class="rp-card" data-pick="${b.id}"><div class="flex justify-between"><span class="rp-no">${Engine.roomNumbers(b)}</span>${b.checkOut <= T ? '<span class="badge b-amber no-dot">Today</span>' : `<span class="xs muted">${fmt.dateShort(b.checkOut)}</span>`}</div><div class="small fw-6" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(g.name)}${g.vip ? ' ⭐' : ''}</div><div class="rp-cat">${b.id}</div><div class="rp-price" style="color:${c.due > 0 ? 'var(--red)' : 'var(--green)'}">${c.due > 0 ? 'Due ' + fmt.money(c.due) : 'Settled'}</div></div>`; }).join('') || UI.empty('bi-search', 'No in-house guest found')}</div>`;
        };
        draw();
        $('#coq', pane).addEventListener('input', debounce(e => { st.q = e.target.value; draw(); }, 150));
        setTimeout(() => $('#coq', pane) && $('#coq', pane).focus(), 50);
        $('#coRes', pane).onclick = e => { const it = e.target.closest('[data-pick]'); if (!it) return; st.bookingId = it.dataset.pick; setHeader(); st.step = 2; show(); };
      },
      2() {
        const b = bk(), g = Engine.guest(b), c = Engine.calc(b);
        const early = b.checkOut > T;
        const actualOut = DU.diff(b.checkIn, T) >= 1 ? T : DU.add(b.checkIn, 1);
        const actualNights = DU.diff(b.checkIn, actualOut);
        const lateFee = Math.round(b.rooms.reduce((s, r) => s + r.rate, 0) * (DB.settings.lateCheckOutFee || 50) / 100);
        pane.innerHTML = head('Review booking', 'Confirm stay details, departure time and any early or late check-out adjustments.') +
          `<div class="profile-hero">${UI.avatar(g.name, 'avatar-lg')}<div class="flex-1"><div class="fw-7" style="font-size:16px">${esc(g.name)}${UI.vip(g)}</div><div class="small muted">${g.id} · ${esc(g.phone)} · ${esc(g.nationality)} · ${esc(g.type)}${g.company ? ' · ' + esc(g.company) : ''}</div></div>${UI.badge(b.status)}</div>
          <div class="kv-grid mb-3">
            <div><div class="k">Booking</div><div class="v">${b.id}</div></div>
            <div><div class="k">Room(s)</div><div class="v">${Engine.roomNumbers(b)} · ${esc(Engine.roomCats(b))}</div></div>
            <div><div class="k">Checked in</div><div class="v">${fmt.dt(b.checkedInAt)}</div></div>
            <div><div class="k">Scheduled departure</div><div class="v">${fmt.date(b.checkOut)} · ${fmt.time(b.checkOutTime)}</div></div>
            <div><div class="k">Nights</div><div class="v">${c.nights}</div></div>
            <div><div class="k">Guests</div><div class="v">${b.adults}A${b.children ? ' ' + b.children + 'C' : ''}</div></div>
            <div><div class="k">Source</div><div class="v">${esc(b.source)}</div></div>
            <div><div class="k">Paid so far</div><div class="v c-green">${fmt.money(c.paid)}</div></div>
          </div>
          ${early ? `<div class="alert alert-warn mb-2"><i class="bi bi-calendar-minus"></i><div class="flex-1"><b>Early departure.</b> Guest is leaving ${DU.diff(T, b.checkOut)} night(s) before the scheduled date (${fmt.date(b.checkOut)}).
            <div class="mt-2 flex gap-3 wrap"><label class="check"><input type="radio" name="bm" value="actual" ${st.billMode === 'actual' ? 'checked' : ''}> Bill actual stay (${actualNights} night${actualNights > 1 ? 's' : ''}${actualOut > T ? ' — minimum charge' : ''})</label><label class="check"><input type="radio" name="bm" value="full" ${st.billMode === 'full' ? 'checked' : ''}> Bill full reserved stay (${c.nights} nights — non-refundable rate)</label></div></div></div>` : ''}
          ${lateApplicable(b) ? `<div class="alert alert-info mb-2"><i class="bi bi-clock-history"></i><div class="flex-1"><b>Late departure.</b> Standard check-out time ${fmt.time(DB.settings.checkOutTime)} has passed.<div class="mt-2"><label class="check"><input type="checkbox" id="lateFee" ${st.lateFee ? 'checked' : ''}> Post late check-out fee of ${fmt.money(lateFee)} (${DB.settings.lateCheckOutFee}% of room rate)</label></div></div></div>` : ''}
          ${b.specialRequests ? `<div class="alert alert-teal small"><i class="bi bi-star"></i><span>${esc(b.specialRequests)}</span></div>` : ''}
          <div class="lbl mt-2 mb-1">Room inspection before departure</div><div class="chips">${['Minibar checked', 'No damages found', 'Key cards returned', 'Safe emptied'].map((x, i) => `<label class="check-card" style="padding:7px 10px"><input type="checkbox" ${i < 2 ? '' : ''} data-insp> <span class="small">${x}</span></label>`).join('')}</div>`;
        $$('input[name=bm]', pane).forEach(r => r.onchange = () => st.billMode = r.value);
        const lf = $('#lateFee', pane); if (lf) lf.onchange = e => st.lateFee = e.target.checked;
        st._lateAmt = lateFee;
      },
      3() {
        const b = bk();
        const gt = groupTotals(b);
        pane.innerHTML = head('Itemised charges', 'Review room charges, services, restaurant bills, laundry, minibar and other charges. Add missing items or void incorrect ones.') +
          `<div class="cg-grid mb-3">${gt.map(g => `<div class="cg-card"><div class="cg-l"><span class="li-ic tone-${g.tone}" style="width:24px;height:24px;font-size:12px;border-radius:7px"><i class="bi ${g.icon}"></i></span>${g.label}</div><div class="cg-v">${fmt.money(g.amount)}</div><div class="cg-n">${g.n} item(s)</div></div>`).join('')}</div>
          <div class="flex justify-between items-center mb-2 wrap gap-2"><div class="lbl">Guest folio</div><div class="flex gap-1 wrap"><button class="btn btn-outline btn-sm" id="coMini"><i class="bi bi-cup-straw"></i>Minibar / quick charges</button><button class="btn btn-outline btn-sm" id="coRest"><i class="bi bi-cup-hot"></i>Restaurant bill</button><button class="btn btn-soft btn-sm" id="coAdd"><i class="bi bi-plus-lg"></i>Add charge</button></div></div>
          <div class="card" id="coLines">${Folio.lines(b, { editable: true })}</div>`;
        Folio.bind($('#coLines', pane), b, () => show());
        $('#coAdd', pane).onclick = () => Charges.open({ bookingId: b.id, onDone: () => show() });
        $('#coMini', pane).onclick = () => Charges.open({ bookingId: b.id, tab: 'quick', onDone: () => show() });
        $('#coRest', pane).onclick = () => Charges.open({ bookingId: b.id, tab: 'restaurant', onDone: () => show() });
      },
      4() {
        const b = bk(), g = Engine.guest(b), c = Engine.calc(b);
        const ctx = { subtotal: c.subtotal, roomTotal: c.roomTotal, categories: c.roomLines.map(l => l.category), nights: c.nights, guest: g, bookingDate: DU.today(), checkIn: b.checkIn };
        const elig = Engine.eligible(ctx);
        pane.innerHTML = head('Apply discount', 'Apply an eligible promotion, a coupon code or a manager-approved adjustment. Totals recalculate instantly.') +
          `<div class="grid g-3-2" style="gap:18px"><div>
            ${b.discount ? `<div class="alert alert-success mb-2"><i class="bi bi-patch-check-fill"></i><div class="flex-1"><b>${esc(b.discount.name)}</b> (${esc(b.discount.code)}) — saving ${fmt.money(c.discount)}</div><button class="btn btn-ghost btn-sm" id="dRm">Remove</button></div>` : '<div class="alert alert-info small mb-2"><i class="bi bi-info-circle"></i><span>No promotion applied to this folio.</span></div>'}
            ${elig.length ? `<div class="lbl mb-1">Eligible offers</div><div class="grid g-2 mb-3" style="gap:8px">${elig.slice(0, 4).map(e => `<div class="sel-card ${b.discount && b.discount.id === e.def.id ? 'selected' : ''}" data-disc="${e.def.id}" style="padding:10px 12px"><div class="flex justify-between gap-1"><b class="small">${esc(e.def.name)}</b><span class="chip">${esc(e.def.code)}</span></div><div class="xs muted mt-1">${esc(e.def.type)} · approx. ${fmt.money(e.estimate)}</div></div>`).join('')}</div>` : ''}
            <div class="field mb-3"><label>Coupon code</label><div class="input-group"><input class="input" id="cpn" placeholder="e.g. WELCOME10" style="text-transform:uppercase"><button class="btn btn-teal" id="cpnGo">Apply</button></div>${st.couponMsg ? `<div class="hint" style="color:${st.couponMsg.ok ? 'var(--green)' : 'var(--red)'}">${esc(st.couponMsg.text)}</div>` : ''}</div>
            <div class="form-grid" style="align-items:end">${UI.field({ name: 'adj', label: 'Manual adjustment (৳)', type: 'number', col: 4, value: b.adjustment || '', min: 0 })}${UI.field({ name: 'adjReason', label: 'Reason / approval', type: 'select', col: 5, value: b.adjustmentReason || '', options: ['', 'Service recovery', 'Loyalty goodwill', 'Rate correction', 'Management approval', 'Rounding off'] })}<div class="col-3"><button class="btn btn-outline btn-block" id="adjGo"><i class="bi bi-check-lg"></i>Apply</button></div></div>
          </div><div class="card"><div class="card-b">${Folio.summary(b)}</div></div></div>`;
        const save = (msg) => { Store.save(); UI.toast(msg + ` New total ${fmt.money(Engine.calc(b).grandTotal)}.`, 'success', 'Invoice recalculated'); show(); };
        const rm = $('#dRm', pane); if (rm) rm.onclick = () => { b.discount = null; st.couponMsg = null; save('Discount removed.'); };
        $$('[data-disc]', pane).forEach(x => x.onclick = () => { const e = elig.find(y => y.def.id === x.dataset.disc); b.discount = e.discount; Engine.useDiscount(e.discount); App.log(`Discount ${e.def.code} applied to ${b.id} at check-out.`, 'bi-ticket-perforated'); save(`${e.def.name} applied.`); });
        $('#cpnGo', pane).onclick = () => {
          const code = $('#cpn', pane).value.trim().toUpperCase();
          const r = Engine.validateCode(code, ctx);
          if (!r.ok) { st.couponMsg = { ok: false, text: r.reason }; UI.toast(r.reason, 'error', 'Coupon not applied'); return show(); }
          b.discount = r.discount; Engine.useDiscount(r.discount); st.couponMsg = { ok: true, text: 'Applied: ' + r.def.name };
          App.log(`Coupon ${code} applied to ${b.id} at check-out.`, 'bi-ticket-perforated'); save(`Coupon ${code} applied.`);
        };
        $('#cpn', pane).addEventListener('keydown', e => { if (e.key === 'Enter') $('#cpnGo', pane).click(); });
        $('#adjGo', pane).onclick = () => {
          const v = UI.readForm(pane); const amt = Math.max(0, +v.adj || 0);
          if (amt && !v.adjReason) return UI.toast('Select a reason for the manual adjustment.', 'error');
          b.adjustment = amt; b.adjustmentReason = amt ? v.adjReason : '';
          if (amt) App.log(`Manual adjustment ${fmt.money(amt)} on ${b.id} (${v.adjReason}).`, 'bi-pencil');
          save(amt ? `Adjustment of ${fmt.money(amt)} applied.` : 'Adjustment cleared.');
        };
      },
      5() {
        const b = bk(), c = Engine.calc(b), s = DB.settings;
        pane.innerHTML = head('Taxes & final payable', `VAT ${s.vatRate}% and service charge ${s.serviceChargeRate}% are calculated on the net amount after discounts, as per NBR rules. Advance payments are deducted.`) +
          `<div class="grid g-2" style="gap:18px"><div>
            <div class="mini-stats mb-3">
              <div class="mini-stat"><div class="l">Net amount</div><div class="v">${fmt.money(c.taxable)}</div></div>
              <div class="mini-stat"><div class="l">Service charge ${s.serviceChargeRate}%</div><div class="v">${fmt.money(c.serviceCharge)}</div></div>
              ${c.sd ? `<div class="mini-stat"><div class="l">SD ${s.sdRate}%</div><div class="v">${fmt.money(c.sd)}</div></div>` : ''}
              <div class="mini-stat"><div class="l">VAT ${s.vatRate}%</div><div class="v">${fmt.money(c.vat)}</div></div>
              <div class="mini-stat"><div class="l">Advance deducted</div><div class="v c-green">${fmt.money(c.paid)}</div></div>
            </div>
            <div class="folio-total"><div class="l">${c.due >= 0 ? 'Final payable' : 'Refundable to guest'}</div><div class="v">${fmt.money(Math.abs(c.due))}</div><div class="xs" style="color:#a6b8d2">Grand total ${fmt.money(c.grandTotal)} − paid ${fmt.money(c.paid)}</div></div>
            <div class="small muted mt-2"><i class="bi bi-info-circle"></i> ${fmt.words(Math.abs(c.due))}</div>
          </div><div class="card"><div class="card-b">${Folio.summary(b)}</div></div></div>`;
      },
      6() {
        const b = bk(), g = Engine.guest(b), c = Engine.calc(b);
        pane.innerHTML = head('Payment', 'Settle the balance with any payment method — split across methods if required.') +
          `<div class="grid g-2" style="gap:18px"><div>
            <div class="folio-total mb-3"><div class="l">${c.due > 0 ? 'Balance to collect' : c.due < 0 ? 'Refund due to guest' : 'Folio settled'}</div><div class="v">${fmt.money(Math.abs(c.due))}</div></div>
            ${c.due > 0 ? `<button class="btn btn-success btn-lg btn-block" id="coPay"><i class="bi bi-cash-coin"></i>Receive ${fmt.money(c.due)}</button>
              <div class="card mt-3"><div class="card-b"><label class="check"><input type="checkbox" id="ledger" ${st.cityLedger ? 'checked' : ''}> <b>Transfer balance to ${g.type === 'Corporate' ? 'corporate account' : 'city ledger'}</b></label><div class="xs muted mt-1">${g.type === 'Corporate' ? `Bill ${esc(g.company || 'company')} — corporate invoice issued with 30-day credit terms.` : 'Guest leaves with an approved outstanding balance (manager approval required).'}</div>${UI.form([{ name: 'ledgerNote', label: 'Authorisation / reference', col: 12, value: st.ledgerNote, placeholder: g.type === 'Corporate' ? 'e.g. PO-2291 approved by HR' : 'e.g. Approved by GM' }])}</div></div>`
              : c.due < 0 ? `<button class="btn btn-outline btn-lg btn-block" id="coRefund"><i class="bi bi-arrow-return-left"></i>Refund ${fmt.money(-c.due)}</button><div class="small muted mt-2">Or keep as credit on the guest profile.</div>`
              : '<div class="alert alert-success"><i class="bi bi-check-circle-fill"></i><span>The folio is fully settled. You can complete the check-out.</span></div>'}
          </div><div><div class="lbl mb-1">Payments on this folio</div><div id="coPays">${Folio.payments(b)}</div></div></div>`;
        Folio.bind($('#coPays', pane), b);
        const p = $('#coPay', pane); if (p) p.onclick = () => Pay.open({ bookingId: b.id, type: 'Full', amount: c.due, title: 'Settle Folio', onDone: () => show() });
        const r = $('#coRefund', pane); if (r) r.onclick = () => Pay.open({ bookingId: b.id, type: 'Refund', lockType: true, amount: -c.due, onDone: () => show() });
        const l = $('#ledger', pane); if (l) l.onchange = e => st.cityLedger = e.target.checked;
        const n = $('input[name=ledgerNote]', pane); if (n) n.oninput = e => st.ledgerNote = e.target.value;
      },
      7() {
        const b = bk(), g = Engine.guest(b), c = Engine.calc(b);
        if (st.done) {
          const last = Engine.payments(b.id).filter(p => p.status === 'Success' && p.type !== 'Refund').sort((x, y) => y.date.localeCompare(x.date))[0];
          pane.innerHTML = `<div class="processing" style="padding:22px 10px"><div class="success-burst"><i class="bi bi-check-lg"></i></div><div class="fw-7" style="font-size:20px">Check-out complete</div><div class="muted mt-1">${esc(g.name)} has checked out of Room ${Engine.roomNumbers(b)} · Invoice <b>${esc(b.invoiceNo)}</b></div><div class="small muted mt-1">Room(s) marked <b>Dirty</b> and sent to housekeeping · financial records & dashboard updated</div></div>
            <div class="quick-actions" style="max-width:700px;margin:0 auto;grid-template-columns:repeat(4,1fr)">
              <div class="qa" id="dInv"><div class="qa-ic tone-navy"><i class="bi bi-file-earmark-text"></i></div>Final Invoice</div>
              <div class="qa" id="dRc"><div class="qa-ic tone-green"><i class="bi bi-receipt"></i></div>Money Receipt</div>
              <div class="qa" id="dCorp"><div class="qa-ic tone-gold"><i class="bi bi-building"></i></div>Corporate Invoice</div>
              <div class="qa" id="dMail"><div class="qa-ic tone-blue"><i class="bi bi-envelope"></i></div>Email Invoice</div>
            </div>
            <div class="card mt-3" style="max-width:700px;margin:16px auto 0"><div class="card-b flex items-center justify-between wrap gap-2"><div><div class="fw-7 small">Guest feedback</div><div class="xs muted">How was the stay? (quick rating at the desk)</div></div><div id="stars" style="font-size:22px;color:var(--gold);cursor:pointer">${[1, 2, 3, 4, 5].map(i => `<i class="bi bi-star${i <= st.rating ? '-fill' : ''}" data-star="${i}"></i>`).join(' ')}</div></div></div>`;
          $('#dInv', pane).onclick = () => Docs.invoice(b);
          $('#dRc', pane).onclick = () => last ? Docs.receipt(last) : UI.toast('No payment was recorded on this folio.', 'info');
          $('#dCorp', pane).onclick = () => Docs.invoice(b, { corporate: true, title: 'Corporate Invoice' });
          $('#dMail', pane).onclick = () => UI.toast(g.email ? `Invoice ${b.invoiceNo} emailed to ${g.email} (simulated).` : 'No email address on the guest profile.', g.email ? 'success' : 'warning', 'Email');
          $('#stars', pane).onclick = e => { const s = e.target.closest('[data-star]'); if (!s) return; st.rating = +s.dataset.star; g.lastRating = st.rating; Store.save(); UI.toast(`Thank you! ${st.rating}-star feedback recorded.`, 'success', 'Feedback'); steps[7](); };
          return;
        }
        pane.innerHTML = head('Complete check-out', 'Confirm to close the folio, release the room to housekeeping and generate the final invoice.') +
          `<div class="kv-grid mb-3">
            <div><div class="k">Guest</div><div class="v">${esc(g.name)}</div></div>
            <div><div class="k">Room(s)</div><div class="v">${Engine.roomNumbers(b)}</div></div>
            <div><div class="k">Stay</div><div class="v">${fmt.date(b.checkIn)} → ${fmt.date(b.checkOut)} (${c.nights}N)</div></div>
            <div><div class="k">Grand total</div><div class="v">${fmt.money(c.grandTotal)}</div></div>
            <div><div class="k">Paid</div><div class="v c-green">${fmt.money(c.paid)}</div></div>
            <div><div class="k">Balance</div><div class="v ${c.due > 0 ? 'c-red' : ''}">${fmt.money(Math.max(0, c.due))}${c.due > 0 && st.cityLedger ? ' → ledger' : ''}</div></div>
          </div>
          ${c.due > 0 && !st.cityLedger ? `<div class="alert alert-danger small"><i class="bi bi-exclamation-octagon"></i><span>Outstanding balance of <b>${fmt.money(c.due)}</b>. Go back to collect payment or transfer to the corporate account / city ledger.</span></div>` : '<div class="alert alert-success small"><i class="bi bi-check-circle"></i><span>Folio is ready to close.</span></div>'}
          <div class="alert alert-teal small mt-2"><i class="bi bi-arrow-repeat"></i><span>On completion: booking → <b>Checked-out</b>, room(s) → <b>Dirty</b> with housekeeping task, final invoice number generated, dashboard & financial reports updated.</span></div>`;
      }
    };
    function show() { drawSteps(); steps[st.step](); }
    async function next() {
      const b = bk();
      if (st.done) { m.close(); App.refresh(); return; }
      if (st.step === 1 && !b) return UI.toast('Select an in-house guest.', 'error');
      if (st.step === 2) {
        if (b.checkOut > T && st.billMode === 'actual') {
          const newOut = DU.diff(b.checkIn, T) >= 1 ? T : DU.add(b.checkIn, 1);
          if (newOut !== b.checkOut) { const r = Engine.updateBooking(b.id, { checkOut: newOut }); if (!r.ok) return UI.toast(r.error, 'error'); UI.toast(`Stay adjusted to ${Engine.nights(b)} night(s) — folio recalculated.`, 'info', 'Early departure'); }
        }
        if (st.lateFee && lateApplicable(b)) { Engine.addCharge(b.id, { category: 'Miscellaneous', description: 'Late check-out fee', qty: 1, rate: st._lateAmt }); st.lateFee = false; }
      }
      if (st.step === 6) {
        const c = Engine.calc(b);
        if (c.due > 0 && !st.cityLedger) {
          const ok = await UI.confirm({ title: 'Outstanding balance', heading: `${fmt.money(c.due)} is still due`, message: 'Collect the payment or transfer the balance to the corporate account / city ledger before completing check-out.', confirmText: 'Collect Payment', icon: 'bi-cash-coin' });
          if (ok) Pay.open({ bookingId: b.id, type: 'Full', amount: c.due, title: 'Settle Folio', onDone: () => show() });
          return;
        }
        if (c.due > 0 && st.cityLedger && !st.ledgerNote.trim()) return UI.toast('Enter the authorisation reference for the ledger transfer.', 'error', 'Authorisation required');
      }
      if (st.step === 7) {
        const c = Engine.calc(b);
        if (c.due > 0 && !st.cityLedger) { st.step = 6; show(); return UI.toast('Settle the balance before completing check-out.', 'error'); }
        if (st.cityLedger && c.due > 0) { b.cityLedger = true; b.notes = ((b.notes || '') + ` Balance ${fmt.money(c.due)} transferred to ${Engine.guest(b).type === 'Corporate' ? 'corporate account' : 'city ledger'} (${st.ledgerNote}).`).trim(); }
        const r = Engine.checkOut(b.id, { early: false });
        if (!r.ok) return UI.toast(r.error, 'error', 'Check-out failed');
        st.done = true;
        UI.toast(`${Engine.guest(b).name} checked out. Invoice ${b.invoiceNo} generated.`, 'success', 'Check-out complete');
        App.updateChrome();
        return show();
      }
      st.step++; show();
    }
    $('#coNext', m.el).onclick = next;
    $('#coBack', m.el).onclick = () => { if (st.step > 1 && !st.done) { st.step--; show(); } };
    $('#coCancel', m.el).onclick = () => { m.close(); App.refresh(); };
    show();
    return m;
  }

  App.register('checkout', { title: 'Check-out', sub: 'Guest check-out & billing', render });
  App.open.checkout = id => wizard(id || null);
  App.on('co-start', () => wizard(null));
  App.on('co-go', el => wizard(el.dataset.id));
  App.on('co-inv', el => Docs.invoice(find('bookings', el.dataset.id)));
})();
