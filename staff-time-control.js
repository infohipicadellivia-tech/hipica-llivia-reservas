(() => {
  'use strict';
  const ROLES = ['staff', 'admin'];
  const DAY_NAMES = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
  const STATUS_LABELS = {
    rest:'🔵 Descanso', holiday:'🟣 Festivo', rest_holiday:'🔵🟣 Descanso/Festivo',
    vacation:'🏖️ Vacaciones', sick_leave:'🏥 Baja', medical:'🩺 Visita médica',
    partial_absence:'🩺 Ausencia parcial autorizada', personal:'📋 Permiso personal',
    other:'📋 Ausencia autorizada', rest_change:'🔵 Cambio de descanso',
    future:'🔒 Futuro', pending:'⏳ Pendiente', missing:'⚠️ Sin registrar',
    ok:'✅ Registrado', short:'✅ Registrado · Menos horas', extra:'✅ Registrado · Horas adicionales'
  };
  let weekDate = new Date();
  let screenOpen = false;
  let loading = false;
  let activeDate = null;
  let editMode = null;
  let weekRows = [];
  let approvedAbsences = [];
  let loadGeneration = 0;

  const STYLE_ID = 'staff-time-control-corrections-styles';
  if (!document.getElementById(STYLE_ID)) {
    const css = document.createElement('style');
    css.id = STYLE_ID;
    css.textContent = `
      .staff-time-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:14px 0}
      .staff-time-toolbar button{width:auto;margin:0}
      .staff-time-day{margin:10px 0;padding:14px;border:1px solid var(--line,#d9e3dc);border-radius:12px;background:#fff}
      .staff-time-day h3{margin:0 0 8px;font-size:16px}
      .staff-time-status{margin:8px 0;font-weight:700}
      .staff-time-hours{margin:8px 0;font-size:14px}
      .staff-time-fields{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}
      .staff-time-fields label{display:block;font-size:13px}
      .staff-time-fields input{width:100%;box-sizing:border-box;margin-top:5px}
      .staff-time-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
      .staff-time-actions button{width:auto;margin:0}
      .staff-time-day .muted{font-size:13px}
      .staff-time-form{margin-top:12px;padding:12px;background:#f7faf8;border-radius:10px}
      .staff-time-form textarea{width:100%;box-sizing:border-box}
      @media(max-width:480px){.staff-time-day{padding:11px}.staff-time-fields{gap:8px}}
    `;
    document.head.appendChild(css);
  }

  const allowed = () => !!state?.profile && ROLES.includes(state.profile.role);
  function localDateString(d) {
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
  const madridToday = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date());
  function parseDate(value) { const [y,m,d] = value.split('-').map(Number); return new Date(y,m-1,d,12); }
  function mondayOf(value) {
    const d = new Date(value);
    d.setHours(12,0,0,0);
    d.setDate(d.getDate() - (d.getDay()+6)%7);
    return d;
  }
  const formatDate = value => parseDate(value).toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit',year:'numeric'});
  const timeValue = value => value ? String(value).slice(0,5) : '';
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const isTodayOrPast = value => value <= madridToday();
  function isNonWorking(row) {
    if (row.day_type !== 'work') return true;
    return approvedAbsences.some(a => a.starts_on <= row.work_date && a.ends_on >= row.work_date && a.start_time == null && a.end_time == null);
  }
  const canRegister = row => isTodayOrPast(row.work_date) && !isNonWorking(row) && !row.has_time_record;
  const canCorrect = row =>   isTodayOrPast(row.work_date) &&   !!row.has_time_record &&   Number(row.difference_minutes) !== 0;
  const statusLabel = row => STATUS_LABELS[row.control_status] || escapeHtml(row.control_status || 'Pendiente');
  function hoursLabel(row,prefix) {
    const s1=timeValue(row[`${prefix}_start_1`]),e1=timeValue(row[`${prefix}_end_1`]);
    const s2=timeValue(row[`${prefix}_start_2`]),e2=timeValue(row[`${prefix}_end_2`]);
    return s1 && e1 ? `${s1}–${e1}${s2&&e2?' · '+s2+'–'+e2:''}` : 'Sin horario';
  }
  function renderForm(row, correcting) {
    const prefix = correcting ? 'actual' : 'expected';
    const action = correcting ? '✏️ Guardar corrección' : '✅ Confirmar jornada';
    return `<form class="staff-time-form" data-date="${escapeHtml(row.work_date)}" data-mode="${correcting?'correct':'register'}">
      <div class="staff-time-fields">
        <label>Entrada mañana<input type="time" name="start1" required value="${timeValue(row[`${prefix}_start_1`])}"></label>
        <label>Salida mañana<input type="time" name="end1" required value="${timeValue(row[`${prefix}_end_1`])}"></label>
        <label>Entrada tarde<input type="time" name="start2" value="${timeValue(row[`${prefix}_start_2`])}"></label>
        <label>Salida tarde<input type="time" name="end2" value="${timeValue(row[`${prefix}_end_2`])}"></label>
      </div>
      ${correcting ? `<label style="display:block;margin-top:12px">Motivo de la corrección *<textarea name="reason" rows="3" minlength="5" maxlength="1000" required placeholder="Explica por qué necesitas corregir la jornada"></textarea></label>` : `<label style="display:block;margin-top:12px">Observaciones (opcional)<textarea name="notes" rows="2"></textarea></label>`}
      <div class="staff-time-actions"><button class="primary" type="submit">${action}</button><button class="ghost" type="button" data-staff-cancel>Cancelar</button></div>
    </form>`;
  }
  function renderDay(row) {
    const dateKey=escapeHtml(row.work_date);
    const dayName=DAY_NAMES[parseDate(row.work_date).getDay()];
    const dayAbsences=approvedAbsences.filter(a=>a.starts_on<=row.work_date&&a.ends_on>=row.work_date);
    const absenceLabels={vacation:'🏖️ Vacaciones',sick_leave:'🤒 Baja médica',medical:'🩺 Visita médica',personal:'👤 Permiso personal',other:'📋 Otros permisos',rest_change:'🔄 Cambio de descanso'};
    let detail='';
    dayAbsences.forEach(a=>{
      const label=absenceLabels[a.absence_type]||'Ausencia autorizada';
      detail+=`<div class="notice" style="margin-top:10px"><strong>${escapeHtml(label)} aprobada</strong>${a.start_time&&a.end_time?`<div style="margin-top:5px">🕒 Ausencia autorizada: ${timeValue(a.start_time)}–${timeValue(a.end_time)}</div><div class="muted">Duración: ${escapeHtml(a.absence_minutes)} minutos</div>`:'<div class="muted">Ausencia de jornada completa</div>'}</div>`;
    });
    if (row.day_type==='work') {
      detail+=`<div class="staff-time-hours"><strong>Previsto:</strong> ${escapeHtml(hoursLabel(row,'expected'))}</div>`;
      if (row.has_time_record) {
        detail+=`<div class="staff-time-hours"><strong>Realizado:</strong> ${escapeHtml(hoursLabel(row,'actual'))}</div><div class="muted">Trabajado: ${escapeHtml(row.worked_minutes)} min · Diferencia: ${Number(row.difference_minutes)>0?'+':''}${escapeHtml(row.difference_minutes)} min</div>`;
      }
    }
    if (canRegister(row)) detail+=`<button class="secondary" type="button" data-staff-edit="${dateKey}">✏️ Registrar jornada</button>`;
    if (canCorrect(row)) detail+=`<button class="secondary" type="button" data-staff-correct="${dateKey}">✏️ Corregir jornada</button>`;
    if (activeDate===row.work_date) {
      if (editMode==='register' && canRegister(row)) detail+=renderForm(row,false);
      if (editMode==='correct' && canCorrect(row)) detail+=renderForm(row,true);
    }
    return `<article class="staff-time-day"><h3>${dayName} ${formatDate(row.work_date)}</h3><div class="staff-time-status">${statusLabel(row)}</div>${detail}</article>`;
  }
  function renderWeek() {
    if(!screenOpen || state.view!=='admin')return;
    const monday=mondayOf(weekDate),sunday=new Date(monday);sunday.setDate(sunday.getDate()+6);
    content.innerHTML=`
      <button id="staffTimeBack" class="ghost" type="button">← Volver a Gestión</button>
      <section class="hero"><h2>🕒 Mi control horario</h2><p>Consulta, confirma y corrige tus jornadas realizadas.</p></section>
      <div class="staff-time-actions"><button id="openStaffAbsences" class="secondary" type="button">🏖️ Mis ausencias</button></div>
      <div class="staff-time-toolbar"><button id="staffPrevWeek" class="secondary" type="button">◀ Anterior</button><strong>${formatDate(localDateString(monday))} – ${formatDate(localDateString(sunday))}</strong><button id="staffNextWeek" class="secondary" type="button">Siguiente ▶</button></div>
      <div id="staffWeekDays">${weekRows.map(renderDay).join('')}</div><div id="staffTimeMessage" role="status" aria-live="polite"></div>`;
    document.getElementById('openStaffAbsences').onclick=()=>{
      if(typeof window.openStaffAbsences==='function')window.openStaffAbsences();
      else alert('El módulo de ausencias todavía no está disponible.');
    };
    document.getElementById('staffTimeBack').onclick=()=>{
      screenOpen=false;activeDate=null;editMode=null;loadGeneration++;
      window.staffManagementMenuActive=false;
      if(state.profile?.role==='staff'&&typeof window.renderStaffHomeV2==='function')return window.renderStaffHomeV2();
      if(typeof window.openStaffManagementMenu==='function')window.openStaffManagementMenu();
      else setView('admin');
    };
    document.getElementById('staffPrevWeek').onclick=()=>{weekDate.setDate(weekDate.getDate()-7);activeDate=null;editMode=null;loadWeek();};
    document.getElementById('staffNextWeek').onclick=()=>{weekDate.setDate(weekDate.getDate()+7);activeDate=null;editMode=null;loadWeek();};
    content.querySelectorAll('[data-staff-edit]').forEach(b=>b.onclick=()=>{activeDate=b.dataset.staffEdit;editMode='register';renderWeek();});
    content.querySelectorAll('[data-staff-correct]').forEach(b=>b.onclick=()=>{activeDate=b.dataset.staffCorrect;editMode='correct';renderWeek();});
    content.querySelectorAll('[data-staff-cancel]').forEach(b=>b.onclick=()=>{activeDate=null;editMode=null;renderWeek();});
    const form=content.querySelector('.staff-time-form');
    if(form)form.addEventListener('submit',submitDay);
  }
  async function loadWeek() {
    if(!allowed() || !screenOpen)return;
    const generation=++loadGeneration;
    loading=true;
    const monday=mondayOf(weekDate),sunday=new Date(monday);sunday.setDate(sunday.getDate()+6);
    const requestedWeek=localDateString(weekDate);
    try {
      const [weekResult,absencesResult]=await Promise.all([
        db.rpc('staff_get_my_week_control',{p_week_date:requestedWeek}),
        db.rpc('staff_get_my_approved_absences',{p_starts_on:localDateString(monday),p_ends_on:localDateString(sunday)})
      ]);
      if(weekResult.error)throw weekResult.error;
      if(absencesResult.error)throw absencesResult.error;
      if(!screenOpen||generation!==loadGeneration||requestedWeek!==localDateString(weekDate))return;
      weekRows=weekResult.data||[];
      approvedAbsences=absencesResult.data||[];
      renderWeek();
    }catch(error){
      console.error('Error cargando control horario:',error);
      if(screenOpen&&generation===loadGeneration){
        content.innerHTML='<div class="card error">No se pudo cargar el control horario.</div><button id="staffTimeBack" class="ghost" type="button">← Volver a Gestión</button>';
        document.getElementById('staffTimeBack').onclick=()=>{screenOpen=false;loadGeneration++;setView('admin');};
      }
    }finally{if(generation===loadGeneration)loading=false;}
  }
  function validTimes(start1,end1,start2,end2) {
    return !!start1 && !!end1 && end1>start1 && Boolean(start2)===Boolean(end2) && (!start2 || (end2>start2 && start2>=end1));
  }
  async function submitDay(event) {
    event.preventDefault();
    const form=event.currentTarget,dateKey=form.dataset.date,mode=form.dataset.mode;
    const row=weekRows.find(r=>r.work_date===dateKey);
    if(!row || (mode==='correct'?!canCorrect(row):!canRegister(row))){alert('Esta jornada no se puede modificar.');return;}
    const values=new FormData(form);
    const start1=String(values.get('start1')||''),end1=String(values.get('end1')||'');
    const start2=String(values.get('start2')||'')||null,end2=String(values.get('end2')||'')||null;
    if(!validTimes(start1,end1,start2,end2)){alert('Revisa las horas introducidas.');return;}
    const reason=String(values.get('reason')||'').trim();
    const notes=String(values.get('notes')||'').trim();
    if(mode==='correct'&&(reason.length<5||reason.length>1000)){alert('Indica un motivo de corrección de entre 5 y 1000 caracteres.');return;}
    if(!confirm(mode==='correct'?`¿Confirmas la corrección de la jornada del ${formatDate(dateKey)}? Se guardará el motivo y el histórico.`:`¿Confirmas que estas son las horas realmente trabajadas el ${formatDate(dateKey)}?`))return;
    const saveButton=form.querySelector('[type="submit"]');
    saveButton.disabled=true;saveButton.textContent='Guardando…';
    try {
      let result;
      if(mode==='correct'){
        const idResult=await db.rpc('staff_get_my_time_record_id',{p_work_date:dateKey});
        if(idResult.error)throw idResult.error;
        if(!idResult.data)throw new Error('No se encontró el identificador de esta jornada.');
        result=await db.rpc('staff_correct_time_record',{
          p_record_id:idResult.data,p_actual_start_1:start1,p_actual_end_1:end1,
          p_actual_start_2:start2,p_actual_end_2:end2,p_reason:reason
        });
      }else{
        result=await db.rpc('staff_submit_time_record',{
          p_work_date:dateKey,p_actual_start_1:start1,p_actual_end_1:end1,
          p_actual_start_2:start2,p_actual_end_2:end2,p_notes:notes||null
        });
      }
      if(result.error)throw result.error;
      activeDate=null;editMode=null;
      alert(mode==='correct'?'Jornada corregida y auditada correctamente.':'Jornada registrada correctamente.');
      await loadWeek();
    }catch(error){
      console.error('Error guardando jornada:',error);
      alert('No se pudo guardar la jornada: '+(error.message||'Error desconocido'));
      saveButton.disabled=false;
      saveButton.textContent=mode==='correct'?'✏️ Guardar corrección':'✅ Confirmar jornada';
    }
  }
  function openTimeControl() {
    if(!allowed())return;
    screenOpen=true;weekDate=new Date();activeDate=null;editMode=null;loadWeek();
  }
  function installButton() {
    if(!allowed()||state.view!=='admin')return;
    const management=document.getElementById('adminManagement');
    if(!management||document.getElementById('openStaffTimeControl'))return;
    const button=document.createElement('button');
    button.id='openStaffTimeControl';button.type='button';button.className='secondary';button.textContent='🕒 Mi control horario';
    button.addEventListener('click',openTimeControl);management.appendChild(button);
  }
  window.openStaffTimeControl=openTimeControl;
  let scheduled=false;
  const observer=new MutationObserver(()=>{
    if(scheduled||screenOpen)return;
    scheduled=true;
    requestAnimationFrame(()=>{scheduled=false;installButton();});
  });
  observer.observe(content,{childList:true,subtree:true});
  const timer=setInterval(()=>{if(!state?.profile)return;clearInterval(timer);installButton();},250);
})();
