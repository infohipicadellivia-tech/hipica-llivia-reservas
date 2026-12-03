(() => {
  'use strict';

  const ROLES = ['staff', 'admin'];
  const DAY_NAMES = [
    'Domingo', 'Lunes', 'Martes', 'Miércoles',
    'Jueves', 'Viernes', 'Sábado'
  ];

  const STATUS_LABELS = {
    rest: '🔵 Descanso',
    holiday: '🟣 Festivo',
    rest_holiday: '🔵🟣 Descanso/Festivo',
    vacation: '🏖️ Vacaciones',
    sick_leave: '🏥 Baja',
    medical: '🩺 Visita médica',
    partial_absence: '🩺 Ausencia parcial autorizada',
    personal: '📋 Permiso personal',
    other: '📋 Ausencia autorizada',
    rest_change: '🔵 Cambio de descanso',
    future: '🔒 Futuro',
    pending: '⏳ Pendiente',
    missing: '⚠️ Sin registrar',
    ok: '✅ Registrado',
    short: '✅ Registrado · Menos horas',
    extra: '✅ Registrado · Horas adicionales'
  };

  let weekDate = new Date();
  let screenOpen = false;
  let loading = false;
  let activeDate = null;
  let weekRows = [];
  let approvedAbsences = [];

  const css = document.createElement('style');

  css.textContent = `
    .staff-time-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      margin: 14px 0;
    }

    .staff-time-toolbar button {
      width: auto;
      margin: 0;
    }

    .staff-time-day {
      margin: 10px 0;
      padding: 14px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: #fff;
    }

    .staff-time-day h3 {
      margin: 0 0 8px;
      font-size: 16px;
    }

    .staff-time-status {
      margin: 8px 0;
      font-weight: 700;
    }

    .staff-time-hours {
      margin: 8px 0;
      font-size: 14px;
    }

    .staff-time-fields {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-top: 14px;
    }

    .staff-time-fields label {
      display: block;
      font-size: 13px;
    }

    .staff-time-fields input {
      width: 100%;
      box-sizing: border-box;
      margin-top: 5px;
    }

    .staff-time-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 12px;
    }

    .staff-time-actions button {
      width: auto;
      margin: 0;
    }

    .staff-time-day .muted {
      font-size: 13px;
    }

    @media(max-width: 480px) {
      .staff-time-day {
        padding: 11px;
      }

      .staff-time-fields {
        gap: 8px;
      }
    }
  `;

  document.head.appendChild(css);

  function allowed() {
    return !!state?.profile &&
      ROLES.includes(state.profile.role);
  }

  function localDateString(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    return `${y}-${m}-${d}`;
  }

  function parseDate(value) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function mondayOf(date) {
    const d = new Date(date);
    const weekday = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - weekday);
    d.setHours(12, 0, 0, 0);
    return d;
  }

  function formatDate(value) {
    return parseDate(value).toLocaleDateString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  function timeValue(value) {
    return value ? String(value).slice(0, 5) : '';
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char]));
  }

  function isTodayOrPast(value) {
    return value <= localDateString(new Date());
  }

function isNonWorking(row) {

  // Descansos, festivos y otras
  // jornadas no laborables.
  if (row.day_type !== 'work') {
    return true;
  }

  // Consultamos las ausencias aprobadas
  // correspondientes a este día.
  const dayAbsences = approvedAbsences.filter(a =>
    a.starts_on <= row.work_date &&
    a.ends_on >= row.work_date
  );

  // Solo las ausencias de jornada completa
  // impiden registrar horas.
  const hasFullDayAbsence = dayAbsences.some(a =>
    a.start_time === null &&
    a.end_time === null
  );

  return hasFullDayAbsence;
}
  function canRegister(row) {
    return (
      isTodayOrPast(row.work_date) &&
      !isNonWorking(row) &&
      !row.has_time_record
    );
  }

  function statusLabel(row) {
    return STATUS_LABELS[row.control_status] ||
      escapeHtml(row.control_status || 'Pendiente');
  }

  function hoursLabel(row, prefix) {
    const start1 = timeValue(row[`${prefix}_start_1`]);
    const end1 = timeValue(row[`${prefix}_end_1`]);
    const start2 = timeValue(row[`${prefix}_start_2`]);
    const end2 = timeValue(row[`${prefix}_end_2`]);

    if (!start1 || !end1) return 'Sin horario';

    return `${start1}–${end1}` +
      (start2 && end2 ? ` · ${start2}–${end2}` : '');
  }

  function renderDay(row) {
    const date = escapeHtml(row.work_date);
    const dayName = DAY_NAMES[parseDate(row.work_date).getDay()];
    const registered = row.has_time_record;

    let detail = '';
const dayAbsences = approvedAbsences.filter(a =>
  a.starts_on <= row.work_date &&
  a.ends_on >= row.work_date
);

const absenceLabels = {
  vacation: '🏖️ Vacaciones',
  sick_leave: '🤒 Baja médica',
  medical: '🩺 Visita médica',
  personal: '👤 Permiso personal',
  other: '📋 Otros permisos',
  rest_change: '🔄 Cambio de descanso'
};

dayAbsences.forEach(a => {

  const label =
    absenceLabels[a.absence_type] ||
    'Ausencia autorizada';

  detail += `
    <div class="notice" style="margin-top:10px">
      <strong>${label} aprobada</strong>

      ${
        a.start_time && a.end_time
          ? `
            <div style="margin-top:5px">
              🕒 Ausencia autorizada:
              ${timeValue(a.start_time)}
              –
              ${timeValue(a.end_time)}
            </div>

            <div class="muted">
              Duración: ${a.absence_minutes} minutos
            </div>
          `
          : `
            <div class="muted">
              Ausencia de jornada completa
            </div>
          `
      }
    </div>
  `;
});
   if (row.day_type === 'work') {
  detail += `
        <div class="staff-time-hours">
          <strong>Previsto:</strong>
          ${escapeHtml(hoursLabel(row, 'expected'))}
        </div>
      `;

      if (registered) {
        detail += `
          <div class="staff-time-hours">
            <strong>Realizado:</strong>
            ${escapeHtml(hoursLabel(row, 'actual'))}
          </div>

          <div class="muted">
            Trabajado: ${row.worked_minutes} min ·
            Diferencia: ${row.difference_minutes > 0 ? '+' : ''}
            ${row.difference_minutes} min
          </div>
        `;
      }
    }

    if (canRegister(row)) {
      detail += `
        <button
          class="secondary"
          type="button"
          data-staff-edit="${date}"
        >
          ✏️ Registrar jornada
        </button>
      `;
    }

    if (activeDate === row.work_date && canRegister(row)) {
      detail += `
        <form class="staff-time-form" data-date="${date}">
          <div class="staff-time-fields">
            <label>
              Entrada mañana
              <input type="time" name="start1" required
                value="${timeValue(row.expected_start_1)}">
            </label>

            <label>
              Salida mañana
              <input type="time" name="end1" required
                value="${timeValue(row.expected_end_1)}">
            </label>

            <label>
              Entrada tarde
              <input type="time" name="start2"
                value="${timeValue(row.expected_start_2)}">
            </label>

            <label>
              Salida tarde
              <input type="time" name="end2"
                value="${timeValue(row.expected_end_2)}">
            </label>
          </div>

          <label style="display:block;margin-top:12px">
            Observaciones (opcional)
            <textarea name="notes" rows="2"></textarea>
          </label>

          <div class="staff-time-actions">
            <button class="primary" type="submit">
              ✅ Confirmar jornada
            </button>

            <button class="ghost" type="button"
              data-staff-cancel>
              Cancelar
            </button>
          </div>
        </form>
      `;
    }

    return `
      <article class="staff-time-day">
        <h3>${dayName} ${formatDate(row.work_date)}</h3>

        <div class="staff-time-status">
          ${statusLabel(row)}
        </div>

        ${detail}
      </article>
    `;
  }

  function renderWeek() {
    if (!screenOpen || state.view !== 'admin') return;

    const monday = mondayOf(weekDate);
    const sunday = new Date(monday);
    sunday.setDate(sunday.getDate() + 6);

    content.innerHTML = `
      <button id="staffTimeBack" class="ghost" type="button">
        ← Volver a Gestión
      </button>

<section class="hero">
  <h2>🕒 Mi control horario</h2>
  <p>Consulta y confirma tus jornadas realizadas.</p>
</section>

<div class="staff-time-actions">
  <button
    id="openStaffAbsences"
    class="secondary"
    type="button"
  >
    🏖️ Mis ausencias
  </button>
</div>

      <div class="staff-time-toolbar">
        <button id="staffPrevWeek" class="secondary" type="button">
          ◀ Anterior
        </button>

        <strong>
          ${formatDate(localDateString(monday))}
          –
          ${formatDate(localDateString(sunday))}
        </strong>

        <button id="staffNextWeek" class="secondary" type="button">
          Siguiente ▶
        </button>
      </div>

      <div id="staffWeekDays">
        ${weekRows.map(renderDay).join('')}
      </div>

      <div id="staffTimeMessage" role="status" aria-live="polite"></div>
    `;
document.getElementById('openStaffAbsences').onclick = () => {
  if (typeof window.openStaffAbsences === 'function') {
    window.openStaffAbsences();
  } else {
    alert('El módulo de ausencias todavía no está disponible.');
  }
};
document.getElementById('staffTimeBack').onclick = () => {
  screenOpen = false;
  activeDate = null;

  window.staffManagementMenuActive = false;

  if (
    state.profile?.role === 'staff' &&
    typeof window.renderStaffHomeV2 === 'function'
  ) {
    window.renderStaffHomeV2();
    return;
  }

  if (
    typeof window.openStaffManagementMenu === 'function'
  ) {
    window.openStaffManagementMenu();
  } else {
    setView('admin');
  }
};

    document.getElementById('staffPrevWeek').onclick = () => {
      weekDate.setDate(weekDate.getDate() - 7);
      activeDate = null;
      loadWeek();
    };

    document.getElementById('staffNextWeek').onclick = () => {
      weekDate.setDate(weekDate.getDate() + 7);
      activeDate = null;
      loadWeek();
    };

    content.querySelectorAll('[data-staff-edit]').forEach(button => {
      button.onclick = () => {
        activeDate = button.dataset.staffEdit;
        renderWeek();
      };
    });

    content.querySelectorAll('[data-staff-cancel]').forEach(button => {
      button.onclick = () => {
        activeDate = null;
        renderWeek();
      };
    });

    const form = content.querySelector('.staff-time-form');

    if (form) {
      form.addEventListener('submit', submitDay);
    }
  }

  async function loadWeek() {
    if (!allowed() || loading || !screenOpen) return;

    loading = true;
    const requestedWeek = localDateString(weekDate);

    try {
      const monday = mondayOf(weekDate);

const sunday = new Date(monday);
sunday.setDate(sunday.getDate() + 6);

const [weekResult, absencesResult] =
  await Promise.all([

    db.rpc(
      'staff_get_my_week_control',
      {
        p_week_date: requestedWeek
      }
    ),

    db.rpc(
      'staff_get_my_approved_absences',
      {
        p_starts_on: localDateString(monday),
        p_ends_on: localDateString(sunday)
      }
    )

  ]);

if (weekResult.error) {
  throw weekResult.error;
}

if (absencesResult.error) {
  throw absencesResult.error;
}

const data = weekResult.data;
const absences = absencesResult.data;

      if (!screenOpen || requestedWeek !== localDateString(weekDate)) {
        return;
      }

weekRows = data || [];

approvedAbsences = absences || [];

renderWeek();

    } catch (error) {
      console.error('Error cargando control horario:', error);

      if (screenOpen) {
        content.innerHTML = `
          <div class="card error">
            No se pudo cargar el control horario.
          </div>
          <button id="staffTimeBack" class="ghost" type="button">
            ← Volver a Gestión
          </button>
        `;

        document.getElementById('staffTimeBack').onclick = () => {
          screenOpen = false;
          setView('admin');
        };
      }
    } finally {
      loading = false;
    }
  }

  async function submitDay(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const date = form.dataset.date;
    const row = weekRows.find(item => item.work_date === date);

    if (!row || !canRegister(row)) {
      alert('Esta jornada no se puede registrar.');
      return;
    }

    const values = new FormData(form);

    const start1 = values.get('start1');
    const end1 = values.get('end1');
    const start2 = values.get('start2') || null;
    const end2 = values.get('end2') || null;
    const notes = String(values.get('notes') || '').trim();

    if (
      !start1 || !end1 ||
      end1 <= start1 ||
      Boolean(start2) !== Boolean(end2) ||
      (start2 && (end2 <= start2 || start2 < end1))
    ) {
      alert('Revisa las horas introducidas.');
      return;
    }

    if (!confirm(
      `¿Confirmas que estas son las horas realmente trabajadas el ${formatDate(date)}?`
    )) {
      return;
    }

    const saveButton = form.querySelector('[type="submit"]');
    saveButton.disabled = true;
    saveButton.textContent = 'Guardando…';

    const { error } = await db.rpc(
      'staff_submit_time_record',
      {
        p_work_date: date,
        p_actual_start_1: start1,
        p_actual_end_1: end1,
        p_actual_start_2: start2,
        p_actual_end_2: end2,
        p_notes: notes || null
      }
    );

    if (error) {
      console.error('Error registrando jornada:', error);
      alert('No se pudo guardar la jornada: ' + error.message);
      saveButton.disabled = false;
      saveButton.textContent = '✅ Confirmar jornada';
      return;
    }

    activeDate = null;
    alert('Jornada registrada correctamente.');
    await loadWeek();
  }

  function openTimeControl() {
    if (!allowed()) return;

    screenOpen = true;
    weekDate = new Date();
    activeDate = null;
    loadWeek();
  }

  function installButton() {
    if (!allowed() || state.view !== 'admin') return;

    const management = document.getElementById('adminManagement');

    if (!management || document.getElementById('openStaffTimeControl')) {
      return;
    }

    const button = document.createElement('button');
    button.id = 'openStaffTimeControl';
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = '🕒 Mi control horario';
    button.addEventListener('click', openTimeControl);

    management.appendChild(button);
  }
  window.openStaffTimeControl = openTimeControl;
  let scheduled = false;

  const observer = new MutationObserver(() => {
    if (scheduled || screenOpen) return;

    scheduled = true;

    requestAnimationFrame(() => {
      scheduled = false;
      installButton();
    });
  });

  observer.observe(content, {
    childList: true,
    subtree: true
  });

  const timer = setInterval(() => {
    if (!state?.profile) return;

    clearInterval(timer);
    installButton();
  }, 250);

})();
