/* =====================================================================
   Printable documents (A4): confirmations, invoices, receipts, slips
   ===================================================================== */
(function () {
  'use strict';
  const H = () => DB.settings.hotel;

  const head = (title, no, extra = '') => {
    const h = H();
    return `<div class="doc-head">
      <div class="doc-brand"><div class="doc-logo">${h.logo ? `<img src="${h.logo}" alt="logo">` : '<i class="bi bi-buildings"></i>'}</div>
        <div><div class="doc-hname">${esc(h.name)}</div><div class="doc-hsub">${esc(h.address)}, ${esc(h.city)}-${esc(h.postcode)}, ${esc(h.country)}</div>
        <div class="doc-hsub">Tel: ${esc(h.phone)} · ${esc(h.email)} · ${esc(h.website)}</div>
        ${DB.settings.invoice.showBin ? `<div class="doc-hsub"><b>BIN:</b> ${esc(h.bin)} · <b>Trade Licence:</b> ${esc(h.tradeLicense)}</div>` : ''}</div></div>
      <div class="doc-title"><h2>${esc(title)}</h2><div class="dt-no">${no}</div>${extra}</div></div>`;
  };
  const foot = (note) => `${note ? `<div class="doc-note">${note}</div>` : ''}
    ${DB.settings.invoice.showSignature ? `<div class="doc-sign"><div>Guest Signature</div><div>Prepared by</div><div>Authorised Signatory</div></div>` : ''}
    <div class="doc-foot">${esc(DB.settings.invoice.footer)}<br>This is a computer-generated document from Grand Horizon HMS · Printed ${fmt.dt(DU.now())}</div>`;
  const row = (k, v) => `<div class="row"><span>${k}</span><span>${v}</span></div>`;
  const guestBox = (g, b) => `<div class="doc-box"><h4>Guest Information</h4>
      ${row('Name', esc(g.name) + (g.vip ? ' (VIP)' : ''))}${row('Phone', esc(g.phone))}${g.email ? row('Email', esc(g.email)) : ''}
      ${row('Nationality', esc(g.nationality))}${g.nid ? row('NID', esc(g.nid)) : ''}${g.passport ? row('Passport', esc(g.passport)) : ''}
      ${g.company ? row('Company', esc(g.company)) : ''}${g.address ? row('Address', esc(g.address)) : ''}</div>`;
  const stayBox = (b) => `<div class="doc-box"><h4>Stay Details</h4>
      ${row('Booking ID', b.id)}${row('Booking Date', fmt.date(b.bookingDate))}${row('Check-in', fmt.date(b.checkIn) + ', ' + fmt.time(b.checkInTime))}
      ${row('Check-out', fmt.date(b.checkOut) + ', ' + fmt.time(b.checkOutTime))}${row('Nights', Engine.nights(b))}${row('Guests', `${b.adults} Adult(s)${b.children ? ', ' + b.children + ' Child(ren)' : ''}`)}
      ${row('Room(s)', Engine.roomNumbers(b))}${row('Source', esc(b.source))}</div>`;

  function itemsTable(b, c) {
    let rows = c.roomLines.map(l => `<tr><td>Room ${l.number} — ${esc(l.category)}</td><td>${fmt.date(b.checkIn)} – ${fmt.date(b.checkOut)}</td><td class="r">${l.nights} night(s)</td><td class="r">${fmt.money(l.rate)}</td><td class="r">${fmt.money(l.amount)}</td></tr>`
      + (l.extraBedAmt ? `<tr><td>Extra bed × ${l.extraBeds} (Room ${l.number})</td><td></td><td class="r">${l.nights} night(s)</td><td class="r"></td><td class="r">${fmt.money(l.extraBedAmt)}</td></tr>` : '')).join('');
    if (c.extraGuest) rows += `<tr><td>Extra person charge</td><td></td><td class="r"></td><td class="r"></td><td class="r">${fmt.money(c.extraGuest)}</td></tr>`;
    rows += c.charges.map(ch => `<tr><td>${esc(ch.description)} <span style="color:#6b7a90">· ${esc(ch.category)}</span></td><td>${fmt.date(ch.date)}</td><td class="r">${ch.qty}</td><td class="r">${fmt.money(ch.rate)}</td><td class="r">${fmt.money(ch.amount)}</td></tr>`).join('');
    return `<table class="items"><thead><tr><th>Description</th><th>Date</th><th class="r">Qty / Nights</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  function totals(b, c, opts = {}) {
    const st = DB.settings;
    return `<div class="doc-totals"><div class="words"><b>In words:</b> ${fmt.words(opts.wordsOf != null ? opts.wordsOf : c.grandTotal)}<br><br>
        ${opts.stamp || ''}${opts.payList || ''}</div>
      <table>
        <tr><td>Sub-total</td><td>${fmt.money(c.subtotal)}</td></tr>
        ${c.discount ? `<tr><td>Discount${b.discount ? ' (' + esc(b.discount.code) + ')' : ''}</td><td>- ${fmt.money(c.discount)}</td></tr>` : ''}
        ${c.adjustment ? `<tr><td>Adjustment${b.adjustmentReason ? ' (' + esc(b.adjustmentReason) + ')' : ''}</td><td>- ${fmt.money(c.adjustment)}</td></tr>` : ''}
        ${c.cancelled ? `<tr><td>Cancellation / no-show fee</td><td>${fmt.money(c.taxable)}</td></tr>` : `<tr><td>Net amount</td><td>${fmt.money(c.taxable)}</td></tr>`}
        ${c.serviceCharge ? `<tr><td>Service Charge (${st.serviceChargeRate}%)</td><td>${fmt.money(c.serviceCharge)}</td></tr>` : ''}
        ${c.sd ? `<tr><td>Supplementary Duty (${st.sdRate}%)</td><td>${fmt.money(c.sd)}</td></tr>` : ''}
        ${c.vat ? `<tr><td>VAT (${st.vatRate}%)</td><td>${fmt.money(c.vat)}</td></tr>` : ''}
        <tr class="gt"><td>Grand Total</td><td>${fmt.money(c.grandTotal)}</td></tr>
        <tr><td>Advance / Paid</td><td>${fmt.money(c.paid)}</td></tr>
        <tr class="${c.due > 0 ? 'due' : ''}"><td>${c.due >= 0 ? 'Balance Due' : 'Refundable'}</td><td>${fmt.money(Math.abs(c.due))}</td></tr>
      </table></div>`;
  }
  const payList = (b) => {
    const ps = Engine.payments(b.id).filter(p => p.status === 'Success');
    if (!ps.length) return '';
    return `<b>Payments received:</b><table style="width:100%;font-size:10.5px;margin-top:4px;border-collapse:collapse">${ps.map(p => `<tr><td style="padding:2px 0">${fmt.dt(p.date)}</td><td>${esc(p.receiptNo)}</td><td>${esc(p.method)}${p.reference ? ' · ' + esc(p.reference) : ''}</td><td style="text-align:right">${p.type === 'Refund' ? '-' : ''}${fmt.money(p.amount)}</td></tr>`).join('')}</table>`;
  };

  const Docs = {
    preview(title, html, opts = {}) {
      const m = UI.modal({
        title, icon: 'bi-printer', size: 'a4', bodyClass: 'p-0',
        body: `<div class="doc-preview">${html}</div>`,
        footer: `<div class="mf-left"><span class="small muted"><i class="bi bi-info-circle"></i> A4 print layout · use “Save as PDF” in the print dialog to download</span></div>
          ${opts.extraButtons || ''}<button class="btn btn-outline" data-close>Close</button><button class="btn btn-primary" id="docPrint"><i class="bi bi-printer"></i>Print</button>`
      });
      m.body.style.padding = '0';
      m.el.querySelector('#docPrint').onclick = () => Docs.print(html);
      opts.onOpen && opts.onOpen(m);
      return m;
    },
    print(html) {
      const pr = $('#print-root');
      pr.innerHTML = html;
      setTimeout(() => { window.print(); setTimeout(() => { pr.innerHTML = ''; }, 500); }, 60);
    },

    bookingConfirmation(b) {
      const g = Engine.guest(b), c = Engine.calc(b);
      const html = `<div class="doc">${head('Booking Confirmation', 'Ref: ' + b.id, `<div style="margin-top:10px"><span class="doc-stamp confirmed">${esc(b.status)}</span></div>`)}
        <p style="margin:16px 0 4px">Dear <b>${esc(g.name)}</b>,</p>
        <p>Thank you for choosing ${esc(H().name)}. We are delighted to confirm your reservation as detailed below. We look forward to welcoming you to Cox's Bazar.</p>
        <div class="doc-meta">${guestBox(g, b)}${stayBox(b)}</div>
        ${itemsTable(b, c)}${totals(b, c, { payList: payList(b) })}
        ${b.specialRequests ? `<div class="doc-note"><b>Special requests:</b> ${esc(b.specialRequests)}</div>` : ''}
        <div style="margin-top:14px"><b style="font-size:11px">Terms &amp; conditions</b><ul class="terms"><li>${esc(DB.settings.invoice.terms)}</li><li>Standard check-in time is ${fmt.time(DB.settings.checkInTime)} and check-out is ${fmt.time(DB.settings.checkOutTime)}. Early check-in / late check-out subject to availability.</li><li>Please present this confirmation along with NID (Bangladeshi nationals) or Passport &amp; visa (foreign nationals) at arrival.</li></ul></div>
        ${foot()}</div>`;
      return Docs.preview('Booking Confirmation · ' + b.id, html);
    },
    invoice(b, opts = {}) {
      const g = Engine.guest(b), c = Engine.calc(b);
      const title = opts.title || (b.status === 'Checked-out' ? 'Final Invoice' : (opts.corporate ? 'Corporate Invoice' : 'Booking Invoice'));
      const no = (b.invoiceNo || ('PRO-' + b.id.replace(/\D/g, ''))) + ' · ' + fmt.date(b.checkedOutAt || DU.today());
      const stamp = c.due <= 0 && c.grandTotal > 0 ? '<span class="doc-stamp paid">Paid</span>' : (c.due > 0 ? '<span class="doc-stamp due">Due ' + fmt.money(c.due) + '</span>' : '');
      const corpBox = opts.corporate || g.type === 'Corporate' ? `<div class="doc-box"><h4>Bill To</h4>${row('Company', esc(g.company || b.groupName || g.name))}${row('Attention', esc(g.name))}${row('Billing', 'Corporate account · Credit 30 days')}${row('PO / Ref', 'CORP-' + b.id.replace(/\D/g, ''))}</div>` : guestBox(g, b);
      const html = `<div class="doc">${head(title, no, `<div style="font-size:11px;color:#5b6b80;margin-top:4px">VAT Reg (BIN): ${esc(H().bin)}<br>Mushak-6.3 equivalent (demo)</div>`)}
        <div class="doc-meta">${corpBox}${stayBox(b)}</div>
        ${itemsTable(b, c)}${totals(b, c, { stamp, payList: payList(b) })}
        ${foot(opts.corporate ? 'Please remit payment by bank transfer to Grand Horizon Hotel &amp; Resort, A/C 1102-0045-8890 (Demo Bank PLC, Cox\'s Bazar Branch) quoting the invoice number.' : '')}</div>`;
      return Docs.preview(title + ' · ' + b.id, html);
    },
    receipt(p) {
      const b = DB.bookings.find(x => x.id === p.bookingId);
      const g = DB.guests.find(x => x.id === p.guestId) || { name: 'Walk-in guest', phone: '' };
      const c = b ? Engine.calc(b) : null;
      const title = p.type === 'Refund' ? 'Refund Receipt' : (p.type === 'Advance' ? 'Advance Payment Receipt' : 'Money Receipt');
      const html = `<div class="doc receipt">${head(title, (p.receiptNo || p.id) + ' · ' + fmt.dt(p.date), `<div style="margin-top:10px"><span class="doc-stamp ${p.type === 'Refund' ? 'due' : 'paid'}">${p.type === 'Refund' ? 'Refunded' : 'Received'}</span></div>`)}
        <div class="doc-meta">
          <div class="doc-box"><h4>${p.type === 'Refund' ? 'Refunded To' : 'Received From'}</h4>${row('Name', esc(g.name))}${row('Phone', esc(g.phone || '—'))}${g.company ? row('Company', esc(g.company)) : ''}${b ? row('Booking', b.id) : ''}${b ? row('Room(s)', Engine.roomNumbers(b)) : ''}</div>
          <div class="doc-box"><h4>Payment Details</h4>${row('Receipt No', esc(p.receiptNo || '—'))}${row('Transaction ID', esc(p.id))}${row('Method', esc(p.method))}${p.reference ? row('Reference / TrxID', esc(p.reference)) : ''}${row('Payment Type', esc(p.type))}${row('Received by', esc((find('employees', p.staffId) || {}).name || 'Front Office'))}</div>
        </div>
        <div style="text-align:center;padding:18px;border:2px dashed #c39a45;border-radius:10px;margin:8px 0;background:#fffaf0">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#6b7a90">Amount ${p.type === 'Refund' ? 'Refunded' : 'Received'}</div>
          <div style="font-size:30px;font-weight:800;color:#102a4c">${fmt.money(p.amount)}</div>
          <div style="font-size:11.5px;color:#4a5a70">${fmt.words(p.amount)}</div></div>
        ${c ? `<div class="doc-box" style="margin-top:12px"><h4>Account Summary — ${b.id}</h4>${row('Folio Total', fmt.money(c.grandTotal))}${row('Total Paid to Date', fmt.money(c.paid))}${row(c.due >= 0 ? 'Balance Due' : 'Refundable', fmt.money(Math.abs(c.due)))}</div>` : ''}
        ${p.note ? `<div class="doc-note">${esc(p.note)}</div>` : ''}
        ${p.method !== 'Cash' ? '<div class="doc-note">Digital payment processed through demo payment interface (simulation — no real funds transferred).</div>' : ''}
        <div class="doc-sign"><div>Guest Signature</div><div>Cashier</div></div>
        <div class="doc-foot">${esc(DB.settings.invoice.footer)}<br>Computer-generated receipt · ${fmt.dt(DU.now())}</div></div>`;
      return Docs.preview(title + ' · ' + (p.receiptNo || p.id), html);
    },
    checkinSlip(b) {
      const g = Engine.guest(b), c = Engine.calc(b);
      const html = `<div class="doc">${head('Guest Registration Card', 'Check-in Slip · ' + b.id, `<div style="font-size:11px;color:#5b6b80;margin-top:4px">Checked in: ${fmt.dt(b.checkedInAt || DU.now())}</div>`)}
        <div class="doc-meta">${guestBox(g, b)}${stayBox(b)}</div>
        <div class="doc-meta">
          <div class="doc-box"><h4>Identity Verification</h4>${row('Document', esc(b.idType || (g.nid ? 'NID' : 'Passport')))}${row('Number', esc((b.idType === 'Passport' ? g.passport : g.nid) || g.nid || g.passport || '—'))}${row('Verified', b.idVerified ? 'Yes — copy retained' : 'Pending')}${row('Date of Birth', fmt.date(g.dob))}</div>
          <div class="doc-box"><h4>Accompanying Guests</h4>${(b.additionalGuests || []).length ? b.additionalGuests.map(a => row(esc(a.name), esc((a.relation || '') + (a.idNo ? ' · ' + a.idNo : '')))).join('') : '<div style="color:#6b7a90">None registered</div>'}</div>
        </div>
        <div class="doc-meta">
          <div class="doc-box"><h4>Folio Summary</h4>${row('Estimated Folio', fmt.money(c.grandTotal))}${row('Advance Paid', fmt.money(c.paid))}${row('Balance', fmt.money(c.due))}</div>
          <div class="doc-box"><h4>Room Information</h4>${b.rooms.map(r => { const rm = find('rooms', r.roomId); return row('Room ' + rm.number, esc(rm.category) + ' · ' + esc(rm.bedType) + ' · Floor ' + rm.floorId.slice(2)); }).join('')}${row('Wi-Fi', 'GrandHorizon_Guest · pass: ' + b.id.replace(/\D/g, ''))}${row('Breakfast', '7:00 AM – 10:30 AM, Horizon Restaurant')}</div>
        </div>
        <div style="margin-top:6px"><b style="font-size:11px">Guest agreement</b><ul class="terms"><li>I agree to abide by the hotel rules and settle all charges incurred during my stay before departure.</li><li>The hotel is not responsible for valuables not deposited in the in-room safe.</li><li>Smoking is prohibited inside rooms; a cleaning fee of ৳5,000 applies.</li><li>Visitors are not permitted in guest rooms after 10:00 PM.</li><li>${b.agreement ? '✔ Agreement accepted by guest at check-in.' : 'Agreement pending.'}</li></ul></div>
        ${foot()}</div>`;
      return Docs.preview('Check-in Slip · ' + b.id, html);
    },
    orderBill(o) {
      const sub = Engine.orderTotal(o); const sc = Math.round(sub * DB.settings.serviceChargeRate / 100); const vat = Math.round((sub + sc) * DB.settings.vatRate / 100);
      const html = `<div class="doc receipt">${head('Restaurant Bill', o.id + ' · ' + fmt.dt(o.date))}
        <div class="doc-meta"><div class="doc-box"><h4>Order</h4>${row('Type', esc(o.type))}${o.tableId ? row('Table', esc((find('tables', o.tableId) || {}).name || '')) : ''}${o.roomNumber ? row('Room', o.roomNumber) : ''}${row('Guest', esc(o.guestName || (o.bookingId ? Engine.guest(find('bookings', o.bookingId) || {}).name : 'Walk-in')))}</div>
        <div class="doc-box"><h4>Billing</h4>${row('Status', esc(o.status))}${row('Settlement', esc(o.billing))}${o.paymentMethod ? row('Method', esc(o.paymentMethod)) : ''}</div></div>
        <table class="items"><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr></thead><tbody>${o.items.map(i => `<tr><td>${esc(i.name)}</td><td class="r">${i.qty}</td><td class="r">${fmt.money(i.price)}</td><td class="r">${fmt.money(i.qty * i.price)}</td></tr>`).join('')}</tbody></table>
        <div class="doc-totals"><div class="words">${fmt.words(sub + sc + vat)}</div><table><tr><td>Sub-total</td><td>${fmt.money(sub)}</td></tr><tr><td>Service Charge (${DB.settings.serviceChargeRate}%)</td><td>${fmt.money(sc)}</td></tr><tr><td>VAT (${DB.settings.vatRate}%)</td><td>${fmt.money(vat)}</td></tr><tr class="gt"><td>Total</td><td>${fmt.money(sub + sc + vat)}</td></tr></table></div>
        <div class="doc-foot">Horizon All-Day Dining · Thank you!</div></div>`;
      return Docs.preview('Restaurant Bill · ' + o.id, html);
    },
    purchaseOrder(po) {
      const s = find('suppliers', po.supplierId) || {};
      const html = `<div class="doc">${head('Purchase Order', po.id + ' · ' + fmt.date(po.date), `<div style="margin-top:10px">${UI.badge(po.status)}</div>`)}
        <div class="doc-meta"><div class="doc-box"><h4>Supplier</h4>${row('Name', esc(s.name))}${row('Contact', esc(s.contact))}${row('Phone', esc(s.phone))}${row('Address', esc(s.address))}${row('BIN', esc(s.bin || '—'))}</div>
        <div class="doc-box"><h4>Order Details</h4>${row('PO Number', po.id)}${row('Order Date', fmt.date(po.date))}${row('Expected Delivery', fmt.date(po.expectedDate))}${row('Payment Terms', esc(s.terms || '—'))}${po.invoiceNo ? row('Supplier Invoice', esc(po.invoiceNo)) : ''}</div></div>
        <table class="items"><thead><tr><th>#</th><th>Item</th><th class="r">Qty</th><th class="r">Unit Price</th><th class="r">Amount</th></tr></thead><tbody>${po.items.map((i, k) => `<tr><td>${k + 1}</td><td>${esc(i.name)}</td><td class="r">${i.qty}</td><td class="r">${fmt.money(i.price)}</td><td class="r">${fmt.money(i.qty * i.price)}</td></tr>`).join('')}</tbody></table>
        <div class="doc-totals"><div class="words"><b>In words:</b> ${fmt.words(po.total)}</div><table><tr class="gt"><td>Total</td><td>${fmt.money(po.total)}</td></tr><tr><td>Paid</td><td>${fmt.money(po.paid)}</td></tr><tr class="due"><td>Supplier Due</td><td>${fmt.money(po.total - po.paid)}</td></tr></table></div>
        <div class="doc-sign"><div>Store Manager</div><div>Accounts</div><div>General Manager</div></div>
        <div class="doc-foot">Purchase order generated by Grand Horizon HMS · ${fmt.dt(DU.now())}</div></div>`;
      return Docs.preview('Purchase Order · ' + po.id, html);
    },
    report(title, subtitle, header, rows, summaryHtml = '') {
      const html = `<div class="doc">${head(title, subtitle)}
        ${summaryHtml ? `<div style="margin:14px 0">${summaryHtml}</div>` : ''}
        <table class="items"><thead><tr>${header.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((v, i) => `<td${typeof v === 'string' && /^-?৳/.test(v) ? ' class="r"' : ''}>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>
        <div class="doc-foot">Report generated by Grand Horizon HMS · ${fmt.dt(DU.now())} · Asia/Dhaka</div></div>`;
      return Docs.preview(title, html);
    }
  };
  window.Docs = Docs;
})();
