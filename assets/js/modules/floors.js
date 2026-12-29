/* =====================================================================
   Floor Management — floor cards, visual floor map, room assignment
   ===================================================================== */
(function () {
  'use strict';
  const HEX = () => window.RoomUI ? RoomUI.ST_HEX : {};
  const roomsOf = fid => DB.rooms.filter(r => r.floorId === fid).sort((a, b) => Number(a.number) - Number(b.number));

  function render(view, params) {
    let sel = params.floor || 'all';
    const floors = DB.floors.slice().sort((a, b) => a.number - b.number);
    const roomFloors = floors.filter(f => roomsOf(f.id).length);
    const totOcc = DB.rooms.filter(r => r.status === 'Occupied').length;
    view.innerHTML = `
      <div class="page-head"><div><h1>Floor Management</h1><div class="ph-sub">${floors.length} floors · ${DB.rooms.length} rooms · ${Math.round(totOcc / Math.max(1, DB.rooms.length) * 100)}% overall occupancy</div></div>
        <div class="ph-actions"><button class="btn btn-outline" data-act="fl-assign"><i class="bi bi-arrow-left-right"></i>Assign Rooms</button><button class="btn btn-primary" data-act="fl-add"><i class="bi bi-plus-lg"></i>Add Floor</button></div></div>
      <div class="grid g-4 mb-3" id="flCards">${floors.map(f => floorCard(f)).join('')}</div>
      <div class="card">
        <div class="card-h"><h3><i class="bi bi-map"></i>Visual Floor Map</h3>
          <div class="flex items-center gap-2 wrap"><div class="seg" id="flSeg"><button data-f="all" class="${sel === 'all' ? 'active' : ''}">All</button>${roomFloors.map(f => `<button data-f="${f.id}" class="${sel === f.id ? 'active' : ''}">F${f.number}</button>`).join('')}</div></div></div>
        <div class="card-b"><div class="mb-3">${window.RoomUI ? RoomUI.legend() : ''}</div><div id="flMap"></div></div>
      </div>`;
    const drawMap = () => {
      const list = (sel === 'all' ? roomFloors.slice().reverse() : floors.filter(f => f.id === sel));
      $('#flMap', view).innerHTML = list.map(f => {
        const rs = roomsOf(f.id);
        const sea = rs.filter(r => r.wing === 'Sea View Wing'), other = rs.filter(r => r.wing !== 'Sea View Wing');
        const cnt = s => rs.filter(r => r.status === s).length;
        return `<div class="floor-plan mb-3">
          <div class="fb-h flex justify-between items-center wrap gap-2 mb-2"><h4 style="font-size:14px"><i class="bi bi-layers c-teal"></i> ${esc(f.name)} <span class="small muted fw-6">· ${esc(f.description || '')}</span></h4>
            <div class="chips"><span class="chip">${rs.length} rooms</span><span class="chip" style="color:var(--indigo)">${cnt('Occupied')} occupied</span><span class="chip" style="color:var(--orange)">${cnt('Dirty') + cnt('Cleaning')} housekeeping</span><span class="chip" style="color:var(--red)">${cnt('Maintenance') + cnt('Out of Service')} blocked</span></div></div>
          ${rs.length ? `<div class="fp-wing"><div class="fp-label"><i class="bi bi-water"></i> Sea View Wing</div><div class="room-grid">${sea.map(r => RoomUI.tile(r)).join('') || '<span class="muted small">—</span>'}</div></div>
          <div class="fp-corridor"><span><i class="bi bi-arrow-left-right"></i> Corridor · <i class="bi bi-box-arrow-up"></i> Lifts · <i class="bi bi-door-closed"></i> Fire exit · Housekeeping pantry</span></div>
          <div class="fp-wing"><div class="fp-label"><i class="bi bi-tree"></i> ${other.length && other[0].wing ? esc(other[0].wing) : 'Hill View Wing'}</div><div class="room-grid">${other.map(r => RoomUI.tile(r)).join('') || '<span class="muted small">—</span>'}</div></div>`
          : `<div class="alert alert-info small"><i class="bi bi-info-circle"></i><span>${f.number === 0 ? 'Public areas: ' + esc((f.facilities || []).join(', ')) : 'No rooms assigned to this floor yet.'}</span></div>`}
        </div>`;
      }).join('') || UI.empty('bi-building', 'No floors');
    };
    $$('#flSeg button', view).forEach(b => b.onclick = () => { $$('#flSeg button', view).forEach(x => x.classList.toggle('active', x === b)); sel = b.dataset.f; history.replaceState(null, '', '#/floors' + (sel !== 'all' ? '?floor=' + sel : '')); drawMap(); });
    view.addEventListener('click', e => {
      const t = e.target.closest('[data-room]'); if (t) return App.open.room(t.dataset.room);
      const fc = e.target.closest('[data-flview]'); if (fc && !e.target.closest('[data-act]')) { sel = fc.dataset.flview; $$('#flSeg button', view).forEach(x => x.classList.toggle('active', x.dataset.f === sel)); drawMap(); $('#flMap', view).scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
    drawMap();
  }

  function floorCard(f) {
    const rs = roomsOf(f.id), H = HEX();
    const n = s => rs.filter(r => r.status === s).length;
    const occ = rs.length ? Math.round(n('Occupied') / rs.length * 100) : 0;
    const cats = [...new Set(rs.map(r => r.category))];
    return `<div class="card hoverable" data-flview="${f.id}"><div class="card-b">
      <div class="flex justify-between items-center"><div class="flex items-center gap-2"><div class="li-ic tone-navy fw-7">${f.number === 0 ? 'G' : f.number}</div><div><div class="fw-7">${esc(f.name)}</div><div class="xs muted">${rs.length ? rs.length + ' rooms' : (f.facilities || []).length ? 'Public areas' : 'No rooms'}</div></div></div>
        <div class="act-group"><button class="act" data-act="fl-edit" data-id="${f.id}" title="Edit"><i class="bi bi-pencil"></i></button><button class="act danger" data-act="fl-del" data-id="${f.id}" title="Delete"><i class="bi bi-trash"></i></button></div></div>
      <div class="xs muted mt-2" style="min-height:34px">${esc(f.description || '')}</div>
      ${rs.length ? `<div class="flex justify-between small mt-2"><span class="muted">Occupancy</span><b>${occ}%</b></div><div class="progress mt-1"><span style="width:${occ}%"></span></div>
      <div class="status-bar mt-2">${C.ROOM_STATUSES.map(s => n(s) ? `<span title="${s}: ${n(s)}" style="width:${n(s) / rs.length * 100}%;background:${H[s]}"></span>` : '').join('')}</div>
      <div class="grid g-3 mt-2" style="gap:6px;text-align:center"><div><div class="fw-7 c-green">${n('Available')}</div><div class="xs muted">Vacant</div></div><div><div class="fw-7 c-orange">${n('Dirty') + n('Cleaning')}</div><div class="xs muted">Cleaning</div></div><div><div class="fw-7 c-red">${n('Maintenance') + n('Out of Service')}</div><div class="xs muted">Blocked</div></div></div>
      <div class="chips mt-2">${cats.map(c => `<span class="chip" style="font-size:11px">${esc(c)}</span>`).join('')}</div>` : `<div class="chips mt-2">${(f.facilities || []).map(x => `<span class="chip" style="font-size:11px">${esc(x)}</span>`).join('')}</div>`}
    </div></div>`;
  }

  function floorForm(id) {
    const f = id ? find('floors', id) : null;
    const nextNo = Math.max(...DB.floors.map(x => x.number)) + 1;
    UI.prompt({
      title: f ? 'Edit ' + f.name : 'Add Floor', icon: 'bi-building', confirmText: f ? 'Save Changes' : 'Add Floor', size: '',
      fields: [
        { name: 'number', label: 'Floor number', type: 'number', col: 4, value: f ? f.number : nextNo, required: true, min: -3 },
        { name: 'name', label: 'Floor name', col: 8, required: true, value: f ? f.name : nextNo + 'th Floor' },
        { name: 'description', label: 'Description', type: 'textarea', col: 12, rows: 2, value: f ? f.description : '' },
        { name: 'facilities', label: 'Facilities (comma separated)', col: 12, value: f ? (f.facilities || []).join(', ') : '', placeholder: 'e.g. Sky lounge, Gym, Laundry room' }
      ]
    }).then(v => {
      if (!v) return;
      if (DB.floors.some(x => x.number === v.number && x.id !== (f && f.id))) return UI.toast(`Floor number ${v.number} already exists.`, 'error');
      const data = { number: v.number, name: v.name, description: v.description, facilities: v.facilities ? v.facilities.split(',').map(s => s.trim()).filter(Boolean) : [] };
      if (f) { Object.assign(f, data); App.log(`Floor "${f.name}" updated.`, 'bi-building'); UI.toast(`${f.name} updated.`, 'success', 'Floor saved'); }
      else { const nf = Object.assign({ id: 'F-' + v.number + (find('floors', 'F-' + v.number) ? '-' + Date.now().toString(36) : '') }, data); DB.floors.push(nf); App.log(`Floor "${nf.name}" created.`, 'bi-building-add'); UI.toast(`${nf.name} created. Assign rooms to it from "Assign Rooms".`, 'success', 'Floor added'); }
      Store.save(); App.refresh();
    });
  }
  async function deleteFloor(id) {
    const f = find('floors', id); if (!f) return;
    const n = roomsOf(id).length;
    if (n) return UI.toast(`${f.name} has ${n} rooms. Move them to another floor before deleting.`, 'error', 'Delete blocked');
    if (!(await UI.confirm({ title: 'Delete floor', heading: `Delete ${f.name}?`, message: 'This floor will be removed permanently.', confirmText: 'Delete Floor', danger: true }))) return;
    DB.floors = DB.floors.filter(x => x.id !== id);
    App.log(`Floor "${f.name}" deleted.`, 'bi-trash'); Store.save(); UI.toast(`${f.name} deleted.`, 'success'); App.refresh();
  }
  function assignRooms() {
    const floors = DB.floors.slice().sort((a, b) => a.number - b.number);
    let src = floors.find(f => roomsOf(f.id).length).id, picked = new Set();
    const m = UI.modal({
      title: 'Assign Rooms to Floor', icon: 'bi-arrow-left-right', size: 'lg', sub: 'Select rooms and move them to a different floor',
      body: `<div class="form-grid mb-2">${UI.field({ name: 'src', label: 'Show rooms from', type: 'select', col: 6, value: src, options: floors.map(f => ({ value: f.id, label: `${f.name} (${roomsOf(f.id).length})` })) })}${UI.field({ name: 'dst', label: 'Move selected rooms to', type: 'select', col: 6, options: floors.map(f => ({ value: f.id, label: f.name })) })}</div>
        <div class="flex justify-between items-center mb-1"><span class="small muted" id="asCnt">0 selected</span><button class="btn btn-ghost btn-xs" id="asAll">Select all</button></div><div class="room-grid" id="asGrid" style="max-height:360px;overflow:auto;padding:2px"></div>`,
      buttons: [{ label: 'Cancel', onClick: x => x.close() }, { label: 'Move Rooms', cls: 'btn-primary', icon: 'bi-check-lg', onClick: x => {
        const dst = $('select[name=dst]', x.body).value;
        if (!picked.size) return UI.toast('Select at least one room.', 'error');
        if (dst === src) return UI.toast('Choose a different destination floor.', 'error');
        picked.forEach(id => { const r = find('rooms', id); r.floorId = dst; });
        App.log(`${picked.size} room(s) moved to ${find('floors', dst).name}.`, 'bi-arrow-left-right');
        Store.save(); x.close(); UI.toast(`${picked.size} room(s) assigned to ${find('floors', dst).name}.`, 'success', 'Rooms reassigned'); App.refresh();
      } }]
    });
    const draw = () => { $('#asGrid', m.body).innerHTML = roomsOf(src).map(r => RoomUI.tile(r, { selected: picked.has(r.id) })).join('') || UI.empty('bi-door-closed', 'No rooms on this floor'); $('#asCnt', m.body).textContent = picked.size + ' selected'; };
    $('select[name=src]', m.body).onchange = e => { src = e.target.value; picked.clear(); draw(); };
    $('#asGrid', m.body).onclick = e => { const t = e.target.closest('[data-room]'); if (!t) return; picked.has(t.dataset.room) ? picked.delete(t.dataset.room) : picked.add(t.dataset.room); draw(); };
    $('#asAll', m.body).onclick = () => { roomsOf(src).forEach(r => picked.add(r.id)); draw(); };
    draw();
  }

  App.register('floors', { title: 'Floors', sub: 'Floor plans & occupancy', render });
  App.on('fl-add', () => floorForm(null));
  App.on('fl-edit', el => floorForm(el.dataset.id));
  App.on('fl-del', el => deleteFloor(el.dataset.id));
  App.on('fl-assign', () => assignRooms());
})();
