/* =====================================================================
   Housekeeping — cleaning board, tasks, staff workload, history
   Room status sync: Dirty → Cleaning → Clean (Available) → Inspected
   ===================================================================== */
(function () {
  'use strict';
  const TYPES = ['Checkout Cleaning', 'Stayover Service', 'Deep Cleaning', 'Turndown Service', 'Linen Change', 'Inspection Only'];
  const PRI = { Critical: 0, High: 1, Medium: 2, Low: 3 };
  const room = id => find('rooms', id) || { number: '?', category: '', status: '' };
  const emp = id => find('employees', id);
  const hkStaff = () => DB.employees.filter(e => e.department === 'Housekeeping' && e.status === 'Active');
  const isOpen = t => ['Dirty', 'Cleaning', 'Clean'].includes(t.status);
  const occupied = rid => !!Engine.currentBooking(rid);
  const arrivalToday = rid => DB.bookings.some(b => ['Pending', 'Confirmed'].includes(b.status) && b.checkIn === DU.today() && b.rooms.some(x => x.roomId === rid));
  const mins = (a, b) => { if (!a || !b) return null; const d = DU.diff(a.slice(0, 10), b.slice(0, 10)); return d * 1440 + (Number(b.slice(11, 13)) * 60 + Number(b.slice(14, 16))) - (Number(a.slice(11, 13)) * 60 + Number(a.slice(14, 16))); };

  /* keep tasks in line with room statuses */
  function sync() {
    DB.rooms.forEach(r => { if (['Dirty', 'Cleaning'].includes(r.status)) { const t = Engine.createHkTask(r.id, 'Checkout Cleaning', arrivalToday(r.id) ? 'High' : 'Medium', ''); if (r.status === 'Cleaning' && t.status === 'Dirty') { t.status = 'Cleaning'; t.startedAt = t.startedAt || DU.now(); } } });
    DB.hkTasks.forEach(t => {
      const r = find('rooms', t.roomId); if (!r) return;
      if (['Dirty', 'Cleaning'].includes(t.status) && ['Available', 'Reserved'].includes(r.status) && t.type === 'Checkout Cleaning') { t.status = 'Clean'; t.completedAt = t.completedAt || DU.now(); }
    });
  }

  function render(view, params) {
    sync();
    let tab = params.tab || 'board';
    const T = DU.today();
    const tasks = DB.hkTasks;
    const open = tasks.filter(isOpen);
    const inspToday = tasks.filter(t => t.status === 'Inspected' && (t.inspectedAt || '').slice(0, 10) === T);
    const doneToday = tasks.filter(t => t.completedAt && t.completedAt.slice(0, 10) === T);
    const turn = doneToday.map(t => mins(t.startedAt, t.completedAt)).filter(x => x != null && x > 0);
    view.innerHTML = `
      <div class="page-head"><div><h1>Housekeeping</h1><div class="ph-sub">Room cleaning, assignments, inspections and housekeeping history</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-act="hk-print"><i class="bi bi-printer"></i>Task Sheet</button><button class="btn btn-outline" data-act="hk-maint"><i class="bi bi-tools"></i>Maintenance Request</button><button class="btn btn-gold" data-act="hk-auto"><i class="bi bi-magic"></i>Auto-assign</button><button class="btn btn-primary" data-act="hk-new"><i class="bi bi-plus-lg"></i>New Task</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Dirty Rooms', value: DB.rooms.filter(r => r.status === 'Dirty').length, icon: 'bi-bucket', tone: 'orange', foot: `${open.filter(t => t.status === 'Dirty' && t.type === 'Stayover Service').length} stayovers · ${open.filter(t => t.status === 'Dirty' && !t.assignedTo).length} unassigned` })}
        ${UI.kpi({ label: 'Cleaning in Progress', value: open.filter(t => t.status === 'Cleaning').length, icon: 'bi-stars', tone: 'amber', foot: 'Attendants currently in rooms' })}
        ${UI.kpi({ label: 'Clean — Awaiting Inspection', value: open.filter(t => t.status === 'Clean').length, icon: 'bi-check2-square', tone: 'teal', foot: 'Supervisor sign-off pending' })}
        ${UI.kpi({ label: 'Inspected Today', value: inspToday.length, icon: 'bi-patch-check', tone: 'green', foot: `${doneToday.length} rooms cleaned today` })}
        ${UI.kpi({ label: 'Staff on Duty', value: hkStaff().length, icon: 'bi-people', tone: 'blue', foot: turn.length ? `Avg. turnaround ${Math.round(turn.reduce((a, b) => a + b, 0) / turn.length)} min` : 'Housekeeping team' })}
      </div>
      <div class="card">
        ${UI.tabs([{ key: 'board', label: 'Cleaning Board', icon: 'bi-kanban', count: open.length }, { key: 'tasks', label: 'All Tasks', icon: 'bi-list-check' }, { key: 'staff', label: 'Staff Assignment', icon: 'bi-person-badge' }, { key: 'rooms', label: 'Room Status', icon: 'bi-door-open' }, { key: 'history', label: 'History', icon: 'bi-clock-history' }], tab)}
        <div id="hkBody"></div>
      </div>`;
    const body = $('#hkBody', view);
    const draw = () => { history.replaceState(null, '', '#/housekeeping?tab=' + tab); body.innerHTML = ''; ({ board, tasks: taskTab, staff: staffTab, rooms: roomTab, history: histTab })[tab](body); };
    UI.bindTabs(view, k => { tab = k; draw(); });
    draw();
  }

  /* ---------- board ---------- */
  const bst = { floor: '', staff: '' };
  function board(body) {
    const T = DU.today();
    body.innerHTML = `<div class="dt-toolbar"><select id="bFloor"><option value="">All floors</option>${DB.floors.filter(f => DB.rooms.some(r => r.floorId === f.id)).sort((a, b) => a.number - b.number).map(f => `<option value="${f.id}" ${bst.floor === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
      <select id="bStaff"><option value="">All attendants</option><option value="__none" ${bst.staff === '__none' ? 'selected' : ''}>Unassigned</option>${hkStaff().map(e => `<option value="${e.id}" ${bst.staff === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select>
      <div class="dt-spacer"></div><span class="small muted"><i class="bi bi-lightning-charge c-gold"></i> Rooms with arrivals today are prioritised</span></div><div class="card-b"><div class="kitchen-board" id="bBoard"></div></div>`;
    const draw = () => {
      const pass = t => { const r = room(t.roomId); return (!bst.floor || r.floorId === bst.floor) && (!bst.staff || (bst.staff === '__none' ? !t.assignedTo : t.assignedTo === bst.staff)); };
      const cols = [
        ['Dirty', 'bi-bucket', 'orange', DB.hkTasks.filter(t => t.status === 'Dirty')],
        ['Cleaning', 'bi-stars', 'amber', DB.hkTasks.filter(t => t.status === 'Cleaning')],
        ['Clean', 'bi-check2-square', 'teal', DB.hkTasks.filter(t => t.status === 'Clean')],
        ['Inspected', 'bi-patch-check', 'green', DB.hkTasks.filter(t => t.status === 'Inspected' && (t.inspectedAt || '').slice(0, 10) === T)]
      ];
      $('#bBoard', body).innerHTML = cols.map(([name, ic, tone, list]) => {
        list = list.filter(pass).sort((a, b) => (arrivalToday(b.roomId) - arrivalToday(a.roomId)) || (PRI[a.priority] - PRI[b.priority]) || (a.createdAt || '').localeCompare(b.createdAt || ''));
        return `<div class="kb-col"><div class="kb-col-h"><span><i class="bi ${ic} c-${tone === 'amber' ? 'gold' : tone}"></i> ${name === 'Clean' ? 'Clean (to inspect)' : name}</span><span class="badge b-${tone} no-dot">${list.length}</span></div>
          ${list.slice(0, 40).map(t => card(t)).join('') || `<div class="xs muted text-center" style="padding:24px 0">No rooms</div>`}${list.length > 40 ? `<div class="xs muted text-center">+${list.length - 40} more</div>` : ''}</div>`;
      }).join('');
    };
    $('#bFloor', body).onchange = e => { bst.floor = e.target.value; draw(); };
    $('#bStaff', body).onchange = e => { bst.staff = e.target.value; draw(); };
    body.onclick = e => {
      const a = e.target.closest('[data-hk]'); if (!a) { const rc = e.target.closest('[data-hkroom]'); if (rc) App.open.room(rc.dataset.hkroom); return; }
      const t = find('hkTasks', a.dataset.id);
      act(a.dataset.hk, t, () => { draw(); App.updateChrome(); refreshKpis(); });
    };
    draw();
  }
  function refreshKpis() { const v = $('#view'); if (!v) return; const y = window.scrollY; App.refresh(); window.scrollTo(0, y); }

  function card(t) {
    const r = room(t.roomId), e = emp(t.assignedTo);
    const occ = r.status === 'Occupied', arr = arrivalToday(t.roomId);
    const done = (t.checklist || []).length;
    const btns = {
      Dirty: `<button class="btn btn-xs btn-outline" data-hk="assign" data-id="${t.id}"><i class="bi bi-person-plus"></i>${e ? 'Reassign' : 'Assign'}</button><button class="btn btn-xs btn-teal" data-hk="start" data-id="${t.id}"><i class="bi bi-play-fill"></i>Start</button>`,
      Cleaning: `<button class="btn btn-xs btn-outline" data-hk="checklist" data-id="${t.id}"><i class="bi bi-list-check"></i>${done}/${C.HK_CHECKLIST.length}</button><button class="btn btn-xs btn-success" data-hk="clean" data-id="${t.id}"><i class="bi bi-check2"></i>Mark Clean</button>`,
      Clean: `<button class="btn btn-xs btn-outline" data-hk="reclean" data-id="${t.id}"><i class="bi bi-arrow-counterclockwise"></i>Re-clean</button><button class="btn btn-xs btn-primary" data-hk="inspect" data-id="${t.id}"><i class="bi bi-patch-check"></i>Inspect</button>`,
      Inspected: `<span class="xs muted"><i class="bi bi-patch-check-fill c-green"></i> ${fmt.time((t.inspectedAt || '').slice(11, 16))} by ${esc((emp(t.inspectedBy) || {}).name || 'Supervisor')}</span>`
    }[t.status];
    return `<div class="kb-card hk-card pri-${(t.priority || '').toLowerCase()}">
      <div class="kbc-h"><span data-hkroom="${t.roomId}" style="cursor:pointer;font-size:16px">${r.number}</span>${UI.badge(t.priority)}</div>
      <div class="xs muted">${esc(r.category)} · Floor ${(r.floorId || '').slice(2)}</div>
      <div class="small mt-1 fw-6">${esc(t.type)}</div>
      <div class="chips mt-1">${occ ? '<span class="chip" style="font-size:10.5px;color:var(--indigo)"><i class="bi bi-person-fill"></i>Occupied</span>' : ''}${arr ? '<span class="chip" style="font-size:10.5px;color:var(--teal)"><i class="bi bi-lightning-charge-fill"></i>Arrival today</span>' : ''}${['Maintenance', 'Out of Service'].includes(r.status) ? `<span class="chip" style="font-size:10.5px;color:var(--red)">${r.status}</span>` : ''}</div>
      ${t.status === 'Cleaning' ? `<div class="progress mt-2"><span style="width:${done / C.HK_CHECKLIST.length * 100}%"></span></div>` : ''}
      <div class="flex items-center justify-between mt-2 gap-1"><span class="xs ${e ? '' : 'c-red'}" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${e ? `<i class="bi bi-person"></i> ${esc(e.name)}` : '<i class="bi bi-exclamation-circle"></i> Unassigned'}</span><span class="xs muted">${fmt.rel(t.startedAt || t.createdAt)}</span></div>
      ${t.notes ? `<div class="xs muted mt-1"><i class="bi bi-sticky"></i> ${esc(t.notes)}</div>` : ''}
      <div class="flex gap-1 mt-2 wrap">${btns}</div></div>`;
  }

  /* ---------- workflow actions ---------- */
  function leastLoaded() { const s = hkStaff().filter(e => e.role === 'Housekeeping Staff'); const pool = s.length ? s : hkStaff(); return pool.map(e => ({ e, n: DB.hkTasks.filter(t => isOpen(t) && t.assignedTo === e.id).length })).sort((a, b) => a.n - b.n)[0].e; }
  function act(kind, t, done) {
    const r = room(t.roomId);
    if (kind === 'assign') return assign([t], done);
    if (kind === 'start') {
      if (!t.assignedTo) { const e = leastLoaded(); t.assignedTo = e.id; UI.toast(`Auto-assigned to ${e.name}.`, 'info'); }
      t.status = 'Cleaning'; t.startedAt = DU.now();
      if (!occupied(r.id) && ['Dirty', 'Available'].includes(r.status)) Engine.setRoomStatus(r.id, 'Cleaning', 'housekeeping started'); else r.hkStatus = 'Cleaning';
      App.log(`Cleaning started for Room ${r.number} by ${emp(t.assignedTo).name}.`, 'bi-stars');
      Store.save(); UI.toast(`Room ${r.number} — cleaning in progress.`, 'success', 'Cleaning started'); return done();
    }
    if (kind === 'checklist') return checklist(t, done);
    if (kind === 'clean') return markClean(t, done);
    if (kind === 'reclean') {
      t.status = 'Dirty'; t.startedAt = null; t.completedAt = null; t.checklist = []; t.notes = 'Failed inspection — re-clean required';
      if (!occupied(r.id) && !['Maintenance', 'Out of Service'].includes(r.status)) Engine.setRoomStatus(r.id, 'Dirty', 'failed inspection'); else r.hkStatus = 'Dirty';
      Store.save(); UI.toast(`Room ${r.number} sent back for re-cleaning.`, 'warning', 'Re-clean'); return done();
    }
    if (kind === 'inspect') {
      t.status = 'Inspected'; t.inspectedAt = DU.now(); t.inspectedBy = 'EMP-011';
      if (!occupied(r.id) && ['Dirty', 'Cleaning'].includes(r.status)) Engine.setRoomStatus(r.id, 'Available', 'inspected');
      r.hkStatus = 'Inspected';
      App.log(`Room ${r.number} inspected and approved${occupied(r.id) ? '' : ' — ready to sell'}.`, 'bi-patch-check');
      Store.save(); UI.toast(`Room ${r.number} inspected${occupied(r.id) ? '' : ' and is now ' + r.status}.`, 'success', 'Inspection passed'); return done();
    }
  }
  function markClean(t, done) {
    const r = room(t.roomId);
    t.status = 'Clean'; t.completedAt = DU.now(); t.startedAt = t.startedAt || DU.now(); t.checklist = C.HK_CHECKLIST.slice();
    if (!t.assignedTo) t.assignedTo = leastLoaded().id;
    if (!occupied(r.id) && ['Dirty', 'Cleaning'].includes(r.status)) Engine.setRoomStatus(r.id, 'Available', 'cleaned');
    r.hkStatus = 'Clean';
    App.log(`Room ${r.number} cleaned by ${(emp(t.assignedTo) || {}).name}.`, 'bi-check2-square');
    Store.save(); UI.toast(`Room ${r.number} is clean${occupied(r.id) ? '' : ' and ' + r.status.toLowerCase()}. Awaiting supervisor inspection.`, 'success', 'Room cleaned');
    done();
  }
  function checklist(t, done) {
    const r = room(t.roomId);
    UI.modal({
      title: `Cleaning Checklist · Room ${r.number}`, icon: 'bi-list-check', sub: `${esc(t.type)} · ${esc((emp(t.assignedTo) || {}).name || 'Unassigned')}`,
      body: `<div class="check-grid" style="grid-template-columns:1fr 1fr">${C.HK_CHECKLIST.map(c => `<label class="check-card"><input type="checkbox" name="cl" data-multi value="${esc(c)}" ${(t.checklist || []).includes(c) ? 'checked' : ''}> <span class="small">${esc(c)}</span></label>`).join('')}</div>
        <div class="form-grid mt-3">${UI.field({ name: 'notes', label: 'Notes / issues found', type: 'textarea', col: 12, rows: 2, value: t.notes, placeholder: 'e.g. Lost & found item, broken lamp...' })}</div>`,
      footer: `<div class="mf-left"><button class="btn btn-ghost btn-sm" id="clAll">Tick all</button></div><button class="btn btn-outline" id="clSave">Save Progress</button><button class="btn btn-success" id="clDone"><i class="bi bi-check2"></i>Complete &amp; Mark Clean</button>`,
      onOpen: m => {
        const read = () => { const v = UI.readForm(m.body); t.checklist = v.cl || []; t.notes = v.notes; };
        m.el.querySelector('#clAll').onclick = () => $$('input[name=cl]', m.body).forEach(c => c.checked = true);
        m.el.querySelector('#clSave').onclick = () => { read(); Store.save(); m.close(); UI.toast(`Checklist saved (${t.checklist.length}/${C.HK_CHECKLIST.length}).`); done(); };
        m.el.querySelector('#clDone').onclick = () => {
          read();
          if (t.checklist.length < C.HK_CHECKLIST.length) return UI.toast('Complete all checklist items before marking the room clean.', 'warning', 'Checklist incomplete');
          if (/broken|damage|leak|not working/i.test(t.notes || '')) App.notify(`Housekeeping reported an issue in Room ${r.number}: ${t.notes}`, 'bi-tools', 'red', 'maintenance');
          m.close(); markClean(t, done);
        };
      }
    });
  }
  function assign(list, done) {
    const staff = hkStaff();
    UI.prompt({
      title: list.length > 1 ? `Assign ${list.length} Tasks` : `Assign Room ${room(list[0].roomId).number}`, icon: 'bi-person-plus', confirmText: 'Assign',
      fields: [{ name: 'emp', label: 'Room attendant', type: 'select', col: 12, value: list[0].assignedTo, options: staff.map(e => ({ value: e.id, label: `${e.name} — ${e.designation} (${DB.hkTasks.filter(t => isOpen(t) && t.assignedTo === e.id).length} open)` })) },
        { name: 'priority', label: 'Priority', type: 'select', col: 12, value: list[0].priority, options: C.PRIORITIES }]
    }).then(v => {
      if (!v) return;
      list.forEach(t => { t.assignedTo = v.emp; t.priority = v.priority; });
      App.log(`${list.length} housekeeping task(s) assigned to ${emp(v.emp).name}.`, 'bi-person-plus');
      Store.save(); UI.toast(`${list.length > 1 ? list.length + ' tasks' : 'Room ' + room(list[0].roomId).number} assigned to ${emp(v.emp).name}.`, 'success', 'Task assigned'); done && done();
    });
  }
  function autoAssign() {
    const un = DB.hkTasks.filter(t => isOpen(t) && t.status !== 'Clean' && !t.assignedTo);
    if (!un.length) return UI.toast('All open tasks are already assigned.', 'info', 'Nothing to assign');
    const pool = hkStaff().filter(e => e.role === 'Housekeeping Staff');
    un.sort((a, b) => PRI[a.priority] - PRI[b.priority]).forEach(t => {
      const sorted = pool.map(e => ({ e, n: DB.hkTasks.filter(x => isOpen(x) && x.assignedTo === e.id).length })).sort((a, b) => a.n - b.n);
      t.assignedTo = sorted[0].e.id;
    });
    App.log(`Auto-assigned ${un.length} housekeeping tasks across ${pool.length} attendants.`, 'bi-magic');
    Store.save(); UI.toast(`${un.length} tasks distributed evenly across ${pool.length} attendants.`, 'success', 'Auto-assign complete'); App.refresh();
  }
  function taskForm(id, pre = {}) {
    const t = id ? find('hkTasks', id) : null;
    const v0 = t || Object.assign({ roomId: '', type: 'Deep Cleaning', priority: 'Medium', assignedTo: '', notes: '' }, pre);
    UI.prompt({
      title: t ? 'Edit Task ' + t.id : 'New Housekeeping Task', icon: 'bi-clipboard-plus', confirmText: t ? 'Save Task' : 'Create Task', size: '',
      fields: [
        { name: 'roomId', label: 'Room', type: 'select', col: 6, required: true, value: v0.roomId, placeholderOpt: 'Select room', options: DB.rooms.slice().sort((a, b) => Number(a.number) - Number(b.number)).map(r => ({ value: r.id, label: `${r.number} — ${r.category} (${r.status})` })) },
        { name: 'type', label: 'Task type', type: 'select', col: 6, value: v0.type, options: TYPES },
        { name: 'priority', label: 'Priority', type: 'select', col: 6, value: v0.priority, options: C.PRIORITIES },
        { name: 'assignedTo', label: 'Assign to', type: 'select', col: 6, value: v0.assignedTo, options: [{ value: '', label: 'Unassigned' }].concat(hkStaff().map(e => ({ value: e.id, label: e.name }))) },
        { name: 'notes', label: 'Instructions', type: 'textarea', col: 12, rows: 2, value: v0.notes, placeholder: 'e.g. VIP arrival — add welcome fruit basket' },
        ...(t ? [] : [{ name: 'block', label: 'Mark room Dirty (hold from sale until cleaned)', type: 'checkbox', col: 12, value: true }])
      ]
    }).then(v => {
      if (!v) return;
      if (t) { Object.assign(t, { roomId: v.roomId, type: v.type, priority: v.priority, assignedTo: v.assignedTo, notes: v.notes }); Store.save(); UI.toast(`Task ${t.id} updated.`); return App.refresh(); }
      const r = room(v.roomId);
      const nt = { id: 'HK-' + Seq.next('hk', 900), roomId: v.roomId, type: v.type, priority: v.priority, status: 'Dirty', assignedTo: v.assignedTo, createdAt: DU.now(), startedAt: null, completedAt: null, inspectedAt: null, inspectedBy: '', checklist: [], notes: v.notes };
      DB.hkTasks.push(nt);
      if (v.block && r.status === 'Available') Engine.setRoomStatus(r.id, 'Dirty', v.type.toLowerCase());
      App.log(`Housekeeping task ${nt.id} (${v.type}) created for Room ${r.number}.`, 'bi-clipboard-plus');
      Store.save(); UI.toast(`${v.type} task created for Room ${r.number}.`, 'success', 'Task created'); App.refresh();
    });
  }

  /* ---------- tabs ---------- */
  function taskTab(body) {
    UI.table(body, {
      data: () => DB.hkTasks,
      search: t => t.id + ' ' + room(t.roomId).number + ' ' + t.type + ' ' + ((emp(t.assignedTo) || {}).name || ''),
      searchPlaceholder: 'Search task, room, attendant...',
      filters: [{ key: 'status', label: 'All statuses', options: C.HK_STATUSES }, { key: 'priority', label: 'All priorities', options: C.PRIORITIES }, { key: 'type', label: 'All task types', options: TYPES },
        { key: 'assignedTo', label: 'All attendants', options: [{ value: '__none', label: 'Unassigned' }].concat(hkStaff().map(e => ({ value: e.id, label: e.name }))), test: (t, v) => v === '__none' ? !t.assignedTo : t.assignedTo === v }],
      defaultSort: { key: 'createdAt', dir: 'desc' }, pageSize: 12, exportName: 'housekeeping_tasks',
      columns: [
        { key: 'id', label: 'Task', render: t => `<span class="strong">${t.id}</span>` },
        { key: 'room', label: 'Room', sort: t => Number(room(t.roomId).number), render: t => `<span class="strong">${room(t.roomId).number}</span><div class="xs muted">${esc(room(t.roomId).category)}</div>`, csv: t => room(t.roomId).number },
        { key: 'type', label: 'Type' },
        { key: 'priority', label: 'Priority', sort: t => PRI[t.priority], render: t => UI.badge(t.priority) },
        { key: 'assignedTo', label: 'Attendant', sort: t => (emp(t.assignedTo) || {}).name || '', render: t => emp(t.assignedTo) ? UI.person(emp(t.assignedTo).name, esc(emp(t.assignedTo).designation)) : '<span class="c-red small">Unassigned</span>', csv: t => (emp(t.assignedTo) || {}).name || '' },
        { key: 'createdAt', label: 'Created', render: t => `<span class="nowrap">${fmt.dt(t.createdAt)}</span>` },
        { key: 'completedAt', label: 'Completed', render: t => t.completedAt ? `<span class="nowrap">${fmt.dt(t.completedAt)}</span>` : '—' },
        { key: 'status', label: 'Status', render: t => UI.badge(t.status) },
        { key: 'act', label: '', sortable: false, csv: false, render: t => `<div class="act-group">${t.status === 'Dirty' ? `<button class="act" data-act="hk-do" data-k="start" data-id="${t.id}" title="Start"><i class="bi bi-play-fill"></i></button>` : ''}${t.status === 'Cleaning' ? `<button class="act" data-act="hk-do" data-k="clean" data-id="${t.id}" title="Mark clean"><i class="bi bi-check2"></i></button>` : ''}${t.status === 'Clean' ? `<button class="act" data-act="hk-do" data-k="inspect" data-id="${t.id}" title="Inspect"><i class="bi bi-patch-check"></i></button>` : ''}<button class="act" data-act="hk-edit" data-id="${t.id}" title="Edit"><i class="bi bi-pencil"></i></button><button class="act danger" data-act="hk-del" data-id="${t.id}" title="Delete"><i class="bi bi-trash"></i></button></div>` }
      ]
    });
  }
  function staffTab(body) {
    const T = DU.today();
    const staff = DB.employees.filter(e => e.department === 'Housekeeping');
    body.innerHTML = `<div class="card-b"><div class="ops-grid">${staff.map(e => {
      const mine = DB.hkTasks.filter(t => t.assignedTo === e.id);
      const op = mine.filter(isOpen), today = mine.filter(t => (t.completedAt || '').slice(0, 10) === T);
      const tt = mine.map(t => mins(t.startedAt, t.completedAt)).filter(x => x > 0);
      const load = Math.min(100, op.length / 8 * 100);
      return `<div class="card"><div class="card-b"><div class="flex items-center gap-2">${UI.avatar(e.name, 'avatar-lg')}<div class="flex-1"><div class="fw-7">${esc(e.name)}</div><div class="xs muted">${esc(e.designation)} · ${esc(e.shift.split(' (')[0])} shift</div><div class="mt-1">${UI.badge(e.status)}</div></div></div>
        <div class="grid g-3 mt-3" style="gap:6px;text-align:center"><div><div class="fw-7">${op.length}</div><div class="xs muted">Open</div></div><div><div class="fw-7 c-green">${today.length}</div><div class="xs muted">Done today</div></div><div><div class="fw-7">${tt.length ? Math.round(tt.reduce((a, b) => a + b, 0) / tt.length) + 'm' : '—'}</div><div class="xs muted">Avg time</div></div></div>
        <div class="flex justify-between xs mt-2"><span class="muted">Workload</span><span class="fw-6">${op.length}/8 rooms</span></div><div class="progress mt-1"><span style="width:${load}%;background:${load > 85 ? 'var(--red)' : load > 60 ? 'var(--amber)' : 'var(--teal)'}"></span></div>
        <div class="chips mt-2">${op.slice(0, 8).map(t => `<span class="chip" style="font-size:11px">${room(t.roomId).number} · ${t.status}</span>`).join('') || '<span class="xs muted">No open tasks</span>'}</div>
        ${e.status === 'Active' ? `<button class="btn btn-outline btn-sm btn-block mt-2" data-act="hk-assignto" data-id="${e.id}"><i class="bi bi-plus"></i>Assign rooms</button>` : ''}</div></div>`;
    }).join('')}</div></div>`;
  }
  function roomTab(body) {
    UI.table(body, {
      data: () => DB.rooms, search: r => r.number + ' ' + r.category, searchPlaceholder: 'Search room...',
      filters: [{ key: 'hkStatus', label: 'All HK statuses', options: C.HK_STATUSES }, { key: 'status', label: 'All room statuses', options: C.ROOM_STATUSES }, { key: 'floorId', label: 'All floors', options: DB.floors.filter(f => DB.rooms.some(r => r.floorId === f.id)).map(f => ({ value: f.id, label: f.name })) }],
      defaultSort: { key: 'number', dir: 'asc' }, pageSize: 15, exportName: 'room_hk_status', onRowClick: r => App.open.room(r.id),
      columns: [
        { key: 'number', label: 'Room', sort: r => Number(r.number), render: r => `<span class="strong">${r.number}</span>` },
        { key: 'category', label: 'Category' },
        { key: 'status', label: 'Room status', render: r => UI.badge(r.status) },
        { key: 'hkStatus', label: 'Housekeeping', render: r => UI.badge(r.hkStatus) },
        { key: 'task', label: 'Open task', sortable: false, render: r => { const t = DB.hkTasks.find(x => x.roomId === r.id && isOpen(x)); return t ? `${esc(t.type)} · ${UI.badge(t.status)}` : '<span class="muted">—</span>'; }, csv: r => { const t = DB.hkTasks.find(x => x.roomId === r.id && isOpen(x)); return t ? t.type : ''; } },
        { key: 'arr', label: 'Arrival today', sortable: false, render: r => arrivalToday(r.id) ? '<span class="badge b-teal">Yes</span>' : '', csv: r => arrivalToday(r.id) ? 'Yes' : '' },
        { key: 'act', label: '', sortable: false, csv: false, render: r => r.status === 'Occupied' ? '' : `<button class="btn btn-xs btn-outline" data-act="hk-newfor" data-id="${r.id}"><i class="bi bi-plus"></i>Task</button>` }
      ]
    });
  }
  function histTab(body) {
    UI.table(body, {
      data: () => DB.hkTasks.filter(t => ['Clean', 'Inspected'].includes(t.status)),
      search: t => room(t.roomId).number + ' ' + t.type + ' ' + ((emp(t.assignedTo) || {}).name || ''), searchPlaceholder: 'Search history...',
      filters: [{ key: 'type', label: 'All types', options: TYPES }, { key: 'assignedTo', label: 'All attendants', options: DB.employees.filter(e => e.department === 'Housekeeping').map(e => ({ value: e.id, label: e.name })) }],
      defaultSort: { key: 'completedAt', dir: 'desc' }, pageSize: 12, exportName: 'housekeeping_history',
      columns: [
        { key: 'completedAt', label: 'Completed', render: t => `<span class="nowrap">${fmt.dt(t.completedAt)}</span>` },
        { key: 'room', label: 'Room', sort: t => Number(room(t.roomId).number), render: t => `<span class="strong">${room(t.roomId).number}</span>`, csv: t => room(t.roomId).number },
        { key: 'type', label: 'Task' },
        { key: 'assignedTo', label: 'Cleaned by', render: t => esc((emp(t.assignedTo) || {}).name || '—'), csv: t => (emp(t.assignedTo) || {}).name || '' },
        { key: 'dur', label: 'Duration', cls: 'num', sort: t => mins(t.startedAt, t.completedAt) || 0, render: t => { const m = mins(t.startedAt, t.completedAt); return m > 0 ? m + ' min' : '—'; } },
        { key: 'inspectedBy', label: 'Inspected by', render: t => t.inspectedAt ? `${esc((emp(t.inspectedBy) || {}).name || '—')}<div class="xs muted">${fmt.dt(t.inspectedAt)}</div>` : '<span class="muted">Pending</span>', csv: t => (emp(t.inspectedBy) || {}).name || '' },
        { key: 'status', label: 'Status', render: t => UI.badge(t.status) }
      ]
    });
  }
  function printSheet() {
    const list = DB.hkTasks.filter(isOpen).sort((a, b) => Number(room(a.roomId).number) - Number(room(b.roomId).number));
    Docs.report('Housekeeping Task Sheet', fmt.dateLong(DU.today()) + ' · ' + list.length + ' open tasks', ['Room', 'Category', 'Task', 'Priority', 'Attendant', 'Status', 'Arrival today'],
      list.map(t => [room(t.roomId).number, room(t.roomId).category, t.type, t.priority, (emp(t.assignedTo) || {}).name || 'Unassigned', t.status, arrivalToday(t.roomId) ? 'Yes' : '']),
      `<div class="doc-meta"><div class="doc-box"><h4>Summary</h4><div class="row"><span>Dirty</span><span>${list.filter(t => t.status === 'Dirty').length}</span></div><div class="row"><span>Cleaning</span><span>${list.filter(t => t.status === 'Cleaning').length}</span></div><div class="row"><span>Awaiting inspection</span><span>${list.filter(t => t.status === 'Clean').length}</span></div></div><div class="doc-box"><h4>Supervisor</h4><div class="row"><span>Executive Housekeeper</span><span>Sharmin Sultana</span></div><div class="row"><span>Shift supervisor</span><span>Selina Akter</span></div></div></div>`);
  }

  App.register('housekeeping', { title: 'Housekeeping', sub: 'Cleaning & inspections', render });
  App.on('hk-new', () => taskForm(null));
  App.on('hk-newfor', el => taskForm(null, { roomId: el.dataset.id }));
  App.on('hk-edit', el => taskForm(el.dataset.id));
  App.on('hk-auto', () => autoAssign());
  App.on('hk-print', () => printSheet());
  App.on('hk-maint', () => App.open.newMaintenance ? App.open.newMaintenance({}, () => App.refresh()) : App.go('maintenance'));
  App.on('hk-do', el => act(el.dataset.k, find('hkTasks', el.dataset.id), () => App.refresh()));
  App.on('hk-del', async el => {
    const t = find('hkTasks', el.dataset.id); if (!t) return;
    if (!(await UI.confirm({ title: 'Delete task', heading: `Delete task ${t.id}?`, message: `Room ${room(t.roomId).number} · ${esc(t.type)}. The room status will not change.`, confirmText: 'Delete', danger: true }))) return;
    DB.hkTasks = DB.hkTasks.filter(x => x.id !== t.id); Store.save(); UI.toast(`Task ${t.id} deleted.`); App.refresh();
  });
  App.on('hk-assignto', el => {
    const e = emp(el.dataset.id);
    const un = DB.hkTasks.filter(t => isOpen(t) && t.status !== 'Clean' && t.assignedTo !== e.id);
    if (!un.length) return UI.toast('No open tasks available to assign.', 'info');
    const m = UI.modal({ title: 'Assign rooms to ' + e.name, icon: 'bi-person-plus', body: `<div class="check-grid">${un.map(t => `<label class="check-card"><input type="checkbox" name="t" data-multi value="${t.id}"><span class="small"><b>${room(t.roomId).number}</b> · ${esc(t.type)}<div class="xs muted">${t.assignedTo ? 'Now: ' + esc(emp(t.assignedTo).name) : 'Unassigned'}</div></span></label>`).join('')}</div>`,
      buttons: [{ label: 'Cancel', onClick: x => x.close() }, { label: 'Assign Selected', cls: 'btn-primary', icon: 'bi-check-lg', onClick: x => { const ids = UI.readForm(x.body).t || []; if (!ids.length) return UI.toast('Select at least one room.', 'error'); ids.forEach(id => find('hkTasks', id).assignedTo = e.id); Store.save(); x.close(); UI.toast(`${ids.length} room(s) assigned to ${e.name}.`); App.refresh(); } }] });
    return m;
  });
})();
