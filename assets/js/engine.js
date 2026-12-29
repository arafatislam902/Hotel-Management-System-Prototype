/* =====================================================================
   Grand Horizon HMS — Business engine
   Folio calculation · availability · booking lifecycle · payments · KPIs
   All functions read/write the global DB state and call Store.save().
   ===================================================================== */
(function () {
  'use strict';
  const ACTIVE = ['Pending', 'Confirmed', 'Checked-in'];
  const room = id => (window.DB.rooms || []).find(r => r.id === id);

  const Engine = {
    ACTIVE,

    nights(b) { return Math.max(1, DU.diff(b.checkIn, b.checkOut)); },

    /* ---------- Folio calculation ---------- */
    calc(b, S) {
      S = S || window.DB;
      const set = S.settings;
      const nights = Engine.nights(b);
      const roomLines = b.rooms.map(r => {
        const rm = S.rooms.find(x => x.id === r.roomId) || {};
        const extraBedAmt = (r.extraBeds || 0) * (rm.extraBedCharge || 0) * nights;
        return { roomId: r.roomId, number: rm.number, category: rm.category, rate: r.rate, nights, amount: r.rate * nights, extraBeds: r.extraBeds || 0, extraBedAmt };
      });
      const roomTotal = roomLines.reduce((s, x) => s + x.amount, 0);
      const extraBedTotal = roomLines.reduce((s, x) => s + x.extraBedAmt, 0);
      const extraGuest = Number(b.extraGuestCharge) || 0;
      const charges = b.charges || [];
      const chargesTotal = charges.reduce((s, c) => s + (Number(c.amount) || 0), 0);
      const subtotal = roomTotal + extraBedTotal + extraGuest + chargesTotal;

      let discount = 0;
      const d = b.discount;
      if (d) {
        let base = 0;
        if (!d.roomsExcluded) {
          const cats = d.categories || [];
          base += roomLines.filter(l => !cats.length || cats.includes(l.category)).reduce((s, l) => s + l.amount + l.extraBedAmt, 0);
          if (!cats.length) base += extraGuest;
        }
        if (d.services && d.services.length) base += charges.filter(c => d.services.includes(c.category)).reduce((s, c) => s + c.amount, 0);
        discount = d.kind === 'percent' ? Math.round(base * d.value / 100) : Math.min(base, Number(d.value) || 0);
        if (d.max) discount = Math.min(discount, d.max);
      }
      const adjustment = Math.min(Number(b.adjustment) || 0, subtotal - discount);
      let taxable = Math.max(0, subtotal - discount - adjustment);

      const cancelled = b.status === 'Cancelled' || b.status === 'No-show';
      if (cancelled) taxable = Number(b.cancellationFee) || 0;
      const scRate = set.serviceChargeRate || 0, sdRate = set.sdRate || 0, vatRate = set.vatRate || 0;
      const serviceCharge = cancelled ? 0 : Math.round(taxable * scRate / 100);
      const sd = cancelled ? 0 : Math.round(taxable * sdRate / 100);
      const vat = cancelled ? 0 : Math.round((taxable + serviceCharge + sd) * vatRate / 100);
      const grandTotal = taxable + serviceCharge + sd + vat;

      const pays = S.payments.filter(p => p.bookingId === b.id && p.status === 'Success');
      const paidIn = pays.filter(p => p.type !== 'Refund').reduce((s, p) => s + p.amount, 0);
      const refunded = pays.filter(p => p.type === 'Refund').reduce((s, p) => s + p.amount, 0);
      const paid = paidIn - refunded;
      const due = grandTotal - paid;
      return {
        nights, roomLines, roomTotal, extraBedTotal, extraGuest, charges, chargesTotal, subtotal, discount, adjustment, taxable,
        serviceCharge, sd, vat, grandTotal, paidIn, refunded, paid, due, scRate, sdRate, vatRate, cancelled,
        payStatus: grandTotal <= 0 ? (paid > 0 ? 'Refund' : 'Settled') : (due <= 0 ? 'Paid' : (paid > 0 ? 'Partial' : 'Unpaid'))
      };
    },

    /* quick estimate for a draft (booking form) */
    quote(draft) { return Engine.calc(Object.assign({ id: '__draft__', charges: [], rooms: [], status: 'Pending' }, draft)); },

    payments(bookingId) { return DB.payments.filter(p => p.bookingId === bookingId); },
    guest(b) { return DB.guests.find(g => g.id === b.guestId) || { name: 'Unknown guest', id: '' }; },
    roomNumbers(b) { return b.rooms.map(r => (room(r.roomId) || {}).number).filter(Boolean).join(', '); },
    roomCats(b) { return [...new Set(b.rooms.map(r => (room(r.roomId) || {}).category))].join(', '); },

    /* ---------- Availability ---------- */
    conflicts(roomId, from, to, excludeId) {
      return DB.bookings.filter(b => b.id !== excludeId && ACTIVE.includes(b.status) && b.rooms.some(r => r.roomId === roomId) && b.checkIn < to && b.checkOut > from);
    },
    isFree(roomId, from, to, excludeId) {
      const r = room(roomId); if (!r) return false;
      if (['Maintenance', 'Out of Service'].includes(r.status) && from <= DU.add(DU.today(), 2)) return false;
      return Engine.conflicts(roomId, from, to, excludeId).length === 0;
    },
    available(from, to, opts = {}) {
      return DB.rooms.filter(r => (!opts.category || r.category === opts.category) && (!opts.floorId || r.floorId === opts.floorId) && Engine.isFree(r.id, from, to, opts.exclude))
        .sort((a, b) => Number(a.number) - Number(b.number));
    },
    /* booking currently occupying the room (checked-in) */
    currentBooking(roomId) { return DB.bookings.find(b => b.status === 'Checked-in' && b.rooms.some(r => r.roomId === roomId)); },
    nextBooking(roomId) { const T = DU.today(); return DB.bookings.filter(b => ['Pending', 'Confirmed'].includes(b.status) && b.rooms.some(r => r.roomId === roomId) && b.checkOut > T).sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0]; },
    roomBookingOn(roomId, date) { return DB.bookings.find(b => ACTIVE.concat(['Checked-out']).includes(b.status) && b.rooms.some(r => r.roomId === roomId) && b.checkIn <= date && b.checkOut > date); },

    /* ---------- Discounts ---------- */
    discountRef(d) { return { id: d.id, code: d.code, name: d.name, kind: d.kind, value: d.value, max: d.maxDiscount, categories: (d.categories || []).slice(), roomsExcluded: !!d.roomsExcluded, services: (d.services || []).slice() }; },
    /* ctx: { subtotal, categories:[], nights, guest, bookingDate, checkIn, code } -> { ok, reason, discount } */
    checkDiscount(d, ctx) {
      const T = ctx.bookingDate || DU.today();
      if (d.status !== 'Active') return { ok: false, reason: 'This offer is inactive.' };
      if (d.startDate && T < d.startDate) return { ok: false, reason: 'Offer starts on ' + fmt.date(d.startDate) + '.' };
      if (d.endDate && T > d.endDate) return { ok: false, reason: 'Offer expired on ' + fmt.date(d.endDate) + '.' };
      if (d.usageLimit && d.used >= d.usageLimit) return { ok: false, reason: 'Usage limit reached.' };
      if (d.minAmount && ctx.subtotal < d.minAmount) return { ok: false, reason: 'Minimum booking amount is ' + fmt.money(d.minAmount) + '.' };
      if (d.categories && d.categories.length && !d.roomsExcluded && !(ctx.categories || []).some(c => d.categories.includes(c))) return { ok: false, reason: 'Valid only for: ' + d.categories.join(', ') + '.' };
      if (d.minNights && (ctx.nights || 0) < d.minNights) return { ok: false, reason: 'Requires a minimum stay of ' + d.minNights + ' nights.' };
      if (d.minAdvance && ctx.checkIn && DU.diff(T, ctx.checkIn) < d.minAdvance) return { ok: false, reason: 'Must be booked ' + d.minAdvance + '+ days before arrival.' };
      if (d.guestType && (!ctx.guest || ctx.guest.type !== d.guestType)) return { ok: false, reason: 'Only for ' + d.guestType.toLowerCase() + ' guests.' };
      if (d.vip && (!ctx.guest || !ctx.guest.vip)) return { ok: false, reason: 'Only for VIP guests.' };
      return { ok: true, discount: Engine.discountRef(d) };
    },
    validateCode(code, ctx) {
      const d = DB.discounts.find(x => x.code.toUpperCase() === String(code || '').trim().toUpperCase());
      if (!d) return { ok: false, reason: 'Coupon code not found.' };
      const r = Engine.checkDiscount(d, ctx); r.def = d; return r;
    },
    eligible(ctx) {
      return DB.discounts.filter(d => d.auto || ['Corporate Discount', 'VIP Guest Discount', 'Long Stay Discount', 'Early Booking Discount', 'Seasonal Discount'].includes(d.type))
        .map(d => ({ d, r: Engine.checkDiscount(d, ctx) })).filter(x => x.r.ok)
        .map(x => ({ def: x.d, discount: x.r.discount, estimate: x.d.kind === 'percent' ? Math.min(Math.round((ctx.roomTotal || ctx.subtotal) * x.d.value / 100), x.d.maxDiscount || Infinity) : x.d.value }))
        .sort((a, b) => b.estimate - a.estimate);
    },
    useDiscount(ref) { if (!ref) return; const d = DB.discounts.find(x => x.id === ref.id); if (d) d.used = (d.used || 0) + 1; },

    /* ---------- Booking lifecycle ---------- */
    newBookingId() { return (DB.settings.invoice.bookingPrefix || 'BK-') + Seq.next('booking', 10000); },
    createBooking(data) {
      for (const r of data.rooms) {
        if (!Engine.isFree(r.roomId, data.checkIn, data.checkOut)) {
          const rm = room(r.roomId);
          return { ok: false, error: `Room ${rm ? rm.number : r.roomId} is not available for the selected dates. Please choose another room.` };
        }
      }
      if (data.checkOut <= data.checkIn) return { ok: false, error: 'Check-out date must be after check-in date.' };
      const now = DU.now();
      const b = Object.assign({
        id: Engine.newBookingId(), bookingDate: DU.today(), createdAt: now, status: DB.settings.booking.autoConfirm ? 'Confirmed' : 'Pending',
        checkInTime: DB.settings.checkInTime, checkOutTime: DB.settings.checkOutTime, adults: 1, children: 0, source: 'Walk-in', staffId: 'EMP-003',
        specialRequests: '', notes: '', discount: null, adjustment: 0, adjustmentReason: '', extraGuestCharge: 0, charges: [], additionalGuests: [],
        idVerified: false, idType: 'NID', agreement: false, checkedInAt: null, checkedOutAt: null, cancelledAt: null, cancelReason: '', cancellationFee: 0, invoiceNo: null, groupName: ''
      }, data);
      if (!b.id) b.id = Engine.newBookingId();
      DB.bookings.push(b);
      if (b.discount) Engine.useDiscount(b.discount);
      Engine.syncRoomStatus(b);
      const g = Engine.guest(b);
      App.log(`New booking ${b.id} created for ${g.name} (${Engine.roomNumbers(b)}).`, 'bi-calendar-plus');
      if (DB.settings.notifications.newBooking) App.notify(`New booking ${b.id} — ${g.name}, ${Engine.roomCats(b)} for ${Engine.nights(b)} night(s) from ${fmt.date(b.checkIn)}.`, 'bi-calendar-plus', 'teal', 'bookings');
      Store.save();
      return { ok: true, booking: b };
    },
    updateBooking(id, patch) {
      const b = DB.bookings.find(x => x.id === id); if (!b) return { ok: false, error: 'Booking not found.' };
      const next = Object.assign({}, b, patch);
      if (next.checkOut <= next.checkIn) return { ok: false, error: 'Check-out date must be after check-in date.' };
      if (ACTIVE.includes(next.status)) {
        for (const r of next.rooms) {
          if (Engine.conflicts(r.roomId, next.checkIn, next.checkOut, id).length) { const rm = room(r.roomId); return { ok: false, error: `Room ${rm.number} is already booked for these dates.` }; }
        }
      }
      const oldRooms = b.rooms.map(r => r.roomId);
      Object.assign(b, patch);
      oldRooms.forEach(rid => Engine.refreshRoom(rid));
      Engine.syncRoomStatus(b);
      App.log(`Booking ${b.id} updated.`, 'bi-pencil-square');
      Store.save();
      return { ok: true, booking: b };
    },
    /* change a room on a booking (reservation or in-house) */
    changeRoom(id, oldRoomId, newRoomId, opts = {}) {
      const b = DB.bookings.find(x => x.id === id); if (!b) return { ok: false, error: 'Booking not found.' };
      const nr = room(newRoomId); if (!nr) return { ok: false, error: 'Room not found.' };
      const from = b.status === 'Checked-in' ? DU.today() : b.checkIn;
      if (!Engine.isFree(newRoomId, from < b.checkOut ? from : b.checkIn, b.checkOut, b.id)) return { ok: false, error: `Room ${nr.number} is not available for the remaining stay.` };
      const line = b.rooms.find(r => r.roomId === oldRoomId); if (!line) return { ok: false, error: 'Original room not on booking.' };
      const old = room(oldRoomId);
      line.roomId = newRoomId;
      if (opts.keepRate === false) line.rate = nr.basePrice;
      if (b.status === 'Checked-in') {
        nr.status = 'Occupied';
        if (old) { old.status = 'Dirty'; old.hkStatus = 'Dirty'; Engine.createHkTask(old.id, 'Checkout Cleaning', 'High', 'Room change — guest moved to ' + nr.number); }
      } else { if (old) Engine.refreshRoom(old.id); Engine.syncRoomStatus(b); }
      App.log(`Room change on ${b.id}: ${old ? old.number : ''} → ${nr.number}${opts.reason ? ' (' + opts.reason + ')' : ''}.`, 'bi-arrow-left-right');
      Store.save();
      return { ok: true };
    },
    moveBooking(id, newCheckIn, roomMap) { // used by calendar drag & drop
      const b = DB.bookings.find(x => x.id === id); if (!b) return { ok: false, error: 'Booking not found.' };
      if (!['Pending', 'Confirmed'].includes(b.status) && newCheckIn !== b.checkIn) return { ok: false, error: 'Only upcoming reservations can be moved to new dates.' };
      const n = Engine.nights(b);
      const ci = newCheckIn, co = DU.add(newCheckIn, n);
      if (b.status !== 'Checked-in' && ci < DU.today()) return { ok: false, error: 'Reservations cannot be moved into the past.' };
      const rooms = b.rooms.map(r => ({ ...r, roomId: (roomMap && roomMap[r.roomId]) || r.roomId }));
      for (const r of rooms) { if (!Engine.isFree(r.roomId, ci, co, b.id)) { return { ok: false, error: `Room ${room(r.roomId).number} is not available from ${fmt.date(ci)} to ${fmt.date(co)}.` }; } }
      if (b.status === 'Checked-in') { // room change only
        const [oldId] = Object.keys(roomMap || {}); if (!oldId) return { ok: false, error: 'No change.' };
        return Engine.changeRoom(id, oldId, roomMap[oldId], { reason: 'moved on calendar' });
      }
      const oldRooms = b.rooms.map(r => r.roomId);
      b.checkIn = ci; b.checkOut = co; b.rooms = rooms;
      oldRooms.forEach(rid => Engine.refreshRoom(rid));
      Engine.syncRoomStatus(b);
      App.log(`Booking ${b.id} moved to ${fmt.date(ci)} (Room ${Engine.roomNumbers(b)}).`, 'bi-arrows-move');
      Store.save();
      return { ok: true };
    },
    cancelBooking(id, reason, fee = 0) {
      const b = DB.bookings.find(x => x.id === id); if (!b) return { ok: false };
      b.status = 'Cancelled'; b.cancelledAt = DU.now(); b.cancelReason = reason || 'Cancelled by guest'; b.cancellationFee = Number(fee) || 0;
      b.rooms.forEach(r => Engine.refreshRoom(r.roomId));
      App.log(`Booking ${b.id} cancelled — ${b.cancelReason}.`, 'bi-x-circle');
      App.notify(`Booking ${b.id} (${Engine.guest(b).name}) was cancelled.`, 'bi-x-circle', 'red', 'bookings');
      Store.save();
      return { ok: true, booking: b };
    },
    noShow(id) {
      const b = DB.bookings.find(x => x.id === id); if (!b) return { ok: false };
      b.status = 'No-show'; b.cancelledAt = DU.now(); b.cancelReason = 'Guest did not arrive'; b.cancellationFee = b.rooms.reduce((s, r) => s + r.rate, 0);
      b.rooms.forEach(r => Engine.refreshRoom(r.roomId));
      App.log(`Booking ${b.id} marked as no-show.`, 'bi-person-x');
      Store.save();
      return { ok: true };
    },
    confirm(id) { const b = DB.bookings.find(x => x.id === id); if (!b) return; b.status = 'Confirmed'; App.log(`Booking ${b.id} confirmed.`, 'bi-check2-circle'); Store.save(); },

    checkIn(id, opts = {}) {
      const b = DB.bookings.find(x => x.id === id); if (!b) return { ok: false, error: 'Booking not found.' };
      if (!['Pending', 'Confirmed'].includes(b.status)) return { ok: false, error: 'This booking cannot be checked in (status: ' + b.status + ').' };
      for (const r of b.rooms) {
        const rm = room(r.roomId);
        const cur = Engine.currentBooking(r.roomId);
        if (cur && cur.id !== b.id) return { ok: false, error: `Room ${rm.number} is still occupied by ${Engine.guest(cur).name}. Please assign another room.` };
        if (['Maintenance', 'Out of Service'].includes(rm.status)) return { ok: false, error: `Room ${rm.number} is under ${rm.status.toLowerCase()}.` };
      }
      const T = DU.today();
      b.status = 'Checked-in'; b.checkedInAt = DU.now(); b.idVerified = opts.idVerified !== false; b.agreement = opts.agreement !== false;
      if (b.checkIn > T) { b.checkIn = T; }
      if (opts.earlyFee) b.charges.push(Engine.makeCharge({ category: 'Miscellaneous', description: 'Early check-in fee', qty: 1, rate: opts.earlyFee }));
      b.rooms.forEach(r => { const rm = room(r.roomId); rm.status = 'Occupied'; rm.hkStatus = 'Clean'; });
      const g = Engine.guest(b);
      App.log(`${g.name} checked in to Room ${Engine.roomNumbers(b)} (${b.id}).`, 'bi-box-arrow-in-right');
      if (DB.settings.notifications.checkIn) App.notify(`${g.name} checked in — Room ${Engine.roomNumbers(b)}.`, 'bi-box-arrow-in-right', 'green', 'frontdesk');
      Store.save();
      return { ok: true, booking: b };
    },
    checkOut(id, opts = {}) {
      const b = DB.bookings.find(x => x.id === id); if (!b) return { ok: false, error: 'Booking not found.' };
      if (b.status !== 'Checked-in') return { ok: false, error: 'Only in-house guests can be checked out.' };
      const T = DU.today();
      if (b.checkOut > T && opts.early !== false) b.checkOut = DU.diff(b.checkIn, T) >= 1 ? T : DU.add(b.checkIn, 1);
      b.status = 'Checked-out'; b.checkedOutAt = DU.now();
      if (!b.invoiceNo) b.invoiceNo = (DB.settings.invoice.invoicePrefix || 'INV-') + T.slice(0, 4) + '-' + pad(Seq.next('invoice', 0), 5);
      b.rooms.forEach(r => { const rm = room(r.roomId); rm.status = 'Dirty'; rm.hkStatus = 'Dirty'; Engine.createHkTask(rm.id, 'Checkout Cleaning', 'High', 'Guest checked out — ' + b.id); });
      const g = Engine.guest(b);
      App.log(`${g.name} checked out from Room ${Engine.roomNumbers(b)}. Invoice ${b.invoiceNo}.`, 'bi-box-arrow-right');
      if (DB.settings.notifications.checkOut) App.notify(`${g.name} checked out — Room ${Engine.roomNumbers(b)} sent to housekeeping.`, 'bi-box-arrow-right', 'orange', 'housekeeping');
      Store.save();
      return { ok: true, booking: b };
    },

    /* ---------- Charges & payments ---------- */
    makeCharge(c) {
      const qty = Number(c.qty) || 1, rate = Number(c.rate) || 0;
      return Object.assign({ id: 'CH-' + Seq.next('charge', 0), date: DU.today(), category: 'Miscellaneous', description: '', qty, rate, amount: Math.round(qty * rate), ref: '', postedBy: 'EMP-003' }, c, { qty, rate, amount: Math.round(qty * rate) });
    },
    addCharge(bookingId, c) {
      const b = DB.bookings.find(x => x.id === bookingId); if (!b) return { ok: false, error: 'Booking not found.' };
      const ch = Engine.makeCharge(c);
      b.charges.push(ch);
      App.log(`${ch.description} (${fmt.money(ch.amount)}) posted to ${b.id} — Room ${Engine.roomNumbers(b)}.`, 'bi-bag-plus');
      Store.save();
      return { ok: true, charge: ch };
    },
    removeCharge(bookingId, chargeId) {
      const b = DB.bookings.find(x => x.id === bookingId); if (!b) return;
      const ch = b.charges.find(c => c.id === chargeId);
      b.charges = b.charges.filter(c => c.id !== chargeId);
      if (ch) App.log(`Charge "${ch.description}" voided on ${b.id}.`, 'bi-trash');
      Store.save();
    },
    addPayment(p) {
      const isRefund = p.type === 'Refund';
      const pay = Object.assign({
        id: 'TXN-' + Seq.next('payment', 70000), receiptNo: p.status === 'Failed' ? '' : (isRefund ? 'RF-' : (DB.settings.invoice.receiptPrefix || 'MR-')) + Seq.next('receipt', 30000),
        date: DU.now(), bookingId: null, guestId: null, amount: 0, method: 'Cash', type: 'Partial', reference: '', status: 'Success', staffId: 'EMP-003', note: ''
      }, p);
      pay.amount = Math.round(Number(pay.amount) || 0);
      if (pay.bookingId && !pay.guestId) { const b = DB.bookings.find(x => x.id === pay.bookingId); if (b) pay.guestId = b.guestId; }
      DB.payments.push(pay);
      if (pay.status === 'Success') {
        const g = DB.guests.find(x => x.id === pay.guestId);
        App.log(`${isRefund ? 'Refund' : 'Payment'} ${fmt.money(pay.amount)} via ${pay.method} ${isRefund ? 'to' : 'from'} ${g ? g.name : 'guest'}${pay.bookingId ? ' (' + pay.bookingId + ')' : ''}.`, isRefund ? 'bi-arrow-return-left' : 'bi-cash-coin');
        if (DB.settings.notifications.payment && pay.amount >= 20000) App.notify(`${isRefund ? 'Refund issued' : 'Payment received'}: ${fmt.money(pay.amount)} via ${pay.method}${g ? ' — ' + g.name : ''}.`, 'bi-cash-coin', isRefund ? 'purple' : 'green', 'payments');
      }
      Store.save();
      return pay;
    },
    trxId(method) {
      const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const r = n => Array.from({ length: n }, () => ch[Math.floor(Math.random() * ch.length)]).join('');
      const d = n => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
      if (method === 'Cash') return '';
      if (['bKash', 'Nagad', 'Rocket'].includes(method)) return r(10);
      if (method === 'Bank Transfer') return 'TT' + d(10);
      if (method === 'Online Payment Gateway') return 'SSL' + d(12);
      return 'AUTH-' + d(6);
    },

    /* ---------- Rooms & housekeeping ---------- */
    /* set room status after booking changes (Reserved for today's arrivals) */
    syncRoomStatus(b) {
      const T = DU.today();
      b.rooms.forEach(r => {
        const rm = room(r.roomId); if (!rm) return;
        if (['Pending', 'Confirmed'].includes(b.status) && b.checkIn === T && rm.status === 'Available') rm.status = 'Reserved';
      });
    },
    refreshRoom(roomId) {
      const rm = room(roomId); if (!rm) return;
      if (rm.status === 'Reserved') {
        const T = DU.today();
        const still = DB.bookings.some(b => ['Pending', 'Confirmed'].includes(b.status) && b.checkIn === T && b.rooms.some(x => x.roomId === roomId));
        if (!still) rm.status = 'Available';
      }
      if (rm.status === 'Occupied' && !Engine.currentBooking(roomId)) { rm.status = 'Dirty'; rm.hkStatus = 'Dirty'; }
    },
    setRoomStatus(roomId, status, note) {
      const rm = room(roomId); if (!rm) return { ok: false };
      if (status === 'Available' && Engine.currentBooking(roomId)) return { ok: false, error: 'Room is occupied by an in-house guest.' };
      const prev = rm.status;
      rm.status = status;
      if (status === 'Dirty') rm.hkStatus = 'Dirty';
      if (status === 'Cleaning') rm.hkStatus = 'Cleaning';
      if (status === 'Available' && ['Dirty', 'Cleaning'].includes(prev)) rm.hkStatus = 'Clean';
      if (status === 'Available') {
        const T = DU.today();
        if (DB.bookings.some(b => ['Pending', 'Confirmed'].includes(b.status) && b.checkIn === T && b.rooms.some(x => x.roomId === roomId))) rm.status = 'Reserved';
      }
      App.log(`Room ${rm.number} status: ${prev} → ${rm.status}${note ? ' (' + note + ')' : ''}.`, 'bi-door-open');
      Store.save();
      return { ok: true };
    },
    createHkTask(roomId, type = 'Checkout Cleaning', priority = 'Medium', notes = '') {
      const open = DB.hkTasks.find(t => t.roomId === roomId && !['Clean', 'Inspected'].includes(t.status));
      if (open) return open;
      const t = { id: 'HK-' + Seq.next('hk', 900), roomId, type, priority, status: 'Dirty', assignedTo: '', createdAt: DU.now(), startedAt: null, completedAt: null, inspectedAt: null, inspectedBy: '', checklist: [], notes };
      DB.hkTasks.push(t);
      return t;
    },

    /* ---------- Guests ---------- */
    newGuestId() { return 'G-' + Seq.next('guest', 1380); },
    createGuest(data) {
      const g = Object.assign({ id: Engine.newGuestId(), name: '', phone: '', email: '', address: '', city: '', nationality: 'Bangladeshi', nid: '', passport: '', dob: '', gender: 'Male', type: 'Individual', company: '', vip: false, blacklisted: false, preferences: [], notes: '', createdAt: DU.today(), emergencyContact: '' }, data);
      DB.guests.push(g);
      App.log(`Guest profile created: ${g.name} (${g.id}).`, 'bi-person-plus');
      Store.save();
      return g;
    },
    findGuestByPhone(phone) { const p = String(phone || '').replace(/\D/g, '').slice(-10); return p.length >= 8 ? DB.guests.find(g => g.phone.replace(/\D/g, '').slice(-10) === p) : null; },
    guestStats(gid) {
      const bs = DB.bookings.filter(b => b.guestId === gid);
      const stays = bs.filter(b => ['Checked-in', 'Checked-out'].includes(b.status));
      let spend = 0, outstanding = 0;
      stays.forEach(b => { const c = Engine.calc(b); spend += c.paid; if (c.due > 0) outstanding += c.due; });
      const last = stays.map(b => b.checkIn).sort().pop() || null;
      const nights = stays.reduce((s, b) => s + Engine.nights(b), 0);
      return { bookings: bs.length, stays: stays.length, spend, outstanding, lastVisit: last, nights, repeat: stays.length > 1 };
    },

    /* ---------- KPIs ---------- */
    stats() {
      const T = DU.today();
      const R = DB.rooms;
      const by = s => R.filter(r => r.status === s).length;
      const oos = by('Maintenance') + by('Out of Service');
      const sellable = R.length - oos;
      const inHouse = DB.bookings.filter(b => b.status === 'Checked-in');
      const occupied = by('Occupied');
      const tonightRev = inHouse.reduce((s, b) => s + b.rooms.reduce((a, r) => a + r.rate, 0), 0);
      const pays = DB.payments.filter(p => p.status === 'Success');
      const net = p => p.type === 'Refund' ? -p.amount : p.amount;
      const todayCol = pays.filter(p => p.date.slice(0, 10) === T).reduce((s, p) => s + net(p), 0);
      const ym = T.slice(0, 7);
      const monthLive = pays.filter(p => p.date.slice(0, 7) === ym).reduce((s, p) => s + net(p), 0);
      const archMonth = (DB.revenueArchive.find(a => a.ym === ym) || null);
      const monthArch = archMonth ? archMonth.rooms + archMonth.fnb + archMonth.services : 0;
      const restPaid = DB.orders.filter(o => o.billing === 'Paid' && o.status !== 'Cancelled');
      const restToday = restPaid.filter(o => o.date.slice(0, 10) === T).reduce((s, o) => s + Engine.orderTotal(o), 0);
      const restMonth = restPaid.filter(o => o.date.slice(0, 7) === ym).reduce((s, o) => s + Engine.orderTotal(o), 0);
      const totalRev = pays.reduce((s, p) => s + net(p), 0) + restPaid.reduce((s, o) => s + Engine.orderTotal(o), 0);
      let pending = 0, pendingCount = 0;
      DB.bookings.filter(b => ['Checked-in', 'Checked-out'].includes(b.status)).forEach(b => { const c = Engine.calc(b); if (c.due > 0) { pending += c.due; pendingCount++; } });
      const arrivals = DB.bookings.filter(b => b.checkIn === T && ['Pending', 'Confirmed', 'Checked-in'].includes(b.status));
      const departures = DB.bookings.filter(b => b.checkOut === T && ['Checked-in', 'Checked-out'].includes(b.status));
      return {
        total: R.length, available: by('Available'), occupied, reserved: by('Reserved'), dirty: by('Dirty'), cleaning: by('Cleaning'), maintenance: by('Maintenance'), oos: by('Out of Service'), sellable,
        arrivals: arrivals.length, arrivalsPending: arrivals.filter(b => b.status !== 'Checked-in').length, departures: departures.length, departuresPending: departures.filter(b => b.status === 'Checked-in').length,
        inHouse: inHouse.length, guestsInHouse: inHouse.reduce((s, b) => s + (b.adults || 0) + (b.children || 0), 0),
        occupancy: sellable ? occupied / sellable * 100 : 0, adr: occupied ? tonightRev / occupied : 0, revpar: sellable ? tonightRev / sellable : 0, tonightRev,
        todayCollection: todayCol + restToday, monthRevenue: monthLive + monthArch + restMonth, totalRevenue: totalRev, pending, pendingCount
      };
    },
    orderTotal(o) { return (o.items || []).reduce((s, i) => s + i.qty * i.price, 0); },
    /* occupancy % on a given date from booking records */
    occupancyOn(date) {
      const n = DB.bookings.filter(b => ['Checked-in', 'Checked-out'].includes(b.status) && b.checkIn <= date && b.checkOut > date).reduce((s, b) => s + b.rooms.length, 0);
      const fut = date > DU.today() ? DB.bookings.filter(b => ['Pending', 'Confirmed'].includes(b.status) && b.checkIn <= date && b.checkOut > date).reduce((s, b) => s + b.rooms.length, 0) : 0;
      return { rooms: n + fut, pct: (n + fut) / DB.rooms.length * 100 };
    },
    /* revenue by day from payments (net) */
    revenueByDay(from, to) {
      const out = {}; for (let d = from; d <= to; d = DU.add(d, 1)) out[d] = 0;
      DB.payments.filter(p => p.status === 'Success').forEach(p => { const d = p.date.slice(0, 10); if (d in out) out[d] += p.type === 'Refund' ? -p.amount : p.amount; });
      DB.orders.filter(o => o.billing === 'Paid' && o.status !== 'Cancelled').forEach(o => { const d = o.date.slice(0, 10); if (d in out) out[d] += Engine.orderTotal(o); });
      return out;
    },
    /* monthly revenue merging archive (closed periods) + live data */
    revenueByMonth(months = 12) {
      const T = DU.today(); const res = [];
      for (let k = months - 1; k >= 0; k--) {
        const ym = DU.addMonths(T.slice(0, 7), -k);
        const a = DB.revenueArchive.find(x => x.ym === ym);
        let rooms = a ? a.rooms : 0, fnb = a ? a.fnb : 0, services = a ? a.services : 0;
        // live: split payments proportionally by folio composition
        DB.payments.filter(p => p.status === 'Success' && p.date.slice(0, 7) === ym).forEach(p => {
          const amt = p.type === 'Refund' ? -p.amount : p.amount;
          const b = DB.bookings.find(x => x.id === p.bookingId);
          if (!b) { rooms += amt; return; }
          const c = Engine.calc(b); const base = c.subtotal || 1;
          const fb = (b.charges || []).filter(x => ['Restaurant', 'Room Service', 'Minibar'].includes(x.category)).reduce((s, x) => s + x.amount, 0);
          const sv = c.chargesTotal - fb;
          fnb += amt * fb / base; services += amt * sv / base; rooms += amt * (base - fb - sv) / base;
        });
        DB.orders.filter(o => o.billing === 'Paid' && o.status !== 'Cancelled' && o.date.slice(0, 7) === ym).forEach(o => fnb += Engine.orderTotal(o));
        res.push({ ym, rooms: Math.round(rooms), fnb: Math.round(fnb), services: Math.round(services), total: Math.round(rooms + fnb + services), archived: !!a });
      }
      return res;
    }
  };
  window.Engine = Engine;
})();
