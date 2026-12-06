(() => {
  'use strict';
  // Hípica de Llívia, Calendario V4.4. La capacidad se indica visualmente;
  // las autorizaciones y validaciones siguen siendo responsabilidad del backend.
  const ROLES=['staff','admin'];
  const DAYS=['','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
  let anchorDate=startOfDay(new Date()), calendarMode='today', generation=0;
  const $=selector=>content.querySelector(selector);
  const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const notify=message=>typeof window.toast==='function'?window.toast(message):alert(message);
  function startOfDay(d){const x=new Date(d);x.setHours(0,0,0,0);return x;}
  function addDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x;}
  function isoDay(d){return d.getDay()||7;}
  function key(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
  function parseDay(s){return startOfDay(new Date(`${s}T12:00:00`));}
  function localTime(d,t){return new Date(`${key(d)}T${t}`);}
  function hour(v){return new Intl.DateTimeFormat('es-ES',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'}).format(new Date(v));}
  function isStaff(){return !!state?.profile&&ROLES.includes(state.profile.role);}
  function dateInMadrid(value){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value));const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`;}
  const style=document.createElement('style');style.id='adminCalendarV44Styles';
  style.textContent=`
    .calendar-launch{margin:12px 0;width:100%}
    .calendar-toolbar{display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap;margin:10px 0}
    .calendar-toolbar-group{display:flex;gap:7px;align-items:center;flex-wrap:wrap}
    .calendar-toolbar button{width:auto;margin:0;padding:8px 12px;font-size:13px}
    .calendar-toolbar .calendar-arrow{min-width:40px;font-size:17px}
    .calendar-day{border:1px solid var(--line);border-radius:14px;margin:10px 0;overflow:hidden;background:#fff}
    .calendar-day-head{padding:11px 13px;background:#edf5f1;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
    .calendar-day-head h3{margin:0;font-size:16px}
    .calendar-day-actions{display:flex;gap:7px;align-items:center;flex-wrap:wrap;font-size:12px}
    .calendar-day-actions button{width:auto;margin:0;padding:6px 9px;font-size:11px}
    .calendar-day.closed-day .calendar-day-head{background:#f8ece9}
    .calendar-slot{padding:10px 12px;border-top:1px solid var(--line);background:#fff}
    .calendar-slot-time{font-weight:850;color:var(--green);min-width:52px}
    .calendar-entry{display:grid;grid-template-columns:54px minmax(0,1fr);gap:9px;align-items:start}
    .calendar-entry .row{gap:6px;flex-wrap:wrap}
    .calendar-booked{background:#fff;border-left:4px solid #9fbea8}
    .calendar-booked.occupancy-high{border-left-color:#d7b66b}
    .calendar-booked.occupancy-over{border-left-color:#c98e80}
    .calendar-occupancy-label{display:inline-block;margin:2px 0;padding:4px 9px;border-radius:20px;font-size:11px;font-weight:750}
    .calendar-occupancy-label.high{background:#fbf1d9;color:#805e25}
    .calendar-occupancy-label.over{background:#f7e6e1;color:#955247}
    .calendar-conflict{background:#f7e6e1;color:#955247;border-radius:8px;padding:6px;margin-top:6px;font-size:12px;font-weight:700}
    .calendar-slot-actions{display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-top:7px}
    .calendar-slot-actions button{width:auto;margin:0;padding:7px 10px;font-size:12px;min-height:33px}
    .calendar-slot-actions [data-slot-close],.calendar-slot-actions [data-slot-open]{background:transparent;border:0;color:var(--muted);font-size:11px;padding:5px 6px;font-weight:500}
    .calendar-details{margin-top:4px;color:var(--muted);font-size:12px}
    .calendar-back{margin-bottom:8px}
    .calendar-day.calendar-today{border:2px solid var(--green)}
    .calendar-day.calendar-today .calendar-day-head{background:#dceee5}
    .calendar-footer-note{font-size:11px;color:var(--muted);margin:18px 2px 8px;line-height:1.5}
    .calendar-consent{display:inline-flex;gap:4px;margin-top:5px;padding:4px 8px;border-radius:99px;font-size:11px;font-weight:800}
    .calendar-consent.ok{background:#e2f2e8;color:#176b3a}
    .calendar-consent.warning,.calendar-consent.danger{background:#fff1c7;color:#755817}
    .calendar-consent.none{background:#edf0ef;color:#52605a}
    .calendar-booking-item{padding:7px 0;border-bottom:1px solid var(--line)}
    .calendar-booking-item:last-child{border-bottom:0}
    .calendar-month-picker{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-top:8px}
    .calendar-month-picker button{min-width:0;width:100%;margin:0;padding:9px 2px;font-size:12px;border:1px solid var(--line);border-radius:7px;background:#fff}
    .calendar-month-picker button.has-booking{background:#e5f3eb;font-weight:800}
    .calendar-month-picker button.selected{outline:2px solid var(--green)}
    .calendar-month-picker .calendar-weekday{text-align:center;font-size:11px;color:var(--muted);font-weight:700;padding:5px 0}
    .calendar-month-picker .calendar-empty{min-height:30px}
    .calendar-month-controls{display:flex;justify-content:space-between;align-items:center;gap:8px}
    .calendar-month-controls button{width:auto;margin:0;padding:7px 12px}
    .period-card.inactive{opacity:.62}.period-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
    .period-form{border:1px solid var(--line);border-radius:15px;padding:14px;margin:12px 0;background:#fff}
    @media(max-width:520px){.calendar-toolbar button{padding:7px 9px;font-size:12px}.calendar-entry{grid-template-columns:48px minmax(0,1fr);gap:6px}.calendar-slot-time{min-width:48px}}
  `;
  document.getElementById(style.id)?.remove();document.head.appendChild(style);

  function ruleApplies(rule,date,data){
    const d=key(date),weekday=isoDay(date);
    if((rule.valid_from&&d<rule.valid_from)||(rule.valid_to&&d>rule.valid_to))return false;
    if(rule.weekday===weekday)return true;
    return [2,3].includes(weekday)&&rule.weekday===4&&data.periods.some(p=>d>=p.starts_on&&d<=p.ends_on&&p.open_all_days);
  }
  function latestException(date,time,data){return data.exceptions.filter(x=>x.exception_date===key(date)&&(time===null?!x.start_time:x.start_time?.slice(0,5)===time)).at(-1);}
  function isClosed(date,time,data){return latestException(date,time,data)?.exception_type==='closed';}
  function isDayClosed(date,data){return latestException(date,null,data)?.exception_type==='closed';}
  function overlaps(start,end,b){return start<new Date(b.ends_at)&&end>new Date(b.starts_at);}
  function consentSummary(rows,failed){
    if(failed||!rows.length)return {label:'Sin comprobar',type:'none',names:''};
    const effective=rows.filter(x=>x.consent_status!=='not_participating');
    const signed=effective.filter(x=>['accepted','accepted_paper'].includes(x.consent_status)).length;
    const names=effective.filter(x=>!['accepted','accepted_paper'].includes(x.consent_status)).map(x=>x.participant_name||'Participante').join(', ');
    return {label:effective.length?`${signed}/${effective.length} consentimientos`:'Sin participantes efectivos',type:signed===effective.length?'ok':'warning',names};
  }
  async function loadCalendarData(from,to){
    const fromKey=key(from),toKey=key(addDays(to,-1));
    const result=await Promise.all([
      db.from('schedule_rules').select('*,services:preferred_service_id(name,duration_minutes)').eq('active',true).order('start_time'),
      db.from('booking_schedule').select('*').in('status',['pending','confirmed']).gte('starts_at',from.toISOString()).lt('starts_at',to.toISOString()).order('starts_at'),
      db.from('calendar_exceptions').select('*').gte('exception_date',fromKey).lte('exception_date',toKey),
      db.from('special_periods').select('*').eq('active',true).lte('starts_on',toKey).gte('ends_on',fromKey),
      db.from('slot_service_overrides').select('*,services:service_id(name,duration_minutes)').gte('override_date',fromKey).lte('override_date',toKey),
      db.from('services').select('id,name,duration_minutes').eq('active',true)
    ]);
    const failure=result.find(x=>x.error)?.error;if(failure)throw failure;
    const bookings=result[1].data||[];
    const ids=[...new Set(bookings.map(b=>b.booking_id).filter(Boolean))];
    const consentRows=await Promise.all(ids.map(async id=>{
      const r=await db.rpc('get_booking_liability_status',{p_booking_id:id});
      if(r.error)console.error('Consentimientos:',id,r.error);
      return [id,{rows:r.data||[],failed:!!r.error}];
    }));
    const byId=Object.fromEntries(consentRows);
    return {rules:result[0].data||[],bookings:bookings.map(b=>({...b,liabilityStatus:byId[b.booking_id]?.rows||[],liabilityError:byId[b.booking_id]?.failed??true})),exceptions:result[2].data||[],periods:result[3].data||[],overrides:result[4].data||[],services:result[5].data||[]};
  }
  function renderDay(date,data){
    const dateKey=key(date),rules=data.rules.filter(r=>ruleApplies(r,date,data));
    const dayBookings=data.bookings.filter(b=>dateInMadrid(b.starts_at)===dateKey);
    const pieces=[];
    for(const rule of rules){
      const t=rule.start_time.slice(0,5);
      const override=data.overrides.find(o=>o.override_date===dateKey&&o.start_time?.slice(0,5)===t);
      const service=override?.services||rule.services;
      const serviceId=override?.service_id||rule.preferred_service_id;
      const closed=isClosed(date,t,data),start=localTime(date,t),end=new Date(start.getTime()+(service?.duration_minutes||60)*60000);
      const overlapping=closed?[]:dayBookings.filter(b=>overlaps(start,end,b));
      const exact=dayBookings.filter(b=>b.service_id===serviceId&&Math.abs(new Date(b.starts_at)-start)<60000);
      const total=exact.reduce((sum,b)=>sum+Number(b.participant_count||0),0);
      const capacityClass=total>6?'occupancy-over':total>=4?'occupancy-high':'';
      const capacityLabel=total>6?'Capacidad superada':total>=4?'Ocupación elevada':'';
      const blocked=!closed&&!exact.length&&overlapping.length>0;
      const conflicts=new Set(overlapping.map(b=>[b.service_id,new Date(b.starts_at).getTime(),new Date(b.ends_at).getTime()].join('|'))).size>1;
      const blockers=overlapping.filter(b=>!exact.includes(b));
      const badge=capacityLabel?`<span class="calendar-occupancy-label ${total>6?'over':'high'}">${capacityLabel}</span>`:'';
      const rowHtml=exact.map(b=>{
        const consent=consentSummary(b.liabilityStatus||[],b.liabilityError);
        return `<div class="calendar-details calendar-booking-item"><strong>${escapeHtml(b.client_name||'Cliente')}</strong> · ${hour(b.starts_at)}–${hour(b.ends_at)} · ${Number(b.participant_count||1)} participante(s) · ${escapeHtml(b.status)}<div class="calendar-consent ${consent.type}">${escapeHtml(consent.label)}</div>${consent.names?`<div class="calendar-details">Falta: ${escapeHtml(consent.names)}</div>`:''}</div>`;
      }).join('');
      const mainActions=closed?`<button class="secondary" data-slot-open="1" data-date="${dateKey}" data-time="${t}" type="button">Abrir franja</button>`:!overlapping.length?`<button class="ghost" data-slot-close="1" data-date="${dateKey}" data-time="${t}" type="button">Cerrar franja</button>`:'';
      const flexible=rule.flexible&&!overlapping.length&&!closed?`<button class="secondary" data-flex-change="1" data-date="${dateKey}" data-time="${t}" data-current-service="${serviceId}" type="button">Cambiar actividad</button>${override?`<button class="ghost" data-flex-reset="1" data-date="${dateKey}" data-time="${t}" type="button">Restaurar preferencia</button>`:''}`:'';
      // Keep the final actions container even when empty. The booking module inserts its own button there.
      pieces.push(`<div class="calendar-slot ${closed?'calendar-closed':exact.length?'calendar-booked':'calendar-free'} ${capacityClass}" data-calendar-has-bookings="${exact.length?'1':'0'}" data-calendar-blocked="${blocked?'1':'0'}"><div class="calendar-entry"><div class="calendar-slot-time">${t}</div><div><div class="row"><strong>${escapeHtml(service?.name||'Actividad')}</strong>${badge}</div>
        ${closed?'<div class="calendar-details"><strong>Franja cerrada</strong></div>':rowHtml}
        ${blockers.map(b=>`<div class="calendar-details">Bloqueado por ${escapeHtml(b.service_name)} ${hour(b.starts_at)}–${hour(b.ends_at)}</div>`).join('')}
        ${conflicts?'<div class="calendar-conflict">Actividades solapadas</div>':''}
        <div class="calendar-slot-actions">${flexible}${mainActions}</div></div></div></div>`);
    }
    // Bookings without a matching scheduled rule remain visible.
    // Mostrar las reservas que no corresponden // a una actividad programada en la parrilla. // // Comprobamos fecha, hora y servicio. // Dos actividades diferentes a la misma hora // no deben ocultarse entre sí.  const unslotted = dayBookings.filter(b => {    return !rules.some(r => {      if (!ruleApplies(r, date, data)) {       return false;     }      const ruleTime = r.start_time.slice(0, 5);      const override = data.overrides.find(o =>       o.override_date === dateKey &&       o.start_time?.slice(0, 5) === ruleTime     );      const effectiveServiceId =       override?.service_id ||       r.preferred_service_id;      const bookingTime = hour(b.starts_at);      return (       bookingTime === ruleTime &&       b.service_id === effectiveServiceId     );    });  });
    for(const b of unslotted){
      const count=Number(b.participant_count||1),capacityClass=count>6?'occupancy-over':count>=4?'occupancy-high':'';
      const badge=count>6?'<span class="calendar-occupancy-label over">Capacidad superada</span>':count>=4?'<span class="calendar-occupancy-label high">Ocupación elevada</span>':'';
      pieces.push(`<div class="calendar-slot calendar-booked ${capacityClass}" data-calendar-has-bookings="1" data-calendar-blocked="0"><div class="calendar-entry"><div class="calendar-slot-time">${hour(b.starts_at)}</div><div><div class="row"><strong>${escapeHtml(b.service_name||'Actividad')}</strong>${badge}</div><div class="calendar-details calendar-booking-item">${escapeHtml(b.client_name||'Cliente')} · ${count} participante(s)</div><div class="calendar-slot-actions"></div></div></div></div>`);
    }
    const closedDay=isDayClosed(date,data),today=dateKey===key(new Date());
    return `<section class="calendar-day ${closedDay?'closed-day':''} ${today?'calendar-today':''}" data-calendar-date="${dateKey}"><div class="calendar-day-head"><h3>${DAYS[isoDay(date)]} ${date.toLocaleDateString('es-ES',{day:'numeric',month:'short'})}${closedDay?' · CERRADO':''}</h3><div class="calendar-day-actions"><span>${dayBookings.length} reserva(s)</span>${closedDay?`<button class="secondary" data-day-open="1" data-date="${dateKey}" type="button">Abrir día</button>`:`<button class="ghost" data-day-close="1" data-date="${dateKey}" data-bookings="${dayBookings.length}" type="button">Cerrar día</button>`}</div></div>${pieces.join('')||'<div class="calendar-slot calendar-free">Día cerrado o sin reglas.</div>'}</section>`;
  }
  async function setSlotException(date,time,type){
    if(!isStaff())return notify('No tienes permisos.');
    if(!confirm(`¿Quieres ${type==='closed'?'cerrar':'abrir'} la franja del ${date} a las ${time}?`))return;
    const {error}=await db.rpc('set_calendar_exception',{p_exception_date:date,p_start_time:time,p_exception_type:type,p_reason:type==='closed'?'Cerrada desde calendario':'Reabierta desde calendario'});
    if(error){console.error(error);return notify('No se pudo actualizar la franja.');}
    notify(type==='closed'?'Franja cerrada.':'Franja abierta.');await openCalendar('today');
  }
  async function setDayException(date,type,count){
    if(!isStaff())return notify('No tienes permisos.');
    let message=`¿Quieres ${type==='closed'?'cerrar':'abrir'} el día ${date}?`;
    if(type==='closed'&&Number(count)>0)message+=`\n\nATENCIÓN: hay ${count} reservas activas. Cerrar el día NO las cancela ni modifica bonos.`;
    if(!confirm(message))return;
    const {error}=await db.rpc('set_calendar_exception',{p_exception_date:date,p_start_time:null,p_exception_type:type,p_reason:type==='closed'?'Día cerrado desde calendario':'Día reabierto desde calendario'});
    if(error){console.error(error);return notify('No se pudo actualizar el día.');}
    notify(type==='closed'?'Día cerrado.':'Día abierto.');await openCalendar('today');
  }
  function bindActions(){
    content.querySelectorAll('[data-day-close]').forEach(b=>b.onclick=()=>setDayException(b.dataset.date,'closed',b.dataset.bookings));
    content.querySelectorAll('[data-day-open]').forEach(b=>b.onclick=()=>setDayException(b.dataset.date,'open',0));
    content.querySelectorAll('[data-slot-close]').forEach(b=>b.onclick=()=>setSlotException(b.dataset.date,b.dataset.time,'closed'));
    content.querySelectorAll('[data-slot-open]').forEach(b=>b.onclick=()=>setSlotException(b.dataset.date,b.dataset.time,'open'));
    content.querySelectorAll('[data-flex-change]').forEach(b=>b.onclick=()=>changeFlexibleService(b.dataset.date,b.dataset.time,b.dataset.currentService));
    content.querySelectorAll('[data-flex-reset]').forEach(b=>b.onclick=()=>resetFlexibleService(b.dataset.date,b.dataset.time));
  }
  async function changeFlexibleService(date,time,currentServiceId){
    const data=await loadCalendarData(parseDay(date),addDays(parseDay(date),1));
    const alternatives=data.services.filter(s=>s.id!==currentServiceId);
    if(!alternatives.length)return notify('No hay otra actividad disponible.');
    content.innerHTML=`<button id="backFlexible" class="ghost" type="button">← Volver al calendario</button><h2>Cambiar actividad</h2><div class="notice">Cambio puntual para ${date} a las ${time}. El patrón habitual no cambia.</div>${alternatives.map(s=>`<button class="service-card" data-flex-target="${s.id}" type="button"><h3>${escapeHtml(s.name)}</h3><div class="muted">${s.duration_minutes||60} min</div></button>`).join('')}`;
    $('#backFlexible').onclick=()=>openCalendar('today');
    content.querySelectorAll('[data-flex-target]').forEach(b=>b.onclick=()=>applyFlexibleService(date,time,b.dataset.flexTarget,alternatives));
  }
  async function applyFlexibleService(date,time,id,alternatives){
    const target=alternatives.find(s=>s.id===id);
    if(!target||!confirm(`¿Cambiar puntualmente ${date} ${time} a ${target.name}?`))return;
    const {error}=await db.rpc('set_flexible_slot_service',{p_override_date:date,p_start_time:time,p_service_id:target.id});
    if(error){console.error(error);return notify((error.message||'').includes('SLOT_HAS_BOOKINGS')?'No se puede cambiar: ya hay reservas.':'No se pudo cambiar la actividad.');}
    notify('Actividad cambiada.');await openCalendar('today');
  }
  async function resetFlexibleService(date,time){
    if(!confirm('¿Restaurar la actividad preferente?'))return;
    const {error}=await db.rpc('clear_flexible_slot_service',{p_override_date:date,p_start_time:time});
    if(error){console.error(error);return notify('No se pudo restaurar la actividad.');}
    notify('Preferencia restaurada.');await openCalendar('today');
  }
  async function openMonthPicker(month=new Date(anchorDate.getFullYear(),anchorDate.getMonth(),1)){
    calendarMode='months';
    const first=new Date(month.getFullYear(),month.getMonth(),1),next=new Date(month.getFullYear(),month.getMonth()+1,1);
    content.innerHTML='<div class="card muted">Cargando calendario…</div>';
    try{
      const {data,error}=await db.from('booking_schedule').select('starts_at').in('status',['pending','confirmed']).gte('starts_at',first.toISOString()).lt('starts_at',next.toISOString());
      if(error)throw error;
      const occupied=new Set((data||[]).map(b=>dateInMadrid(b.starts_at)));
      const cells=Array(isoDay(first)-1).fill('<div class="calendar-empty"></div>');
      for(let d=new Date(first);d<next;d=addDays(d,1)){
        const dateKey=key(d);
        cells.push(`<button type="button" class="${occupied.has(dateKey)?'has-booking':''} ${dateKey===key(anchorDate)?'selected':''}" data-pick-day="${dateKey}">${d.getDate()}</button>`);
      }
      content.innerHTML=`<button id="calendarBack" class="ghost calendar-back" type="button">← Volver al día</button><h2>Seleccionar fecha</h2><section class="card"><div class="calendar-month-controls"><button id="monthPrev" class="ghost" type="button">←</button><strong>${first.toLocaleDateString('es-ES',{month:'long',year:'numeric'})}</strong><button id="monthNext" class="ghost" type="button">→</button></div><div class="calendar-month-picker">${['L','M','X','J','V','S','D'].map(x=>`<div class="calendar-weekday">${x}</div>`).join('')}${cells.join('')}</div></section><button id="specialPeriodsBtn" class="secondary" type="button">Periodos especiales</button>`;
      $('#calendarBack').onclick=()=>openCalendar('today');
      $('#monthPrev').onclick=()=>openMonthPicker(new Date(first.getFullYear(),first.getMonth()-1,1));
      $('#monthNext').onclick=()=>openMonthPicker(new Date(first.getFullYear(),first.getMonth()+1,1));
      $('#specialPeriodsBtn').onclick=openSpecialPeriods;
      content.querySelectorAll('[data-pick-day]').forEach(b=>b.onclick=()=>{anchorDate=parseDay(b.dataset.pickDay);openCalendar('today');});
      document.getElementById('pageTitle').textContent='Calendario';
    }catch(error){console.error(error);content.innerHTML='<button id="calendarBack" class="ghost">← Volver</button><div class="card error">No se pudo cargar el selector.</div>';$('#calendarBack').onclick=()=>openCalendar('today');}
  }
  async function openSpecialPeriods(){
    content.innerHTML='<div class="card muted">Cargando periodos especiales…</div>';
    const {data,error}=await db.from('special_periods').select('*').order('starts_on',{ascending:true});
    if(error){console.error(error);return notify('No se pudieron cargar los periodos.');}
    const rows=data||[];
    content.innerHTML=`<button id="periodBack" class="ghost" type="button">← Volver al calendario</button><h2>Periodos especiales</h2><div class="notice">Durante un periodo con «Abrir todos los días», martes y miércoles utilizan la parrilla base del jueves.</div><div class="period-form"><h3>Nuevo periodo</h3><label>Nombre<input id="periodName" placeholder="Navidad, Semana Santa…"></label><div class="grid"><label>Desde<input id="periodFrom" type="date"></label><label>Hasta<input id="periodTo" type="date"></label></div><label><input id="periodAllDays" type="checkbox" checked style="width:auto"> Abrir todos los días</label><label>Notas<textarea id="periodNotes" rows="2"></textarea></label><button id="periodCreate" class="primary" type="button">Crear periodo</button></div><h3>Periodos configurados</h3>${rows.map(x=>`<article class="card period-card ${x.active?'':'inactive'}"><div class="row"><div><h3>${escapeHtml(x.name)}</h3><div class="muted">${escapeHtml(x.starts_on)} → ${escapeHtml(x.ends_on)} · ${x.open_all_days?'Todos los días':'Sin apertura total'}</div></div><span class="status ${x.active?'confirmed':'completed'}">${x.active?'Activo':'Inactivo'}</span></div>${x.notes?`<p>${escapeHtml(x.notes)}</p>`:''}<div class="period-actions"><button class="secondary" data-period-toggle="${x.id}" data-active="${!x.active}" type="button">${x.active?'Desactivar':'Activar'}</button><button class="ghost" data-period-edit="${x.id}" type="button">Editar</button><button class="danger" data-period-delete="${x.id}" type="button">Eliminar</button></div></article>`).join('')||'<div class="card muted">No hay periodos configurados.</div>'}`;
    document.getElementById('pageTitle').textContent='Periodos especiales';
    $('#periodBack').onclick=()=>openMonthPicker();
    $('#periodCreate').onclick=()=>savePeriod(null);
    content.querySelectorAll('[data-period-toggle]').forEach(b=>b.onclick=()=>togglePeriod(b.dataset.periodToggle,b.dataset.active==='true'));
    content.querySelectorAll('[data-period-edit]').forEach(b=>b.onclick=()=>editPeriod(rows.find(x=>x.id===b.dataset.periodEdit)));
    content.querySelectorAll('[data-period-delete]').forEach(b=>b.onclick=()=>deletePeriod(b.dataset.periodDelete));
  }
  async function savePeriod(id){
    const name=$('#periodName').value.trim(),from=$('#periodFrom').value,to=$('#periodTo').value,all=$('#periodAllDays').checked,notes=$('#periodNotes').value.trim()||null;
    if(!name||!from||!to)return notify('Completa nombre y fechas.');
    if(to<from)return notify('La fecha final no puede ser anterior.');
    const {error}=await db.rpc('admin_save_special_period',{p_id:id,p_name:name,p_starts_on:from,p_ends_on:to,p_open_all_days:all,p_notes:notes});
    if(error){console.error(error);return notify('No se pudo guardar el periodo.');}
    notify(id?'Periodo actualizado.':'Periodo creado.');openSpecialPeriods();
  }
  function editPeriod(x){
    if(!x)return;
    $('#periodName').value=x.name;$('#periodFrom').value=x.starts_on;$('#periodTo').value=x.ends_on;
    $('#periodAllDays').checked=x.open_all_days;$('#periodNotes').value=x.notes||'';
    $('#periodCreate').textContent='Guardar cambios';$('#periodCreate').onclick=()=>savePeriod(x.id);
    $('.period-form').scrollIntoView({behavior:'smooth'});
  }
  async function togglePeriod(id,active){const {error}=await db.rpc('admin_toggle_special_period',{p_id:id,p_active:active});if(error){console.error(error);return notify('No se pudo cambiar el estado.');}notify(active?'Periodo activado.':'Periodo desactivado.');openSpecialPeriods();}
  async function deletePeriod(id){if(!confirm('¿Eliminar definitivamente este periodo?'))return;const {error}=await db.rpc('admin_delete_special_period',{p_id:id});if(error){console.error(error);return notify('No se pudo eliminar.');}notify('Periodo eliminado.');openSpecialPeriods();}
  function historyStatusLabel(status){return escapeHtml(({completed:'Realizada',cancelled:'Cancelada',cancelled_late:'Cancelada fuera de plazo',no_show:'No presentado',rejected:'Rechazada'})[status]||status);}
  async function openCalendarHistory(fromValue=null,toValue=null,statusValue='all'){
    content.innerHTML='<div class="card muted">Cargando histórico…</div>';
    const today=startOfDay(new Date()),defaultFrom=new Date(today);defaultFrom.setMonth(defaultFrom.getMonth()-3);
    const from=fromValue?parseDay(fromValue):defaultFrom,to=toValue?addDays(parseDay(toValue),1):addDays(today,1);
    if(from>=to){notify('La fecha desde debe ser anterior a hasta.');return openCalendarHistory();}
    try{
      let query=db.from('booking_schedule').select('*').gte('starts_at',from.toISOString()).lt('starts_at',to.toISOString()).order('starts_at',{ascending:false});
      query=statusValue==='all'?query.in('status',['completed','cancelled','cancelled_late','no_show','rejected']):query.eq('status',statusValue);
      const {data,error}=await query;if(error)throw error;const rows=data||[];
      content.innerHTML=`<button id="historyBack" class="ghost calendar-back" type="button">← Volver al calendario</button><h2>Histórico del calendario</h2><section class="card"><div class="grid"><label>Desde<input id="historyFrom" type="date" value="${key(from)}"></label><label>Hasta<input id="historyTo" type="date" value="${key(addDays(to,-1))}"></label></div><label>Estado<select id="historyStatus">${[['all','Todos'],['completed','Realizada'],['cancelled','Cancelada'],['cancelled_late','Cancelada fuera de plazo'],['no_show','No presentado'],['rejected','Rechazada']].map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label><button id="historyApply" class="primary" type="button">Aplicar filtros</button></section><div class="notice">${rows.length} actividades encontradas. Solo consulta.</div>${rows.map(b=>`<article class="card"><div class="row"><div><strong>${escapeHtml(b.service_name||'Actividad')}</strong><div class="muted">${new Date(b.starts_at).toLocaleDateString('es-ES')} · ${hour(b.starts_at)}</div><div class="muted">${escapeHtml(b.client_name||'Cliente')} · ${Number(b.participant_count||1)} participante(s)</div></div><span class="status ${escapeHtml(b.status)}">${historyStatusLabel(b.status)}</span></div></article>`).join('')||'<div class="card muted">Sin resultados.</div>'}`;
      document.getElementById('pageTitle').textContent='Histórico del calendario';
      $('#historyStatus').value=statusValue;
      $('#historyBack').onclick=()=>openCalendar('today');
      $('#historyApply').onclick=()=>{const a=$('#historyFrom').value,b=$('#historyTo').value;if(!a||!b)return notify('Selecciona las fechas.');openCalendarHistory(a,b,$('#historyStatus').value);};
    }catch(error){console.error(error);content.innerHTML='<button id="historyBack" class="ghost">← Volver</button><div class="card error">No se pudo cargar el histórico.</div>';$('#historyBack').onclick=()=>openCalendar('today');}
  }
  async function openCalendar(mode='today'){
    if(mode==='months')return openMonthPicker();
    calendarMode='today';const serial=++generation,from=startOfDay(anchorDate),to=addDays(from,1);
    content.innerHTML='<div class="card muted">Cargando calendario…</div>';
    try{
      const data=await loadCalendarData(from,to);if(serial!==generation)return;
      content.innerHTML=`<button id="calendarBack" class="ghost calendar-back" type="button">← Volver a Gestión</button><div class="calendar-toolbar"><div class="calendar-toolbar-group"><button id="calendarPrev" class="ghost calendar-arrow" type="button" aria-label="Día anterior">←</button><button id="calendarCurrent" class="secondary" type="button">Hoy</button><button id="calendarNext" class="ghost calendar-arrow" type="button" aria-label="Día siguiente">→</button></div><div class="calendar-toolbar-group"><button id="calendarChooseDate" class="ghost" type="button">Calendario</button><button id="calendarHistory" class="ghost" type="button">Histórico</button></div></div>${renderDay(from,data)}<p class="calendar-footer-note">ℹ️ Las franjas respetan el horario configurado y la duración real de las reservas. Los solapamientos se indican en cada franja.</p>`;
      document.getElementById('pageTitle').textContent='Calendario';
      $('#calendarBack').onclick=()=>setView('admin');
      $('#calendarPrev').onclick=()=>{anchorDate=addDays(anchorDate,-1);openCalendar('today');};
      $('#calendarNext').onclick=()=>{anchorDate=addDays(anchorDate,1);openCalendar('today');};
      $('#calendarCurrent').onclick=()=>{anchorDate=startOfDay(new Date());openCalendar('today');};
      $('#calendarChooseDate').onclick=()=>openMonthPicker();
      $('#calendarHistory').onclick=()=>openCalendarHistory();
      bindActions();
    }catch(error){console.error(error);content.innerHTML='<button id="calendarBack" class="ghost" type="button">← Volver</button><div class="card error">No se pudo cargar el calendario.</div>';$('#calendarBack').onclick=()=>setView('admin');}
  }
  function installCalendarButton(){
    if(!isStaff())return;
    const check=()=>{
      if(state.view!=='admin')return;
      const hero=content.querySelector('.hero');
      if(!hero||document.getElementById('openAdminCalendar'))return;
      const button=document.createElement('button');button.id='openAdminCalendar';button.type='button';button.className='primary calendar-launch';button.textContent='📅 Abrir calendario';
      button.onclick=()=>{anchorDate=startOfDay(new Date());openCalendar('today');};hero.insertAdjacentElement('afterend',button);
    };
    new MutationObserver(check).observe(content,{childList:true,subtree:true});check();
  }
  window.reopenAdminCalendar=mode=>openCalendar(mode==='months'?'months':'today');
  window.openAdminCalendarAtDate=(dateKey,mode='today')=>{if(dateKey)anchorDate=parseDay(dateKey);return openCalendar(mode==='months'?'months':'today');};
  const timer=setInterval(()=>{if(state?.profile){installCalendarButton();clearInterval(timer);}},250);
})();
