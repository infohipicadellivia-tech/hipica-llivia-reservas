(() => {
  'use strict';

  const css = document.createElement('style');

  css.textContent = `
    .staff-management-card {
      padding: 15px;
      margin: 12px 0;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: #fff;
    }

    .staff-management-card h3 {
      margin: 0 0 10px;
    }

    .staff-management-card .muted {
      margin-top: 5px;
    }

    .staff-management-card strong {
      color: var(--green);
    }
  `;

  document.head.appendChild(css);

 const esc = value =>
  String(value ?? '').replace(
    /[&<>"']/g,
    char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char])
  );

  function allowed() {
    return (
      state?.profile?.role === 'admin' &&
      state.profile.active !== false
    );
  }

  function dateLabel(value) {
    if (!value) return 'Sin informar';

    const [year, month, day] = value.split('-');

    return `${day}/${month}/${year}`;
  }

  function invitationLabel(status) {
    const labels = {
      pending: '🟠 Pendiente',
      creating: '⏳ Creando cuenta',
      invited: '✉️ Invitación enviada',
      accepted: '✅ Aceptada',
      cancelled: '⚪ Cancelada',
      failed: '🔴 Error'
    };

    return labels[status] || status || 'Sin invitación';
  }

  function activationLabel(status) {
    const labels = {
      pending: '🟠 Pendiente',
      password_set: '🔐 Contraseña configurada',
      completed: '✅ Completada',
      requires_review: '⚠️ Requiere revisión'
    };

    return labels[status] || status || 'Sin datos';
  }

  function renderEmployee(employee) {
    return `
      <article class="staff-management-card">

        <h3>${esc(employee.full_name || 'Trabajador')}</h3>

        <div class="muted">
          ✉️ ${esc(employee.email || 'Sin correo')}
        </div>

        <div class="muted">
          📞 ${esc(employee.phone || 'Sin teléfono')}
        </div>

        <div class="muted">
          📅 Incorporación:
          ${dateLabel(employee.employment_start_date)}
        </div>

        <div class="muted">
          Estado:
          ${
            employee.active
              ? '✅ Activo'
              : '🔒 Inactivo'
          }
        </div>

        <div class="muted">
          Invitación:
          ${esc(invitationLabel(employee.invitation_status))}
        </div>

        <div class="muted">
          Activación:
          ${esc(activationLabel(employee.activation_status))}
        </div>
<div style="margin-top:14px">
  <button
    class="secondary"
    type="button"
    data-edit-staff="${employee.staff_user_id}"
  >
    ✏️ Editar trabajador
  </button>
</div>
<div style="margin-top:10px">
  <button
    class="${employee.active ? 'danger' : 'secondary'}"
    type="button"
    data-staff-active="${employee.staff_user_id}"
    data-new-active="${employee.active ? 'false' : 'true'}"
  >
    ${employee.active
      ? '🔴 Desactivar acceso'
      : '🟢 Reactivar acceso'}
  </button>
</div>
<div style="margin-top:14px">
  <button
    class="secondary"
    type="button"
    data-staff-balance="${employee.staff_user_id}"
  >
    📊 Vacaciones y asuntos propios
  </button>

  <div
    class="staff-balance-container"
    style="margin-top:12px"
    hidden
  ></div>
</div>
      </article>
    `;
  }

  async function openStaffManagement() {
    if (!allowed()) {
      alert('Solo administración puede acceder.');
      return;
    }

    content.innerHTML = `
      <button
        id="staffManagementBack"
        class="ghost"
        type="button"
      >
        ← Volver a Gestión
      </button>

    <section class="hero">
  <h2>👥 Trabajadores</h2>
  <p>Gestiona los trabajadores de la Hípica.</p>
</section>

<section class="card">

  <button
    id="toggleNewStaffForm"
    class="secondary"
    type="button"
  >
    ➕ Nuevo trabajador
  </button>

  <div
    id="newStaffFormContainer"
    hidden
    style="margin-top:18px"
  >

    <h3>Alta de trabajador</h3>

    <form id="newStaffForm">

      <label>
        Nombre y apellidos *
        <input
          type="text"
          name="full_name"
          maxlength="150"
          autocomplete="name"
          required
        >
      </label>

      <label>
        Correo electrónico *
        <input
          type="email"
          name="email"
          maxlength="254"
          autocomplete="email"
          required
        >
      </label>

      <label>
        Teléfono
        <input
          type="tel"
          name="phone"
          maxlength="30"
          autocomplete="tel"
        >
      </label>

      <label>
        Fecha de incorporación *
        <input
          type="date"
          name="employment_start_date"
          required
        >
      </label>

      <p class="muted">
        El trabajador recibirá una invitación
        por correo electrónico para configurar
        su acceso individual.
      </p>

      <button
        id="submitNewStaff"
        class="primary"
        type="submit"
        disabled
      >
        ✉️ Enviar invitación
      </button>

      <p
        id="newStaffMessage"
        class="muted"
        role="status"
        aria-live="polite"
      >
        El envío de invitaciones estará disponible
        cuando terminemos las pruebas de seguridad.
      </p>

    </form>

  </div>

</section>

<h3 style="margin-top:22px">
  👥 Personal registrado
</h3>

<div id="staffManagementList">
  Cargando trabajadores…
</div>
    `;

document.getElementById(
  'staffManagementBack'
).onclick = () => {
  if (typeof window.openStaffManagementMenu === 'function') {
    window.openStaffManagementMenu();
  } else {
    setView('admin');
  }
};

    // Abrir y cerrar el formulario de nuevo trabajador

const toggleButton =
  document.getElementById('toggleNewStaffForm');

const formContainer =
  document.getElementById('newStaffFormContainer');

const newStaffForm =
  document.getElementById('newStaffForm');

// Estado inicial: formulario cerrado
formContainer.hidden = true;

toggleButton.addEventListener('click', () => {

  const isHidden = formContainer.hidden;

  formContainer.hidden = !isHidden;

  toggleButton.textContent = isHidden
    ? '✖ Cerrar formulario'
    : '➕ Nuevo trabajador';

});

// Activar únicamente cuando hayamos
// validado el circuito completo de alta.
const STAFF_INVITATIONS_ENABLED = false;

const submitButton =
  document.getElementById('submitNewStaff');

const messageBox =
  document.getElementById('newStaffMessage');

submitButton.disabled = !STAFF_INVITATIONS_ENABLED;

let submittingStaff = false;

newStaffForm.addEventListener('submit', async event => {
  event.preventDefault();

  if (!STAFF_INVITATIONS_ENABLED) {
    messageBox.textContent =
      'El envío de invitaciones está pendiente de validación.';
    return;
  }

  if (submittingStaff) return;

  const values = new FormData(newStaffForm);

  const fullName =
    String(values.get('full_name') || '').trim();

  const email =
    String(values.get('email') || '')
      .trim()
      .toLowerCase();

  const phone =
    String(values.get('phone') || '').trim();

  const employmentStartDate =
    String(values.get('employment_start_date') || '');

  if (!fullName || !email || !employmentStartDate) {
    messageBox.textContent =
      'Completa los campos obligatorios.';
    return;
  }

  if (!newStaffForm.reportValidity()) return;

  if (!confirm(
    `¿Enviar invitación a ${fullName} (${email})?`
  )) {
    return;
  }

  submittingStaff = true;
  submitButton.disabled = true;
  submitButton.textContent = 'Enviando…';
  messageBox.textContent = '';

  try {
    const { data, error } = await db.functions.invoke(
      'admin-create-staff-user',
      {
        body: {
          full_name: fullName,
          email,
          phone,
          employment_start_date: employmentStartDate
        }
      }
    );

    if (error) {
      let detail = null;

      if (error.context instanceof Response) {
        detail = await error.context.clone().json()
          .catch(() => null);
      }

      throw new Error(
        detail?.message ||
        detail?.error ||
        error.message
      );
    }

    if (data?.ok !== true || data?.status !== 'invited') {
      throw new Error(
        'La invitación no se ha confirmado.'
      );
    }

    messageBox.textContent =
      '✅ Invitación enviada correctamente.';

    newStaffForm.reset();

    alert(
      'El trabajador ha sido creado y recibirá ' +
      'un correo para configurar su contraseña.'
    );

    // Recargar el listado administrativo.
    await openStaffManagement();

  } catch (error) {
    console.error('Error creando trabajador:', error);

    messageBox.textContent =
      'No se pudo confirmar el alta: ' +
      error.message +
      '. Comprueba el estado en administración antes de reintentar.';

  } finally {
    submittingStaff = false;
    submitButton.disabled = !STAFF_INVITATIONS_ENABLED;
    submitButton.textContent = '✉️ Enviar invitación';
  }
});
    const list = document.getElementById(
      'staffManagementList'
    );

    const { data, error } = await db.rpc(
      'admin_get_staff_employees'
    );

    if (!list.isConnected) return;

    if (error) {
      console.error(
        'Error cargando trabajadores:',
        error
      );

      list.innerHTML = `
        <div class="card error">
          No se pudo cargar el personal.
        </div>
      `;

      return;
    }

    const employees = data || [];

    list.innerHTML = employees.length
      ? employees.map(renderEmployee).join('')
      : `
        <div class="card muted">
          Todavía no hay trabajadores registrados.
        </div>
      `;
 // Consultar saldos de vacaciones y asuntos propios

list.querySelectorAll('[data-staff-balance]')
  .forEach(button => {

    button.addEventListener('click', async () => {

      const employee = employees.find(
        item =>
          item.staff_user_id ===
          button.dataset.staffBalance
      );

      if (!employee) return;

      const card = button.closest('.staff-management-card');
      const container = card.querySelector(
        '.staff-balance-container'
      );

      if (!container.hidden) {
        container.hidden = true;
        return;
      }

      container.hidden = false;
      container.textContent = 'Cargando saldos…';

     const currentYear = new Date().getFullYear();

const yearSelector = document.createElement('select');

yearSelector.id = 'staffBalanceYear';

yearSelector.style.marginBottom = '15px';

for (
  let year = currentYear + 1;
  year >= currentYear - 5;
  year--
) {
  const option = document.createElement('option');

  option.value = year;
  option.textContent = year;

  yearSelector.appendChild(option);
}

yearSelector.value = currentYear;

container.innerHTML = '';

const yearLabel = document.createElement('label');

yearLabel.textContent = '📅 Ejercicio';

yearLabel.appendChild(yearSelector);

container.appendChild(yearLabel);

const balanceContent = document.createElement('div');

container.appendChild(balanceContent);

async function loadBalance(year) {
  balanceContent.textContent = 'Cargando saldos…';

  const { data, error } = await db.rpc(
    'admin_get_staff_leave_balance',
    {
      p_staff_user_id: employee.staff_user_id,
      p_year: year
    }
  );

  if (error) {
    console.error('Error consultando saldos:', error);
    balanceContent.textContent =
      'No se pudieron consultar los saldos.';
    return;
  }

  const balance = data?.[0];

  if (!balance) {
    balanceContent.textContent =
      'No hay información disponible.';
    return;
  }

  const days = value =>
    Number(value ?? 0).toFixed(2).replace('.', ',');

  balanceContent.innerHTML = `
    <div class="card">
      <h3>🏖️ Vacaciones ${year}</h3>

      <p>Correspondientes:
        <strong>${days(balance.vacation_entitlement)} días</strong>
      </p>

      <p>✅ Aprobadas: ${balance.vacation_approved} días</p>
      <p>🟠 Pendientes: ${balance.vacation_pending} días</p>

      <p><strong>
        Disponibles: ${days(balance.vacation_available)} días
      </strong></p>
    </div>

    <div class="card">
      <h3>👤 Asuntos propios ${year}</h3>

      <p>Correspondientes:
        ${balance.personal_entitlement} jornadas
      </p>

      <p>✅ Aprobadas: ${balance.personal_approved}</p>
      <p>🟠 Pendientes: ${balance.personal_pending}</p>

      <p><strong>
        Disponibles: ${balance.personal_available} jornadas
      </strong></p>

      <p class="muted">
        Permisos por horas aprobados:
        ${balance.personal_partial_approved_minutes} minutos
        </p>
        <p class="muted">
  Permisos por horas pendientes:
  ${balance.personal_partial_pending_minutes} minutos
</p>

    </div>
    <div class="card" style="margin-top:12px">
  <button
    type="button"
    class="secondary"
    data-show-leave-detail
  >
    📅 Ver detalle de días
  </button>

<div
    data-leave-detail
    hidden
    style="margin-top:12px"
  ></div>
</div>
`;
const detailButton =
  balanceContent.querySelector('[data-show-leave-detail]');

const detailContainer =
  balanceContent.querySelector('[data-leave-detail]');

detailButton.addEventListener('click', async () => {

  if (!detailContainer.hidden) {
    detailContainer.hidden = true;
    return;
  }

  detailContainer.hidden = false;
  detailContainer.textContent = 'Cargando detalle…';

  const { data, error } = await db.rpc(
    'admin_get_staff_leave_detail',
    {
      p_staff_user_id: employee.staff_user_id,
      p_year: year
    }
  );

  if (error) {
    console.error('Error consultando detalle:', error);
    detailContainer.textContent =
      'No se pudo cargar el detalle.';
    return;
  }

  if (!data?.length) {
    detailContainer.textContent =
      'No hay solicitudes de vacaciones ni asuntos propios para este ejercicio.';
    return;
  }

  const statusLabels = {
    approved: '✅ Aprobada',
    pending: '🟠 Pendiente',
    rejected: '🔴 Rechazada'
  };

  const typeLabels = {
    vacation: '🏖️ Vacaciones',
    personal: '👤 Asuntos propios'
  };

// Agrupar los días por solicitud
const groups = new Map();

data.forEach(row => {
  if (!groups.has(row.request_id)) {
    groups.set(row.request_id, {
      request: row,
      days: []
    });
  }

  groups.get(row.request_id).days.push(row);
});

// Crear una tarjeta por solicitud
const cards = [];

for (const group of groups.values()) {

  const request = group.request;
  const days = group.days;

  const workdays = days.filter(
    day => day.counts_as_workday
  ).length;

  let allocationsHTML = '';

  // Consultar imputaciones de vacaciones aprobadas
  if (
    request.absence_type === 'vacation' &&
    request.request_status === 'approved'
  ) {

    const {
      data: allocations,
      error: allocationError
    } = await db.rpc(
      'admin_get_staff_vacation_allocations',
      {
        p_request_id: request.request_id
      }
    );

    if (allocationError) {
      console.error(
        'Error consultando imputaciones:',
        allocationError
      );

      allocationsHTML =
        '<p class="muted">No se pudo consultar el reparto anual.</p>';

    } else if (allocations?.length) {

      allocationsHTML = `
        <div class="muted" style="margin-top:8px">
          <strong>📊 Reparto por ejercicio</strong>

          ${allocations.map(item => `
            <div>
              ${item.balance_year}:
              ${item.charged_workdays} días
            </div>
          `).join('')}
        </div>
      `;

    } else {

      allocationsHTML =
        '<p class="muted">Sin desglose anual registrado.</p>';

    }
  }

// Por defecto, mostrar el calendario previsto
let dailyDays = days;
let historicalCalendar = false;
let historyError = false;

// Para vacaciones aprobadas, consultar
// el histórico guardado al aprobar.
if (
  request.absence_type === 'vacation' &&
  request.request_status === 'approved'
) {

  const {
    data: historicalDays,
    error: historicalError
  } = await db.rpc(
    'admin_get_staff_vacation_days',
    {
      p_request_id: request.request_id
    }
  );

  if (historicalError) {
    console.error(
      'Error consultando histórico diario:',
      historicalError
    );

    historyError = true;

  } else if (historicalDays?.length) {

    // Mostrar únicamente las fechas
    // correspondientes al ejercicio seleccionado.
    dailyDays = historicalDays.filter(
      day => Number(day.balance_year) === Number(year)
    );

    historicalCalendar = true;
  }
}

const dailyHTML = historyError
  ? `
    <p class="muted">
      ⚠️ No se pudo consultar el histórico de vacaciones.
    </p>
  `
  : (
    request.absence_type === 'vacation' &&
    request.request_status === 'approved' &&
    !historicalCalendar
  )
    ? `
      <p class="muted">
        ⚠️ No hay histórico diario registrado
        para estas vacaciones.
      </p>
    `
    : dailyDays.map(day => {

        const charged = historicalCalendar
          ? day.charged_workday
          : day.counts_as_workday;

        const dayType = historicalCalendar
          ? day.day_type
          : day.day_type;

        const labels = {
          work: 'Laborable',
          rest: 'Descanso',
          holiday: 'Festivo',
          rest_holiday: 'Descanso/Festivo'
        };

        return `
          <div style="
            padding:7px 0;
            border-bottom:1px solid #edf1ee;
          ">
            📅 ${dateLabel(day.work_date)}

            <span class="muted">
              ${charged
                ? '✅ Descuenta vacaciones'
                : '🔵 No descuenta'}
            </span>

            <div class="muted">
              ${labels[dayType] || esc(dayType)}
            </div>
          </div>
        `;

      }).join('');

  cards.push(`
    <article class="card" style="margin-bottom:12px">

      <h4>
        ${typeLabels[request.absence_type] || 'Permiso'}
      </h4>

      <p>
        📅 ${dateLabel(request.starts_on)}
        al ${dateLabel(request.ends_on)}
      </p>

      <p>
        ${statusLabels[request.request_status] ||
          request.request_status}
      </p>

      <p>
        Días laborables del período:
        <strong>${workdays}</strong>
      </p>

      ${
        request.absence_type === 'vacation' &&
        request.request_status === 'approved'
          ? `
            <p>
              Días descontados:
              <strong>
                ${request.charged_workdays ?? 'Sin registrar'}
              </strong>
            </p>
          `
          : ''
      }

      ${allocationsHTML}

      ${
        request.resolved_by_name
          ? `
            <p class="muted">
              Aprobado/resuelto por:
              ${esc(request.resolved_by_name)}
            </p>
          `
          : ''
      }

      <details style="margin-top:12px">
        <summary>
          📅 Ver días del período
        </summary>

        <div style="margin-top:10px">
          ${dailyHTML}
        </div>
      </details>

    </article>
  `);
}

detailContainer.innerHTML = cards.join('');

});

}

yearSelector.addEventListener('change', () => {
  loadBalance(Number(yearSelector.value));
});

await loadBalance(currentYear);

      

    });

  }); 
list.querySelectorAll('[data-edit-staff]')
  .forEach(button => {

    button.addEventListener('click', () => {
      const employee = employees.find(
        item =>
          item.staff_user_id ===
          button.dataset.editStaff
      );

      if (!employee) return;

     const card = button.closest('.staff-management-card');

const previousForm = card.querySelector('.staff-edit-form');

if (previousForm) {
  previousForm.remove();
  return;
}

const form = document.createElement('form');
form.className = 'staff-edit-form';
form.style.marginTop = '15px';

form.innerHTML = `
  <label>
    Nombre y apellidos
    <input
      name="full_name"
      type="text"
      maxlength="150"
      required
      value="${esc(employee.full_name)}"
    >
  </label>

  <label>
    Teléfono
    <input
      name="phone"
      type="tel"
      maxlength="30"
      value="${esc(employee.phone || '')}"
    >
  </label>

  <label>
    Fecha de incorporación
    <input
      name="employment_start_date"
      type="date"
      required
      value="${esc(employee.employment_start_date || '')}"
    >
  </label>

  <div class="staff-time-actions">
    <button class="primary" type="submit">
      💾 Guardar cambios
    </button>

    <button class="ghost" type="button" data-cancel-edit>
      Cancelar
    </button>
  </div>

  <p class="muted" role="status" aria-live="polite"></p>
`;

card.appendChild(form);

form.querySelector('[data-cancel-edit]').onclick = () => {
  form.remove();
};

form.addEventListener('submit', async event => {
  event.preventDefault();

  if (!form.reportValidity()) return;

  const values = new FormData(form);

  const fullName = String(values.get('full_name') || '').trim();
  const phone = String(values.get('phone') || '').trim();
  const startDate = String(values.get('employment_start_date') || '');

  if (!fullName || !startDate) return;

  if (!confirm(`¿Guardar los cambios de ${fullName}?`)) return;

  const saveButton = form.querySelector('[type="submit"]');
  const message = form.querySelector('[role="status"]');

  saveButton.disabled = true;
  saveButton.textContent = 'Guardando…';

  const { error } = await db.rpc(
    'admin_update_staff_employee',
    {
      p_staff_user_id: employee.staff_user_id,
      p_full_name: fullName,
      p_phone: phone || null,
      p_employment_start_date: startDate
    }
  );

  if (error) {
    console.error('Error actualizando trabajador:', error);
    message.textContent = 'No se pudieron guardar los cambios.';
    saveButton.disabled = false;
    saveButton.textContent = '💾 Guardar cambios';
    return;
  }

    alert('Datos del trabajador actualizados correctamente.');
  await openStaffManagement();
});

    });

  });

list.querySelectorAll('[data-staff-active]')
  .forEach(button => {

    button.addEventListener('click', async () => {

      const employee = employees.find(
        item =>
          item.staff_user_id ===
          button.dataset.staffActive
      );

      if (!employee) return;

      const newActive =
        button.dataset.newActive === 'true';

      const action =
        newActive ? 'reactivar' : 'desactivar';

      const reason = prompt(
        `Indica el motivo para ${action} el acceso de ${employee.full_name}:`
      )?.trim();

      if (!reason) return;

      if (!confirm(
        `¿Confirmas que quieres ${action} el acceso de ${employee.full_name}?`
      )) {
        return;
      }

      button.disabled = true;
      button.textContent = 'Procesando…';

      const { error } = await db.rpc(
        'admin_set_staff_active',
        {
          p_staff_user_id: employee.staff_user_id,
          p_active: newActive,
          p_reason: reason
        }
      );

      if (error) {
        console.error(
          'Error cambiando acceso:',
          error
        );

        alert(
          'No se pudo cambiar el acceso: ' +
          error.message
        );

        button.disabled = false;
        button.textContent = newActive
          ? '🟢 Reactivar acceso'
          : '🔴 Desactivar acceso';

        return;
      }

      alert(
        `Acceso ${newActive ? 'reactivado' : 'desactivado'} correctamente.`
      );

      await openStaffManagement();

       });

  });

} // Fin de openStaffManagement()

function installButton() {
    if (!allowed() || state.view !== 'admin') {
      return;
    }

    const management = document.getElementById(
      'adminManagement'
    );

    if (!management) return;

    if (document.getElementById(
      'openStaffManagement'
    )) {
      return;
    }

    const button = document.createElement('button');

    button.id = 'openStaffManagement';
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = '👥 Gestión del personal';

    button.onclick = openStaffManagement;

    management.appendChild(button);
  }
  window.openStaffEmployees = openStaffManagement;
  let scheduled = false;

  const observer = new MutationObserver(() => {
    if (scheduled) return;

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
