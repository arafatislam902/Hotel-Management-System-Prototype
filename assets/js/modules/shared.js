/* =====================================================================
   Shared workflow components: payment, folio charges, folio view
   ===================================================================== */
(function () {
  'use strict';
  const PM = () => C.PAYMENT_METHOD_META;
  const GATEWAY_FOR = { 'bKash': 'bKash Payment Gateway', 'Nagad': 'SSLCommerz', 'Rocket': 'SSLCommerz', 'Visa': 'SSLCommerz', 'Mastercard': 'SSLCommerz', 'American Express': 'SSLCommerz', 'Online Payment Gateway': 'SSLCommerz', 'POS Terminal': 'POS Terminal (City Bank EDC)', 'Bank Transfer': 'Bank reconciliation' };

  /* ---------- Folio (itemised) ---------- */
  const Folio = {
    lines(b, opts = {}) {
      const c = Engine.calc(b);
      const rows = [];
      c.roomLines.forEach(l => {
        rows.push(`<tr><td><div class="strong">Room ${l.number} — ${esc(l.category)}</div><div class="xs muted">${fmt.date(b.checkIn)} → ${fmt.date(b.checkOut)}</div></td><td class="num">${l.nights} × ${fmt.money(l.rate)}</td><td class="num strong">${fmt.money(l.amount)}</td>${opts.editable ? '<td></td>' : ''}</tr>`);
        if (l.extraBedAmt) rows.push(`<tr><td>Extra bed × ${l.extraBeds} (Room ${l.number})</td><td class="num">${l.nights} night(s)</td><td class="num">${fmt.money(l.extraBedAmt)}</td>${opts.editable ? '<td></td>' : ''}</tr>`);
      });
      if (c.extraGuest) rows.push(`<tr><td>Extra person charge</td><td></td><td class="num">${fmt.money(c.extraGuest)}</td>${opts.editable ? '<td></td>' : ''}</tr>`);
      c.charges.forEach(ch => rows.push(`<tr><td><div class="strong">${esc(ch.description)}</div><div class="xs muted">${esc(ch.category)} · ${fmt.date(ch.date)}</div></td><td class="num">${ch.qty} × ${fmt.money(ch.rate)}</td><td class="num">${fmt.money(ch.amount)}</td>${opts.editable ? `<td class="text-right"><button class="act danger" data-void="${ch.id}" title="Void charge"><i class="bi bi-x-lg"></i></button></td>` : ''}</tr>`));
      return `<div class="table-wrap"><table class="dt compact"><thead><tr><th>Description</th><th class="num">Qty × Rate</th><th class="num">Amount</th>${opts.editable ? '<th></th>' : ''}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
    },
    summary(b) {
      const c = Engine.calc(b), st = DB.settings;
      return `<table class="sum-table">
        <tr><td>Room charges</td><td>${fmt.money(c.roomTotal + c.extraBedTotal + c.extraGuest)}</td></tr>
        <tr><td>Services, F&amp;B &amp; extras</td><td>${fmt.money(c.chargesTotal)}</td></tr>
        <tr class="sep"><td>Sub-total</td><td>${fmt.money(c.subtotal)}</td></tr>
        ${c.discount ? `<tr class="disc"><td>Discount ${b.discount ? `<span class="chip">${esc(b.discount.code)}</span>` : ''}</td><td>- ${fmt.money(c.discount)}</td></tr>` : ''}
        ${c.adjustment ? `<tr class="disc"><td>Adjustment ${b.adjustmentReason ? '<span class="xs muted">(' + esc(b.adjustmentReason) + ')</span>' : ''}</td><td>- ${fmt.money(c.adjustment)}</td></tr>` : ''}
        ${c.cancelled ? `<tr><td>Cancellation fee</td><td>${fmt.money(c.taxable)}</td></tr>` : ''}
        <tr><td>Service charge (${st.serviceChargeRate}%)</td><td>${fmt.money(c.serviceCharge)}</td></tr>
        ${c.sd ? `<tr><td>Supplementary duty (${st.sdRate}%)</td><td>${fmt.money(c.sd)}</td></tr>` : ''}
        <tr><td>VAT (${st.vatRate}%)</td><td>${fmt.money(c.vat)}</td></tr>
        <tr class="total"><td>Grand total</td><td>${fmt.money(c.grandTotal)}</td></tr>
        <tr><td>Paid / advance</td><td class="c-green">${fmt.money(c.paid)}</td></tr>
        <tr class="${c.due > 0 ? 'due' : ''}"><td>${c.due >= 0 ? 'Balance due' : 'Refundable to guest'}</td><td>${fmt.money(Math.abs(c.due))}</td></tr>
      </table>`;
    },
    payments(b) {
      const ps = Engine.payments(b.id).slice().sort((a, x) => x.date.localeCompare(a.date));
      if (!ps.length) return UI.empty('bi-wallet2', 'No payments recorded yet');
      return `<div class="list">${ps.map(p => `<div class="list-item" style="padding:10px 0"><div class="li-ic" style="background:${PM()[p.method] ? PM()[p.method].color : '#64748b'}1a;color:${PM()[p.method] ? PM()[p.method].color : '#64748b'}"><i class="bi ${PM()[p.method] ? PM()[p.method].icon : 'bi-cash'}"></i></div><div class="li-main"><div class="li-t">${p.type === 'Refund' ? '−' : ''}${fmt.money(p.amount)} · ${esc(p.method)}</div><div class="li-s">${esc(p.receiptNo || p.id)} · ${fmt.dt(p.date)}${p.reference ? ' · ' + esc(p.reference) : ''}</div></div><div class="li-r">${UI.badge(p.status === 'Success' ? p.type : 'Failed')}${p.status === 'Success' ? ` <button class="act" data-receipt="${p.id}" title="Print receipt"><i class="bi bi-printer"></i></button>` : ''}</div></div>`).join('')}</div>`;
    },
    bind(root, b, onChange) {
      root.addEventListener('click', async e => {
        const v = e.target.closest('[data-void]');
        if (v) {
          const ok = await UI.confirm({ title: 'Void charge', heading: 'Void this charge?', message: 'The charge will be removed from the guest folio and totals recalculated.', danger: true, confirmText: 'Void charge' });
          if (ok) { Engine.removeCharge(b.id, v.dataset.void); UI.toast('Charge voided and folio recalculated.'); onChange && onChange(); }
        }
        const r = e.target.closest('[data-receipt]');
        if (r) Docs.receipt(DB.payments.find(p => p.id === r.dataset.receipt));
      });
    }
  };

  /* ---------- Payment modal ---------- */
  const Pay = {
    /* opts: { bookingId, amount, type, title, onDone(payments), lockType, guestId } */
    open(opts = {}) {
      if (!opts.bookingId) return Pay.pickBooking(opts);
      const b = find('bookings', opts.bookingId);
      const g = b ? Engine.guest(b) : null;
      const c = b ? Engine.calc(b) : null;
      const due = c ? Math.max(0, c.due) : 0;
      const refundable = c && c.due < 0 ? -c.due : 0;
      let type = opts.type || (refundable ? 'Refund' : (b && ['Pending', 'Confirmed'].includes(b.status) ? 'Advance' : (b && b.status === 'Checked-out' ? 'Due Collection' : 'Partial')));
      const amount = opts.amount != null ? opts.amount : (type === 'Refund' ? refundable : due);
      let lines = opts._lines ? opts._lines.map(l => ({ ...l, ref: '' })) : [{ method: 'Cash', amount, ref: '' }];
      const gwEnabled = DB.settings.gateways.filter(x => x.enabled).map(x => x.name);
      const m = UI.modal({
        title: opts.title || (type === 'Refund' ? 'Process Refund' : 'Receive Payment'), icon: type === 'Refund' ? 'bi-arrow-return-left' : 'bi-cash-coin', tone: type === 'Refund' ? 'purple' : 'green', size: 'lg',
        sub: b ? `${b.id} · ${esc(g.name)} · Room ${Engine.roomNumbers(b)}` : '',
        body: `<div class="grid g-3-2" style="gap:20px">
          <div>
            <div class="form-grid mb-2">
              ${UI.field({ name: 'ptype', label: 'Payment type', type: 'select', col: 6, value: type, options: ['Advance', 'Partial', 'Full', 'Due Collection', 'Refund'], disabled: opts.lockType })}
              ${UI.field({ name: 'pdate', label: 'Date', type: 'text', col: 6, value: fmt.dt(DU.now()), readonly: true })}
            </div>
            <label class="lbl">Payment method</label>
            <div class="pay-methods mt-1" id="pmGrid">${C.PAYMENT_METHODS.map(pm => `<div class="pay-method ${pm === 'Cash' ? 'selected' : ''}" data-pm="${esc(pm)}"><i class="bi ${PM()[pm].icon}" style="color:${PM()[pm].color}"></i>${esc(pm === 'Online Payment Gateway' ? 'Online Gateway' : pm)}</div>`).join('')}</div>
            <div id="payLines" class="mt-3"></div>
            <button class="btn btn-ghost btn-sm mt-1" id="addSplit"><i class="bi bi-plus-circle"></i>Split across another method</button>
            <div class="form-grid mt-2">${UI.field({ name: 'pnote', label: 'Note (optional)', col: 12, placeholder: 'e.g. Advance against booking, corporate settlement...' })}</div>
            <div class="flex items-center justify-between mt-2 wrap gap-2">
              <label class="check"><input type="checkbox" id="simFail"> Simulate failed transaction <span class="demo-label">Demo</span></label>
              <span class="xs muted" id="gwInfo"></span>
            </div>
          </div>
          <div>
            ${c ? `<div class="folio-total mb-2"><div class="l">${refundable ? 'Refundable' : 'Balance due'}</div><div class="v">${fmt.money(refundable || due)}</div><div class="xs" style="color:#a6b8d2">Folio ${fmt.money(c.grandTotal)} · Paid ${fmt.money(c.paid)}</div></div>
            <div class="card"><div class="card-b" style="padding:14px">${Folio.summary(b)}</div></div>` : ''}
            <div class="alert alert-info mt-2 small"><i class="bi bi-shield-check"></i><span>Card &amp; mobile-banking payments are simulated through sandbox gateways (${esc(gwEnabled.join(', ') || 'none enabled')}). No real money is processed.</span></div>
          </div></div>`,
        footer: `<button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-success" id="payGo"><i class="bi bi-check2-circle"></i><span>Confirm Payment</span></button>`
      });
      const body = m.body;
      const renderLines = () => {
        $('#payLines', body).innerHTML = lines.map((l, i) => `<div class="form-grid mb-1" data-line="${i}" style="align-items:end">
          ${UI.field({ name: 'm' + i, label: i === 0 ? 'Method' : 'Method ' + (i + 1), type: 'select', col: 4, value: l.method, options: C.PAYMENT_METHODS })}
          ${UI.field({ name: 'a' + i, label: 'Amount (৳)', type: 'number', col: 4, value: l.amount, min: 0 })}
          ${UI.field({ name: 'r' + i, label: 'TrxID / Reference', col: lines.length > 1 ? 3 : 4, value: l.ref, placeholder: l.method === 'Cash' ? 'Not required' : 'Auto-generated if blank' })}
          ${lines.length > 1 ? `<div class="col-1"><button class="act danger" data-rmline="${i}" style="margin-bottom:4px"><i class="bi bi-x-lg"></i></button></div>` : ''}</div>`).join('');
        $$('select[name^=m]', body).forEach(s => s.onchange = () => { lines[+s.name.slice(1)].method = s.value; syncGrid(); });
        $$('input[name^=a]', body).forEach(s => s.oninput = () => { lines[+s.name.slice(1)].amount = Number(s.value) || 0; });
        $$('input[name^=r]', body).forEach(s => s.oninput = () => { lines[+s.name.slice(1)].ref = s.value; });
        syncGrid();
      };
      const syncGrid = () => {
        $$('.pay-method', body).forEach(x => x.classList.toggle('selected', x.dataset.pm === lines[0].method));
        const gw = GATEWAY_FOR[lines[0].method];
        $('#gwInfo', body).innerHTML = gw ? `<i class="bi bi-plug"></i> Routed via ${esc(gw)} <span class="badge b-amber no-dot">Sandbox</span>` : '';
      };
      $('#pmGrid', body).addEventListener('click', e => { const p = e.target.closest('[data-pm]'); if (!p) return; lines[0].method = p.dataset.pm; renderLines(); });
      $('#addSplit', body).onclick = () => { const used = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0); lines.push({ method: 'bKash', amount: Math.max(0, (type === 'Refund' ? refundable : due) - used), ref: '' }); renderLines(); };
      body.addEventListener('click', e => { const r = e.target.closest('[data-rmline]'); if (r) { lines.splice(+r.dataset.rmline, 1); renderLines(); } });
      $('select[name=ptype]', body).onchange = e => { type = e.target.value; };
      renderLines();

      $('#payGo', m.el).onclick = () => {
        const valid = lines.filter(l => Number(l.amount) > 0);
        if (!valid.length) return UI.toast('Enter a payment amount greater than zero.', 'error');
        const total = valid.reduce((s, l) => s + Number(l.amount), 0);
        if (type === 'Refund' && c && total > c.paid) return UI.toast('Refund cannot exceed the amount paid (' + fmt.money(c.paid) + ').', 'error');
        if (c && type === 'Full' && total < due) type = 'Partial'; else if (c && type === 'Partial' && total >= due && due > 0) type = 'Full';
        const fail = $('#simFail', body).checked;
        const note = $('input[name=pnote]', body).value.trim();
        const digital = valid.some(l => PM()[l.method].digital);
        const finish = () => {
          const done = [];
          if (fail) {
            valid.forEach(l => done.push(Engine.addPayment({ bookingId: b ? b.id : null, guestId: b ? b.guestId : opts.guestId, amount: l.amount, method: l.method, type, reference: 'DECLINED-' + Math.floor(Math.random() * 90 + 10), status: 'Failed', note: 'Transaction declined by issuer (simulated)' })));
            m.setBody(`<div class="processing"><div class="success-burst" style="background:var(--red-50);color:var(--red)"><i class="bi bi-x-lg"></i></div><div class="fw-7" style="font-size:17px">Transaction Failed</div><div class="muted mt-1">The ${esc(valid[0].method)} payment of ${fmt.money(total)} was declined by the issuer (simulated response).</div><div class="alert alert-danger small mt-3" style="max-width:420px;margin:16px auto 0"><i class="bi bi-exclamation-octagon"></i><span>Error code 51 — Insufficient funds. Ask the guest to try another method.</span></div></div>`);
            m.setFooter(`<button class="btn btn-outline" data-close>Close</button><button class="btn btn-primary" id="retry"><i class="bi bi-arrow-repeat"></i>Try Again</button>`);
            m.el.querySelector('[data-close]') && m.el.querySelectorAll('.modal-f [data-close]').forEach(x => x.onclick = () => m.close());
            m.el.querySelector('#retry').onclick = () => { m.close(); Pay.open({ ...opts, type, _lines: lines }); };
            UI.toast('Payment declined (simulated). No amount was collected.', 'error', 'Payment failed');
            Store.save();
            return;
          }
          valid.forEach(l => done.push(Engine.addPayment({ bookingId: b ? b.id : null, guestId: b ? b.guestId : opts.guestId, amount: l.amount, method: l.method, type, reference: l.ref || Engine.trxId(l.method), status: 'Success', note })));
          const c2 = b ? Engine.calc(b) : null;
          m.setBody(`<div class="processing"><div class="success-burst"><i class="bi bi-check-lg"></i></div><div class="fw-7" style="font-size:18px">${type === 'Refund' ? 'Refund Processed' : 'Payment Successful'}</div><div class="muted mt-1">${fmt.money(total)} ${type === 'Refund' ? 'refunded' : 'received'} via ${valid.map(l => esc(l.method)).join(' + ')}</div>
            <div class="mini-stats mt-3" style="max-width:520px;margin:18px auto 0">${done.map(p => `<div class="mini-stat"><div class="l">${esc(p.receiptNo)}</div><div class="v" style="font-size:15px">${fmt.money(p.amount)}</div><div class="xs muted">${esc(p.method)}${p.reference ? ' · ' + esc(p.reference) : ''}</div></div>`).join('')}${c2 ? `<div class="mini-stat"><div class="l">Remaining balance</div><div class="v" style="font-size:15px;color:${c2.due > 0 ? 'var(--red)' : 'var(--green)'}">${fmt.money(Math.max(0, c2.due))}</div><div class="xs muted">${c2.due > 0 ? 'Due' : 'Fully settled'}</div></div>` : ''}</div></div>`);
          m.setFooter(`<button class="btn btn-outline" id="prRc"><i class="bi bi-printer"></i>Print Receipt</button><button class="btn btn-primary" id="payDone">Done</button>`);
          m.el.querySelector('#prRc').onclick = () => Docs.receipt(done[0]);
          m.el.querySelector('#payDone').onclick = () => m.close();
          UI.toast(`${fmt.money(total)} ${type === 'Refund' ? 'refunded' : 'received'} successfully. Receipt ${done[0].receiptNo}.`, 'success', type === 'Refund' ? 'Refund processed' : 'Payment received');
          opts.onDone && opts.onDone(done);
        };
        if (digital) {
          const gw = GATEWAY_FOR[valid.find(l => PM()[l.method].digital).method] || 'Payment gateway';
          m.setBody(`<div class="processing"><div class="spinner"></div><div class="fw-7">Processing ${fmt.money(total)}…</div><div class="muted small mt-1">Connecting to ${esc(gw)} <span class="badge b-amber no-dot">Sandbox</span></div><div class="xs muted mt-2">Awaiting authorisation — do not close this window</div></div>`);
          m.setFooter('');
          setTimeout(finish, 1500);
        } else finish();
      };
      return m;
    },
    pickBooking(opts) {
      const list = DB.bookings.filter(b => ['Checked-in', 'Confirmed', 'Pending', 'Checked-out'].includes(b.status)).map(b => ({ b, c: Engine.calc(b) })).filter(x => x.b.status !== 'Checked-out' || x.c.due > 0)
        .sort((x, y) => (y.b.status === 'Checked-in') - (x.b.status === 'Checked-in') || x.b.checkIn.localeCompare(y.b.checkIn));
      const m = UI.modal({
        title: 'Select Booking', icon: 'bi-search', size: 'lg', sub: 'Choose the reservation or in-house guest to record a payment against',
        body: `<div class="search-box mb-2"><i class="bi bi-search"></i><input class="input" id="pbq" placeholder="Search by guest, booking ID or room..."></div><div id="pbl" style="max-height:420px;overflow:auto"></div>`
      });
      const draw = q => {
        q = (q || '').toLowerCase();
        const rows = list.filter(x => (x.b.id + ' ' + Engine.guest(x.b).name + ' ' + Engine.roomNumbers(x.b)).toLowerCase().includes(q)).slice(0, 60);
        $('#pbl', m.body).innerHTML = rows.length ? `<div class="list">${rows.map(x => `<div class="list-item clickable" data-b="${x.b.id}">${UI.avatar(Engine.guest(x.b).name, 'avatar-sm')}<div class="li-main"><div class="li-t">${esc(Engine.guest(x.b).name)} · Room ${Engine.roomNumbers(x.b)}</div><div class="li-s">${x.b.id} · ${fmt.date(x.b.checkIn)} → ${fmt.date(x.b.checkOut)}</div></div><div class="li-r">${UI.badge(x.b.status)}<div class="small fw-7 mt-1 ${x.c.due > 0 ? 'c-red' : 'c-green'}">${x.c.due > 0 ? 'Due ' + fmt.money(x.c.due) : 'Settled'}</div></div></div>`).join('')}</div>` : UI.empty('bi-search', 'No bookings found');
      };
      draw('');
      $('#pbq', m.body).oninput = e => draw(e.target.value);
      m.body.addEventListener('click', e => { const it = e.target.closest('[data-b]'); if (!it) return; m.close(); Pay.open(Object.assign({}, opts, { bookingId: it.dataset.b })); });
    }
  };

  /* ---------- Add charge / service to folio ---------- */
  const Charges = {
    open(opts = {}) {
      if (!opts.bookingId) return Charges.pickInHouse(opts);
      const b = find('bookings', opts.bookingId);
      const g = Engine.guest(b);
      const nights = Engine.nights(b);
      let tab = opts.tab || 'service';
      let rest = [];
      const svcs = DB.services.filter(s => s.status === 'Active');
      const m = UI.modal({
        title: 'Add to Guest Folio', icon: 'bi-bag-plus', tone: 'purple', size: 'lg', sub: `${b.id} · ${esc(g.name)} · Room ${Engine.roomNumbers(b)}`,
        body: `${UI.tabs([{ key: 'service', label: 'Hotel Service', icon: 'bi-bag-plus' }, { key: 'restaurant', label: 'Restaurant Bill', icon: 'bi-cup-hot' }, { key: 'quick', label: 'Quick Charges', icon: 'bi-lightning' }, { key: 'custom', label: 'Custom Charge', icon: 'bi-pencil' }], tab)}<div id="chBody" class="mt-3"></div>`,
        footer: `<div class="mf-left"><span class="small muted">Charges are added to the folio and included in the final checkout invoice.</span></div><button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-teal" id="chSave"><i class="bi bi-plus-lg"></i>Post to Folio</button>`
      });
      const body = $('#chBody', m.body);
      const draw = () => {
        if (tab === 'service') {
          body.innerHTML = `<div class="form-grid">
            ${UI.field({ name: 'svc', label: 'Service', type: 'select', col: 12, options: svcs.map(s => ({ value: s.id, label: `${s.name} — ${fmt.money(s.price)} (${s.pricingType})` })), value: opts.serviceId || svcs[0].id })}
            ${UI.field({ name: 'qty', label: 'Quantity / persons / hours / nights', type: 'number', col: 4, value: 1, min: 1 })}
            ${UI.field({ name: 'rate', label: 'Rate (৳)', type: 'number', col: 4, value: svcs[0].price, min: 0 })}
            ${UI.field({ name: 'date', label: 'Date', type: 'date', col: 4, value: DU.today() })}
            ${UI.field({ name: 'note', label: 'Description (optional)', col: 12, placeholder: 'e.g. 6 shirts, 2 trousers' })}
            <div class="col-12"><div class="folio-total flex justify-between items-center"><div><div class="l">Line total</div><div class="xs" style="color:#a6b8d2" id="svcInfo"></div></div><div class="v" id="svcTot">৳ 0</div></div></div></div>`;
          const sel = $('select[name=svc]', body), q = $('input[name=qty]', body), r = $('input[name=rate]', body);
          const upd = (setRate) => { const s = find('services', sel.value); if (setRate) { r.value = s.price; q.value = s.pricingType === 'Per Night' ? nights : (s.pricingType === 'Per Person' ? b.adults : 1); } $('#svcInfo', body).textContent = `${s.category} · ${s.pricingType} · ${s.availability}`; $('#svcTot', body).textContent = fmt.money((+q.value || 0) * (+r.value || 0)); };
          sel.onchange = () => upd(true); q.oninput = () => upd(); r.oninput = () => upd(); upd(true);
        } else if (tab === 'restaurant') {
          body.innerHTML = `<div class="form-grid" style="align-items:end">${UI.field({ name: 'mi', label: 'Menu item', type: 'select', col: 7, options: DB.menuItems.filter(i => i.available).map(i => ({ value: i.id, label: `${i.name} — ${fmt.money(i.price)}` })) })}${UI.field({ name: 'mq', label: 'Qty', type: 'number', col: 2, value: 1, min: 1 })}<div class="col-3"><button class="btn btn-outline btn-block" id="miAdd"><i class="bi bi-plus"></i>Add item</button></div>
            ${UI.field({ name: 'rtype', label: 'Order type', type: 'select', col: 6, options: ['Room Service', 'Dine-in'] })}${UI.field({ name: 'rnote', label: 'Kitchen note', col: 6, placeholder: 'Optional' })}</div><div id="miList" class="mt-2"></div>`;
          const drawList = () => { $('#miList', body).innerHTML = rest.length ? `<table class="dt compact"><tbody>${rest.map((x, i) => `<tr><td>${esc(x.name)}</td><td class="num">${x.qty} × ${fmt.money(x.price)}</td><td class="num strong">${fmt.money(x.qty * x.price)}</td><td class="text-right"><button class="act danger" data-rmi="${i}"><i class="bi bi-x"></i></button></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">Restaurant bill total</td><td class="num">${fmt.money(rest.reduce((s, x) => s + x.qty * x.price, 0))}</td><td></td></tr></tfoot></table>` : UI.empty('bi-cup-hot', 'No items added', 'Add menu items to create a restaurant bill on the room folio.'); };
          $('#miAdd', body).onclick = () => { const it = find('menuItems', $('select[name=mi]', body).value); const q = Math.max(1, +$('input[name=mq]', body).value || 1); const ex = rest.find(x => x.itemId === it.id); if (ex) ex.qty += q; else rest.push({ itemId: it.id, name: it.name, qty: q, price: it.price }); drawList(); };
          body.onclick = e => { const r = e.target.closest('[data-rmi]'); if (r) { rest.splice(+r.dataset.rmi, 1); drawList(); } };
          drawList();
        } else if (tab === 'quick') {
          const quick = [['Laundry (per piece)', 'Laundry', 5, 'bi-basket'], ['Minibar Consumption', 'Minibar', 2, 'bi-cup-straw'], ['Extra Bed', 'Extra Bed', nights, 'bi-plus-square'], ['Room Service Charge', 'Room Service', 1, 'bi-bell'], ['Airport Drop', 'Transport', 1, 'bi-airplane-engines'], ['Breakfast Buffet', 'Restaurant', b.adults, 'bi-cup-hot'], ['Signature Spa Therapy', 'Spa & Wellness', 1, 'bi-flower1'], ['Inani & Himchari Tour', 'Tour', b.adults, 'bi-signpost-2']];
          body.innerHTML = `<p class="small muted mb-2">Tap to select one or more common charges, adjust quantities and post them together.</p><div class="grid g-2" style="gap:10px">${quick.map((q, i) => { const s = svcs.find(x => x.name === q[0]) || { price: 0 }; return `<label class="check-card" style="justify-content:space-between"><span class="flex items-center gap-2"><input type="checkbox" data-q="${i}"><i class="bi ${q[3]} c-teal"></i><span><div class="fw-6 small">${esc(q[0])}</div><div class="xs muted">${fmt.money(s.price)} · ${esc(s.pricingType || '')}</div></span></span><input type="number" class="input" style="width:70px;height:32px" min="1" value="${q[2]}" data-qq="${i}"></label>`; }).join('')}</div>`;
          body.quick = quick;
        } else {
          body.innerHTML = UI.form([
            { name: 'cat', label: 'Category', type: 'select', col: 6, options: C.CHARGE_CATEGORIES, value: 'Miscellaneous' }, { name: 'date', label: 'Date', type: 'date', col: 6, value: DU.today() },
            { name: 'desc', label: 'Description', col: 12, required: true, placeholder: 'e.g. Damaged towel, telephone call to UK' },
            { name: 'qty', label: 'Quantity', type: 'number', col: 6, value: 1, min: 1 }, { name: 'rate', label: 'Rate (৳)', type: 'number', col: 6, value: '', required: true, min: 0 }
          ]);
        }
      };
      UI.bindTabs(m.body, k => { tab = k; draw(); });
      draw();
      $('#chSave', m.el).onclick = () => {
        const posted = [];
        if (tab === 'service') {
          const s = find('services', $('select[name=svc]', body).value);
          const qty = +$('input[name=qty]', body).value || 1, rate = +$('input[name=rate]', body).value || 0;
          const note = $('input[name=note]', body).value.trim();
          posted.push(Engine.addCharge(b.id, { category: s.category, description: s.name + (note ? ' — ' + note : ''), qty, rate, date: $('input[name=date]', body).value || DU.today(), ref: s.id }).charge);
        } else if (tab === 'restaurant') {
          if (!rest.length) return UI.toast('Add at least one menu item.', 'error');
          const rtype = $('select[name=rtype]', body).value;
          const o = { id: 'ORD-' + Seq.next('order', 5000), date: DU.now(), type: rtype, tableId: null, bookingId: b.id, roomNumber: find('rooms', b.rooms[0].roomId).number, guestName: g.name, items: rest.map(x => ({ ...x })), status: 'Served', billing: 'Room Folio', paymentMethod: '', subtotal: rest.reduce((s, x) => s + x.qty * x.price, 0), notes: $('input[name=rnote]', body).value, waiter: 'EMP-013' };
          DB.orders.push(o);
          posted.push(Engine.addCharge(b.id, { category: rtype === 'Room Service' ? 'Room Service' : 'Restaurant', description: (rtype === 'Room Service' ? 'Room service' : 'Horizon Restaurant') + ' — ' + o.id + ' (' + rest.length + ' items)', qty: 1, rate: o.subtotal, ref: o.id }).charge);
        } else if (tab === 'quick') {
          $$('input[data-q]', body).forEach(cb => { if (!cb.checked) return; const q = body.quick[cb.dataset.q]; const s = svcs.find(x => x.name === q[0]); const qty = +$(`input[data-qq="${cb.dataset.q}"]`, body).value || 1; posted.push(Engine.addCharge(b.id, { category: q[1], description: q[0], qty, rate: s ? s.price : 0, ref: s ? s.id : '' }).charge); });
          if (!posted.length) return UI.toast('Select at least one charge.', 'error');
        } else {
          if (!UI.validate(body)) return;
          const v = UI.readForm(body);
          posted.push(Engine.addCharge(b.id, { category: v.cat, description: v.desc, qty: v.qty || 1, rate: v.rate || 0, date: v.date || DU.today() }).charge);
        }
        m.close();
        const tot = posted.reduce((s, x) => s + x.amount, 0);
        UI.toast(`${posted.length} charge(s) totalling ${fmt.money(tot)} posted to Room ${Engine.roomNumbers(b)}. New balance ${fmt.money(Engine.calc(b).due)}.`, 'success', 'Folio updated');
        opts.onDone && opts.onDone(posted);
      };
      return m;
    },
    pickInHouse(opts) {
      const list = DB.bookings.filter(b => b.status === 'Checked-in').sort((a, b) => Number(find('rooms', a.rooms[0].roomId).number) - Number(find('rooms', b.rooms[0].roomId).number));
      const m = UI.modal({
        title: 'Select In-house Guest', icon: 'bi-person-check', size: 'lg', sub: list.length + ' guests currently in-house',
        body: `<div class="search-box mb-2"><i class="bi bi-search"></i><input class="input" id="ihq" placeholder="Search by room, guest or booking..."></div><div id="ihl" style="max-height:440px;overflow:auto"></div>`
      });
      const draw = q => {
        q = (q || '').toLowerCase();
        const rows = list.filter(b => (b.id + ' ' + Engine.guest(b).name + ' ' + Engine.roomNumbers(b)).toLowerCase().includes(q));
        $('#ihl', m.body).innerHTML = `<div class="room-pick-grid" style="max-height:none">${rows.map(b => { const c = Engine.calc(b); const g = Engine.guest(b); return `<div class="rp-card" data-b="${b.id}"><div class="rp-no">${Engine.roomNumbers(b)}</div><div class="small fw-6" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(g.name)}${g.vip ? ' ⭐' : ''}</div><div class="rp-cat">Out ${fmt.dateShort(b.checkOut)}</div><div class="rp-price" style="color:${c.due > 0 ? 'var(--red)' : 'var(--green)'}">${c.due > 0 ? 'Due ' + fmt.money(c.due) : 'Settled'}</div></div>`; }).join('') || UI.empty('bi-search', 'No in-house guests found')}</div>`;
      };
      draw('');
      $('#ihq', m.body).oninput = e => draw(e.target.value);
      m.body.addEventListener('click', e => { const it = e.target.closest('[data-b]'); if (!it) return; m.close(); Charges.open(Object.assign({}, opts, { bookingId: it.dataset.b })); });
    }
  };

  window.Folio = Folio; window.Pay = Pay; window.Charges = Charges;
  App.open.payment = (o) => Pay.open(o || {});
  App.open.addCharge = (o) => Charges.open(o || {});
})();
