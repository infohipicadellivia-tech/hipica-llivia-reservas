(() => {
  'use strict';
  const CUTOFF_HOURS = 6;
  const consentLabels = {
    accepted: '✅ Firmado digitalmente',
    accepted_paper: '📄 Firmado en papel',
    pending: '🟠 Pendiente de firma',
    identity_required: '⚠️ Participante pendiente de identificar',
    document_not_active: '⚠️ Documento no disponible',
    not_participating: '🚫 No participó'
  };
  const safe = value => esc(String(value ?? ''));
  const canManageBooking = b => ['pending', 'confirmed'].includes(b.status) && !!b.time_slots?.starts_at;
  const hoursUntil = startsAt => (new Date(startsAt).getTime() - Date.now()) / 3600000;
  const notify = message => typeof toast === 'function' ? toast(message) : alert(message);
  const bookingById = id => state.bookings.find(b => b.id === id);

  const css = document.createElement('style');
  css.id = 'clientBookingActionsStyles';
  css.textContent = `
    .client-booking-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
    .client-booking-actions button{width:auto;margin:0;padding:10px 12px}
    .client-booking-actions button:disabled{opacity:.55;cursor:not-allowed}
    .client-booking-actions .danger{border:0;border-radius:11px;background:#fde1e1;color:#8f1d1d;font-weight:800;cursor:pointer}
    .client-detail-line{margin:9px 0;line-height:1.5}
    .client-consent-person{padding:12px;border:1px solid #e5ede7;border-radius:12px;margin:10px 0}
    .client-consent-person strong{display:block;margin-bottom:5px}
  `;
  if (!document.getElementById(css.id)) document.head.appendChild(css);

  function actionButtons(b) {
    if (!canManageBooking(b)) return '';
    const canModify = hoursUntil(b.time_slots.starts_at) > CUTOFF_HOURS;
    return `<div class="client-booking-actions">
      ${canModify
        ? `<button class="secondary" data-client-action="modify" data-id="${safe(b.id)}" type="button">Modificar</button>`
        : `<button class="secondary" type="button" disabled title="Faltan 6 horas o menos">Modificar · fuera de plazo</button>`}
      <button class="danger" data-client-action="cancel" data-id="${safe(b.id)}" type="button">Cancelar</button>
    </div>`;
  }

  function enhancedBookingCard(b) {
    const slot = b.time_slots || {};
    const sv = slot.services || {};
    const late = canManageBooking(b) && hoursUntil(slot.starts_at) <= CUTOFF_HOURS;
    return `<article class="card">
      <div class="row"><div>
        <h3>${safe(sv.name || 'Actividad')}</h3>
        <div class="muted">${slot.starts_at ? `${safe(formatDate(slot.starts_at))} · ${safe(formatHour(slot.starts_at))}` : 'Horario no disponible'}</div>
      </div><span class="status ${safe(b.status)}">${safe(statusLabel[b.status] || b.status)}</span></div>
      ${late ? `<div class="notice">Faltan 6 horas o menos. La reserva ya no se puede modificar.${b.status === 'confirmed' ? ' La cancelación puede tener penalización según las condiciones de tu reserva.' : ''}</div>` : ''}
      <div class="client-booking-actions"><button class="secondary" data-client-action="detail" data-id="${safe(b.id)}" type="button">Ver detalle</button></div>
      ${actionButtons(b)}
    </article>`;
  }

  bookingCard = enhancedBookingCard;
  renderBookings = function () {
    content.innerHTML = state.bookings.length
      ? state.bookings.map(enhancedBookingCard).join('')
      : '<div class="card muted">Todavía no tienes reservas.</div>';
  };

  content.addEventListener('click', event => {
    const button = event.target.closest('[data-client-action]');
    if (!button || !content.contains(button)) return;
    event.preventDefault();
    const b = bookingById(button.dataset.id);
    if (!b) return notify('No se ha encontrado la reserva.');
    if (button.dataset.clientAction === 'detail') return showBookingDetail(b);
    if (button.dataset.clientAction === 'modify') return startClientReschedule(b);
    if (button.dataset.clientAction === 'cancel') return cancelClientBooking(b);
  });

  async function showBookingDetail(b) {
    const slot = b.time_slots || {};
    const sv = slot.services || {};
    content.innerHTML = `<button id="clientDetailBack" class="ghost" type="button">← Mis reservas</button>
      <section class="card">
        <h2>${safe(sv.name || 'Actividad')}</h2>
        <div class="client-detail-line"><strong>Estado:</strong> ${safe(statusLabel[b.status] || b.status)}</div>
        <div class="client-detail-line"><strong>Fecha:</strong> ${slot.starts_at ? safe(formatDate(slot.starts_at)) : 'No disponible'}</div>
        <div class="client-detail-line"><strong>Hora:</strong> ${slot.starts_at ? safe(formatHour(slot.starts_at)) : 'No disponible'}</div>
        ${b.duration_minutes ? `<div class="client-detail-line"><strong>Duración:</strong> ${safe(b.duration_minutes)} minutos</div>` : ''}
        ${b.participant_count ? `<div class="client-detail-line"><strong>Participantes:</strong> ${safe(b.participant_count)}</div>` : ''}
        ${b.credit_cost != null && b.pass_id ? `<div class="client-detail-line"><strong>Créditos:</strong> ${safe(b.credit_cost)}</div>` : ''}
        <p class="muted">Las cancelaciones con 6 horas o menos de antelación pueden tener penalización según las condiciones aceptadas.</p>
        ${actionButtons(b)}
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
      box.innerHTML = rows.length ? rows.map(item => `<div class="client-consent-person">
        <strong>${safe(item.participant_name || 'Participante')}</strong>
        <div>${safe(consentLabels[item.consent_status] || 'Estado sin comprobar')}</div>
        ${item.consent_status === 'pending' ? '<p class="muted">Para firmar, utiliza el enlace individual facilitado por la Hípica. Si no lo tienes, solicítalo al personal.</p>' : ''}
      </div>`).join('') : '<p class="muted">No hay participantes disponibles para esta reserva. Consulta con la Hípica.</p>';
    } catch (error) {
      console.error('No se pudo consultar consentimientos:', error);
      if (box.isConnected) box.innerHTML = '<p class="muted">No se pudieron consultar los consentimientos. Solicita ayuda a la Hípica.</p>';
    }
  }

  async function cancelClientBooking(b) {
    const late = hoursUntil(b.time_slots.starts_at) <= CUTOFF_HOURS;
    let message = '¿Quieres cancelar esta reserva?';
    if (late && b.status === 'confirmed') message = 'Estás fuera de plazo. La cancelación puede tener penalización según tu bono o garantía de pago. ¿Quieres continuar?';
    else if (late && b.status === 'pending') message = 'La solicitud está pendiente. Puedes cancelarla sin consumir créditos. ¿Continuar?';
    if (!confirm(message)) return;
    const { error } = await db.rpc('cancel_booking', { p_booking_id: b.id, p_reason: 'Cancelada por el cliente' });
    if (error) { console.error(error); return notify(friendlyError(error)); }
    await loadBase();
    notify('Reserva cancelada.');
    setView('bookings');
  }

  async function startClientReschedule(b) {
    if (hoursUntil(b.time_slots.starts_at) <= CUTOFF_HOURS) return notify('No se puede modificar cuando faltan 6 horas o menos.');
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
    if (!confirm(`¿Cambiar la reserva a ${formatDate(target.starts_at)} a las ${formatHour(target.starts_at)}? Volverá a quedar pendiente de confirmación.`)) return;
    const { error } = await db.rpc('reschedule_booking', {
      p_booking_id: b.id, p_new_time_slot_id: newSlotId, p_admin_notes: null
    });
    if (error) {
      console.error(error);
      const text = (error.message || '').toUpperCase();
      if (text.includes('RESCHEDULE_CUTOFF_REACHED')) return notify('Ya no se puede modificar: faltan 6 horas o menos.');
      if (text.includes('SLOT_FULL')) return notify('El nuevo horario acaba de quedarse sin plazas.');
      if (text.includes('SLOT_NOT_AVAILABLE')) return notify('El nuevo horario ya no está disponible.');
      return notify('No se pudo modificar la reserva.');
    }
    await loadBase();
    notify('Reserva modificada. Está pendiente de nueva confirmación.');
    setView('bookings');
  }
})();
