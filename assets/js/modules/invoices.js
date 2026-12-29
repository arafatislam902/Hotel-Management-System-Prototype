/* =====================================================================
   Invoice & billing document centre
   ===================================================================== */
(function () {
  'use strict';
  const TABS = [{ key: 'invoices', label: 'Invoices', icon: 'bi-file-earmark-text' }, { key: 'receipts', label: 'Receipts', icon: 'bi-receipt' }, { key: 'confirmations', label: 'Booking Documents', icon: 'bi-journal-check' }, { key: 'corporate', label: 'Corporate Billing', icon: 'bi-building' }, { key: 'templates', label: 'Document Templates', icon: 'bi-files' }];
  const invRows = () => DB.bookings.filter(b => b.status === 'Checked-out' || b.status === 'Checked-in').map(b => ({ b, c: Engine.calc(b), no: b.invoiceNo || ('PRO-' + b.id.replace(/\D/g, '')), interim: b.status === 'Checked-in' }));

  function render(view, params) {
    let tab = params.tab || 'invoices';
    const rows = invRows();
    const finals = rows.filter(r => !r.interim);
    const T = DU.today();
    view.innerHTML = `
      <div class="page-head"><div><h1>Invoices &amp; Billing</h1><div class="ph-sub">Final invoices, interim bills, receipts, confirmations &amp; corporate billing — A4 print ready</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-nav="payments"><i class="bi bi-wallet2"></i>Payments</button><button class="btn btn-primary" data-nav="checkout"><i class="bi bi-box-arrow-right"></i>Checkout &amp; Invoice</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Final Invoices', value: fmt.num(finals.length), icon: 'bi-file-earmark-check', tone: 'navy', foot: `${finals.filter(r => r.b.checkOut === T).length} issued today` })}
        ${UI.kpi({ label: 'Invoiced Amount', value: fmt.moneyShort(finals.reduce((s, r) => s + r.c.grandTotal, 0)), icon: 'bi-cash-stack', tone: 'green', foot: 'Live period, incl. VAT & SC' })}
        ${UI.kpi({ label: 'VAT Collected', value: fmt.moneyShort(finals.reduce((s, r) => s + r.c.vat, 0)), icon: 'bi-bank', tone: 'blue', foot: DB.settings.vatRate + '% · BIN ' + DB.settings.hotel.bin })}
        ${UI.kpi({ label: 'Unpaid Invoices', value: fmt.num(finals.filter(r => r.c.due > 0).length), icon: 'bi-exclamation-circle', tone: 'red', foot: fmt.money(finals.filter(r => r.c.due > 0).reduce((s, r) => s + r.c.due, 0)) + ' outstanding' })}
        ${UI.kpi({ label: 'Interim Bills', value: fmt.num(rows.filter(r => r.interim).length), icon: 'bi-hourglass', tone: 'amber', foot: 'In-house guest folios' })}
      </div>
      <div class="card">${UI.tabs(TABS, tab)}<div id="iBody"></div></div>`;
    const body = $('#iBody', view);
    const show = k => { tab = k; history.replaceState(null, '', '#/invoices?tab=' + k); ({ invoices, receipts, confirmations, corporate, templates })[k](body); };
    UI.bindTabs(view, show);
    show(tab);
  }

  function invoices(body) {
    body.innerHTML = '<div id="ivT"></div>';
    UI.table($('#ivT', body), {
      data: invRows, pageSize: 12, exportName: 'invoices', defaultSort: { key: 'date', dir: 'desc' },
      search: r => r.no + ' ' + r.b.id + ' ' + Engine.guest(r.b).name + ' ' + (Engine.guest(r.b).company || ''), searchPlaceholder: 'Search invoice, booking, guest, company...',
      filters: [{ key: 'kind', label: 'All documents', options: [{ value: 'final', label: 'Final invoices' }, { value: 'interim', label: 'Interim bills' }], test: (r, v) => v === 'interim' ? r.interim : !r.interim }, { key: 'pay', label: 'Payment status', options: ['Paid', 'Partial', 'Unpaid'], test: (r, v) => r.c.payStatus === v }, { key: 'gt', label: 'Guest type', options: C.GUEST_TYPES, test: (r, v) => Engine.guest(r.b).type === v }],
      footer: rows => `<tr><td colspan="4">Totals (${rows.length})</td><td class="num">${fmt.money(rows.reduce((s, r) => s + r.c.grandTotal, 0))}</td><td class="num">${fmt.money(rows.reduce((s, r) => s + r.c.paid, 0))}</td><td class="num c-red">${fmt.money(rows.reduce((s, r) => s + Math.max(0, r.c.due), 0))}</td><td colspan="2"></td></tr>`,
      onRowClick: r => Docs.invoice(r.b),
      columns: [
        { key: 'no', label: 'Invoice No', render: r => `<div class="strong">${esc(r.no)}</div><div class="xs muted">${r.interim ? 'Interim bill' : 'Final invoice'}</div>` },
        { key: 'guest', label: 'Guest / Company', sort: r => Engine.guest(r.b).name, render: r => { const g = Engine.guest(r.b); return UI.person(g.name, esc(g.company || g.phone), UI.vip(g)); }, csv: r => Engine.guest(r.b).name },
        { key: 'bk', label: 'Booking', sort: r => r.b.id, render: r => `${r.b.id}<div class="xs muted">Room ${Engine.roomNumbers(r.b)}</div>`, csv: r => r.b.id },
        { key: 'date', label: 'Stay', sort: r => r.b.checkOut, render: r => `<span class="nowrap">${fmt.date(r.b.checkIn)} → ${fmt.date(r.b.checkOut)}</span>`, csv: r => fmt.date(r.b.checkOut) },
        { key: 'amt', label: 'Amount', cls: 'num', sort: r => r.c.grandTotal, render: r => `<span class="strong">${fmt.money(r.c.grandTotal)}</span><div class="xs muted">VAT ${fmt.money(r.c.vat)}</div>`, csv: r => r.c.grandTotal },
        { key: 'paid', label: 'Paid', cls: 'num', sort: r => r.c.paid, render: r => fmt.money(r.c.paid), csv: r => r.c.paid },
        { key: 'due', label: 'Due', cls: 'num', sort: r => r.c.due, render: r => r.c.due > 0 ? `<span class="c-red fw-6">${fmt.money(r.c.due)}</span>` : '<span class="c-green">—</span>', csv: r => Math.max(0, r.c.due) },
        { key: 'status', label: 'Status', sort: r => r.c.payStatus, render: r => UI.badge(r.c.payStatus), csv: r => r.c.payStatus },
        { key: 'act', label: '', sortable: false, csv: false, render: r => `<div class="act-group"><button class="act" data-inv="${r.b.id}" title="Print invoice"><i class="bi bi-printer"></i></button><button class="act" data-corp="${r.b.id}" title="Corporate invoice"><i class="bi bi-building"></i></button>${r.c.due > 0 ? `<button class="act" data-ipay="${r.b.id}" title="Collect"><i class="bi bi-cash-coin"></i></button>` : ''}</div>` }
      ]
    });
    body.onclick = e => {
      const a = e.target.closest('[data-inv]'); if (a) return Docs.invoice(find('bookings', a.dataset.inv));
      const c = e.target.closest('[data-corp]'); if (c) return Docs.invoice(find('bookings', c.dataset.corp), { corporate: true, title: 'Corporate Invoice' });
      const p = e.target.closest('[data-ipay]'); if (p) return Pay.open({ bookingId: p.dataset.ipay, onDone: () => App.refresh() });
    };
  }

  function receipts(body) {
    body.innerHTML = '<div id="rcT"></div>';
    UI.table($('#rcT', body), {
      data: () => DB.payments.filter(p => p.status === 'Success'), pageSize: 12, exportName: 'receipts', defaultSort: { key: 'date', dir: 'desc' },
      search: p => p.receiptNo + ' ' + (find('guests', p.guestId) || {}).name + ' ' + p.bookingId, searchPlaceholder: 'Search receipt, guest, booking...',
      filters: [{ key: 'kind', label: 'All receipts', options: [{ value: 'Advance', label: 'Advance payment receipts' }, { value: 'money', label: 'Money receipts' }, { value: 'Refund', label: 'Refund receipts' }], test: (p, v) => v === 'money' ? !['Advance', 'Refund'].includes(p.type) : p.type === v }, { key: 'method', label: 'All methods', options: C.PAYMENT_METHODS }],
      onRowClick: p => Docs.receipt(p),
      columns: [
        { key: 'receiptNo', label: 'Receipt No', render: p => `<span class="strong">${esc(p.receiptNo)}</span>` },
        { key: 'doc', label: 'Document', sort: p => p.type, render: p => p.type === 'Refund' ? UI.badge('Refund Receipt', 'purple', true) : (p.type === 'Advance' ? UI.badge('Advance Receipt', 'blue', true) : UI.badge('Money Receipt', 'green', true)), csv: p => p.type },
        { key: 'date', label: 'Date', render: p => fmt.dt(p.date) },
        { key: 'guest', label: 'Guest', sort: p => (find('guests', p.guestId) || {}).name, render: p => esc((find('guests', p.guestId) || { name: '—' }).name) },
        { key: 'bookingId', label: 'Booking', render: p => esc(p.bookingId || '—') },
        { key: 'method', label: 'Method' },
        { key: 'amount', label: 'Amount', cls: 'num', render: p => `<span class="strong">${fmt.money(p.amount)}</span>` },
        { key: 'act', label: '', sortable: false, csv: false, render: p => `<button class="act" data-rp="${p.id}"><i class="bi bi-printer"></i></button>` }
      ]
    });
    body.onclick = e => { const r = e.target.closest('[data-rp]'); if (r) Docs.receipt(find('payments', r.dataset.rp)); };
  }

  function confirmations(body) {
    body.innerHTML = '<div id="cfT"></div>';
    UI.table($('#cfT', body), {
      data: () => DB.bookings.filter(b => ['Pending', 'Confirmed', 'Checked-in'].includes(b.status)), pageSize: 12, exportName: 'booking_documents', defaultSort: { key: 'checkIn', dir: 'asc' },
      search: b => b.id + ' ' + Engine.guest(b).name, searchPlaceholder: 'Search booking or guest...',
      filters: [{ key: 'status', label: 'All statuses', options: ['Pending', 'Confirmed', 'Checked-in'] }],
      columns: [
        { key: 'id', label: 'Booking', render: b => `<span class="strong">${b.id}</span>` },
        { key: 'guest', label: 'Guest', sort: b => Engine.guest(b).name, render: b => UI.person(Engine.guest(b).name, esc(Engine.guest(b).phone)) },
        { key: 'checkIn', label: 'Stay', render: b => `${fmt.date(b.checkIn)} → ${fmt.date(b.checkOut)}` },
        { key: 'room', label: 'Room', sortable: false, render: b => Engine.roomNumbers(b) },
        { key: 'total', label: 'Total', cls: 'num', sort: b => Engine.calc(b).grandTotal, render: b => fmt.money(Engine.calc(b).grandTotal) },
        { key: 'status', label: 'Status', render: b => UI.badge(b.status) },
        { key: 'act', label: 'Documents', sortable: false, csv: false, render: b => `<div class="flex gap-1"><button class="btn btn-xs btn-outline" data-cf="${b.id}"><i class="bi bi-journal-check"></i>Confirmation</button><button class="btn btn-xs btn-outline" data-bi="${b.id}"><i class="bi bi-file-earmark-text"></i>Invoice</button>${b.status === 'Checked-in' ? `<button class="btn btn-xs btn-outline" data-sl="${b.id}"><i class="bi bi-card-checklist"></i>Slip</button>` : ''}</div>` }
      ]
    });
    body.onclick = e => {
      const a = e.target.closest('[data-cf]'); if (a) return Docs.bookingConfirmation(find('bookings', a.dataset.cf));
      const b = e.target.closest('[data-bi]'); if (b) return Docs.invoice(find('bookings', b.dataset.bi), { title: 'Booking Invoice' });
      const s = e.target.closest('[data-sl]'); if (s) return Docs.checkinSlip(find('bookings', s.dataset.sl));
    };
  }

  function corporate(body) {
    const corp = DB.bookings.filter(b => { const g = Engine.guest(b); return (g.type === 'Corporate' || b.source === 'Corporate') && ['Checked-in', 'Checked-out', 'Confirmed'].includes(b.status); });
    const by = groupBy(corp, b => Engine.guest(b).company || b.groupName || 'Individual corporate');
    const list = Object.entries(by).map(([co, bs]) => { const cs = bs.map(b => Engine.calc(b)); return { co, bs, billed: cs.reduce((s, c) => s + c.grandTotal, 0), paid: cs.reduce((s, c) => s + c.paid, 0), due: cs.reduce((s, c) => s + Math.max(0, c.due), 0), nights: bs.reduce((s, b) => s + Engine.nights(b), 0) }; }).sort((a, b) => b.billed - a.billed);
    body.innerHTML = `<div class="card-b"><div class="grid g-3" style="gap:14px">${list.map((x, i) => `<div class="card hoverable" data-co="${i}"><div class="card-b"><div class="flex items-center gap-2 mb-2"><div class="li-ic tone-navy"><i class="bi bi-building"></i></div><div class="flex-1" style="min-width:0"><div class="fw-7" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(x.co)}</div><div class="xs muted">${x.bs.length} booking(s) · ${x.nights} room-nights</div></div>${x.due > 0 ? UI.badge('Due') : UI.badge('Settled')}</div>
      <div class="stat-row"><span class="sr-l">Billed</span><span class="sr-v">${fmt.money(x.billed)}</span></div><div class="stat-row"><span class="sr-l">Received</span><span class="sr-v c-green">${fmt.money(x.paid)}</span></div><div class="stat-row"><span class="sr-l">Outstanding</span><span class="sr-v ${x.due ? 'c-red' : ''}">${fmt.money(x.due)}</span></div></div></div>`).join('') || UI.empty('bi-building', 'No corporate billing')}</div></div>`;
    $$('[data-co]', body).forEach(el => el.onclick = () => {
      const x = list[+el.dataset.co];
      UI.drawer({ title: x.co, icon: 'bi-building', sub: 'Corporate account statement', size: 'lg', body: `<div class="grid g-3 mb-3" style="gap:10px"><div class="mini-stat"><div class="l">Billed</div><div class="v">${fmt.money(x.billed)}</div></div><div class="mini-stat"><div class="l">Received</div><div class="v c-green">${fmt.money(x.paid)}</div></div><div class="mini-stat"><div class="l">Outstanding</div><div class="v c-red">${fmt.money(x.due)}</div></div></div>
        <table class="dt compact"><thead><tr><th>Booking</th><th>Guest</th><th>Stay</th><th class="num">Amount</th><th class="num">Due</th><th></th></tr></thead><tbody>${x.bs.map(b => { const c = Engine.calc(b); return `<tr><td class="strong">${b.id}<div class="xs">${UI.badge(b.status)}</div></td><td>${esc(Engine.guest(b).name)}</td><td class="nowrap">${fmt.dateShort(b.checkIn)} → ${fmt.dateShort(b.checkOut)}</td><td class="num">${fmt.money(c.grandTotal)}</td><td class="num ${c.due > 0 ? 'c-red' : ''}">${fmt.money(Math.max(0, c.due))}</td><td><button class="act" data-ci="${b.id}"><i class="bi bi-printer"></i></button></td></tr>`; }).join('')}</tbody></table>`, footer: `<button class="btn btn-outline" data-close>Close</button>`, onOpen: d => d.body.addEventListener('click', e => { const p = e.target.closest('[data-ci]'); if (p) Docs.invoice(find('bookings', p.dataset.ci), { corporate: true, title: 'Corporate Invoice' }); }) });
    });
  }

  function templates(body) {
    const pick = (f) => DB.bookings.filter(f).sort((a, b) => b.checkIn.localeCompare(a.checkIn))[0];
    const T = [
      ['Booking Confirmation', 'bi-journal-check', 'blue', 'Sent to guests after reservation with stay details, terms & advance.', () => { const b = pick(x => x.status === 'Confirmed'); b && Docs.bookingConfirmation(b); }],
      ['Booking Invoice', 'bi-file-earmark-text', 'teal', 'Pro-forma invoice for an upcoming reservation.', () => { const b = pick(x => x.status === 'Confirmed' && x.charges.length >= 0); b && Docs.invoice(b, { title: 'Booking Invoice' }); }],
      ['Advance Payment Receipt', 'bi-receipt', 'indigo', 'Acknowledges advance received against a booking.', () => { const p = DB.payments.filter(x => x.type === 'Advance' && x.status === 'Success').pop(); p && Docs.receipt(p); }],
      ['Money Receipt', 'bi-cash-coin', 'green', 'Receipt for partial, full or due payments.', () => { const p = DB.payments.filter(x => ['Full', 'Partial', 'Due Collection'].includes(x.type) && x.status === 'Success').pop(); p && Docs.receipt(p); }],
      ['Final Checkout Invoice', 'bi-file-earmark-check', 'navy', 'Itemised folio with VAT, service charge, payments & balance.', () => { const b = pick(x => x.status === 'Checked-out' && x.charges.length); b && Docs.invoice(b); }],
      ['Refund Receipt', 'bi-arrow-return-left', 'purple', 'Issued when advance or excess payment is refunded.', () => { const p = DB.payments.filter(x => x.type === 'Refund' && x.status === 'Success').pop(); p ? Docs.receipt(p) : UI.toast('No refunds recorded yet.', 'info'); }],
      ['Corporate Invoice', 'bi-building', 'gold', 'Company billing with bank remittance instructions.', () => { const b = pick(x => x.status === 'Checked-out' && Engine.guest(x).type === 'Corporate') || pick(x => x.status === 'Checked-out'); b && Docs.invoice(b, { corporate: true, title: 'Corporate Invoice' }); }],
      ['Check-in Slip / Registration Card', 'bi-card-checklist', 'orange', 'Guest registration card with ID verification and agreement.', () => { const b = pick(x => x.status === 'Checked-in'); b && Docs.checkinSlip(b); }]
    ];
    body.innerHTML = `<div class="card-b"><div class="alert alert-info mb-3 small"><i class="bi bi-info-circle"></i><span>All documents use the hotel profile from Settings (logo, address, BIN, trade licence) and print on A4. Click a template to preview it with live demo data.</span></div>
      <div class="grid g-4" style="gap:14px">${T.map((t, i) => `<div class="card hoverable" data-tp="${i}"><div class="card-b"><div class="li-ic tone-${t[2]} mb-2" style="width:44px;height:44px;font-size:20px"><i class="bi ${t[1]}"></i></div><div class="fw-7">${t[0]}</div><div class="small muted mt-1" style="min-height:40px">${t[3]}</div><div class="mt-2 small fw-6 c-teal"><i class="bi bi-eye"></i> Preview sample</div></div></div>`).join('')}</div></div>`;
    $$('[data-tp]', body).forEach(el => el.onclick = () => T[+el.dataset.tp][4]());
  }

  App.register('invoices', { title: 'Invoices & Billing', sub: 'Documents & billing', render });
})();
