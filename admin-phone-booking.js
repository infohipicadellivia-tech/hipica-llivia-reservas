(() => {
  const LEVELS=[['none','Sin experiencia'],['beginner','Iniciación'],['intermediate','Intermedio'],['advanced','Avanzado']];
  let services=[],customers=[],passes=[],calendarContext=null,savedParticipants=[];
  const isStaff=()=>state.profile&&['staff','admin'].includes(state.profile.role);

  function install(){
    if(!isStaff()||document.querySelector('#newPhoneBooking'))return;
    const check=()=>{
      if(state.view!=='admin')return;
      const hero=content.querySelector('.hero');
      if(!hero||document.querySelector('#newPhoneBooking'))return;
      const b=document.createElement('button');
      b.id='newPhoneBooking';b.type='button';b.className='primary calendar-launch';b.textContent='＋ Nueva reserva';
      b.onclick=()=>start(null);
      hero.insertAdjacentElement('afterend',b);
    };
    new MutationObserver(check).observe(content,{childList:true,subtree:true});check();
  }

  async function start(prefill=null){
    calendarContext=prefill;
    const [s,c]=await Promise.all([
      db.from('services').select('*,service_durations(duration_minutes)').eq('active',true).order('name'),
      db.from('customers').select('*').eq('active',true).order('full_name')
    ]);
    if(s.error||c.error){console.error(s.error||c.error);return toast('No se pudieron cargar clientes/actividades.');}
    services=s.data||[];customers=c.data||[];renderBase(prefill);
  }

  function renderBase(prefill=null){
    content.innerHTML=`<button id="pbBack" class="ghost">← Volver</button><h2>Nueva reserva</h2>
      ${prefill?`<div class="notice"><strong>Reserva desde calendario</strong><br>${esc(prefill.serviceName||'Actividad')} · ${new Date(prefill.date+'T12:00:00').toLocaleDateString('es-ES')} · ${esc(prefill.time)}</div>`:''}
      <label>Origen<select id="pbSource"><option value="phone">☎️ Teléfono</option><option value="whatsapp">💬 WhatsApp</option><option value="walk_in">👤 Presencial</option><option value="admin">⚙️ Administración</option></select></label>
      <div class="admin-tabs"><button id="existingTab" class="secondary" type="button">Cliente existente</button><button id="newTab" class="ghost" type="button">Nuevo cliente</button></div>
      <div id="existingBox"><label>Cliente<select id="pbCustomer"><option value="">Selecciona cliente</option>${customers.map(x=>`<option value="${x.id}">${esc(x.full_name)} · ${esc(x.phone)}</option>`).join('')}</select></label></div>
      <div id="newBox" class="hidden"><div class="card"><h3>Alta de cliente</h3><label>Nombre y apellidos *<input id="newName"></label><label>Teléfono *<input id="newPhone" type="tel"></label><label>Email opcional<input id="newEmail" type="email"></label><label>Observaciones<input id="newNotes"></label><button id="createCustomer" class="secondary" type="button">Crear cliente</button></div></div>
      <label>Teléfono de contacto *<input id="pbPhone" type="tel"></label>
      <label>Actividad<select id="pbService"><option value="">Selecciona actividad</option>${services.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>
      <label>Duración<select id="pbDuration"><option value="">Selecciona actividad</option></select></label>
      <label>Nº participantes<input id="pbCount" type="number" min="1" max="20" value="1"></label><div id="pbParticipants"></div>
      <label>Fecha<input id="pbDate" type="date"></label><label>Hora<input id="pbTime" type="time"></label>
      <label>Bono<select id="pbPass"><option value="">Sin bono</option></select></label>
      <label>Observaciones<textarea id="pbNotes" rows="3"></textarea></label>
      <button id="pbCreate" class="primary">Crear reserva confirmada</button>`;

    $('#pbBack').onclick=()=>prefill&&typeof window.reopenAdminCalendar==='function'?window.reopenAdminCalendar(prefill.calendarMode||'today'):setView('admin');
    $('#existingTab').onclick=()=>toggleCustomerMode(false);$('#newTab').onclick=()=>toggleCustomerMode(true);
    $('#createCustomer').onclick=createCustomer;$('#pbCustomer').onchange=customerChanged;
    $('#pbService').onchange=serviceChanged;$('#pbCount').oninput=participants;$('#pbDate').onchange=()=>{for(const x of document.querySelectorAll('[data-p-birth]'))x.dispatchEvent(new Event('change'));};$('#pbCreate').onclick=createBooking;
    participants();

    if(prefill){
      $('#pbSource').value='admin';
      $('#pbService').value=prefill.serviceId||'';
      $('#pbDate').value=prefill.date||'';
      $('#pbTime').value=prefill.time||'';
      serviceChanged({target:$('#pbService')});
      if(prefill.duration&&[...$('#pbDuration').options].some(o=>Number(o.value)===Number(prefill.duration)))$('#pbDuration').value=String(prefill.duration);
    }
  }

  function toggleCustomerMode(isNew){$('#newBox').classList.toggle('hidden',!isNew);$('#existingBox').classList.toggle('hidden',isNew);$('#newTab').className=isNew?'secondary':'ghost';$('#existingTab').className=isNew?'ghost':'secondary';}

  async function createCustomer(){
    const name=$('#newName').value.trim(),phone=$('#newPhone').value.trim(),email=$('#newEmail').value.trim()||null,notes=$('#newNotes').value.trim()||null;
    if(!name||!phone)return toast('Nombre y teléfono son obligatorios.');
    const btn=$('#createCustomer');btn.disabled=true;
    const {data,error}=await db.rpc('admin_create_customer',{p_full_name:name,p_phone:phone,p_email:email,p_notes:notes});
    btn.disabled=false;
    if(error){console.error(error);return toast((error.message||'').includes('INVALID_EMAIL')?'El email no es válido.':'No se pudo crear el cliente.');}
    const c=Array.isArray(data)?data[0]:data;customers.push(c);
    const opt=document.createElement('option');opt.value=c.id;opt.textContent=`${c.full_name} · ${c.phone}`;$('#pbCustomer').appendChild(opt);
    $('#pbCustomer').value=c.id;$('#pbPhone').value=c.phone;prefillFirstParticipant(c.full_name);toggleCustomerMode(false);
    toast('Cliente creado. Ya puedes completar la reserva.');await customerChanged({target:$('#pbCustomer')});
  }

  function prefillFirstParticipant(fullName){
    const first=document.querySelector('[data-p-name="0"]');if(!first||!fullName)return;
    if(!first.value.trim()||first.dataset.autoFilled==='true'){first.value=fullName;first.dataset.autoFilled='true';}
    first.addEventListener('input',()=>{first.dataset.autoFilled='false';},{once:true});
  }

  async function customerChanged(e){
    const c=customers.find(x=>x.id===e.target.value);$('#pbPhone').value=c?.phone||'';passes=[];savedParticipants=[];$('#pbParticipants').innerHTML='';participants();
    if(!c){$('#pbPass').innerHTML='<option value="">Sin bono</option>';return;}
    const r=await db.from('passes').select('*,pass_services(service_id)').eq('client_id',c.id).eq('status','active');
    if(r.error){console.error(r.error);$('#pbPass').innerHTML='<option value="">Sin bono</option>';}
    passes=r.data||[];refreshPassOptions();
    const selectedId=c.id;
    const people=await db.rpc('admin_get_customer_participants',{p_client_id:selectedId});
    if($('#pbCustomer')?.value!==selectedId)return;
    if(people.error){console.error('No se pudieron cargar participantes:',people.error);toast('No se pudieron cargar participantes habituales.');return;}
    savedParticipants=people.data||[];
    participants();
  }

  function serviceChanged(e){
    const s=services.find(x=>x.id===e.target.value);const ds=(s?.service_durations||[]).map(x=>x.duration_minutes).sort((a,b)=>a-b);
    $('#pbDuration').innerHTML=ds.length?ds.map(x=>`<option value="${x}">${x===60?'1 h':x===90?'1 h 30':x===120?'2 h':x+' min'}</option>`).join(''):'<option value="">Sin duración configurada</option>';
    refreshPassOptions();participants();
  }

  function refreshPassOptions() {
  const serviceId = $('#pbService')?.value;
  const passSelect = $('#pbPass');

  if (!passSelect) return;

  const compatible = passes
    .filter(p => {
      const compatibleWithService =
        !serviceId ||
        p.pass_services?.some(
          ps => ps.service_id === serviceId
        );

      const hasCredits =
        Number(p.remaining_credits || 0) > 0;

      return compatibleWithService && hasCredits;
    })
    .sort((a, b) => {
      // Los bonos con caducidad van primero.
      // Entre ellos, primero el que caduca antes.
      if (a.expires_at && b.expires_at) {
        return (
          new Date(a.expires_at + 'T12:00:00') -
          new Date(b.expires_at + 'T12:00:00')
        );
      }

      if (a.expires_at && !b.expires_at) return -1;
      if (!a.expires_at && b.expires_at) return 1;

      return 0;
    });

  passSelect.innerHTML =
    '<option value="">Actividad suelta / sin bono</option>' +
    compatible
      .map(p => `
        <option value="${p.id}">
          ${esc(p.name)}
          · ${Number(p.remaining_credits)} créditos disp.
          ${
            p.expires_at
              ? ' · caduca ' +
                new Date(
                  p.expires_at + 'T12:00:00'
                ).toLocaleDateString('es-ES')
              : ' · sin caducidad'
          }
        </option>
      `)
      .join('');

  // Si existe un bono compatible,
  // seleccionamos automáticamente el que caduca antes.
  if (compatible.length) {
    passSelect.value = compatible[0].id;
  } else {
    passSelect.value = '';
  }
}

  function limitsForService(){
    const selected=services.find(x=>x.id===$('#pbService')?.value);
    if(selected?.name==='Poni Club')return {min:2,max:4,minorOnly:true};
    if(selected?.booking_modality==='private')return {min:1,max:3,minorOnly:false};
    return {min:1,max:20,minorOnly:false};
  }
  function participants(){
    const box=$('#pbParticipants');if(!box)return;
    const limits=limitsForService(),input=$('#pbCount');
    input.min=String(limits.min);input.max=String(limits.max);
    let n=Number(input.value);
    if(!Number.isInteger(n))n=limits.min;
    n=Math.max(limits.min,Math.min(limits.max,n));input.value=String(n);
    const previous=Array.from(box.querySelectorAll('[data-p-name]')).map((_,i)=>({
      id:box.querySelector(`[data-p-saved="${i}"]`)?.value||'',
      name:box.querySelector(`[data-p-name="${i}"]`)?.value||'',
      minor:box.querySelector(`[data-p-minor="${i}"]`)?.checked||false,
      birth:box.querySelector(`[data-p-birth="${i}"]`)?.value||'',
      age:box.querySelector(`[data-p-age="${i}"]`)?.value||'',
      level:box.querySelector(`[data-p-level="${i}"]`)?.value||'none'
    }));
    const options=savedParticipants.map(p=>`<option value="${esc(p.id)}">${esc(p.full_name)}</option>`).join('');
    box.innerHTML=Array.from({length:n},(_,i)=>`<div class="card"><h3>Participante ${i+1}</h3>
      <label>Participante habitual<select data-p-saved="${i}"><option value="">+ Nuevo participante</option>${options}</select></label>
      <label>Nombre *<input data-p-name="${i}"></label>
      <label><input style="width:auto" type="checkbox" data-p-minor="${i}" ${limits.minorOnly?'checked disabled':''}> Menor</label>
      <label>Fecha de nacimiento del menor<input type="date" data-p-birth="${i}"></label>
      <label>Edad (calculada para la actividad)<input type="number" min="0" max="120" data-p-age="${i}" readonly></label>
      <label>Nivel<select data-p-level="${i}">${LEVELS.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>
      <button class="secondary" type="button" data-p-save="${i}">Guardar como participante habitual</button></div>`).join('');
    for(let i=0;i<n;i++){
      const saved=box.querySelector(`[data-p-saved="${i}"]`),name=box.querySelector(`[data-p-name="${i}"]`),minor=box.querySelector(`[data-p-minor="${i}"]`),birth=box.querySelector(`[data-p-birth="${i}"]`),age=box.querySelector(`[data-p-age="${i}"]`),level=box.querySelector(`[data-p-level="${i}"]`);
      const refreshAge=()=>{const calculated=minor.checked&&birth.value?ageAtDate(birth.value,$('#pbDate')?.value):null;age.value=calculated===null?'':String(calculated);birth.disabled=!minor.checked||Boolean(saved.value);};
      const selectSaved=()=>{
        const person=savedParticipants.find(p=>p.id===saved.value);
        if(person){name.value=person.full_name||'';minor.checked=Boolean(person.is_minor);birth.value=person.birth_date||'';level.value=person.rider_level||'none';}
        else if(saved.value===''){name.value='';minor.checked=limits.minorOnly;birth.value='';level.value='none';}
        name.disabled=Boolean(person);minor.disabled=Boolean(person)||limits.minorOnly;level.disabled=Boolean(person);
        refreshAge();
      };
      saved.onchange=selectSaved;minor.onchange=refreshAge;birth.onchange=refreshAge;
      box.querySelector(`[data-p-save="${i}"]`).onclick=()=>saveHabitualParticipant(i);
      const old=previous[i];
      if(old){saved.value=old.id; if(old.id)selectSaved();else{name.value=old.name;minor.checked=limits.minorOnly||old.minor;birth.value=old.birth;level.value=old.level;refreshAge();}}
      else refreshAge();
    }
    if(!previous.length&&!limits.minorOnly){const c=customers.find(x=>x.id===$('#pbCustomer')?.value);if(c)prefillFirstParticipant(c.full_name);}
  }
  async function saveHabitualParticipant(index){
    const customerId=$('#pbCustomer')?.value;
    const existingId=document.querySelector(`[data-p-saved="${index}"]`)?.value||null;
    const fullName=document.querySelector(`[data-p-name="${index}"]`)?.value.trim();
    const birthDate=document.querySelector(`[data-p-birth="${index}"]`)?.value||null;
    const isMinor=document.querySelector(`[data-p-minor="${index}"]`)?.checked||false;
    const level=document.querySelector(`[data-p-level="${index}"]`)?.value||'none';
    if(!customerId||!fullName)return toast('Selecciona un cliente e indica el nombre.');
    if(isMinor&&!birthDate)return toast('La fecha de nacimiento es obligatoria para menores.');
    if(existingId)return toast('El participante ya tiene ficha habitual. Para modificarla, utiliza la ficha de cliente.');
    if(!confirm(`¿Crear la ficha habitual de ${fullName} para el cliente seleccionado?`))return;
    const button=document.querySelector(`[data-p-save="${index}"]`);button.disabled=true;
    const {data,error}=await db.rpc('admin_upsert_customer_participant',{
      p_client_id:customerId,p_participant_id:null,p_full_name:fullName,
      p_birth_date:birthDate,p_is_minor:isMinor,p_rider_level:level,p_notes:null
    });
    button.disabled=false;
    if(error){console.error('Error guardando participante habitual:',error);return toast('No se pudo crear la ficha habitual.');}
    const saved=Array.isArray(data)?data[0]:data;
    if(!saved?.id)return toast('La función no devolvió el identificador del participante.');
    savedParticipants.push(saved);
    const dropdown=document.querySelector(`[data-p-saved="${index}"]`);
    const all=Array.from(document.querySelectorAll('[data-p-saved]'));
    for(const el of all){const opt=document.createElement('option');opt.value=saved.id;opt.textContent=saved.full_name;el.appendChild(opt);}
    dropdown.value=saved.id;dropdown.dispatchEvent(new Event('change'));
    toast('Participante habitual creado.');
  }
  function ageAtDate(birthDate,activityDate){
    const b=birthDate?.split('-').map(Number),d=activityDate?.split('-').map(Number);
    if(!b||b.length!==3||!d||d.length!==3||!d[0])return null;
    const age=d[0]-b[0]-(d[1]<b[1]||(d[1]===b[1]&&d[2]<b[2])?1:0);
    return age>=0&&age<=120?age:null;
  }

 async function createBooking() {
  const source =
    $('#pbSource').value;

  const customer =
    $('#pbCustomer').value;

  const service =
    $('#pbService').value;

  const phone =
    $('#pbPhone').value.trim();

  const date =
    $('#pbDate').value;

  const time =
    $('#pbTime').value;

  const duration =
    Number($('#pbDuration').value);

  const count =
    Number($('#pbCount').value);

  const pass =
    $('#pbPass').value || null;

  if (
    !customer ||
    !service ||
    !phone ||
    !date ||
    !time ||
    !duration
  ) {
    return toast(
      'Completa cliente, teléfono, actividad, duración, fecha y hora.'
    );
  }

  const limits=limitsForService();
  if(!Number.isInteger(count)||count<limits.min||count>limits.max)return toast(`Esta actividad admite entre ${limits.min} y ${limits.max} participantes.`);
  const participants=Array.from({length:count},(_,index)=>{
    const id=document.querySelector(`[data-p-saved="${index}"]`)?.value||null;
    const birth=document.querySelector(`[data-p-birth="${index}"]`)?.value||null;
    const minor=document.querySelector(`[data-p-minor="${index}"]`).checked;
    const age=minor?ageAtDate(birth,date):null;
    return {customer_participant_id:id,full_name:document.querySelector(`[data-p-name="${index}"]`).value.trim(),
      is_minor:minor,birth_date:birth,age,rider_level:document.querySelector(`[data-p-level="${index}"]`).value,notes:null};
  });
  const ids=participants.map(p=>p.customer_participant_id).filter(Boolean);
  if(new Set(ids).size!==ids.length)return toast('No puedes seleccionar dos veces el mismo participante habitual.');
  if(participants.some(p=>p.is_minor&&(!p.birth_date||p.age===null)))return toast('Indica una fecha de nacimiento válida para cada menor.');
  if(limits.minorOnly&&participants.some(p=>!p.is_minor||p.age<4||p.age>7))return toast('Poni Club requiere niños de 4 a 7 años el día de la actividad.');
  if(limits.minorOnly&&participants.some(p=>!p.customer_participant_id))return toast('Antes de reservar Poni Club, guarda la ficha habitual de cada niño.');

  if (
    participants.some(
      participant =>
        !participant.full_name
    )
  ) {
    return toast(
      'Indica todos los nombres.'
    );
  }

  const selectedService =
    services.find(
      item => item.id === service
    );

  if (
    participants.some(
      participant =>
        participant.is_minor &&
        Number(participant.age) <
          Number(
            selectedService
              .minimum_age || 0
          )
    )
  ) {
    return toast(
      `Edad mínima: ${selectedService.minimum_age} años.`
    );
  }

  const startAt =
    new Date(
      `${date}T${time}:00`
    );

  /*
    Comprobar si la reserva requiere
    garantía antes de crearla.

    Si utiliza bono, no necesita Stripe.
  */
  let guaranteeCalculation = null;

  if (!pass) {
    const {
      data: guaranteeData,
      error: guaranteeError,
    } = await db.rpc(
      'get_stripe_guarantee',
      {
        p_service_id:
          service,

        p_duration_minutes:
          duration,

        p_participant_count:
          count,
      }
    );

    if (guaranteeError) {
      console.error(
        'Error calculando garantía:',
        guaranteeError
      );

      return toast(
        'No se pudo comprobar si la reserva necesita garantía.'
      );
    }

    guaranteeCalculation =
      Array.isArray(guaranteeData)
        ? guaranteeData[0]
        : guaranteeData;
  }

  /*
    Comprobar horario de apertura.
  */
  const openingHoursCheck =
    await db.rpc(
      'booking_within_opening_hours',
      {
        p_start_at:
          startAt.toISOString(),

        p_duration_minutes:
          duration,
      }
    );

  if (openingHoursCheck.error) {
    console.error(
      'Error comprobando horario de apertura:',
      openingHoursCheck.error
    );

    return toast(
      'No se pudo comprobar el horario de apertura. La reserva no se creará.'
    );
  }

  const outsideOpeningHours =
    openingHoursCheck.data !== true;

  let allowOpeningHoursException =
    false;

  if (outsideOpeningHours) {
    const endAt =
      new Date(
        startAt.getTime() +
          duration * 60000
      );

    const startLabel =
      new Intl.DateTimeFormat(
        'es-ES',
        {
          hour: '2-digit',
          minute: '2-digit',
        }
      ).format(startAt);

    const endLabel =
      new Intl.DateTimeFormat(
        'es-ES',
        {
          hour: '2-digit',
          minute: '2-digit',
        }
      ).format(endAt);

    allowOpeningHoursException =
      confirm(
        '⚠️ Esta actividad queda fuera del horario de apertura.\n\n' +
          `Horario solicitado: ${startLabel}–${endLabel}\n` +
          `Duración: ${duration} minutos\n\n` +
          'ACEPTAR = autorizar excepcionalmente esta reserva.\n\n' +
          'CANCELAR = no crear la reserva.'
      );

    if (
      !allowOpeningHoursException
    ) {
      return;
    }
  }

  // La validación decisiva de capacidad y exclusividad se realiza en V2.
  // El diálogo previo es solo informativo; no sustituye la comprobación del servidor.
  let allowCapacityException=false,capacityExceptionReason=null;
  let previewData=null;
  if(typeof window.checkAdminCapacityBeforeCreate==='function'){
    const preview=await window.checkAdminCapacityBeforeCreate(service,startAt.toISOString(),duration,count,participants.map(p=>p.rider_level));
    if(!preview.allow)return;
    previewData=preview.data||null;
  }else return toast('No se ha cargado la comprobación administrativa de aforo.');
  const selectedServiceForCapacity=services.find(s=>s.id===service);
  const isNormal=selectedServiceForCapacity?.booking_modality==='normal';
  const current=Number(previewData?.current||0);
  const recommended=Number(previewData?.capacity||selectedServiceForCapacity?.recommended_capacity||0);
  const isNormalRoute=selectedServiceForCapacity?.name==='Paseo a caballo';
  const limit=isNormalRoute&&current===0?10:recommended;
  if(isNormal&&limit>0&&current+count>limit){
    capacityExceptionReason=prompt('Se supera el aforo permitido. Motivo obligatorio de la excepción:')?.trim()||null;
    if(!capacityExceptionReason)return toast('Debes indicar el motivo de la excepción.');
    allowCapacityException=true;
  }

  const selectedCustomer =
    customers.find(
      item => item.id === customer
    );

  const button =
    $('#pbCreate');

  button.disabled = true;
  button.textContent =
    'Creando…';

  /*
    Crear la reserva telefónica.
  */
  const {
    data: createdBookingData,
    error: createError,
  } = await db.rpc(
    'admin_create_booking_v2',
    {
      p_customer_id:
        customer,

      p_full_name:
        selectedCustomer.full_name,

      p_contact_phone:
        phone,

      p_service_id:
        service,

      p_start_at:
        startAt.toISOString(),

      p_duration_minutes:
        duration,

      p_participants:
        participants,

      p_pass_id:
        pass,

      p_customer_notes:
        $('#pbNotes')
          .value
          .trim() || null,

      p_booking_source:
        source,
      p_allow_capacity_exception:allowCapacityException,
      p_capacity_exception_reason:capacityExceptionReason,
    }
  );

  if (createError) {
    console.error(
      'Error creando reserva:',
      createError
    );

    button.disabled = false;
    button.textContent =
      'Crear reserva confirmada';

    const message =
      createError.message || '';

    if (
      message.includes(
        'TIME_OVERLAP'
      )
    ) {
      return toast(
        'El horario se solapa.'
      );
    }

    if (
      message.includes(
        'PASS_REQUIRED'
      )
    ) {
      return toast(
        'Esta actividad requiere bono. Para un cliente nuevo, crea o asigna primero un bono.'
      );
    }

    if (
      message.includes(
        'INSUFFICIENT_CREDITS'
      )
    ) {
      return toast(
        'El bono no tiene créditos suficientes.'
      );
    }

   console.error(
  'ADMIN_CREATE_BOOKING ERROR COMPLETO',
  createError
);

return toast(
  'No se pudo crear la reserva: ' +
  (
    createError?.message ||
    createError?.details ||
    createError?.hint ||
    'Error desconocido'
  )
);
  }

  /*
    El RPC puede devolver una fila directamente
    o dentro de un array.
  */
  const createdBooking =
    Array.isArray(
      createdBookingData
    )
      ? createdBookingData[0]
      : createdBookingData;

  const bookingId =
    createdBooking?.id ||
    createdBooking?.booking_id ||
    null;

  const requiresGuarantee =
    !pass &&
    guaranteeCalculation
      ?.requires_card === true;


  let guaranteeUrl = null;

  /*
    Si necesita tarjeta, generar inmediatamente
    el enlace de garantía.
  */
  if (requiresGuarantee) {
    if (!bookingId) {
      console.error(
        'Reserva creada sin booking_id:',
        createdBookingData
      );

      button.disabled = false;
      button.textContent =
        'Crear reserva confirmada';

      toast(
        'La reserva se ha creado, pero no se pudo obtener su identificador para generar la garantía.'
      );

      await loadBase();
      return;
    }

    button.textContent =
      'Generando enlace…';

    const {
      data: linkData,
      error: linkError,
    } = await db.rpc(
      'admin_create_booking_guarantee_link',
      {
        p_booking_id:
          bookingId,

        p_valid_hours:
          48,
      }
    );

    if (linkError) {
      console.error(
        'Error generando enlace de garantía:',
        linkError
      );

      button.disabled = false;
      button.textContent =
        'Crear reserva confirmada';

      toast(
        'La reserva se ha creado, pero no se pudo generar el enlace de garantía.'
      );

      await loadBase();
      return;
    }

    const linkResult =
      Array.isArray(linkData)
        ? linkData[0]
        : linkData;

    if (!linkResult?.token) {
      console.error(
        'Respuesta sin token:',
        linkData
      );

      button.disabled = false;
      button.textContent =
        'Crear reserva confirmada';

      toast(
        'La reserva se ha creado, pero el enlace de garantía no es válido.'
      );

      await loadBase();
      return;
    }

    guaranteeUrl =
      'https://infohipicadellivia-tech.github.io/hipica-llivia-reservas/' +
      '?guarantee=' +
      encodeURIComponent(
        linkResult.token
      );

    /*
      Intentar copiar automáticamente.
    */
    let copied = false;

    try {
      await navigator
        .clipboard
        .writeText(
          guaranteeUrl
        );

      copied = true;
    } catch (clipboardError) {
      console.warn(
        'No se pudo copiar automáticamente:',
        clipboardError
      );
    }

    const totalAmount =
      Number(
        linkResult.total_amount ||
        guaranteeCalculation
          .total_amount ||
        0
      );

    const lateCancelAmount =
      Number(
        linkResult
          .late_cancel_amount ||
        guaranteeCalculation
          .late_cancel_amount ||
        0
      );

    const noShowAmount =
      Number(
        linkResult
          .no_show_amount ||
        guaranteeCalculation
          .no_show_amount ||
        0
      );

    const summary =
      '💳 GARANTÍA CON TARJETA REQUERIDA\n\n' +
      `Importe total: ${totalAmount.toFixed(2)} €\n` +
      `Cancelación con 6 h o menos: ${lateCancelAmount.toFixed(2)} €\n` +
      `No-show: ${noShowAmount.toFixed(2)} €\n\n` +
      (
        copied
          ? 'El enlace se ha copiado al portapapeles.'
          : 'Copia este enlace y envíalo al cliente:'
      );

    alert(
      `${summary}\n\n${guaranteeUrl}`
    );

    /*
      Si el navegador no permitió copiar,
      mostrar un prompt seleccionable.
    */
    if (!copied) {
      window.prompt(
        'Copia el enlace de garantía:',
        guaranteeUrl
      );
    }
  }

  button.disabled = false;
  button.textContent =
    'Crear reserva confirmada';

  if (requiresGuarantee) {
    toast(
      'Reserva creada. Enlace de garantía generado para enviar al cliente.'
    );
  } else {
    toast(
      'Reserva creada y confirmada.'
    );
  }

  await loadBase();

  if (
    calendarContext &&
    typeof window
      .reopenAdminCalendar ===
      'function'
  ) {
    window.reopenAdminCalendar(
      calendarContext
        .calendarMode ||
      'today'
    );
  } else {
    setView('admin');
  }
}

  window.openAdminPhoneBooking=(prefill=null)=>start(prefill);
  const timer=setInterval(()=>{if(state.profile){install();clearInterval(timer);}},250);
})();
