/* =====================================================================
   Grand Horizon HMS — Core application framework
   Store · utilities · UI kit · router · layout · i18n · search
   ===================================================================== */
(function () {
  'use strict';
  const STORE_KEY = 'gh_hms_state_v4';

  /* ================= Store ================= */
  const Store = {
    load() {
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (raw) { const s = JSON.parse(raw); if (s && s.meta && s.meta.version === 4) return s; }
      } catch (e) { /* ignore corrupt storage */ }
      return null;
    },
    init() {
      let s = Store.load();
      if (!s) { s = HMSData.generate(DU.today()); window.DB = s; Store.persist(); }
      window.DB = s;
      Store.roll();
    },
    _t: null,
    save() { clearTimeout(Store._t); Store._t = setTimeout(Store.persist, 120); App.updateChrome(); },
    persist() {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(window.DB)); }
      catch (e) { UI.toast('Browser storage is full. Some changes may not be kept after refresh.', 'warning', 'Storage'); }
    },
    reset() {
      localStorage.removeItem(STORE_KEY);
      window.DB = HMSData.generate(DU.today());
      Store.persist();
    },
    /* keep the demo timeline current: shift every date by the days elapsed since last visit */
    roll() {
      const T = DU.today();
      const S = window.DB;
      if (!S.settings.autoRoll || !S.meta.lastRoll || S.meta.lastRoll === T) { S.meta.lastRoll = S.meta.lastRoll || T; return; }
      const d = DU.diff(S.meta.lastRoll, T);
      if (d <= 0) return;
      const sh = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) ? DU.add(v.slice(0, 10), d) + v.slice(10) : v;
      const shiftObj = (o, keys) => keys.forEach(k => { if (o[k]) o[k] = sh(o[k]); });
      S.bookings.forEach(b => { shiftObj(b, ['bookingDate', 'createdAt', 'checkIn', 'checkOut', 'checkedInAt', 'checkedOutAt', 'cancelledAt']); (b.charges || []).forEach(c => shiftObj(c, ['date'])); });
      S.payments.forEach(p => shiftObj(p, ['date']));
      S.orders.forEach(o => shiftObj(o, ['date']));
      S.hkTasks.forEach(t => shiftObj(t, ['createdAt', 'startedAt', 'completedAt', 'inspectedAt']));
      S.maintenance.forEach(m => shiftObj(m, ['reportedAt', 'dueDate', 'completedAt']));
      S.discounts.forEach(x => shiftObj(x, ['startDate', 'endDate']));
      S.stockMoves.forEach(x => shiftObj(x, ['date']));
      S.purchases.forEach(x => shiftObj(x, ['date', 'expectedDate']));
      S.notifications.forEach(x => shiftObj(x, ['time']));
      S.activity.forEach(x => shiftObj(x, ['time']));
      S.guests.forEach(x => shiftObj(x, ['createdAt']));
      S.meta.liveStart = sh(S.meta.liveStart || DU.add(T, -30));
      S.revenueArchive = HMSData.archive(S.meta.liveStart);
      S.meta.lastRoll = T;
      Store.persist();
    }
  };

  /* ================= Utilities ================= */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const fmt = {
    money(n, dec) { n = Number(n) || 0; const neg = n < 0; const s = (dec ? nf2 : nf).format(Math.abs(Math.round(dec ? n * 100 : n) / (dec ? 100 : 1))); return (neg ? '-' : '') + '৳ ' + s; },
    moneyShort(n) {
      n = Number(n) || 0; const a = Math.abs(n), sg = n < 0 ? '-' : '';
      if (a >= 1e7) return sg + '৳ ' + (a / 1e7).toFixed(2) + ' Cr';
      if (a >= 1e5) return sg + '৳ ' + (a / 1e5).toFixed(2) + ' L';
      if (a >= 1e3) return sg + '৳ ' + (a / 1e3).toFixed(1) + 'K';
      return sg + '৳ ' + nf.format(a);
    },
    num(n) { return nf.format(Number(n) || 0); },
    pct(n, d = 1) { return (Number(n) || 0).toFixed(d) + '%'; },
    date(s) { if (!s) return '—'; const [y, m, d] = s.slice(0, 10).split('-'); return `${d}-${m}-${y}`; },
    dateLong(s) { if (!s) return '—'; const [y, m, d] = s.slice(0, 10).split('-'); return `${d} ${MONTHS[+m - 1]} ${y}`; },
    dateShort(s) { if (!s) return '—'; const [, m, d] = s.slice(0, 10).split('-'); return `${d} ${MONTHS[+m - 1]}`; },
    day(s) { return DAYS[DU.dow(s)]; },
    month(ym) { const [y, m] = ym.split('-'); return `${MONTHS[+m - 1]} ${y}`; },
    monthShort(ym) { const [y, m] = ym.split('-'); return `${MONTHS[+m - 1]} '${y.slice(2)}`; },
    time(t) { if (!t) return '—'; let [h, m] = t.slice(0, 5).split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${h}:${String(m).padStart(2, '0')} ${ap}`; },
    dt(s) { if (!s) return '—'; return fmt.date(s) + (s.length > 10 ? ', ' + fmt.time(s.slice(11, 16)) : ''); },
    rel(s) {
      if (!s) return '';
      const now = DU.now(); const dd = DU.diff(s.slice(0, 10), now.slice(0, 10));
      if (dd === 0) {
        const mins = (Number(now.slice(11, 13)) * 60 + Number(now.slice(14, 16))) - (Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16) || 0));
        if (s.length <= 10) return 'Today';
        if (mins < 1) return 'Just now'; if (mins < 60) return mins + ' min ago'; return Math.floor(mins / 60) + ' hr ago';
      }
      if (dd === 1) return 'Yesterday'; if (dd > 1) return dd + ' days ago';
      if (dd === -1) return 'Tomorrow'; return 'In ' + (-dd) + ' days';
    },
    words(n) { // amount in words (Bangladeshi system)
      n = Math.round(Math.abs(Number(n) || 0));
      if (n === 0) return 'Zero Taka Only';
      const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
      const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
      const two = x => x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : '');
      const three = x => (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : '');
      const parts = []; const cr = Math.floor(n / 1e7); n %= 1e7; const lk = Math.floor(n / 1e5); n %= 1e5; const th = Math.floor(n / 1e3); n %= 1e3;
      if (cr) parts.push(three(cr) + ' Crore'); if (lk) parts.push(two(lk) + ' Lakh'); if (th) parts.push(two(th) + ' Thousand'); if (n) parts.push(three(n));
      return parts.join(' ') + ' Taka Only';
    }
  };
  const Seq = { next(key, start = 0) { const s = DB.meta.seq; s[key] = (s[key] == null ? start : s[key]) + 1; return s[key]; } };
  const pad = (n, l) => String(n).padStart(l, '0');
  const find = (coll, id) => (DB[coll] || []).find(x => x.id === id);
  const sum = (arr, f) => arr.reduce((s, x) => s + (typeof f === 'function' ? f(x) : (f ? x[f] : x)) * 1, 0);
  const groupBy = (arr, f) => arr.reduce((m, x) => { const k = typeof f === 'function' ? f(x) : x[f]; (m[k] = m[k] || []).push(x); return m; }, {});
  const initials = n => String(n || '?').replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.|Chef)\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const AV_COLORS = ['#0f9e99', '#2563eb', '#7c3aed', '#db2777', '#ea7a12', '#0891b2', '#16a34a', '#a8822f', '#4338ca', '#be123c', '#0b3b66'];
  const avColor = n => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AV_COLORS[h % AV_COLORS.length]; };
  const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const stripHtml = s => String(s == null ? '' : s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

  Object.assign(window, { esc, fmt, Seq, pad, find, sum, groupBy, initials, avColor, debounce, $, $$, stripHtml, Store });

  /* ================= i18n ================= */
  const BN = {
    'Dashboard': 'ড্যাশবোর্ড', 'Front Desk': 'ফ্রন্ট ডেস্ক', 'Reservations': 'রিজার্ভেশন', 'Reservation Calendar': 'রিজার্ভেশন ক্যালেন্ডার', 'Check-in': 'চেক-ইন', 'Check-out': 'চেক-আউট',
    'Rooms': 'রুম', 'Floors': 'ফ্লোর', 'Housekeeping': 'হাউসকিপিং', 'Maintenance': 'রক্ষণাবেক্ষণ', 'Guests (CRM)': 'অতিথি (CRM)', 'Extra Services': 'অতিরিক্ত সেবা',
    'Restaurant & F&B': 'রেস্টুরেন্ট', 'Discounts & Promos': 'ডিসকাউন্ট ও অফার', 'Payments': 'পেমেন্ট', 'Invoices & Billing': 'ইনভয়েস ও বিলিং', 'Reports & Analytics': 'রিপোর্ট ও বিশ্লেষণ',
    'Inventory': 'ইনভেন্টরি', 'Suppliers & Purchases': 'সরবরাহকারী ও ক্রয়', 'Staff & Roles': 'কর্মী ও ভূমিকা', 'Settings': 'সেটিংস',
    'Main': 'প্রধান', 'Operations': 'অপারেশন', 'Guests & Services': 'অতিথি ও সেবা', 'Finance': 'অর্থ', 'Back Office': 'ব্যাক অফিস',
    'Total Rooms': 'মোট রুম', 'Available Rooms': 'খালি রুম', 'Occupied Rooms': 'ভর্তি রুম', 'Reserved Rooms': 'সংরক্ষিত রুম', 'Dirty Rooms': 'অপরিষ্কার রুম', 'Maintenance Rooms': 'রক্ষণাবেক্ষণে রুম',
    "Today's Check-ins": 'আজকের চেক-ইন', "Today's Check-outs": 'আজকের চেক-আউট', 'Total Revenue': 'মোট আয়', "Today's Collection": 'আজকের আদায়', 'Pending Payments': 'বকেয়া পেমেন্ট',
    'Monthly Revenue': 'মাসিক আয়', 'Occupancy Rate': 'অকুপেন্সি হার', 'Average Daily Rate (ADR)': 'গড় দৈনিক রেট (ADR)', 'RevPAR': 'RevPAR',
    'New Booking': 'নতুন বুকিং', 'Walk-in': 'ওয়াক-ইন', 'Search guests, bookings, rooms...': 'অতিথি, বুকিং, রুম খুঁজুন...', 'Good morning': 'শুভ সকাল', 'Good afternoon': 'শুভ অপরাহ্ন', 'Good evening': 'শুভ সন্ধ্যা',
    'Quick Actions': 'দ্রুত কাজ', 'Recent Bookings': 'সাম্প্রতিক বুকিং', 'Upcoming Check-ins': 'আসন্ন চেক-ইন', 'Upcoming Check-outs': 'আসন্ন চেক-আউট', 'Recent Transactions': 'সাম্প্রতিক লেনদেন', 'Room Status Overview': 'রুম স্ট্যাটাস',
    'Revenue Trend': 'আয়ের প্রবণতা', 'Occupancy Trend': 'অকুপেন্সি প্রবণতা', 'Booking Sources': 'বুকিং উৎস', 'Notifications': 'নোটিফিকেশন', 'View all': 'সব দেখুন', 'Save': 'সংরক্ষণ', 'Cancel': 'বাতিল'
  };
  const t = k => (DB && DB.settings.language === 'bn' && BN[k]) ? BN[k] : k;
  window.t = t;

  /* ================= UI kit ================= */
  const TONE = {
    Available: 'green', Reserved: 'blue', Occupied: 'indigo', Dirty: 'orange', Cleaning: 'amber', Maintenance: 'red', 'Out of Service': 'slate',
    Pending: 'amber', Confirmed: 'blue', 'Checked-in': 'green', 'Checked-out': 'slate', Cancelled: 'red', 'No-show': 'purple',
    Clean: 'teal', Inspected: 'green', Open: 'red', 'In Progress': 'blue', 'On Hold': 'amber', Completed: 'green',
    Low: 'slate', Medium: 'blue', High: 'orange', Critical: 'red', Active: 'green', Inactive: 'slate', 'On Leave': 'amber', Suspended: 'red',
    Paid: 'green', Partial: 'amber', 'Partially Paid': 'amber', Unpaid: 'red', Due: 'red', Success: 'green', Failed: 'red', Refund: 'purple', Refunded: 'purple',
    Preparing: 'blue', Ready: 'teal', Served: 'green', Draft: 'slate', Ordered: 'blue', Received: 'green', Sandbox: 'amber', Live: 'green', Free: 'green',
    Advance: 'blue', Full: 'green', 'Due Collection': 'teal', Expired: 'slate', Scheduled: 'blue', 'In Stock': 'green', 'Low Stock': 'amber', 'Out of Stock': 'red',
    Individual: 'slate', Corporate: 'navy', Group: 'cyan', VIP: 'gold', Blacklisted: 'red', 'Room Folio': 'indigo', Settled: 'green', Overdue: 'red'
  };
  const UI = {};
  UI.tone = s => TONE[s] || 'slate';
  UI.badge = (s, tone, noDot) => `<span class="badge b-${tone || UI.tone(s)}${noDot ? ' no-dot' : ''}">${esc(s)}</span>`;
  UI.avatar = (name, cls = '') => `<span class="avatar ${cls}" style="background:${avColor(name)}">${esc(initials(name))}</span>`;
  UI.person = (name, sub, extra = '', cls = 'avatar-sm') => `<div class="person">${UI.avatar(name, cls)}<div style="min-width:0"><div class="p-name">${esc(name)} ${extra}</div>${sub ? `<div class="p-sub">${sub}</div>` : ''}</div></div>`;
  UI.empty = (icon = 'bi-inbox', title = 'Nothing here yet', sub = '') => `<div class="empty"><i class="bi ${icon}"></i><div class="e-t">${esc(title)}</div>${sub ? `<div class="small mt-1">${sub}</div>` : ''}</div>`;
  UI.options = (arr, sel, placeholder) => (placeholder != null ? `<option value="">${esc(placeholder)}</option>` : '') + arr.map(o => { const v = typeof o === 'object' ? o.value : o; const l = typeof o === 'object' ? o.label : o; return `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  UI.kpi = ({ label, value, icon, tone = 'teal', foot = '', nav = '', dark = false, id = '' }) => `<div class="kpi${dark ? ' kpi-dark' : ''}"${nav ? ` data-nav="${nav}"` : ''}${id ? ` id="${id}"` : ''}><div class="k-top"><div class="k-ic tone-${tone}"><i class="bi ${icon}"></i></div></div><div class="k-label">${esc(t(label))}</div><div class="k-val">${value}</div>${foot ? `<div class="k-foot">${foot}</div>` : ''}</div>`;
  UI.vip = g => (g && g.vip ? ' <span class="vip-tag"><i class="bi bi-star-fill"></i>VIP</span>' : '') + (g && g.blacklisted ? ' <span class="bl-tag">BLACKLIST</span>' : '');

  UI.field = (f) => {
    const id = f.id || ('f_' + f.name + '_' + Math.random().toString(36).slice(2, 7));
    const col = f.col === undefined ? 6 : f.col;
    const req = f.required ? ' required' : '';
    const attrs = (f.attrs || '') + (f.min != null ? ` min="${f.min}"` : '') + (f.max != null ? ` max="${f.max}"` : '') + (f.step != null ? ` step="${f.step}"` : '') + (f.readonly ? ' readonly' : '') + (f.disabled ? ' disabled' : '') + (f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : '');
    const v = f.value == null ? '' : f.value;
    let input;
    switch (f.type) {
      case 'select': input = `<select class="select" id="${id}" name="${f.name}"${req}${attrs}>${UI.options(f.options || [], v, f.placeholderOpt)}</select>`; break;
      case 'textarea': input = `<textarea class="textarea" id="${id}" name="${f.name}" rows="${f.rows || 3}"${req}${attrs}>${esc(v)}</textarea>`; break;
      case 'switch': return `<div class="field col-${col}"><label class="lbl">${esc(f.label || '')}</label><label class="switch"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}${attrs}><span class="sw"></span><span>${esc(f.text || '')}</span></label>${f.hint ? `<div class="hint">${f.hint}</div>` : ''}</div>`;
      case 'checkbox': return `<div class="field col-${col}" style="justify-content:flex-end"><label class="check"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}${attrs}> ${esc(f.label)}</label></div>`;
      case 'checks': return `<div class="field col-${col}"><label class="lbl">${esc(f.label)}</label><div class="check-grid">${(f.options || []).map(o => `<label class="check-card"><input type="checkbox" name="${f.name}" data-multi value="${esc(o)}" ${(v || []).includes(o) ? 'checked' : ''}> <span class="small">${esc(o)}</span></label>`).join('')}</div></div>`;
      case 'money': input = `<div class="input-group"><span class="ig-text">৳</span><input class="input" type="number" id="${id}" name="${f.name}" value="${esc(v)}"${req}${attrs}></div>`; break;
      default: input = `<input class="input" type="${f.type || 'text'}" id="${id}" name="${f.name}" value="${esc(v)}"${req}${attrs}>`;
    }
    return `<div class="field col-${col}"${f.wrapAttrs ? ' ' + f.wrapAttrs : ''}>${f.label ? `<label for="${id}">${esc(f.label)}${f.required ? '<span class="req">*</span>' : ''}</label>` : ''}${input}${f.hint ? `<div class="hint">${f.hint}</div>` : ''}</div>`;
  };
  UI.form = (fields, cls = '') => `<form class="form-grid ${cls}" onsubmit="return false">${fields.map(f => typeof f === 'string' ? f : (f.section ? `<div class="form-section"><i class="bi ${f.icon || 'bi-dot'}"></i>${esc(f.section)}</div>` : UI.field(f))).join('')}</form>`;
  UI.readForm = (root) => {
    const o = {};
    $$('input[name],select[name],textarea[name]', root).forEach(el => {
      const n = el.name;
      if (el.type === 'checkbox') { if (el.hasAttribute('data-multi')) { o[n] = o[n] || []; if (el.checked) o[n].push(el.value); } else o[n] = el.checked; }
      else if (el.type === 'radio') { if (el.checked) o[n] = el.value; }
      else if (el.type === 'number') o[n] = el.value === '' ? '' : Number(el.value);
      else o[n] = el.value.trim();
    });
    return o;
  };
  UI.validate = (root) => {
    let ok = true, first = null;
    $$('[required]', root).forEach(el => {
      const bad = el.type === 'checkbox' ? !el.checked : !String(el.value).trim();
      el.classList.toggle('invalid', bad);
      if (bad) { ok = false; first = first || el; }
      el.addEventListener('input', () => el.classList.remove('invalid'), { once: true });
    });
    $$('input[type=email]', root).forEach(el => { if (el.value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(el.value)) { el.classList.add('invalid'); ok = false; first = first || el; } });
    if (!ok) { UI.toast('Please fill in all required fields correctly.', 'error', 'Incomplete form'); first && first.focus(); }
    return ok;
  };

  /* ---------- Toast ---------- */
  UI.toast = (msg, type = 'success', title) => {
    const icons = { success: 'bi-check-circle-fill', error: 'bi-x-octagon-fill', warning: 'bi-exclamation-triangle-fill', info: 'bi-info-circle-fill' };
    const titles = { success: 'Success', error: 'Action failed', warning: 'Attention', info: 'Information' };
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = `<i class="bi ${icons[type]} t-ic"></i><div class="flex-1"><div class="t-title">${esc(title || titles[type])}</div><div class="t-msg">${esc(msg)}</div></div><button class="x-btn" style="width:24px;height:24px;font-size:16px"><i class="bi bi-x"></i></button>`;
    $('#toast-root').appendChild(el);
    const kill = () => { el.classList.add('out'); setTimeout(() => el.remove(), 260); };
    el.querySelector('button').onclick = kill;
    setTimeout(kill, type === 'error' ? 5200 : 3600);
  };

  /* ---------- Modal & Drawer ---------- */
  const stack = [];
  UI.modal = (o) => {
    const root = $('#modal-root');
    const wrap = document.createElement('div');
    const isDrawer = !!o.drawer;
    const head = `<div class="modal-h"><div><h3>${o.icon ? `<span class="mh-ic tone-${o.tone || 'teal'}"><i class="bi ${o.icon}"></i></span>` : ''}<span>${esc(o.title || '')}${o.sub ? `<div class="mh-sub">${o.sub}</div>` : ''}</span></h3></div><div class="flex items-center gap-1">${o.headActions || ''}<button class="x-btn" data-close><i class="bi bi-x-lg"></i></button></div></div>`;
    const footHtml = o.footer !== undefined ? o.footer : (o.buttons ? o.buttons.map((b, i) => `<button class="btn ${b.cls || 'btn-outline'}" data-btn="${i}" ${b.id ? `id="${b.id}"` : ''}>${b.icon ? `<i class="bi ${b.icon}"></i>` : ''}${esc(b.label)}</button>`).join('') : '');
    const foot = footHtml ? `<div class="modal-f">${footHtml}</div>` : '';
    if (isDrawer) {
      wrap.innerHTML = `<div class="drawer-backdrop"></div><div class="drawer ${o.size || ''}">${head}<div class="modal-b">${o.body || ''}</div>${foot}</div>`;
    } else {
      wrap.innerHTML = `<div class="modal-backdrop"><div class="modal ${o.size || ''}">${head}<div class="modal-b${o.bodyClass ? ' ' + o.bodyClass : ''}">${o.body || ''}</div>${foot}</div></div>`;
    }
    root.appendChild(wrap);
    document.body.style.overflow = 'hidden';
    const box = wrap.querySelector(isDrawer ? '.drawer' : '.modal');
    const m = {
      el: box, wrap, body: box.querySelector('.modal-b'),
      close(result) {
        if (m.closed) return; m.closed = true;
        const i = stack.indexOf(m); if (i >= 0) stack.splice(i, 1);
        wrap.remove();
        if (!stack.length) document.body.style.overflow = '';
        o.onClose && o.onClose(result);
      },
      setBody(html) { m.body.innerHTML = html; },
      setFooter(html) { let f = box.querySelector('.modal-f'); if (!f) { f = document.createElement('div'); f.className = 'modal-f'; box.appendChild(f); } f.innerHTML = html; },
      setTitle(html) { const s = box.querySelector('.modal-h h3 > span:last-child'); if (s) s.innerHTML = html; }
    };
    stack.push(m);
    box.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => m.close()));
    const bd = wrap.querySelector(isDrawer ? '.drawer-backdrop' : '.modal-backdrop');
    bd.addEventListener('mousedown', e => { if (e.target === bd && o.dismissible !== false) m.close(); });
    if (o.buttons) o.buttons.forEach((b, i) => { const el = box.querySelector(`[data-btn="${i}"]`); if (el) el.addEventListener('click', () => b.onClick ? b.onClick(m, el) : m.close()); });
    o.onOpen && o.onOpen(m);
    setTimeout(() => { const f = box.querySelector('.modal-b input:not([type=hidden]):not([readonly]):not([type=checkbox]), .modal-b select'); if (f && o.autofocus !== false) f.focus(); }, 60);
    return m;
  };
  UI.drawer = (o) => UI.modal(Object.assign({}, o, { drawer: true }));
  UI.closeAll = () => { while (stack.length) stack[stack.length - 1].close(); };
  UI.confirm = (o) => new Promise(resolve => {
    const tone = o.danger ? 'red' : (o.tone || 'teal');
    let done = false;
    UI.modal({
      size: 'sm', title: o.title || 'Please confirm',
      body: `<div class="confirm-ic tone-${tone}"><i class="bi ${o.icon || (o.danger ? 'bi-exclamation-triangle' : 'bi-question-circle')}"></i></div><div class="confirm-t">${esc(o.heading || o.title || 'Are you sure?')}</div><div class="confirm-m">${o.message || ''}</div>${o.extra || ''}`,
      buttons: [{ label: o.cancelText || 'Cancel', cls: 'btn-outline', onClick: m => m.close() }, { label: o.confirmText || 'Confirm', cls: o.danger ? 'btn-danger' : 'btn-primary', icon: o.danger ? 'bi-trash' : 'bi-check-lg', onClick: m => { done = true; const extraVals = UI.readForm(m.body); m.close(); resolve(o.extra ? extraVals : true); } }],
      onClose: () => { if (!done) resolve(false); }
    });
  });
  UI.prompt = (o) => new Promise(resolve => {
    let done = false;
    UI.modal({
      size: o.size || 'sm', title: o.title, icon: o.icon, tone: o.tone,
      body: (o.message ? `<p class="text-2 mb-2">${o.message}</p>` : '') + UI.form(o.fields),
      buttons: [{ label: 'Cancel', cls: 'btn-outline', onClick: m => m.close() }, { label: o.confirmText || 'Save', cls: o.danger ? 'btn-danger' : 'btn-primary', icon: 'bi-check-lg', onClick: m => { if (!UI.validate(m.body)) return; done = true; const v = UI.readForm(m.body); m.close(); resolve(v); } }],
      onClose: () => { if (!done) resolve(null); }
    });
  });

  /* ---------- Data table ---------- */
  UI.table = (mount, cfg) => {
    const st = { q: '', page: 1, sort: cfg.defaultSort ? cfg.defaultSort.key : null, dir: cfg.defaultSort ? (cfg.defaultSort.dir || 'asc') : 'asc', filters: {} };
    (cfg.filters || []).forEach(f => st.filters[f.key] = f.value || '');
    const ps = cfg.pageSize || 10;
    const fOpts = f => f.options.map(o => typeof o === 'object' ? o : { value: o, label: o });
    mount.innerHTML = `
      ${cfg.noToolbar ? '' : `<div class="dt-toolbar">
        ${cfg.search !== false ? `<div class="dt-search"><i class="bi bi-search"></i><input type="text" class="input dt-q" placeholder="${esc(cfg.searchPlaceholder || 'Search...')}"></div>` : ''}
        ${(cfg.filters || []).map(f => `<select class="dt-f" data-k="${f.key}"><option value="">${esc(f.label)}</option>${fOpts(f).map(o => `<option value="${esc(o.value)}"${String(o.value) === String(st.filters[f.key]) ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`).join('')}
        <div class="dt-spacer"></div>
        ${cfg.toolbar || ''}
        ${cfg.exportName ? `<button class="btn btn-outline btn-sm dt-csv"><i class="bi bi-download"></i>Export CSV</button>` : ''}
      </div>`}
      <div class="table-wrap"><table class="dt ${cfg.compact ? 'compact' : ''}"><thead><tr>${cfg.columns.map((c, i) => `<th data-i="${i}" class="${c.sort !== false && c.sortable !== false ? 'sortable' : ''} ${c.cls || ''}" ${c.width ? `style="width:${c.width}"` : ''}>${esc(c.label)}${c.sort !== false && c.sortable !== false ? '<i class="bi bi-arrow-down-up sort-ic"></i>' : ''}</th>`).join('')}</tr></thead><tbody></tbody><tfoot></tfoot></table></div>
      ${cfg.noPager ? '' : '<div class="dt-foot"><div class="dt-info"></div><div class="pager"></div></div>'}`;
    const tbody = $('tbody', mount), tfoot = $('tfoot', mount);
    const sortVal = (c, r) => typeof c.sort === 'function' ? c.sort(r) : (c.key ? r[c.key] : stripHtml(c.render ? c.render(r) : ''));
    let current = [];
    function compute() {
      let rows = (typeof cfg.data === 'function' ? cfg.data() : cfg.data) || [];
      const q = st.q.toLowerCase();
      if (q) rows = rows.filter(r => String(cfg.search ? cfg.search(r) : Object.values(r).join(' ')).toLowerCase().includes(q));
      (cfg.filters || []).forEach(f => { const v = st.filters[f.key]; if (v !== '' && v != null) rows = rows.filter(r => f.test ? f.test(r, v) : String(r[f.key]) === String(v)); });
      if (st.sort != null) {
        const c = cfg.columns.find((x, i) => (x.key || String(i)) === st.sort) || cfg.columns[st.sort];
        if (c) { const d = st.dir === 'asc' ? 1 : -1; rows = rows.slice().sort((a, b) => { const x = sortVal(c, a), y = sortVal(c, b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true })) * d; }); }
      }
      return rows;
    }
    function render() {
      current = compute();
      const pages = Math.max(1, Math.ceil(current.length / ps));
      if (st.page > pages) st.page = pages;
      const slice = cfg.noPager ? current : current.slice((st.page - 1) * ps, st.page * ps);
      tbody.innerHTML = slice.length ? slice.map((r, i) => `<tr data-ri="${i}" class="${cfg.onRowClick ? 'clickable' : ''} ${cfg.rowClass ? cfg.rowClass(r) : ''}">${cfg.columns.map(c => `<td class="${c.cls || ''}">${c.render ? c.render(r) : esc(r[c.key])}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${cfg.columns.length}">${UI.empty(cfg.emptyIcon || 'bi-search', cfg.empty || 'No matching records', cfg.emptySub || 'Try adjusting your search or filters.')}</td></tr>`;
      tfoot.innerHTML = cfg.footer && current.length ? cfg.footer(current) : '';
      if (!cfg.noPager) {
        const from = current.length ? (st.page - 1) * ps + 1 : 0, to = Math.min(st.page * ps, current.length);
        $('.dt-info', mount).textContent = `Showing ${from}–${to} of ${fmt.num(current.length)} records`;
        const btns = []; const p = st.page;
        btns.push(`<button data-p="${p - 1}" ${p <= 1 ? 'disabled' : ''}><i class="bi bi-chevron-left"></i></button>`);
        const nums = new Set([1, pages, p - 1, p, p + 1].filter(x => x >= 1 && x <= pages));
        let last = 0; [...nums].sort((a, b) => a - b).forEach(n => { if (n - last > 1) btns.push('<button disabled>…</button>'); btns.push(`<button data-p="${n}" class="${n === p ? 'active' : ''}">${n}</button>`); last = n; });
        btns.push(`<button data-p="${p + 1}" ${p >= pages ? 'disabled' : ''}><i class="bi bi-chevron-right"></i></button>`);
        $('.pager', mount).innerHTML = btns.join('');
      }
      $$('th', mount).forEach(th => { const c = cfg.columns[th.dataset.i]; const k = c.key || th.dataset.i; th.classList.toggle('sorted', st.sort === k); const ic = th.querySelector('.sort-ic'); if (ic) ic.className = 'bi sort-ic ' + (st.sort === k ? (st.dir === 'asc' ? 'bi-sort-up' : 'bi-sort-down') : 'bi-arrow-down-up'); });
      cfg.onRender && cfg.onRender(current);
    }
    const qEl = $('.dt-q', mount);
    if (qEl) qEl.addEventListener('input', debounce(() => { st.q = qEl.value.trim(); st.page = 1; render(); }, 180));
    $$('.dt-f', mount).forEach(s => s.addEventListener('change', () => { st.filters[s.dataset.k] = s.value; st.page = 1; render(); }));
    $$('th.sortable', mount).forEach(th => th.addEventListener('click', () => { const c = cfg.columns[th.dataset.i]; const k = c.key || th.dataset.i; if (st.sort === k) st.dir = st.dir === 'asc' ? 'desc' : 'asc'; else { st.sort = k; st.dir = 'asc'; } render(); }));
    const pg = $('.pager', mount); if (pg) pg.addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (!b || b.disabled) return; st.page = Number(b.dataset.p); render(); });
    if (cfg.onRowClick) tbody.addEventListener('click', e => { if (e.target.closest('button, a, input, select, .act, [data-act]')) return; const tr = e.target.closest('tr[data-ri]'); if (!tr) return; const r = (cfg.noPager ? current : current.slice((st.page - 1) * ps))[Number(tr.dataset.ri)]; r && cfg.onRowClick(r, e); });
    const csv = $('.dt-csv', mount);
    if (csv) csv.addEventListener('click', () => {
      const cols = cfg.columns.filter(c => c.csv !== false && c.label);
      const rows = current.map(r => cols.map(c => c.csv ? c.csv(r) : (c.render ? stripHtml(c.render(r)) : r[c.key])));
      UI.downloadCSV(cfg.exportName, cols.map(c => c.label), rows);
    });
    const api = { refresh: render, get rows() { return current; }, state: st, setFilter(k, v) { st.filters[k] = v; const s = mount.querySelector(`.dt-f[data-k="${k}"]`); if (s) s.value = v; st.page = 1; render(); }, setQuery(q) { st.q = q; if (qEl) qEl.value = q; st.page = 1; render(); } };
    render();
    return api;
  };
  UI.downloadCSV = (name, header, rows) => {
    const q = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const text = '﻿' + [header, ...rows].map(r => r.map(q).join(',')).join('\r\n');
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name}_${DU.today()}.csv`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 200);
    UI.toast(`${rows.length} rows exported to ${name}_${DU.today()}.csv`, 'success', 'Export complete');
  };

  /* ---------- Tabs helper ---------- */
  UI.tabs = (tabs, active) => `<div class="tabs">${tabs.map(tb => `<button class="tab ${tb.key === active ? 'active' : ''}" data-tab="${tb.key}">${tb.icon ? `<i class="bi ${tb.icon}"></i>` : ''}${esc(tb.label)}${tb.count != null ? ` <span class="t-count">${tb.count}</span>` : ''}</button>`).join('')}</div>`;
  UI.bindTabs = (root, cb) => { $$('.tab[data-tab]', root).forEach(b => b.addEventListener('click', () => { $$('.tab[data-tab]', b.parentElement).forEach(x => x.classList.toggle('active', x === b)); cb(b.dataset.tab); })); };

  /* ---------- Charts ---------- */
  App_charts = [];
  UI.chart = (canvas, config) => {
    if (typeof Chart === 'undefined') { canvas.parentElement.innerHTML = UI.empty('bi-bar-chart', 'Chart unavailable', 'Connect to the internet to load the charting library.'); return null; }
    const dark = document.documentElement.dataset.theme === 'dark';
    Chart.defaults.font.family = "'Inter', system-ui, sans-serif";
    Chart.defaults.font.size = 11.5;
    Chart.defaults.color = dark ? '#a9b8cc' : '#64748b';
    Chart.defaults.borderColor = dark ? 'rgba(255,255,255,.07)' : 'rgba(15,30,51,.07)';
    config.options = config.options || {};
    config.options.responsive = true;
    config.options.maintainAspectRatio = false;
    config.options.plugins = Object.assign({ legend: { labels: { usePointStyle: true, boxWidth: 8, padding: 14 } }, tooltip: { backgroundColor: '#0b1c33', padding: 10, cornerRadius: 8, titleFont: { weight: '600' } } }, config.options.plugins || {});
    const ch = new Chart(canvas, config);
    App_charts.push(ch);
    return ch;
  };
  UI.colors = ['#0f9e99', '#102a4c', '#c39a45', '#2563eb', '#ea7a12', '#7c3aed', '#db2777', '#16a34a', '#0891b2', '#dc2626', '#64748b', '#a8822f'];
  UI.moneyTick = v => fmt.moneyShort(v);
  var App_charts;

  window.UI = UI;

  /* ================= App / router ================= */
  const NAV = [
    { group: 'Main', items: [['dashboard', 'Dashboard', 'bi-grid-1x2'], ['frontdesk', 'Front Desk', 'bi-person-workspace'], ['bookings', 'Reservations', 'bi-journal-bookmark'], ['calendar', 'Reservation Calendar', 'bi-calendar-week']] },
    { group: 'Operations', items: [['checkin', 'Check-in', 'bi-box-arrow-in-right'], ['checkout', 'Check-out', 'bi-box-arrow-right'], ['rooms', 'Rooms', 'bi-door-open'], ['floors', 'Floors', 'bi-building'], ['housekeeping', 'Housekeeping', 'bi-stars'], ['maintenance', 'Maintenance', 'bi-tools']] },
    { group: 'Guests & Services', items: [['guests', 'Guests (CRM)', 'bi-people'], ['services', 'Extra Services', 'bi-bag-plus'], ['restaurant', 'Restaurant & F&B', 'bi-cup-hot'], ['discounts', 'Discounts & Promos', 'bi-ticket-perforated']] },
    { group: 'Finance', items: [['payments', 'Payments', 'bi-wallet2'], ['invoices', 'Invoices & Billing', 'bi-receipt'], ['reports', 'Reports & Analytics', 'bi-bar-chart-line']] },
    { group: 'Back Office', items: [['inventory', 'Inventory', 'bi-box-seam'], ['suppliers', 'Suppliers & Purchases', 'bi-truck'], ['staff', 'Staff & Roles', 'bi-person-badge'], ['settings', 'Settings', 'bi-gear']] }
  ];

  const App = {
    modules: {}, open: {}, actions: {}, route: null, params: {},
    register(name, mod) { App.modules[name] = mod; },
    on(name, fn) { App.actions[name] = fn; },
    go(route, params) {
      const qs = params ? '?' + new URLSearchParams(params).toString() : '';
      const h = '#/' + route + qs;
      if (location.hash === h) App.render(); else location.hash = h;
    },
    parse() {
      const h = location.hash.replace(/^#\/?/, '');
      const [r, q] = h.split('?');
      return { route: r || 'dashboard', params: Object.fromEntries(new URLSearchParams(q || '')) };
    },
    render(keepScroll) {
      const { route, params } = App.parse();
      const mod = App.modules[route] || App.modules.dashboard;
      const rname = App.modules[route] ? route : 'dashboard';
      App_charts.forEach(c => { try { c.destroy(); } catch (e) { } });
      App_charts.length = 0;
      const prevRoute = App.route;
      App.route = rname; App.params = params;
      // fresh container each render so module listeners never stack up
      const oldView = $('#view');
      const view = oldView.cloneNode(false);
      oldView.replaceWith(view);
      const y = window.scrollY;
      const nav = NAV.flatMap(g => g.items).find(i => i[0] === rname);
      $('#tbCrumb').textContent = t(nav ? nav[1] : (mod.title || ''));
      $('#tbSub').textContent = mod.sub || 'Grand Horizon Hotel & Resort';
      document.title = (nav ? nav[1] : 'Dashboard') + ' · Grand Horizon HMS';
      $$('.sb-link').forEach(a => a.classList.toggle('active', a.dataset.route === rname));
      try { mod.render(view, params); }
      catch (err) { console.error(err); view.innerHTML = UI.empty('bi-exclamation-octagon', 'This screen could not be displayed', 'Please refresh the page or reset the demo data from Settings.'); }
      if (keepScroll && prevRoute === rname) window.scrollTo(0, y); else window.scrollTo(0, 0);
      $('#sidebar').classList.remove('open'); $('#sbOverlay').classList.remove('open');
    },
    refresh() { App.render(true); },
    log(text, icon = 'bi-activity') { DB.activity.unshift({ time: DU.now(), user: 'Tanvir Ahmed', text, icon }); if (DB.activity.length > 300) DB.activity.length = 300; },
    notify(text, icon = 'bi-bell', tone = 'teal', link = '') { DB.notifications.unshift({ id: 'N' + Date.now() + Math.random().toString(36).slice(2, 5), icon, tone, text, time: DU.now(), read: false, link }); if (DB.notifications.length > 60) DB.notifications.length = 60; },

    buildSidebar() {
      const badges = App.badges();
      $('#sbNav').innerHTML = NAV.map(g => `<div class="sb-group"><div class="sb-group-title">${esc(t(g.group))}</div>${g.items.map(([r, l, ic]) => `<a class="sb-link${App.route === r ? ' active' : ''}" data-route="${r}" href="#/${r}"><i class="bi ${ic}"></i><span>${esc(t(l))}</span>${badges[r] ? `<span class="sb-badge">${badges[r]}</span>` : ''}</a>`).join('')}</div>`).join('');
      $('#sbHotelName').textContent = DB.settings.hotel.shortName || 'Grand Horizon';
      $('#sbPropName').textContent = DB.settings.hotel.city + ' Property';
    },
    badges() {
      const T = DU.today();
      try {
        return {
          frontdesk: DB.bookings.filter(b => b.checkIn === T && ['Confirmed', 'Pending'].includes(b.status)).length || '',
          housekeeping: DB.rooms.filter(r => r.status === 'Dirty').length || '',
          maintenance: DB.maintenance.filter(m => m.status !== 'Completed').length || '',
          inventory: DB.inventory.filter(i => i.qty <= i.reorderLevel).length || '',
          restaurant: DB.orders.filter(o => ['Pending', 'Preparing'].includes(o.status)).length || ''
        };
      } catch (e) { return {}; }
    },
    updateChrome: debounce(() => { if (!window.DB) return; App.buildSidebar(); App.renderNotifs(); }, 60),

    renderNotifs() {
      const list = DB.notifications.slice(0, 20);
      const unread = DB.notifications.filter(n => !n.read).length;
      const cnt = $('#notifCount'); cnt.textContent = unread; cnt.style.display = unread ? 'grid' : 'none';
      $('#notifMenu').innerHTML = `<div class="notif-head"><div class="fw-7">${t('Notifications')} ${unread ? `<span class="badge b-red no-dot">${unread} new</span>` : ''}</div><button class="btn btn-ghost btn-xs" id="nMarkAll">Mark all read</button></div>
        <div class="notif-list">${list.length ? list.map(n => `<div class="notif-item ${n.read ? '' : 'unread'}" data-nid="${n.id}"><div class="ni-ic tone-${n.tone || 'teal'}"><i class="bi ${n.icon}"></i></div><div><div class="ni-t">${esc(n.text)}</div><div class="ni-time">${fmt.rel(n.time)} · ${fmt.dt(n.time)}</div></div></div>`).join('') : UI.empty('bi-bell-slash', 'No notifications')}</div>
        <div class="notif-foot"><button class="btn btn-ghost btn-sm" id="nClear">Clear all</button></div>`;
    },

    initChrome() {
      // nav clicks handled by href; sidebar mobile
      $('#btnMenu').onclick = () => { $('#sidebar').classList.toggle('open'); $('#sbOverlay').classList.toggle('open'); };
      $('#sbOverlay').onclick = () => { $('#sidebar').classList.remove('open'); $('#sbOverlay').classList.remove('open'); };
      // clock
      const tick = () => { const p = DU.nowParts(); $('#tbClock span').textContent = `${fmt.day(p.date)}, ${fmt.date(p.date)} · ${fmt.time(p.time)}`; };
      tick(); setInterval(tick, 15000);
      // theme
      const applyTheme = () => { document.documentElement.dataset.theme = DB.settings.theme; $('#btnTheme i').className = 'bi ' + (DB.settings.theme === 'dark' ? 'bi-sun' : 'bi-moon-stars'); };
      applyTheme();
      $('#btnTheme').onclick = () => { DB.settings.theme = DB.settings.theme === 'dark' ? 'light' : 'dark'; applyTheme(); Store.save(); App.refresh(); };
      App.applyTheme = applyTheme;
      // language
      const applyLang = () => { document.documentElement.lang = DB.settings.language === 'bn' ? 'bn' : 'en'; $('#langPill').textContent = DB.settings.language === 'bn' ? 'বাং' : 'EN'; $('#globalSearch').placeholder = t('Search guests, bookings, rooms...'); };
      applyLang();
      $('#btnLang').onclick = () => { DB.settings.language = DB.settings.language === 'bn' ? 'en' : 'bn'; applyLang(); Store.save(); App.buildSidebar(); App.refresh(); UI.toast(DB.settings.language === 'bn' ? 'ভাষা বাংলায় পরিবর্তন করা হয়েছে (মেনু ও প্রধান লেবেল)।' : 'Language switched to English.', 'info', DB.settings.language === 'bn' ? 'ভাষা' : 'Language'); };
      App.applyLang = applyLang;
      // dropdowns
      const closeDD = () => $$('.dropdown.open').forEach(d => d.classList.remove('open'));
      $('#btnNotif').onclick = e => { e.stopPropagation(); const w = $('#notifWrap'); const o = w.classList.contains('open'); closeDD(); if (!o) { App.renderNotifs(); w.classList.add('open'); } };
      $('#btnProfile').onclick = e => { e.stopPropagation(); const w = $('#profileWrap'); const o = w.classList.contains('open'); closeDD(); if (!o) w.classList.add('open'); };
      $('#profileMenu').innerHTML = `<div class="dd-head"><div class="fw-7">Tanvir Ahmed</div><div class="small muted">General Manager · Administrator</div></div>
        <button class="dd-item" data-pm="profile"><i class="bi bi-person"></i>My Profile</button>
        <button class="dd-item" data-pm="settings"><i class="bi bi-gear"></i>Settings</button>
        <button class="dd-item" data-pm="shortcuts"><i class="bi bi-keyboard"></i>Keyboard Shortcuts</button>
        <button class="dd-item" data-pm="tour"><i class="bi bi-easel"></i>Presentation Guide</button>
        <div class="dd-sep"></div>
        <button class="dd-item" data-pm="reset"><i class="bi bi-arrow-counterclockwise"></i>Reset Demo Data</button>
        <button class="dd-item danger" data-pm="lock"><i class="bi bi-lock"></i>Lock Screen</button>`;
      $('#profileMenu').addEventListener('click', e => { const b = e.target.closest('[data-pm]'); if (!b) return; closeDD(); App.profileAction(b.dataset.pm); });
      $('#notifMenu').addEventListener('click', e => {
        e.stopPropagation();
        if (e.target.closest('#nMarkAll')) { DB.notifications.forEach(n => n.read = true); Store.save(); App.renderNotifs(); return; }
        if (e.target.closest('#nClear')) { DB.notifications = []; Store.save(); App.renderNotifs(); return; }
        const it = e.target.closest('[data-nid]'); if (!it) return;
        const n = DB.notifications.find(x => x.id === it.dataset.nid); if (n) { n.read = true; Store.save(); closeDD(); if (n.link) App.go(n.link); }
      });
      document.addEventListener('click', e => { if (!e.target.closest('.dropdown')) closeDD(); if (!e.target.closest('#tbSearchWrap')) $('#searchResults').classList.remove('open'); });
      // quick actions
      $('#btnQuick').onclick = () => App.quickActions();
      // global search
      App.initSearch();
      // global delegated navigation & actions
      document.addEventListener('click', e => {
        const nav = e.target.closest('[data-nav]');
        if (nav && !e.target.closest('[data-act]')) { e.preventDefault(); const [r, q] = nav.dataset.nav.split('?'); App.go(r, q ? Object.fromEntries(new URLSearchParams(q)) : null); return; }
        const act = e.target.closest('[data-act]');
        if (act && App.actions[act.dataset.act]) { e.preventDefault(); e.stopPropagation(); App.actions[act.dataset.act](act, e); }
      });
      // keyboard
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && stack.length) { stack[stack.length - 1].close(); return; }
        const typing = /input|textarea|select/i.test(document.activeElement.tagName);
        if (typing) return;
        if (e.key === '/') { e.preventDefault(); $('#globalSearch').focus(); }
        if (e.key.toLowerCase() === 'n' && e.altKey) { e.preventDefault(); App.open.newBooking && App.open.newBooking(); }
      });
      window.addEventListener('hashchange', () => { UI.closeAll(); App.render(); });
    },

    quickActions() {
      const qa = [
        ['bi-calendar-plus', 'New Booking', 'teal', () => App.open.newBooking()], ['bi-person-walking', 'Walk-in Guest', 'gold', () => App.open.walkin ? App.open.walkin() : App.go('frontdesk')],
        ['bi-box-arrow-in-right', 'Check-in', 'green', () => App.go('checkin')], ['bi-box-arrow-right', 'Check-out', 'orange', () => App.go('checkout')],
        ['bi-bag-plus', 'Add Service to Folio', 'purple', () => App.open.addCharge ? App.open.addCharge() : App.go('services')], ['bi-cash-coin', 'Record Payment', 'blue', () => App.open.payment ? App.open.payment() : App.go('payments')],
        ['bi-cup-hot', 'New F&B Order', 'red', () => App.go('restaurant', { tab: 'pos' })], ['bi-tools', 'Maintenance Request', 'slate', () => App.open.newMaintenance ? App.open.newMaintenance() : App.go('maintenance')],
        ['bi-person-plus', 'Add Guest', 'cyan', () => App.open.newGuest ? App.open.newGuest() : App.go('guests')]
      ];
      const m = UI.modal({ title: t('Quick Actions'), icon: 'bi-lightning-charge', size: 'lg', body: `<div class="quick-actions">${qa.map((q, i) => `<div class="qa" data-qa="${i}"><div class="qa-ic tone-${q[2]}"><i class="bi ${q[0]}"></i></div>${esc(q[1])}</div>`).join('')}</div>` });
      m.body.addEventListener('click', e => { const el = e.target.closest('[data-qa]'); if (!el) return; m.close(); qa[el.dataset.qa][3](); });
    },

    profileAction(a) {
      if (a === 'settings') return App.go('settings');
      if (a === 'reset') return App.resetDemo();
      if (a === 'profile') {
        const e = DB.employees[0];
        return UI.modal({ title: 'My Profile', icon: 'bi-person', body: `<div class="profile-hero">${UI.avatar(e.name, 'avatar-xl')}<div><div class="fw-7" style="font-size:18px">${esc(e.name)}</div><div class="muted">${esc(e.designation)} · ${esc(e.department)}</div><div class="mt-1">${UI.badge('Administrator', 'navy')} ${UI.badge('Active')}</div></div></div><div class="kv"><div class="k">Employee ID</div><div class="v">${e.id}</div><div class="k">Email</div><div class="v">${esc(e.email)}</div><div class="k">Phone</div><div class="v">${esc(e.phone)}</div><div class="k">Shift</div><div class="v">${esc(e.shift)}</div><div class="k">Last login</div><div class="v">${fmt.dt(DU.today() + 'T08:42')} · Front Office PC-02</div></div>`, buttons: [{ label: 'Close', cls: 'btn-primary' }] });
      }
      if (a === 'shortcuts') return UI.modal({ title: 'Keyboard Shortcuts', icon: 'bi-keyboard', size: 'sm', body: `<div class="stat-row"><span class="sr-l">Focus global search</span><kbd class="chip">/</kbd></div><div class="stat-row"><span class="sr-l">New booking</span><kbd class="chip">Alt + N</kbd></div><div class="stat-row"><span class="sr-l">Close dialog</span><kbd class="chip">Esc</kbd></div>`, buttons: [{ label: 'Got it', cls: 'btn-primary' }] });
      if (a === 'tour') return App.presentationGuide();
      if (a === 'lock') {
        const m = UI.modal({ size: 'sm', dismissible: false, title: 'Screen Locked', icon: 'bi-lock', body: `<div class="text-center">${UI.avatar('Tanvir Ahmed', 'avatar-xl')}<div class="fw-7 mt-2" style="font-size:17px">Tanvir Ahmed</div><div class="muted small">Session locked for security</div><div class="alert alert-info mt-3 small"><i class="bi bi-info-circle"></i><span>Demo mode — no password required.</span></div></div>`, footer: `<button class="btn btn-primary btn-block" id="unlockBtn"><i class="bi bi-unlock"></i>Unlock</button>` });
        m.el.querySelector('[data-close]').style.display = 'none';
        m.el.querySelector('#unlockBtn').onclick = () => { m.close(); UI.toast('Welcome back, Tanvir!', 'success', 'Unlocked'); };
      }
    },
    presentationGuide() {
      const steps = [
        ['Complete Room Booking', 'Dashboard → New Booking → choose dates & room → guest → extras → coupon → advance payment → confirm & print.', 'dashboard'],
        ['Guest Check-in', 'Front Desk → Today\'s Arrivals → Check-in → verify ID → assign room → payment → agreement → check-in slip.', 'frontdesk'],
        ['Add Extra Services', 'Front Desk → In-house → guest folio → add laundry, restaurant bill, extra bed, room service.', 'frontdesk'],
        ['Guest Checkout', 'Check-out → select guest → review charges → discount → VAT → payment → final invoice.', 'checkout'],
        ['Walk-in Guest', 'Front Desk → Walk-in Registration → available room → register guest → payment → check-in.', 'frontdesk'],
        ['Room Maintenance', 'Rooms → select room → maintenance request → out of service → complete → available.', 'rooms'],
        ['Discount Coupon', 'Discounts → create coupon → apply on a new booking → invoice recalculates automatically.', 'discounts']
      ];
      const m = UI.modal({ title: 'Presentation Guide', sub: 'Suggested demo flow for client walkthroughs', icon: 'bi-easel', size: 'lg', body: `<div class="list">${steps.map((s, i) => `<div class="list-item clickable" data-g="${s[2]}" style="padding:12px 4px"><div class="li-ic tone-teal fw-7">${i + 1}</div><div class="li-main"><div class="li-t">${s[0]}</div><div class="li-s" style="white-space:normal">${s[1]}</div></div><i class="bi bi-chevron-right muted"></i></div>`).join('')}</div>`, buttons: [{ label: 'Close', cls: 'btn-primary' }] });
      m.body.addEventListener('click', e => { const it = e.target.closest('[data-g]'); if (it) { m.close(); App.go(it.dataset.g); } });
    },
    async resetDemo() {
      const ok = await UI.confirm({ title: 'Reset Demo Data', heading: 'Restore the original demo dataset?', message: 'All bookings, payments and changes made during this session will be replaced with fresh sample data dated around today.', confirmText: 'Reset Demo', danger: true, icon: 'bi-arrow-counterclockwise' });
      if (!ok) return;
      Store.reset(); App.applyTheme(); App.applyLang(); App.buildSidebar(); App.renderNotifs();
      UI.toast('Demo data has been restored to the original sample dataset.', 'success', 'Demo reset');
      App.go('dashboard');
    },

    initSearch() {
      const inp = $('#globalSearch'), box = $('#searchResults');
      let items = [], idx = -1;
      const run = () => {
        const q = inp.value.trim().toLowerCase();
        if (q.length < 2) { box.classList.remove('open'); return; }
        const guests = DB.guests.filter(g => (g.name + ' ' + g.phone + ' ' + g.id + ' ' + (g.nid || '') + ' ' + (g.passport || '') + ' ' + (g.company || '')).toLowerCase().includes(q)).slice(0, 5);
        const bookings = DB.bookings.filter(b => { const g = find('guests', b.guestId); return (b.id + ' ' + (g ? g.name : '')).toLowerCase().includes(q); }).sort((a, b) => b.checkIn.localeCompare(a.checkIn)).slice(0, 5);
        const rooms = DB.rooms.filter(r => (r.number + ' ' + r.category).toLowerCase().includes(q)).slice(0, 5);
        items = [];
        let html = '';
        if (bookings.length) { html += '<div class="sr-group">Bookings</div>'; bookings.forEach(b => { const g = find('guests', b.guestId); items.push(() => App.open.booking(b.id)); html += `<div class="sr-item" data-si="${items.length - 1}"><div class="sr-ic"><i class="bi bi-journal-bookmark"></i></div><div class="flex-1"><div class="sr-t">${b.id} · ${esc(g ? g.name : '')}</div><div class="sr-s">${fmt.date(b.checkIn)} → ${fmt.date(b.checkOut)} · Room ${b.rooms.map(r => (find('rooms', r.roomId) || {}).number).join(', ')}</div></div>${UI.badge(b.status)}</div>`; }); }
        if (guests.length) { html += '<div class="sr-group">Guests</div>'; guests.forEach(g => { items.push(() => App.open.guest(g.id)); html += `<div class="sr-item" data-si="${items.length - 1}"><div class="sr-ic tone-gold"><i class="bi bi-person"></i></div><div class="flex-1"><div class="sr-t">${esc(g.name)}${UI.vip(g)}</div><div class="sr-s">${g.id} · ${esc(g.phone)} · ${esc(g.nationality)}</div></div></div>`; }); }
        if (rooms.length) { html += '<div class="sr-group">Rooms</div>'; rooms.forEach(r => { items.push(() => App.open.room(r.id)); html += `<div class="sr-item" data-si="${items.length - 1}"><div class="sr-ic tone-blue"><i class="bi bi-door-open"></i></div><div class="flex-1"><div class="sr-t">Room ${r.number} · ${esc(r.category)}</div><div class="sr-s">${esc(r.type)} · ${fmt.money(r.basePrice)}/night</div></div>${UI.badge(r.status)}</div>`; }); }
        box.innerHTML = html || `<div class="empty" style="padding:24px"><i class="bi bi-search"></i><div class="e-t">No results for “${esc(inp.value)}”</div></div>`;
        box.classList.add('open'); idx = -1;
      };
      inp.addEventListener('input', debounce(run, 150));
      inp.addEventListener('focus', run);
      inp.addEventListener('keydown', e => {
        const els = $$('.sr-item', box);
        if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(els.length - 1, idx + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(0, idx - 1); }
        else if (e.key === 'Enter') { if (idx < 0 && els.length) idx = 0; if (els[idx]) els[idx].click(); return; }
        else if (e.key === 'Escape') { box.classList.remove('open'); inp.blur(); return; }
        els.forEach((x, i) => x.classList.toggle('active', i === idx));
      });
      box.addEventListener('click', e => { const it = e.target.closest('[data-si]'); if (!it) return; box.classList.remove('open'); inp.value = ''; items[it.dataset.si](); });
    },

    start() {
      Store.init();
      App.initChrome();
      App.buildSidebar();
      App.renderNotifs();
      if (!location.hash) history.replaceState(null, '', '#/dashboard');
      App.render();
      setTimeout(() => $('#splash').classList.add('hide'), 450);
      setTimeout(() => { const s = $('#splash'); s && s.remove(); }, 1100);
    }
  };
  window.App = App;
  window.NAV = NAV;
  document.addEventListener('DOMContentLoaded', () => {
    try { App.start(); }
    catch (e) { console.error(e); try { Store.reset(); App.start(); } catch (e2) { console.error(e2); } }
  });
})();
