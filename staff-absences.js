(() => {
  'use strict';

  const TYPES = {
    vacation: '🏖️ Vacaciones',
    sick_leave: '🤒 Baja médica',
    medical: '🩺 Visita médica',
    personal: '👤 Permiso personal',
    other: '📋 Otros permisos',
    rest_change: '🔄 Cambio de descanso'
  };

  const STATUSES = {
    pending: '🟠 Pendiente',
    approved: '🟢 Aprobada',
    rejected: '🔴 Rechazada',
    cancelled: '⚪ Cancelada'
  };

  const esc = value => String(value ?? '').replace(
    /[&<>"']/g,
    c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c])
  );

  function dateLabel(value) {
    if (!value) return '';
    const [y, m, d] = value.split('-');
    return `${d}/${m}/${y}`;
  }

  let requests = [];
  let busy = false;

  async function openAbsences() {
   if (
  !state?.profile ||
  state.profile.active !== true ||
  !['staff', 'admin'].includes(state.profile.role)
) return;

    content.innerHTML = `
      <button id="absenceBack" class="ghost" type="button">
        ← Volver a Gestión
      </button>

      <section class="hero">
        <h2>🏖️ Mis ausencias</h2>
        <p>Solicita vacaciones, visitas médicas y permisos.</p>
      </section>

      <section class="card">
        <h3>➕ Solicitar ausencia</h3>

        <form id="staffAbsenceForm">
          <label>
            Tipo de ausencia
            <select name="type" required>
              ${Object.entries(TYPES).map(([key, label]) =>
                `<option value="${key}">${label}</option>`
              ).join('')}
            </select>
          </label>

          <label>
            Fecha de inicio
            <input type="date" name="starts_on" required>
          </label>

          <label>
            Fecha de finalización
            <input type="date" name="ends_on" required>
          </label>

          <div id="absenceHours" hidden>
            <label>
              Desde
              <input type="time" name="start_time">
            </label>

            <label>
              Hasta
              <input type="time" name="end_time">
            </label>
          </div>

          <label>
            Observaciones (opcional)
            <textarea name="notes" rows="3"></textarea>
          </label>

          <button class="primary" type="submit">
            Enviar solicitud
          </button>
        </form>
      </section>

      <section class="card">
        <h3>📋 Mis solicitudes</h3>
        <div id="absenceList">Cargando…</div>
      </section>
    `;

    document.getElementById('absenceBack').onclick = () => {
      setView('admin');
    };

    const form = document.getElementById('staffAbsenceForm');
    const typeInput = form.elements.type;
    const hoursBox = document.getElementById('absenceHours');

    function updateHours() {
      const type = typeInput.value;
      const hourly = ['medical', 'personal', 'other'].includes(type);

      hoursBox.hidden = !hourly;

      if (type === 'medical') {
        form.elements.start_time.required = true;
        form.elements.end_time.required = true;
      } else {
        form.elements.start_time.required = false;
        form.elements.end_time.required = false;
      }

      if (!hourly) {
        form.elements.start_time.value = '';
        form.elements.end_time.value = '';
      }
    }

    typeInput.addEventListener('change', updateHours);
    updateHours();

    form.addEventListener('submit', submitAbsence);

    await loadRequests();
  }

  async function loadRequests() {
    const list = document.getElementById('absenceList');
    if (!list) return;

    const { data, error } = await db.rpc(
      'staff_get_my_absence_requests'
    );

    if (error) {
      console.error(error);
      list.textContent = 'No se pudieron cargar las solicitudes.';
      return;
    }

    requests = data || [];

    list.innerHTML = requests.length
      ? requests.map(item => `
          <article style="
            padding:12px 0;
            border-bottom:1px solid var(--line);
          ">
            <strong>${TYPES[item.absence_type] || esc(item.absence_type)}</strong>

            <div>
              ${dateLabel(item.starts_on)}
              ${item.ends_on !== item.starts_on
                ? ` – ${dateLabel(item.ends_on)}`
                : ''}
            </div>

            ${item.start_time
              ? `<div>
                  ${esc(item.start_time.slice(0, 5))}
                  –
                  ${esc(item.end_time.slice(0, 5))}
                </div>`
              : ''}

            <div style="margin-top:6px">
              ${STATUSES[item.status] || esc(item.status)}
            </div>

            ${item.resolution_notes
              ? `<div class="muted">
                  ${esc(item.resolution_notes)}
                </div>`
              : ''}
          </article>
        `).join('')
      : '<p class="muted">Todavía no tienes solicitudes.</p>';
  }

  async function submitAbsence(event) {
    event.preventDefault();

    if (busy) return;

    const form = event.currentTarget;
    const values = new FormData(form);

    const type = values.get('type');
    const startsOn = values.get('starts_on');
    const endsOn = values.get('ends_on');
    const startTime = values.get('start_time') || null;
    const endTime = values.get('end_time') || null;
    const notes = String(values.get('notes') || '').trim();

    if (!startsOn || !endsOn || endsOn < startsOn) {
      alert('Revisa las fechas de la solicitud.');
      return;
    }

    if (
      Boolean(startTime) !== Boolean(endTime) ||
      (startTime && (endTime <= startTime || startsOn !== endsOn))
    ) {
      alert('Revisa las horas de la ausencia.');
      return;
    }

    if (type === 'medical' && !startTime) {
      alert('Indica las horas de la visita médica.');
      return;
    }

    if (!confirm('¿Enviar esta solicitud a administración?')) {
      return;
    }

    busy = true;
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    button.textContent = 'Enviando…';

    try {
      const { error } = await db.rpc(
        'staff_request_absence',
        {
          p_absence_type: type,
          p_starts_on: startsOn,
          p_ends_on: endsOn,
          p_start_time: startTime,
          p_end_time: endTime,
          p_notes: notes || null
        }
      );

      if (error) {

  console.error(
    'Error solicitando ausencia:',
    error
  );

  if (
    error.message?.includes(
      'INSUFFICIENT_VACATION_BALANCE'
    )
  ) {
    throw new Error(
      'No es posible solicitar este período de vacaciones. ' +
      'Revisa las fechas o consulta con administración.'
    );
  }

  if (
    error.message?.includes(
      'VACATION_CROSSES_YEAR'
    )
  ) {
    throw new Error(
      'Para solicitar vacaciones entre dos años, ' +
      'consulta con administración.'
    );
  }

  throw error;
}

      alert('Solicitud enviada correctamente.');
      form.reset();
      await openAbsences();

    } catch (error) {
      console.error('Error solicitando ausencia:', error);
      alert('No se pudo enviar: ' + error.message);
      button.disabled = false;
      button.textContent = 'Enviar solicitud';
    } finally {
      busy = false;
    }
  }

  window.openStaffAbsences = openAbsences;
})();
