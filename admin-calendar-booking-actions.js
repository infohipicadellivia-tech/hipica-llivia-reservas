(() => {
  'use strict';

  /* HÍPICA DE LLÍVIA | ACCIONES DE RESERVA V2.1
   * Selector de modificaciones sin ejecutar cambios hasta conectar formularios.
   * Se conservan cancelación, finalización y no presentado.
   */

  const isStaff = () => state.profile && ['staff', 'admin'].includes(state.profile.role);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

  function installStyles() {
    const id = 'calendarCompactActionsStyles';
    let style = document.getElementById(id);
    if (!style) {
      style = document.createElement('style');
      style.id = id;
      document.head.appendChild(style);
    }
    style.textContent = `
      #calendarBookingActions { display:grid !important; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin:12px 0; }
      #calendarBookingActions button { width:100% !important; min-width:0; min-height:38px; margin:0 !important; padding:8px 6px !important; border-radius:10px; font-size:12px; font-weight:750; line-height:1.3; }
      #calendarReschedule { background:#fff; border:1px solid #b7d2c2; color:#214d3d; }
      #calendarCancel { background:#fff4f4; border:1px solid #f0c7c7; color:#9b2525; }
      #calendarComplete { background:#214d3d; color:#fff; }
      #calendarNoShow { background:#fde7e7; color:#9b2525; }
      #calendarBookingActions button:disabled { opacity:.55; cursor:not-allowed; }
      .calendar-modify-options { display:grid; gap:12px; margin-top:16px; }
      .calendar-modify-options button { width:100%; min-height:42px; }
    `;
  }

  async function install() {
    if (!isStaff()) return;
    const marker = document.querySelector('[data-current-booking-id]');
    if (!marker || document.querySelector('#calendarBookingActions')) return;
    const bookingId = marker.dataset.currentBookingId;
    const { data: booking, error } = await db.from('bookings').select('id,status').eq('id', bookingId).single();
    if (error) {
      console.error('Error cargando acciones:', error);
      return;
    }
    if (!document.querySelector(`[data-current-booking-id="${CSS.escape(bookingId)}"]`) || document.querySelector('#calendarBookingActions')) return;
    installStyles();
    const box = document.createElement('div');
    box.id = 'calendarBookingActions';
    box.className = 'admin-actions calendar-compact-actions';
    const confirmedActions = booking.status === 'confirmed' ? `
      <button id="calendarComplete" class="primary" type="button">Marcar realizada</button>
      <button id="calendarNoShow" class="danger" type="button">No presentado</button>` : '';
    box.innerHTML = `
      <button id="calendarReschedule" class="secondary" type="button">Modificar</button>
      <button id="calendarCancel" class="danger" type="button">Cancelar</button>
      ${confirmedActions}`;
    marker.insertAdjacentElement('afterend', box);
    document.getElementById('calendarReschedule').onclick = () => openReschedule(bookingId);
    document.getElementById('calendarCancel').onclick = () => cancelBooking(bookingId);
    const completeButton = document.getElementById('calendarComplete');
    if (completeButton) {
      completeButton.onclick = async () => {
        if (typeof window.runAdminBookingActionFromCalendar !== 'function') return toast('No se ha cargado el módulo de Gestión.');
        await window.runAdminBookingActionFromCalendar('complete', bookingId);
      };
    }
    const noShowButton = document.getElementById('calendarNoShow');
    if (noShowButton) {
      noShowButton.onclick = async () => {
        if (typeof window.runAdminBookingActionFromCalendar !== 'function') return toast('No se ha cargado el módulo de Gestión.');
        await window.runAdminBookingActionFromCalendar('no-show', bookingId);
      };
    }
  }

  /* MODIFICAR RESERVA: primera integración, solo selector visual.
   * Ninguno de estos botones llama aún a las RPC de modificación.
   */
  async function openReschedule(bookingId) {
    if (!isStaff()) return toast('No tienes permisos.');
    const [scheduleResult, bookingResult, guaranteeResult] = await Promise.all([
      db.from('booking_schedule').select('*').eq('booking_id', bookingId).single(),
      db.from('bookings').select('id,status,pass_id,credit_cost').eq('id', bookingId).single(),
      db.rpc('admin_get_booking_payment_guarantee', { p_booking_id: bookingId })
    ]);
    if (scheduleResult.error || bookingResult.error || guaranteeResult.error) {
      console.error('No se pudo comprobar la reserva:', scheduleResult.error, bookingResult.error, guaranteeResult.error);
      return toast('No se pudo comprobar la reserva.');
    }
    const booking = bookingResult.data;
    const schedule = scheduleResult.data;
    const guarantee = Array.isArray(guaranteeResult.data) ? guaranteeResult.data[0] : guaranteeResult.data;
    const hasEconomicDependency = booking.pass_id != null || Number(booking.credit_cost || 0) !== 0 || Boolean(guarantee?.id);
    const canModify = booking.status === 'confirmed' && !hasEconomicDependency && new Date(schedule.starts_at).getTime() > Date.now();
    content.innerHTML = `
      <button id="modifyBookingBack" class="ghost" type="button">← Volver al detalle</button>
      <h2>Modificar reserva</h2>
      <section class="card">
        <h3>${safe(schedule.service_name || 'Actividad')}</h3>
        <p>Cliente: <strong>${safe(schedule.client_name || 'No informado')}</strong></p>
        <p class="muted">Selecciona qué deseas modificar.</p>
      </section>
      ${!canModify ? `
        <section class="card">
          <p class="error">Esta reserva todavía no admite modificaciones mediante el nuevo circuito administrativo.</p>
          <p class="muted">Por ahora solo se admiten reservas futuras confirmadas sin bono ni garantía Stripe.</p>
        </section>` : `
        <section class="card">
          <h3>¿Qué quieres modificar?</h3>
          <div class="calendar-modify-options">
            <button id="modifyBookingDate" class="secondary" type="button">📅 Cambiar fecha y hora</button>
            <button id="modifyBookingAdd" class="secondary" type="button">➕ Añadir participante</button>
            <button id="modifyBookingRemove" class="secondary" type="button">➖ Retirar participante</button>
          </div>
          <p class="muted">Los formularios de estas tres operaciones están pendientes de conectar. No se guardará ningún cambio desde esta pantalla.</p>
        </section>`}`;
    document.getElementById('modifyBookingBack').onclick = () => {
      if (typeof window.openCalendarBookingDetail === 'function') window.openCalendarBookingDetail(bookingId);
      else window.reopenAdminCalendar?.('today');
    };
    if (!canModify) return;
    document.getElementById('modifyBookingDate').onclick = () => toast('Cambio de fecha: formulario pendiente de conectar.');
    document.getElementById('modifyBookingAdd').onclick = () => toast('Alta de participantes: formulario pendiente de conectar.');
    document.getElementById('modifyBookingRemove').onclick = () => toast('Retirada de participantes: formulario pendiente de conectar.');
  }

  /* CANCELAR RESERVA: se conserva el circuito existente de bonos y Stripe. */
  async function cancelBooking(bookingId) {
    const [scheduleResult, bookingResult, guaranteeResult] = await Promise.all([
      db.from('booking_schedule').select('*').eq('booking_id', bookingId).single(),
      db.from('bookings').select('id,pass_id,credit_cost,status').eq('id', bookingId).single(),
      db.rpc('admin_get_booking_payment_guarantee', { p_booking_id: bookingId })
    ]);
    if (scheduleResult.error || bookingResult.error) {
      console.error(scheduleResult.error, bookingResult.error);
      return toast('No se pudo cargar la reserva.');
    }
    if (guaranteeResult.error) {
      console.error('Error al consultar la garantía:', guaranteeResult.error);
      return toast('No se pudo comprobar la garantía de pago.');
    }
    const schedule = scheduleResult.data;
    const booking = bookingResult.data;
    const guarantee = guaranteeResult.data?.[0] || null;
    const startsAt = new Date(schedule.starts_at);
    const hoursUntil = (startsAt.getTime() - Date.now()) / (1000 * 60 * 60);
    const isLate = hoursUntil <= 6;
    const hasPass = Boolean(booking.pass_id) && Number(booking.credit_cost || 0) > 0;
    const hasStripeGuarantee = Boolean(guarantee?.id);
    const lateWithPass = isLate && hasPass && booking.status === 'confirmed';
    const lateWithStripe = isLate && !hasPass && hasStripeGuarantee && booking.status === 'confirmed';
    const reason = prompt('Motivo de cancelación:');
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
      const lateAmount = Number(guarantee.late_cancel_amount || 0);
      waiveLateCharge = confirm(
        'Esta reserva está dentro de las 6 horas y tiene una tarjeta como garantía.\n\n' +
        `Cargo previsto: ${lateAmount.toFixed(2)} €.\n\n` +
        'ACEPTAR = hacer una excepción administrativa y NO cobrar.\n\n' +
        'CANCELAR = aplicar la política y cobrar el 50 %.'
      );
    }
    let confirmationMessage;
    if (lateWithPass && waiveLateCharge) {
      confirmationMessage = '¿Confirmas la cancelación con excepción?\n\nEl crédito NO se consumirá.';
    } else if (lateWithPass) {
      confirmationMessage = '¿Confirmas la cancelación?\n\nSe consumirá el crédito correspondiente.';
    } else if (lateWithStripe && waiveLateCharge) {
      confirmationMessage = '¿Confirmas la cancelación con excepción administrativa?\n\nNo se realizará ningún cargo en Stripe.';
    } else if (lateWithStripe) {
      confirmationMessage = '¿Confirmas la cancelación?\n\n' +
        `Se cargarán ${Number(guarantee.late_cancel_amount || 0).toFixed(2)} € en la tarjeta guardada.`;
    } else if (!isLate && hasStripeGuarantee) {
      confirmationMessage = '¿Confirmas la cancelación?\n\nFaltan más de 6 horas. No se realizará ningún cargo.';
    } else if (isLate && !hasPass && !hasStripeGuarantee) {
      confirmationMessage = '¿Confirmas la cancelación?\n\nLa reserva está dentro de las 6 horas, pero no tiene bono ni garantía Stripe.';
    } else {
      confirmationMessage = '¿Confirmas la cancelación de esta reserva?';
    }
    if (!confirm(confirmationMessage)) return;
    const cancelButton = document.getElementById('calendarCancel');
    if (cancelButton) {
      cancelButton.disabled = true;
      cancelButton.textContent = 'Procesando…';
    }
    if (hasStripeGuarantee && !hasPass) {
      const chargeType = waiveLateCharge ? 'administrative_exception' : 'late_cancellation';
      const chargeBody = { booking_id: bookingId, charge_type: chargeType };
      if (waiveLateCharge) chargeBody.exception_reason = reason.trim();
      const { data: chargeData, error: chargeError } = await db.functions.invoke('charge-booking-guarantee', { body: chargeBody });
      const chargeStatus = chargeData?.charge?.status;
      const stripeResolved = !chargeError && (chargeData?.success === true || chargeStatus === 'succeeded' || chargeStatus === 'waived');
      if (!stripeResolved) {
        console.error('Error procesando Stripe:', chargeError, chargeData);
        if (cancelButton) { cancelButton.disabled = false; cancelButton.textContent = 'Cancelar'; }
        let errorBody = null;
        try { errorBody = await chargeError?.context?.json(); } catch { errorBody = null; }
        console.error('Respuesta Stripe:', errorBody);
        if (errorBody?.requires_action || errorBody?.stripe_status === 'requires_action') {
          return toast('La tarjeta requiere autorización del cliente. La reserva no se ha cancelado.');
        }
        return toast('No se pudo resolver el cargo Stripe. La reserva no se ha cancelado.');
      }
    }
    const { error: cancelError } = await db.rpc('admin_cancel_booking', {
      p_booking_id: bookingId,
      p_reason: reason.trim(),
      p_waive_late_charge: waiveLateCharge
    });
    if (cancelButton) { cancelButton.disabled = false; cancelButton.textContent = 'Cancelar'; }
    if (cancelError) {
      console.error(cancelError);
      const message = cancelError.message || '';
      if (message.includes('INSUFFICIENT_CREDITS')) return toast('El bono no tiene créditos suficientes para aplicar la penalización.');
      if (hasStripeGuarantee && !hasPass) return toast('Stripe se ha procesado, pero no se pudo actualizar la reserva. Vuelve a intentar la cancelación: el cargo no se duplicará.');
      return toast('No se pudo cancelar la reserva.');
    }
    if (lateWithPass && waiveLateCharge) {
      toast('Reserva cancelada con excepción. No se ha consumido crédito.');
    } else if (lateWithPass) {
      toast('Reserva cancelada. Se ha aplicado el consumo de crédito.');
    } else if (hasStripeGuarantee && !hasPass && waiveLateCharge) {
      toast('Reserva cancelada con excepción. No se ha realizado ningún cargo.');
    } else if (hasStripeGuarantee && !hasPass && isLate) {
      toast(`Reserva cancelada. Se han cargado ${Number(guarantee.late_cancel_amount || 0).toFixed(2)} € en Stripe Test.`);
    } else if (hasStripeGuarantee && !hasPass) {
      toast('Reserva cancelada. No se ha realizado ningún cargo.');
    } else {
      toast('Reserva cancelada correctamente.');
    }
    window.reopenAdminCalendar?.('today');
  }

  const observer = new MutationObserver(() => install());
  observer.observe(document.body, { childList: true, subtree: true });
  install();
})();
