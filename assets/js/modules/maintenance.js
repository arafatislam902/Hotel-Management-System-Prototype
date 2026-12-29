/* =====================================================================
   Maintenance — work orders, out-of-service rooms, technicians
   Workflow: Open → In Progress ⇄ On Hold → Completed
   ===================================================================== */
(function () {
  'use strict';
  const PRI = { Critical: 0, High: 1, Medium: 2, Low: 3 };
  const OPEN = ['Open', 'In Progress', 'On Hold'];
  const BLOCK = ['Maintenance', 'Out of Service'];
  const room = id => (id && find('rooms', id)) || null;
  const emp = id => find('employees', id);
  const techs = () => DB.employees.filter(e => e.department === 'Maintenance');
  const isOpen = m => OPEN.includes(m.status);
  const overdue = m => isOpen(m) && m.dueDate && m.dueDate < DU.today();
  const where = m => { const r = room(m.roomId); return r ? `Room ${r.number}` : (m.equipment || 'General'); };
  const whereHtml = m => { const r = room(m.roomId); return r ? `<span class="strong">Room ${r.number}</span><div class="xs muted">${esc(r.category)}</div>` : `<span class="strong"><i class="bi bi-gear-wide-connected muted"></i> ${esc(m.equipment || 'General')}</span><div class="xs muted">Equipment / Area</div>`; };
  const techName = m => (emp(m.technicianId) || {}).name || 'Unassigned';
  const dueHtml = m => m.dueDate ? `<span class="nowrap ${overdue(m) ? 'c-red fw-6' : ''}">${fmt.date(m.dueDate)}${overdue(m) ? ' <i class="bi bi-exclamation-circle"></i>' : ''}</span>` : '—';
  const month = () => DU.today().slice(0, 7);

  /* ---------- page ---------- */
  function render(view, params) {
    let tab = params.tab || 'active';
    const L = DB.maintenance;
    const open = L.filter(isOpen);
    const oos = DB.rooms.filter(r => BLOCK.includes(r.status));
    const mtdDone = L.filter(m => m.status === 'Completed' && (m.completedAt || '').slice(0, 7) === month());
    const mtdCost = sum(mtdDone, m => Number(m.actualCost) || 0);
    view.innerHTML = `
      <div class="page-head"><div><h1>Maintenance</h1><div class="ph-sub">Work orders, room blocks, technicians and maintenance costs</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-act="mt-print"><i class="bi bi-printer"></i>Work Order Sheet</button><button class="btn btn-primary" data-act="mt-new"><i class="bi bi-plus-lg"></i>New Request</button></div></div>
      ${L.some(m => isOpen(m) && m.priority === 'Critical') ? `<div class="alert alert-danger mb-3"><i class="bi bi-exclamation-octagon-fill"></i><div><b>Critical issue open:</b> ${L.filter(m => isOpen(m) && m.priority === 'Critical').map(m => `${esc(m.title)} (${esc(where(m))})`).join(' · ')}</div></div>` : ''}
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Open Requests', value: L.filter(m => m.status === 'Open').length, icon: 'bi-inbox', tone: 'blue', foot: `${open.filter(overdue).length} overdue · ${L.filter(m => m.status === 'On Hold').length} on hold` })}
        ${UI.kpi({ label: 'In Progress', value: L.filter(m => m.status === 'In Progress').length, icon: 'bi-wrench-adjustable', tone: 'amber', foot: 'Technicians working now' })}
        ${UI.kpi({ label: 'Critical / High', value: open.filter(m => ['Critical', 'High'].includes(m.priority)).length, icon: 'bi-exclamation-triangle', tone: 'red', foot: `${open.filter(m => m.priority === 'Critical').length} critical` })}
        ${UI.kpi({ label: 'Rooms Out of Order', value: oos.length, icon: 'bi-slash-circle', tone: 'slate', foot: `${oos.filter(r => r.status === 'Out of Service').length} out of service · ${oos.filter(r => r.status === 'Maintenance').length} maintenance` })}
        ${UI.kpi({ label: 'Cost This Month', value: fmt.money(mtdCost), icon: 'bi-cash-coin', tone: 'green', foot: `${mtdDone.length} jobs completed · est. ${fmt.moneyShort(sum(open, m => Number(m.estimatedCost) || 0))} pending` })}
      </div>
      <div class="card">
        ${UI.tabs([{ key: 'active', label: 'Active Requests', icon: 'bi-tools', count: open.length }, { key: 'oos', label: 'Out of Order Rooms', icon: 'bi-slash-circle', count: oos.length }, { key: 'tech', label: 'Technicians', icon: 'bi-person-gear' }, { key: 'history', label: 'History', icon: 'bi-clock-history' }], tab)}
        <div id="mtBody"></div>
      </div>`;
    const body = $('#mtBody', view);
    const draw = () => { history.replaceState(null, '', '#/maintenance?tab=' + tab); body.innerHTML = ''; ({ active: activeTab, oos: oosTab, tech: techTab, history: histTab })[tab](body); };
    UI.bindTabs(view, k => { tab = k; draw(); });
    draw();
  }

  const commonFilters = () => [
    { key: 'priority', label: 'All priorities', options: C.PRIORITIES },
    { key: 'category', label: 'All categories', options: C.MAINT_CATEGORIES },
    { key: 'technicianId', label: 'All technicians', options: techs().map(e => ({ value: e.id, label: e.name })) },
    { key: 'kind', label: 'Rooms & equipment', options: [{ value: 'room', label: 'Rooms only' }, { value: 'eq', label: 'Equipment / areas' }], test: (m, v) => v === 'room' ? !!m.roomId : !m.roomId }
  ];
  function activeTab(body) {
    UI.table(body, {
      data: () => DB.maintenance.filter(isOpen),
      search: m => m.id + ' ' + m.title + ' ' + where(m) + ' ' + techName(m) + ' ' + m.category,
      searchPlaceholder: 'Search ticket, room, equipment, technician...',
      filters: [{ key: 'status', label: 'All open statuses', options: OPEN }].concat(commonFilters()),
      defaultSort: { key: 'priority', dir: 'asc' }, pageSize: 12, exportName: 'maintenance_open', onRowClick: m => openTicket(m.id, () => App.refresh()),
      columns: [
        { key: 'id', label: 'Ticket', render: m => `<span class="strong">${m.id}</span>${m.outOfService ? '<div class="xs c-red"><i class="bi bi-slash-circle"></i> Room blocked</div>' : ''}` },
        { key: 'title', label: 'Issue', render: m => `<div class="fw-6">${esc(m.title)}</div><div class="xs muted">${esc(m.category)}</div>` },
        { key: 'where', label: 'Location', sort: m => where(m), render: whereHtml, csv: where },
        { key: 'priority', label: 'Priority', sort: m => PRI[m.priority], render: m => UI.badge(m.priority) },
        { key: 'technicianId', label: 'Technician', sort: techName, render: m => emp(m.technicianId) ? UI.person(emp(m.technicianId).name, esc(emp(m.technicianId).designation)) : '<span class="c-red small">Unassigned</span>', csv: techName },
        { key: 'reportedAt', label: 'Reported', render: m => `<span class="nowrap">${fmt.dt(m.reportedAt)}</span>` },
        { key: 'dueDate', label: 'Due', render: dueHtml },
        { key: 'estimatedCost', label: 'Est. Cost', cls: 'num', render: m => fmt.money(m.estimatedCost || 0) },
        { key: 'status', label: 'Status', render: m => UI.badge(m.status) },
        { key: 'act', label: '', sortable: false, csv: false, render: m => `<div class="act-group">${m.status === 'Open' || m.status === 'On Hold' ? `<button class="act" data-act="mt-do" data-k="start" data-id="${m.id}" title="${m.status === 'On Hold' ? 'Resume' : 'Start work'}"><i class="bi bi-play-fill"></i></button>` : ''}${m.status === 'In Progress' ? `<button class="act" data-act="mt-do" data-k="hold" data-id="${m.id}" title="Put on hold"><i class="bi bi-pause-fill"></i></button>` : ''}<button class="act" data-act="mt-do" data-k="complete" data-id="${m.id}" title="Complete"><i class="bi bi-check2-circle"></i></button><button class="act" data-act="mt-edit" data-id="${m.id}" title="Edit"><i class="bi bi-pencil"></i></button></div>` }
      ]
    });
  }
  function histTab(body) {
    UI.table(body, {
      data: () => DB.maintenance.filter(m => m.status === 'Completed'),
      search: m => m.id + ' ' + m.title + ' ' + where(m) + ' ' + techName(m), searchPlaceholder: 'Search history...',
      filters: commonFilters(),
      defaultSort: { key: 'completedAt', dir: 'desc' }, pageSize: 12, exportName: 'maintenance_history', onRowClick: m => openTicket(m.id, () => App.refresh()),
      footer: rows => `<tr><td colspan="6" class="fw-6">${rows.length} jobs</td><td class="num">${fmt.money(sum(rows, m => Number(m.estimatedCost) || 0))}</td><td class="num fw-7">${fmt.money(sum(rows, m => Number(m.actualCost) || 0))}</td></tr>`,
      columns: [
        { key: 'completedAt', label: 'Completed', render: m => `<span class="nowrap">${fmt.dt(m.completedAt)}</span>` },
        { key: 'id', label: 'Ticket', render: m => `<span class="strong">${m.id}</span>` },
        { key: 'title', label: 'Issue', render: m => `<div class="fw-6">${esc(m.title)}</div><div class="xs muted">${esc(m.category)}</div>` },
        { key: 'where', label: 'Location', sort: m => where(m), render: whereHtml, csv: where },
        { key: 'technicianId', label: 'Technician', sort: techName, render: m => esc(techName(m)), csv: techName },
        { key: 'days', label: 'Turnaround', cls: 'num', sort: m => m.completedAt ? DU.diff(m.reportedAt.slice(0, 10), m.completedAt.slice(0, 10)) : 0, render: m => { if (!m.completedAt) return '—'; const d = DU.diff(m.reportedAt.slice(0, 10), m.completedAt.slice(0, 10)); return d <= 0 ? 'Same day' : d + ' day' + (d > 1 ? 's' : ''); } },
        { key: 'estimatedCost', label: 'Estimate', cls: 'num', render: m => fmt.money(m.estimatedCost || 0) },
        { key: 'actualCost', label: 'Actual', cls: 'num', render: m => { const v = Number(m.actualCost) || 0, e = Number(m.estimatedCost) || 0; return `<span class="fw-6 ${e && v > e ? 'c-red' : ''}">${fmt.money(v)}</span>`; } }
      ]
    });
  }
  function oosTab(body) {
    const rooms = DB.rooms.filter(r => BLOCK.includes(r.status)).sort((a, b) => Number(a.number) - Number(b.number));
    if (!rooms.length) { body.innerHTML = `<div class="card-b">${UI.empty('bi-check2-circle', 'All rooms are in service', 'No rooms are currently blocked for maintenance or out of service.')}</div>`; return; }
    const T = DU.today();
    body.innerHTML = `<div class="card-b"><div class="ops-grid">${rooms.map(r => {
      const tk = DB.maintenance.filter(m => m.roomId === r.id && isOpen(m)).sort((a, b) => PRI[a.priority] - PRI[b.priority]);
      const due = tk.map(m => m.dueDate).filter(Boolean).sort().pop();
      const days = due ? Math.max(1, DU.diff(T, due)) : 1;
      const up = DB.bookings.filter(b => ['Pending', 'Confirmed'].includes(b.status) && b.rooms.some(x => x.roomId === r.id) && b.checkIn <= (due || T));
      return `<div class="card mt-oos"><div class="card-b">
        <div class="flex items-center justify-between"><div><div class="fw-7" style="font-size:20px">Room ${r.number}</div><div class="xs muted">${esc(r.category)} · ${esc(r.wing)}</div></div>${UI.badge(r.status)}</div>
        ${tk.length ? tk.map(m => `<div class="list-item mt-2" data-act="mt-view" data-id="${m.id}" style="cursor:pointer"><div class="li-ic tone-${m.priority === 'Critical' ? 'red' : m.priority === 'High' ? 'orange' : 'amber'}"><i class="bi bi-tools"></i></div><div class="flex-1" style="min-width:0"><div class="small fw-6">${esc(m.title)}</div><div class="xs muted">${m.id} · ${esc(techName(m))} · ${m.status}</div></div>${UI.badge(m.priority)}</div>`).join('') : '<div class="alert alert-warn mt-2"><i class="bi bi-info-circle"></i><div class="small">No open ticket — room blocked manually.</div></div>'}
        <div class="kv-grid mt-2 small"><div><span class="muted">Expected back</span><div class="fw-6">${due ? fmt.date(due) : 'Not set'}</div></div><div><span class="muted">Est. revenue impact</span><div class="fw-6 c-red">${fmt.money(days * (r.basePrice || 0))}</div></div></div>
        ${up.length ? `<div class="alert alert-danger mt-2"><i class="bi bi-calendar-x"></i><div class="small">${up.length} reservation(s) assigned before the expected return date — move guests to another room.</div></div>` : ''}
        <div class="flex gap-1 mt-2 wrap"><button class="btn btn-sm btn-outline" data-act="mt-room" data-id="${r.id}"><i class="bi bi-door-open"></i>Room</button>${tk.length ? `<button class="btn btn-sm btn-outline" data-act="mt-do" data-k="complete" data-id="${tk[0].id}"><i class="bi bi-check2-circle"></i>Complete</button>` : ''}<button class="btn btn-sm btn-success" data-act="mt-release" data-id="${r.id}"><i class="bi bi-check-circle"></i>Mark Available</button></div>
      </div></div>`;
    }).join('')}</div></div>`;
  }
  function techTab(body) {
    body.innerHTML = `<div class="card-b"><div class="ops-grid">${techs().map(e => {
      const mine = DB.maintenance.filter(m => m.technicianId === e.id);
      const op = mine.filter(isOpen), done = mine.filter(m => m.status === 'Completed');
      const mtd = done.filter(m => (m.completedAt || '').slice(0, 7) === month());
      return `<div class="card"><div class="card-b"><div class="flex items-center gap-2">${UI.avatar(e.name, 'avatar-lg')}<div class="flex-1"><div class="fw-7">${esc(e.name)}</div><div class="xs muted">${esc(e.designation)} · ${esc((e.shift || '').split(' (')[0])} shift</div><div class="mt-1">${UI.badge(e.status)}</div></div></div>
        <div class="grid g-3 mt-3" style="gap:6px;text-align:center"><div><div class="fw-7">${op.length}</div><div class="xs muted">Open jobs</div></div><div><div class="fw-7 c-green">${done.length}</div><div class="xs muted">Completed</div></div><div><div class="fw-7">${fmt.moneyShort(sum(mtd, m => Number(m.actualCost) || 0))}</div><div class="xs muted">Cost MTD</div></div></div>
        ${e.status !== 'Active' ? `<div class="alert alert-warn mt-2"><i class="bi bi-person-dash"></i><div class="small">${esc(e.status)} — ${op.length ? 'reassign open jobs' : 'no open jobs'}.</div></div>` : ''}
        <div class="mt-2">${op.slice(0, 5).map(m => `<div class="flex items-center justify-between gap-2 small" style="padding:5px 0;border-bottom:1px dashed var(--border);cursor:pointer" data-act="mt-view" data-id="${m.id}"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(where(m))} · ${esc(m.title)}</span>${UI.badge(m.status)}</div>`).join('') || '<div class="xs muted">No open jobs</div>'}</div>
      </div></div>`;
    }).join('')}</div></div>`;
  }

  /* ---------- create / edit ---------- */
  function ticketForm(id, prefill = {}, done) {
    const m0 = id ? find('maintenance', id) : null;
    const v = m0 || Object.assign({ roomId: '', equipment: '', title: '', category: 'Electrical', priority: 'Medium', technicianId: 'EMP-014', estimatedCost: '', dueDate: DU.add(DU.today(), 2), description: '' }, prefill);
    const kind = v.roomId || !v.equipment ? 'room' : 'eq';
    const r0 = room(v.roomId);
    const blockNow = r0 && BLOCK.includes(r0.status) ? r0.status : (prefill.block || '');
    const roomOpts = DB.rooms.slice().sort((a, b) => Number(a.number) - Number(b.number)).map(r => ({ value: r.id, label: `${r.number} — ${r.category} (${r.status})` }));
    const fields = [
      { section: 'Location', icon: 'bi-geo-alt' },
      { name: 'kind', label: 'Request for', type: 'select', col: 4, value: kind, options: [{ value: 'room', label: 'Guest room' }, { value: 'eq', label: 'Equipment / public area' }] },
      { name: 'roomId', label: 'Room', type: 'select', col: 8, value: v.roomId, placeholderOpt: 'Select room', options: roomOpts, wrapAttrs: `data-k="room"${kind === 'eq' ? ' hidden' : ''}` },
      { name: 'equipment', label: 'Equipment / area', col: 8, value: v.equipment, placeholder: 'e.g. Passenger Lift #1, Pool pump room', wrapAttrs: `data-k="eq"${kind === 'room' ? ' hidden' : ''}` },
      { section: 'Issue', icon: 'bi-tools' },
      { name: 'title', label: 'Issue title', col: 12, required: true, value: v.title, placeholder: 'e.g. AC not cooling, bathroom leakage' },
      { name: 'category', label: 'Category', type: 'select', col: 4, value: v.category, options: C.MAINT_CATEGORIES },
      { name: 'priority', label: 'Priority', type: 'select', col: 4, value: v.priority, options: C.PRIORITIES },
      { name: 'technicianId', label: 'Assign technician', type: 'select', col: 4, value: v.technicianId, options: [{ value: '', label: 'Unassigned' }].concat(techs().map(e => ({ value: e.id, label: `${e.name}${e.status !== 'Active' ? ' (' + e.status + ')' : ''}` }))) },
      { name: 'estimatedCost', label: 'Estimated cost', type: 'money', col: 4, value: v.estimatedCost, min: 0 },
      { name: 'dueDate', label: 'Target completion', type: 'date', col: 4, value: v.dueDate, required: true },
      { name: 'block', label: 'Room availability', type: 'select', col: 4, value: blockNow, options: [{ value: '', label: 'Keep room sellable' }, { value: 'Maintenance', label: 'Block — Maintenance' }, { value: 'Out of Service', label: 'Block — Out of Service' }], wrapAttrs: `data-k="room"${kind === 'eq' ? ' hidden' : ''}` },
      { name: 'description', label: 'Description / notes', type: 'textarea', col: 12, rows: 3, value: v.description, placeholder: 'Describe the problem, parts required, access instructions...' },
      `<div class="col-12" id="mtWarn"></div>`
    ];
    UI.modal({
      title: m0 ? `Edit ${m0.id}` : 'New Maintenance Request', sub: m0 ? esc(m0.title) : 'Log a fault, assign a technician and optionally block the room', icon: 'bi-tools', size: 'lg',
      body: UI.form(fields),
      buttons: [{ label: 'Cancel', cls: 'btn-outline', onClick: m => m.close() }, { label: m0 ? 'Save Changes' : 'Create Request', cls: 'btn-primary', icon: 'bi-check-lg', onClick: m => save(m) }],
      onOpen: m => {
        const f = m.body;
        const kindSel = $('[name=kind]', f), roomSel = $('[name=roomId]', f), blockSel = $('[name=block]', f), warn = $('#mtWarn', f);
        const upd = () => {
          const k = kindSel.value;
          $$('[data-k]', f).forEach(el => el.hidden = el.dataset.k !== k);
          const r = room(roomSel.value);
          let w = '';
          if (k === 'room' && r) {
            const cb = Engine.currentBooking(r.id);
            if (cb && blockSel.value) w += `<div class="alert alert-warn"><i class="bi bi-person-fill-exclamation"></i><div class="small">Room ${r.number} is occupied by <b>${esc((Engine.guest(cb) || {}).name || 'a guest')}</b> — it cannot be blocked until the guest checks out or moves. The ticket will be logged without blocking.</div></div>`;
            const up = DB.bookings.filter(b => ['Pending', 'Confirmed'].includes(b.status) && b.rooms.some(x => x.roomId === r.id) && b.checkIn <= ($('[name=dueDate]', f).value || DU.today()));
            if (blockSel.value && up.length) w += `<div class="alert alert-danger mt-1"><i class="bi bi-calendar-x"></i><div class="small">${up.length} reservation(s) arrive before the target date (${up.map(b => b.id).join(', ')}). Move them to another room after blocking.</div></div>`;
          }
          warn.innerHTML = w;
        };
        [kindSel, roomSel, blockSel, $('[name=dueDate]', f)].forEach(el => el.addEventListener('change', upd));
        upd();
      }
    });
    function save(m) {
      if (!UI.validate(m.body)) return;
      const d = UI.readForm(m.body);
      if (d.kind === 'room' && !d.roomId) return UI.toast('Select the room for this request.', 'error');
      if (d.kind === 'eq' && !d.equipment.trim()) return UI.toast('Enter the equipment or area name.', 'error');
      const rec = m0 || { id: 'MT-' + Seq.next('mt', 400), status: 'Open', actualCost: 0, reportedAt: DU.now(), completedAt: null, reportedBy: 'EMP-001', notes: '' };
      Object.assign(rec, { roomId: d.kind === 'room' ? d.roomId : null, equipment: d.kind === 'eq' ? d.equipment.trim() : '', title: d.title.trim(), category: d.category, priority: d.priority, technicianId: d.technicianId, estimatedCost: Number(d.estimatedCost) || 0, dueDate: d.dueDate, description: d.description });
      if (!m0) DB.maintenance.push(rec);
      let msg = '';
      const r = room(rec.roomId);
      if (r) {
        if (d.block && r.status !== d.block) {
          if (Engine.currentBooking(r.id)) msg = ' Room is occupied — not blocked.';
          else { Engine.setRoomStatus(r.id, d.block, rec.title); rec.outOfService = true; msg = ` Room ${r.number} marked ${d.block}.`; }
        } else if (!d.block && BLOCK.includes(r.status) && m0) {
          rec.outOfService = false;
          msg = ` Room ${r.number} remains ${r.status} — use Mark Available when ready.`;
        } else rec.outOfService = !!d.block && BLOCK.includes(r.status);
      } else rec.outOfService = false;
      if (!m0) {
        App.log(`Maintenance request ${rec.id} created: ${rec.title} (${where(rec)}).`, 'bi-tools');
        if (['Critical', 'High'].includes(rec.priority)) App.notify(`${rec.priority} maintenance: ${rec.title} — ${where(rec)}.`, 'bi-exclamation-triangle', 'red', 'maintenance');
      }
      Store.save();
      m.close();
      UI.toast((m0 ? `${rec.id} updated.` : `${rec.id} created and assigned to ${techName(rec)}.`) + msg, 'success', m0 ? 'Request updated' : 'Maintenance request logged');
      (done || App.refresh)();
    }
  }

  /* ---------- workflow ---------- */
  function start(m, done) {
    if (!m.technicianId) m.technicianId = 'EMP-014';
    const was = m.status;
    m.status = 'In Progress';
    m.notes = (m.notes ? m.notes + '\n' : '') + `${fmt.dt(DU.now())} — ${was === 'On Hold' ? 'Resumed' : 'Work started'} by ${techName(m)}`;
    App.log(`${m.id} ${was === 'On Hold' ? 'resumed' : 'started'} — ${m.title}.`, 'bi-wrench-adjustable');
    Store.save(); UI.toast(`${m.id} is now in progress (${techName(m)}).`, 'success', was === 'On Hold' ? 'Work resumed' : 'Work started'); done && done();
  }
  async function hold(m, done) {
    const v = await UI.prompt({ title: `Put ${m.id} On Hold`, icon: 'bi-pause-circle', confirmText: 'Put On Hold', fields: [{ name: 'reason', label: 'Reason', type: 'select', col: 12, options: ['Waiting for spare parts', 'Waiting for vendor', 'Guest in room', 'Budget approval required', 'Other'] }, { name: 'note', label: 'Note', col: 12, placeholder: 'Optional details' }] });
    if (!v) return;
    m.status = 'On Hold';
    m.notes = (m.notes ? m.notes + '\n' : '') + `${fmt.dt(DU.now())} — On hold: ${v.reason}${v.note ? ' (' + v.note + ')' : ''}`;
    App.log(`${m.id} put on hold: ${v.reason}.`, 'bi-pause-circle');
    Store.save(); UI.toast(`${m.id} on hold — ${v.reason}.`, 'warning', 'On hold'); done && done();
  }
  async function complete(m, done) {
    const r = room(m.roomId);
    const blocked = r && BLOCK.includes(r.status);
    const others = r ? DB.maintenance.filter(x => x.roomId === r.id && x.id !== m.id && isOpen(x) && x.outOfService) : [];
    const occ = r && Engine.currentBooking(r.id);
    const v = await UI.prompt({
      title: `Complete ${m.id}`, icon: 'bi-check2-circle', tone: 'green', confirmText: 'Complete Work Order',
      message: `<b>${esc(m.title)}</b> · ${esc(where(m))}${m.estimatedCost ? ` · estimate ${fmt.money(m.estimatedCost)}` : ''}`,
      fields: [
        { name: 'actualCost', label: 'Actual cost', type: 'money', col: 12, value: m.actualCost || m.estimatedCost || 0, min: 0, required: true },
        ...(r && !occ ? [{ name: 'after', label: `Room ${r.number} after completion`, type: 'select', col: 12, value: blocked ? (others.length ? 'keep' : 'Available') : 'keep', options: [{ value: 'Available', label: 'Mark room Available (ready to sell)' }, { value: 'Dirty', label: 'Send to Housekeeping (mark Dirty)' }, { value: 'keep', label: blocked ? `Keep ${r.status}` : `No change (${r.status})` }], hint: others.length ? `${others.length} other blocking ticket(s) still open for this room.` : '' }] : []),
        { name: 'note', label: 'Work done / resolution', type: 'textarea', col: 12, rows: 2, placeholder: 'e.g. Replaced compressor capacitor, tested OK' }
      ]
    });
    if (!v) return;
    m.status = 'Completed'; m.completedAt = DU.now(); m.actualCost = Number(v.actualCost) || 0; m.outOfService = false;
    m.notes = (m.notes ? m.notes + '\n' : '') + `${fmt.dt(DU.now())} — Completed${v.note ? ': ' + v.note : ''}`;
    let extra = '';
    if (r && v.after && v.after !== 'keep') {
      if (v.after === 'Available') {
        const res = Engine.setRoomStatus(r.id, 'Available', 'maintenance completed ' + m.id);
        if (res.ok) { r.hkStatus = 'Inspected'; extra = ` Room ${r.number} is now ${r.status}.`; } else extra = ' ' + res.error;
      } else {
        Engine.setRoomStatus(r.id, 'Dirty', 'maintenance completed ' + m.id);
        Engine.createHkTask(r.id, 'Deep Cleaning', 'High', 'After maintenance ' + m.id);
        extra = ` Room ${r.number} sent to housekeeping.`;
      }
    }
    App.log(`${m.id} completed — ${m.title} (${fmt.money(m.actualCost)}).`, 'bi-check2-circle');
    Store.save(); UI.toast(`${m.id} completed. Actual cost ${fmt.money(m.actualCost)}.${extra}`, 'success', 'Work order completed'); done && done();
  }
  function act(kind, m, done) {
    if (!m) return;
    if (kind === 'start') return start(m, done);
    if (kind === 'hold') return hold(m, done);
    if (kind === 'complete') return complete(m, done);
  }

  /* ---------- detail drawer ---------- */
  function openTicket(id, done) {
    const m = find('maintenance', id); if (!m) return UI.toast('Ticket not found.', 'error');
    const after = () => { d.close(); done ? done() : App.refresh(); };
    const r = room(m.roomId), e = emp(m.technicianId), rep = emp(m.reportedBy);
    const steps = ['Open', 'In Progress', 'Completed'];
    const idx = m.status === 'On Hold' ? 1 : steps.indexOf(m.status);
    const d = UI.drawer({
      title: m.id, sub: esc(m.title), icon: 'bi-tools', tone: m.priority === 'Critical' ? 'red' : 'teal',
      body: `
        <div class="flex gap-1 wrap mb-3">${UI.badge(m.status)} ${UI.badge(m.priority)} <span class="badge b-slate no-dot">${esc(m.category)}</span>${overdue(m) ? ' <span class="badge b-red">Overdue</span>' : ''}${m.outOfService ? ' <span class="badge b-red no-dot"><i class="bi bi-slash-circle"></i> Room blocked</span>' : ''}</div>
        <div class="mt-steps mb-3">${steps.map((s, i) => `<div class="mt-step ${i < idx || m.status === 'Completed' ? 'done' : i === idx ? 'on' : ''}"><span>${i < idx || m.status === 'Completed' ? '<i class="bi bi-check"></i>' : i + 1}</span>${i === 1 && m.status === 'On Hold' ? 'On Hold' : s}</div>`).join('')}</div>
        <div class="kv-grid">
          <div><span class="muted small">Location</span><div class="fw-6">${esc(where(m))}${r ? ` <span class="xs muted">(${esc(r.category)} · now ${esc(r.status)})</span>` : ''}</div></div>
          <div><span class="muted small">Technician</span><div class="fw-6">${e ? esc(e.name) + ` <span class="xs muted">${esc(e.designation)}</span>` : 'Unassigned'}</div></div>
          <div><span class="muted small">Reported</span><div class="fw-6">${fmt.dt(m.reportedAt)}</div><div class="xs muted">by ${esc((rep || {}).name || '—')}</div></div>
          <div><span class="muted small">Target date</span><div class="fw-6">${dueHtml(m)}</div></div>
          <div><span class="muted small">Estimated cost</span><div class="fw-6">${fmt.money(m.estimatedCost || 0)}</div></div>
          <div><span class="muted small">Actual cost</span><div class="fw-6">${m.status === 'Completed' ? fmt.money(m.actualCost || 0) : '—'}</div></div>
          ${m.completedAt ? `<div><span class="muted small">Completed</span><div class="fw-6">${fmt.dt(m.completedAt)}</div></div>` : ''}
        </div>
        ${m.description ? `<div class="mt-3"><div class="small muted mb-1">Description</div><div class="small">${esc(m.description)}</div></div>` : ''}
        <div class="mt-3"><div class="small muted mb-1">Activity</div>${(m.notes || '').split('\n').filter(Boolean).map(n => `<div class="small" style="padding:4px 0;border-bottom:1px dashed var(--border)"><i class="bi bi-dot"></i>${esc(n)}</div>`).join('') || `<div class="xs muted">Logged ${fmt.rel(m.reportedAt)} — no updates yet.</div>`}</div>
        ${r && BLOCK.includes(r.status) && m.status === 'Completed' ? `<div class="alert alert-warn mt-3"><i class="bi bi-info-circle"></i><div class="small">Room ${r.number} is still <b>${r.status}</b>. Return it to sale when ready.</div></div>` : ''}`,
      footer: `<div class="mf-left">${isOpen(m) ? '' : `<button class="btn btn-ghost btn-sm c-red" id="mdDel"><i class="bi bi-trash"></i>Delete</button>`}${r ? `<button class="btn btn-ghost btn-sm" id="mdRoom"><i class="bi bi-door-open"></i>Room ${r.number}</button>` : ''}</div>
        <button class="btn btn-outline" id="mdPrint"><i class="bi bi-printer"></i>Print</button>
        ${isOpen(m) ? `<button class="btn btn-outline" id="mdEdit"><i class="bi bi-pencil"></i>Edit</button>` : ''}
        ${m.status === 'In Progress' ? `<button class="btn btn-outline" id="mdHold"><i class="bi bi-pause-fill"></i>Hold</button>` : ''}
        ${['Open', 'On Hold'].includes(m.status) ? `<button class="btn btn-teal" id="mdStart"><i class="bi bi-play-fill"></i>${m.status === 'On Hold' ? 'Resume' : 'Start Work'}</button>` : ''}
        ${isOpen(m) ? `<button class="btn btn-success" id="mdDone"><i class="bi bi-check2-circle"></i>Complete</button>` : ''}
        ${r && BLOCK.includes(r.status) && !isOpen(m) ? `<button class="btn btn-success" id="mdAvail"><i class="bi bi-check-circle"></i>Mark Room Available</button>` : ''}`
    });
    const on = (sel, fn) => { const b = d.el.querySelector(sel); if (b) b.onclick = fn; };
    on('#mdStart', () => start(m, after));
    on('#mdHold', () => hold(m, after));
    on('#mdDone', () => complete(m, after));
    on('#mdEdit', () => { d.close(); ticketForm(m.id, {}, done); });
    on('#mdRoom', () => { d.close(); App.open.room && App.open.room(r.id); });
    on('#mdPrint', () => printOrder(m));
    on('#mdAvail', () => releaseRoom(r, after));
    on('#mdDel', async () => {
      if (!(await UI.confirm({ title: 'Delete ticket', heading: `Delete ${m.id}?`, message: 'The work order and its cost record will be removed from history.', confirmText: 'Delete', danger: true }))) return;
      DB.maintenance = DB.maintenance.filter(x => x.id !== m.id); Store.save(); UI.toast(`${m.id} deleted.`); after();
    });
    return d;
  }
  function releaseRoom(r, done) {
    if (window.RoomUI && RoomUI.markAvailable) return RoomUI.markAvailable(r, done);
    const res = Engine.setRoomStatus(r.id, 'Available', 'returned to service');
    if (!res.ok) return UI.toast(res.error, 'error');
    Store.save(); UI.toast(`Room ${r.number} is now ${r.status}.`, 'success'); done && done();
  }
  function printOrder(m) {
    const r = room(m.roomId);
    Docs.report(`Work Order ${m.id}`, `${m.title} · ${where(m)}`, ['Field', 'Detail'], [
      ['Location', where(m) + (r ? ' — ' + r.category : '')], ['Category', m.category], ['Priority', m.priority], ['Status', m.status],
      ['Technician', techName(m)], ['Reported', fmt.dt(m.reportedAt)], ['Target date', m.dueDate ? fmt.date(m.dueDate) : '—'],
      ['Estimated cost', fmt.money(m.estimatedCost || 0)], ['Actual cost', m.status === 'Completed' ? fmt.money(m.actualCost || 0) : '—'], ['Description', m.description || '—']
    ], `<div class="doc-meta"><div class="doc-box"><h4>Technician sign-off</h4><div class="row"><span>Signature</span><span>____________________</span></div><div class="row"><span>Date</span><span>____________</span></div></div><div class="doc-box"><h4>Approved by</h4><div class="row"><span>Chief Engineer</span><span>____________________</span></div><div class="row"><span>Housekeeping check</span><span>____________</span></div></div></div>`);
  }
  function printSheet() {
    const list = DB.maintenance.filter(isOpen).sort((a, b) => PRI[a.priority] - PRI[b.priority]);
    Docs.report('Maintenance Work Order Sheet', fmt.dateLong(DU.today()) + ' · ' + list.length + ' open work orders', ['Ticket', 'Issue', 'Location', 'Priority', 'Technician', 'Due', 'Status', 'Est. Cost'],
      list.map(m => [m.id, m.title, where(m), m.priority, techName(m), m.dueDate ? fmt.date(m.dueDate) : '—', m.status, fmt.money(m.estimatedCost || 0)]));
  }

  /* ---------- registration ---------- */
  App.register('maintenance', { title: 'Maintenance', sub: 'Work orders & room blocks', render });
  App.open.newMaintenance = (prefill = {}, done) => ticketForm(null, prefill || {}, done);
  App.open.maintenance = (id, done) => openTicket(id, done);
  App.on('mt-new', () => ticketForm(null, {}));
  App.on('mt-edit', el => ticketForm(el.dataset.id, {}));
  App.on('mt-view', el => openTicket(el.dataset.id, () => App.refresh()));
  App.on('mt-do', el => act(el.dataset.k, find('maintenance', el.dataset.id), () => App.refresh()));
  App.on('mt-room', el => App.open.room && App.open.room(el.dataset.id));
  App.on('mt-release', el => releaseRoom(find('rooms', el.dataset.id), () => App.refresh()));
  App.on('mt-print', () => printSheet());
})();
