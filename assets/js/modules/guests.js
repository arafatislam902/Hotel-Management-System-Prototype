/* =====================================================================
   Guest Management (CRM) — directory, segmentation, profiles, corporate
   ===================================================================== */
(function () {
  'use strict';
  const PREFS = ['High floor', 'Sea-facing room', 'Extra pillows', 'Non-smoking', 'Late check-out when possible', 'Vegetarian meals', 'Airport pickup', 'Quiet room away from lift', 'King bed', 'Halal food only', 'Feather-free pillows', 'Twin beds', 'Early breakfast'];
  const BL_REASONS = ['Unpaid dues / skipped bill', 'Property damage', 'Misconduct with staff', 'Fraudulent payment', 'Security concern', 'Other'];
  const isForeign = g => g.nationality && g.nationality !== 'Bangladeshi';

  /* one pass over bookings → stats for every guest (cached per render) */
  function buildStats() {
    const S = {};
    DB.guests.forEach(g => S[g.id] = { bookings: 0, stays: 0, spend: 0, outstanding: 0, lastVisit: null, nights: 0, inhouse: false, upcoming: 0 });
    const T = DU.today();
    DB.bookings.forEach(b => {
      const s = S[b.guestId]; if (!s) return;
      s.bookings++;
      if (['Confirmed', 'Pending'].includes(b.status) && b.checkIn >= T) s.upcoming++;
      if (b.status === 'Checked-in') s.inhouse = true;
      if (['Checked-in', 'Checked-out'].includes(b.status)) {
        const c = Engine.calc(b);
        s.stays++; s.spend += c.paid; if (c.due > 0) s.outstanding += c.due; s.nights += c.nights;
        if (!s.lastVisit || b.checkIn > s.lastVisit) s.lastVisit = b.checkIn;
      }
    });
    Object.values(S).forEach(s => s.repeat = s.stays > 1);
    return S;
  }
  let STATS = {};
  const st = id => STATS[id] || (STATS[id] = Engine.guestStats(id));

  /* ======================= ROUTE PAGE ======================= */
  function render(view, params) {
    params = params || {};
    STATS = buildStats();
    const G = DB.guests;
    const tab = params.tab === 'corporate' ? 'corporate' : 'all';
    const cnt = {
      total: G.length, vip: G.filter(g => g.vip).length, repeat: G.filter(g => st(g.id).repeat).length,
      corporate: G.filter(g => g.type === 'Corporate').length, foreign: G.filter(isForeign).length,
      bl: G.filter(g => g.blacklisted).length, inhouse: G.filter(g => st(g.id).inhouse).length,
      outstanding: G.reduce((s, g) => s + st(g.id).outstanding, 0)
    };
    const companies = Object.keys(groupBy(G.filter(g => g.company && g.type === 'Corporate'), 'company')).length;
    view.innerHTML = `
      <div class="page-head"><div><h1>Guest Management</h1><div class="ph-sub">Guest CRM — profiles, preferences, stay history and corporate accounts</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-act="g-export"><i class="bi bi-download"></i>Export</button><button class="btn btn-primary" data-act="g-new"><i class="bi bi-person-plus"></i>Add Guest</button></div></div>
      <div class="kpi-grid" id="gSeg">
        ${seg('', 'Total Guests', fmt.num(cnt.total), 'bi-people', 'teal', `${cnt.inhouse} in-house now`)}
        ${seg('vip', 'VIP Guests', cnt.vip, 'bi-star', 'gold', `${fmt.pct(cnt.vip / (cnt.total || 1) * 100)} of guest base`)}
        ${seg('repeat', 'Repeat Guests', cnt.repeat, 'bi-arrow-repeat', 'green', 'Stayed more than once')}
        ${seg('corporate', 'Corporate', cnt.corporate, 'bi-building', 'navy', `${companies} companies`)}
        ${seg('foreign', 'Foreign Nationals', cnt.foreign, 'bi-globe2', 'blue', `${cnt.total - cnt.foreign} Bangladeshi`)}
        ${seg('blacklisted', 'Blacklisted', cnt.bl, 'bi-slash-circle', 'red', `${fmt.money(cnt.outstanding)} total outstanding`)}
      </div>
      ${UI.tabs([{ key: 'all', label: 'Guest Directory', icon: 'bi-person-lines-fill', count: cnt.total }, { key: 'corporate', label: 'Corporate Profiles', icon: 'bi-building', count: companies }], tab)}
      <div id="gBody" class="mt-3"></div>`;
    const body = $('#gBody', view);
    let api = null;
    const show = t => {
      if (t === 'corporate') { api = null; corporate(body); }
      else { body.innerHTML = '<div class="card" id="gTable"></div>'; api = directory($('#gTable', body), params); }
    };
    UI.bindTabs(view, show);
    show(tab);
    $('#gSeg', view).addEventListener('click', e => {
      const k = e.target.closest('[data-seg]'); if (!k) return;
      const v = k.dataset.seg;
      if (!api) { $$('.tab[data-tab]', view).forEach(x => x.classList.toggle('active', x.dataset.tab === 'all')); show('all'); }
      if (v === 'corporate') { api.setFilter('flag', ''); api.setFilter('type', 'Corporate'); api.setFilter('origin', ''); }
      else if (v === 'foreign') { api.setFilter('flag', ''); api.setFilter('type', ''); api.setFilter('origin', 'foreign'); }
      else { api.setFilter('type', ''); api.setFilter('origin', ''); api.setFilter('flag', v); }
      $$('[data-seg]', view).forEach(x => x.classList.toggle('kpi-active', x === k && v !== ''));
    });
  }
  const seg = (k, label, value, icon, tone, foot) => `<div data-seg="${k}" style="cursor:pointer" title="Filter: ${esc(label)}">${UI.kpi({ label, value, icon, tone, foot })}</div>`;

  function directory(mount, params) {
    return UI.table(mount, {
      data: () => DB.guests,
      search: g => [g.id, g.name, g.phone, g.email, g.nid, g.passport, g.company, g.city].join(' '),
      searchPlaceholder: 'Search name, phone, NID, passport, company...',
      filters: [
        { key: 'type', label: 'All types', options: C.GUEST_TYPES, value: params.type || '' },
        { key: 'origin', label: 'All nationalities', options: [{ value: 'bd', label: 'Bangladeshi' }, { value: 'foreign', label: 'Foreign' }], test: (g, v) => v === 'foreign' ? isForeign(g) : !isForeign(g) },
        { key: 'flag', label: 'All guests', value: params.flag || '', options: [{ value: 'vip', label: 'VIP only' }, { value: 'repeat', label: 'Repeat guests' }, { value: 'inhouse', label: 'In-house now' }, { value: 'outstanding', label: 'With outstanding' }, { value: 'blacklisted', label: 'Blacklisted' }, { value: 'new', label: 'No stays yet' }],
          test: (g, v) => { const s = st(g.id); return v === 'vip' ? g.vip : v === 'repeat' ? s.repeat : v === 'inhouse' ? s.inhouse : v === 'outstanding' ? s.outstanding > 0 : v === 'blacklisted' ? g.blacklisted : s.stays === 0; } }
      ],
      defaultSort: { key: 'last', dir: 'desc' }, pageSize: 12, exportName: 'guests',
      rowClass: g => g.blacklisted ? 'row-muted' : '',
      onRowClick: g => openGuest(g.id),
      columns: [
        { key: 'name', label: 'Guest', render: g => UI.person(g.name, `${g.id}${g.company ? ' · ' + esc(g.company) : ''}`, UI.vip(g)), csv: g => g.name },
        { key: 'id', label: 'ID', render: g => `<span class="mono small">${g.id}</span>` },
        { key: 'phone', label: 'Phone', render: g => `<div class="nowrap">${esc(g.phone)}</div>${g.email ? `<div class="xs muted">${esc(g.email)}</div>` : ''}`, csv: g => g.phone },
        { key: 'nationality', label: 'Nationality', render: g => `${isForeign(g) ? '<i class="bi bi-globe2 c-blue"></i> ' : ''}${esc(g.nationality)}` },
        { key: 'type', label: 'Type', render: g => UI.badge(g.type, g.type === 'Corporate' ? 'navy' : g.type === 'Group' ? 'purple' : 'slate', true) },
        { key: 'bookings', label: 'Bookings', cls: 'num', sort: g => st(g.id).bookings, render: g => { const s = st(g.id); return `<b>${s.bookings}</b>${s.repeat ? ' <i class="bi bi-arrow-repeat c-green" title="Repeat guest"></i>' : ''}${s.inhouse ? ' <i class="bi bi-house-check-fill c-teal" title="In-house"></i>' : ''}`; }, csv: g => st(g.id).bookings },
        { key: 'spend', label: 'Total Spent', cls: 'num', sort: g => st(g.id).spend, render: g => fmt.money(st(g.id).spend), csv: g => st(g.id).spend },
        { key: 'due', label: 'Outstanding', cls: 'num', sort: g => st(g.id).outstanding, render: g => { const o = st(g.id).outstanding; return o > 0 ? `<span class="c-red fw-6">${fmt.money(o)}</span>` : '<span class="muted">—</span>'; }, csv: g => st(g.id).outstanding },
        { key: 'last', label: 'Last Visit', sort: g => st(g.id).lastVisit || '', render: g => { const l = st(g.id).lastVisit; return l ? `<span class="nowrap">${fmt.dateShort(l)}</span>` : '<span class="muted xs">Never stayed</span>'; }, csv: g => st(g.id).lastVisit || '' },
        { key: 'act', label: '', sortable: false, csv: false, render: g => `<div class="act-group"><button class="act" data-act="g-view" data-id="${g.id}" title="View profile"><i class="bi bi-eye"></i></button><button class="act" data-act="g-edit" data-id="${g.id}" title="Edit"><i class="bi bi-pencil"></i></button><button class="act" data-act="g-book" data-id="${g.id}" title="New booking"><i class="bi bi-calendar-plus"></i></button><button class="act" data-act="g-vip" data-id="${g.id}" title="${g.vip ? 'Remove VIP' : 'Mark VIP'}"><i class="bi bi-star${g.vip ? '-fill c-gold' : ''}"></i></button><button class="act" data-act="g-del" data-id="${g.id}" title="Delete"><i class="bi bi-trash"></i></button></div>` }
      ]
    });
  }

  function corporate(body) {
    const groups = groupBy(DB.guests.filter(g => g.company && g.type === 'Corporate'), 'company');
    const rows = Object.entries(groups).map(([company, gs]) => {
      let spend = 0, outstanding = 0, stays = 0, nights = 0, last = null, inhouse = 0;
      gs.forEach(g => { const s = st(g.id); spend += s.spend; outstanding += s.outstanding; stays += s.stays; nights += s.nights; if (s.inhouse) inhouse++; if (s.lastVisit && (!last || s.lastVisit > last)) last = s.lastVisit; });
      return { company, gs, spend, outstanding, stays, nights, last, inhouse };
    }).sort((a, b) => b.spend - a.spend);
    const tot = rows.reduce((s, r) => s + r.spend, 0);
    body.innerHTML = `
      <div class="mini-stats mb-3">
        <div class="mini-stat"><div class="l">Corporate accounts</div><div class="v">${rows.length}</div></div>
        <div class="mini-stat"><div class="l">Corporate revenue</div><div class="v">${fmt.money(tot)}</div></div>
        <div class="mini-stat"><div class="l">Room nights</div><div class="v">${fmt.num(rows.reduce((s, r) => s + r.nights, 0))}</div></div>
        <div class="mini-stat"><div class="l">Receivable</div><div class="v c-red">${fmt.money(rows.reduce((s, r) => s + r.outstanding, 0))}</div></div>
      </div>
      <div class="co-company">${rows.map(r => `<div class="card"><div class="card-b">
        <div class="flex items-center gap-2 mb-2"><span class="li-ic tone-navy" style="width:40px;height:40px;border-radius:11px;font-size:18px"><i class="bi bi-building"></i></span><div class="flex-1" style="min-width:0"><div class="fw-7" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.company)}</div><div class="xs muted">${r.gs.length} traveller(s) · last stay ${r.last ? fmt.dateShort(r.last) : '—'}</div></div>${r.inhouse ? `<span class="badge b-teal no-dot">${r.inhouse} in-house</span>` : ''}</div>
        <div class="grid g-3 mb-2" style="gap:8px"><div><div class="xs muted">Revenue</div><div class="fw-7">${fmt.moneyShort(r.spend)}</div></div><div><div class="xs muted">Stays</div><div class="fw-7">${r.stays}</div></div><div><div class="xs muted">Outstanding</div><div class="fw-7 ${r.outstanding > 0 ? 'c-red' : ''}">${r.outstanding > 0 ? fmt.moneyShort(r.outstanding) : '—'}</div></div></div>
        <div class="progress mb-2" title="Share of corporate revenue"><span style="width:${tot ? (r.spend / tot * 100).toFixed(1) : 0}%"></span></div>
        <div class="list">${r.gs.slice(0, 4).map(g => `<div class="list-item clickable" data-act="g-view" data-id="${g.id}" style="padding:6px 0">${UI.avatar(g.name, 'avatar-sm')}<div class="li-main"><div class="li-t small">${esc(g.name)}${UI.vip(g)}</div><div class="li-s">${esc(g.phone)}</div></div><div class="li-r xs muted">${st(g.id).stays} stays</div></div>`).join('')}${r.gs.length > 4 ? `<div class="xs muted mt-1">+${r.gs.length - 4} more travellers</div>` : ''}</div>
        <div class="flex gap-1 mt-2"><button class="btn btn-outline btn-sm flex-1" data-act="g-co-stmt" data-id="${esc(r.company)}"><i class="bi bi-file-earmark-text"></i>Statement</button><button class="btn btn-soft btn-sm flex-1" data-act="g-co-book" data-id="${r.gs[0].id}"><i class="bi bi-calendar-plus"></i>Book</button></div>
      </div></div>`).join('') || UI.empty('bi-building', 'No corporate accounts yet', 'Mark a guest as Corporate and add a company name.')}</div>`;
  }

  function companyStatement(company) {
    const gs = DB.guests.filter(g => g.company === company);
    const ids = new Set(gs.map(g => g.id));
    const bs = DB.bookings.filter(b => ids.has(b.guestId) && ['Checked-in', 'Checked-out'].includes(b.status)).sort((a, b) => a.checkIn.localeCompare(b.checkIn));
    let total = 0, paid = 0;
    const rows = bs.map(b => { const c = Engine.calc(b); total += c.grandTotal; paid += c.paid; return [b.invoiceNo || b.id, Engine.guest(b).name, Engine.roomNumbers(b), fmt.date(b.checkIn) + ' → ' + fmt.date(b.checkOut), fmt.money(c.grandTotal), fmt.money(c.paid), fmt.money(Math.max(0, c.due))]; });
    Docs.report('Corporate Account Statement', `${company} · ${bs.length} stays · generated ${fmt.dateLong(DU.today())}`, ['Invoice / Booking', 'Guest', 'Room', 'Stay', 'Billed', 'Paid', 'Due'], rows,
      `<div class="doc-meta"><div class="doc-box"><h4>Account summary</h4><div class="row"><span>Total billed</span><span>${fmt.money(total)}</span></div><div class="row"><span>Received</span><span>${fmt.money(paid)}</span></div><div class="row"><span><b>Balance receivable</b></span><span><b>${fmt.money(Math.max(0, total - paid))}</b></span></div></div><div class="doc-box"><h4>Terms</h4><div class="row"><span>Credit period</span><span>30 days</span></div><div class="row"><span>Prepared by</span><span>Accounts Dept.</span></div></div></div>`);
  }

  /* ======================= ADD / EDIT ======================= */
  function editGuest(id, onSaved) {
    const ex = id ? find('guests', id) : null;
    if (id && !ex) return UI.toast('Guest not found.', 'error');
    const g = ex || { nationality: 'Bangladeshi', type: 'Individual', gender: 'Male', preferences: [], vip: false, blacklisted: false };
    const prefOpts = [...new Set([...PREFS, ...(g.preferences || [])])];
    const m = UI.modal({
      title: ex ? 'Edit Guest Profile' : 'Add New Guest', sub: ex ? `${ex.id} · created ${fmt.date(ex.createdAt)}` : 'Create a guest profile for bookings and CRM', icon: ex ? 'bi-person-gear' : 'bi-person-plus', tone: 'cyan', size: 'lg',
      body: UI.form([
        { section: 'Personal information', icon: 'bi-person' },
        { name: 'name', label: 'Full name', required: true, col: 6, value: g.name, placeholder: 'e.g. Md. Rafiqul Islam' },
        { name: 'phone', label: 'Mobile number', required: true, col: 6, value: g.phone, placeholder: '+880 17XX-XXXXXX' },
        { name: 'email', label: 'Email', type: 'email', col: 6, value: g.email, placeholder: 'name@example.com' },
        { name: 'gender', label: 'Gender', type: 'select', col: 3, value: g.gender, options: ['Male', 'Female', 'Other'] },
        { name: 'dob', label: 'Date of birth', type: 'date', col: 3, value: g.dob },
        { name: 'nationality', label: 'Nationality', type: 'select', col: 4, value: g.nationality, options: C.NATIONALITIES },
        { name: 'nid', label: 'National ID (NID)', col: 4, value: g.nid, placeholder: '10, 13 or 17 digits', wrapAttrs: 'data-nidwrap' },
        { name: 'passport', label: 'Passport number', col: 4, value: g.passport, placeholder: 'Required for foreign nationals' },
        { section: 'Address & emergency contact', icon: 'bi-geo-alt' },
        { name: 'address', label: 'Address', col: 8, value: g.address },
        { name: 'city', label: 'City', col: 4, value: g.city, placeholder: 'e.g. Dhaka' },
        { name: 'emergencyContact', label: 'Emergency contact', col: 12, value: g.emergencyContact, placeholder: 'Name, relation, phone' },
        { section: 'Classification', icon: 'bi-tags' },
        { name: 'type', label: 'Guest type', type: 'select', col: 4, value: g.type, options: C.GUEST_TYPES },
        { name: 'company', label: 'Company / group name', col: 8, value: g.company, placeholder: 'For corporate and group guests', wrapAttrs: 'data-cowrap' },
        { name: 'vip', type: 'switch', label: 'VIP status', text: 'VIP guest — priority service & amenities', col: 6, value: g.vip },
        { name: 'blacklisted', type: 'switch', label: 'Blacklist', text: 'Block future bookings', col: 6, value: g.blacklisted },
        { name: 'blacklistReason', label: 'Blacklist reason', type: 'select', col: 12, value: g.blacklistReason || '', options: BL_REASONS, placeholderOpt: 'Select reason...', wrapAttrs: 'data-blwrap' },
        { section: 'Preferences & notes', icon: 'bi-heart' },
        { name: 'preferences', type: 'checks', label: 'Preferences', col: 12, value: g.preferences || [], options: prefOpts },
        { name: 'prefOther', label: 'Other preferences', col: 12, placeholder: 'Comma separated, e.g. Foam pillow, Newspaper (Prothom Alo)' },
        { name: 'notes', label: 'Internal notes', type: 'textarea', col: 12, rows: 3, value: g.notes }
      ]),
      buttons: [
        { label: 'Cancel', onClick: mm => mm.close() },
        { label: ex ? 'Save Changes' : 'Create Guest', cls: 'btn-primary', icon: 'bi-check-lg', onClick: mm => save(mm) }
      ]
    });
    const f = m.body;
    const sync = () => {
      const v = UI.readForm(f);
      $('[data-cowrap]', f).style.display = v.type === 'Individual' ? 'none' : '';
      $('[data-blwrap]', f).style.display = v.blacklisted ? '' : 'none';
      $('[data-nidwrap] label', f).innerHTML = v.nationality === 'Bangladeshi' ? 'National ID (NID)' : 'National ID <span class="muted xs">(n/a)</span>';
    };
    f.addEventListener('change', sync); sync();
    function save(mm) {
      if (!UI.validate(f)) return;
      const v = UI.readForm(f);
      const digits = String(v.phone).replace(/\D/g, '');
      if (digits.length < 10) return UI.toast('Enter a valid mobile number (at least 10 digits).', 'error', 'Invalid phone');
      const dup = Engine.findGuestByPhone(v.phone);
      if (dup && dup.id !== (ex && ex.id)) return UI.toast(`This number already belongs to ${dup.name} (${dup.id}).`, 'error', 'Duplicate guest');
      if (v.nid && !/^(\d{10}|\d{13}|\d{17})$/.test(v.nid.replace(/\s/g, ''))) return UI.toast('Bangladeshi NID must be 10, 13 or 17 digits.', 'error', 'Invalid NID');
      if (v.nationality !== 'Bangladeshi' && !v.passport) return UI.toast('Passport number is mandatory for foreign nationals (police C-form).', 'error', 'Passport required');
      if (v.type === 'Corporate' && !v.company) return UI.toast('Enter the company name for a corporate guest.', 'error');
      if (v.blacklisted && !v.blacklistReason) return UI.toast('Select a reason for blacklisting.', 'error');
      const prefs = [...v.preferences, ...String(v.prefOther || '').split(',').map(s => s.trim()).filter(Boolean)].filter((x, i, a) => a.indexOf(x) === i);
      const data = { name: v.name, phone: v.phone, email: v.email, gender: v.gender, dob: v.dob, nationality: v.nationality, nid: v.nid.replace(/\s/g, ''), passport: v.passport.toUpperCase(), address: v.address, city: v.city, emergencyContact: v.emergencyContact, type: v.type, company: v.type === 'Individual' ? '' : v.company, vip: v.vip, blacklisted: v.blacklisted, blacklistReason: v.blacklisted ? v.blacklistReason : '', preferences: prefs, notes: v.notes };
      let gg;
      if (ex) {
        const wasBl = ex.blacklisted;
        Object.assign(ex, data); gg = ex; Store.save();
        App.log(`Guest profile updated: ${ex.name} (${ex.id}).`, 'bi-person-gear');
        if (!wasBl && ex.blacklisted) App.notify(`${ex.name} has been blacklisted — ${ex.blacklistReason}.`, 'bi-slash-circle', 'red', 'guests');
        UI.toast(`${ex.name}'s profile has been updated.`, 'success', 'Guest saved');
      } else {
        gg = Engine.createGuest(data);
        UI.toast(`${gg.name} added as ${gg.id}.`, 'success', 'Guest created');
      }
      mm.close();
      onSaved ? onSaved(gg) : (App.route === 'guests' ? App.refresh() : null);
    }
    return m;
  }

  async function deleteGuest(id, done) {
    const g = find('guests', id); if (!g) return;
    const n = DB.bookings.filter(b => b.guestId === id).length;
    if (n) return UI.toast(`${g.name} has ${n} booking(s) on record and cannot be deleted. Use blacklist instead if needed.`, 'error', 'Delete blocked');
    const ok = await UI.confirm({ title: 'Delete Guest', heading: `Delete ${g.name}?`, message: `Guest profile ${g.id} and all saved preferences will be permanently removed.`, confirmText: 'Delete', danger: true });
    if (!ok) return;
    DB.guests.splice(DB.guests.indexOf(g), 1); Store.save();
    App.log(`Guest profile deleted: ${g.name} (${g.id}).`, 'bi-trash');
    UI.toast(`${g.name} has been removed from the guest directory.`, 'success', 'Guest deleted');
    done ? done() : App.refresh();
  }

  function toggleVip(id, done) {
    const g = find('guests', id); if (!g) return;
    g.vip = !g.vip; Store.save();
    App.log(`${g.name} ${g.vip ? 'marked as VIP' : 'removed from VIP list'}.`, 'bi-star');
    UI.toast(g.vip ? `${g.name} is now a VIP guest. Front desk & housekeeping will see the VIP tag.` : `VIP status removed for ${g.name}.`, g.vip ? 'success' : 'info', 'VIP status');
    done ? done() : App.refresh();
  }

  async function toggleBlacklist(id, done) {
    const g = find('guests', id); if (!g) return;
    if (g.blacklisted) {
      const ok = await UI.confirm({ title: 'Remove from Blacklist', heading: `Restore ${g.name}?`, message: `Reason on record: <b>${esc(g.blacklistReason || '—')}</b>. The guest will be able to make bookings again.`, confirmText: 'Remove Blacklist', icon: 'bi-person-check' });
      if (!ok) return;
      g.blacklisted = false; g.blacklistReason = ''; Store.save();
      App.log(`${g.name} removed from blacklist.`, 'bi-person-check');
      UI.toast(`${g.name} has been removed from the blacklist.`, 'success', 'Blacklist');
    } else {
      const v = await UI.prompt({ title: 'Blacklist Guest', icon: 'bi-slash-circle', tone: 'red', danger: true, confirmText: 'Blacklist', message: `<b>${esc(g.name)}</b> will be flagged across bookings, check-in and front desk.`, fields: [{ name: 'reason', label: 'Reason', type: 'select', col: 12, required: true, options: BL_REASONS, placeholderOpt: 'Select reason...' }, { name: 'detail', label: 'Details', type: 'textarea', col: 12, rows: 2, placeholder: 'Incident details, dates, amounts...' }] });
      if (!v) return;
      g.blacklisted = true; g.blacklistReason = v.reason;
      if (v.detail) g.notes = ((g.notes ? g.notes + '\n' : '') + `[${fmt.date(DU.today())}] Blacklisted: ${v.detail}`);
      Store.save();
      App.log(`${g.name} blacklisted — ${v.reason}.`, 'bi-slash-circle');
      App.notify(`${g.name} has been blacklisted — ${v.reason}.`, 'bi-slash-circle', 'red', 'guests');
      UI.toast(`${g.name} has been blacklisted.`, 'warning', 'Blacklist');
    }
    done ? done() : App.refresh();
  }

  /* ======================= PROFILE DRAWER ======================= */
  function openGuest(id, tab) {
    const g = find('guests', id); if (!g) return UI.toast('Guest not found.', 'error');
    let cur = tab || 'profile';
    const m = UI.drawer({ size: 'lg', title: g.name, icon: 'bi-person-vcard', tone: 'cyan', body: '<div id="gpBody"></div>', footer: '<div id="gpFoot" class="flex wrap gap-1" style="width:100%;justify-content:flex-end"></div>' });
    const refreshAll = () => { if (!find('guests', id)) { m.close(); return App.route === 'guests' && App.refresh(); } STATS[id] = Engine.guestStats(id); draw(); if (App.route === 'guests') App.refresh(); };
    const draw = () => {
      const s = Engine.guestStats(id);
      const bs = DB.bookings.filter(b => b.guestId === id).sort((a, b) => b.checkIn.localeCompare(a.checkIn));
      const bIds = new Set(bs.map(b => b.id));
      const pays = DB.payments.filter(p => p.guestId === id || bIds.has(p.bookingId)).sort((a, b) => b.date.localeCompare(a.date));
      const cur_b = bs.find(b => b.status === 'Checked-in');
      const next_b = bs.filter(b => ['Confirmed', 'Pending'].includes(b.status) && b.checkIn >= DU.today()).sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0];
      m.setTitle(`${esc(g.name)}${UI.vip(g)}<div class="mh-sub">${g.id} · ${esc(g.type)}${g.company ? ' · ' + esc(g.company) : ''}</div>`);
      const tabs = UI.tabs([{ key: 'profile', label: 'Profile', icon: 'bi-person' }, { key: 'bookings', label: 'Booking History', icon: 'bi-journal-bookmark', count: bs.length }, { key: 'payments', label: 'Payments', icon: 'bi-cash-stack', count: pays.length }, { key: 'prefs', label: 'Preferences & Notes', icon: 'bi-heart' }], cur);
      let html = '';
      if (cur === 'profile') {
        html = `<div class="kv-grid">
          <div><div class="k">Mobile</div><div class="v">${esc(g.phone)}</div></div>
          <div><div class="k">Email</div><div class="v">${esc(g.email || '—')}</div></div>
          <div><div class="k">Gender</div><div class="v">${esc(g.gender || '—')}</div></div>
          <div><div class="k">Date of birth</div><div class="v">${g.dob ? fmt.date(g.dob) + ` <span class="xs muted">(${Math.floor(DU.diff(g.dob, DU.today()) / 365.25)} yrs)</span>` : '—'}</div></div>
          <div><div class="k">Nationality</div><div class="v">${esc(g.nationality)}</div></div>
          <div><div class="k">NID</div><div class="v mono">${esc(g.nid || '—')}</div></div>
          <div><div class="k">Passport</div><div class="v mono">${esc(g.passport || '—')}</div></div>
          <div><div class="k">Guest type</div><div class="v">${esc(g.type)}</div></div>
          <div><div class="k">Company / group</div><div class="v">${esc(g.company || '—')}</div></div>
          <div><div class="k">City</div><div class="v">${esc(g.city || '—')}</div></div>
          <div style="grid-column:span 2"><div class="k">Address</div><div class="v">${esc(g.address || '—')}</div></div>
          <div style="grid-column:span 2"><div class="k">Emergency contact</div><div class="v">${esc(g.emergencyContact || '—')}</div></div>
          <div><div class="k">Guest since</div><div class="v">${fmt.date(g.createdAt)}</div></div>
          <div><div class="k">Last visit</div><div class="v">${s.lastVisit ? fmt.date(s.lastVisit) : 'Never'}</div></div>
        </div>
        ${g.blacklisted ? `<div class="alert alert-danger mt-3"><i class="bi bi-slash-circle"></i><span><b>Blacklisted</b> — ${esc(g.blacklistReason || 'reason not recorded')}</span></div>` : ''}
        ${cur_b ? `<div class="alert alert-teal mt-3 clickable" data-bk="${cur_b.id}"><i class="bi bi-house-check"></i><span><b>Currently in-house</b> — Room ${Engine.roomNumbers(cur_b)}, departing ${fmt.date(cur_b.checkOut)} (${cur_b.id})</span></div>` : ''}
        ${next_b ? `<div class="alert alert-info mt-2 clickable" data-bk="${next_b.id}"><i class="bi bi-calendar-event"></i><span><b>Upcoming stay</b> — arriving ${fmt.date(next_b.checkIn)}, ${Engine.nights(next_b)} night(s), ${esc(Engine.roomCats(next_b))} (${next_b.id})</span></div>` : ''}`;
      } else if (cur === 'bookings') {
        html = bs.length ? `<div class="table-wrap"><table class="dt compact"><thead><tr><th>Booking</th><th>Stay</th><th>Room</th><th>Status</th><th class="num">Total</th><th class="num">Due</th></tr></thead><tbody>${bs.map(b => { const c = Engine.calc(b); return `<tr class="clickable" data-bk="${b.id}"><td><div class="fw-6">${b.id}</div><div class="xs muted">${esc(b.source)}</div></td><td class="nowrap">${fmt.dateShort(b.checkIn)} → ${fmt.dateShort(b.checkOut)}<div class="xs muted">${c.nights} night(s)</div></td><td>${Engine.roomNumbers(b)}<div class="xs muted">${esc(Engine.roomCats(b))}</div></td><td>${UI.badge(b.status)}</td><td class="num">${fmt.money(c.grandTotal)}</td><td class="num ${c.due > 0 ? 'c-red fw-6' : 'muted'}">${c.due > 0 ? fmt.money(c.due) : '—'}</td></tr>`; }).join('')}</tbody></table></div>`
          : UI.empty('bi-journal', 'No bookings yet', 'Create the first booking for this guest.');
      } else if (cur === 'payments') {
        const tot = pays.filter(p => p.status === 'Success').reduce((a, p) => a + (p.type === 'Refund' ? -p.amount : p.amount), 0);
        html = pays.length ? `<div class="flex justify-between items-center mb-2"><div class="small muted">Net received: <b class="c-green">${fmt.money(tot)}</b></div><button class="btn btn-outline btn-sm" data-gp="stmt"><i class="bi bi-printer"></i>Print statement</button></div>
          <div class="table-wrap"><table class="dt compact"><thead><tr><th>Date</th><th>Receipt</th><th>Booking</th><th>Method</th><th>Type</th><th class="num">Amount</th><th></th></tr></thead><tbody>${pays.map(p => `<tr><td class="nowrap">${fmt.dt(p.date)}</td><td class="mono small">${esc(p.receiptNo || '—')}</td><td><a href="#" data-bk="${p.bookingId}">${p.bookingId}</a></td><td>${esc(p.method)}</td><td>${UI.badge(p.type, p.type === 'Refund' ? 'purple' : 'slate', true)}</td><td class="num fw-6 ${p.type === 'Refund' ? 'c-purple' : ''}">${p.type === 'Refund' ? '−' : ''}${fmt.money(p.amount)}</td><td>${p.status === 'Success' ? `<button class="act" data-rc="${p.id}" title="Money receipt"><i class="bi bi-receipt"></i></button>` : UI.badge(p.status)}</td></tr>`).join('')}</tbody></table></div>`
          : UI.empty('bi-cash-stack', 'No payments recorded');
      } else {
        html = `<div class="lbl mb-1">Guest preferences</div>
          <div class="chips mb-3">${(g.preferences || []).length ? g.preferences.map(p => `<span class="chip"><i class="bi bi-heart-fill c-pink"></i>${esc(p)}<i class="bi bi-x" style="cursor:pointer" data-rmpref="${esc(p)}" title="Remove"></i></span>`).join('') : '<span class="small muted">No preferences recorded.</span>'}</div>
          <div class="input-group mb-3"><input class="input" id="gpPref" placeholder="Add a preference, e.g. Sea-facing room" list="gpPrefList"><datalist id="gpPrefList">${PREFS.map(p => `<option value="${esc(p)}">`).join('')}</datalist><button class="btn btn-soft" data-gp="addpref"><i class="bi bi-plus-lg"></i>Add</button></div>
          <div class="lbl mb-1">Internal notes</div>
          <div class="card mb-2"><div class="card-b small" style="white-space:pre-wrap">${g.notes ? esc(g.notes) : '<span class="muted">No notes yet.</span>'}</div></div>
          <div class="field"><textarea class="textarea" id="gpNote" rows="2" placeholder="Add a note visible to front desk staff..."></textarea></div>
          <div class="flex justify-end mt-1"><button class="btn btn-primary btn-sm" data-gp="addnote"><i class="bi bi-journal-plus"></i>Add note</button></div>
          ${g.lastRating ? `<div class="mt-3 small">Last feedback rating: <span style="color:var(--gold)">${'★'.repeat(g.lastRating)}${'☆'.repeat(5 - g.lastRating)}</span></div>` : ''}`;
      }
      $('#gpBody', m.body).innerHTML = `
        <div class="profile-hero mb-3">${UI.avatar(g.name, 'avatar-lg')}<div class="flex-1" style="min-width:0"><div class="fw-7" style="font-size:17px">${esc(g.name)}${UI.vip(g)}</div><div class="small muted">${esc(g.phone)}${g.email ? ' · ' + esc(g.email) : ''}</div><div class="chips mt-1">${UI.badge(g.type, g.type === 'Corporate' ? 'navy' : 'slate', true)}${s.repeat ? UI.badge('Repeat guest', 'green', true) : ''}${isForeign(g) ? UI.badge('Foreign national', 'blue', true) : ''}${cur_b ? UI.badge('In-house', 'teal', true) : ''}</div></div></div>
        <div class="grid g-4 mb-3" style="gap:10px">
          <div class="mini-stat"><div class="l">Stays</div><div class="v">${s.stays} <span class="xs muted">/ ${s.bookings} bookings</span></div></div>
          <div class="mini-stat"><div class="l">Room nights</div><div class="v">${s.nights}</div></div>
          <div class="mini-stat"><div class="l">Total spent</div><div class="v c-green">${fmt.moneyShort(s.spend)}</div></div>
          <div class="mini-stat"><div class="l">Outstanding</div><div class="v ${s.outstanding > 0 ? 'c-red' : ''}">${s.outstanding > 0 ? fmt.money(s.outstanding) : '—'}</div></div>
        </div>
        ${tabs}<div class="mt-3">${html}</div>`;
      $('#gpFoot', m.el).innerHTML = `
        <button class="btn btn-ghost c-red" data-gp="del" style="margin-right:auto"><i class="bi bi-trash"></i>Delete</button>
        <button class="btn btn-outline" data-gp="bl"><i class="bi bi-${g.blacklisted ? 'person-check' : 'slash-circle'}"></i>${g.blacklisted ? 'Remove Blacklist' : 'Blacklist'}</button>
        <button class="btn btn-outline" data-gp="vip"><i class="bi bi-star${g.vip ? '-fill' : ''}"></i>${g.vip ? 'Remove VIP' : 'Mark VIP'}</button>
        <button class="btn btn-outline" data-gp="edit"><i class="bi bi-pencil"></i>Edit</button>
        <button class="btn btn-primary" data-gp="book"><i class="bi bi-calendar-plus"></i>New Booking</button>`;
    };
    const onClick = e => {
      const t = e.target.closest('[data-tab]'); if (t && m.body.contains(t)) { cur = t.dataset.tab; return draw(); }
      const bk = e.target.closest('[data-bk]'); if (bk) { e.preventDefault(); return App.open.booking(bk.dataset.bk); }
      const rc = e.target.closest('[data-rc]'); if (rc) { const p = DB.payments.find(x => x.id === rc.dataset.rc); return p && Docs.receipt(p); }
      const rp = e.target.closest('[data-rmpref]'); if (rp) { g.preferences = g.preferences.filter(x => x !== rp.dataset.rmpref); Store.save(); UI.toast(`Preference "${rp.dataset.rmpref}" removed.`, 'info', 'Preferences'); return draw(); }
      const a = e.target.closest('[data-gp]'); if (!a) return;
      const k = a.dataset.gp;
      if (k === 'edit') editGuest(id, () => refreshAll());
      else if (k === 'book') { if (g.blacklisted) return UI.toast(`${g.name} is blacklisted (${g.blacklistReason || 'no reason'}). Remove the blacklist before booking.`, 'error', 'Booking blocked'); App.open.newBooking({ guestId: id }); }
      else if (k === 'vip') toggleVip(id, refreshAll);
      else if (k === 'bl') toggleBlacklist(id, refreshAll);
      else if (k === 'del') deleteGuest(id, () => { m.close(); if (App.route === 'guests') App.refresh(); });
      else if (k === 'addpref') { const v = $('#gpPref', m.body).value.trim(); if (!v) return UI.toast('Type a preference first.', 'error'); g.preferences = g.preferences || []; if (g.preferences.includes(v)) return UI.toast('This preference is already recorded.', 'info'); g.preferences.push(v); Store.save(); UI.toast(`Preference "${v}" saved to profile.`, 'success', 'Preferences'); draw(); }
      else if (k === 'addnote') { const v = $('#gpNote', m.body).value.trim(); if (!v) return UI.toast('Write a note first.', 'error'); g.notes = (g.notes ? g.notes + '\n' : '') + `[${fmt.date(DU.today())} ${DU.nowParts().time}] ${v}`; Store.save(); App.log(`Note added to ${g.name}'s profile.`, 'bi-journal-plus'); UI.toast('Note added to guest profile.', 'success'); draw(); }
      else if (k === 'stmt') guestStatement(g);
    };
    m.body.addEventListener('click', onClick);
    m.el.querySelector('.modal-f').addEventListener('click', onClick);
    draw();
    return m;
  }

  function guestStatement(g) {
    const bs = DB.bookings.filter(b => b.guestId === g.id && ['Checked-in', 'Checked-out'].includes(b.status)).sort((a, b) => a.checkIn.localeCompare(b.checkIn));
    let billed = 0, paid = 0;
    const rows = bs.map(b => { const c = Engine.calc(b); billed += c.grandTotal; paid += c.paid; return [b.invoiceNo || b.id, Engine.roomNumbers(b), fmt.date(b.checkIn) + ' → ' + fmt.date(b.checkOut), c.nights, fmt.money(c.grandTotal), fmt.money(c.paid), fmt.money(Math.max(0, c.due))]; });
    Docs.report('Guest Account Statement', `${g.name} (${g.id}) · ${g.phone}`, ['Invoice / Booking', 'Room', 'Stay', 'Nights', 'Billed', 'Paid', 'Due'], rows,
      `<div class="doc-meta"><div class="doc-box"><h4>Summary</h4><div class="row"><span>Total billed</span><span>${fmt.money(billed)}</span></div><div class="row"><span>Total paid</span><span>${fmt.money(paid)}</span></div><div class="row"><span><b>Balance</b></span><span><b>${fmt.money(Math.max(0, billed - paid))}</b></span></div></div></div>`);
  }

  App.register('guests', { title: 'Guests', sub: 'Guest CRM & profiles', render });
  App.open.guest = (id, tab) => openGuest(id, tab);
  App.open.newGuest = (onSaved) => editGuest(null, typeof onSaved === 'function' ? onSaved : null);
  App.on('g-new', () => editGuest(null));
  App.on('g-view', el => openGuest(el.dataset.id));
  App.on('g-edit', el => editGuest(el.dataset.id));
  App.on('g-book', el => { const g = find('guests', el.dataset.id); if (g && g.blacklisted) return UI.toast(`${g.name} is blacklisted. Remove the blacklist before booking.`, 'error', 'Booking blocked'); App.open.newBooking({ guestId: el.dataset.id }); });
  App.on('g-co-book', el => App.open.newBooking({ guestId: el.dataset.id }));
  App.on('g-vip', el => toggleVip(el.dataset.id));
  App.on('g-del', el => deleteGuest(el.dataset.id));
  App.on('g-co-stmt', el => companyStatement(el.dataset.id));
  App.on('g-export', () => {
    const S = buildStats();
    UI.downloadCSV('guests', ['ID', 'Name', 'Phone', 'Email', 'Nationality', 'NID', 'Passport', 'Type', 'Company', 'VIP', 'Blacklisted', 'Bookings', 'Stays', 'Total spent', 'Outstanding', 'Last visit'],
      DB.guests.map(g => { const s = S[g.id]; return [g.id, g.name, g.phone, g.email, g.nationality, g.nid, g.passport, g.type, g.company, g.vip ? 'Yes' : 'No', g.blacklisted ? 'Yes' : 'No', s.bookings, s.stays, s.spend, s.outstanding, s.lastVisit || '']; }));
    UI.toast(`${DB.guests.length} guest records exported to CSV.`, 'success', 'Export complete');
  });
})();
