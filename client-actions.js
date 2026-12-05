(() => {
  'use strict';
  const CUTOFF_HOURS = 6;
  // Stripe sigue cerrado hasta confirmar sk_test_ y superar pruebas de idempotencia.
  // No activar en producción sin revisión de los cobros y recuperación de incidencias.
  const ENABLE_LATE_STRIPE = true; // Solo con Edge Function bloqueada a sk_test_; nunca usar con clave live.
  const lateKeys = new Map();
  const GUARANTEE_URL = 'https://infohipicadellivia-tech.github.io/hipica-llivia-reservas/';
  const WEATHER_NOTE = 'En caso de condiciones meteorológicas adversas, la Hípica podrá autorizar excepcionalmente una cancelación o modificación sin penalización, previa valoración.';
  const CONSENT_URL = 'https://infohipicadellivia-tech.github.io/hipica-llivia-reservas/';
  const labels = {
    accepted: '✅ Firmado digitalmente',
    accepted_paper: '📄 Firmado en papel',
    pending: '🟠 Pendiente de firma',
    identity_required: '⚠️ Participante pendiente de identificar',
    document_not_active: '⚠️ Documento no disponible',
    not_participating: '🚫 No participó'
  };
  const safe = value => esc(String(value ?? ''));
  const hoursUntil = value => (new Date(value).getTime() - Date.now()) / 3600000;
  const canManage = b => ['pending', 'pending_guarantee', 'confirmed'].includes(b.status) && !!b.time_slots?.starts_at && hoursUntil(b.time_slots.starts_at)>0;
  const isLate = b => hoursUntil(b.time_slots.starts_at) <= CUTOFF_HOURS;
  const canLateModify = b => b.status === 'confirmed' && (Boolean(b.pass_id) || ENABLE_LATE_STRIPE);
  const notify = message => typeof toast === 'function' ? toast(message) : alert(message);
  const bookingById = id => state.bookings.find(b => b.id === id);

  if (!document.getElementById('clientBookingActionsStyles')) {
    const css = document.createElement('style');
    css.id = 'clientBookingActionsStyles';
    css.textContent = `
      .client-booking-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
      .client-booking-actions button{width:auto;margin:0;padding:10px 12px}
      .client-booking-actions button:disabled{opacity:.72;cursor:not-allowed}
      .client-booking-actions .late-modify{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;line-height:1.25}
      .client-booking-actions .late-modify small{font-size:10px;font-weight:500;color:#68756f;text-align:center}
      .client-booking-actions .danger{border:0;border-radius:11px;background:#fde1e1;color:#8f1d1d;font-weight:800;cursor:pointer}
      .client-detail-line{margin:9px 0;line-height:1.5}
      .client-consent-person{padding:12px;border:1px solid #e5ede7;border-radius:12px;margin:10px 0}
      .client-consent-person strong{display:block;margin-bottom:5px}
      .client-consent-person button{width:auto;margin:10px 0 0}
      .home-booking-consent-status{margin-top:9px;font-size:13px;line-height:1.5}
      .home-booking-consent-status.pending{color:#8a5b08;font-weight:700}
      .home-booking-consent-status.complete{color:#176b3a;font-weight:700}
    `;
    document.head.appendChild(css);
  }

  function actionButtons(b) {
    if (!canManage(b) || b.status === 'pending_guarantee') return '';
    const canModify = hoursUntil(b.time_slots.starts_at) > CUTOFF_HOURS;
    return `<div class="client-booking-actions">
      ${canModify ? `<button class="secondary" data-client-action="modify" data-id="${safe(b.id)}" type="button">Modificar</button>`
        : canLateModify(b)
          ? `<button class="secondary late-modify" data-client-action="modify" data-id="${safe(b.id)}" type="button"><span>Modificar</span><small>(Penalización por fuera de plazo)</small></button>`
          : '<div class="muted" style="font-size:11px;line-height:1.4">Modificación fuera de plazo: consulta con la Hípica.</div>'}
      <button class="danger" data-client-action="cancel" data-id="${safe(b.id)}" type="button">Cancelar</button>
    </div>`;
  }

  function enhancedBookingCard(b) {
    const slot = b.time_slots || {};
    const service = slot.services || {};
    return `<article class="card">
      <div class="row"><div><h3>${safe(service.name || 'Actividad')}</h3>
      <div class="muted">${slot.starts_at ? `${safe(formatDate(slot.starts_at))} · ${safe(formatHour(slot.starts_at))}` : 'Horario no disponible'}</div></div>
      <span class="status ${safe(b.status)}">${safe(statusLabel[b.status] || b.status)}</span></div>
      <div class="client-booking-actions"><button class="secondary" type="button" data-client-action="detail" data-id="${safe(b.id)}">Ver detalle</button></div>
      ${actionButtons(b)}
      ${guaranteeNotice(b)}
    </article>`;
  }

  bookingCard = enhancedBookingCard;
  renderBookings = function () {
    content.innerHTML = state.bookings.length
      ? state.bookings.map(enhancedBookingCard).join('')
      : '<div class="card muted">Todavía no tienes reservas.</div>';
  };

  content.addEventListener('click', event => {
    const button = event.target.closest('[data-client-action], [data-client-sign], [data-client-guarantee]');
    if (!button || !content.contains(button)) return;
    event.preventDefault();
    if (button.hasAttribute('data-client-guarantee')) return registerGuarantee(button);
    if (button.hasAttribute('data-client-sign')) {
      return signConsent(button);
    }
    const booking = bookingById(button.dataset.id);
    if (!booking) return notify('No se ha encontrado la reserva.');
    if (button.dataset.clientAction === 'detail') return showBookingDetail(booking);
    if (button.dataset.clientAction === 'modify') return startClientReschedule(booking);
    if (button.dataset.clientAction === 'cancel') return cancelClientBooking(booking);
  });

  function guaranteeNotice(b) {
    if (b.status !== 'pending_guarantee') return '';
    return `<section class="notice" style="margin-top:12px;border-left:4px solid #a17a1b">
      <strong>💳 Garantía pendiente</strong>
      <p class="muted">La Hípica ha aceptado tu solicitud. Para confirmarla definitivamente, debes registrar la garantía mediante Stripe. No se realiza ningún cobro al registrarla.</p>
      <button type="button" class="primary" data-client-guarantee="${safe(b.id)}">Registrar garantía</button>
      <p class="muted" style="font-size:12px">${safe(WEATHER_NOTE)}</p>
    </section>`;
  }

  async function registerGuarantee(button) {
    const id = button.dataset.clientGuarantee;
    const booking = bookingById(id);
    if (!booking || booking.status !== 'pending_guarantee') return notify('La reserva ya no está pendiente de garantía.');
    button.disabled = true;
    button.textContent = 'Preparando garantía…';
    try {
      const { data, error } = await db.rpc('client_create_booking_guarantee_link', {
        p_booking_id:id, p_valid_hours:48
      });
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      if (!result?.token) throw new Error('GUARANTEE_TOKEN_NOT_RETURNED');
      window.location.assign(GUARANTEE_URL + '?guarantee=' + encodeURIComponent(result.token));
    } catch (error) {
      console.error('No se pudo preparar la garantía:',error);
      notify('No se pudo abrir la garantía. Contacta con la Hípica.');
      if (button.isConnected) {button.disabled=false;button.textContent='Registrar garantía';}
    }
  }

  async function showBookingDetail(b) {
    const slot = b.time_slots || {};
    const service = slot.services || {};
    content.innerHTML = `<button id="clientDetailBack" class="ghost" type="button">← Mis reservas</button>
      <section class="card">
        <h2>${safe(service.name || 'Actividad')}</h2>
        <div class="client-detail-line"><strong>Estado:</strong> ${safe(statusLabel[b.status] || b.status)}</div>
        <div class="client-detail-line"><strong>Fecha:</strong> ${slot.starts_at ? safe(formatDate(slot.starts_at)) : 'No disponible'}</div>
        <div class="client-detail-line"><strong>Hora:</strong> ${slot.starts_at ? safe(formatHour(slot.starts_at)) : 'No disponible'}</div>
        ${b.duration_minutes ? `<div class="client-detail-line"><strong>Duración:</strong> ${safe(b.duration_minutes)} minutos</div>` : ''}
        ${b.participant_count ? `<div class="client-detail-line"><strong>Participantes:</strong> ${safe(b.participant_count)}</div>` : ''}
        ${b.pass_id && b.credit_cost != null ? `<div class="client-detail-line"><strong>Créditos:</strong> ${safe(b.credit_cost)}</div>` : ''}
        <p class="muted">Las cancelaciones con seis horas o menos de antelación pueden tener penalización según las condiciones de la reserva.</p>
        ${actionButtons(b)}
        ${guaranteeNotice(b)}
      </section>
      ${b.status === 'confirmed' ? '<section class="card"><h3>📄 Consentimientos</h3><div id="clientDetailConsents" aria-live="polite">Consultando participantes…</div></section>' : ''}`;
    document.getElementById('clientDetailBack').onclick = () => setView('bookings');
    if (b.status !== 'confirmed') return;
    const box = document.getElementById('clientDetailConsents');
    try {
      const { data, error } = await db.rpc('get_booking_liability_status', { p_booking_id: b.id });
      if (error) throw error;
      if (!box.isConnected) return;
      const rows = Array.isArray(data) ? data : (data ? [data] : []);
      box.innerHTML = rows.length ? rows.map(item => {
        const pending = item.consent_status === 'pending' && item.booking_participant_id;
        return `<div class="client-consent-person">
          <strong>${safe(item.participant_name || 'Participante')}</strong>
          <div>${safe(labels[item.consent_status] || 'Estado sin comprobar')}</div>
          ${pending ? `<button class="primary" type="button" data-client-sign="${safe(item.booking_participant_id)}" data-booking-id="${safe(b.id)}">✍️ Firmar ahora</button>` : ''}
          ${item.consent_status === 'identity_required' ? '<p class="muted">Solicita a la Hípica que vincule al participante antes de firmar.</p>' : ''}
        </div>`;
      }).join('') : '<p class="muted">No hay participantes disponibles para esta reserva.</p>';
    } catch (error) {
      console.error('Error consultando consentimientos:', error);
      if (box.isConnected) box.innerHTML = '<p class="muted">No se pudieron consultar los consentimientos. Solicita ayuda a la Hípica.</p>';
    }
  }

  async function signConsent(button) {
    const participantId = button.dataset.clientSign;
    const booking = bookingById(button.dataset.bookingId);
    if (!participantId || !booking || booking.status !== 'confirmed') return notify('Esta reserva no permite firmar ahora.');
    button.disabled = true;
    button.textContent = 'Preparando firma…';
    try {
      const { data, error } = await db.rpc('client_create_consent_signing_token', {
        p_booking_participant_id: participantId
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row?.token) throw new Error('TOKEN_NOT_RETURNED');
      // La pantalla de firma existente lee ?consent=TOKEN al cargar la pagina.
      window.location.assign(CONSENT_URL + '?consent=' + encodeURIComponent(row.token));
    } catch (error) {
      console.error('Error generando enlace de consentimiento:', error);
      const message = (error.message || '').toUpperCase();
      if (message.includes('CONSENT_ALREADY_ACCEPTED')) notify('Este consentimiento ya está firmado. Actualiza la reserva.');
      else if (message.includes('PARTICIPANT_IDENTITY_REQUIRED') || message.includes('PARTICIPANT_NOT_AUTHORIZED')) notify('El participante debe estar correctamente vinculado. Contacta con la Hípica.');
      else if (message.includes('BOOKING_NOT_FOUND_OR_NOT_CONFIRMED')) notify('Solo puedes firmar participantes de tus reservas confirmadas.');
      else if (message.includes('ACTIVE_LIABILITY_DOCUMENT_NOT_FOUND')) notify('No hay un documento de consentimiento activo.');
      else notify('No se pudo preparar la firma. Inténtalo de nuevo.');
      if (button.isConnected) { button.disabled = false; button.textContent = '✍️ Firmar ahora'; }
    }
  }

  async function cancelClientBooking(b) {
    const late = hoursUntil(b.time_slots.starts_at) <= CUTOFF_HOURS;
    let message = '¿Quieres cancelar esta reserva?';
    if (late && b.status === 'confirmed') message = 'Estás fuera de plazo. La cancelación puede tener penalización según tu bono o garantía. ¿Quieres continuar?';
    else if (late && b.status === 'pending') message = 'La solicitud está pendiente. Puedes cancelarla sin consumir créditos. ¿Continuar?';
    if (!confirm(message)) return;
    const { error } = await db.rpc('cancel_booking', { p_booking_id: b.id, p_reason: 'Cancelada por el cliente' });
    if (error) { console.error(error); return notify(friendlyError(error)); }
    await loadBase();
    notify('Reserva cancelada.');
    setView('bookings');
  }

  async function startClientReschedule(b) {
    if (hoursUntil(b.time_slots.starts_at) <= 0) return notify('La actividad ya ha comenzado.');
    if (isLate(b) && !canLateModify(b)) return notify('Esta modificación requiere intervención de la Hípica.');
    const slotInfo = await db.from('time_slots').select('service_id').eq('id', b.time_slot_id).single();
    if (slotInfo.error) return notify('No se pudo identificar la actividad.');
    const availability = await db.from('slot_availability').select('*')
      .eq('service_id', slotInfo.data.service_id).eq('status', 'open')
      .gt('starts_at', new Date().toISOString()).gt('available_places', 0)
      .neq('time_slot_id', b.time_slot_id).order('starts_at');
    if (availability.error) { console.error(availability.error); return notify('No se pudo cargar la disponibilidad.'); }
    if (!availability.data?.length) return notify('No hay otros horarios disponibles para esta actividad.');
    showRescheduleChoices(b, availability.data);
  }

  function showRescheduleChoices(b, slots) {
    content.innerHTML = `<button id="backBookings" class="ghost" type="button">← Volver</button>
      <h2>Modificar reserva</h2>
      <div class="notice">Elige un nuevo horario. La reserva volverá a quedar pendiente de confirmación.</div>
      ${slots.map(slot => `<button class="service-card" data-new-slot="${safe(slot.time_slot_id)}" type="button">
        <h3>${safe(formatDate(slot.starts_at))} · ${safe(formatHour(slot.starts_at))}</h3>
        <div class="muted">${safe(slot.available_places)} plaza(s) disponible(s)</div>
      </button>`).join('')}`;
    document.getElementById('backBookings').onclick = () => setView('bookings');
    content.querySelectorAll('[data-new-slot]').forEach(button => {
      button.onclick = () => submitClientReschedule(b, button.dataset.newSlot, slots);
    });
  }

  async function submitClientReschedule(b, newSlotId, slots) {
    const target = slots.find(s => s.time_slot_id === newSlotId);
    if (!target) return;
    if (isLate(b)) return submitLateReschedule(b, newSlotId, target);
    if (!confirm(`¿Cambiar la reserva a ${formatDate(target.starts_at)} a las ${formatHour(target.starts_at)}? Volverá a quedar pendiente de confirmación.`)) return;
    const { error } = await db.rpc('reschedule_booking', {
      p_booking_id: b.id, p_new_time_slot_id: newSlotId, p_admin_notes: null
    });
    if (error) {
      console.error(error);
      const text = (error.message || '').toUpperCase();
      if (text.includes('RESCHEDULE_CUTOFF_REACHED')) return notify('Ya no se puede modificar: faltan seis horas o menos.');
      if (text.includes('SLOT_FULL')) return notify('El nuevo horario acaba de quedarse sin plazas.');
      if (text.includes('SLOT_NOT_AVAILABLE')) return notify('El nuevo horario ya no está disponible.');
      return notify('No se pudo modificar la reserva.');
    }
    await loadBase();
    notify('Reserva modificada. Está pendiente de nueva confirmación.');
    setView('bookings');
  }
  async function submitLateReschedule(b, newSlotId, target) {
    if (!canLateModify(b) || !isLate(b) || hoursUntil(b.time_slots.starts_at)<=0) {
      return notify('Esta modificación fuera de plazo no está disponible.');
    }
    const { data, error } = await db.rpc('quote_late_booking_reschedule', {
      p_booking_id: b.id, p_new_time_slot_id: newSlotId
    });
    if (error) {
      console.error('Error cotizando modificación:', error);
      return notify('No se pudo calcular la penalización. La reserva no ha cambiado.');
    }
    const quote = Array.isArray(data) ? data[0] : data;
    if (!quote?.is_late) return notify('Ha cambiado el plazo de la reserva. Actualiza e inténtalo de nuevo.');
    const isPass = quote.penalty_method === 'pass';
    const isStripe = quote.penalty_method === 'stripe';
    if (!isPass && !isStripe) return notify('No se puede aplicar la penalización a esta reserva.');
    if (isStripe && !ENABLE_LATE_STRIPE) {
      return notify('La modificación con tarjeta todavía requiere validación. Contacta con la Hípica.');
    }
    const penalty = isPass
      ? `${Number(quote.penalty_credits).toLocaleString('es-ES')} crédito(s) del bono`
      : `${Number(quote.penalty_amount).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})} €`;
    if (!Number.isFinite(isPass ? Number(quote.penalty_credits) : Number(quote.penalty_amount)) ||
        (isPass ? Number(quote.penalty_credits) : Number(quote.penalty_amount)) <= 0) {
      return notify('No se ha podido determinar una penalización válida.');
    }
    if (!confirm(`MODIFICACIÓN FUERA DE PLAZO\n\nNuevo horario: ${formatDate(target.starts_at)} · ${formatHour(target.starts_at)}\n\nPenalización: ${penalty}.\n\n¿Aceptas expresamente esta penalización y solicitas el cambio? La reserva quedará pendiente de confirmación.`)) return;
    const actionButton = [...content.querySelectorAll('[data-new-slot]')]
      .find(el => el.dataset.newSlot === newSlotId);
    if (actionButton) { actionButton.disabled=true; actionButton.textContent='Procesando…'; }
    const key = `${b.id}:${b.time_slot_id}:${newSlotId}`;
    if (!lateKeys.has(key)) {
      const stored = sessionStorage.getItem('hipica_late_reschedule_' + key);
      lateKeys.set(key, stored || crypto.randomUUID());
      sessionStorage.setItem('hipica_late_reschedule_' + key, lateKeys.get(key));
    }
    try {
      if (isPass) {
        const operationKey = `late_reschedule_${lateKeys.get(key).replaceAll('-','')}`;
        const result = await db.rpc('execute_late_reschedule_with_pass', {
          p_booking_id:b.id, p_new_time_slot_id:newSlotId,
          p_idempotency_key:operationKey, p_confirm_penalty:true
        });
        if (result.error) throw result.error;
      } else {
        // La activación exige validar primero la clave Stripe y la recuperación de errores.
        const result = await db.functions.invoke('late-reschedule-stripe', {
          body: {booking_id:b.id,new_time_slot_id:newSlotId,
            request_id:lateKeys.get(key),consent_accepted:true}
        });
        if (result.error || result.data?.success !== true) {
          const e = new Error(result.data?.error || result.error?.message || 'STRIPE_REQUIRES_REVIEW');
          if (result.data?.no_retry_charge) e.code='STRIPE_REQUIRES_REVIEW';
          throw e;
        }
      }
      lateKeys.delete(key);
      sessionStorage.removeItem('hipica_late_reschedule_' + key);
      await loadBase();
      notify('Modificación solicitada. La penalización se ha registrado y queda pendiente de confirmación.');
      setView('bookings');
    } catch (err) {
      console.error('Modificación tardía:',err);
      const message = String(err?.message || '');
      if (message.includes('INSUFFICIENT_CREDITS')) notify('El bono no tiene créditos suficientes. No se ha modificado la reserva.');
      else if (message.includes('SLOT_FULL') || message.includes('SLOT_NOT_AVAILABLE') || message.includes('TIME_OVERLAP'))
        notify('La nueva franja ya no está disponible. No se ha modificado la reserva.');
      else if (isStripe) notify('No repitas la operación: comprueba con la Hípica si se ha registrado un cargo.');
      else notify('No se ha podido completar la modificación. No vuelvas a intentarlo sin comprobar el estado.');
    } finally {
      if (actionButton?.isConnected) { actionButton.disabled=false; actionButton.textContent=`${formatDate(target.starts_at)} · ${formatHour(target.starts_at)}`; }
    }
  }

  // Mejoras de Inicio sin sustituir app.js ni duplicar la pantalla de detalle.
  const originalRenderHome = renderHome;
  let homeRenderId = 0;

  function openBookingFromHome(id) {
    setView('bookings');
    const detailButton = [...content.querySelectorAll('[data-client-action="detail"]')]
      .find(button => button.dataset.id === id);
    if (detailButton) detailButton.click();
    else notify('No se pudo abrir el detalle de la reserva.');
  }

  async function showHomeConsentStatus(booking, target, renderId) {
    try {
      const { data, error } = await db.rpc('get_booking_liability_status', {
        p_booking_id: booking.id
      });
      if (error) throw error;
      if (renderId !== homeRenderId || state.view !== 'home' || !target.isConnected) return;
      const rows = Array.isArray(data) ? data : (data ? [data] : []);
      if (!rows.length) {
        target.textContent = 'Consentimientos: sin información de participantes.';
        return;
      }
      const effective = rows.filter(item => item.consent_status !== 'not_participating');
      const covered = effective.filter(item => ['accepted', 'accepted_paper'].includes(item.consent_status)).length;
      const pending = effective.length - covered;
      if (!pending) {
        target.textContent = effective.length ? '✅ Consentimientos completos' : 'Sin participantes efectivos pendientes';
        target.classList.add('complete');
        return;
      }
      target.textContent = `🟠 Consentimientos pendientes: ${pending} de ${effective.length}`;
      target.classList.add('pending');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = '✍️ Firmar pendientes';
      button.style.marginTop = '8px';
      button.addEventListener('click', () => openBookingFromHome(booking.id));
      target.appendChild(document.createElement('br'));
      target.appendChild(button);
    } catch (error) {
      console.error('No se pudo consultar consentimientos en Inicio:', error);
      if (renderId === homeRenderId && target.isConnected) {
        target.textContent = 'No se pudo comprobar el estado de los consentimientos.';
      }
    }
  }

  renderHome = function () {
    const renderId = ++homeRenderId;
    originalRenderHome();
    const upcoming = [...state.bookings]
      .filter(b => ['pending', 'pending_guarantee', 'confirmed'].includes(b.status) &&
        b.time_slots?.starts_at && new Date(b.time_slots.starts_at).getTime() > Date.now())
      .sort((a, b) => new Date(a.time_slots.starts_at) - new Date(b.time_slots.starts_at))
      .slice(0, 3);
    const cards = [...content.querySelectorAll('.home-booking')];
    cards.forEach((card, index) => {
      const booking = upcoming[index];
      if (!booking) return;
      const actions = document.createElement('div');
      actions.className = 'client-booking-actions';
      const detailButton = document.createElement('button');
      detailButton.type = 'button';
      detailButton.className = 'secondary';
      detailButton.textContent = 'Ver detalle';
      detailButton.addEventListener('click', () => openBookingFromHome(booking.id));
      actions.appendChild(detailButton);
      card.appendChild(actions);
      if (booking.status === 'pending_guarantee') {
        const box = document.createElement('div');
        box.innerHTML = guaranteeNotice(booking);
        card.appendChild(box);
      }
      if (booking.status === 'confirmed') {
        const status = document.createElement('div');
        status.className = 'home-booking-consent-status';
        status.textContent = 'Consultando consentimientos…';
        card.appendChild(status);
        showHomeConsentStatus(booking, status, renderId);
      }
    });
  };
})();
