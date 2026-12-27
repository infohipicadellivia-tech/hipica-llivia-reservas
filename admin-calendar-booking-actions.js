(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * ACCIONES DE RESERVA V2.3
   *
   * Botones compactos.
   * Dos columnas.
   *
   * Conserva las operaciones originales.
   */

  const isStaff = () =>
    state.profile &&
    ['staff', 'admin'].includes(
      state.profile.role
    );

  /*
   * ESTILOS
   */

  function installStyles() {
    const id = 'calendarCompactActionsStyles';

    let style = document.getElementById(id);

    if (!style) {
      style = document.createElement('style');
      style.id = id;
      document.head.appendChild(style);
    }

    style.textContent = `
      #calendarBookingActions {
        display: grid !important;
        grid-template-columns:
          repeat(2, minmax(0, 1fr));
        gap: 8px;
        margin: 12px 0;
      }

      #calendarBookingActions button {
        width: 100% !important;
        min-width: 0;
        min-height: 38px;
        margin: 0 !important;
        padding: 8px 6px !important;
        border-radius: 10px;
        font-size: 12px;
        font-weight: 750;
        line-height: 1.3;
      }

      #calendarReschedule {
        background: #fff;
        border: 1px solid #b7d2c2;
        color: #214d3d;
      }

      #calendarCancel {
        background: #fff4f4;
        border: 1px solid #f0c7c7;
        color: #9b2525;
      }

      #calendarComplete {
        background: #214d3d;
        color: #fff;
      }

      #calendarNoShow {
        background: #fde7e7;
        color: #9b2525;
      }

      #calendarBookingActions button:disabled {
        opacity: .55;
        cursor: not-allowed;
      }
    `;
  }

  /*
   * INSTALAR ACCIONES
   */

  async function install() {
    if (!isStaff()) return;

    const marker = document.querySelector(
      '[data-current-booking-id]'
    );

    if (
      !marker ||
      document.querySelector(
        '#calendarBookingActions'
      )
    ) {
      return;
    }

    const bookingId =
      marker.dataset.currentBookingId;

    const { data: booking, error } = await db
      .from('bookings')
      .select('id,status')
      .eq('id', bookingId)
      .single();

    if (error) {
      console.error(
        'Error cargando acciones:',
        error
      );
      return;
    }

    if (
      !document.querySelector(
        `[data-current-booking-id="${bookingId}"]`
      ) ||
      document.querySelector(
        '#calendarBookingActions'
      )
    ) {
      return;
    }

    installStyles();

    const box = document.createElement('div');

    box.id = 'calendarBookingActions';
    box.className =
      'admin-actions calendar-compact-actions';

    const confirmedActions =
      booking.status === 'confirmed'
        ? `
          <button
            id="calendarComplete"
            class="primary"
            type="button"
          >
            Marcar realizada
          </button>

          <button
            id="calendarNoShow"
            class="danger"
            type="button"
          >
            No presentado
          </button>
        `
        : '';

    box.innerHTML = `
      <button
        id="calendarReschedule"
        class="secondary"
        type="button"
      >
        Modificar
      </button>

      <button
        id="calendarCancel"
        class="danger"
        type="button"
      >
        Cancelar
      </button>

      ${confirmedActions}
    `;

    marker.insertAdjacentElement(
      'afterend',
      box
    );

    document.getElementById(
      'calendarReschedule'
    ).onclick = () =>
      openReschedule(bookingId);

    document.getElementById(
      'calendarCancel'
    ).onclick = () =>
      cancelBooking(bookingId);

    const completeButton =
      document.getElementById(
        'calendarComplete'
      );

    if (completeButton) {
      completeButton.onclick = async () => {
        if (
          typeof window
            .runAdminBookingActionFromCalendar !==
          'function'
        ) {
          return toast(
            'No se ha cargado el módulo de Gestión.'
          );
        }

        await window
          .runAdminBookingActionFromCalendar(
            'complete',
            bookingId
          );
      };
    }

    const noShowButton =
      document.getElementById(
        'calendarNoShow'
      );

    if (noShowButton) {
      noShowButton.onclick = async () => {
        if (
          typeof window
            .runAdminBookingActionFromCalendar !==
          'function'
        ) {
          return toast(
            'No se ha cargado el módulo de Gestión.'
          );
        }

        await window
          .runAdminBookingActionFromCalendar(
            'no-show',
            bookingId
          );
      };
    }
  }

  /*
   * MODIFICAR RESERVA
   */

  // Modificaciones administrativas. Se conservan intactas las demás acciones.
  const safe = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const AUTO_ADD_REASON = 'Alta administrativa de participante';
  const madridFormat = new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const madridParts = date => Object.fromEntries(madridFormat.formatToParts(date).map(p => [p.type,p.value]));
  const localIso = (date,time) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time)) return null;
    const [y,m,d]=date.split('-').map(Number),[h,min]=time.split(':').map(Number);
    const utc=Date.UTC(y,m-1,d,h,min), check=new Date(utc);
    if(check.getUTCFullYear()!==y||check.getUTCMonth()!==m-1||check.getUTCDate()!==d||h>23||min>59)return null;
    const matches=[utc-3600000,utc-7200000].filter(ms=>{
      const p=madridParts(new Date(ms));
      return `${p.year}-${p.month}-${p.day}`===date&&`${p.hour}:${p.minute}`===time;
    });
    return matches.length===1?new Date(matches[0]).toISOString():null;
  };
  const errorText = error => {
    const m=String(error?.message||error||'');
    if(m.includes('ECONOMIC_MODIFICATION_NOT_SUPPORTED'))return 'No se puede modificar todavía una reserva con bono o garantía Stripe.';
    if(/CAPACITY_NOT_ALLOWED|SLOT_FULL|PRIVATE_|PONYCLUB_/.test(m))return 'El cambio incumple el aforo o las condiciones de la actividad.';
    if(/PARTICIPANT_NOT_FOUND_OR_FORBIDDEN|DUPLICATE_PARTICIPANT/.test(m))return 'El participante no pertenece al cliente o ya figura en la reserva.';
    if(/AGE_NOT_ALLOWED|MINOR_AGE_REQUIRED/.test(m))return 'Comprueba la edad del participante.';
    if(/TIME_OVERLAP|SLOT_NOT_AVAILABLE|SLOT_CLOSED|OUTSIDE_OPENING_HOURS/.test(m))return 'El nuevo horario no está disponible.';
    if(/PAST_BOOKING_NOT_MODIFIABLE|NEW_DATE_MUST_BE_FUTURE/.test(m))return 'La reserva o el horario seleccionado ya han pasado.';
    if(m.includes('CANNOT_REMOVE_LAST_PARTICIPANT'))return 'No se puede retirar al último participante.';
    if(m.includes('FORBIDDEN'))return 'No tienes permiso para modificar esta reserva.';
    return 'No se pudo guardar la modificación. Revisa los datos.';
  };
  async function modificationContext(bookingId){
    const [s,b,g]=await Promise.all([
      db.from('booking_schedule').select('*').eq('booking_id',bookingId).single(),
      db.from('bookings').select('id,status,pass_id,credit_cost,client_id').eq('id',bookingId).single(),
      db.rpc('admin_get_booking_payment_guarantee',{p_booking_id:bookingId})
    ]);
    if(s.error||b.error||g.error){console.error('Error cargando reserva',s.error,b.error,g.error);throw Error('LOAD_FAILED');}
    const guarantee=Array.isArray(g.data)?g.data[0]:g.data;
    const canModify=b.data.status==='confirmed'&&b.data.pass_id==null&&Number(b.data.credit_cost||0)===0&&!guarantee?.id&&new Date(s.data.starts_at)>new Date();
    return {schedule:s.data,booking:b.data,canModify};
  }
  function backToDetail(id){
    if(typeof window.openCalendarBookingDetail==='function')window.openCalendarBookingDetail(id);
    else window.reopenAdminCalendar?.('today');
  }
  function showModifyPage(id,title,html){
    content.innerHTML=`<button id="modifyBookingBack" class="ghost" type="button">← Volver al detalle</button><h2>${safe(title)}</h2>${html}`;
    document.getElementById('modifyBookingBack').onclick=()=>backToDetail(id);
  }
  async function submitModification(id,button,action,success){
    if(!confirm('¿Confirmas la modificación? Quedará registrada en el historial.'))return;
    const old=button.textContent;button.disabled=true;button.textContent='Guardando…';
    try{
      const c=await modificationContext(id);
      if(!c.canModify)throw Error('ECONOMIC_MODIFICATION_NOT_SUPPORTED');
      const {error}=await action();if(error)throw error;
      toast(success);backToDetail(id);
    }catch(e){console.error('Error modificando reserva:',e);toast(errorText(e));}
    finally{if(button.isConnected){button.disabled=false;button.textContent=old;}}
  }
  async function openReschedule(bookingId){
    if(!isStaff())return toast('No tienes permisos.');
    let ctx;try{ctx=await modificationContext(bookingId);}catch{return toast('No se pudo comprobar la reserva.');}
    showModifyPage(bookingId,'Modificar reserva',`
      <section class="card"><h3>${safe(ctx.schedule.service_name||'Actividad')}</h3>
      <p>Cliente: <strong>${safe(ctx.schedule.client_name||'No informado')}</strong></p></section>
      ${!ctx.canModify?`<section class="card"><p class="error">Esta reserva no admite modificaciones con el circuito actual.</p>
      <p class="muted">Solo reservas futuras confirmadas sin bono ni garantía Stripe.</p></section>`:
      `<section class="card"><h3>¿Qué quieres modificar?</h3><div class="calendar-modify-options" style="display:grid;gap:12px">
        <button id="modifyBookingDate" class="secondary" type="button">📅 Cambiar fecha y hora</button>
        <button id="modifyBookingAdd" class="secondary" type="button">➕ Añadir participante</button>
        <button id="modifyBookingRemove" class="secondary" type="button">➖ Retirar participante</button></div></section>`}`);
    if(!ctx.canModify)return;
    document.getElementById('modifyBookingDate').onclick=()=>openModifyDate(bookingId,ctx.schedule);
    document.getElementById('modifyBookingAdd').onclick=()=>openModifyAdd(bookingId,ctx);
    document.getElementById('modifyBookingRemove').onclick=()=>openModifyRemove(bookingId);
  }
  async function openModifyRemove(id){
    const {data,error}=await db.from('booking_participants').select('id,full_name').eq('booking_id',id).is('removed_at',null).order('created_at');
    if(error){console.error(error);return toast('No se pudieron cargar los participantes.');}
    const people=data||[];
    showModifyPage(id,'Retirar participante',`<section class="card"><p class="muted">Se conserva el historial y se revocan enlaces de firma pendientes.</p>
      <label for="removeParticipantId">Participante</label><select id="removeParticipantId" ${people.length<=1?'disabled':''}>
      <option value="">Selecciona</option>${people.map(p=>`<option value="${safe(p.id)}">${safe(p.full_name)}</option>`).join('')}</select>
      <label for="removeParticipantReason">Motivo obligatorio</label><textarea id="removeParticipantReason" rows="3" maxlength="500"></textarea>
      <button id="confirmRemoveParticipant" class="primary" type="button" ${people.length<=1?'disabled':''}>Guardar retirada</button>
      ${people.length<=1?'<p>No se puede retirar al último participante.</p>':''}</section>`);
    if(people.length<=1)return;
    document.getElementById('confirmRemoveParticipant').onclick=async e=>{
      const pid=document.getElementById('removeParticipantId').value,reason=document.getElementById('removeParticipantReason').value.trim();
      const p=people.find(x=>x.id===pid);
      if(!p)return toast('Selecciona un participante.');
      if(!reason)return toast('Indica el motivo.');
      if(!confirm(`¿Retirar a ${p.full_name} de la reserva?`))return;
      await submitModification(id,e.currentTarget,()=>db.rpc('admin_modify_booking_v2',{
        p_booking_id:id,p_remove_participant_id:pid,p_reason:reason
      }),'Participante retirado correctamente.');
    };
  }
  async function openModifyAdd(id,ctx){
    // RPC SECURITY DEFINER: customer_participants has no direct SELECT grant for authenticated.
    const {data:habitual,error:habitualError}=await db.rpc('admin_get_customer_participants',{p_client_id:ctx.booking.client_id});
    if(habitualError){console.error('Error participantes habituales:',habitualError);return toast('No se pudieron consultar los participantes habituales del cliente.');}
    const people=habitual||[];
    const {data:already,error:alreadyError}=await db.from('booking_participants').select('customer_participant_id')
      .eq('booking_id',id).is('removed_at',null);
    if(alreadyError){console.error(alreadyError);return toast('No se pudo comprobar la reserva.');}
    const used=new Set((already||[]).map(x=>x.customer_participant_id).filter(Boolean));
    const available=people.filter(x=>!used.has(x.id));
    const {data:service,error:serviceError}=await db.from('services').select('booking_modality').eq('id',ctx.schedule.service_id).single();
    if(serviceError){console.error(serviceError);return toast('No se pudo comprobar la modalidad de la actividad.');}
    const ponyclub=service.booking_modality==='ponyclub';
    const date=new Date(ctx.schedule.starts_at);
    const activityDate=madridParts(date);
    const localDate=`${activityDate.year}-${activityDate.month}-${activityDate.day}`;
    showModifyPage(id,'Añadir participante',`<section class="card">
      <p class="muted">No necesitas conocer identificadores técnicos ni justificar el alta. La auditoría se registra automáticamente.</p>
      <label for="addParticipantMode">¿Quién participará?</label>
      <select id="addParticipantMode">
        ${!ponyclub?'<option value="new">Nuevo participante</option>':''}
        <option value="existing">Participante habitual del cliente</option>
      </select>
      <div id="existingParticipantFields" ${!ponyclub?'hidden':''}>
        <label for="addParticipantExisting">Selecciona participante habitual</label>
        <select id="addParticipantExisting"><option value="">Selecciona una persona</option>
        ${available.map(p=>`<option value="${safe(p.id)}">${safe(p.full_name)}</option>`).join('')}</select>
        ${!available.length?'<p class="muted">No hay participantes habituales disponibles para añadir.</p>':''}
      </div>
      <div id="newParticipantFields" ${ponyclub?'hidden':''}>
        <label for="addParticipantName">Nombre completo</label><input id="addParticipantName" type="text" maxlength="150">
        <label for="addParticipantLevel">Nivel de equitación</label>
        <select id="addParticipantLevel"><option value="none">Sin experiencia</option><option value="beginner">Iniciación</option>
        <option value="intermediate">Intermedio</option><option value="advanced">Avanzado</option></select>
        <label><input id="addParticipantMinor" type="checkbox"> Es menor</label>
        <label for="addParticipantAge">Edad (obligatoria para menores)</label><input id="addParticipantAge" type="number" min="0" max="120" step="1">
        <label for="addParticipantNotes">Observaciones (opcional)</label><textarea id="addParticipantNotes" rows="2" maxlength="500"></textarea>
      </div>
      <button id="confirmAddParticipant" class="primary" type="button">Guardar participante</button>
    </section>`);
    const mode=document.getElementById('addParticipantMode');
    mode.onchange=()=>{
      document.getElementById('existingParticipantFields').hidden=mode.value!=='existing';
      document.getElementById('newParticipantFields').hidden=mode.value!=='new';
    };
    document.getElementById('confirmAddParticipant').onclick=async e=>{
      let participant;
      if(mode.value==='existing'){
        const pid=document.getElementById('addParticipantExisting').value;
        const p=available.find(x=>x.id===pid);
        if(!p)return toast('Selecciona un participante habitual.');
        // Age is computed from the saved birth date at the activity date.
        let age=null;
        if(p.birth_date){
          const [y,m,d]=p.birth_date.split('-').map(Number);
          const [ay,am,ad]=localDate.split('-').map(Number);
          age=ay-y-((am<m||(am===m&&ad<d))?1:0);
        }
        if(p.is_minor && (age===null||age<0))return toast('El menor necesita fecha de nacimiento válida en su ficha habitual.');
        participant={full_name:p.full_name,customer_participant_id:p.id,is_minor:!!p.is_minor,
          age, rider_level:p.rider_level||'none',notes:null};
      }else{
        const name=document.getElementById('addParticipantName').value.trim();
        const minor=document.getElementById('addParticipantMinor').checked;
        const rawAge=document.getElementById('addParticipantAge').value.trim();
        const age=rawAge===''?null:Number(rawAge);
        if(!name)return toast('Indica el nombre del participante.');
        if(minor&&age===null)return toast('Indica la edad del menor.');
        if(age!==null&&(!Number.isInteger(age)||age<0||age>120))return toast('Indica una edad válida.');
        participant={full_name:name,customer_participant_id:null,is_minor:minor,age,
          rider_level:document.getElementById('addParticipantLevel').value,
          notes:document.getElementById('addParticipantNotes').value.trim()||null};
      }
      await submitModification(id,e.currentTarget,()=>db.rpc('admin_add_booking_participant_v1',{
        p_booking_id:id,p_participant:participant,p_reason:AUTO_ADD_REASON
      }),'Participante añadido correctamente.');
    };
  }
  async function openModifyDate(id,schedule){
    const p=madridParts(new Date(schedule.starts_at)),day=`${p.year}-${p.month}-${p.day}`,hour=`${p.hour}:${p.minute}`;
    showModifyPage(id,'Cambiar fecha y hora',`<section class="card"><p>Horario actual: ${safe(day)} ${safe(hour)} (Llívia)</p>
      <label for="modifyDateValue">Nueva fecha</label><input id="modifyDateValue" type="date" value="${safe(day)}">
      <label for="modifyTimeValue">Nueva hora</label><input id="modifyTimeValue" type="time" value="${safe(hour)}" step="60">
      <label for="modifyDateReason">Motivo obligatorio</label><textarea id="modifyDateReason" rows="3" maxlength="500"></textarea>
      <button id="confirmModifyDate" class="primary" type="button">Guardar nueva fecha</button></section>`);
    document.getElementById('confirmModifyDate').onclick=async e=>{
      const date=document.getElementById('modifyDateValue').value,time=document.getElementById('modifyTimeValue').value;
      const reason=document.getElementById('modifyDateReason').value.trim(),iso=localIso(date,time);
      if(!iso)return toast('Fecha u hora inválida o ambigua por cambio de horario.');
      if(Date.parse(iso)<=Date.now())return toast('Selecciona un horario futuro.');
      if(iso===new Date(schedule.starts_at).toISOString())return toast('Selecciona otro horario.');
      if(!reason)return toast('Indica el motivo.');
      await submitModification(id,e.currentTarget,()=>db.rpc('admin_reschedule_booking_v2',{
        p_booking_id:id,p_new_start_at:iso,p_reason:reason
      }),'Reserva reprogramada. Google Calendar se sincronizará automáticamente.');
    };
  }

  /*
   * CANCELAR RESERVA
   *
   * Conservamos bonos, Stripe,
   * excepciones e idempotencia.
   */

  async function cancelBooking(bookingId) {
    const [
      scheduleResult,
      bookingResult,
      guaranteeResult
    ] = await Promise.all([
      db
        .from('booking_schedule')
        .select('*')
        .eq('booking_id', bookingId)
        .single(),

      db
        .from('bookings')
        .select(
          'id,pass_id,credit_cost,status'
        )
        .eq('id', bookingId)
        .single(),

      db.rpc(
        'admin_get_booking_payment_guarantee',
        {
          p_booking_id: bookingId
        }
      )
    ]);

    if (
      scheduleResult.error ||
      bookingResult.error
    ) {
      console.error(
        scheduleResult.error,
        bookingResult.error
      );

      return toast(
        'No se pudo cargar la reserva.'
      );
    }

    if (guaranteeResult.error) {
      console.error(
        'Error al consultar la garantía:',
        guaranteeResult.error
      );

      return toast(
        'No se pudo comprobar la garantía de pago.'
      );
    }

    const schedule = scheduleResult.data;
    const booking = bookingResult.data;
    const guarantee =
      guaranteeResult.data?.[0] || null;

    const startsAt =
      new Date(schedule.starts_at);

    const hoursUntil =
      (
        startsAt.getTime() -
        Date.now()
      ) / (1000 * 60 * 60);

    const isLate = hoursUntil <= 6;

    const hasPass =
      Boolean(booking.pass_id) &&
      Number(
        booking.credit_cost || 0
      ) > 0;

    const hasStripeGuarantee =
      Boolean(guarantee?.id);

    const lateWithPass =
      isLate &&
      hasPass &&
      booking.status === 'confirmed';

    const lateWithStripe =
      isLate &&
      !hasPass &&
      hasStripeGuarantee &&
      booking.status === 'confirmed';

    const reason =
      prompt('Motivo de cancelación:');

    if (!reason?.trim()) return;

    let waiveLateCharge = false;

    if (lateWithPass) {
      waiveLateCharge = confirm(
        'Esta reserva está dentro de las 6 horas y tiene bono.\n\n' +
        'ACEPTAR = hacer una excepción y NO consumir crédito.\n\n' +
        'CANCELAR = aplicar la política habitual y consumir el crédito.'
      );
    }

    if (lateWithStripe) {
      const lateAmount =
        Number(
          guarantee.late_cancel_amount || 0
        );

      waiveLateCharge = confirm(
        'Esta reserva está dentro de las 6 horas y tiene una tarjeta como garantía.\n\n' +
        `Cargo previsto: ${lateAmount.toFixed(2)} €.\n\n` +
        'ACEPTAR = hacer una excepción administrativa y NO cobrar.\n\n' +
        'CANCELAR = aplicar la política y cobrar el 50 %.'
      );
    }

    let confirmationMessage;

    if (lateWithPass && waiveLateCharge) {
      confirmationMessage =
        '¿Confirmas la cancelación con excepción?\n\n' +
        'El crédito NO se consumirá.';

    } else if (lateWithPass) {
      confirmationMessage =
        '¿Confirmas la cancelación?\n\n' +
        'Se consumirá el crédito correspondiente.';

    } else if (
      lateWithStripe &&
      waiveLateCharge
    ) {
      confirmationMessage =
        '¿Confirmas la cancelación con excepción administrativa?\n\n' +
        'No se realizará ningún cargo en Stripe.';

    } else if (lateWithStripe) {
      confirmationMessage =
        '¿Confirmas la cancelación?\n\n' +
        `Se cargarán ${Number(
          guarantee.late_cancel_amount || 0
        ).toFixed(2)} € en la tarjeta guardada.`;

    } else if (
      !isLate &&
      hasStripeGuarantee
    ) {
      confirmationMessage =
        '¿Confirmas la cancelación?\n\n' +
        'Faltan más de 6 horas. No se realizará ningún cargo.';

    } else if (
      isLate &&
      !hasPass &&
      !hasStripeGuarantee
    ) {
      confirmationMessage =
        '¿Confirmas la cancelación?\n\n' +
        'La reserva está dentro de las 6 horas, pero no tiene bono ni garantía Stripe.';

    } else {
      confirmationMessage =
        '¿Confirmas la cancelación de esta reserva?';
    }

    if (!confirm(confirmationMessage)) return;

    const cancelButton =
      document.getElementById(
        'calendarCancel'
      );

    if (cancelButton) {
      cancelButton.disabled = true;
      cancelButton.textContent =
        'Procesando…';
    }

    /*
     * STRIPE
     */

    if (
      hasStripeGuarantee &&
      !hasPass
    ) {
      const chargeType =
        waiveLateCharge
          ? 'administrative_exception'
          : 'late_cancellation';

      const chargeBody = {
        booking_id: bookingId,
        charge_type: chargeType
      };

      if (waiveLateCharge) {
        chargeBody.exception_reason =
          reason.trim();
      }

      const {
        data: chargeData,
        error: chargeError
      } = await db.functions.invoke(
        'charge-booking-guarantee',
        {
          body: chargeBody
        }
      );

      const chargeStatus =
        chargeData?.charge?.status;

      const stripeResolved =
        !chargeError &&
        (
          chargeData?.success === true ||
          chargeStatus === 'succeeded' ||
          chargeStatus === 'waived'
        );

      if (!stripeResolved) {
        console.error(
          'Error procesando Stripe:',
          chargeError,
          chargeData
        );

        if (cancelButton) {
          cancelButton.disabled = false;
          cancelButton.textContent =
            'Cancelar';
        }

        let errorBody = null;

        try {
          errorBody =
            await chargeError?.context?.json();
        } catch {
          errorBody = null;
        }

        console.error(
          'Respuesta Stripe:',
          errorBody
        );

        if (
          errorBody?.requires_action ||
          errorBody?.stripe_status ===
            'requires_action'
        ) {
          return toast(
            'La tarjeta requiere autorización del cliente. La reserva no se ha cancelado.'
          );
        }

        return toast(
          'No se pudo resolver el cargo Stripe. La reserva no se ha cancelado.'
        );
      }
    }

    /*
     * CANCELACIÓN EN SUPABASE
     */

    const {
      error: cancelError
    } = await db.rpc(
      'admin_cancel_booking',
      {
        p_booking_id: bookingId,
        p_reason: reason.trim(),
        p_waive_late_charge:
          waiveLateCharge
      }
    );

    if (cancelButton) {
      cancelButton.disabled = false;
      cancelButton.textContent =
        'Cancelar';
    }

    if (cancelError) {
      console.error(cancelError);

      const message =
        cancelError.message || '';

      if (
        message.includes(
          'INSUFFICIENT_CREDITS'
        )
      ) {
        return toast(
          'El bono no tiene créditos suficientes para aplicar la penalización.'
        );
      }

      if (
        hasStripeGuarantee &&
        !hasPass
      ) {
        return toast(
          'Stripe se ha procesado, pero no se pudo actualizar la reserva. Vuelve a intentar la cancelación: el cargo no se duplicará.'
        );
      }

      return toast(
        'No se pudo cancelar la reserva.'
      );
    }

    /*
     * MENSAJE FINAL
     */

    if (
      lateWithPass &&
      waiveLateCharge
    ) {
      toast(
        'Reserva cancelada con excepción. No se ha consumido crédito.'
      );

    } else if (lateWithPass) {
      toast(
        'Reserva cancelada. Se ha aplicado el consumo de crédito.'
      );

    } else if (
      hasStripeGuarantee &&
      !hasPass &&
      waiveLateCharge
    ) {
      toast(
        'Reserva cancelada con excepción. No se ha realizado ningún cargo.'
      );

    } else if (
      hasStripeGuarantee &&
      !hasPass &&
      isLate
    ) {
      toast(
        `Reserva cancelada. Se han cargado ${Number(
          guarantee.late_cancel_amount || 0
        ).toFixed(2)} € en Stripe Test.`
      );

    } else if (
      hasStripeGuarantee &&
      !hasPass
    ) {
      toast(
        'Reserva cancelada. No se ha realizado ningún cargo.'
      );

    } else {
      toast(
        'Reserva cancelada correctamente.'
      );
    }

    window.reopenAdminCalendar?.(
      'today'
    );
  }

  /*
   * OBSERVADOR
   */

  const observer = new MutationObserver(
    () => install()
  );

  observer.observe(
    document.body,
    {
      childList: true,
      subtree: true
    }
  );

  install();

})();
