(() => {
  'use strict';

  
   * HÍPICA DE LLÍVIA
   * Inicio del personal V2
   *
   * Primera fase:
   * módulo independiente sin activación automática.
   */

  const STAFF_ROLE = 'staff';

  function allowed() {
    return (
      state?.profile?.role === STAFF_ROLE &&
      state.profile.active === true
    );
  }

function openModule(actionName, ...args) {
  const action = window[actionName];

  if (typeof action !== 'function') {
    toast('Este módulo no está disponible.');
    return;
  }

  action(...args);
}
function openExistingModule(buttonId) {
  const button = document.getElementById(buttonId);

  if (!button) {
    toast('No se ha encontrado el acceso al módulo.');
    return;
  }

  button.click();
}
  function renderStaffHomeV2() {
    if (!allowed()) return;

    window.staffManagementMenuActive = false;

    const name = (
      state.profile?.full_name ||
      'Personal'
    ).split(' ')[0];

    content.innerHTML = `
      <div class="staff-home-v2">

        <section class="staff-home-hero">
          <h2>¡Hola, ${esc(name)}!</h2>
          <p>Tu día en la Hípica de Llívia</p>
        </section>

        <section class="staff-home-section">
          <h3>🕒 Horario de hoy</h3>

          <div id="staffHomeTodayHours"
               class="muted">
            Consultar horario previsto
          </div>

          <button
            id="staffHomeTime"
            class="primary"
            type="button">
            Registrar jornada
          </button>
        </section>

        <section class="staff-home-section">
          <h3>📅 Tu agenda de hoy</h3>

          <div id="staffHomeAgenda"
               class="muted">
            Próximamente mostraremos aquí
            las reservas confirmadas y solicitadas.
          </div>

          <div class="staff-home-actions">
            <button
              id="staffHomeCalendar"
              class="secondary"
              type="button">
              Ver calendario
            </button>

            <button
              id="staffHomeNewBooking"
              class="secondary"
              type="button">
              + Nueva reserva
            </button>
          </div>
        </section>

        <section class="staff-home-section">
          <h3>🔔 Avisos</h3>

          <div id="staffHomeAlerts"
               class="muted">
            Consulta los avisos operativos.
          </div>

          <button
            id="staffHomeOpenAlerts"
            class="secondary"
            type="button">
            Ver bandeja
          </button>
        </section>

        <section class="staff-home-section">
          <h3>🟠 Reservas pendientes</h3>

          <div id="staffHomePending"
               class="muted">
            Consulta las reservas pendientes.
          </div>

          <div class="staff-home-actions">
            <button
              id="staffHomeAllBookings"
              class="secondary"
              type="button">
              Ver todas
            </button>

            <button
              id="staffHomeConfirmed"
              class="secondary"
              type="button">
              Ver confirmadas
            </button>
          </div>
        </section>

        <section class="staff-home-section">
          <h3>Accesos rápidos</h3>

          <div class="staff-home-shortcuts">

            <button data-staff-action="openAdminClients">
              👥 Clientes
            </button>

            <button data-staff-action="openAdminHorses">
              🐴 Caballos
            </button>

            <button data-staff-action="openAdminPasses">
              🎟️ Bonos
            </button>

            <button data-staff-action="openAdminConsents">
              📄 Consentimientos
            </button>

            <button data-staff-action="openAdminChargeHistory">
              💳 Histórico de cobros
            </button>

          </div>
        </section>

      </div>
    `;

    document.getElementById(
      'staffHomeTime'
    ).onclick = () =>
      openModule('openStaffTimeControl');

    document.getElementById(
      'staffHomeCalendar'
    ).onclick = () =>
      openModule('openAdminCalendarAtDate');
// Nueva reserva desde el inicio del personal
document.getElementById(
  'staffHomeNewBooking'
).onclick = () =>
  openModule('openAdminPhoneBooking');
    document.getElementById(
      'staffHomeOpenAlerts'
    ).onclick = () =>
      openModule('openAdminAlerts');
// Abrir todas las reservas activas
document.getElementById(
  'staffHomeAllBookings'
).onclick = () =>
  openModule('openAdminBookings', 'all');

// Abrir reservas confirmadas
document.getElementById(
  'staffHomeConfirmed'
).onclick = () =>
  openModule('openAdminBookings', 'confirmed');
    content.querySelectorAll(
      '[data-staff-action]'
    ).forEach(button => {
      button.onclick = () =>
        openModule(button.dataset.staffAction);
    });
        loadTodayHours();
    loadTodayAgenda();
    loadStaffHomeAlerts();
    loadStaffPendingBookings();
  }
async function loadTodayHours() {
  if (!allowed()) return;

  const box = document.getElementById(
    'staffHomeTodayHours'
  );

  if (!box) return;

  box.textContent = 'Cargando horario…';

  const today = new Date();

  const dateKey = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0')
  ].join('-');

  try {
    const { data, error } = await db.rpc(
      'staff_get_my_week_control',
      {
        p_week_date: dateKey
      }
    );

    if (error) throw error;

    const row = (data || []).find(
      item => item.work_date === dateKey
    );

    if (!row) {
      box.textContent =
        'No hay horario previsto para hoy.';
      return;
    }

    if (row.day_type !== 'work') {
      const labels = {
        rest: 'Descanso',
        holiday: 'Festivo',
        rest_holiday: 'Descanso/Festivo'
      };

      box.textContent =
        labels[row.day_type] ||
        'Día no laborable';

      return;
    }

    const shortTime = value =>
      value ? String(value).slice(0, 5) : '';

    const morning =
      shortTime(row.expected_start_1) +
      ' – ' +
      shortTime(row.expected_end_1);

    const afternoon =
      row.expected_start_2 &&
      row.expected_end_2
        ? ' · ' +
          shortTime(row.expected_start_2) +
          ' – ' +
          shortTime(row.expected_end_2)
        : '';

    box.textContent =
      'Horario previsto: ' +
      morning +
      afternoon;

  } catch (error) {
    console.error(
      'Error cargando horario de hoy:',
      error
    );

    box.textContent =
      'No se pudo consultar el horario.';
  }
}
 async function loadTodayAgenda() {
  if (!allowed()) return;

  const box = document.getElementById(
    'staffHomeAgenda'
  );

  if (!box) return;

  box.textContent = 'Cargando agenda…';

  const today = new Date();
  const tomorrow = new Date(today);

  today.setHours(0, 0, 0, 0);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);

  try {
    const { data, error } = await db
      .from('booking_schedule')
      .select('*')
      .in('status', ['pending', 'confirmed'])
      .gte('starts_at', today.toISOString())
      .lt('starts_at', tomorrow.toISOString())
      .order('starts_at', { ascending: true });

    if (error) throw error;

    const bookings = data || [];

    if (!bookings.length) {
      box.textContent =
        'No hay reservas confirmadas ni solicitadas para hoy.';
      return;
    }

    const hour = value =>
      new Intl.DateTimeFormat('es-ES', {
        hour: '2-digit',
        minute: '2-digit'
      }).format(new Date(value));

    box.innerHTML = bookings.map(booking => `
      <article class="home-booking">

        <div class="home-booking-title">
          ${esc(booking.service_name || 'Actividad')}
        </div>

        <div class="home-booking-date">
          🕒 ${hour(booking.starts_at)}
          · ${esc(booking.client_name || 'Cliente')}
          · ${Number(booking.participant_count || 1)}
          participante(s)
        </div>

        <span class="status ${esc(booking.status)}">
          ${
            booking.status === 'confirmed'
              ? 'Confirmada'
              : 'Solicitada'
          }
        </span>

      </article>
    `).join('');

  } catch (error) {
    console.error(
      'Error cargando agenda de hoy:',
      error
    );

    box.textContent =
      'No se pudo cargar la agenda.';
  }
}
 async function loadStaffHomeAlerts() {
  if (!allowed()) return;

  const box = document.getElementById('staffHomeAlerts');
  if (!box) return;

  box.textContent = 'Cargando avisos…';

  try {
    const { data, error } = await db
      .from('operational_alerts')
      .select('id,title,message,created_at')
      .eq('audience', 'internal')
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(3);

    if (error) throw error;

    const alerts = data || [];

    if (!alerts.length) {
      box.textContent = '✅ No tienes avisos pendientes.';
      return;
    }

    box.innerHTML = alerts.map(alert => `
      <div class="home-booking">
        <strong>${esc(alert.title || 'Aviso')}</strong>
        <div class="muted">
          ${esc(alert.message || '')}
        </div>
      </div>
    `).join('');

  } catch (error) {
    console.error('Error cargando avisos:', error);
    box.textContent = 'No se pudieron cargar los avisos.';
  }
}
  async function loadStaffPendingBookings() {
  if (!allowed()) return;

  const box = document.getElementById(
    'staffHomePending'
  );

  if (!box) return;

  box.textContent = 'Cargando reservas pendientes…';

  try {
    const { data, error } = await db
      .from('booking_schedule')
      .select('*')
      .in('status', [
        'pending',
        'pending_guarantee'
      ])
      .order('starts_at', {
        ascending: true
      })
      .limit(5);

    if (error) throw error;

    const bookings = data || [];

    if (!bookings.length) {
      box.textContent =
        '✅ No hay reservas pendientes.';
      return;
    }

    const formatBookingDate = value =>
      new Date(value).toLocaleString(
        'es-ES',
        {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit'
        }
      );

    box.innerHTML = bookings.map(booking => `
      <article class="home-booking">

        <div class="home-booking-title">
          ${esc(
            booking.service_name ||
            'Actividad'
          )}
        </div>

        <div class="home-booking-date">
          ${formatBookingDate(booking.starts_at)}
          · ${esc(
            booking.client_name ||
            'Cliente'
          )}
        </div>

        <span class="status pending">
          ${
            booking.status === 'pending_guarantee'
              ? 'Pendiente de garantía'
              : 'Pendiente de confirmación'
          }
        </span>

      </article>
    `).join('');

  } catch (error) {
    console.error(
      'Error cargando reservas pendientes:',
      error
    );

    box.textContent =
      'No se pudieron cargar las reservas pendientes.';
  }
}
  window.renderStaffHomeV2 = renderStaffHomeV2;

})();
