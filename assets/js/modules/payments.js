/* =====================================================================
   Payments & financial management
   ===================================================================== */
(function () {
  'use strict';
  const PM = () => C.PAYMENT_METHOD_META;
  const net = p => p.type === 'Refund' ? -p.amount : p.amount;
  const ok = () => DB.payments.filter(p => p.status === 'Success');
  const gName = p => (find('guests', p.guestId) || { name: 'Walk-in guest' }).name;
  const methodChip = m => { const x = PM()[m] || {}; return `<span class="flex items-center gap-1 nowrap"><i class="bi ${x.icon}" style="color:${x.color}"></i>${esc(m)}</span>`; };
  const TABS = [{ key: 'transactions', label: 'Transactions', icon: 'bi-list-ul' }, { key: 'dues', label: 'Due Collection', icon: 'bi-hourglass-split' }, { key: 'daily', label: 'Daily Collection', icon: 'bi-calendar-day' }, { key: 'reconcile', label: 'Reconciliation', icon: 'bi-check2-square' }, { key: 'gateways', label: 'Payment Gateways', icon: 'bi-plug' }];

  function dues() {
    return DB.bookings.filter(b => ['Checked-in', 'Checked-out', 'Confirmed', 'Pending'].includes(b.status)).map(b => ({ b, c: Engine.calc(b) })).filter(x => x.c.due > 0 && (x.b.status !== 'Confirmed' && x.b.status !== 'Pending' || x.b.checkIn <= DU.today()));
  }

  function render(view, params) {
    let tab = params.tab || 'transactions';
    const T = DU.today(), ym = T.slice(0, 7);
    const P = ok();
    const today = P.filter(p => p.date.slice(0, 10) === T).reduce((s, p) => s + net(p), 0);
    const month = P.filter(p => p.date.slice(0, 7) === ym).reduce((s, p) => s + net(p), 0);
    const refunds = P.filter(p => p.type === 'Refund');
    const pend = DB.bookings.filter(b => ['Checked-in', 'Checked-out'].includes(b.status)).map(b => Engine.calc(b).due).filter(d => d > 0);
    const monthP = P.filter(p => p.date.slice(0, 7) === ym && p.type !== 'Refund');
    const digital = monthP.filter(p => PM()[p.method] && PM()[p.method].digital).reduce((s, p) => s + p.amount, 0);
    const mTot = monthP.reduce((s, p) => s + p.amount, 0) || 1;
    view.innerHTML = `
      <div class="page-head"><div><h1>Payments</h1><div class="ph-sub">Collections, dues, refunds, reconciliation &amp; gateway configuration</div></div>
        <div class="ph-actions"><button class="btn btn-outline" id="pRefund"><i class="bi bi-arrow-return-left"></i>Refund</button><button class="btn btn-success" id="pRecv"><i class="bi bi-cash-coin"></i>Receive Payment</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: "Today's Collection", value: fmt.money(today), icon: 'bi-cash-stack', tone: 'green', foot: `${P.filter(p => p.date.slice(0, 10) === T).length} transactions` })}
        ${UI.kpi({ label: 'This Month', value: fmt.moneyShort(month), icon: 'bi-calendar3', tone: 'blue', foot: fmt.month(ym) + ' (live)' })}
        ${UI.kpi({ label: 'Refunds Issued', value: fmt.money(refunds.reduce((s, p) => s + p.amount, 0)), icon: 'bi-arrow-return-left', tone: 'purple', foot: `${refunds.length} refund(s)` })}
        ${UI.kpi({ label: 'Pending Dues', value: fmt.moneyShort(pend.reduce((s, d) => s + d, 0)), icon: 'bi-hourglass-split', tone: 'red', foot: `${pend.length} folios outstanding` })}
        ${UI.kpi({ label: 'Digital Share', value: fmt.pct(digital / mTot * 100, 0), icon: 'bi-phone', tone: 'teal', foot: 'bKash, Nagad, cards, gateway' })}
      </div>
      <div class="card">${UI.tabs(TABS, tab)}<div id="pBody"></div></div>`;
    const body = $('#pBody', view);
    const show = k => { tab = k; history.replaceState(null, '', '#/payments?tab=' + k); ({ transactions, dues: duesTab, daily, reconcile, gateways })[k](body); };
    UI.bindTabs(view, show);
    $('#pRecv', view).onclick = () => Pay.open({ onDone: () => App.refresh() });
    $('#pRefund', view).onclick = () => Pay.open({ type: 'Refund', onDone: () => App.refresh() });
    show(tab);
  }

  function transactions(body) {
    body.innerHTML = '<div id="ptT"></div>';
    const api = UI.table($('#ptT', body), {
      data: () => DB.payments, pageSize: 12, exportName: 'payments', defaultSort: { key: 'date', dir: 'desc' },
      search: p => p.id + ' ' + p.receiptNo + ' ' + gName(p) + ' ' + (p.bookingId || '') + ' ' + p.reference + ' ' + p.method, searchPlaceholder: 'Search receipt, TrxID, guest, booking...',
      filters: [
        { key: 'method', label: 'All methods', options: C.PAYMENT_METHODS },
        { key: 'type', label: 'All types', options: ['Advance', 'Partial', 'Full', 'Due Collection', 'Refund'] },
        { key: 'status', label: 'All statuses', options: ['Success', 'Failed'] },
        { key: 'range', label: 'Any date', options: [{ value: '0', label: 'Today' }, { value: '1', label: 'Yesterday' }, { value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: 'm', label: 'This month' }], test: (p, v) => { const d = p.date.slice(0, 10), T = DU.today(); if (v === '0') return d === T; if (v === '1') return d === DU.add(T, -1); if (v === 'm') return d.slice(0, 7) === T.slice(0, 7); return d >= DU.add(T, -Number(v)); } }
      ],
      footer: rows => `<tr><td colspan="7">Net total (${rows.filter(p => p.status === 'Success').length} successful)</td><td class="num">${fmt.money(rows.filter(p => p.status === 'Success').reduce((s, p) => s + net(p), 0))}</td><td colspan="2"></td></tr>`,
      columns: [
        { key: 'date', label: 'Date & time', render: p => `<span class="nowrap">${fmt.dt(p.date)}</span>` },
        { key: 'receiptNo', label: 'Receipt', render: p => `<div class="strong">${esc(p.receiptNo || '—')}</div><div class="xs muted">${p.id}</div>` },
        { key: 'guest', label: 'Guest', sort: p => gName(p), render: p => esc(gName(p)) },
        { key: 'bookingId', label: 'Booking', render: p => p.bookingId ? `<a href="#" data-pb="${p.bookingId}">${p.bookingId}</a>` : '—', csv: p => p.bookingId || '' },
        { key: 'method', label: 'Method', render: p => methodChip(p.method), csv: p => p.method },
        { key: 'type', label: 'Type', render: p => UI.badge(p.type) },
        { key: 'reference', label: 'Reference / TrxID', render: p => `<span class="mono">${esc(p.reference || '—')}</span>` },
        { key: 'amount', label: 'Amount', cls: 'num', render: p => `<span class="strong ${p.type === 'Refund' ? 'c-red' : ''}">${p.type === 'Refund' ? '−' : ''}${fmt.money(p.amount)}</span>`, csv: p => net(p) },
        { key: 'status', label: 'Status', render: p => UI.badge(p.status) },
        { key: 'act', label: '', sortable: false, csv: false, render: p => p.status === 'Success' ? `<div class="act-group"><button class="act" data-prc="${p.id}" title="Print receipt"><i class="bi bi-printer"></i></button>${p.type !== 'Refund' && p.bookingId ? `<button class="act" data-prf="${p.id}" title="Refund"><i class="bi bi-arrow-return-left"></i></button>` : ''}</div>` : `<span class="xs c-red">${esc(p.note || 'Declined')}</span>` }
      ]
    });
    body.onclick = e => {
      const r = e.target.closest('[data-prc]'); if (r) return Docs.receipt(find('payments', r.dataset.prc));
      const f = e.target.closest('[data-prf]'); if (f) { const p = find('payments', f.dataset.prf); const c = Engine.calc(find('bookings', p.bookingId)); return Pay.open({ bookingId: p.bookingId, type: 'Refund', amount: Math.min(p.amount, Math.max(0, c.paid)), onDone: () => App.refresh() }); }
      const b = e.target.closest('[data-pb]'); if (b) { e.preventDefault(); App.open.booking(b.dataset.pb); }
    };
  }

  function duesTab(body) {
    body.innerHTML = '<div id="pdT"></div>';
    UI.table($('#pdT', body), {
      data: dues, pageSize: 12, exportName: 'due_collection', defaultSort: { key: 'due', dir: 'desc' },
      search: x => x.b.id + ' ' + Engine.guest(x.b).name + ' ' + Engine.roomNumbers(x.b), searchPlaceholder: 'Search guest, booking, room...',
      filters: [{ key: 'st', label: 'All statuses', options: ['Checked-in', 'Checked-out', 'Confirmed'], test: (x, v) => x.b.status === v }, { key: 'gt', label: 'Guest type', options: C.GUEST_TYPES, test: (x, v) => Engine.guest(x.b).type === v }],
      footer: rows => `<tr><td colspan="4">Total outstanding (${rows.length})</td><td class="num">${fmt.money(rows.reduce((s, x) => s + x.c.grandTotal, 0))}</td><td class="num">${fmt.money(rows.reduce((s, x) => s + x.c.paid, 0))}</td><td class="num c-red">${fmt.money(rows.reduce((s, x) => s + x.c.due, 0))}</td><td colspan="2"></td></tr>`,
      onRowClick: x => App.open.booking(x.b.id),
      columns: [
        { key: 'guest', label: 'Guest', sort: x => Engine.guest(x.b).name, render: x => { const g = Engine.guest(x.b); return UI.person(g.name, esc(g.phone) + (g.company ? ' · ' + esc(g.company) : ''), UI.vip(g)); }, csv: x => Engine.guest(x.b).name },
        { key: 'id', label: 'Booking', sort: x => x.b.id, render: x => `<span class="strong">${x.b.id}</span>`, csv: x => x.b.id },
        { key: 'room', label: 'Room', sort: x => Engine.roomNumbers(x.b), render: x => Engine.roomNumbers(x.b), csv: x => Engine.roomNumbers(x.b) },
        { key: 'status', label: 'Status', sort: x => x.b.status, render: x => UI.badge(x.b.status), csv: x => x.b.status },
        { key: 'folio', label: 'Folio', cls: 'num', sort: x => x.c.grandTotal, render: x => fmt.money(x.c.grandTotal), csv: x => x.c.grandTotal },
        { key: 'paid', label: 'Paid', cls: 'num', sort: x => x.c.paid, render: x => `<span class="c-green">${fmt.money(x.c.paid)}</span>`, csv: x => x.c.paid },
        { key: 'due', label: 'Due', cls: 'num', sort: x => x.c.due, render: x => `<span class="strong c-red">${fmt.money(x.c.due)}</span>`, csv: x => x.c.due },
        { key: 'age', label: 'Age', sort: x => DU.diff(x.b.status === 'Checked-out' ? x.b.checkOut : x.b.checkIn, DU.today()), render: x => { const a = DU.diff(x.b.status === 'Checked-out' ? x.b.checkOut : x.b.checkIn, DU.today()); return x.b.status === 'Checked-out' ? `<span class="badge ${a > 7 ? 'b-red' : 'b-amber'} no-dot">${a} day(s) overdue</span>` : `<span class="xs muted">In-house · ${a}d</span>`; }, csv: x => DU.diff(x.b.checkIn, DU.today()) },
        { key: 'act', label: '', sortable: false, csv: false, render: x => `<button class="btn btn-xs btn-soft" data-collect="${x.b.id}"><i class="bi bi-cash-coin"></i>Collect</button>` }
      ]
    });
    body.onclick = e => { const c = e.target.closest('[data-collect]'); if (c) Pay.open({ bookingId: c.dataset.collect, onDone: () => App.refresh() }); };
  }

  function daily(body) {
    let date = DU.today();
    const draw = () => {
      const ps = ok().filter(p => p.date.slice(0, 10) === date);
      const orders = DB.orders.filter(o => o.billing === 'Paid' && o.status !== 'Cancelled' && o.date.slice(0, 10) === date);
      const byMethod = {}; C.PAYMENT_METHODS.forEach(m => byMethod[m] = 0);
      ps.forEach(p => byMethod[p.method] += net(p));
      orders.forEach(o => { byMethod[o.paymentMethod || 'Cash'] = (byMethod[o.paymentMethod || 'Cash'] || 0) + Engine.orderTotal(o); });
      const byType = groupBy(ps, 'type');
      const byStaff = groupBy(ps, 'staffId');
      const total = Object.values(byMethod).reduce((s, v) => s + v, 0);
      const methods = C.PAYMENT_METHODS.filter(m => byMethod[m]);
      body.innerHTML = `<div class="card-b">
        <div class="flex items-center gap-2 wrap mb-3"><div class="field"><label>Collection date</label><input type="date" class="input" id="dcDate" value="${date}" max="${DU.today()}" style="width:180px"></div><div class="flex-1"></div><button class="btn btn-outline btn-sm" id="dcCsv"><i class="bi bi-download"></i>Export CSV</button><button class="btn btn-primary btn-sm" id="dcPrint"><i class="bi bi-printer"></i>Print Report</button></div>
        <div class="grid g-4 mb-3" style="gap:12px">
          <div class="folio-total"><div class="l">Total collection</div><div class="v">${fmt.money(total)}</div><div class="xs" style="color:#a6b8d2">${fmt.dateLong(date)}</div></div>
          <div class="mini-stat"><div class="l">Front office receipts</div><div class="v">${fmt.money(ps.filter(p => p.type !== 'Refund').reduce((s, p) => s + p.amount, 0))}</div><div class="xs muted">${ps.filter(p => p.type !== 'Refund').length} receipts</div></div>
          <div class="mini-stat"><div class="l">Restaurant (paid bills)</div><div class="v">${fmt.money(orders.reduce((s, o) => s + Engine.orderTotal(o), 0))}</div><div class="xs muted">${orders.length} bills</div></div>
          <div class="mini-stat"><div class="l">Refunds</div><div class="v c-red">${fmt.money((byType.Refund || []).reduce((s, p) => s + p.amount, 0))}</div><div class="xs muted">${(byType.Refund || []).length} refund(s)</div></div>
        </div>
        <div class="grid g-2">
          <div class="card"><div class="card-h"><h3><i class="bi bi-wallet2"></i>By payment method</h3></div><div class="card-b"><div class="chart-box sm"><canvas id="dcCh"></canvas></div>${methods.map(m => `<div class="stat-row"><span class="sr-l">${methodChip(m)}</span><span class="sr-v">${fmt.money(byMethod[m])} <span class="xs muted">(${fmt.pct(byMethod[m] / (total || 1) * 100, 0)})</span></span></div>`).join('') || UI.empty('bi-cash', 'No collections on this date')}</div></div>
          <div><div class="card mb-3"><div class="card-h"><h3><i class="bi bi-tags"></i>By payment type</h3></div><div class="card-b">${['Advance', 'Partial', 'Full', 'Due Collection', 'Refund'].map(tp => `<div class="stat-row"><span class="sr-l">${UI.badge(tp)} <span class="xs muted">${(byType[tp] || []).length}</span></span><span class="sr-v">${fmt.money((byType[tp] || []).reduce((s, p) => s + p.amount, 0))}</span></div>`).join('')}</div></div>
            <div class="card"><div class="card-h"><h3><i class="bi bi-person-badge"></i>By staff (cashier)</h3></div><div class="card-b">${Object.entries(byStaff).map(([sid, list]) => `<div class="stat-row"><span class="sr-l">${UI.avatar((find('employees', sid) || { name: '?' }).name, 'avatar-sm')} ${esc((find('employees', sid) || { name: 'Unknown' }).name)}</span><span class="sr-v">${fmt.money(list.reduce((s, p) => s + net(p), 0))} <span class="xs muted">· ${list.length}</span></span></div>`).join('') || UI.empty('bi-person', 'No transactions')}</div></div></div>
        </div></div>`;
      if (methods.length) UI.chart($('#dcCh', body), { type: 'bar', data: { labels: methods, datasets: [{ data: methods.map(m => byMethod[m]), backgroundColor: methods.map(m => PM()[m].color), borderRadius: 5 }] }, options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => fmt.money(c.raw) } } }, scales: { y: { ticks: { callback: UI.moneyTick } }, x: { grid: { display: false } } } } });
      $('#dcDate', body).onchange = e => { date = e.target.value || DU.today(); draw(); };
      const rows = ps.map(p => [fmt.dt(p.date), p.receiptNo, gName(p), p.bookingId || '', p.method, p.type, p.reference, (p.type === 'Refund' ? '-' : '') + fmt.money(p.amount)]).concat(orders.map(o => [fmt.dt(o.date), o.id, o.guestName || 'Walk-in', '', o.paymentMethod || 'Cash', 'Restaurant', '', fmt.money(Engine.orderTotal(o))]));
      const header = ['Date', 'Receipt', 'Guest', 'Booking', 'Method', 'Type', 'Reference', 'Amount'];
      $('#dcCsv', body).onclick = () => UI.downloadCSV('daily_collection_' + date, header, rows);
      $('#dcPrint', body).onclick = () => Docs.report('Daily Collection Report', fmt.dateLong(date), header, rows, `<div class="doc-meta">${'<div class="doc-box"><h4>Summary</h4>' + methods.map(m => `<div class="row"><span>${esc(m)}</span><span>${fmt.money(byMethod[m])}</span></div>`).join('') + `<div class="row"><span><b>Total</b></span><span><b>${fmt.money(total)}</b></span></div></div>`}<div class="doc-box"><h4>Prepared by</h4><div class="row"><span>Night auditor</span><span>Mehedi Islam</span></div><div class="row"><span>Verified by</span><span>Kamrul Hossain</span></div></div></div>`);
    };
    draw();
  }

  function reconcile(body) {
    let date = DU.add(DU.today(), -1);
    const draw = () => {
      const ps = ok().filter(p => p.date.slice(0, 10) === date);
      const by = groupBy(ps, 'method');
      const rows = C.PAYMENT_METHODS.filter(m => by[m]).map(m => {
        const list = by[m]; const expected = list.reduce((s, p) => s + net(p), 0);
        const recon = list.filter(p => p.reconciled).reduce((s, p) => s + net(p), 0);
        const settled = m === 'Cash' ? expected : recon;
        return { m, list, expected, settled, variance: settled - expected, done: list.every(p => p.reconciled) };
      });
      const totE = rows.reduce((s, r) => s + r.expected, 0), totS = rows.reduce((s, r) => s + r.settled, 0);
      body.innerHTML = `<div class="card-b">
        <div class="flex items-end gap-2 wrap mb-3"><div class="field"><label>Business date</label><input type="date" class="input" id="rcDate" value="${date}" max="${DU.today()}" style="width:180px"></div><div class="flex-1"></div><span class="demo-label">Bank / gateway settlement simulated</span><button class="btn btn-teal btn-sm" id="rcAll"><i class="bi bi-check2-all"></i>Reconcile All</button></div>
        <div class="grid g-3 mb-3" style="gap:12px"><div class="mini-stat"><div class="l">Expected (system)</div><div class="v">${fmt.money(totE)}</div></div><div class="mini-stat"><div class="l">Settled / verified</div><div class="v c-green">${fmt.money(totS)}</div></div><div class="mini-stat"><div class="l">Variance</div><div class="v ${totS - totE ? 'c-red' : 'c-green'}">${fmt.money(totS - totE)}</div></div></div>
        <div class="table-wrap"><table class="dt"><thead><tr><th>Method</th><th class="num">Transactions</th><th class="num">Expected</th><th class="num">Settled</th><th class="num">Variance</th><th>Status</th><th></th></tr></thead><tbody>
          ${rows.map(r => `<tr><td>${methodChip(r.m)}</td><td class="num">${r.list.length}</td><td class="num strong">${fmt.money(r.expected)}</td><td class="num">${fmt.money(r.settled)}</td><td class="num ${r.variance ? 'c-red' : 'c-green'}">${fmt.money(r.variance)}</td><td>${r.m === 'Cash' ? UI.badge('Settled') + '<div class="xs muted">Cash counted at shift close</div>' : (r.done ? UI.badge('Settled') : UI.badge('Pending'))}</td><td><button class="btn btn-xs btn-outline" data-rm="${esc(r.m)}">Details</button></td></tr>`).join('') || `<tr><td colspan="7">${UI.empty('bi-check2-square', 'No transactions for this date')}</td></tr>`}
        </tbody></table></div></div>`;
      $('#rcDate', body).onchange = e => { date = e.target.value; draw(); };
      $('#rcAll', body).onclick = () => { ps.forEach(p => p.reconciled = true); Store.save(); App.log(`Payments reconciled for ${fmt.date(date)}.`, 'bi-check2-square'); UI.toast(`${ps.length} transactions reconciled for ${fmt.date(date)}.`); draw(); };
      $$('[data-rm]', body).forEach(b => b.onclick = () => {
        const list = by[b.dataset.rm];
        const m = UI.modal({ title: b.dataset.rm + ' — settlement', icon: 'bi-check2-square', size: 'lg', sub: fmt.dateLong(date), body: `<table class="dt compact"><thead><tr><th></th><th>Receipt</th><th>Guest</th><th>Reference</th><th class="num">Amount</th></tr></thead><tbody>${list.map(p => `<tr><td><input type="checkbox" data-rp="${p.id}" ${p.reconciled ? 'checked' : ''} style="accent-color:var(--teal)"></td><td>${esc(p.receiptNo)}</td><td>${esc(gName(p))}</td><td class="mono">${esc(p.reference || '—')}</td><td class="num">${fmt.money(net(p))}</td></tr>`).join('')}</tbody></table>`, buttons: [{ label: 'Close', onClick: x => x.close() }, { label: 'Save', cls: 'btn-primary', icon: 'bi-check-lg', onClick: x => { $$('[data-rp]', x.body).forEach(cb => { find('payments', cb.dataset.rp).reconciled = cb.checked; }); Store.save(); x.close(); UI.toast('Reconciliation saved.'); draw(); } }] });
        return m;
      });
    };
    draw();
  }

  function gateways(body) {
    const draw = () => {
      body.innerHTML = `<div class="card-b"><div class="alert alert-warn mb-3"><i class="bi bi-exclamation-triangle"></i><span><b>Demo / Simulation.</b> Gateway credentials below are placeholders. This prototype simulates successful and failed responses — no real payment is processed and no external service is contacted.</span></div>
        <div class="grid g-2">${DB.settings.gateways.map(g => `<div class="gw-card" data-gw="${g.id}">
          <div class="flex items-center gap-2 mb-3"><div class="gw-logo" style="background:${g.color}">${esc(g.name.split(' ')[0].slice(0, 5))}</div><div class="flex-1"><div class="fw-7">${esc(g.name)}</div><div class="xs muted">${esc(g.methods)}</div></div>${UI.badge(g.mode, g.mode === 'Live' ? 'green' : 'amber')} ${g.enabled ? UI.badge('Active') : UI.badge('Inactive')}</div>
          <div class="form-grid">
            ${UI.field({ name: 'merchantId', label: 'Merchant / Store ID', col: 6, value: g.merchantId })}
            ${UI.field({ name: 'mode', label: 'Environment', type: 'select', col: 6, value: g.mode, options: ['Sandbox', 'Live'] })}
            ${UI.field({ name: 'apiKey', label: 'API key (demo placeholder)', col: 6, value: g.apiKey })}
            ${UI.field({ name: 'secretKey', label: 'Secret key', type: 'password', col: 6, value: g.secretKey })}
            ${UI.field({ name: 'enabled', label: 'Status', type: 'switch', col: 6, value: g.enabled, text: 'Enable for checkout' })}
            <div class="col-6 flex items-end gap-1" style="justify-content:flex-end"><button class="btn btn-sm btn-outline" data-gtest="${g.id}"><i class="bi bi-broadcast"></i>Test</button><button class="btn btn-sm btn-primary" data-gsave="${g.id}"><i class="bi bi-check-lg"></i>Save</button></div>
          </div>
          <div class="xs muted mt-2" data-gres="${g.id}">IPN / callback URL: https://${esc(DB.settings.hotel.website)}/payment/${g.id}/ipn</div>
        </div>`).join('')}</div></div>`;
      $$('[data-gsave]', body).forEach(b => b.onclick = () => {
        const g = DB.settings.gateways.find(x => x.id === b.dataset.gsave); const card = b.closest('[data-gw]'); const v = UI.readForm(card);
        if (v.mode === 'Live' && g.mode !== 'Live') UI.toast('Live mode selected — in this demo all transactions remain simulated.', 'warning', 'Demo environment');
        Object.assign(g, v); Store.save(); App.log(`Gateway ${g.name} configuration updated.`, 'bi-plug'); UI.toast(`${g.name} settings saved.`); draw();
      });
      $$('[data-gtest]', body).forEach(b => b.onclick = () => {
        const g = DB.settings.gateways.find(x => x.id === b.dataset.gtest); const res = $(`[data-gres="${g.id}"]`, body);
        res.innerHTML = '<span class="c-blue"><i class="bi bi-arrow-repeat"></i> Connecting to ' + esc(g.name) + ' ' + g.mode.toLowerCase() + ' endpoint…</span>';
        setTimeout(() => {
          const v = UI.readForm(b.closest('[data-gw]'));
          if (!v.merchantId || !v.apiKey) { res.innerHTML = '<span class="c-red"><i class="bi bi-x-circle"></i> Authentication failed — merchant ID or API key missing (simulated).</span>'; UI.toast('Connection test failed (simulated).', 'error'); }
          else { res.innerHTML = `<span class="c-green"><i class="bi bi-check-circle"></i> Connected · ${g.mode} · latency ${Math.floor(Math.random() * 180 + 90)} ms (simulated response)</span>`; UI.toast(`${g.name} sandbox connection successful (simulated).`, 'success', 'Gateway test'); }
        }, 1100);
      });
    };
    draw();
  }

  App.register('payments', { title: 'Payments', sub: 'Collections & financial records', render });
})();
