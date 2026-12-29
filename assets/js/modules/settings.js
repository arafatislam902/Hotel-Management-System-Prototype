/* =====================================================================
   Settings & hotel configuration
   ===================================================================== */
(function () {
  'use strict';
  const SECTIONS = [
    ['profile', 'Hotel Profile', 'bi-buildings'], ['regional', 'Regional & Currency', 'bi-globe2'], ['policy', 'Check-in / Check-out', 'bi-clock'],
    ['tax', 'VAT & Service Charge', 'bi-percent'], ['invoice', 'Invoice Settings', 'bi-receipt'], ['booking', 'Booking Settings', 'bi-journal-bookmark'],
    ['categories', 'Room Categories & Rates', 'bi-tags'], ['gateways', 'Payment Gateways', 'bi-credit-card'], ['notifications', 'Notifications', 'bi-bell'],
    ['users', 'Users & Roles', 'bi-person-lock'], ['language', 'Language & Appearance', 'bi-translate'], ['backup', 'Backup & Restore', 'bi-cloud-arrow-down'], ['about', 'System Information', 'bi-info-circle']
  ];
  let sec = 'profile';

  function render(view, params) {
    if (params.s && SECTIONS.find(x => x[0] === params.s)) sec = params.s;
    view.innerHTML = `
      <div class="page-head"><div><h1>Settings</h1><div class="ph-sub">Hotel configuration, tax rules, documents, integrations and system preferences</div></div>
        <div class="ph-actions"><button class="btn btn-soft-danger" data-act="set-reset"><i class="bi bi-arrow-counterclockwise"></i>Reset Demo Data</button></div></div>
      <div class="settings-layout"><div class="card settings-nav">${SECTIONS.map(s => `<div class="sn-item ${s[0] === sec ? 'active' : ''}" data-sec="${s[0]}"><i class="bi ${s[2]}"></i>${s[1]}</div>`).join('')}</div><div id="setMain"></div></div>`;
    $$('[data-sec]', view).forEach(el => el.onclick = () => { sec = el.dataset.sec; $$('[data-sec]', view).forEach(x => x.classList.toggle('active', x === el)); history.replaceState(null, '', '#/settings?s=' + sec); draw(); });
    const main = $('#setMain', view);
    const panel = (title, sub, body, save = true) => `<div class="card"><div class="card-h"><div><h3>${esc(title)}</h3><div class="ch-sub">${sub}</div></div>${save ? '<button class="btn btn-primary btn-sm" id="setSave"><i class="bi bi-check-lg"></i>Save Changes</button>' : ''}</div><div class="card-b">${body}</div></div>`;
    const S = DB.settings, H = S.hotel;
    const saved = (msg) => { Store.save(); App.log('Settings updated: ' + msg, 'bi-gear'); UI.toast(msg + ' saved successfully.', 'success', 'Settings saved'); };
    const onSave = fn => { const b = $('#setSave', main); if (b) b.onclick = fn; };

    function draw() {
      if (sec === 'profile') {
        main.innerHTML = panel('Hotel Profile', 'Appears on invoices, receipts, confirmations and the application header', `
          <div class="flex gap-3 items-center mb-3 wrap"><div class="doc-logo" style="width:84px;height:84px;font-size:38px;border-radius:18px" id="logoPrev">${H.logo ? `<img src="${H.logo}">` : '<i class="bi bi-buildings"></i>'}</div>
            <div><div class="fw-7">Hotel logo</div><div class="small muted mb-1">PNG or JPG, square, max 400 KB. Used on all printed documents.</div><div class="flex gap-1"><label class="btn btn-outline btn-sm"><i class="bi bi-upload"></i>Upload logo<input type="file" accept="image/*" id="logoFile" hidden></label>${H.logo ? '<button class="btn btn-ghost btn-sm" id="logoRm">Remove</button>' : ''}</div></div></div>
          ${UI.form([
            { name: 'name', label: 'Hotel name', col: 8, value: H.name, required: true }, { name: 'shortName', label: 'Short name', col: 4, value: H.shortName },
            { name: 'tagline', label: 'Tagline', col: 8, value: H.tagline }, { name: 'stars', label: 'Star rating', type: 'select', col: 4, value: H.stars, options: [3, 4, 5] },
            { name: 'address', label: 'Address', col: 8, value: H.address }, { name: 'city', label: 'City', type: 'select', col: 4, value: H.city, options: ["Cox's Bazar", 'Dhaka', 'Chattogram', 'Sylhet', 'Rajshahi', 'Khulna', 'Barishal', 'Rangpur', 'Mymensingh', 'Sreemangal', 'Bandarban', 'Kuakata'] },
            { name: 'postcode', label: 'Post code', col: 4, value: H.postcode }, { name: 'country', label: 'Country', col: 4, value: H.country, readonly: true }, { name: 'phone', label: 'Contact number', col: 4, value: H.phone },
            { name: 'phone2', label: 'Alternate phone', col: 4, value: H.phone2 }, { name: 'email', label: 'Email', type: 'email', col: 4, value: H.email }, { name: 'website', label: 'Website', col: 4, value: H.website },
            { section: 'Legal & tax registration', icon: 'bi-bank' },
            { name: 'bin', label: 'BIN (VAT registration)', col: 4, value: H.bin, hint: 'Business Identification Number — NBR' }, { name: 'tradeLicense', label: 'Trade licence number', col: 4, value: H.tradeLicense }, { name: 'tin', label: 'e-TIN', col: 4, value: H.tin }
          ])}`);
        $('#logoFile', main).onchange = e => { const f = e.target.files[0]; if (!f) return; if (f.size > 400 * 1024) return UI.toast('Please choose an image under 400 KB.', 'error'); const rd = new FileReader(); rd.onload = () => { H.logo = rd.result; Store.save(); draw(); UI.toast('Logo updated — it now appears on all printed documents.'); }; rd.readAsDataURL(f); };
        const rm = $('#logoRm', main); if (rm) rm.onclick = () => { H.logo = ''; Store.save(); draw(); };
        onSave(() => { const f = $('form', main); if (!UI.validate(f)) return; Object.assign(H, UI.readForm(f)); H.stars = Number(H.stars); App.buildSidebar(); saved('Hotel profile'); });
      }
      else if (sec === 'regional') {
        main.innerHTML = panel('Regional & Currency', 'Localisation for Bangladesh operations', UI.form([
          { name: 'currency', label: 'Default currency', type: 'select', col: 4, value: S.currency, options: [{ value: 'BDT', label: 'BDT — Bangladeshi Taka (৳)' }, { value: 'USD', label: 'USD — US Dollar ($) · display only' }] },
          { name: 'currencySymbol', label: 'Currency symbol', col: 2, value: S.currencySymbol, readonly: true },
          { name: 'timezone', label: 'Timezone', type: 'select', col: 6, value: S.timezone, options: [{ value: 'Asia/Dhaka', label: '(GMT+06:00) Asia/Dhaka' }] },
          { name: 'dateFormat', label: 'Date format', type: 'select', col: 4, value: S.dateFormat, options: ['DD-MM-YYYY'] },
          { name: 'timeFormat', label: 'Time format', type: 'select', col: 4, value: S.timeFormat, options: ['12-hour'] },
          { name: 'country', label: 'Country', col: 4, value: S.country, readonly: true },
          `<div class="col-12"><div class="alert alert-teal small"><i class="bi bi-info-circle"></i><span>Preview: ${fmt.dt(DU.now())} · ${fmt.money(1234567)} (lakh/crore grouping) · ${fmt.moneyShort(23500000)} · Phone format +8801XXXXXXXXX</span></div></div>`
        ]));
        onSave(() => { const v = UI.readForm($('form', main)); S.currency = v.currency; S.timezone = v.timezone; saved('Regional settings'); });
      }
      else if (sec === 'policy') {
        main.innerHTML = panel('Check-in / Check-out Policy', 'Standard times and early/late fees', UI.form([
          { name: 'checkInTime', label: 'Standard check-in time', type: 'time', col: 3, value: S.checkInTime }, { name: 'checkOutTime', label: 'Standard check-out time', type: 'time', col: 3, value: S.checkOutTime },
          { name: 'earlyCheckInFee', label: 'Early check-in fee (% of night rate)', type: 'number', col: 3, value: S.earlyCheckInFee, min: 0, max: 100 }, { name: 'lateCheckOutFee', label: 'Late check-out fee (% of night rate)', type: 'number', col: 3, value: S.lateCheckOutFee, min: 0, max: 100 },
          `<div class="col-12"><div class="alert alert-info small"><i class="bi bi-clock-history"></i><span>Check-in from <b>${fmt.time(S.checkInTime)}</b>, check-out by <b>${fmt.time(S.checkOutTime)}</b>. These appear on confirmations, registration cards and invoices.</span></div></div>`
        ]));
        onSave(() => { const v = UI.readForm($('form', main)); Object.assign(S, v); saved('Check-in / check-out policy'); });
      }
      else if (sec === 'tax') {
        const ex = () => { const v = UI.readForm($('form', main)); const base = 10000; const sc = Math.round(base * (v.serviceChargeRate || 0) / 100), sd = Math.round(base * (v.sdRate || 0) / 100), vat = Math.round((base + sc + sd) * (v.vatRate || 0) / 100); $('#taxEx', main).innerHTML = `<table class="sum-table"><tr><td>Room charge</td><td>${fmt.money(base)}</td></tr><tr><td>Service charge (${v.serviceChargeRate || 0}%)</td><td>${fmt.money(sc)}</td></tr><tr><td>Supplementary duty (${v.sdRate || 0}%)</td><td>${fmt.money(sd)}</td></tr><tr><td>VAT (${v.vatRate || 0}%) on net + SC + SD</td><td>${fmt.money(vat)}</td></tr><tr class="total"><td>Guest pays</td><td>${fmt.money(base + sc + sd + vat)}</td></tr></table>`; };
        main.innerHTML = panel('VAT, Supplementary Duty & Service Charge', 'Applied automatically to every folio, invoice and booking quote', `<div class="grid g-2" style="gap:24px"><div>${UI.form([
          { name: 'vatRate', label: 'VAT rate (%)', type: 'number', col: 6, value: S.vatRate, min: 0, max: 50, step: 0.5, hint: 'Hotel & restaurant services — standard 15%' },
          { name: 'serviceChargeRate', label: 'Service charge (%)', type: 'number', col: 6, value: S.serviceChargeRate, min: 0, max: 30, step: 0.5 },
          { name: 'sdRate', label: 'Supplementary duty (%)', type: 'number', col: 6, value: S.sdRate, min: 0, max: 50, step: 0.5, hint: 'Leave 0 if not applicable' },
          { name: 'vatRegNo', label: 'VAT registration (BIN)', col: 6, value: S.vatRegNo },
          { name: 'vatInclusive', label: 'Tax display', type: 'switch', col: 12, value: S.vatInclusive, text: 'Show room rates inclusive of VAT on public channels (display only)' }
        ])}</div><div><div class="lbl mb-2">Live example on ৳10,000</div><div class="card"><div class="card-b" id="taxEx"></div></div></div></div>`);
        $$('input', main).forEach(i => i.addEventListener('input', ex)); ex();
        onSave(() => { const v = UI.readForm($('form', main)); S.vatRate = +v.vatRate || 0; S.serviceChargeRate = +v.serviceChargeRate || 0; S.sdRate = +v.sdRate || 0; S.vatRegNo = v.vatRegNo; S.vatInclusive = v.vatInclusive; saved('Tax configuration'); });
      }
      else if (sec === 'invoice') {
        const I = S.invoice;
        main.innerHTML = panel('Invoice & Document Settings', 'Numbering, footer text and terms printed on documents', UI.form([
          { name: 'bookingPrefix', label: 'Booking ID prefix', col: 4, value: I.bookingPrefix }, { name: 'invoicePrefix', label: 'Invoice prefix', col: 4, value: I.invoicePrefix }, { name: 'receiptPrefix', label: 'Money receipt prefix', col: 4, value: I.receiptPrefix },
          { name: 'footer', label: 'Invoice footer message', type: 'textarea', col: 12, rows: 2, value: I.footer },
          { name: 'terms', label: 'Booking terms & conditions', type: 'textarea', col: 12, rows: 3, value: I.terms },
          { name: 'showBin', label: 'Show BIN & trade licence', type: 'switch', col: 6, value: I.showBin, text: 'Print on all documents' },
          { name: 'showSignature', label: 'Signature block', type: 'switch', col: 6, value: I.showSignature, text: 'Print guest / cashier / authorised signatory lines' },
          `<div class="col-12 flex gap-2"><button class="btn btn-outline btn-sm" id="pvInv"><i class="bi bi-eye"></i>Preview invoice</button><button class="btn btn-outline btn-sm" id="pvRc"><i class="bi bi-eye"></i>Preview money receipt</button></div>`
        ]));
        $('#pvInv', main).onclick = () => { const b = DB.bookings.filter(x => x.status === 'Checked-out').pop(); b && Docs.invoice(b); };
        $('#pvRc', main).onclick = () => { const p = DB.payments.filter(x => x.status === 'Success' && x.type !== 'Refund').pop(); p && Docs.receipt(p); };
        onSave(() => { Object.assign(I, UI.readForm($('form', main))); saved('Invoice settings'); });
      }
      else if (sec === 'booking') {
        const B = S.booking;
        main.innerHTML = panel('Booking Settings', 'Reservation rules applied across all channels', UI.form([
          { name: 'minAdvancePercent', label: 'Minimum advance (%)', type: 'number', col: 4, value: B.minAdvancePercent, min: 0, max: 100 },
          { name: 'holdHours', label: 'Unpaid hold period (hours)', type: 'number', col: 4, value: B.holdHours, min: 0 },
          { name: 'defaultSource', label: 'Default booking source', type: 'select', col: 4, value: B.defaultSource, options: C.SOURCES },
          { name: 'cancellationHours', label: 'Free cancellation until (hours before arrival)', type: 'number', col: 6, value: B.cancellationHours, min: 0 },
          { name: 'cancellationFeeNights', label: 'Late cancellation fee (nights)', type: 'number', col: 6, value: B.cancellationFeeNights, min: 0 },
          { name: 'autoConfirm', label: 'Auto-confirm', type: 'switch', col: 6, value: B.autoConfirm, text: 'New bookings are Confirmed immediately (otherwise Pending)' },
          { name: 'allowOverbooking', label: 'Overbooking', type: 'switch', col: 6, value: B.allowOverbooking, text: 'Allow overbooking (not recommended — overlap prevention stays on in demo)' }
        ]));
        onSave(() => { const v = UI.readForm($('form', main)); Object.assign(B, v); saved('Booking settings'); });
      }
      else if (sec === 'categories') {
        main.innerHTML = `<div class="card"><div class="card-h"><div><h3>Room Categories &amp; Rack Rates</h3><div class="ch-sub">Base prices per category — apply to all rooms of a category in one click</div></div></div><div class="table-wrap"><table class="dt"><thead><tr><th>Category</th><th class="num">Rooms</th><th>Bed</th><th class="num">Max occ.</th><th class="num">Base rate</th><th class="num">Extra person</th><th class="num">Extra bed</th><th></th></tr></thead><tbody>${DB.categories.map(c => `<tr><td><div class="flex items-center gap-2"><span class="li-ic" style="width:30px;height:30px;background:${c.grad};color:#fff"><i class="bi ${c.icon}"></i></span><b>${esc(c.name)}</b></div></td><td class="num">${DB.rooms.filter(r => r.category === c.name).length}</td><td>${esc(c.bed)}</td><td class="num">${c.maxOcc}</td><td class="num strong">${fmt.money(c.basePrice)}</td><td class="num">${fmt.money(c.extraPerson)}</td><td class="num">${fmt.money(c.extraBed)}</td><td class="text-right"><button class="act" data-cat="${c.id}" title="Edit"><i class="bi bi-pencil"></i></button></td></tr>`).join('')}</tbody></table></div></div>`;
        $$('[data-cat]', main).forEach(b => b.onclick = async () => {
          const c = DB.categories.find(x => x.id === b.dataset.cat);
          const v = await UI.prompt({ title: 'Edit ' + c.name, icon: 'bi-tags', size: 'lg', fields: [
            { name: 'basePrice', label: 'Base rate / night (৳)', type: 'number', col: 4, value: c.basePrice, required: true }, { name: 'extraPerson', label: 'Extra person (৳)', type: 'number', col: 4, value: c.extraPerson }, { name: 'extraBed', label: 'Extra bed (৳)', type: 'number', col: 4, value: c.extraBed },
            { name: 'maxOcc', label: 'Max occupancy', type: 'number', col: 4, value: c.maxOcc }, { name: 'bed', label: 'Default bed', type: 'select', col: 4, value: c.bed, options: C.BED_TYPES }, { name: 'size', label: 'Size (sq ft)', type: 'number', col: 4, value: c.size },
            { name: 'description', label: 'Description', type: 'textarea', col: 12, value: c.description },
            { name: 'apply', label: 'Apply new rates to all rooms in this category (sea-view rooms keep +10% premium)', type: 'checkbox', col: 12, value: true }
          ] });
          if (!v) return;
          Object.assign(c, { basePrice: v.basePrice, extraPerson: v.extraPerson, extraBed: v.extraBed, maxOcc: v.maxOcc, bed: v.bed, size: v.size, description: v.description });
          if (v.apply) DB.rooms.filter(r => r.category === c.name).forEach(r => { r.basePrice = Math.round(c.basePrice * (r.wing === 'Sea View Wing' ? 1.1 : 1) / 100) * 100; r.extraPersonCharge = c.extraPerson; r.extraBedCharge = c.extraBed; r.maxOcc = c.maxOcc; });
          saved(c.name + ' rates'); draw();
        });
      }
      else if (sec === 'gateways') {
        main.innerHTML = panel('Payment Gateway Settings', 'Bangladesh payment integrations <span class="demo-label">Demo / Sandbox</span>', `<div class="alert alert-warn small mb-3"><i class="bi bi-shield-exclamation"></i><span>This prototype simulates gateway responses. Keys shown are placeholders — no real transactions are processed.</span></div>
          <div class="grid g-2">${S.gateways.map(g => `<div class="gw-card"><div class="flex items-center gap-2 mb-2"><div class="gw-logo" style="background:${g.color}">${esc(g.name.split(' ')[0].slice(0, 5))}</div><div class="flex-1"><div class="fw-7">${esc(g.name)}</div><div class="xs muted">${esc(g.methods)}</div></div><label class="switch"><input type="checkbox" data-gwen="${g.id}" ${g.enabled ? 'checked' : ''}><span class="sw"></span></label></div>
            <div class="kv" style="grid-template-columns:110px 1fr"><div class="k">Merchant ID</div><div class="v mono">${esc(g.merchantId)}</div><div class="k">API key</div><div class="v mono">${esc(g.apiKey.slice(0, 10))}••••</div><div class="k">Mode</div><div class="v">${UI.badge(g.mode)}</div></div></div>`).join('')}</div>
          <div class="mt-3"><button class="btn btn-outline" data-nav="payments?tab=gateways"><i class="bi bi-sliders"></i>Open full gateway configuration</button></div>`, false);
        $$('[data-gwen]', main).forEach(cb => cb.onchange = () => { const g = S.gateways.find(x => x.id === cb.dataset.gwen); g.enabled = cb.checked; saved(g.name + (cb.checked ? ' enabled' : ' disabled')); });
      }
      else if (sec === 'notifications') {
        const N = S.notifications;
        main.innerHTML = panel('Notification Settings', 'In-app alerts and guest communication (SMS / email simulated)', UI.form([
          { section: 'Staff alerts', icon: 'bi-bell' },
          { name: 'newBooking', label: 'New booking', type: 'switch', col: 4, value: N.newBooking, text: 'Alert on every new reservation' }, { name: 'checkIn', label: 'Check-in', type: 'switch', col: 4, value: N.checkIn, text: 'Alert when a guest checks in' }, { name: 'checkOut', label: 'Check-out', type: 'switch', col: 4, value: N.checkOut, text: 'Alert & notify housekeeping' },
          { name: 'payment', label: 'Large payments', type: 'switch', col: 4, value: N.payment, text: 'Payments ≥ ৳20,000' }, { name: 'lowStock', label: 'Low stock', type: 'switch', col: 4, value: N.lowStock, text: 'Inventory below reorder level' }, { name: 'maintenance', label: 'Maintenance', type: 'switch', col: 4, value: N.maintenance, text: 'Critical / high priority issues' },
          { section: 'Guest communication', icon: 'bi-chat-dots' },
          { name: 'sms', label: 'SMS gateway', type: 'switch', col: 6, value: N.sms, text: 'Send booking confirmation SMS (demo)' }, { name: 'email', label: 'Email', type: 'switch', col: 6, value: N.email, text: 'Send confirmation & invoice emails (demo)' },
          { name: 'tpl', label: 'Confirmation SMS template', type: 'textarea', col: 12, rows: 2, value: N.tpl || 'Dear {guest}, your booking {booking_id} at Grand Horizon, Cox\'s Bazar is confirmed for {checkin}. Total: {amount}. Call +880 1844-210210.' },
          `<div class="col-12"><button class="btn btn-outline btn-sm" id="testSms"><i class="bi bi-send"></i>Send test SMS</button></div>`
        ]));
        $('#testSms', main).onclick = () => UI.toast('Test SMS delivered to +880 1844-210210 (simulated).', 'info', 'SMS gateway');
        onSave(() => { Object.assign(N, UI.readForm($('form', main))); saved('Notification settings'); });
      }
      else if (sec === 'users') {
        main.innerHTML = panel('Users & Roles', 'System users mapped to employees and roles', `<div class="flex justify-between items-center mb-2 wrap gap-2"><div class="small muted">${DB.employees.length} users · ${DB.roles.length} roles</div><button class="btn btn-outline btn-sm" data-nav="staff?tab=roles"><i class="bi bi-shield-lock"></i>Manage permissions matrix</button></div>
          <div class="grid g-3 mb-3" style="gap:10px">${DB.roles.map(r => `<div class="mini-stat"><div class="flex justify-between"><b>${esc(r.name)}</b><span class="chip">${DB.employees.filter(e => e.role === r.name).length} users</span></div><div class="xs muted mt-1">${esc(r.description)}</div></div>`).join('')}</div>
          <div class="table-wrap"><table class="dt compact"><thead><tr><th>User</th><th>Username</th><th>Department</th><th>Role</th><th>Status</th><th>Last login</th></tr></thead><tbody>${DB.employees.map((e, i) => `<tr><td>${UI.person(e.name, esc(e.designation))}</td><td class="mono">${e.email.split('@')[0]}</td><td>${esc(e.department)}</td><td><select class="select" data-role="${e.id}" style="height:32px">${UI.options(C.ROLES, e.role)}</select></td><td>${UI.badge(e.status)}</td><td class="small muted">${i < 8 ? fmt.dt(DU.add(DU.today(), -(i % 3)) + 'T' + String(8 + i).padStart(2, '0') + ':1' + i) : 'Never'}</td></tr>`).join('')}</tbody></table></div>`, false);
        $$('[data-role]', main).forEach(s => s.onchange = () => { const e = find('employees', s.dataset.role); e.role = s.value; DB.roles.forEach(r => r.users = DB.employees.filter(x => x.role === r.name).length); saved(e.name + ' role → ' + s.value); });
      }
      else if (sec === 'language') {
        main.innerHTML = panel('Language & Appearance', 'Interface language, theme and demo behaviour', `<div class="grid g-2">
          <div><div class="lbl mb-2">Interface language</div><div class="grid g-2" style="gap:10px">${[['en', 'English', 'Default'], ['bn', 'বাংলা (Bangla)', 'Menus & key labels']].map(l => `<div class="sel-card ${S.language === l[0] ? 'selected' : ''}" data-lang="${l[0]}"><div class="fw-7">${l[1]}</div><div class="xs muted">${l[2]}</div></div>`).join('')}</div></div>
          <div><div class="lbl mb-2">Theme</div><div class="grid g-2" style="gap:10px">${[['light', 'Light', 'bi-sun'], ['dark', 'Dark', 'bi-moon-stars']].map(l => `<div class="sel-card ${S.theme === l[0] ? 'selected' : ''}" data-theme-opt="${l[0]}"><i class="bi ${l[2]} c-teal"></i> <b>${l[1]}</b></div>`).join('')}</div></div></div>
          <hr><label class="switch"><input type="checkbox" id="autoRoll" ${S.autoRoll ? 'checked' : ''}><span class="sw"></span><span><b>Keep demo timeline current</b> — automatically moves all demo dates forward each day so arrivals, departures and in-house guests always look live.</span></label>`, false);
        $$('[data-lang]', main).forEach(c => c.onclick = () => { S.language = c.dataset.lang; Store.save(); App.applyLang(); App.buildSidebar(); App.refresh(); UI.toast(S.language === 'bn' ? 'বাংলা ভাষা চালু হয়েছে।' : 'English enabled.', 'info'); });
        $$('[data-theme-opt]', main).forEach(c => c.onclick = () => { S.theme = c.dataset.themeOpt; Store.save(); App.applyTheme(); App.refresh(); });
        $('#autoRoll', main).onchange = e => { S.autoRoll = e.target.checked; saved('Demo timeline preference'); };
      }
      else if (sec === 'backup') {
        const size = (JSON.stringify(DB).length / 1024).toFixed(0);
        main.innerHTML = panel('Backup & Restore', 'Export, import or reset the demo database (stored in this browser)', `
          <div class="mini-stats mb-3"><div class="mini-stat"><div class="l">Database size</div><div class="v">${size} KB</div></div><div class="mini-stat"><div class="l">Bookings</div><div class="v">${fmt.num(DB.bookings.length)}</div></div><div class="mini-stat"><div class="l">Guests</div><div class="v">${fmt.num(DB.guests.length)}</div></div><div class="mini-stat"><div class="l">Transactions</div><div class="v">${fmt.num(DB.payments.length)}</div></div><div class="mini-stat"><div class="l">Last backup</div><div class="v" style="font-size:14px">${S.lastBackup ? fmt.dt(S.lastBackup) : 'Never'}</div></div></div>
          <div class="grid g-3">
            <div class="gw-card"><div class="li-ic tone-teal mb-2"><i class="bi bi-cloud-arrow-down"></i></div><div class="fw-7">Download backup</div><div class="small muted mb-2">Export the complete database as a JSON file.</div><button class="btn btn-teal btn-sm" id="bkExport"><i class="bi bi-download"></i>Export backup</button></div>
            <div class="gw-card"><div class="li-ic tone-blue mb-2"><i class="bi bi-cloud-arrow-up"></i></div><div class="fw-7">Restore from file</div><div class="small muted mb-2">Import a previously exported backup file.</div><label class="btn btn-outline btn-sm"><i class="bi bi-upload"></i>Choose file<input type="file" accept=".json,application/json" id="bkImport" hidden></label></div>
            <div class="gw-card"><div class="li-ic tone-red mb-2"><i class="bi bi-arrow-counterclockwise"></i></div><div class="fw-7">Reset demo data</div><div class="small muted mb-2">Restore the original sample dataset dated around today.</div><button class="btn btn-soft-danger btn-sm" data-act="set-reset"><i class="bi bi-arrow-counterclockwise"></i>Reset Demo</button></div>
          </div>
          <div class="alert alert-info small mt-3"><i class="bi bi-calendar-check"></i><span>Automatic cloud backup schedule: daily at 3:00 AM (Asia/Dhaka) <span class="demo-label">Demo</span></span></div>`, false);
        $('#bkExport', main).onclick = () => { S.lastBackup = DU.now(); Store.persist(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(DB, null, 1)], { type: 'application/json' })); a.download = `grand-horizon-backup_${DU.today()}.json`; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 200); UI.toast('Backup file downloaded.', 'success', 'Backup complete'); draw(); };
        $('#bkImport', main).onchange = e => {
          const f = e.target.files[0]; if (!f) return; const rd = new FileReader();
          rd.onload = async () => {
            let data; try { data = JSON.parse(rd.result); } catch (err) { return UI.toast('The selected file is not a valid backup.', 'error', 'Restore failed'); }
            if (!data || !data.meta || !Array.isArray(data.bookings) || !Array.isArray(data.rooms)) return UI.toast('The selected file is not a Grand Horizon backup.', 'error', 'Restore failed');
            if (!(await UI.confirm({ title: 'Restore backup', heading: 'Replace current data with this backup?', message: `${data.bookings.length} bookings and ${data.guests.length} guests will be restored.`, confirmText: 'Restore', danger: true }))) return;
            window.DB = data; Store.persist(); App.applyTheme(); App.applyLang(); App.buildSidebar(); UI.toast('Backup restored successfully.', 'success', 'Restore complete'); App.go('dashboard');
          };
          rd.readAsText(f);
        };
      }
      else if (sec === 'about') {
        main.innerHTML = panel('System Information', 'Grand Horizon HMS — Enterprise Edition', `<div class="kv">
          <div class="k">Product</div><div class="v">Grand Horizon Hotel Management System</div><div class="k">Edition</div><div class="v">Enterprise · v4.2 (demo build)</div>
          <div class="k">Property</div><div class="v">${esc(H.name)}, ${esc(H.city)}</div><div class="k">Licence</div><div class="v">120 rooms · unlimited users <span class="demo-label">Demo</span></div>
          <div class="k">Data storage</div><div class="v">Browser local storage (offline-capable prototype)</div><div class="k">Timezone</div><div class="v">Asia/Dhaka (GMT+6)</div>
          <div class="k">Modules</div><div class="v">${Object.keys(App.modules).length} active modules</div><div class="k">Support</div><div class="v">support@grandhorizon-demo.com.bd · +880 1844-210210</div></div>`, false);
      }
    }
    draw();
  }

  App.register('settings', { title: 'Settings', sub: 'Hotel configuration', render });
  App.on('set-reset', () => App.resetDemo());
})();
