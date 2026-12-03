(() => {
  'use strict';
  // Hípica de Llívia. Calendario V4: navegación diaria, selector mensual e histórico.
  const ROLES = ['staff', 'admin'];
  const DAY_NAMES = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  let anchorDate = startOfDay(new Date());
  let calendarMode = 'today';
  let requestSerial = 0;
  const $c = selector => content.querySelector(selector);
  const escHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const notify = message => typeof window.toast === 'function' ? window.toast(message) : alert(message);
  function startOfDay(date) { const d = new Date(date); d.setHours(0,0,0,0); return d; }
  function addDays(date, n) { const d = new Date(date); d.setDate(d.getDate()+n); return d; }
  function isoDay(date) { return date.getDay() || 7; }
  function localDateKey(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
  function dateFromKey(key) { return startOfDay(new Date(`${key}T12:00:00`)); }
  function localDateTime(date, time) { return new Date(`${localDateKey(date)}T${time}`); }
  function hhmm(value) { return new Intl.DateTimeFormat('es-ES',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'}).format(new Date(value)); }
  function allowed() { return !!state?.profile && ROLES.includes(state.profile.role); }
  const style = document.createElement('style');
  style.id = 'adminCalendarV4Styles';
  style.textContent = `
    .calendar-launch{margin:12px 0;width:100%}
    .calendar-toolbar{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:10px 0}
    .calendar-toolbar-group{display:flex;gap:7px;align-items:center;flex-wrap:wrap}
    .calendar-toolbar button{width:auto;margin:0;padding:8px 12px;font-size:13px}
    .calendar-toolbar .calendar-arrow{min-width:40px;font-size:17px}
    .calendar-date-picker{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .calendar-date-picker input{width:auto;max-width:160px;margin:0;padding:7px;font-size:13px}
    .calendar-day{border:1px solid var(--line);border-radius:14px;margin:10px 0;overflow:hidden;background:#fff}
    .calendar-day-head{padding:11px 13px;background:#edf5f1;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
    .calendar-day-head h3{margin:0;font-size:16px}
    .calendar-day-actions{display:flex;gap:7px;align-items:center;flex-wrap:wrap;font-size:12px}
    .calendar-day-actions button{width:auto;margin:0;padding:6px 9px;font-size:11px}
    .calendar-day.closed-day{opacity:.85}.calendar-day.closed-day .calendar-day-head{background:#fde8e8}
    .calendar-slot{padding:10px 12px;border-top:1px solid var(--line)}
    .calendar-slot-time{font-weight:850;color:var(--green);min-width:52px}
    .calendar-slot.calendar-booked .calendar-slot-time{color:#176b3a}
    .calendar-entry{display:grid;grid-template-columns:54px minmax(0,1fr);gap:9px;align-items:start}
    .calendar-entry .row{gap:6px;flex-wrap:wrap}.calendar-booked{background:#fff;border-left:3px solid #287254}
    .calendar-conflict{background:#fde8e8;color:#8f1d1d;border-radius:8px;padding:6px;margin-top:6px;font-size:12px;font-weight:700}
    .calendar-badge{font-size:10px;border-radius:99px;padding:3px 7px;background:#e6f0eb;color:var(--green)}
    .calendar-badge.flex{background:#fff1c7;color:#755817}
    .calendar-slot-actions{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin-top:7px}
    .calendar-slot-actions button{width:auto;margin:0;padding:7px 10px;font-size:12px;min-height:33px}
    .calendar-slot-actions [data-calendar-booking]{background:var(--green);color:white;border:0;font-weight:800}
    .calendar-slot-actions [data-slot-close],.calendar-slot-actions [data-slot-open]{background:transparent;border:0;color:var(--muted);font-size:11px;padding:5px 6px;font-weight:500}
    .calendar-details{margin-top:4px;color:var(--muted);font-size:12px}
    .calendar-back{margin-bottom:8px}.calendar-day.calendar-today{border:2px solid var(--green)}
    .calendar-day.calendar-today .calendar-day-head{background:#dceee5}
    .calendar-footer-note{font-size:11px;color:var(--muted);margin:18px 2px 8px;line-height:1.5}
    .calendar-consent{display:inline-flex;gap:4px;margin-top:5px;padding:4px 8px;border-radius:99px;font-size:11px;font-weight:800}
    .calendar-consent.ok{background:#e2f2e8;color:#176b3a}.calendar-consent.warning,.calendar-consent.danger{background:#fff1c7;color:#755817}.calendar-consent.none{background:#edf0ef;color:#52605a}
    .calendar-booking-item{padding:7px 0;border-bottom:1px solid var(--line)}.calendar-booking-item:last-child{border-bottom:0}
    .calendar-limit{font-size:12px;color:var(--muted)}.period-card.inactive{opacity:.62}
    .period-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.period-form{border:1px solid var(--line);border-radius:15px;padding:14px;margin:12px 0;background:#fff}
    .calendar-month-picker{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-top:8px}
    .calendar-month-picker button{min-width:0;width:100%;margin:0;padding:9px 2px;font-size:12px;border:1px solid var(--line);border-radius:7px;background:#fff}
    .calendar-month-picker button.has-booking{background:#e5f3eb;font-weight:800}
    .calendar-month-picker button.selected{outline:2px solid var(--green)}
    .calendar-month-picker .calendar-weekday{text-align:center;font-size:11px;color:var(--muted);font-weight:700;padding:5px 0}
    .calendar-month-picker .calendar-empty{min-height:30px}
    .calendar-month-controls{display:flex;justify-content:space-between;align-items:center;gap:8px}
    .calendar-month-controls button{width:auto;margin:0;padding:7px 12px}
    @media(max-width:520px){.calendar-toolbar{align-items:flex-start}.calendar-toolbar-group{gap:5px}.calendar-toolbar button{padding:7px 9px;font-size:12px}.calendar-entry{grid-template-columns:48px minmax(0,1fr);gap:6px}.calendar-slot-time{min-width:48px}.calendar-day-head{padding:9px 10px}}
  `;
  document.getElementById(style.id)?.remove();
  document.head.appendChild(style);

  function getConsentSummary(rows = [], failed = false) {
    if (failed || !rows.length) return {className:'none',icon:'⚪',label:'Consentimientos sin comprobar',covered:null,effective:null,unresolved:[],notParticipating:0};
    const notParticipating = rows.filter(x=>x.consent_status==='not_participating').length;
    const effective = rows.length - notParticipating;
    const covered = rows.filter(x=>['accepted','accepted_paper'].includes(x.consent_status)).length;
    const unresolved = rows.filter(x=>!['accepted','accepted_paper','not_participating'].includes(x.consent_status));
    if (!effective) return {className:'none',icon:'🚫',label:'Sin participantes efectivos',covered,effective,unresolved,notParticipating};
    if (covered===effective) return {className:'ok',icon:'✅',label:`${covered}/${effective} consentimientos`,covered,effective,unresolved,notParticipating};
    return {className:'warning',icon:'🟠',label:`${covered}/${effective} consentimientos pendientes`,covered,effective,unresolved,notParticipating};
  }
  function consentBadgeHtml(booking) {
    const summary=getConsentSummary(booking.liabilityStatus,booking.liabilityError);
    const names=summary.unresolved.map(x=>x.participant_name||'Participante').join(', ');
    return `<div class="calendar-consent ${summary.className}">${summary.icon} ${escHtml(summary.label)}</div>${names?`<div class="calendar-details">Falta: ${escHtml(names)}</div>`:''}`;
  }
  function ruleApplies(rule,date,data) {
    const key=localDateKey(date), weekday=isoDay(date);
    if ((rule.valid_from&&key<rule.valid_from)||(rule.valid_to&&key>rule.valid_to)) return false;
    if (rule.weekday===weekday) return true;
    const special=data.periods.some(p=>key>=p.starts_on&&key<=p.ends_on&&p.open_all_days);
    return special&&[2,3].includes(weekday)&&rule.weekday===4;
  }
  function latestException(date,time,data) {
    const key=localDateKey(date);
    return data.exceptions.filter(x=>x.exception_date===key&&(time===null?!x.start_time:x.start_time?.slice(0,5)===time)).at(-1);
  }
  function isClosed(date,time,data){return latestException(date,time,data)?.exception_type==='closed';}
  function isDayClosed(date,data){return latestException(date,null,data)?.exception_type==='closed';}
  function overlaps(start,end,b){return start<new Date(b.ends_at)&&end>new Date(b.starts_at);}

  async function loadCalendarData(from,to) {
    const fromIso=from.toISOString(),toIso=to.toISOString();
    const fromKey=localDateKey(from),toKey=localDateKey(addDays(to,-1));
    const responses=await Promise.all([
      db.from('schedule_rules').select('*,services:preferred_service_id(name,duration_minutes)').eq('active',true).order('start_time'),
      db.from('booking_schedule').select('*').in('status',['pending','confirmed']).gte('starts_at',fromIso).lt('starts_at',toIso).order('starts_at'),
      db.from('calendar_exceptions').select('*').gte('exception_date',fromKey).lte('exception_date',toKey),
      db.from('special_periods').select('*').eq('active',true).lte('starts_on',toKey).gte('ends_on',fromKey),
      db.from('slot_service_overrides').select('*,services:service_id(name,duration_minutes)').gte('override_date',fromKey).lte('override_date',toKey),
      db.from('services').select('id,name,duration_minutes').eq('active',true)
    ]);
    const failure=responses.find(x=>x.error)?.error;
    if(failure) throw failure;
    const bookings=responses[1].data||[];
    const ids=[...new Set(bookings.map(b=>b.booking_id).filter(Boolean))];
    const liability=await Promise.all(ids.map(async id=>{
      const {data,error}=await db.rpc('get_booking_liability_status',{p_booking_id:id});
      if(error) console.error('Consentimientos:',id,error);
      return [id,{rows:data||[],failed:!!error}];
    }));
    const byId=Object.fromEntries(liability);
    return {rules:responses[0].data||[],bookings:bookings.map(b=>({...b,liabilityStatus:byId[b.booking_id]?.rows||[],liabilityError:byId[b.booking_id]?.failed??true})),exceptions:responses[2].data||[],periods:responses[3].data||[],overrides:responses[4].data||[],services:responses[5].data||[]};
  }

  // Preserve the calendar DOM selectors used by admin-calendar-details.js and admin-calendar-booking.js.
  function renderDay(date,data) {
    const key=localDateKey(date);
    const rules=data.rules.filter(r=>ruleApplies(r,date,data));
    const dayBookings=data.bookings.filter(b=>localDateKey(new Date(b.starts_at))===key);
    const pieces=[];
    for(const rule of rules) {
      const time=rule.start_time.slice(0,5);
      const override=data.overrides.find(o=>o.override_date===key&&o.start_time.slice(0,5)===time);
      const service=override?.services||rule.services;
      const serviceId=override?.service_id||rule.preferred_service_id;
      const closed=isClosed(date,time,data);
      const start=localDateTime(date,time),end=new Date(start.getTime()+(service?.duration_minutes||60)*60000);
      const overlapping=closed?[]:dayBookings.filter(b=>overlaps(start,end,b));
      const exact=dayBookings.filter(b=>b.service_id===serviceId&&Math.abs(new Date(b.starts_at)-start)<60000);
      const total=exact.reduce((n,b)=>n+Number(b.participant_count||0),0);
      const activityGroups=new Set(overlapping.map(b=>[b.service_id,new Date(b.starts_at).getTime(),new Date(b.ends_at).getTime()].join('|')));
      const blockers=overlapping.filter(b=>!exact.includes(b));
      const mainActions=`<div class="calendar-slot-actions">${closed?`<button class="secondary" data-slot-open="1" data-date="${key}" data-time="${time}" type="button">Abrir franja</button>`:!overlapping.length?`<button class="ghost" data-slot-close="1" data-date="${key}" data-time="${time}" type="button">Cerrar franja</button>`:''}</div>`;
      pieces.push(`<div class="calendar-slot ${closed?'calendar-closed':overlapping.length?'calendar-booked':'calendar-free'}"><div class="calendar-entry"><div class="calendar-slot-time">${time}</div><div><div class="row"><strong>${escHtml(service?.name||'Actividad')}</strong></div>
        ${closed?'<div class="calendar-details"><strong>Franja cerrada</strong></div>':exact.map(b=>`<div class="calendar-details calendar-booking-item"><strong>${escHtml(b.client_name||'Cliente')}</strong> · ${hhmm(b.starts_at)}–${hhmm(b.ends_at)} · ${Number(b.participant_count||1)} participante(s) · ${escHtml(b.status)}${consentBadgeHtml(b)}</div>`).join('')}
        ${blockers.map(b=>`<div class="calendar-details">Bloqueado por ${escHtml(b.service_name)} ${hhmm(b.starts_at)}–${hhmm(b.ends_at)}</div>`).join('')}
        ${exact.length?`<div class="notice"><strong>Ocupación: ${total}/6</strong>${total>6?`<div class="calendar-conflict">⚠ Aforo recomendado superado en ${total-6} persona(s)</div>`:''}</div>`:''}
        ${activityGroups.size>1?'<div class="calendar-conflict">⚠ Conflicto: actividades solapadas</div>':''}
        ${rule.flexible&&!overlapping.length&&!closed?`<div class="calendar-slot-actions"><button class="secondary" data-flex-change="1" data-date="${key}" data-time="${time}" data-current-service="${serviceId}" type="button">Cambiar actividad</button>${override?`<button class="ghost" data-flex-reset="1" data-date="${key}" data-time="${time}" type="button">Restaurar preferencia</button>`:''}</div>`:''}
        ${mainActions}</div></div></div>`);
    }
    const unslotted=dayBookings.filter(b=>!rules.some(r=>Math.abs(localDateTime(date,r.start_time.slice(0,5))-new Date(b.starts_at))<60000));
    for(const b of unslotted) pieces.push(`<div class="calendar-slot calendar-booked"><div class="calendar-entry"><div class="calendar-slot-time">${hhmm(b.starts_at)}</div><div><strong>${escHtml(b.service_name||'Actividad')}</strong><div class="calendar-details">${escHtml(b.client_name||'Cliente')} · ${hhmm(b.starts_at)}–${hhmm(b.ends_at)} · ${Number(b.participant_count||1)} participante(s)</div>${consentBadgeHtml(b)}</div></div></div>`);
    const dayClosed=isDayClosed(date,data),isToday=key===localDateKey(new Date());
    return `<section class="calendar-day ${dayClosed?'closed-day':''} ${isToday?'calendar-today':''}" data-calendar-date="${key}"><div class="calendar-day-head"><h3>${DAY_NAMES[isoDay(date)]} ${date.toLocaleDateString('es-ES',{day:'numeric',month:'short'})}${dayClosed?' · CERRADO':''}</h3><div class="calendar-day-actions"><span>${dayBookings.length} reserva(s)</span>${dayClosed?`<button class="secondary" data-day-open="1" data-date="${key}" type="button">Abrir día</button>`:`<button class="ghost" data-day-close="1" data-date="${key}" data-bookings="${dayBookings.length}" type="button">Cerrar día</button>`}</div></div>${pieces.length?pieces.join(''):'<div class="calendar-slot calendar-free">Día cerrado o sin reglas.</div>'}</section>`;
  }

  async function setSlotException(date,time,type){
    if(!allowed()) return notify('Sin permisos.');
    if(!confirm(`¿Quieres ${type==='closed'?'cerrar':'abrir'} la franja del ${date} a las ${time}?`))return;
    const {error}=await db.rpc('set_calendar_exception',{p_exception_date:date,p_start_time:time,p_exception_type:type,p_reason:type==='closed'?'Cerrada desde calendario':'Reabierta desde calendario'});
    if(error){console.error(error);return notify('No se pudo actualizar la franja.');}
    notify(type==='closed'?'Franja cerrada.':'Franja abierta.');await openCalendar('today');
  }
  async function setDayException(date,type,count){
    if(!allowed())return notify('Sin permisos.');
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
    const data=await loadCalendarData(dateFromKey(date),addDays(dateFromKey(date),1));
    const alternatives=data.services.filter(s=>s.id!==currentServiceId);
    if(!alternatives.length)return notify('No hay otra actividad disponible.');
    content.innerHTML=`<button id="backFlexible" class="ghost" type="button">← Volver al calendario</button><h2>Cambiar actividad</h2><div class="notice">Cambio puntual para ${date} a las ${time}. El patrón habitual no cambia.</div>${alternatives.map(s=>`<button class="service-card" data-flex-target="${s.id}" type="button"><h3>${escHtml(s.name)}</h3><div class="muted">${s.duration_minutes||60} min</div></button>`).join('')}`;
    $c('#backFlexible').onclick=()=>openCalendar('today');
    content.querySelectorAll('[data-flex-target]').forEach(b=>b.onclick=()=>applyFlexibleService(date,time,b.dataset.flexTarget,alternatives));
  }
  async function applyFlexibleService(date,time,id,alternatives){
    const target=alternatives.find(s=>s.id===id);if(!target||!confirm(`¿Cambiar puntualmente ${date} ${time} a ${target.name}?`))return;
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

  // Selector mensual, no vista de dos meses.
  async function openMonthPicker(month = new Date(anchorDate.getFullYear(),anchorDate.getMonth(),1)) {
    calendarMode='months';
    const first=new Date(month.getFullYear(),month.getMonth(),1),next=new Date(month.getFullYear(),month.getMonth()+1,1);
    content.innerHTML='<div class="card muted">Cargando calendario…</div>';
    try{
      const {data,error}=await db.from('booking_schedule').select('starts_at').in('status',['pending','confirmed']).gte('starts_at',first.toISOString()).lt('starts_at',next.toISOString());
      if(error)throw error;
      const occupied=new Set((data||[]).map(b=>localDateKey(new Date(b.starts_at))));
      const offset=isoDay(first)-1,cells=Array(offset).fill('<div class="calendar-empty"></div>');
      for(let d=new Date(first);d<next;d=addDays(d,1)){
        const key=localDateKey(d);cells.push(`<button type="button" class="${occupied.has(key)?'has-booking':''} ${key===localDateKey(anchorDate)?'selected':''}" data-pick-day="${key}">${d.getDate()}</button>`);
      }
      content.innerHTML=`<button id="calendarBack" class="ghost calendar-back" type="button">← Volver al día</button><h2>Seleccionar fecha</h2><section class="card"><div class="calendar-month-controls"><button id="monthPrev" class="ghost" type="button">←</button><strong>${first.toLocaleDateString('es-ES',{month:'long',year:'numeric'})}</strong><button id="monthNext" class="ghost" type="button">→</button></div><div class="calendar-month-picker">${['L','M','X','J','V','S','D'].map(x=>`<div class="calendar-weekday">${x}</div>`).join('')}${cells.join('')}</div></section><button id="specialPeriodsBtn" class="secondary" type="button">Periodos especiales</button>`;
      $c('#calendarBack').onclick=()=>openCalendar('today');
      $c('#monthPrev').onclick=()=>openMonthPicker(new Date(first.getFullYear(),first.getMonth()-1,1));
      $c('#monthNext').onclick=()=>openMonthPicker(new Date(first.getFullYear(),first.getMonth()+1,1));
      $c('#specialPeriodsBtn').onclick=openSpecialPeriods;
      content.querySelectorAll('[data-pick-day]').forEach(b=>b.onclick=()=>{anchorDate=dateFromKey(b.dataset.pickDay);openCalendar('today');});
      document.getElementById('pageTitle').textContent='Calendario';
    }catch(error){console.error(error);content.innerHTML='<button id="calendarBack" class="ghost">← Volver</button><div class="card error">No se pudo cargar el selector.</div>';$c('#calendarBack').onclick=()=>openCalendar('today');}
  }

  async function openSpecialPeriods(){
    content.innerHTML='<div class="card muted">Cargando periodos especiales…</div>';
    const {data,error}=await db.from('special_periods').select('*').order('starts_on',{ascending:true});
    if(error){console.error(error);return notify('No se pudieron cargar los periodos.');}
    const rows=data||[];
    content.innerHTML=`<button id="periodBack" class="ghost" type="button">← Volver al calendario</button><h2>Periodos especiales</h2><div class="notice">Durante un periodo con «Abrir todos los días», martes y miércoles utilizan la parrilla base del jueves.</div><div class="period-form"><h3>Nuevo periodo</h3><label>Nombre<input id="periodName" placeholder="Navidad, Semana Santa…"></label><div class="grid"><label>Desde<input id="periodFrom" type="date"></label><label>Hasta<input id="periodTo" type="date"></label></div><label><input id="periodAllDays" type="checkbox" checked style="width:auto"> Abrir todos los días</label><label>Notas<textarea id="periodNotes" rows="2"></textarea></label><button id="periodCreate" class="primary" type="button">Crear periodo</button></div><h3>Periodos configurados</h3>${rows.map(x=>`<article class="card period-card ${x.active?'':'inactive'}"><div class="row"><div><h3>${escHtml(x.name)}</h3><div class="muted">${escHtml(x.starts_on)} → ${escHtml(x.ends_on)} · ${x.open_all_days?'Todos los días':'Sin apertura total'}</div></div><span class="status ${x.active?'confirmed':'completed'}">${x.active?'Activo':'Inactivo'}</span></div>${x.notes?`<p>${escHtml(x.notes)}</p>`:''}<div class="period-actions"><button class="secondary" data-period-toggle="${x.id}" data-active="${!x.active}" type="button">${x.active?'Desactivar':'Activar'}</button><button class="ghost" data-period-edit="${x.id}" type="button">Editar</button><button class="danger" data-period-delete="${x.id}" type="button">Eliminar</button></div></article>`).join('')||'<div class="card muted">No hay periodos configurados.</div>'}`;
    document.getElementById('pageTitle').textContent='Periodos especiales';
    $c('#periodBack').onclick=()=>openMonthPicker();
    $c('#periodCreate').onclick=()=>savePeriod(null);
    content.querySelectorAll('[data-period-toggle]').forEach(b=>b.onclick=()=>togglePeriod(b.dataset.periodToggle,b.dataset.active==='true'));
    content.querySelectorAll('[data-period-edit]').forEach(b=>b.onclick=()=>editPeriod(rows.find(x=>x.id===b.dataset.periodEdit)));
    content.querySelectorAll('[data-period-delete]').forEach(b=>b.onclick=()=>deletePeriod(b.dataset.periodDelete));
  }
  async function savePeriod(id){
    const name=$c('#periodName').value.trim(),from=$c('#periodFrom').value,to=$c('#periodTo').value,all=$c('#periodAllDays').checked,notes=$c('#periodNotes').value.trim()||null;
    if(!name||!from||!to)return notify('Completa nombre y fechas.');if(to<from)return notify('La fecha final no puede ser anterior.');
    const {error}=await db.rpc('admin_save_special_period',{p_id:id,p_name:name,p_starts_on:from,p_ends_on:to,p_open_all_days:all,p_notes:notes});
    if(error){console.error(error);return notify('No se pudo guardar el periodo.');}notify(id?'Periodo actualizado.':'Periodo creado.');openSpecialPeriods();
  }
  function editPeriod(x){if(!x)return;$c('#periodName').value=x.name;$c('#periodFrom').value=x.starts_on;$c('#periodTo').value=x.ends_on;$c('#periodAllDays').checked=x.open_all_days;$c('#periodNotes').value=x.notes||'';$c('#periodCreate').textContent='Guardar cambios';$c('#periodCreate').onclick=()=>savePeriod(x.id);$c('.period-form').scrollIntoView({behavior:'smooth'});}
  async function togglePeriod(id,active){const {error}=await db.rpc('admin_toggle_special_period',{p_id:id,p_active:active});if(error){console.error(error);return notify('No se pudo cambiar el estado.');}notify(active?'Periodo activado.':'Periodo desactivado.');openSpecialPeriods();}
  async function deletePeriod(id){if(!confirm('¿Eliminar definitivamente este periodo?'))return;const {error}=await db.rpc('admin_delete_special_period',{p_id:id});if(error){console.error(error);return notify('No se pudo eliminar.');}notify('Periodo eliminado.');openSpecialPeriods();}

  function historyStatusLabel(status){return escHtml(({completed:'Realizada',cancelled:'Cancelada',cancelled_late:'Cancelada fuera de plazo',no_show:'No presentado',rejected:'Rechazada'})[status]||status);}
  async function openCalendarHistory(fromValue=null,toValue=null,statusValue='all'){
    content.innerHTML='<div class="card muted">Cargando histórico…</div>';
    const today=startOfDay(new Date()),defaultFrom=new Date(today);defaultFrom.setMonth(defaultFrom.getMonth()-3);
    const from=fromValue?dateFromKey(fromValue):defaultFrom,to=toValue?addDays(dateFromKey(toValue),1):addDays(today,1);
    if(from>=to){notify('La fecha desde debe ser anterior a hasta.');return openCalendarHistory();}
    try{
      let query=db.from('booking_schedule').select('*').gte('starts_at',from.toISOString()).lt('starts_at',to.toISOString()).order('starts_at',{ascending:false});
      query=statusValue==='all'?query.in('status',['completed','cancelled','cancelled_late','no_show','rejected']):query.eq('status',statusValue);
      const {data,error}=await query;if(error)throw error;const rows=data||[];
      content.innerHTML=`<button id="historyBack" class="ghost calendar-back" type="button">← Volver al calendario</button><h2>Histórico del calendario</h2><section class="card"><div class="grid"><label>Desde<input id="historyFrom" type="date" value="${localDateKey(from)}"></label><label>Hasta<input id="historyTo" type="date" value="${localDateKey(addDays(to,-1))}"></label></div><label>Estado<select id="historyStatus">${[['all','Todos'],['completed','Realizada'],['cancelled','Cancelada'],['cancelled_late','Cancelada fuera de plazo'],['no_show','No presentado'],['rejected','Rechazada']].map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label><button id="historyApply" class="primary" type="button">Aplicar filtros</button></section><div class="notice">${rows.length} actividades encontradas. Solo consulta.</div>${rows.map(b=>`<article class="card"><div class="row"><div><strong>${escHtml(b.service_name||'Actividad')}</strong><div class="muted">${new Date(b.starts_at).toLocaleDateString('es-ES')} · ${hhmm(b.starts_at)}</div><div class="muted">${escHtml(b.client_name||'Cliente')} · ${Number(b.participant_count||1)} participante(s)</div></div><span class="status ${escHtml(b.status)}">${historyStatusLabel(b.status)}</span></div></article>`).join('')||'<div class="card muted">Sin resultados.</div>'}`;
      document.getElementById('pageTitle').textContent='Histórico del calendario';
      $c('#historyStatus').value=statusValue;
      $c('#historyBack').onclick=()=>openCalendar('today');
      $c('#historyApply').onclick=()=>{const a=$c('#historyFrom').value,b=$c('#historyTo').value;if(!a||!b)return notify('Selecciona las fechas.');openCalendarHistory(a,b,$c('#historyStatus').value);};
    }catch(error){console.error(error);content.innerHTML='<button id="historyBack" class="ghost">← Volver</button><div class="card error">No se pudo cargar el histórico.</div>';$c('#historyBack').onclick=()=>openCalendar('today');}
  }

  async function openCalendar(mode='today'){
    if(mode==='months')return openMonthPicker();
    calendarMode='today';
    const serial=++requestSerial,from=startOfDay(anchorDate),to=addDays(from,1);
    content.innerHTML='<div class="card muted">Cargando calendario…</div>';
    try{
      const data=await loadCalendarData(from,to);
      if(serial!==requestSerial)return;
      content.innerHTML=`<button id="calendarBack" class="ghost calendar-back" type="button">← Volver a Gestión</button><div class="calendar-toolbar"><div class="calendar-toolbar-group"><button id="calendarPrev" class="ghost calendar-arrow" type="button" aria-label="Día anterior">←</button><button id="calendarCurrent" class="secondary" type="button">Hoy</button><button id="calendarNext" class="ghost calendar-arrow" type="button" aria-label="Día siguiente">→</button></div><div class="calendar-toolbar-group"><button id="calendarChooseDate" class="ghost" type="button">Calendario</button><button id="calendarHistory" class="ghost" type="button">Histórico</button></div></div>${renderDay(from,data)}<p class="calendar-footer-note">ℹ️ Las franjas se ajustan al horario configurado y a la duración real de las reservas. Los solapamientos se indican en cada franja.</p>`;
      document.getElementById('pageTitle').textContent='Calendario';
      $c('#calendarBack').onclick=()=>setView('admin');
      $c('#calendarPrev').onclick=()=>{anchorDate=addDays(anchorDate,-1);openCalendar('today');};
      $c('#calendarNext').onclick=()=>{anchorDate=addDays(anchorDate,1);openCalendar('today');};
      $c('#calendarCurrent').onclick=()=>{anchorDate=startOfDay(new Date());openCalendar('today');};
      $c('#calendarChooseDate').onclick=()=>openMonthPicker();
      $c('#calendarHistory').onclick=()=>openCalendarHistory();
      bindActions();
    }catch(error){console.error(error);content.innerHTML='<button id="calendarBack" class="ghost" type="button">← Volver</button><div class="card error">No se pudo cargar el calendario.</div>';$c('#calendarBack').onclick=()=>setView('admin');}
  }
  function installCalendarButton(){
    if(!allowed()||document.getElementById('openAdminCalendar'))return;
    const check=()=>{
      if(state.view!=='admin')return;
      const hero=content.querySelector('.hero');
      if(!hero||document.getElementById('openAdminCalendar'))return;
      const button=document.createElement('button');button.id='openAdminCalendar';button.type='button';button.className='primary calendar-launch';button.textContent='📅 Abrir calendario';button.onclick=()=>{anchorDate=startOfDay(new Date());openCalendar('today');};hero.insertAdjacentElement('afterend',button);
    };
    new MutationObserver(check).observe(content,{childList:true,subtree:true});check();
  }
  window.reopenAdminCalendar=mode=>openCalendar(mode==='months'?'months':'today');
  window.openAdminCalendarAtDate=(dateKey,mode='today')=>{if(dateKey)anchorDate=dateFromKey(dateKey);return openCalendar(mode==='months'?'months':'today');};
  const timer=setInterval(()=>{if(state?.profile){installCalendarButton();clearInterval(timer);}},250);
})();
