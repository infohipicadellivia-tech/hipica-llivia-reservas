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

  let screenOpen = false;
  let busy = false;

  function allowed() {
    return (
      state?.profile?.role === 'admin' &&
      state.profile.active !== false
    );
  }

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

    const [year, month, day] = value.split('-');

    return `${day}/${month}/${year}`;
  }

  function timeLabel(value) {
    return value
      ? String(value).slice(0, 5)
      : '';
  }

  function renderRequest(item) {
    const pending = item.status === 'pending';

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
          item.employee_notes
            ? `
              <div class="notice"
                   style="margin-top:10px">
                <strong>Observaciones:</strong>
                ${esc(item.employee_notes)}
              </div>
            `
            : ''
        }

        ${
          item.resolution_notes
            ? `
              <div class="notice"
                   style="margin-top:10px">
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
                  data-absence-approve="${item.id}"
                >
                  ✅ Aprobar
                </button>

                <button
                  class="danger"
                  type="button"
                  data-absence-reject="${item.id}"
                >
                  ❌ Rechazar
                </button>

              </div>
            `
            : ''
        }

      </article>
    `;
  }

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

      <h2>👥 Solicitudes del personal</h2>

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

  if (typeof window.openStaffManagementMenu === 'function') {
    window.openStaffManagementMenu();
  } else {
    setView('admin');
  }
};

    await loadRequests();
  }

  async function loadRequests() {
    const list = document.getElementById(
      'adminStaffAbsencesList'
    );

    if (!list) return;

    const { data, error } = await db.rpc(
      'admin_get_staff_absence_requests'
    );

    if (!screenOpen || !list.isConnected) return;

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
  }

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

      if (!notes) {
        return;
      }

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
      console.error(
        'Error resolviendo solicitud:',
        error
      );

      alert(
        'No se pudo resolver la solicitud: ' +
        error.message
      );

    } finally {
      busy = false;
    }
  }

  function installButton() {
    if (!allowed() || screenOpen) return;

    if (state.view !== 'admin') return;

    const management = document.getElementById(
      'adminManagement'
    );

    if (!management) return;

    if (document.getElementById(
      'openAdminStaffAbsences'
    )) {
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
  window.openAdminStaffAbsences = openAdminStaffAbsences;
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
