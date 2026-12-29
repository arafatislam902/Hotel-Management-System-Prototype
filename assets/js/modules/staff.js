/* =====================================================================
   Staff, departments, roles & permissions
   ===================================================================== */
(function () {
  'use strict';
  const TABS = [{ key: 'employees', label: 'Employees', icon: 'bi-people' }, { key: 'departments', label: 'Departments', icon: 'bi-diagram-3' }, { key: 'roles', label: 'Roles & Permissions', icon: 'bi-shield-lock' }, { key: 'roster', label: 'Shift Roster', icon: 'bi-calendar-week' }, { key: 'performance', label: 'Performance', icon: 'bi-graph-up-arrow' }];
  const DEPT_META = { Management: ['bi-briefcase', 'navy'], Reception: ['bi-person-badge', 'teal'], Housekeeping: ['bi-stars', 'purple'], Restaurant: ['bi-cup-hot', 'orange'], Accounts: ['bi-calculator', 'green'], Security: ['bi-shield-check', 'slate'], Maintenance: ['bi-tools', 'amber'] };
  const SHIFT_META = [['bi-sunrise', 'amber'], ['bi-sunset', 'orange'], ['bi-moon-stars', 'indigo'], ['bi-sun', 'teal']];
  const ACTS = ['view', 'create', 'edit', 'delete'];
  let roleSel = null;
  const active = () => DB.employees.filter(e => e.status !== 'Inactive');
  const payroll = list => list.filter(e => e.status !== 'Inactive').reduce((s, e) => s + (+e.salary || 0), 0);
  const shiftShort = s => (s || '').split(' (')[0];
  const syncRoleUsers = () => DB.roles.forEach(r => { r.users = DB.employees.filter(e => e.role === r.name && e.status !== 'Inactive').length; });
  const roleNames = () => [...new Set(C.ROLES.concat(DB.roles.map(r => r.name)))];

  function render(view, params) {
    let tab = params.tab || 'employees';
    const act = active();
    const T = DU.today();
    view.innerHTML = `
      <div class="page-head"><div><h1>Staff Management</h1><div class="ph-sub">Employees, departments, access roles, shift roster &amp; performance</div></div>
        <div class="ph-actions"><button class="btn btn-outline" id="stCsv"><i class="bi bi-download"></i>Export</button><button class="btn btn-primary" id="stAdd"><i class="bi bi-person-plus"></i>Add Employee</button></div></div>
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Total Staff', value: fmt.num(DB.employees.length), icon: 'bi-people', tone: 'navy', foot: C.DEPARTMENTS.length + ' departments' })}
        ${UI.kpi({ label: 'Active', value: fmt.num(DB.employees.filter(e => e.status === 'Active').length), icon: 'bi-person-check', tone: 'green', foot: 'On duty roster' })}
        ${UI.kpi({ label: 'On Leave', value: fmt.num(DB.employees.filter(e => e.status === 'On Leave').length), icon: 'bi-person-dash', tone: 'amber', foot: 'Approved leave' })}
        ${UI.kpi({ label: 'Monthly Payroll', value: fmt.moneyShort(payroll(DB.employees)), icon: 'bi-cash-stack', tone: 'teal', foot: 'Gross salary, active + on leave' })}
        ${UI.kpi({ label: 'New This Year', value: fmt.num(DB.employees.filter(e => (e.joinDate || '').slice(0, 4) === T.slice(0, 4)).length), icon: 'bi-person-plus', tone: 'blue', foot: 'Joined in ' + T.slice(0, 4) })}
      </div>
      <div class="card">${UI.tabs(TABS, tab)}<div id="stBody"></div></div>`;
    const body = $('#stBody', view);
    const show = k => { tab = k; history.replaceState(null, '', '#/staff?tab=' + k); ({ employees, departments, roles, roster, performance })[k](body); };
    UI.bindTabs(view, show);
    $('#stAdd', view).onclick = () => empForm();
    $('#stCsv', view).onclick = () => UI.downloadCSV('employees', ['ID', 'Name', 'Designation', 'Department', 'Role', 'Shift', 'Phone', 'Email', 'Join Date', 'Salary', 'Status'], DB.employees.map(e => [e.id, e.name, e.designation, e.department, e.role, shiftShort(e.shift), e.phone, e.email, fmt.date(e.joinDate), e.salary, e.status]));
    void act;
    show(tab);
  }

  /* ---------------- Employees ---------------- */
  function employees(body) {
    body.innerHTML = '<div id="emT"></div>';
    UI.table($('#emT', body), {
      data: () => DB.employees, pageSize: 12, exportName: 'staff', defaultSort: { key: 'id', dir: 'asc' },
      search: e => e.id + ' ' + e.name + ' ' + e.designation + ' ' + e.phone + ' ' + e.email, searchPlaceholder: 'Search name, ID, designation, phone...',
      filters: [{ key: 'department', label: 'All departments', options: C.DEPARTMENTS }, { key: 'role', label: 'All roles', options: roleNames() }, { key: 'shift', label: 'All shifts', options: C.SHIFTS.map(s => ({ value: s, label: shiftShort(s) })) }, { key: 'status', label: 'All statuses', options: ['Active', 'On Leave', 'Inactive'] }],
      onRowClick: e => profile(e),
      footer: rows => `<tr><td colspan="6">${rows.length} employee(s)</td><td class="num">${fmt.money(payroll(rows))}</td><td colspan="2"></td></tr>`,
      columns: [
        { key: 'name', label: 'Employee', render: e => UI.person(e.name, `${e.id} · ${esc(e.designation)}`) },
        { key: 'department', label: 'Department', render: e => { const m = DEPT_META[e.department] || ['bi-building', 'slate']; return `<span class="nowrap"><i class="bi ${m[0]} c-teal"></i> ${esc(e.department)}</span>`; } },
        { key: 'role', label: 'System Role', render: e => UI.badge(e.role, 'navy', true) },
        { key: 'shift', label: 'Shift', render: e => `<span class="small">${esc(shiftShort(e.shift))}</span>` },
        { key: 'phone', label: 'Contact', render: e => `${esc(e.phone)}<div class="xs muted">${esc(e.email)}</div>` },
        { key: 'joinDate', label: 'Joined', render: e => fmt.date(e.joinDate) },
        { key: 'salary', label: 'Salary', cls: 'num', render: e => fmt.money(e.salary) },
        { key: 'status', label: 'Status', render: e => UI.badge(e.status) },
        { key: 'act', label: '', sortable: false, csv: false, render: e => `<div class="act-group"><button class="act" data-eed="${e.id}" title="Edit"><i class="bi bi-pencil"></i></button><button class="act danger" data-edel="${e.id}" title="Delete"><i class="bi bi-trash"></i></button></div>` }
      ]
    });
    body.onclick = ev => {
      const t = ev.target.closest('[data-eed],[data-edel]'); if (!t) return;
      ev.stopPropagation();
      if (t.dataset.eed) empForm(find('employees', t.dataset.eed)); else delEmp(find('employees', t.dataset.edel));
    };
  }

  function empForm(e) {
    const isNew = !e;
    const v = e || { name: '', phone: '+880', email: '', designation: '', department: 'Reception', salary: 25000, joinDate: DU.today(), shift: C.SHIFTS[0], status: 'Active', role: 'Receptionist', nid: '', address: '', gender: 'Male', rating: '4.0' };
    UI.modal({
      title: isNew ? 'Add Employee' : 'Edit Employee · ' + e.name, sub: isNew ? 'ID is assigned automatically' : e.id, icon: 'bi-person-badge', size: 'lg',
      body: UI.form([
        { name: 'name', label: 'Full name', required: true, value: v.name, col: 6 },
        { name: 'gender', label: 'Gender', type: 'select', options: ['Male', 'Female', 'Other'], value: v.gender, col: 3 },
        { name: 'nid', label: 'NID number', value: v.nid, col: 3, placeholder: '10 / 13 / 17 digits' },
        { name: 'phone', label: 'Mobile', required: true, value: v.phone, col: 4 },
        { name: 'email', label: 'Email', value: v.email, col: 4 },
        { name: 'joinDate', label: 'Join date', type: 'date', value: v.joinDate, required: true, col: 4 },
        { name: 'designation', label: 'Designation', required: true, value: v.designation, col: 4, placeholder: 'e.g. Front Office Executive' },
        { name: 'department', label: 'Department', type: 'select', options: C.DEPARTMENTS, value: v.department, col: 4 },
        { name: 'role', label: 'System role', type: 'select', options: roleNames(), value: v.role, col: 4 },
        { name: 'shift', label: 'Shift', type: 'select', options: C.SHIFTS, value: v.shift, col: 4 },
        { name: 'salary', label: 'Monthly salary', type: 'money', min: 0, value: v.salary, required: true, col: 4 },
        { name: 'status', label: 'Status', type: 'select', options: ['Active', 'On Leave', 'Inactive'], value: v.status, col: 4 },
        { name: 'rating', label: 'Performance rating (1–5)', type: 'number', min: 1, max: 5, step: 0.1, value: v.rating, col: 4 },
        { name: 'address', label: 'Address', value: v.address, col: 8 }
      ]),
      buttons: [{ label: 'Cancel' }, {
        label: isNew ? 'Add Employee' : 'Save Changes', cls: 'btn-primary', icon: 'bi-check2', onClick: m => {
          if (!UI.validate(m.body)) return;
          const f = UI.readForm(m.body);
          const phone = f.phone.replace(/[\s-]/g, '');
          if (!/^(\+?880)?0?1[3-9]\d{8}$/.test(phone)) return UI.toast('Enter a valid Bangladeshi mobile number, e.g. +8801712345678.', 'error');
          if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) return UI.toast('Enter a valid email address.', 'error');
          if (f.nid && !/^(\d{10}|\d{13}|\d{17})$/.test(f.nid.trim())) return UI.toast('NID must be 10, 13 or 17 digits.', 'error');
          if (DB.employees.some(x => x !== e && x.phone.replace(/[\s-]/g, '') === phone)) return UI.toast('Another employee already uses this mobile number.', 'error');
          const rating = Math.min(5, Math.max(1, +f.rating || 4));
          const data = { name: f.name.trim(), gender: f.gender, nid: f.nid.trim(), phone: f.phone.trim(), email: f.email.trim(), joinDate: f.joinDate, designation: f.designation.trim(), department: f.department, role: f.role, shift: f.shift, salary: Math.round(+f.salary || 0), status: f.status, rating: rating.toFixed(1), address: f.address.trim() };
          if (isNew) {
            const id = 'EMP-' + pad(Seq.next('employee', DB.employees.length), 3);
            DB.employees.push(Object.assign({ id }, data));
            App.log('Employee added: ' + data.name + ' (' + id + ')', 'bi-person-plus');
            UI.toast(`${data.name} added as ${data.designation} (${id}).`, 'success', 'Employee created');
          } else {
            Object.assign(e, data);
            App.log('Employee updated: ' + data.name, 'bi-person-badge');
            UI.toast('Profile of ' + data.name + ' updated.', 'success');
          }
          syncRoleUsers(); Store.save(); m.close(); App.refresh();
        }
      }]
    });
  }

  async function delEmp(e) {
    const tasks = DB.hkTasks.filter(t => t.assignedTo === e.id && !['Clean', 'Inspected'].includes(t.status)).length;
    const ok = await UI.confirm({ title: 'Delete employee', heading: 'Delete ' + e.name + '?', message: `${esc(e.designation)} · ${esc(e.department)}.${tasks ? ` <b>${tasks} open housekeeping task(s)</b> will become unassigned.` : ''} Historical bookings and payments keep the staff reference. Consider setting status to Inactive instead.`, danger: true, confirmText: 'Delete Employee', icon: 'bi-person-x' });
    if (!ok) return;
    DB.hkTasks.forEach(t => { if (t.assignedTo === e.id && !['Clean', 'Inspected'].includes(t.status)) t.assignedTo = ''; });
    DB.employees.splice(DB.employees.indexOf(e), 1);
    syncRoleUsers(); Store.save();
    App.log('Employee deleted: ' + e.name, 'bi-person-x');
    UI.toast(e.name + ' removed from staff list.', 'success'); App.refresh();
  }

  function perf(e) {
    const hk = DB.hkTasks.filter(t => t.assignedTo === e.id);
    const hkDone = hk.filter(t => t.status === 'Inspected' || t.status === 'Clean').length;
    const bks = DB.bookings.filter(b => b.staffId === e.id);
    const pays = DB.payments.filter(p => p.staffId === e.id && p.status === 'Success' && p.type !== 'Refund');
    const mt = DB.maintenance.filter(m => m.technicianId === e.id);
    return { hk: hk.length, hkDone, bks: bks.length, bkRev: bks.filter(b => b.status !== 'Cancelled').reduce((s, b) => s + Engine.calc(b).grandTotal, 0), collected: pays.reduce((s, p) => s + p.amount, 0), mt: mt.length, mtDone: mt.filter(m => m.status === 'Completed' || m.status === 'Resolved').length };
  }

  function profile(e) {
    const p = perf(e);
    const yrs = DU.diff(e.joinDate, DU.today()) / 365;
    const role = DB.roles.find(r => r.name === e.role);
    const allowed = role ? C.PERM_MODULES.filter(m => role.perms[m] && role.perms[m].view) : [];
    UI.drawer({
      title: e.name, sub: e.id + ' · ' + e.designation, icon: 'bi-person-badge', size: 'lg',
      body: `<div class="profile-hero mb-3"><div class="flex items-center gap-3">${UI.avatar(e.name, 'avatar-lg')}<div class="flex-1"><div class="fw-7" style="font-size:18px">${esc(e.name)}</div><div class="small muted">${esc(e.designation)} · ${esc(e.department)}</div><div class="mt-1 flex gap-1">${UI.badge(e.status)} ${UI.badge(e.role, 'navy', true)}</div></div><div class="text-right"><div class="c-gold" style="font-size:20px;font-weight:700"><i class="bi bi-star-fill"></i> ${esc(e.rating)}</div><div class="xs muted">rating</div></div></div></div>
        <div class="grid g-3 mb-3" style="gap:10px"><div class="mini-stat"><div class="l">Monthly salary</div><div class="v">${fmt.money(e.salary)}</div></div><div class="mini-stat"><div class="l">Service length</div><div class="v">${yrs >= 1 ? yrs.toFixed(1) + ' yrs' : Math.max(0, Math.round(yrs * 12)) + ' mo'}</div></div><div class="mini-stat"><div class="l">Shift</div><div class="v" style="font-size:14px">${esc(shiftShort(e.shift))}</div></div></div>
        <div class="kv mb-3"><div class="k">Mobile</div><div class="v">${esc(e.phone)}</div><div class="k">Email</div><div class="v">${esc(e.email || '—')}</div><div class="k">Gender</div><div class="v">${esc(e.gender || '—')}</div><div class="k">NID</div><div class="v">${esc(e.nid || '—')}</div><div class="k">Address</div><div class="v">${esc(e.address || '—')}</div><div class="k">Joined</div><div class="v">${fmt.dateLong(e.joinDate)}</div><div class="k">Shift timing</div><div class="v">${esc(e.shift)}</div></div>
        <h4 class="mb-2">Work summary</h4><div class="grid g-3 mb-3" style="gap:10px">
          ${e.department === 'Housekeeping' ? `<div class="mini-stat"><div class="l">HK tasks</div><div class="v">${p.hkDone} / ${p.hk}</div></div>` : ''}
          ${e.department === 'Reception' || p.bks ? `<div class="mini-stat"><div class="l">Bookings handled</div><div class="v">${p.bks}</div></div><div class="mini-stat"><div class="l">Payments collected</div><div class="v">${fmt.moneyShort(p.collected)}</div></div>` : ''}
          ${p.mt ? `<div class="mini-stat"><div class="l">Maintenance jobs</div><div class="v">${p.mtDone} / ${p.mt}</div></div>` : ''}
          ${!p.hk && !p.bks && !p.mt ? '<div class="small muted">No tracked operational activity for this role.</div>' : ''}</div>
        <h4 class="mb-2">Module access (${esc(e.role)})</h4><div class="chips">${allowed.map(m => `<span class="chip">${esc(m)}</span>`).join('') || '<span class="small muted">No module access</span>'}</div>`,
      footer: `<button class="btn btn-outline" data-close>Close</button><button class="btn btn-soft-danger" id="pfDel"><i class="bi bi-trash"></i>Delete</button><button class="btn btn-primary" id="pfEd"><i class="bi bi-pencil"></i>Edit Profile</button>`,
      onOpen: m => { $('#pfEd', m.el).onclick = () => { m.close(); empForm(e); }; $('#pfDel', m.el).onclick = () => { m.close(); delEmp(e); }; }
    });
  }

  /* ---------------- Departments ---------------- */
  function departments(body) {
    const tot = payroll(DB.employees) || 1;
    body.innerHTML = `<div class="card-b"><div class="grid g-4" style="gap:14px">${C.DEPARTMENTS.map(d => {
      const list = DB.employees.filter(e => e.department === d); const m = DEPT_META[d] || ['bi-building', 'slate']; const pr = payroll(list);
      const head = list.slice().sort((a, b) => b.salary - a.salary)[0];
      return `<div class="card hoverable dept-card" data-dept="${esc(d)}"><div class="card-b"><div class="flex items-center gap-2 mb-2"><div class="dc-ic tone-${m[1]}"><i class="bi ${m[0]}"></i></div><div class="flex-1"><div class="fw-7">${esc(d)}</div><div class="xs muted">${head ? 'Head: ' + esc(head.name) : 'No staff'}</div></div></div>
        <div class="stat-row"><span class="sr-l">Headcount</span><span class="sr-v">${list.length}</span></div><div class="stat-row"><span class="sr-l">Active / leave</span><span class="sr-v">${list.filter(e => e.status === 'Active').length} / ${list.filter(e => e.status === 'On Leave').length}</span></div><div class="stat-row"><span class="sr-l">Monthly payroll</span><span class="sr-v">${fmt.money(pr)}</span></div>
        <div class="progress mt-2"><span style="width:${Math.round(pr / tot * 100)}%"></span></div><div class="xs muted mt-1">${fmt.pct(pr / tot * 100)} of payroll</div>
        <div class="flex mt-2" style="gap:-6px">${list.slice(0, 6).map(e => UI.avatar(e.name, 'avatar-sm')).join('')}${list.length > 6 ? `<span class="xs muted" style="align-self:center;margin-left:4px">+${list.length - 6}</span>` : ''}</div></div></div>`;
    }).join('')}</div>
    <div class="card mt-3"><div class="card-h"><h3><i class="bi bi-bar-chart"></i>Payroll by department</h3></div><div class="card-b"><div style="height:240px"><canvas id="dpC"></canvas></div></div></div></div>`;
    UI.chart($('#dpC', body), { type: 'bar', data: { labels: C.DEPARTMENTS, datasets: [{ label: 'Monthly payroll', data: C.DEPARTMENTS.map(d => payroll(DB.employees.filter(e => e.department === d))), backgroundColor: UI.colors[0], borderRadius: 6 }, { label: 'Headcount', data: C.DEPARTMENTS.map(d => DB.employees.filter(e => e.department === d).length), backgroundColor: UI.colors[2], borderRadius: 6, yAxisID: 'y1' }] }, options: { scales: { y: { ticks: { callback: UI.moneyTick } }, y1: { position: 'right', grid: { display: false }, beginAtZero: true } } } });
    $$('[data-dept]', body).forEach(el => el.onclick = () => {
      const d = el.dataset.dept; const list = DB.employees.filter(e => e.department === d);
      UI.drawer({ title: d + ' Department', sub: list.length + ' staff · ' + fmt.money(payroll(list)) + '/month', icon: (DEPT_META[d] || ['bi-building'])[0], size: 'lg', body: list.length ? `<div class="list">${list.map(e => `<div class="list-item" data-emp="${e.id}" style="cursor:pointer">${UI.person(e.name, esc(e.designation) + ' · ' + esc(shiftShort(e.shift)))}<div class="text-right"><div class="small fw-6">${fmt.money(e.salary)}</div>${UI.badge(e.status)}</div></div>`).join('')}</div>` : UI.empty('bi-people', 'No staff in this department'), footer: '<button class="btn btn-outline" data-close>Close</button>', onOpen: m => m.body.addEventListener('click', ev => { const r = ev.target.closest('[data-emp]'); if (r) { m.close(); profile(find('employees', r.dataset.emp)); } }) });
    });
  }

  /* ---------------- Roles & permissions ---------------- */
  function roles(body) {
    syncRoleUsers();
    if (!roleSel || !DB.roles.find(r => r.name === roleSel)) roleSel = (DB.roles[0] || {}).name;
    const r = DB.roles.find(x => x.name === roleSel);
    body.innerHTML = `<div class="card-b"><div class="roles-grid">
      <div><div class="flex items-center justify-between mb-2"><h4>Roles</h4><button class="btn btn-xs btn-soft" id="rlAdd"><i class="bi bi-plus-lg"></i>New Role</button></div>
        <div class="list">${DB.roles.map(x => `<div class="list-item ${x.name === roleSel ? 'active' : ''}" data-role="${esc(x.name)}" style="cursor:pointer;${x.name === roleSel ? 'background:var(--surface-3);border-radius:10px' : ''}"><div class="li-ic tone-${x.name === 'Admin' ? 'red' : 'navy'}"><i class="bi bi-shield${x.name === 'Admin' ? '-fill-check' : '-lock'}"></i></div><div class="flex-1" style="min-width:0"><div class="fw-6">${esc(x.name)}</div><div class="xs muted">${x.users} user(s)</div></div></div>`).join('')}</div></div>
      <div>${r ? `<div class="flex items-center justify-between mb-2"><div><h3 style="margin:0">${esc(r.name)}</h3><div class="small muted">${esc(r.description || '')}</div></div><div class="flex gap-1">${C.ROLES.includes(r.name) ? '' : '<button class="btn btn-sm btn-soft-danger" id="rlDel"><i class="bi bi-trash"></i>Delete</button>'}<button class="btn btn-sm btn-outline" id="rlDesc"><i class="bi bi-pencil"></i>Details</button><button class="btn btn-sm btn-primary" id="rlSave"><i class="bi bi-check2"></i>Save Permissions</button></div></div>
        ${r.name === 'Admin' ? '<div class="alert alert-info small mb-2"><i class="bi bi-info-circle"></i><span>Admin always retains full access to Settings and Staff so the system cannot be locked out.</span></div>' : ''}
        <div class="table-wrap"><table class="dt compact perm-table"><thead><tr><th>Module</th>${ACTS.map(a => `<th>${a[0].toUpperCase() + a.slice(1)}<div><input type="checkbox" data-col="${a}" title="Toggle column"></div></th>`).join('')}<th>All</th></tr></thead><tbody>${C.PERM_MODULES.map(m => { const p = (r.perms && r.perms[m]) || {}; return `<tr class="perm-mod"><td>${esc(m)}</td>${ACTS.map(a => `<td><input type="checkbox" data-m="${esc(m)}" data-a="${a}" ${p[a] ? 'checked' : ''}></td>`).join('')}<td><input type="checkbox" data-row="${esc(m)}" ${ACTS.every(a => p[a]) ? 'checked' : ''}></td></tr>`; }).join('')}</tbody></table></div>
        <div class="xs muted mt-2">Create, edit or delete automatically grants view. Changes apply to ${r.users} user(s) after saving.</div>` : UI.empty('bi-shield', 'No roles defined')}</div></div></div>`;
    $$('[data-role]', body).forEach(el => el.onclick = () => { roleSel = el.dataset.role; roles(body); });
    $('#rlAdd', body).onclick = () => roleForm(body);
    if (!r) return;
    const tbl = $('.perm-table', body);
    const syncHeads = () => {
      ACTS.forEach(a => { const c = $$(`input[data-a="${a}"]`, tbl); $(`[data-col="${a}"]`, tbl).checked = c.every(x => x.checked); });
      C.PERM_MODULES.forEach(m => { const c = $$(`input[data-m="${CSS.escape(m)}"]`, tbl); const rb = $(`[data-row="${CSS.escape(m)}"]`, tbl); if (rb) rb.checked = c.every(x => x.checked); });
    };
    tbl.addEventListener('change', ev => {
      const t = ev.target;
      if (t.dataset.col) $$(`input[data-a="${t.dataset.col}"]`, tbl).forEach(x => { x.checked = t.checked; });
      else if (t.dataset.row) $$(`input[data-m="${CSS.escape(t.dataset.row)}"]`, tbl).forEach(x => { x.checked = t.checked; });
      else if (t.dataset.a) {
        const row = $$(`input[data-m="${CSS.escape(t.dataset.m)}"]`, tbl);
        if (t.dataset.a !== 'view' && t.checked) row.find(x => x.dataset.a === 'view').checked = true;
        if (t.dataset.a === 'view' && !t.checked) row.forEach(x => { x.checked = false; });
      }
      if (t.dataset.col) $$('tbody tr', tbl).forEach(tr => { const row = $$('input[data-a]', tr); if (row.some(x => x.checked && x.dataset.a !== 'view')) row.find(x => x.dataset.a === 'view').checked = true; if (!row.find(x => x.dataset.a === 'view').checked) row.forEach(x => { x.checked = false; }); });
      if (t.dataset.row) { /* row toggle already consistent */ }
      syncHeads();
    });
    syncHeads();
    $('#rlSave', body).onclick = () => {
      const perms = {};
      C.PERM_MODULES.forEach(m => { perms[m] = {}; ACTS.forEach(a => { perms[m][a] = !!$(`input[data-m="${CSS.escape(m)}"][data-a="${a}"]`, tbl).checked; }); });
      if (r.name === 'Admin') ['Settings', 'Staff'].forEach(m => ACTS.forEach(a => { perms[m][a] = true; }));
      r.perms = perms; Store.save();
      const n = C.PERM_MODULES.filter(m => perms[m].view).length;
      App.log(`Permissions updated for role ${r.name}`, 'bi-shield-lock');
      UI.toast(`${r.name}: access to ${n} of ${C.PERM_MODULES.length} modules saved.`, 'success', 'Permissions saved');
      roles(body);
    };
    $('#rlDesc', body).onclick = () => roleForm(body, r);
    const del = $('#rlDel', body);
    if (del) del.onclick = async () => {
      if (r.users) return UI.toast(`${r.users} employee(s) still have the ${r.name} role. Reassign them first.`, 'warning', 'Role in use');
      if (!await UI.confirm({ title: 'Delete role', heading: 'Delete role "' + r.name + '"?', message: 'This custom role and its permission set will be removed.', danger: true, confirmText: 'Delete Role', icon: 'bi-trash' })) return;
      DB.roles.splice(DB.roles.indexOf(r), 1); roleSel = null; Store.save();
      App.log('Role deleted: ' + r.name, 'bi-trash'); UI.toast('Role deleted.', 'success'); roles(body);
    };
  }

  function roleForm(body, r) {
    const isNew = !r;
    UI.modal({
      title: isNew ? 'New Role' : 'Role Details · ' + r.name, icon: 'bi-shield-plus', size: 'sm',
      body: UI.form([
        { name: 'name', label: 'Role name', required: true, value: r ? r.name : '', col: 12, readonly: r && C.ROLES.includes(r.name), hint: r && C.ROLES.includes(r.name) ? 'Built-in role names cannot be changed' : '' },
        { name: 'description', label: 'Description', type: 'textarea', rows: 2, value: r ? r.description : '', col: 12 },
        isNew ? { name: 'copy', label: 'Copy permissions from', type: 'select', options: DB.roles.map(x => x.name), placeholderOpt: '— Start with no access —', col: 12 } : null
      ].filter(Boolean)),
      buttons: [{ label: 'Cancel' }, {
        label: isNew ? 'Create Role' : 'Save', cls: 'btn-primary', icon: 'bi-check2', onClick: m => {
          if (!UI.validate(m.body)) return;
          const f = UI.readForm(m.body); const name = f.name.trim();
          if (DB.roles.some(x => x !== r && x.name.toLowerCase() === name.toLowerCase())) return UI.toast('A role with this name already exists.', 'error');
          if (isNew) {
            const src = DB.roles.find(x => x.name === f.copy);
            const perms = {}; C.PERM_MODULES.forEach(md => { const p = src && src.perms[md] || {}; perms[md] = { view: !!p.view, create: !!p.create, edit: !!p.edit, delete: !!p.delete }; });
            DB.roles.push({ name, description: f.description.trim(), perms, users: 0 });
            roleSel = name;
            App.log('Role created: ' + name, 'bi-shield-plus'); UI.toast(`Role "${name}" created. Set its permissions and save.`, 'success', 'Role created');
          } else {
            if (name !== r.name) { DB.employees.forEach(e => { if (e.role === r.name) e.role = name; }); r.name = name; roleSel = name; }
            r.description = f.description.trim();
            App.log('Role updated: ' + name, 'bi-shield-lock'); UI.toast('Role details saved.', 'success');
          }
          Store.save(); m.close(); roles(body);
        }
      }]
    });
  }

  /* ---------------- Roster ---------------- */
  function roster(body) {
    const T = DU.today();
    const onLeave = DB.employees.filter(e => e.status === 'On Leave');
    body.innerHTML = `<div class="card-b"><div class="flex items-center justify-between mb-3"><div><div class="fw-7">Duty roster · ${fmt.dateLong(T)}</div><div class="small muted">${DB.employees.filter(e => e.status === 'Active').length} on duty across ${C.SHIFTS.length} shifts · ${onLeave.length} on leave. Click a name to change shift.</div></div><button class="btn btn-sm btn-outline" id="rsPrt"><i class="bi bi-printer"></i>Print Roster</button></div>
      <div class="grid g-4" style="gap:14px">${C.SHIFTS.map((s, i) => { const list = DB.employees.filter(e => e.shift === s && e.status === 'Active'); const m = SHIFT_META[i] || ['bi-clock', 'slate']; return `<div class="card roster-col"><div class="card-h"><h3><span class="li-ic tone-${m[1]}" style="width:28px;height:28px;font-size:14px;display:inline-grid;place-items:center;border-radius:8px;margin-right:6px"><i class="bi ${m[0]}"></i></span>${esc(shiftShort(s))}</h3><span class="badge b-slate no-dot">${list.length}</span></div><div class="card-b" style="padding:8px"><div class="xs muted mb-2" style="padding:0 6px">${esc((s.match(/\((.*)\)/) || [])[1] || '')}</div><div class="list">${list.map(e => `<div class="list-item" data-sh="${e.id}" style="cursor:pointer">${UI.person(e.name, esc(e.department))}</div>`).join('') || '<div class="small muted" style="padding:8px">No staff assigned</div>'}</div></div></div>`; }).join('')}</div>
      ${onLeave.length ? `<div class="alert alert-warn mt-3 small"><i class="bi bi-person-dash"></i><span><b>On leave today:</b> ${onLeave.map(e => esc(e.name) + ' (' + esc(e.department) + ')').join(', ')}</span></div>` : ''}</div>`;
    body.onclick = async ev => {
      const r = ev.target.closest('[data-sh]'); if (!r) return;
      const e = find('employees', r.dataset.sh);
      const v = await UI.prompt({ title: 'Change Shift · ' + e.name, icon: 'bi-calendar-week', fields: [{ name: 'shift', label: 'Shift', type: 'select', options: C.SHIFTS, value: e.shift, col: 12 }, { name: 'status', label: 'Status', type: 'select', options: ['Active', 'On Leave', 'Inactive'], value: e.status, col: 12 }], confirmText: 'Update' });
      if (!v) return;
      if (v.shift === e.shift && v.status === e.status) return;
      e.shift = v.shift; e.status = v.status; syncRoleUsers(); Store.save();
      App.log(`Roster updated: ${e.name} → ${shiftShort(v.shift)} (${v.status})`, 'bi-calendar-week');
      UI.toast(`${e.name} moved to ${shiftShort(v.shift)} shift${v.status !== 'Active' ? ' · ' + v.status : ''}.`, 'success', 'Roster updated');
      App.refresh();
    };
    $('#rsPrt', body).onclick = () => Docs.report('Duty Roster', fmt.dateLong(T), ['Shift', 'Employee', 'ID', 'Department', 'Designation', 'Phone'], C.SHIFTS.flatMap(s => DB.employees.filter(e => e.shift === s && e.status === 'Active').map(e => [shiftShort(s), e.name, e.id, e.department, e.designation, e.phone])), `<b>On leave:</b> ${onLeave.map(e => esc(e.name)).join(', ') || 'None'}`);
  }

  /* ---------------- Performance ---------------- */
  function performance(body) {
    const rows = DB.employees.map(e => Object.assign({ e }, perf(e)));
    const hk = rows.filter(r => r.e.department === 'Housekeeping' && r.hk).sort((a, b) => b.hkDone - a.hkDone);
    const fo = rows.filter(r => r.bks).sort((a, b) => b.bks - a.bks);
    const top = rows.slice().sort((a, b) => b.e.rating - a.e.rating).slice(0, 5);
    const avg = rows.length ? rows.reduce((s, r) => s + (+r.e.rating || 0), 0) / rows.length : 0;
    body.innerHTML = `<div class="card-b"><div class="grid g-3 mb-3" style="gap:14px">
      <div class="card"><div class="card-h"><h3><i class="bi bi-trophy"></i>Top rated</h3><span class="small muted">Avg ${avg.toFixed(1)} ★</span></div><div class="card-b"><div class="list">${top.map((r, i) => `<div class="list-item"><span class="fw-7 ${i === 0 ? 'c-gold' : 'muted'}" style="width:18px">${i + 1}</span>${UI.person(r.e.name, esc(r.e.designation))}<span class="c-gold fw-7 nowrap"><i class="bi bi-star-fill"></i> ${esc(r.e.rating)}</span></div>`).join('')}</div></div></div>
      <div class="card"><div class="card-h"><h3><i class="bi bi-stars"></i>Housekeeping tasks</h3></div><div class="card-b">${hk.length ? `<div class="list">${hk.slice(0, 6).map(r => `<div class="list-item">${UI.person(r.e.name, r.hkDone + ' completed of ' + r.hk)}<div style="width:90px"><div class="progress"><span style="width:${Math.round(r.hkDone / Math.max(1, r.hk) * 100)}%"></span></div></div></div>`).join('')}</div>` : UI.empty('bi-stars', 'No tasks tracked')}</div></div>
      <div class="card"><div class="card-h"><h3><i class="bi bi-journal-check"></i>Front desk bookings</h3></div><div class="card-b">${fo.length ? `<div class="list">${fo.slice(0, 6).map(r => `<div class="list-item">${UI.person(r.e.name, r.bks + ' booking(s) · ' + fmt.moneyShort(r.collected) + ' collected')}<span class="fw-7">${r.bks}</span></div>`).join('')}</div>` : UI.empty('bi-journal', 'No bookings tracked')}</div></div></div>
      <div class="card mb-3"><div class="card-h"><h3><i class="bi bi-bar-chart"></i>Housekeeping completion</h3></div><div class="card-b"><div style="height:220px"><canvas id="pfC"></canvas></div></div></div></div><div id="pfT"></div>`;
    if (hk.length) UI.chart($('#pfC', body), { type: 'bar', data: { labels: hk.map(r => r.e.name.split(' ')[0]), datasets: [{ label: 'Completed', data: hk.map(r => r.hkDone), backgroundColor: UI.colors[0], borderRadius: 6 }, { label: 'Open', data: hk.map(r => r.hk - r.hkDone), backgroundColor: UI.colors[2], borderRadius: 6 }] }, options: { scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } } } });
    UI.table($('#pfT', body), {
      data: () => rows, pageSize: 10, exportName: 'staff_performance', defaultSort: { key: 'rating', dir: 'desc' },
      search: r => r.e.name + ' ' + r.e.designation, searchPlaceholder: 'Search staff...',
      filters: [{ key: 'dept', label: 'All departments', options: C.DEPARTMENTS, test: (r, v) => r.e.department === v }],
      onRowClick: r => profile(r.e),
      columns: [
        { key: 'name', label: 'Employee', sort: r => r.e.name, render: r => UI.person(r.e.name, esc(r.e.designation)), csv: r => r.e.name },
        { key: 'dept', label: 'Department', sort: r => r.e.department, render: r => esc(r.e.department), csv: r => r.e.department },
        { key: 'rating', label: 'Rating', cls: 'num', sort: r => +r.e.rating, render: r => `<span class="c-gold fw-7"><i class="bi bi-star-fill"></i> ${esc(r.e.rating)}</span>`, csv: r => r.e.rating },
        { key: 'hk', label: 'HK Tasks Done', cls: 'num', sort: r => r.hkDone, render: r => r.hk ? `${r.hkDone} / ${r.hk}` : '—', csv: r => r.hkDone },
        { key: 'bks', label: 'Bookings', cls: 'num', render: r => r.bks || '—' },
        { key: 'collected', label: 'Collected', cls: 'num', render: r => r.collected ? fmt.money(r.collected) : '—' },
        { key: 'mt', label: 'Maint. Jobs', cls: 'num', sort: r => r.mtDone, render: r => r.mt ? `${r.mtDone} / ${r.mt}` : '—', csv: r => r.mtDone },
        { key: 'act', label: '', sortable: false, csv: false, render: r => `<button class="act" data-rate="${r.e.id}" title="Update rating"><i class="bi bi-star"></i></button>` }
      ]
    });
    $('#pfT', body).addEventListener('click', async ev => {
      const b = ev.target.closest('[data-rate]'); if (!b) return; ev.stopPropagation();
      const e = find('employees', b.dataset.rate);
      const v = await UI.prompt({ title: 'Performance Rating · ' + e.name, icon: 'bi-star', fields: [{ name: 'rating', label: 'Rating (1.0 – 5.0)', type: 'number', min: 1, max: 5, step: 0.1, value: e.rating, required: true, col: 12 }], confirmText: 'Save Rating' });
      if (!v) return;
      const n = +v.rating; if (!(n >= 1 && n <= 5)) return UI.toast('Rating must be between 1 and 5.', 'error');
      e.rating = n.toFixed(1); Store.save(); App.log(`Performance rating for ${e.name} set to ${e.rating}`, 'bi-star');
      UI.toast(`${e.name} rated ${e.rating} ★.`, 'success'); App.refresh();
    }, true);
  }

  App.register('staff', { title: 'Staff Management', sub: 'Employees & access', render });
})();
