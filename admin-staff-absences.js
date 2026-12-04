(() => {
  'use strict';

  // =====================================================
  // GESTIÓN ADMINISTRATIVA DE AUSENCIAS
  // HÍPICA DE LLÍVIA
  // =====================================================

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

  let screenOpen = false;
  let busy = false;
  let loadGeneration = 0;

  // =====================================================
  // PERMISOS
  // =====================================================

  function allowed() {
    return (
      state?.profile?.role === 'admin' &&
      state.profile.active === true
    );
  }

  // =====================================================
  // UTILIDADES
  // =====================================================

  function esc(value) {
    return String(value ?? '').replace(
      /[&<>"']/g,
      char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[char])
    );
  }

  function dateLabel(value) {
    if (!value) return '';

    const [year, month, day] =
      String(value).slice(0, 10).split('-');

    return `${day}/${month}/${year}`;
  }

  function timeLabel(value) {
    return value
      ? String(value).slice(0, 5)
      : '';
  }

  function todayMadrid() {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Europe/Madrid'
    }).format(new Date());
  }

  function isFutureVacation(item) {
    return (
      item.absence_type === 'vacation' &&
      item.status === 'approved' &&
      String(item.starts_on).slice(0, 10) >
        todayMadrid()
    );
  }

  function validDate(value) {
    if (
      typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return false;
    }

    const parsed = new Date(value + 'T12:00:00');

    return (
      !Number.isNaN(parsed.getTime()) &&
      new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'UTC'
      }).format(parsed) === value
    );
  }

  function showError(error, action) {
    console.error(
      `Error ${action}:`,
      error
    );

    const messages = {
      ADMIN_REQUIRED:
        'No tienes permisos administrativos.',

      REQUEST_NOT_FOUND:
        'No se encuentra la solicitud.',

      VACATION_NOT_APPROVED:
        'Las vacaciones ya no están aprobadas.',

      VACATION_ALREADY_STARTED:
        'Las vacaciones ya han comenzado.',

      ORIGINAL_VACATION_ALREADY_STARTED:
        'No se pueden modificar vacaciones iniciadas.',

      ABSENCE_OVERLAP_REQUIRES_REVIEW:
        'Las nuevas fechas coinciden con otra ausencia.',

      VACATION_OVERLAP_REQUIRES_REVIEW:
        'Existe otra solicitud de vacaciones coincidente.',

      INVALID_VACATION_WORKDAYS:
        'El período no contiene días laborables.',

      INVALID_DATE_RANGE:
        'Las fechas indicadas no son válidas.',

      DATES_NOT_CHANGED:
        'Las nuevas fechas son iguales a las anteriores.',

      MODIFICATION_REASON_REQUIRED:
        'Debes indicar el motivo de la modificación.',

      CANCELLATION_REASON_REQUIRED:
        'Debes indicar el motivo de la cancelación.'
    };

    const message = error?.message || 'Error desconocido';

    const known = Object.keys(messages).find(
      key => message.includes(key)
    );

    const insufficient =
      message.includes('INSUFFICIENT_VACATION_BALANCE');

    alert(
      insufficient
        ? 'No hay suficientes días de vacaciones disponibles.'
        : known
          ? messages[known]
          : 'No se pudo completar la operación: ' + message
    );
  }

  // =====================================================
  // TARJETA DE SOLICITUD
  // =====================================================

  function renderRequest(item) {

    const pending = item.status === 'pending';

    const editable = isFutureVacation(item);

    return `

      <article class="card">

        <h3>
          ${esc(item.staff_name || 'Trabajador')}
        </h3>

        <div style="margin-top:8px">

          <strong>
            ${TYPES[item.absence_type] ||
              esc(item.absence_type)}
          </strong>

        </div>

        <div style="margin-top:8px">

          📅 ${dateLabel(item.starts_on)}

          ${
            item.ends_on !== item.starts_on
              ? ` – ${dateLabel(item.ends_on)}`
              : ''
          }

        </div>

        ${
          item.start_time
            ? `
              <div style="margin-top:6px">
                🕒
                ${timeLabel(item.start_time)}
                –
                ${timeLabel(item.end_time)}
              </div>
            `
            : ''
        }

        <div style="margin-top:10px">
          ${STATUSES[item.status] ||
            esc(item.status)}
        </div>

        ${
          item.charged_workdays != null &&
          item.absence_type === 'vacation'
            ? `
              <div style="margin-top:6px">
                Días imputados:
                <strong>
                  ${esc(item.charged_workdays)}
                </strong>
              </div>
            `
            : ''
        }

        ${
          item.employee_notes
            ? `
              <div
                class="notice"
                style="margin-top:10px"
              >
                <strong>Observaciones:</strong>
                ${esc(item.employee_notes)}
              </div>
            `
            : ''
        }

        ${
          item.resolution_notes
            ? `
              <div
                class="notice"
                style="margin-top:10px"
              >
                <strong>Resolución:</strong>
                ${esc(item.resolution_notes)}
              </div>
            `
            : ''
        }

        ${
          pending
            ? `
              <div class="admin-actions">

                <button
                  class="primary"
                  type="button"
                  data-absence-approve="${esc(item.id)}"
                >
                  ✅ Aprobar
                </button>

                <button
                  class="danger"
                  type="button"
                  data-absence-reject="${esc(item.id)}"
                >
                  ❌ Rechazar
                </button>

              </div>
            `
            : ''
        }

        ${
          editable
            ? `
              <div
                class="admin-actions"
                style="margin-top:12px"
              >

                <button
                  class="secondary"
                  type="button"
                  data-vacation-modify="${esc(item.id)}"
                >
                  ✏️ Modificar vacaciones
                </button>

                <button
                  class="danger"
                  type="button"
                  data-vacation-cancel="${esc(item.id)}"
                >
                  ❌ Cancelar vacaciones
                </button>

              </div>
            `
            : ''
        }

      </article>
    `;
  }

  // =====================================================
  // ABRIR PANTALLA
  // =====================================================

  async function openAdminStaffAbsences() {

    if (!allowed()) {
      alert('Solo administración puede acceder.');
      return;
    }

    screenOpen = true;

    content.innerHTML = `

      <button
        id="adminStaffAbsencesBack"
        class="ghost"
        type="button"
      >
        ← Volver a Gestión
      </button>

      <h2>
        👥 Solicitudes del personal
      </h2>

      <p class="muted">
        Vacaciones, visitas médicas,
        permisos y otras ausencias.
      </p>

      <div id="adminStaffAbsencesList">
        Cargando solicitudes…
      </div>
    `;

    document.getElementById(
      'adminStaffAbsencesBack'
    ).onclick = () => {

      screenOpen = false;
      loadGeneration++;

      if (
        typeof window.openStaffManagementMenu ===
        'function'
      ) {
        window.openStaffManagementMenu();
      } else {
        setView('admin');
      }
    };

    await loadRequests();
  }

  // =====================================================
  // CARGAR SOLICITUDES
  // =====================================================

  async function loadRequests() {

    const list = document.getElementById(
      'adminStaffAbsencesList'
    );

    if (!list || !screenOpen) return;

    const token = ++loadGeneration;

    const { data, error } = await db.rpc(
      'admin_get_staff_absence_requests'
    );

    if (
      !screenOpen ||
      token !== loadGeneration ||
      !list.isConnected
    ) {
      return;
    }

    if (error) {

      console.error(
        'Error consultando ausencias:',
        error
      );

      list.textContent =
        'No se pudieron cargar las solicitudes.';

      return;
    }

    const requests = data || [];

    const pending = requests.filter(
      item => item.status === 'pending'
    );

    const resolved = requests.filter(
      item => item.status !== 'pending'
    );

    list.innerHTML = `

      <h3>
        🟠 Pendientes (${pending.length})
      </h3>

      ${
        pending.length
          ? pending.map(renderRequest).join('')
          : `
            <div class="card muted">
              No hay solicitudes pendientes.
            </div>
          `
      }

      <h3 style="margin-top:22px">
        📋 Historial
      </h3>

      ${
        resolved.length
          ? resolved.map(renderRequest).join('')
          : `
            <div class="card muted">
              Todavía no hay solicitudes resueltas.
            </div>
          `
      }
    `;

    // Aprobar

    list.querySelectorAll(
      '[data-absence-approve]'
    ).forEach(button => {

      button.onclick = () => {
        resolveRequest(
          button.dataset.absenceApprove,
          'approved'
        );
      };
    });

    // Rechazar

    list.querySelectorAll(
      '[data-absence-reject]'
    ).forEach(button => {

      button.onclick = () => {
        resolveRequest(
          button.dataset.absenceReject,
          'rejected'
        );
      };
    });

    // Modificar vacaciones

    list.querySelectorAll(
      '[data-vacation-modify]'
    ).forEach(button => {

      button.onclick = () => {

        const item = requests.find(
          r => r.id === button.dataset.vacationModify
        );

        if (item) {
          modifyVacation(item);
        }
      };
    });

    // Cancelar vacaciones

    list.querySelectorAll(
      '[data-vacation-cancel]'
    ).forEach(button => {

      button.onclick = () => {

        const item = requests.find(
          r => r.id === button.dataset.vacationCancel
        );

        if (item) {
          cancelVacation(item);
        }
      };
    });
  }

  // =====================================================
  // APROBAR / RECHAZAR
  // =====================================================

  async function resolveRequest(id, decision) {

    if (!allowed() || busy) return;

    let notes = null;

    if (decision === 'approved') {

      if (!confirm(
        '¿Confirmas que quieres aprobar esta solicitud?'
      )) {
        return;
      }
    }

    if (decision === 'rejected') {

      notes = prompt(
        'Indica el motivo del rechazo:'
      )?.trim();

      if (!notes) return;

      if (!confirm(
        '¿Confirmas el rechazo de esta solicitud?'
      )) {
        return;
      }
    }

    busy = true;

    try {

      const { error } = await db.rpc(
        'admin_resolve_staff_absence',
        {
          p_request_id: id,
          p_decision: decision,
          p_resolution_notes: notes
        }
      );

      if (error) throw error;

      alert(
        decision === 'approved'
          ? 'Solicitud aprobada correctamente.'
          : 'Solicitud rechazada correctamente.'
      );

      await loadRequests();

    } catch (error) {

      showError(error, 'resolviendo solicitud');

    } finally {

      busy = false;
    }
  }

  // =====================================================
  // MODIFICAR VACACIONES APROBADAS
  // =====================================================

  async function modifyVacation(item) {

    if (!allowed() || busy) return;

    if (!isFutureVacation(item)) {
      alert(
        'Solo pueden modificarse vacaciones aprobadas que no hayan comenzado.'
      );
      return;
    }

    const currentStart =
      String(item.starts_on).slice(0, 10);

    const currentEnd =
      String(item.ends_on).slice(0, 10);

    // Solicitar nueva fecha de inicio

    const newStart = prompt(
      'Nueva fecha de inicio (AAAA-MM-DD):',
      currentStart
    );

    if (newStart === null) return;

    const start = newStart.trim();

    if (!validDate(start) || start <= todayMadrid()) {
      alert('Introduce una fecha de inicio futura válida.');
      return;
    }

    // Solicitar nueva fecha de fin

    const newEnd = prompt(
      'Nueva fecha de finalización (AAAA-MM-DD):',
      currentEnd
    );

    if (newEnd === null) return;

    const end = newEnd.trim();

    if (!validDate(end) || end < start) {
      alert('La fecha de finalización no es válida.');
      return;
    }

    if (
      start === currentStart &&
      end === currentEnd
    ) {
      alert('No has cambiado las fechas.');
      return;
    }

    const duration =
      Math.round(
        (
          new Date(end + 'T12:00:00') -
          new Date(start + 'T12:00:00')
        ) / 86400000
      );

    if (duration > 366) {
      alert('El período no puede superar 367 días naturales.');
      return;
    }

    // Motivo obligatorio

    const reason = prompt(
      'Indica el motivo de la modificación:'
    )?.trim();

    if (!reason) return;

    const message =

      '¿Confirmas la modificación de vacaciones?\n\n' +

      'Trabajador: ' +
      (item.staff_name || 'Trabajador') + '\n\n' +

      'Fechas anteriores:\n' +
      dateLabel(currentStart) + ' a ' +
      dateLabel(currentEnd) + '\n\n' +

      'Nuevas fechas:\n' +
      dateLabel(start) + ' a ' +
      dateLabel(end) + '\n\n' +

      'Motivo:\n' + reason + '\n\n' +

      'El sistema recalculará los días disponibles.';

    if (!confirm(message)) return;

    busy = true;

    try {

      const { error } = await db.rpc(
        'admin_modify_approved_vacation',
        {
          p_request_id: item.id,
          p_new_start: start,
          p_new_end: end,
          p_reason: reason
        }
      );

      if (error) throw error;

      alert(
        'Vacaciones modificadas correctamente.\n\n' +
        'Los saldos se han recalculado y el cambio ha quedado auditado.'
      );

      await loadRequests();

    } catch (error) {

      showError(error, 'modificando vacaciones');

    } finally {

      busy = false;
    }
  }

  // =====================================================
  // CANCELAR VACACIONES APROBADAS
  // =====================================================

  async function cancelVacation(item) {

    if (!allowed() || busy) return;

    if (!isFutureVacation(item)) {
      alert(
        'Solo pueden cancelarse vacaciones aprobadas que no hayan comenzado.'
      );
      return;
    }

    // Motivo obligatorio

    const reason = prompt(
      'Indica el motivo de la cancelación:'
    )?.trim();

    if (!reason) return;

    const message =

      '¿Confirmas la cancelación de estas vacaciones?\n\n' +

      'Trabajador: ' +
      (item.staff_name || 'Trabajador') + '\n\n' +

      'Período:\n' +
      dateLabel(item.starts_on) + ' a ' +
      dateLabel(item.ends_on) + '\n\n' +

      'Motivo:\n' + reason + '\n\n' +

      'Los días consumidos volverán a estar disponibles.';

    if (!confirm(message)) return;

    busy = true;

    try {

      const { error } = await db.rpc(
        'admin_cancel_approved_vacation',
        {
          p_request_id: item.id,
          p_reason: reason
        }
      );

      if (error) throw error;

      alert(
        'Vacaciones canceladas correctamente.\n\n' +
        'Los días han sido recuperados y la cancelación ha quedado auditada.'
      );

      await loadRequests();

    } catch (error) {

      showError(error, 'cancelando vacaciones');

    } finally {

      busy = false;
    }
  }

  // =====================================================
  // INSTALAR ACCESO ADMINISTRATIVO
  // =====================================================

  function installButton() {

    if (!allowed() || screenOpen) return;

    if (state.view !== 'admin') return;

    const management = document.getElementById(
      'adminManagement'
    );

    if (!management) return;

    if (
      document.getElementById(
        'openAdminStaffAbsences'
      )
    ) {
      return;
    }

    const button = document.createElement('button');

    button.id = 'openAdminStaffAbsences';

    button.type = 'button';

    button.className = 'secondary';

    button.textContent =
      '👥 Solicitudes del personal';

    button.onclick = openAdminStaffAbsences;

    management.appendChild(button);
  }

  // =====================================================
  // FUNCIÓN PÚBLICA
  // =====================================================

  window.openAdminStaffAbsences =
    openAdminStaffAbsences;

  // =====================================================
  // OBSERVADOR DE NAVEGACIÓN
  // =====================================================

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
