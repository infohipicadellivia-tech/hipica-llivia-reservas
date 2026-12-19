(() => {
  const LEVELS=[['none','Sin experiencia'],['beginner','Iniciación'],['intermediate','Intermedio'],['advanced','Avanzado']];
  let flow={step:1,service:null,duration:null,count:1,participants:[],savedParticipants:[],phone:'',slots:[],slot:null,passes:[],passId:null,notes:'',unitPrice:null,priceError:null};
  const isCustomer=()=>state.profile?.role==='customer';
  const ROUTE_ID='27224e65-e695-4904-8fc4-5240fa1c2286';
  function isRoute(){return flow.service?.schedule_family==='routes';}
  function limits(){const m=flow.service?.booking_modality;if(m==='ponyclub')return {min:2,max:4};if(m==='private')return {min:1,max:3};return {min:1,max:flow.service?.id===ROUTE_ID?10:6};}
  function maxParticipants(){return limits().max;}
  function durationOptions(){const a=(flow.service?.service_durations||[]).map(d=>Number(d.duration_minutes)).filter(Number.isFinite).sort((a,b)=>a-b);return flow.service?.name==='Ruta privada'?a.filter(n=>n===60):a;}
  function money(n){return new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n);}
  function totalPrice(){return Number.isFinite(flow.unitPrice)?flow.unitPrice*flow.count:null;}
  function durationButtons(){const options=durationOptions();return isRoute()?`<div role="group" aria-label="Duración de la ruta" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${options.map(n=>`<button type="button" class="${flow.duration===n?'primary':'secondary'}" data-duration="${n}" aria-pressed="${flow.duration===n}" style="width:100%;min-width:0;min-height:48px;margin:0;padding:10px 4px">${n===60?'1 h':n===90?'1 h 30':n===120?'2 h':n+' min'}</button>`).join('')}</div>`:`<p class="muted">Duración: ${flow.duration} minutos</p>`;}
  function ageOn(birth,date){if(!/^\d{4}-\d{2}-\d{2}$/.test(birth||'')||!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return null;const [y,m,d]=birth.split('-').map(Number),[Y,M,D]=date.split('-').map(Number);const a=Y-y-(M<m||(M===m&&D<d)?1:0);return a>=0&&a<=120?a:null;}
  function activityDate(){return flow.slot?new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(flow.slot):null;}

  function reset(){flow={step:1,service:null,duration:null,count:1,participants:[],savedParticipants:[],phone:state.profile?.phone||'',slots:[],slot:null,passes:[],passId:null,notes:'',unitPrice:null,priceError:null}}
  const oldRenderReserve=renderReserve;
  renderReserve=function(){if(!isCustomer())return oldRenderReserve();renderStep()};
  function renderStep(){
    if(flow.step===1){
      const order=['Clase de equitación','Clase particular','Paseo a caballo','Ruta privada','Poni Club'];
      const ages={'Clase de equitación':'7-65 años','Clase particular':'7-65 años','Paseo a caballo':'8-65 años','Ruta privada':'8-65 años','Poni Club':'4-7 años'};
      const items=[...(state.services||[])].sort((a,b)=>(order.indexOf(a.name)<0?99:order.indexOf(a.name))-(order.indexOf(b.name)<0?99:order.indexOf(b.name)));
      content.innerHTML=`<div class="progress">Paso 1 de 5 · Actividad</div>${items.map(x=>`<button type="button" class="service-card" data-s="${x.id}" style="padding:10px 14px;min-height:0;margin-bottom:7px;width:100%;text-align:left"><h3 style="margin:0 0 3px;font-size:16px">${esc(x.name)}</h3><div class="muted" style="font-size:12px">Edades permitidas: ${ages[x.name]||'Consultar'}</div></button>`).join('')}`;
      content.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>chooseService(b.dataset.s));return;
    }
    if(flow.step===2){content.innerHTML=`<button class="ghost" id="rBack">← Actividad</button><div class="progress">Paso 2 de 5 · Participantes</div><h2>${esc(flow.service.name)}</h2>${durationButtons()}<label>Nº participantes<input id="rCount" type="number" min="${limits().min}" max="${limits().max}" value="${flow.count}"></label>${flow.service.id===ROUTE_ID?'<p class="muted" style="font-size:12px;line-height:1.4;margin-top:4px">Para rutas de más de 10 personas, contacta con nosotros.</p>':''}<div id="rPeople"></div><label>Teléfono de contacto *<input id="rPhone" type="tel" value="${esc(flow.phone||'')}"></label><button id="rNext" class="primary">Ver disponibilidad</button>`;
      $('#rBack').onclick=()=>{flow.step=1;renderStep()};$('#rCount').oninput=renderPeople;$('#rNext').onclick=loadAvailability;
      content.querySelectorAll('[data-duration]').forEach(b=>b.onclick=()=>{flow.duration=Number(b.dataset.duration);renderStep()});renderPeople();return;
    }
    if(flow.step===3){content.innerHTML=`<button class="ghost" id="rBack">← Datos</button><div class="progress">Paso 3 de 5 · Horario</div><h2>Disponibilidad</h2><div class="notice" style="font-size:12px;line-height:1.5;margin:10px 0 16px;padding:10px 12px">¿No encuentras un horario que te encaje? ¡Contacta con nosotros! Intentaremos encontrar una opción para ti. 🐴</div>${flow.slots.length?flow.slots.map(x=>`<button class="service-card" data-slot="${x.start.toISOString()}"><h3>${formatDate(x.start)} · ${formatHour(x.start)}</h3><div class="muted">${flow.duration} min</div></button>`).join(''):'<div class="card muted">No hay horarios compatibles en los próximos 60 días.</div>'}`;$('#rBack').onclick=()=>{flow.step=2;renderStep()};content.querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>chooseSlot(b.dataset.slot));return}
    if(flow.step===4){
      const credits=Number(flow.duration)/60*flow.count,total=totalPrice();
      content.innerHTML=`<button class="ghost" id="rBack">← Horario</button><div class="progress">Paso 4 de 5 · Bono</div><h2>¿Cómo quieres reservar?</h2><button class="service-card ${!flow.passId?'selected':''}" data-pass=""><h3>Actividad suelta</h3><div class="muted">${total===null?'Precio pendiente de confirmar':`Total para ${flow.count} participante(s): <strong>${money(total)}</strong>`}</div></button>${flow.passes.map(p=>{const saldo=Number(p.remaining_credits);return `<button class="service-card ${flow.passId===p.id?'selected':''}" data-pass="${p.id}"><h3>${esc(p.name)}</h3><div><strong>Saldo: ${saldo} créditos</strong></div><div class="muted">Consumirás ${credits} créditos · Te quedarán ${saldo-credits}</div></button>`}).join('')}${flow.passes.length?'<div class="notice">60 min: 1 crédito por persona · 90 min: 1,5 · 120 min: 2.</div>':''}<button id="rNext" class="primary">Continuar</button>`;
      $('#rBack').onclick=()=>{flow.step=3;renderStep()};content.querySelectorAll('[data-pass]').forEach(b=>b.onclick=()=>{flow.passId=b.dataset.pass||null;renderStep()});$('#rNext').onclick=()=>{if(!flow.passId&&totalPrice()===null)return toast('No hay una tarifa confirmada. Contacta con la Hípica.');flow.step=5;renderStep()};return;
    }
    const credits=flow.passId?(Number(flow.duration)/60*flow.count):0,pass=flow.passes.find(p=>p.id===flow.passId);content.innerHTML=`<button class="ghost" id="rBack">← Bono</button><div class="progress">Paso 5 de 5 · Confirmar</div><article class="card"><h2>Tu solicitud</h2><p><strong>${esc(flow.service.name)}</strong></p><p>${formatDate(flow.slot)} · ${formatHour(flow.slot)} · ${flow.duration} min</p><p>${flow.count} participante(s) · Tel. ${esc(flow.phone)}</p><p>${pass?`Bono: ${esc(pass.name)} · Esta reserva consumirá ${credits} créditos · Saldo después de realizar la actividad: ${Number(pass.remaining_credits)-credits} créditos`:`Actividad suelta · Total: ${totalPrice()===null?'Precio pendiente':money(totalPrice())}`}</p></article><label>Observaciones<textarea id="rNotes" rows="3"></textarea></label><div class="notice">   ${     flow.passId       ? 'La solicitud quedará pendiente de confirmación. El bono no se descontará hasta realizar la actividad.'       : 'La solicitud quedará pendiente de confirmación.'   }<button id="rSubmit" class="primary">Solicitar reserva</button>`;$('#rBack').onclick=()=>{flow.step=4;renderStep()};$('#rSubmit').onclick=submit;
  }
 async function chooseService(id) {
  const [
    serviceResult,
    participantsResult
  ] = await Promise.all([
    db
      .from('services')
      .select(
        '*,service_durations(duration_minutes)'
      )
      .eq('id', id)
      .single(),

    db.rpc(
      'get_my_customer_participants'
    )
  ]);

  if (serviceResult.error) {
    console.error(
      serviceResult.error
    );

    return toast(
      'No se pudo cargar la actividad.'
    );
  }

  if (participantsResult.error) {
    console.error(
      'Error cargando participantes habituales:',
      participantsResult.error
    );

    return toast(
      'No se pudieron cargar tus participantes.'
    );
  }

  flow.service =
    serviceResult.data;

  flow.savedParticipants =
    participantsResult.data || [];

  flow.duration =
    serviceResult.data
      .service_durations?.[0]
      ?.duration_minutes ||
    serviceResult.data
      .duration_minutes;

  flow.duration=durationOptions()[0]||flow.duration;
  flow.count=limits().min;
  flow.step = 2;
  renderStep();
}
function renderPeople() {
  const n = Math.max(
    limits().min,
    Math.min(
      maxParticipants(),
      Number($('#rCount').value || 1)
    )
  );

  flow.count = Math.floor(Number.isFinite(n)?n:1);
  if($('#rCount')) $('#rCount').value=String(flow.count);

  const box = $('#rPeople');

  const savedOptions =
    (flow.service?.booking_modality==='ponyclub'?flow.savedParticipants.filter(p=>p.is_minor&&p.birth_date):flow.savedParticipants)
      .map(person => `
        <option value="${person.id}">
          ${esc(person.full_name)}
          ${person.is_minor ? ' · menor' : ''}
        </option>
      `)
      .join('');

  box.innerHTML =
    Array.from(
      { length: n },
      (_, i) => `
        <div class="card">
          <h3>
            Participante ${i + 1}
          </h3>

          ${
            flow.savedParticipants.length
              ? `
                <label>
                  Participante habitual

                  <select
                    data-r-saved="${i}"
                  >
                    <option value="">
                      + Nuevo participante
                    </option>

                    ${savedOptions}
                  </select>
                </label>
              `
              : ''
          }

          <label>
            Nombre *

            <input
              data-r-name="${i}"
              value="${
                i === 0 &&
                flow.service?.booking_modality!=='ponyclub' &&
                !flow.savedParticipants.length
                  ? esc(
                      state.profile
                        ?.full_name || ''
                    )
                  : ''
              }"
            >
          </label>

          <label>
            <input
              style="width:auto"
              type="checkbox"
              data-r-minor="${i}"
              ${flow.service?.booking_modality==='ponyclub'?'checked disabled':''}
            >
            Menor
          </label>

          <label>
            Fecha de nacimiento si es menor

            <input
              type="date"
              data-r-birth="${i}"
            >
          </label>

          <input
            type="hidden"
            data-r-age="${i}"
          >

          <label>
            Nivel

            <select
              data-r-level="${i}"
            >
              ${LEVELS
                .map(
                  ([value, label]) => `
                    <option value="${value}">
                      ${label}
                    </option>
                  `
                )
                .join('')}
            </select>
          </label>
        </div>
      `
    ).join('');

  /*
    Activamos o desactivamos la fecha
    según se marque "Menor".
  */
  box
    .querySelectorAll(
      '[data-r-minor]'
    )
    .forEach(minorInput => {
      minorInput.onchange = () => {
        const index =
          Number(
            minorInput.dataset.rMinor
          );

        const birthInput =
          document.querySelector(
            `[data-r-birth="${index}"]`
          );

        if (!minorInput.checked) {
          birthInput.value = '';
          birthInput.disabled = true;
        } else {
          birthInput.disabled = false;
        }
      };

      if (flow.service?.booking_modality === 'ponyclub') {
        minorInput.checked = true;
        minorInput.disabled = true;
      }
      minorInput.onchange();
    });

  /*
    Al elegir un participante habitual,
    rellenamos sus datos y bloqueamos
    los campos para evitar cambios accidentales.
  */
  box
    .querySelectorAll(
      '[data-r-saved]'
    )
    .forEach(select => {
      select.onchange = () => {
        const index =
          Number(
            select.dataset.rSaved
          );

        const person =
          flow.savedParticipants.find(
            item =>
              item.id ===
              select.value
          );

        const nameInput =
          document.querySelector(
            `[data-r-name="${index}"]`
          );

        const minorInput =
          document.querySelector(
            `[data-r-minor="${index}"]`
          );

        const birthInput =
          document.querySelector(
            `[data-r-birth="${index}"]`
          );

        const ageInput =
          document.querySelector(
            `[data-r-age="${index}"]`
          );

        const levelInput =
          document.querySelector(
            `[data-r-level="${index}"]`
          );

        /*
          Nuevo participante.
        */
        if (!person) {
          nameInput.value = '';
          minorInput.checked = flow.service?.booking_modality==='ponyclub';
          birthInput.value = '';
          ageInput.value = '';
          levelInput.value = 'none';

          nameInput.disabled = false;
          minorInput.disabled = flow.service?.booking_modality==='ponyclub';
          birthInput.disabled = flow.service?.booking_modality!=='ponyclub';
          levelInput.disabled = false;

          return;
        }

        if (flow.service?.booking_modality === 'ponyclub' &&
            (!person.is_minor || !person.birth_date)) {
          select.value = '';
          select.onchange();
          return;
        }
        nameInput.value =
          person.full_name || '';

        minorInput.checked =
          Boolean(
            person.is_minor
          );

        birthInput.value =
          person.birth_date || '';

        levelInput.value =
          person.rider_level ||
          'none';

        let calculatedAge = '';

        if (
          person.is_minor &&
          person.birth_date
        ) {
          const birthDate =
            new Date(
              person.birth_date +
              'T12:00:00'
            );

          const today =
            new Date();

          calculatedAge =
            today.getFullYear() -
            birthDate.getFullYear();

          const birthdayPassed =
            today.getMonth() >
              birthDate.getMonth() ||
            (
              today.getMonth() ===
                birthDate.getMonth() &&
              today.getDate() >=
                birthDate.getDate()
            );

          if (!birthdayPassed) {
            calculatedAge -= 1;
          }
        }

        ageInput.value =
          calculatedAge;

        nameInput.disabled = true;
        minorInput.disabled = true;
        birthInput.disabled = true;
        levelInput.disabled = true;
      };
      const index=Number(select.dataset.rSaved);
      const mode=flow.service?.booking_modality;
      const eligible=mode==='ponyclub'?flow.savedParticipants.filter(p=>p.is_minor===true&&Boolean(p.birth_date)):flow.savedParticipants;
      const candidate=eligible[index]||null;
      if(candidate&&(index===0||mode==='ponyclub')){select.value=candidate.id;select.onchange();}
    });
}
  function collectPeople() {
  return Array.from(
    { length: flow.count },
    (_, i) => {
      const savedId =
        document.querySelector(
          `[data-r-saved="${i}"]`
        )?.value || null;

      const birthDate =
        document.querySelector(
          `[data-r-birth="${i}"]`
        )?.value || null;

      const isMinor =
        document.querySelector(
          `[data-r-minor="${i}"]`
        ).checked;

      const age=isMinor&&birthDate?ageOn(birthDate,activityDate()||new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())):null;
      return {
        customer_participant_id:
          savedId,

        full_name:
          document.querySelector(
            `[data-r-name="${i}"]`
          ).value.trim(),

        is_minor:
          isMinor,

        birth_date:
          birthDate,

        age:
          age,

        rider_level:
          document.querySelector(
            `[data-r-level="${i}"]`
          ).value,

        notes:
          null
      };
    }
  );
}
  async function loadAvailability() {
  if(flow.count>maxParticipants() || flow.count<limits().min)return toast('Número de participantes no permitido para esta actividad.');
  flow.duration=Number(flow.duration);

  flow.phone =
    $('#rPhone').value.trim();

  flow.participants =
    collectPeople();

  // -----------------------------
  // Validaciones de datos
  // -----------------------------

  if (
    !flow.phone ||
    flow.phone.replace(/\D/g, '').length < 9
  ) {
    return toast(
      'Indica un teléfono válido.'
    );
  }

  if (
    flow.participants.some(
      participant => !participant.full_name
    )
  ) {
    return toast(
      'Indica el nombre de todos los participantes.'
    );
  }

if (
  flow.participants.some(
    participant =>
      participant.is_minor &&
      !participant.birth_date
  )
) {
  return toast(
    'Indica la fecha de nacimiento de los menores.'
  );
}

  // La edad se valida al elegir fecha/hora, no con la edad de hoy.

  // -----------------------------
  // Periodo de búsqueda
  // -----------------------------

  const start = new Date();

  const end = new Date(
    Date.now() +
      60 * 24 * 60 * 60 * 1000
  );

  // -----------------------------
  // Cargar configuración
  // -----------------------------

  const [
    rules,
    periods,
    exceptions,
    overrides,
    serviceFamilies,
  ] = await Promise.all([
    db
      .from('schedule_rules')
      .select('*')
      .eq('active', true),

    db
      .from('special_periods')
      .select('*')
      .eq('active', true),

    db
      .from('calendar_exceptions')
      .select('*')
      .gte(
        'exception_date',
        start
          .toISOString()
          .slice(0, 10)
      )
      .lte(
        'exception_date',
        end
          .toISOString()
          .slice(0, 10)
      ),

       db
      .from('slot_service_overrides')
      .select('*')
      .gte(
        'override_date',
        start
          .toISOString()
          .slice(0, 10)
      )
      .lte(
        'override_date',
        end
          .toISOString()
          .slice(0, 10)
      ),
    db.from('services').select('id,schedule_family')
  ]);

  if (
    rules.error ||
    periods.error ||
    exceptions.error ||
    overrides.error || serviceFamilies.error
      ) {
    console.error(
      'Error cargando disponibilidad:',
      rules.error ||
        periods.error ||
        exceptions.error ||
        overrides.error || serviceFamilies.error
       
    );

    return toast(
      'No se pudo cargar la disponibilidad.'
    );
  }

  const familyById=new Map((serviceFamilies.data||[]).map(x=>[x.id,x.schedule_family]));
  flow.slots = [];

  // -----------------------------
  // Recorrer próximos 60 días
  // -----------------------------

  for (
    let day = new Date(start);
    day < end;
    day.setDate(
      day.getDate() + 1
    )
  ) {
    const dateString =
      day
        .toISOString()
        .slice(0, 10);

    /*
      Horas candidatas.

      Después booking_within_opening_hours()
      decidirá si la actividad completa cabe.
    */
    const candidateHours = [
      '10:00',
      '11:00',
      '12:00',
      '13:00',
      '16:00',
      '17:00'
    ];

    for (
      const hour of candidateHours
    ) {
      const slotStart =
        new Date(
          `${dateString}T${hour}:00`
        );

      // No mostrar horas pasadas.
      if (
        slotStart <= new Date()
      ) {
        continue;
      }

      const weekday =
        slotStart.getDay() || 7;

      const special =
        (periods.data || [])
          .some(period =>
            dateString >=
              period.starts_on &&
            dateString <=
              period.ends_on &&
            period.open_all_days
          );

      const rule =
        (rules.data || [])
          .find(scheduleRule =>
            scheduleRule
              .start_time
              .slice(0, 5) ===
              hour &&
            (
              scheduleRule.weekday ===
                weekday ||
              (
                special &&
                [2, 3].includes(
                  weekday
                ) &&
                scheduleRule.weekday ===
                  4
              )
            )
          );

      if (!rule) {
        continue;
      }

      // -----------------------------
      // Override de actividad
      // -----------------------------

      const override =
        (overrides.data || [])
          .find(item =>
            item.override_date ===
              dateString &&
            item
              .start_time
              .slice(0, 5) ===
              hour
          );

      const serviceId =
        override?.service_id ||
        rule.preferred_service_id;

      if(override){if(serviceId!==flow.service.id)continue;}
      else if(serviceId!==flow.service.id&&familyById.get(serviceId)!==flow.service.schedule_family)continue;

      // -----------------------------
      // Excepciones de calendario
      // -----------------------------

      const exception =
        (exceptions.data || [])
          .filter(item =>
            item.exception_date ===
              dateString &&
            (
              !item.start_time ||
              item
                .start_time
                .slice(0, 5) ===
                hour
            )
          )
          .sort(
            (a, b) =>
              new Date(
                a.created_at
              ) -
              new Date(
                b.created_at
              )
          )
          .pop();

      if (
        exception?.exception_type ===
        'closed'
      ) {
        continue;
      }

      // -----------------------------
      // NUEVO:
      // comprobar horario completo
      // antes de mostrarlo
      // -----------------------------
/*
  Filtro rápido en el navegador.

  La comprobación definitiva se vuelve a realizar
  en Supabase al crear la reserva.
*/

const durationMinutes =
  Number(flow.duration);

const startHour =
  Number(hour.split(':')[0]);

const startMinute =
  Number(hour.split(':')[1]);

const startTotalMinutes =
  startHour * 60 + startMinute;

const endTotalMinutes =
  startTotalMinutes + durationMinutes;

/*
  Tramo de mañana:
  10:00 - 14:00
*/
const fitsMorning =
  startTotalMinutes >= 10 * 60 &&
  endTotalMinutes <= 14 * 60;

/*
  Para el tramo de tarde dejamos que schedule_rules
  determine qué horas existen.

  Solo comprobamos que la actividad no sobrepase
  18:00 en invierno o 19:00 en verano.
*/

const madridParts =
  new Intl.DateTimeFormat(
    'en-US',
    {
      timeZone: 'Europe/Madrid',
      timeZoneName: 'shortOffset'
    }
  ).formatToParts(slotStart);

const offset =
  madridParts.find(
    part => part.type === 'timeZoneName'
  )?.value || '';

const isSummer =
  offset.includes('+2');

const afternoonOpenMinutes =
  (isSummer ? 17 : 16) * 60;

const afternoonCloseMinutes =
  (isSummer ? 19 : 18) * 60;

const fitsAfternoon =
  startTotalMinutes >=
    afternoonOpenMinutes &&
  endTotalMinutes <=
    afternoonCloseMinutes;

if (
  !fitsMorning &&
  !fitsAfternoon
) {
  continue;
}
    

          // -----------------------------
      // Horario candidato válido
      // -----------------------------

      flow.slots.push({
        start: new Date(slotStart)
      });
    }
  }

  /*
    Supabase comprueba todas las franjas
    candidatas en una única llamada.

    Solo devuelve fecha y disponibilidad.
    No expone reservas de otros clientes.
  */
  if (flow.slots.length) {
    const candidateStarts =
      flow.slots.map(
        slot => slot.start.toISOString()
      );

    const {
      data: slotChecks,
      error: slotChecksError
    } = await db.rpc(
      'web_check_booking_slots',
      {
        p_service_id:
          flow.service.id,

        p_duration_minutes:
          Number(flow.duration),

        p_participant_count:
          Number(flow.count),

        p_starts_at:
          candidateStarts
      }
    );

    if (slotChecksError) {
      console.error(
        'Error comprobando disponibilidad real:',
        slotChecksError
      );

      return toast(
        'No se pudo comprobar la disponibilidad.'
      );
    }

    const availableStarts =
      new Set(
        (slotChecks || [])
          .filter(
            slot =>
              slot.available === true
          )
          .map(
            slot =>
              new Date(
                slot.starts_at
              ).getTime()
          )
      );

    flow.slots =
      flow.slots.filter(
        slot =>
          availableStarts.has(
            slot.start.getTime()
          )
      );
  }

  /*
    Renderizamos únicamente después de
    haber filtrado las franjas mediante
    Supabase.
  */
  flow.step = 3;
  renderStep();
}


  async function chooseSlot(iso) {
  flow.slot = new Date(iso);
  const date=activityDate();
  flow.participants=flow.participants.map(p=>({...p,age:p.is_minor&&p.birth_date?ageOn(p.birth_date,date):null}));
  if(flow.service.booking_modality==='ponyclub'&&flow.participants.some(p=>!p.is_minor||!p.birth_date||!p.full_name))return toast('Indica el nombre y fecha de nacimiento de cada niño.');
  const savedIds=flow.participants.map(p=>p.customer_participant_id).filter(Boolean);
  if(new Set(savedIds).size!==savedIds.length)return toast('No puedes seleccionar dos veces al mismo participante.');
  if(flow.participants.some(p=>p.is_minor&&(p.age===null||p.age<Number(flow.service.minimum_age||0)||(flow.service.maximum_age!=null&&p.age>Number(flow.service.maximum_age)))))return toast('Algún participante no cumple las edades permitidas en la fecha seleccionada.');

  const c = await db
    .from('customers')
    .select('id')
    .eq('auth_user_id', state.user.id)
    .single();

  if (c.error) {
    return toast('No encontramos tu ficha de cliente.');
  }

  const p = await db
    .from('passes')
    .select('*,pass_services(service_id)')
    .eq('client_id', c.data.id)
    .eq('status', 'active');

  if (p.error) {
    console.error(p.error);
    return toast('No se pudieron cargar tus bonos.');
  }

  const quoteResult=await db.rpc('get_web_booking_price',{
    p_service_id:flow.service.id,p_duration_minutes:Number(flow.duration),p_participant_count:Number(flow.count)
  });
  flow.unitPrice=null;flow.priceError=null;
  if(quoteResult.error){console.error('Tarifas:',quoteResult.error);flow.priceError=quoteResult.error.message;}
  else {const q=Array.isArray(quoteResult.data)?quoteResult.data[0]:quoteResult.data;const n=Number(q?.price_per_person);if(q?.currency==='EUR'&&Number.isFinite(n)&&n>=0)flow.unitPrice=n;}
  const creditCost =
    (Number(flow.duration) / 60) * Number(flow.count);

  // Comparar fechas civiles, no mediodía del bono contra medianoche de hoy.
  // Así un bono que comienza HOY se considera vigente desde hoy.
  const todayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());

  flow.passes = (p.data || [])
    .filter(pass => {
      const compatible =
        pass.pass_services?.some(
          ps => ps.service_id === flow.service.id
        );

      const enoughCredits =
        Number(pass.remaining_credits || 0) >= creditCost;

      const validFrom =
        !pass.valid_from ||
        pass.valid_from <= todayKey;

      const notExpired =
        !pass.expires_at ||
        pass.expires_at >= todayKey;

      return (
        compatible &&
        enoughCredits &&
        validFrom &&
        notExpired
      );
    })
    .sort((a, b) => {
      // Primero los bonos que caducan.
      if (a.expires_at && b.expires_at) {
        return (
          new Date(a.expires_at + 'T12:00:00') -
          new Date(b.expires_at + 'T12:00:00')
        );
      }

      // Con caducidad antes que sin caducidad.
      if (a.expires_at && !b.expires_at) return -1;
      if (!a.expires_at && b.expires_at) return 1;

      return 0;
    });

  // Si existe bono compatible, seleccionamos automáticamente
  // el que caduca antes.
  flow.passId =
    flow.passes.length
      ? flow.passes[0].id
      : null;

  flow.step = 4;
  renderStep();
}
async function submit() {
  const btn = $('#rSubmit');

  btn.disabled = true;
  btn.textContent = 'Preparando reserva…';

  let stripeGuarantee = null;

  try {
    /*
  Creamos como participantes habituales
  únicamente las personas nuevas.

  Las ya seleccionadas mediante
  customer_participant_id se reutilizan.
*/
btn.textContent =
  'Preparando participantes…';

const normalizeName = value => String(value||'').normalize('NFD')
  .replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
const {data:existingRows,error:existingError}=await db.rpc('get_my_customer_participants');
if(existingError)throw new Error('PARTICIPANTS_LOOKUP_FAILED');
const known=[...(existingRows||[])];
const selectedIds=new Set();
for(const participant of flow.participants){
  if(flow.service?.booking_modality==='ponyclub'){
    if(!participant.is_minor||!participant.birth_date||participant.age===null||participant.age<4||participant.age>7)
      throw new Error('PONYCLUB_AGE_NOT_ALLOWED');
  }
  if(!participant.customer_participant_id){
    const matches=known.filter(p=>normalizeName(p.full_name)===normalizeName(participant.full_name));
    const exact=matches.filter(p=>p.birth_date===participant.birth_date&&Boolean(p.is_minor)===Boolean(participant.is_minor));
    if(exact.length===1){
      participant.customer_participant_id=exact[0].id;
    }else if(exact.length>1||matches.some(p=>!p.birth_date||!participant.birth_date)){
      throw new Error('PARTICIPANT_IDENTITY_REVIEW_REQUIRED');
    }else{
      const {data,error}=await db.rpc('upsert_my_customer_participant',{
        p_participant_id:null,p_full_name:participant.full_name,p_birth_date:participant.birth_date,
        p_is_minor:participant.is_minor,p_rider_level:participant.rider_level,p_notes:participant.notes
      });
      if(error){
        if(error.message?.includes('PARTICIPANT_ALREADY_EXISTS'))throw new Error('PARTICIPANT_IDENTITY_REVIEW_REQUIRED');
        console.error('Error creando participante:',error);
        throw new Error('PARTICIPANT_CREATE_FAILED');
      }
      const created=Array.isArray(data)?data[0]:data;
      if(!created?.id)throw new Error('PARTICIPANT_CREATE_FAILED');
      participant.customer_participant_id=created.id;
      known.push(created);
    }
  }
  if(selectedIds.has(participant.customer_participant_id))throw new Error('DUPLICATE_PARTICIPANT');
  selectedIds.add(participant.customer_participant_id);
}
    /*
  Validación final de disponibilidad antes
  de abrir Stripe.

  Evita pedir tarjeta y 3D Secure si la
  franja ya no admite esta reserva.
*/
btn.textContent =
  'Comprobando disponibilidad…';

const {
  data: availabilityData,
  error: availabilityError
} = await db.rpc(
  'can_accept_web_booking',
  {
    p_service_id:
      flow.service.id,

    p_start_at:
      flow.slot.toISOString(),

    p_duration_minutes:
      Number(flow.duration),

    p_participant_count:
      Number(flow.count)
  }
);

if (availabilityError) {
  console.error(
    'Error comprobando disponibilidad:',
    availabilityError
  );

  throw new Error(
    'AVAILABILITY_CHECK_FAILED'
  );
}

if (availabilityData !== true) {
  throw new Error(
    'SLOT_NO_LONGER_COMPATIBLE'
  );
}
    /*
      Antes de crear la reserva comprobamos si
      necesita garantía con tarjeta.

      Si hay bono seleccionado no necesitamos Stripe.
    */
    if (!flow.passId) {
      if(totalPrice()===null)throw new Error('PRICE_NOT_AVAILABLE');
      if (
        !window.HipicaStripeGuarantee ||
        typeof window.HipicaStripeGuarantee.prepare !==
          'function'
      ) {
        throw new Error(
          'STRIPE_MODULE_NOT_AVAILABLE'
        );
      }

      stripeGuarantee =
        await window.HipicaStripeGuarantee.prepare({
          serviceId: flow.service.id,
          durationMinutes: Number(flow.duration),
          participantCount: Number(flow.count),
        });
    }

    btn.textContent = 'Enviando…';

    const rpcArgs = {
      p_service_id:
        flow.service.id,

      p_start_at:
        flow.slot.toISOString(),

      p_duration_minutes:
        Number(flow.duration),

      p_contact_phone:
        flow.phone,

      p_participants:
        flow.participants,

      p_pass_id:
        flow.passId || null,

      p_customer_notes:
        $('#rNotes').value.trim() || null,

      p_stripe_customer_id:
        stripeGuarantee?.required
          ? stripeGuarantee.stripeCustomerId
          : null,

      p_stripe_payment_method_id:
        stripeGuarantee?.required
          ? stripeGuarantee.paymentMethodId
          : null,

      p_stripe_setup_intent_id:
        stripeGuarantee?.required
          ? stripeGuarantee.setupIntentId
          : null,

      p_guarantee_consent_accepted:
        stripeGuarantee?.required
          ? stripeGuarantee.consentAccepted === true
          : false,
    };

    const {
      data,
      error,
    } = await db.rpc(
      'request_booking_web_v3',
      rpcArgs
    );

    if (error) {
      console.error(
        'Error creando reserva:',
        error
      );

      throw new Error(
        error.message ||
        'BOOKING_CREATE_FAILED'
      );
    }

    await loadBase();

    if (stripeGuarantee?.required) {
      toast(
        'Solicitud enviada. Tarjeta registrada como garantía. No se ha realizado ningún cobro.'
      );
    } else {
      toast(
        'Solicitud enviada. Pendiente de confirmación.'
      );
    }

    reset();
    setView('bookings');

  } catch (error) {
    console.error(
      'Error en la solicitud:',
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : '';

    /*
      Si el cliente simplemente ha cerrado
      el formulario de Stripe, no mostramos
      un error técnico.
    */
    if(message==='PARTICIPANTS_LOOKUP_FAILED'){toast('No se pudieron comprobar las fichas de participantes. Inténtalo de nuevo.');}
    else if(message==='PARTICIPANT_IDENTITY_REVIEW_REQUIRED'){toast('Ya existe una ficha con datos similares. Revísala en tu perfil antes de continuar.');}
    else if(message==='DUPLICATE_PARTICIPANT'){toast('No puedes seleccionar dos veces al mismo niño.');}
    else if(message==='PONYCLUB_AGE_NOT_ALLOWED'){toast('Poni Club admite niños de 4 a 7 años en la fecha de la actividad.');}
    else if(message==='PARTICIPANT_CREATE_FAILED'){toast('No se pudo guardar la ficha del participante. La reserva no se ha enviado.');}
    else if(message==='PRICE_NOT_AVAILABLE'){toast('No hay una tarifa confirmada. Contacta con la Hípica.');}
    else if (
      message ===
      'STRIPE_GUARANTEE_CANCELLED'
    ) {
      toast(
        'Reserva no enviada. Falta completar la garantía con tarjeta.'
      );
    } else if (
      message.includes(
        'GUARANTEE_CONSENT_REQUIRED'
      )
    ) {
      toast(
        'Debes aceptar las condiciones de la garantía.'
      );
    } else if (
      message.includes(
        'STRIPE_PAYMENT_METHOD_REQUIRED'
      )
    ) {
      toast(
        'No se ha podido registrar correctamente la tarjeta.'
      );
    } else if (
      message.includes(
        'STRIPE_CUSTOMER'
      )
    ) {
      toast(
        'No se ha podido vincular la garantía con tu cuenta.'
      );
    } else if (
      message.includes(
        'STRIPE_SETUP_INTENT'
      )
    ) {
      toast(
        'No se ha podido validar la garantía de la tarjeta.'
      );
    } else if (
      message.includes(
        'OUTSIDE_OPENING_HOURS'
      )
    ) {
      toast(
        'El horario seleccionado queda fuera del horario de apertura.'
      );
   } else if (
  message.includes(
    'SLOT_NO_LONGER_COMPATIBLE'
  ) ||
  message.includes(
    'TIME_OVERLAP'
  )
) {
  toast(
    'Esta franja ya no está disponible para la duración y el número de participantes seleccionados. Elige otra hora.'
  );

} else if (
  message.includes(
    'AVAILABILITY_CHECK_FAILED'
  )
) {
  toast(
    'No se pudo comprobar la disponibilidad. No se ha registrado ninguna tarjeta ni enviado la reserva.'
  );
    } else {
      toast(
        'No se pudo crear la solicitud: ' +
        (
          message ||
          'Error desconocido'
        )
      );
    }

    btn.disabled = false;
    btn.textContent =
      'Solicitar reserva';
  }
}
  const oldSetView = setView;

  setView = function (view) {
    if (
      view === 'reserve' &&
      isCustomer()
    ) {
      reset();
    }

    return oldSetView(view);
  };

})();

