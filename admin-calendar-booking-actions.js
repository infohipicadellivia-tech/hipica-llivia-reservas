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

  /* MODIFICACIONES ADMINISTRATIVAS: cada operación usa su RPC validada.
   * Solo reservas futuras confirmadas, sin bono ni garantía Stripe.
   */
  const madridParts = date => Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(date).map(part => [part.type, part.value])
  );

  function madridLocalToIso(dateText, timeText) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText) || !/^\d{2}:\d{2}$/.test(timeText)) return null;
    const [y, m, d] = dateText.split('-').map(Number);
    const [hh, mm] = timeText.split(':').map(Number);
    if (y < 2020 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31 || hh > 23 || mm > 59) return null;
    const naive = Date.UTC(y, m - 1, d, hh, mm);
    const valid = new Date(naive);
    if (valid.getUTCFullYear() !== y || valid.getUTCMonth() !== m - 1 || valid.getUTCDate() !== d) return null;
    // Madrid uses UTC+1 in winter and UTC+2 in summer.
    // Reject ambiguous or nonexistent DST local times instead of guessing.
    const candidates = [naive - 3600000, naive - 7200000].filter(ms => {
      const parts = madridParts(new Date(ms));
      return parts.year === dateText.slice(0, 4) && parts.month === dateText.slice(5, 7) &&
        parts.day === dateText.slice(8, 10) && parts.hour === timeText.slice(0, 2) &&
        parts.minute === timeText.slice(3, 5);
    });
    return candidates.length === 1 ? new Date(candidates[0]).toISOString() : null;
  }

  function errorText(error) {
    const message = String(error?.message || error || '');
    if (/ECONOMIC_MODIFICATION_NOT_SUPPORTED/.test(message)) return 'La reserva tiene bono o garantía Stripe y aún no admite esta modificación.';
    if (/CAPACITY_NOT_ALLOWED|SLOT_FULL|PRIVATE_|PONYCLUB_/.test(message)) return 'El cambio incumple el aforo o las condiciones de la actividad.';
    if (/PARTICIPANT_NOT_FOUND_OR_FORBIDDEN|DUPLICATE_PARTICIPANT/.test(message)) return 'El participante no pertenece al cliente o ya figura en la reserva.';
    if (/AGE_NOT_ALLOWED|MINOR_AGE_REQUIRED/.test(message)) return 'Comprueba la edad del participante.';
    if (/TIME_OVERLAP|SLOT_NOT_AVAILABLE|SLOT_CLOSED|OUTSIDE_OPENING_HOURS/.test(message)) return 'La nueva fecha no está disponible.';
    if (/PAST_BOOKING_NOT_MODIFIABLE|NEW_DATE_MUST_BE_FUTURE/.test(message)) return 'La reserva o la nueva fecha ya han pasado.';
    if (/CANNOT_REMOVE_LAST_PARTICIPANT/.test(message)) return 'No puedes retirar al último participante.';
    if (/FORBIDDEN/.test(message)) return 'No tienes permisos para realizar esta operación.';
    return 'No se pudo guardar el cambio. Revisa los datos e inténtalo de nuevo.';
  }

  async function loadModificationContext(bookingId) {
    const [scheduleResult, bookingResult, guaranteeResult] = await Promise.all([
      db.from('booking_schedule').select('*').eq('booking_id', bookingId).single(),
      db.from('bookings').select('id,status,pass_id,credit_cost').eq('id', bookingId).single(),
      db.rpc('admin_get_booking_payment_guarantee', { p_booking_id: bookingId })
    ]);
    if (scheduleResult.error || bookingResult.error || guaranteeResult.error) {
      console.error('Error comprobando reserva:', scheduleResult.error, bookingResult.error, guaranteeResult.error);
      throw new Error('BOOKING_LOAD_FAILED');
    }
    const booking = bookingResult.data;
    const schedule = scheduleResult.data;
    const guarantee = Array.isArray(guaranteeResult.data) ? guaranteeResult.data[0] : guaranteeResult.data;
    const hasEconomicDependency = booking.pass_id != null || Number(booking.credit_cost || 0) !== 0 || Boolean(guarantee?.id);
    return { booking, schedule, canModify: booking.status === 'confirmed' && !hasEconomicDependency && new Date(schedule.starts_at).getTime() > Date.now() };
  }

  function backToDetail(bookingId) {
    if (typeof window.openCalendarBookingDetail === 'function') window.openCalendarBookingDetail(bookingId);
    else window.reopenAdminCalendar?.('today');
  }

  function modifyShell(bookingId, title, body) {
    content.innerHTML = `
      <button id="modifyBookingBack" class="ghost" type="button">← Volver al detalle</button>
      <h2>${safe(title)}</h2>
      ${body}`;
    document.getElementById('modifyBookingBack').onclick = () => backToDetail(bookingId);
  }

  async function saveModification(button, operation, successMessage, bookingId) {
    if (!confirm('¿Confirmas esta modificación? Se guardará en la reserva y en su historial.')) return;
    button.disabled = true;
    const label = button.textContent;
    button.textContent = 'Guardando…';
    try {
      // Revalidate before submitting; SQL RPC independently enforces all rules.
      const context = await loadModificationContext(bookingId);
      if (!context.canModify) throw new Error('ECONOMIC_MODIFICATION_NOT_SUPPORTED');
      const { error } = await operation();
      if (error) throw error;
      toast(successMessage);
      backToDetail(bookingId);
    } catch (error) {
      console.error('Error modificando reserva:', error);
      toast(errorText(error));
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = label;
      }
    }
  }

  async function openReschedule(bookingId) {
    if (!isStaff()) return toast('No tienes permisos.');
    let context;
    try { context = await loadModificationContext(bookingId); }
    catch (error) { console.error(error); return toast('No se pudo comprobar la reserva.'); }
    const { booking, schedule, canModify } = context;
    modifyShell(bookingId, 'Modificar reserva', `
      <section class="card">
        <h3>${safe(schedule.service_name || 'Actividad')}</h3>
        <p>Cliente: <strong>${safe(schedule.client_name || 'No informado')}</strong></p>
        <p class="muted">Selecciona qué deseas modificar.</p>
      </section>
      ${!canModify ? `
        <section class="card">
          <p class="error">Esta reserva no admite modificaciones con el circuito actual.</p>
          <p class="muted">Solo reservas futuras confirmadas sin bono ni garantía Stripe.</p>
        </section>` : `
        <section class="card">
          <h3>¿Qué quieres modificar?</h3>
          <div class="calendar-modify-options">
            <button id="modifyBookingDate" class="secondary" type="button">📅 Cambiar fecha y hora</button>
            <button id="modifyBookingAdd" class="secondary" type="button">➕ Añadir participante</button>
            <button id="modifyBookingRemove" class="secondary" type="button">➖ Retirar participante</button>
          </div>
        </section>`}`);
    if (!canModify) return;
    document.getElementById('modifyBookingDate').onclick = () => openModifyDate(bookingId, schedule);
    document.getElementById('modifyBookingAdd').onclick = () => openModifyAdd(bookingId);
    document.getElementById('modifyBookingRemove').onclick = () => openModifyRemove(bookingId);
  }

  async function openModifyRemove(bookingId) {
    const { data: participants, error } = await db.from('booking_participants')
      .select('id,full_name').eq('booking_id', bookingId).is('removed_at', null).order('created_at');
    if (error) { console.error(error); return toast('No se pudieron cargar los participantes.'); }
    const list = participants || [];
    modifyShell(bookingId, 'Retirar participante', `
      <section class="card">
        <p class="muted">La retirada conserva el historial y revoca enlaces de firma pendientes de este participante.</p>
        <label for="removeParticipantId">Participante</label>
        <select id="removeParticipantId" ${list.length <= 1 ? 'disabled' : ''}>
          <option value="">Selecciona un participante</option>
          ${list.map(p => `<option value="${safe(p.id)}">${safe(p.full_name || 'Participante')}</option>`).join('')}
        </select>
        <label for="removeParticipantReason">Motivo de la retirada</label>
        <textarea id="removeParticipantReason" rows="3" maxlength="500" required></textarea>
        <button id="confirmRemoveParticipant" class="primary" type="button" ${list.length <= 1 ? 'disabled' : ''}>Guardar retirada</button>
        ${list.length <= 1 ? '<p class="muted">No se puede retirar al último participante.</p>' : ''}
      </section>`);
    if (list.length <= 1) return;
    document.getElementById('confirmRemoveParticipant').onclick = async event => {
      const participantId = document.getElementById('removeParticipantId').value;
      const reason = document.getElementById('removeParticipantReason').value.trim();
      if (!list.some(p => p.id === participantId)) return toast('Selecciona un participante válido.');
      if (!reason) return toast('Indica el motivo de la retirada.');
      const name = list.find(p => p.id === participantId).full_name;
      if (!confirm(`Vas a retirar a ${name} de esta reserva. ¿Quieres continuar?`)) return;
      await saveModification(event.currentTarget,
        () => db.rpc('admin_modify_booking_v2', { p_booking_id: bookingId, p_remove_participant_id: participantId, p_reason: reason }),
        'Participante retirado correctamente.', bookingId);
    };
  }

  async function openModifyAdd(bookingId) {
    modifyShell(bookingId, 'Añadir participante', `
      <section class="card">
        <p class="muted">Introduce los datos del participante. En Poni Club se requiere una identidad habitual vinculada al cliente.</p>
        <label for="addParticipantName">Nombre completo</label>
        <input id="addParticipantName" type="text" maxlength="150" autocomplete="off" required>
        <label for="addParticipantIdentity">ID de participante habitual (opcional salvo Poni Club)</label>
        <input id="addParticipantIdentity" type="text" placeholder="UUID, si ya está registrado" autocomplete="off">
        <label for="addParticipantLevel">Nivel de equitación</label>
        <select id="addParticipantLevel">
          <option value="none">Sin experiencia</option>
          <option value="beginner">Iniciación</option>
          <option value="intermediate">Intermedio</option>
          <option value="advanced">Avanzado</option>
        </select>
        <label><input id="addParticipantMinor" type="checkbox"> Es menor</label>
        <label for="addParticipantAge">Edad (obligatoria para menores)</label>
        <input id="addParticipantAge" type="number" min="0" max="120" step="1">
        <label for="addParticipantNotes">Observaciones (opcional)</label>
        <textarea id="addParticipantNotes" rows="2" maxlength="500"></textarea>
        <label for="addParticipantReason">Motivo de la modificación</label>
        <textarea id="addParticipantReason" rows="2" maxlength="500" required></textarea>
        <button id="confirmAddParticipant" class="primary" type="button">Guardar participante</button>
      </section>`);
    document.getElementById('confirmAddParticipant').onclick = async event => {
      const name = document.getElementById('addParticipantName').value.trim();
      const identity = document.getElementById('addParticipantIdentity').value.trim();
      const minor = document.getElementById('addParticipantMinor').checked;
      const ageText = document.getElementById('addParticipantAge').value.trim();
      const age = ageText === '' ? null : Number(ageText);
      const reason = document.getElementById('addParticipantReason').value.trim();
      if (!name || !reason) return toast('Indica nombre y motivo del cambio.');
      if (identity && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identity)) return toast('El identificador habitual no es un UUID válido.');
      if (minor && age === null) return toast('Indica la edad del menor.');
      if (age !== null && (!Number.isInteger(age) || age < 0 || age > 120)) return toast('Indica una edad válida.');
      const participant = {
        full_name: name, customer_participant_id: identity || null,
        is_minor: minor, age, rider_level: document.getElementById('addParticipantLevel').value,
        notes: document.getElementById('addParticipantNotes').value.trim() || null
      };
      await saveModification(event.currentTarget,
        () => db.rpc('admin_add_booking_participant_v1', { p_booking_id: bookingId, p_participant: participant, p_reason: reason }),
        'Participante añadido correctamente.', bookingId);
    };
  }

  async function openModifyDate(bookingId, schedule) {
    const current = madridParts(new Date(schedule.starts_at));
    const currentDate = `${current.year}-${current.month}-${current.day}`;
    const currentTime = `${current.hour}:${current.minute}`;
    modifyShell(bookingId, 'Cambiar fecha y hora', `
      <section class="card">
        <p>Horario actual: <strong>${safe(currentDate)} · ${safe(currentTime)}</strong> (Llívia)</p>
        <label for="modifyDateValue">Nueva fecha</label>
        <input id="modifyDateValue" type="date" value="${safe(currentDate)}" required>
        <label for="modifyTimeValue">Nueva hora (Europe/Madrid)</label>
        <input id="modifyTimeValue" type="time" value="${safe(currentTime)}" step="60" required>
        <label for="modifyDateReason">Motivo del cambio</label>
        <textarea id="modifyDateReason" rows="3" maxlength="500" required></textarea>
        <button id="confirmModifyDate" class="primary" type="button">Guardar nueva fecha</button>
      </section>`);
    document.getElementById('confirmModifyDate').onclick = async event => {
      const date = document.getElementById('modifyDateValue').value;
      const time = document.getElementById('modifyTimeValue').value;
      const reason = document.getElementById('modifyDateReason').value.trim();
      const iso = madridLocalToIso(date, time);
      if (!iso) return toast('Fecha u hora inválida o ambigua por el cambio de horario.');
      if (Date.parse(iso) <= Date.now()) return toast('Selecciona una fecha futura.');
      if (iso === new Date(schedule.starts_at).toISOString()) return toast('Selecciona un horario diferente.');
      if (!reason) return toast('Indica el motivo del cambio.');
      await saveModification(event.currentTarget,
        () => db.rpc('admin_reschedule_booking_v2', { p_booking_id: bookingId, p_new_start_at: iso, p_reason: reason }),
        'Reserva reprogramada. Google Calendar se sincronizará automáticamente.', bookingId);
    };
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
