(() => {
  'use strict';
  const STYLE_ID = 'adminStaffTimeCorrectionsStyles';
  let staffRows = [];
  let recordRows = [];
  let selectedStaff = '';
  let selectedRecord = '';
  let currentMonth = '';
  let generation = 0;
  const isAdmin = () => state?.profile?.active === true && state?.profile?.role === 'admin';
  const el = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const hh = value => value ? String(value).slice(0,5) : '';
  const labelDate = value => value ? new Date(value+'T12:00:00').toLocaleDateString('es-ES') : '';
  const madridToday = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date());
  function monthRange(month) {
    const [year, m] = month.split('-').map(Number);
    return {from:`${month}-01`, to:`${year}-${String(m).padStart(2,'0')}-${String(new Date(year,m,0).getDate()).padStart(2,'0')}`};
  }
  function styles() {
    if (el(STYLE_ID)) return;
    const css = document.createElement('style'); css.id=STYLE_ID;
    css.textContent=`
      .astc{max-width:1000px;margin:0 auto;padding:12px}
      .astc-card{background:white;border:1px solid #dbe8de;border-radius:14px;padding:16px;margin:12px 0}
      .astc-controls{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      .astc label{display:block;font-size:14px;margin:10px 0}
      .astc input,.astc select,.astc textarea{width:100%;box-sizing:border-box;margin-top:5px}
      .astc button{width:auto;margin:5px 5px 5px 0}
      .astc-list{display:grid;gap:8px}
      .astc-list button{text-align:left;width:100%;background:#f6faf7;border:1px solid #dbe8de;border-radius:10px;padding:12px}
      .astc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      .astc-note{color:#60766a;font-size:13px;line-height:1.5}
      .astc-error{color:#a02d24}
      @media(max-width:600px){.astc-controls,.astc-grid{grid-template-columns:1fr}}
    `;
    document.head.appendChild(css);
  }
  function active(token) {return token === generation && isAdmin() && !!el('astcRoot')?.isConnected;}
  async function openScreen() {
    if (!isAdmin()) return;
    styles();
    const token=++generation;
    currentMonth=madridToday().slice(0,7);
    selectedStaff=''; selectedRecord=''; recordRows=[];
    state.view='admin';
    content.innerHTML=`<main id="astcRoot" class="astc">
      <button id="astcBack" class="ghost" type="button">← Gestión de personal</button>
      <h2>✏️ Corrección administrativa de jornadas</h2>
      <p class="astc-note">Solo administración. Selecciona una jornada registrada de un trabajador. Cada cambio exige un motivo y conserva auditoría.</p>
      <section class="astc-card"><div class="astc-controls">
        <label>Trabajador<select id="astcStaff"><option value="">Cargando trabajadores…</option></select></label>
        <label>Mes<input id="astcMonth" type="month" value="${currentMonth}"></label>
      </div><button id="astcLoad" class="secondary" type="button">Consultar jornadas</button></section>
      <section class="astc-card"><h3>Jornadas registradas</h3><div id="astcRecords" class="astc-list" aria-live="polite">Selecciona un trabajador.</div></section>
      <section id="astcEditor" class="astc-card" hidden></section>
      <section id="astcHistory" class="astc-card" hidden></section>
      </main>`;
    el('astcBack').onclick=()=>{
      ++generation;
      if(typeof window.openStaffManagementMenu==='function')window.openStaffManagementMenu();
      else if(typeof window.renderStaffHomeV2==='function')window.renderStaffHomeV2();
    };
    el('astcLoad').onclick=loadRecords;
    el('astcStaff').onchange=()=>{selectedStaff=el('astcStaff').value;selectedRecord='';loadRecords();};
    el('astcMonth').onchange=()=>{currentMonth=el('astcMonth').value;selectedRecord='';loadRecords();};
    try {
      const {data,error}=await db.rpc('admin_list_staff_for_time_corrections');
      if(error)throw error;
      if(!active(token))return;
      staffRows=data||[];
      el('astcStaff').innerHTML='<option value="">Selecciona un trabajador</option>'+staffRows.map(x=>`<option value="${esc(x.staff_user_id)}">${esc(x.full_name)}${x.active?'':' (inactivo)'}</option>`).join('');
      el('astcRecords').textContent=staffRows.length?'Selecciona un trabajador.':'No hay trabajadores con rol staff.';
    }catch(error){console.error('Error listando trabajadores:',error);if(active(token))el('astcRecords').textContent='No se pudo cargar el listado de trabajadores.';}
  }
  async function loadRecords() {
    if(!isAdmin()||!el('astcRoot'))return;
    const token=++generation;
    selectedStaff=el('astcStaff').value;currentMonth=el('astcMonth').value;
    selectedRecord='';el('astcEditor').hidden=true;el('astcHistory').hidden=true;
    const box=el('astcRecords');
    if(!selectedStaff||!/^\d{4}-(0[1-9]|1[0-2])$/.test(currentMonth)) {box.textContent='Selecciona un trabajador y un mes válido.';return;}
    box.textContent='Consultando jornadas…';
    try {
      const range=monthRange(currentMonth);
      const {data,error}=await db.rpc('admin_get_staff_time_correction_records',{
        p_staff_user_id:selectedStaff,p_from:range.from,p_to:range.to
      });
      if(error)throw error;
      if(!active(token))return;
      recordRows=data||[];
      if(!recordRows.length){box.textContent='No hay jornadas registradas en este mes.';return;}
      box.innerHTML=recordRows.map(r=>`<button type="button" data-record="${esc(r.record_id)}"><strong>${labelDate(r.work_date)}</strong><br>Previsto: ${esc(hh(r.expected_start_1))}–${esc(hh(r.expected_end_1))}${r.expected_start_2?' · '+esc(hh(r.expected_start_2))+'–'+esc(hh(r.expected_end_2)):''}<br>Realizado: ${esc(hh(r.actual_start_1))}–${esc(hh(r.actual_end_1))}${r.actual_start_2?' · '+esc(hh(r.actual_start_2))+'–'+esc(hh(r.actual_end_2)):''}<br><small>Trabajado: ${esc(r.worked_minutes)} min · Correcciones: ${esc(r.correction_count)}</small></button>`).join('');
      box.querySelectorAll('[data-record]').forEach(b=>b.onclick=()=>showRecord(b.dataset.record));
    }catch(error){console.error('Error consultando jornadas:',error);if(active(token))box.textContent='No se pudieron consultar las jornadas.';}
  }
  function showRecord(id) {
    if(!isAdmin())return;
    const row=recordRows.find(r=>r.record_id===id);
    if(!row)return;
    selectedRecord=id;
    const editor=el('astcEditor');editor.hidden=false;
    editor.innerHTML=`<h3>Corregir jornada del ${labelDate(row.work_date)}</h3>
      <p class="astc-note">Horario previsto: ${esc(hh(row.expected_start_1))}–${esc(hh(row.expected_end_1))}${row.expected_start_2?' · '+esc(hh(row.expected_start_2))+'–'+esc(hh(row.expected_end_2)):''}. No se modifica el horario previsto.</p>
      <form id="astcForm"><div class="astc-grid">
        <label>Entrada mañana<input name="start1" type="time" required value="${esc(hh(row.actual_start_1))}"></label>
        <label>Salida mañana<input name="end1" type="time" required value="${esc(hh(row.actual_end_1))}"></label>
        <label>Entrada tarde<input name="start2" type="time" value="${esc(hh(row.actual_start_2))}"></label>
        <label>Salida tarde<input name="end2" type="time" value="${esc(hh(row.actual_end_2))}"></label>
      </div><label>Motivo de la corrección *<textarea name="reason" rows="3" minlength="5" maxlength="1000" required placeholder="Indica por qué se modifica la jornada"></textarea></label>
      <button type="submit" class="primary">Guardar corrección auditada</button>
      <div id="astcSaveMessage" role="status" aria-live="polite"></div></form>`;
    el('astcForm').addEventListener('submit',saveCorrection);
    loadHistory(id);
  }
  async function loadHistory(id) {
    const box=el('astcHistory');if(!box)return;
    box.hidden=false;box.innerHTML='<h3>Histórico de correcciones</h3><p>Cargando…</p>';
    try {
      const {data,error}=await db.rpc('admin_get_staff_time_correction_history',{p_record_id:id});
      if(error)throw error;
      if(!box.isConnected||selectedRecord!==id)return;
      const rows=data||[];
      box.innerHTML='<h3>Histórico de correcciones</h3>'+(rows.length?rows.map(r=>`<article class="astc-card"><strong>${esc(r.corrected_by_name)}</strong> · ${esc(new Date(r.corrected_at).toLocaleString('es-ES'))}<p>${esc(r.reason)}</p><details><summary>Ver valores anteriores y nuevos</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">Antes: ${esc(JSON.stringify(r.previous_data,null,2))}\nDespués: ${esc(JSON.stringify(r.new_data,null,2))}</pre></details></article>`).join(''):'<p class="astc-note">Esta jornada no tiene correcciones anteriores.</p>');
    }catch(error){console.error('Error consultando auditoría:',error);if(box.isConnected&&selectedRecord===id)box.innerHTML='<h3>Histórico de correcciones</h3><p class="astc-error">No se pudo consultar el histórico.</p>';}
  }
  async function saveCorrection(event) {
    event.preventDefault();
    if(!isAdmin()||!selectedRecord)return;
    const form=event.currentTarget,values=new FormData(form);
    const start1=String(values.get('start1')||''),end1=String(values.get('end1')||'');
    const start2=String(values.get('start2')||'')||null,end2=String(values.get('end2')||'')||null;
    const reason=String(values.get('reason')||'').trim();
    if(!start1||!end1||end1<=start1||Boolean(start2)!==Boolean(end2)||(start2&&(end2<=start2||start2<end1))){el('astcSaveMessage').textContent='Revisa los tramos horarios.';return;}
    if(reason.length<5||reason.length>1000){el('astcSaveMessage').textContent='El motivo debe tener entre 5 y 1000 caracteres.';return;}
    if(!confirm('¿Confirmas esta corrección administrativa? Quedará registrada con tu identidad y motivo.'))return;
    const button=form.querySelector('[type="submit"]');button.disabled=true;button.textContent='Guardando…';
    const recordId=selectedRecord;
    try {
      const {error}=await db.rpc('admin_correct_staff_time_record',{
        p_record_id:recordId,p_actual_start_1:start1,p_actual_end_1:end1,
        p_actual_start_2:start2,p_actual_end_2:end2,p_reason:reason
      });
      if(error)throw error;
      alert('Corrección guardada y auditada correctamente.');
      await loadRecords();
      if(recordRows.some(r=>r.record_id===recordId))showRecord(recordId);
    }catch(error){console.error('Error corrigiendo jornada:',error);el('astcSaveMessage').textContent='No se pudo guardar: '+(error.message||'Error desconocido');button.disabled=false;button.textContent='Guardar corrección auditada';}
  }
  window.openAdminStaffTimeCorrections=openScreen;
})();
