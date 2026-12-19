(() => {
  'use strict';
  // Hípica de Llívia | Reservas administrativas, participantes y deduplicación
  const LEVELS = [['none','Sin experiencia'],['beginner','Iniciación'],['intermediate','Intermedio'],['advanced','Avanzado']];
  const BASE_URL = 'https://infohipicadellivia-tech.github.io/hipica-llivia-reservas/';
  let services=[], customers=[], passes=[], savedParticipants=[], calendarContext=null;
  const isStaff=()=>state?.profile?.active===true&&['staff','admin'].includes(state.profile.role);
  const $=selector=>content.querySelector(selector);
  const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
  const row=data=>Array.isArray(data)?data[0]:data;
  const notify=message=>typeof window.toast==='function'?window.toast(message):alert(message);
  const selectedCustomer=()=>customers.find(c=>c.id===$('#pbCustomer')?.value);
  const selectedService=()=>services.find(s=>s.id===$('#pbService')?.value);
  function install(){
    if(!isStaff())return;
    const check=()=>{
      if(state.view!=='admin'||document.querySelector('#newPhoneBooking'))return;
      const hero=content.querySelector('.hero');if(!hero)return;
      const button=document.createElement('button');button.id='newPhoneBooking';button.type='button';
      button.className='primary calendar-launch';button.textContent='＋ Nueva reserva';
      button.onclick=()=>start();hero.insertAdjacentElement('afterend',button);
    };
    new MutationObserver(check).observe(content,{childList:true,subtree:true});check();
  }
  async function start(prefill=null){
    if(!isStaff())return;
    calendarContext=prefill; savedParticipants=[];passes=[];
    const [s,c]=await Promise.all([
      db.from('services').select('*,service_durations(duration_minutes)').eq('active',true).order('name'),
      db.from('customers').select('*').eq('active',true).order('full_name')
    ]);
    if(s.error||c.error){console.error(s.error||c.error);return notify('No se pudieron cargar clientes o actividades.');}
    services=s.data||[];customers=c.data||[];renderBase(prefill);
  }
  function renderBase(prefill){
    content.innerHTML=`<button id="pbBack" class="ghost" type="button">← Volver</button><h2>Nueva reserva</h2>
      ${prefill?`<div class="notice"><strong>Reserva desde calendario</strong><br>${escapeHtml(prefill.serviceName||'Actividad')} · ${escapeHtml(prefill.date||'')} · ${escapeHtml(prefill.time||'')}</div>`:''}
      <label>Origen<select id="pbSource"><option value="phone">☎️ Teléfono</option><option value="whatsapp">💬 WhatsApp</option><option value="walk_in">👤 Presencial</option><option value="admin">⚙️ Administración</option></select></label>
      <div class="admin-tabs"><button id="existingTab" class="secondary" type="button">Cliente existente</button><button id="newTab" class="ghost" type="button">Nuevo cliente</button></div>
      <div id="existingBox"><label>Cliente<select id="pbCustomer"><option value="">Selecciona cliente</option>${customers.map(c=>`<option value="${escapeHtml(c.id)}">${escapeHtml(c.full_name)} · ${escapeHtml(c.phone||'')}</option>`).join('')}</select></label></div>
      <div id="newBox" class="hidden"><div class="card"><h3>Alta de cliente</h3><label>Nombre y apellidos *<input id="newName"></label><label>Teléfono *<input id="newPhone" type="tel"></label><label>Email opcional<input id="newEmail" type="email"></label><label>Observaciones<input id="newNotes"></label><button id="createCustomer" class="secondary" type="button">Crear cliente</button></div></div>
      <label>Teléfono de contacto *<input id="pbPhone" type="tel"></label>
      <label>Actividad<select id="pbService"><option value="">Selecciona actividad</option>${services.map(s=>`<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('')}</select></label>
      <label>Duración<select id="pbDuration"><option value="">Selecciona actividad</option></select></label>
      <label>Nº participantes<input id="pbCount" type="number" min="1" max="20" value="1"></label><div id="pbParticipants"></div>
      <label>Fecha<input id="pbDate" type="date"></label><label>Hora<input id="pbTime" type="time"></label>
      <label>Bono<select id="pbPass"><option value="">Actividad suelta / sin bono</option></select></label>
      <label>Observaciones<textarea id="pbNotes" rows="3"></textarea></label>
      <button id="pbCreate" class="primary" type="button">Crear reserva</button>`;
    $('#pbBack').onclick=()=>prefill&&typeof window.reopenAdminCalendar==='function'?window.reopenAdminCalendar(prefill.calendarMode||'today'):setView('admin');
    $('#existingTab').onclick=()=>toggleCustomerMode(false);$('#newTab').onclick=()=>toggleCustomerMode(true);
    $('#createCustomer').onclick=createCustomer;$('#pbCustomer').onchange=customerChanged;
    $('#pbService').onchange=serviceChanged;$('#pbCount').oninput=renderParticipants;
    $('#pbDate').onchange=()=>content.querySelectorAll('[data-p-birth]').forEach(x=>x.dispatchEvent(new Event('change')));
    $('#pbCreate').onclick=createBooking;
    if(prefill){$('#pbSource').value='admin';$('#pbService').value=prefill.serviceId||'';$('#pbDate').value=prefill.date||'';$('#pbTime').value=prefill.time||'';serviceChanged();if(prefill.duration&&[...$('#pbDuration').options].some(o=>Number(o.value)===Number(prefill.duration)))$('#pbDuration').value=String(prefill.duration);}
    else renderParticipants();
  }
  function toggleCustomerMode(newMode){$('#newBox').classList.toggle('hidden',!newMode);$('#existingBox').classList.toggle('hidden',newMode);$('#newTab').className=newMode?'secondary':'ghost';$('#existingTab').className=newMode?'ghost':'secondary';}
  async function createCustomer(){
    const name=$('#newName').value.trim(),phone=$('#newPhone').value.trim(),email=$('#newEmail').value.trim()||null,notes=$('#newNotes').value.trim()||null;
    if(!name||phone.replace(/\D/g,'').length<9)return notify('Indica nombre y teléfono válido.');
    const normalizedEmail=normalize(email),normalizedPhone=phone.replace(/\D/g,'');
    const matches=customers.filter(c=>(normalizedEmail&&normalize(c.email)===normalizedEmail)||(c.phone&&c.phone.replace(/\D/g,'')===normalizedPhone));
    if(matches.length){
      const match=matches.find(c=>normalizedEmail&&normalize(c.email)===normalizedEmail)||matches[0];
      const byEmail=normalizedEmail&&normalize(match.email)===normalizedEmail;
      if(byEmail||!confirm(`Ya existe un cliente con este teléfono: ${match.full_name}.\n\n¿Seleccionar su ficha existente?\nCancelar = revisar los datos, sin crear otro cliente.`)){
        if(byEmail){$('#pbCustomer').value=match.id;toggleCustomerMode(false);await customerChanged();notify('Ya existe un cliente con ese email. Se ha seleccionado su ficha.');}
        else notify('Revisa la coincidencia antes de crear otro cliente.');
        return;
      }
      $('#pbCustomer').value=match.id;toggleCustomerMode(false);await customerChanged();return notify('Se ha seleccionado el cliente existente.');
    }
    const button=$('#createCustomer');button.disabled=true;
    try{
      const {data,error}=await db.rpc('admin_create_customer',{p_full_name:name,p_phone:phone,p_email:email,p_notes:notes});
      if(error){console.error(error);return notify(error.message?.includes('INVALID_EMAIL')?'El email no es válido.':'No se pudo crear el cliente. Revisa posibles duplicados.');}
      const c=row(data);if(!c?.id)return notify('No se recibió la ficha del cliente.');
      customers.push(c);const opt=document.createElement('option');opt.value=c.id;opt.textContent=`${c.full_name} · ${c.phone||''}`;$('#pbCustomer').appendChild(opt);
      $('#pbCustomer').value=c.id;toggleCustomerMode(false);await customerChanged();notify('Cliente creado.');
    }finally{button.disabled=false;}
  }
  async function customerChanged(){
    const c=selectedCustomer();$('#pbPhone').value=c?.phone||'';passes=[];savedParticipants=[];$('#pbParticipants').innerHTML='';renderParticipants();
    if(!c){refreshPassOptions();return;}
    const id=c.id;
    const [passResult,peopleResult]=await Promise.all([
      db.from('passes').select('*,pass_services(service_id)').eq('client_id',id).eq('status','active'),
      db.rpc('admin_get_customer_participants',{p_client_id:id})
    ]);
    if($('#pbCustomer')?.value!==id)return;
    if(passResult.error)console.error('Bonos:',passResult.error);passes=passResult.data||[];refreshPassOptions();
    if(peopleResult.error){console.error('Participantes:',peopleResult.error);return notify('No se pudieron cargar los participantes habituales.');}
    savedParticipants=peopleResult.data||[];renderParticipants();
  }
  function serviceChanged(){
    const s=selectedService();const durations=(s?.service_durations||[]).map(x=>Number(x.duration_minutes)).filter(x=>x>0).sort((a,b)=>a-b);
    $('#pbDuration').innerHTML=durations.length?durations.map(n=>`<option value="${n}">${n===60?'1 h':n===90?'1 h 30':n===120?'2 h':n+' min'}</option>`).join(''):'<option value="">Sin duración configurada</option>';
    refreshPassOptions();renderParticipants();
  }
  function refreshPassOptions(){
    const el=$('#pbPass');if(!el)return;const serviceId=$('#pbService')?.value;
    const compatible=passes.filter(p=>(!serviceId||p.pass_services?.some(ps=>ps.service_id===serviceId))&&Number(p.remaining_credits)>0)
      .sort((a,b)=>a.expires_at&&b.expires_at?a.expires_at.localeCompare(b.expires_at):a.expires_at?-1:b.expires_at?1:0);
    el.innerHTML='<option value="">Actividad suelta / sin bono</option>'+compatible.map(p=>`<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} · ${Number(p.remaining_credits)} créditos · ${p.expires_at?'caduca '+escapeHtml(p.expires_at):'sin caducidad'}</option>`).join('');
    el.value=compatible[0]?.id||'';
  }
  function limitsForService(){const s=selectedService();if(s?.name==='Poni Club')return {min:2,max:4,minorOnly:true};if(s?.booking_modality==='private')return {min:1,max:3,minorOnly:false};return {min:1,max:20,minorOnly:false};}
  function ageAtDate(birthDate,date){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(birthDate||'')||!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return null;
    const [y,m,d]=birthDate.split('-').map(Number),[Y,M,D]=date.split('-').map(Number);
    const age=Y-y-(M<m||(M===m&&D<d)?1:0);return age>=0&&age<=120?age:null;
  }
  function renderParticipants(){
    const box=$('#pbParticipants');if(!box)return;const limits=limitsForService(),input=$('#pbCount');
    input.min=String(limits.min);input.max=String(limits.max);
    const raw=Number(input.value);const n=Math.max(limits.min,Math.min(limits.max,Number.isInteger(raw)?raw:limits.min));input.value=String(n);
    const previous=[...box.querySelectorAll('[data-p-name]')].map((el,i)=>({id:box.querySelector(`[data-p-saved="${i}"]`)?.value||'',name:el.value,minor:box.querySelector(`[data-p-minor="${i}"]`)?.checked||false,birth:box.querySelector(`[data-p-birth="${i}"]`)?.value||'',level:box.querySelector(`[data-p-level="${i}"]`)?.value||'none'}));
    const options=savedParticipants.map(p=>`<option value="${escapeHtml(p.id)}">${escapeHtml(p.full_name)}</option>`).join('');
    box.innerHTML=Array.from({length:n},(_,i)=>`<div class="card"><h3>Participante ${i+1}</h3>
      <label>Participante habitual<select data-p-saved="${i}"><option value="">+ Nuevo participante</option>${options}</select></label>
      <label>Nombre *<input data-p-name="${i}"></label>
      <label><input type="checkbox" style="width:auto" data-p-minor="${i}" ${limits.minorOnly?'checked disabled':''}> Menor</label>
      <label>Fecha de nacimiento<input type="date" data-p-birth="${i}"></label>
      <label>Edad en la actividad<input type="number" data-p-age="${i}" readonly></label>
      <label>Nivel<select data-p-level="${i}">${LEVELS.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label>
      <button type="button" class="secondary" data-p-save="${i}">Guardar como participante habitual</button></div>`).join('');
    for(let i=0;i<n;i++){
      const saved=box.querySelector(`[data-p-saved="${i}"]`),name=box.querySelector(`[data-p-name="${i}"]`),minor=box.querySelector(`[data-p-minor="${i}"]`),birth=box.querySelector(`[data-p-birth="${i}"]`),age=box.querySelector(`[data-p-age="${i}"]`),level=box.querySelector(`[data-p-level="${i}"]`);
      const refreshAge=()=>{const v=minor.checked&&birth.value?ageAtDate(birth.value,$('#pbDate')?.value):null;age.value=v===null?'':String(v);birth.disabled=Boolean(saved.value)||!minor.checked;};
      const choose=()=>{const person=savedParticipants.find(p=>p.id===saved.value);if(person){name.value=person.full_name||'';minor.checked=!!person.is_minor;birth.value=person.birth_date||'';level.value=person.rider_level||'none';}else{name.value='';minor.checked=limits.minorOnly;birth.value='';level.value='none';}name.disabled=!!person;minor.disabled=!!person||limits.minorOnly;level.disabled=!!person;refreshAge();};
      saved.onchange=choose;minor.onchange=refreshAge;birth.onchange=refreshAge;
      box.querySelector(`[data-p-save="${i}"]`).onclick=()=>saveHabitualParticipant(i);
      const old=previous[i];if(old){saved.value=old.id;if(old.id)choose();else{name.value=old.name;minor.checked=limits.minorOnly||old.minor;birth.value=old.birth;level.value=old.level;refreshAge();}}else refreshAge();
    }
    if(!previous.length&&!limits.minorOnly){const c=selectedCustomer();const first=box.querySelector('[data-p-name="0"]');if(c&&first)first.value=c.full_name||'';}
  }
  async function saveHabitualParticipant(index){
    const customerId=$('#pbCustomer')?.value,selector=$(`[data-p-saved="${index}"]`),existingId=selector?.value||null;
    const fullName=$(`[data-p-name="${index}"]`)?.value.trim(),birthDate=$(`[data-p-birth="${index}"]`)?.value||null;
    const isMinor=$(`[data-p-minor="${index}"]`)?.checked||false,level=$(`[data-p-level="${index}"]`)?.value||'none';
    if(!customerId||!fullName)return notify('Selecciona un cliente e indica el nombre.');
    if(isMinor&&!birthDate)return notify('La fecha de nacimiento es obligatoria para menores.');
    if(existingId)return notify('Ya has seleccionado una ficha habitual. No es necesario volver a guardarla.');
    const button=$(`[data-p-save="${index}"]`);if(!button)return;button.disabled=true;
    const reload=async()=>{
      const {data,error}=await db.rpc('admin_get_customer_participants',{p_client_id:customerId});if(error)throw error;
      if($('#pbCustomer')?.value!==customerId)throw new Error('CUSTOMER_CHANGED');
      savedParticipants=data||[];
      for(const dropdown of content.querySelectorAll('[data-p-saved]')){
        const oldValue=dropdown.value;
        for(const person of savedParticipants){if(![...dropdown.options].some(o=>o.value===person.id)){const option=document.createElement('option');option.value=person.id;option.textContent=person.full_name;dropdown.appendChild(option);}}
        dropdown.value=oldValue;
      }
      return savedParticipants;
    };
    const selectPerson=person=>{const dropdown=$(`[data-p-saved="${index}"]`);if(!dropdown)return;if(![...dropdown.options].some(o=>o.value===person.id)){const option=document.createElement('option');option.value=person.id;option.textContent=person.full_name;dropdown.appendChild(option);}dropdown.value=person.id;dropdown.dispatchEvent(new Event('change'));};
    try{
      const people=await reload();
      const matches=people.filter(p=>normalize(p.full_name)===normalize(fullName));
      if(matches.length){
        const exact=matches.find(p=>p.birth_date&&birthDate&&p.birth_date===birthDate&&!!p.is_minor===isMinor);
        if(exact){selectPerson(exact);return notify('Ya existía esta ficha habitual. Se ha seleccionado.');}
        // No reutilizar automáticamente identidades ambiguas: pueden ser familiares homónimos.
        if(matches.length===1&&(!matches[0].birth_date||!birthDate)){
          const reuse=confirm(`Ya existe una ficha llamada "${matches[0].full_name}".\n\nNo hay fecha de nacimiento suficiente para distinguir a las personas.\n\nAceptar = seleccionar la ficha existente.\nCancelar = revisar antes de crear otra.`);
          if(reuse){selectPerson(matches[0]);notify('Se ha seleccionado la ficha existente.');}
          return;
        }
        if(matches.some(p=>!p.birth_date||!birthDate))return notify('Hay fichas con ese nombre. Revisa las identidades antes de crear otra.');
      }
      if(!confirm(`¿Crear una nueva ficha habitual para ${fullName}?`))return;
      const {data,error}=await db.rpc('admin_upsert_customer_participant',{
        p_client_id:customerId,p_participant_id:null,p_full_name:fullName,p_birth_date:birthDate,
        p_is_minor:isMinor,p_rider_level:level,p_notes:null
      });
      if(error){
        if(error.message?.includes('PARTICIPANT_ALREADY_EXISTS')){
          await reload();const candidates=savedParticipants.filter(p=>normalize(p.full_name)===normalize(fullName));
          if(candidates.length===1){selectPerson(candidates[0]);return notify('La ficha ya existía. Se ha seleccionado para evitar duplicados.');}
          return notify('Ya existe una ficha compatible. Selecciónala manualmente tras revisar la identidad.');
        }
        console.error('Error creando ficha habitual:',error);return notify('No se pudo guardar la ficha habitual.');
      }
      const created=row(data);if(!created?.id)return notify('No se recibió el identificador del participante.');
      await reload();selectPerson(created);notify('Participante habitual creado correctamente.');
    }catch(error){console.error('Comprobación de participante:',error);notify('No se pudo verificar la ficha. No se ha creado otra.');}
    finally{if(button.isConnected)button.disabled=false;}
  }
  async function createBooking(){
    const source=$('#pbSource').value,customer=$('#pbCustomer').value,service=$('#pbService').value,
      phone=$('#pbPhone').value.trim(),date=$('#pbDate').value,time=$('#pbTime').value,
      duration=Number($('#pbDuration').value),count=Number($('#pbCount').value),pass=$('#pbPass').value||null;
    if(!customer||!service||phone.replace(/\D/g,'').length<9||!date||!time||!duration)return notify('Completa cliente, teléfono, actividad, duración, fecha y hora.');
    const limits=limitsForService();if(!Number.isInteger(count)||count<limits.min||count>limits.max)return notify(`Esta actividad admite entre ${limits.min} y ${limits.max} participantes.`);
    const people=Array.from({length:count},(_,i)=>{
      const id=$(`[data-p-saved="${i}"]`)?.value||null,birth=$(`[data-p-birth="${i}"]`)?.value||null,
        minor=$(`[data-p-minor="${i}"]`)?.checked||false;
      return {customer_participant_id:id,full_name:$(`[data-p-name="${i}"]`)?.value.trim()||'',is_minor:minor,
        birth_date:birth,age:minor?ageAtDate(birth,date):null,rider_level:$(`[data-p-level="${i}"]`)?.value||'none',notes:null};
    });
    if(people.some(p=>!p.full_name))return notify('Indica todos los nombres.');
    const ids=people.map(p=>p.customer_participant_id).filter(Boolean);if(new Set(ids).size!==ids.length)return notify('No selecciones dos veces el mismo participante habitual.');
    if(people.some(p=>p.is_minor&&(!p.birth_date||p.age===null)))return notify('Indica una fecha de nacimiento válida para cada menor.');
    if(limits.minorOnly&&people.some(p=>!p.is_minor||p.age<4||p.age>7))return notify('Poni Club requiere niños de 4 a 7 años.');
    if(limits.minorOnly&&people.some(p=>!p.customer_participant_id))return notify('Guarda primero la ficha habitual de cada niño.');
    const selected=selectedService();if(people.some(p=>p.is_minor&&p.age<Number(selected?.minimum_age||0)))return notify(`Edad mínima: ${selected.minimum_age} años.`);
    const startAt=new Date(`${date}T${time}:00`);
    if(Number.isNaN(startAt.getTime()))return notify('Fecha u hora no válida.');
    // La conversión depende de la zona horaria del dispositivo; revisar Europe/Madrid antes de producción.
    let guaranteeCalculation=null;
    if(!pass){
      const {data,error}=await db.rpc('get_stripe_guarantee',{p_service_id:service,p_duration_minutes:duration,p_participant_count:count});
      if(error){console.error('Regla de garantía:',error);return notify('No se pudo comprobar la garantía.');}
      guaranteeCalculation=row(data);
    }
    const hours=await db.rpc('booking_within_opening_hours',{p_start_at:startAt.toISOString(),p_duration_minutes:duration});
    if(hours.error){console.error(hours.error);return notify('No se pudo comprobar el horario de apertura.');}
    if(hours.data!==true){
      const endAt=new Date(startAt.getTime()+duration*60000);
      const fmt=d=>new Intl.DateTimeFormat('es-ES',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'}).format(d);
      if(!confirm(`⚠️ Fuera del horario de apertura.\n${fmt(startAt)}–${fmt(endAt)}\n\n¿Autorizar excepcionalmente esta reserva?`))return;
    }
    if(typeof window.checkAdminCapacityBeforeCreate!=='function')return notify('No está disponible la comprobación de aforo.');
    const preview=await window.checkAdminCapacityBeforeCreate(service,startAt.toISOString(),duration,count,people.map(p=>p.rider_level));
    if(!preview.allow)return;
    const current=Number(preview.data?.current||0),recommended=Number(preview.data?.capacity||selected?.recommended_capacity||0);
    const isNormal=selected?.booking_modality==='normal';
    const limit=selected?.name==='Paseo a caballo'&&current===0?10:recommended;
    let allowCapacityException=false,capacityExceptionReason=null;
    if(isNormal&&limit>0&&current+count>limit){
      capacityExceptionReason=prompt('Motivo obligatorio para superar el aforo:')?.trim()||null;
      if(!capacityExceptionReason)return notify('Debes indicar el motivo de la excepción.');
      allowCapacityException=true;
    }
    const button=$('#pbCreate');button.disabled=true;button.textContent='Creando…';
    try{
      const {data,error}=await db.rpc('admin_create_booking_v2',{
        p_customer_id:customer,p_full_name:selectedCustomer()?.full_name||'',p_contact_phone:phone,p_service_id:service,
        p_start_at:startAt.toISOString(),p_duration_minutes:duration,p_participants:people,p_pass_id:pass,
        p_customer_notes:$('#pbNotes').value.trim()||null,p_booking_source:source,
        p_allow_capacity_exception:allowCapacityException,p_capacity_exception_reason:capacityExceptionReason
      });
      if(error){
        console.error('Error creando reserva:',error);const msg=error.message||'';
        if(msg.includes('TIME_OVERLAP'))return notify('El horario se solapa con otra actividad.');
        if(msg.includes('CAPACITY_EXCEPTION_AUTHORIZATION_REQUIRED'))return notify('Se requiere autorización de aforo. Revisa la ocupación y el motivo.');
        if(msg.includes('CAPACITY_NOT_ALLOWED'))return notify('La actividad no admite esta reserva por aforo o exclusividad.');
        if(msg.includes('PARTICIPANT_ALREADY_EXISTS'))return notify('Selecciona el participante habitual existente.');
        if(msg.includes('PASS_REQUIRED'))return notify('Esta actividad requiere bono.');
        if(msg.includes('INSUFFICIENT_CREDITS'))return notify('El bono no tiene créditos suficientes.');
        return notify('No se pudo crear la reserva: '+msg);
      }
      const booking=row(data),bookingId=booking?.id||booking?.booking_id;
      const requiresGuarantee=!pass&&guaranteeCalculation?.requires_card===true;
      if(requiresGuarantee){
        if(!bookingId){notify('Reserva creada, pero no se recibió su identificador para generar la garantía.');await loadBase();return;}
        button.textContent='Generando enlace…';
        const {data:linkData,error:linkError}=await db.rpc('admin_create_booking_guarantee_link',{p_booking_id:bookingId,p_valid_hours:48});
        if(linkError){console.error(linkError);notify('Reserva creada, pero no se pudo generar el enlace de garantía.');await loadBase();return;}
        const link=row(linkData);if(!link?.token){notify('Reserva creada, pero el enlace de garantía no es válido.');await loadBase();return;}
        const url=BASE_URL+'?guarantee='+encodeURIComponent(link.token);
        let copied=false;try{await navigator.clipboard.writeText(url);copied=true;}catch(error){console.warn('Portapapeles:',error);}
        const total=Number(link.total_amount??guaranteeCalculation?.total_amount??0),late=Number(link.late_cancel_amount??guaranteeCalculation?.late_cancel_amount??0),noShow=Number(link.no_show_amount??guaranteeCalculation?.no_show_amount??0);
        alert(`💳 GARANTÍA CON TARJETA REQUERIDA\n\nImporte total: ${total.toFixed(2)} €\nCancelación con 6 h o menos: ${late.toFixed(2)} €\nNo-show: ${noShow.toFixed(2)} €\n\n${copied?'Enlace copiado.':'Copia el enlace:'}\n\n${url}`);
        if(!copied)window.prompt('Copia el enlace de garantía:',url);
        notify('Reserva creada. Enlace de garantía generado.');
      }else notify('Reserva creada y confirmada.');
      await loadBase();
      if(calendarContext&&typeof window.reopenAdminCalendar==='function')window.reopenAdminCalendar(calendarContext.calendarMode||'today');
      else setView('admin');
    }finally{if(button.isConnected){button.disabled=false;button.textContent='Crear reserva';}}
  }
  window.openAdminPhoneBooking=(prefill=null)=>start(prefill);
  const timer=setInterval(()=>{if(state?.profile){install();clearInterval(timer);}},250);
})();
