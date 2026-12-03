(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * DASHBOARD COMPARTIDO V3.0
   *
   * Roles:
   * - staff
   * - admin
   *
   * Conserva las consultas existentes.
   * No modifica datos de negocio.
   *
   * Activación administrativa pendiente
   * de adaptar la navegación.
   */

  const ROLES = ['staff', 'admin'];

  function allowed() {
    return (
      state?.profile?.active === true &&
      ROLES.includes(state.profile.role)
    );
  }

  function isAdmin() {
    return state?.profile?.role === 'admin';
  }

  function isWorker() {
    return state?.profile?.role === 'staff';
  }

  /*
   * UTILIDADES
   */

  function safeHtml(value) {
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

  function openModule(name, ...args) {
    if (!allowed()) return;

    const action = window[name];

    if (typeof action !== 'function') {
      console.warn('Módulo no disponible:', name);
      toast('Este módulo todavía no está disponible.');
      return;
    }

    try {
      const result = action(...args);

      if (result && typeof result.catch === 'function') {
        result.catch(error => {
          console.error(
            'Error abriendo módulo:',
            name,
            error
          );

          toast('No se pudo abrir el módulo.');
        });
      }

    } catch (error) {
      console.error(
        'Error abriendo módulo:',
        name,
        error
      );

      toast('No se pudo abrir el módulo.');
    }
  }

  function localDateKey(date) {
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-');
  }

  function formatHour(value) {
    if (!value) return '--:--';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '--:--';
    }

    return new Intl.DateTimeFormat('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Madrid'
    }).format(date);
  }

  function formatDateTime(value) {
    if (!value) return 'Sin fecha';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Sin fecha';
    }

    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Madrid'
    }).format(date);
  }

  /*
   * DASHBOARD PRINCIPAL
   */

  function renderStaffHomeV2() {
    if (!allowed()) return;

    window.staffManagementMenuActive = false;

    /*
     * Conservamos la vista admin porque
     * los módulos existentes la utilizan.
     */

    state.view = 'admin';

    const name = (
      state.profile?.full_name ||
      'Personal'
    ).split(' ')[0];

    const title = document.getElementById('pageTitle');

    if (title) {
      title.textContent = 'Inicio';
    }

    const today = new Date();

    const dateLabel = today.toLocaleDateString(
      'es-ES',
      {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      }
    );

    /*
     * Tarjeta exclusiva del trabajador.
     */

    const workerHoursHtml = isWorker()
      ? `
        <section class="staff-home-section">

          <h3>🕒 Horario de hoy</h3>

          <div
            id="staffHomeTodayHours"
            class="muted"
          >
            Cargando horario…
          </div>

          <button
            id="staffHomeTime"
            class="primary"
            type="button"
          >
            Registrar jornada
          </button>

        </section>
      `
      : '';

    /*
     * Herramientas exclusivas de administración.
     *
     * Los informes se habilitarán cuando
     * exista el módulo correspondiente.
     */

    const adminToolsHtml = isAdmin()
      ? `
        <section class="staff-home-section">

          <h3>⚙️ Administración</h3>

          <div class="staff-home-actions">

            <button
              id="adminHomePersonnel"
              class="secondary"
              type="button"
            >
              👥 Gestión de personal
            </button>

            <button
              id="adminHomeReports"
              class="secondary"
              type="button"
              disabled
              title="Módulo pendiente de desarrollo"
            >
              📊 Informes de actividad
            </button>

          </div>

        </section>
      `
      : '';

    content.innerHTML = `
      <div class="staff-home-v2">

        <!-- CABECERA -->

        <section class="staff-home-hero">

          <h2>
            ¡Hola, ${safeHtml(name)}!
          </h2>

          <p>
            ${
              isAdmin()
                ? 'Administración de la Hípica de Llívia'
                : 'Tu día en la Hípica de Llívia'
            }
          </p>

          <p>
            ${safeHtml(dateLabel)}
          </p>

        </section>

        <!-- HORARIO EXCLUSIVO STAFF -->

        ${workerHoursHtml}

        <!-- AGENDA -->

        <section class="staff-home-section">

          <h3>📅 Agenda de hoy</h3>

          <div id="staffHomeAgenda">
            Cargando agenda…
          </div>

          <div class="staff-home-actions">

            <button
              id="staffHomeCalendar"
              class="secondary"
              type="button"
            >
              Ver calendario
            </button>

            <button
              id="staffHomeNewBooking"
              class="secondary"
              type="button"
            >
              + Nueva reserva
            </button>

          </div>

        </section>

        <!-- AVISOS -->

        <section class="staff-home-section">

          <h3>🔔 Avisos</h3>

          <div id="staffHomeAlerts">
            Cargando avisos…
          </div>

          ${
            isAdmin()
              ? `
                <div
                  id="adminHomeTimeAlerts"
                  class="notice"
                >
                  El control de jornadas pendientes
                  se incorporará aquí.
                </div>
              `
              : ''
          }

          <button
            id="staffHomeOpenAlerts"
            class="secondary"
            type="button"
          >
            Ver bandeja de avisos
          </button>

        </section>

        <!-- RESERVAS PENDIENTES -->

        <section class="staff-home-section">

          <h3>🟠 Reservas pendientes</h3>

          <div id="staffHomePending">
            Cargando reservas…
          </div>

          <div class="staff-home-actions">

            <button
              id="staffHomeAllBookings"
              class="secondary"
              type="button"
            >
              Ver todas
            </button>

            <button
              id="staffHomeConfirmed"
              class="secondary"
              type="button"
            >
              Ver confirmadas
            </button>

          </div>

        </section>

        <!-- ADMINISTRACIÓN -->

        ${adminToolsHtml}

      </div>
    `;

    /*
     * ACCIONES COMUNES
     */

    const timeButton =
      document.getElementById('staffHomeTime');

    if (timeButton) {
      timeButton.onclick = () =>
        openModule('openStaffTimeControl');
    }

    document.getElementById(
      'staffHomeCalendar'
    ).onclick = () =>
      openModule(
        'openAdminCalendarAtDate',
        null,
        'today'
      );

    document.getElementById(
      'staffHomeNewBooking'
    ).onclick = () =>
      openModule('openAdminPhoneBooking');

    document.getElementById(
      'staffHomeOpenAlerts'
    ).onclick = () =>
      openModule('openAdminAlerts');

    document.getElementById(
      'staffHomeAllBookings'
    ).onclick = () =>
      openModule('openAdminBookings', 'all');

    document.getElementById(
      'staffHomeConfirmed'
    ).onclick = () =>
      openModule('openAdminBookings', 'confirmed');

    /*
     * ACCIONES ADMINISTRATIVAS
     */

    if (isAdmin()) {

      const personnelButton =
        document.getElementById(
          'adminHomePersonnel'
        );

      if (personnelButton) {
        personnelButton.onclick = () =>
          openModule('openStaffManagementMenu');
      }

    }

    /*
     * CARGAR INFORMACIÓN
     */

    if (isWorker()) {
      loadTodayHours();
    }

    loadTodayAgenda();
    loadStaffHomeAlerts();
    loadStaffPendingBookings();
  }

  /*
   * HORARIO DEL TRABAJADOR
   */

  async function loadTodayHours() {
    if (!isWorker() || !allowed()) return;

    const box =
      document.getElementById(
        'staffHomeTodayHours'
      );

    if (!box) return;

    const dateKey = localDateKey(new Date());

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

      if (!box.isConnected) return;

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

      const start1 =
        shortTime(row.expected_start_1);

      const end1 =
        shortTime(row.expected_end_1);

      if (!start1 || !end1) {
        box.textContent = 'Sin horario previsto.';
        return;
      }

      let hours = `${start1} – ${end1}`;

      if (
        row.expected_start_2 &&
        row.expected_end_2
      ) {
        hours +=
          ' · ' +
          shortTime(row.expected_start_2) +
          ' – ' +
          shortTime(row.expected_end_2);
      }

      box.textContent =
        'Horario previsto: ' + hours;

    } catch (error) {
      console.error(
        'Error cargando horario:',
        error
      );

      if (box.isConnected) {
        box.textContent =
          'No se pudo consultar el horario.';
      }
    }
  }

  /*
   * AGENDA DE HOY
   */

  async function loadTodayAgenda() {
    if (!allowed()) return;

    const box =
      document.getElementById(
        'staffHomeAgenda'
      );

    if (!box) return;

    const today = new Date();

    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);

    tomorrow.setDate(
      tomorrow.getDate() + 1
    );

    try {
      const { data, error } = await db
        .from('booking_schedule')
        .select('*')
        .in('status', [
          'pending',
          'confirmed'
        ])
        .gte(
          'starts_at',
          today.toISOString()
        )
        .lt(
          'starts_at',
          tomorrow.toISOString()
        )
        .order(
          'starts_at',
          { ascending: true }
        );

      if (error) throw error;

      if (!box.isConnected) return;

      const bookings = data || [];

      if (!bookings.length) {
        box.innerHTML = `
          <p class="muted">
            No hay actividades previstas para hoy.
          </p>
        `;
        return;
      }

      box.innerHTML = bookings.map(booking => `
        <article class="home-booking">

          <div class="home-booking-title">
            ${safeHtml(
              booking.service_name || 'Actividad'
            )}
          </div>

          <div class="home-booking-date">
            🕒 ${formatHour(booking.starts_at)}
            · ${safeHtml(
              booking.client_name || 'Cliente'
            )}
            · ${Number(
              booking.participant_count || 1
            )} participante(s)
          </div>

          <span class="status ${
            booking.status === 'confirmed'
              ? 'confirmed'
              : 'pending'
          }">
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
        'Error cargando agenda:',
        error
      );

      if (box.isConnected) {
        box.textContent =
          'No se pudo cargar la agenda.';
      }
    }
  }

  /*
   * AVISOS OPERATIVOS
   */

  async function loadStaffHomeAlerts() {
    if (!allowed()) return;

    const box =
      document.getElementById(
        'staffHomeAlerts'
      );

    if (!box) return;

    try {
      const { data, error } = await db
        .from('operational_alerts')
        .select(
          'id,title,message,created_at'
        )
        .eq('audience', 'internal')
        .eq('status', 'pending')
        .order(
          'created_at',
          { ascending: false }
        )
        .limit(3);

      if (error) throw error;

      if (!box.isConnected) return;

      const alerts = data || [];

      if (!alerts.length) {
        box.textContent =
          '✅ No hay avisos operativos pendientes.';
        return;
      }

      box.innerHTML = alerts.map(alert => `
        <article class="home-booking">

          <strong>
            ${safeHtml(alert.title || 'Aviso')}
          </strong>

          <div class="muted">
            ${safeHtml(alert.message || '')}
          </div>

        </article>
      `).join('');

    } catch (error) {
      console.error(
        'Error cargando avisos:',
        error
      );

      if (box.isConnected) {
        box.textContent =
          'No se pudieron cargar los avisos.';
      }
    }
  }

  /*
   * RESERVAS PENDIENTES
   */

  async function loadStaffPendingBookings() {
    if (!allowed()) return;

    const box =
      document.getElementById(
        'staffHomePending'
      );

    if (!box) return;

    try {
      const { data, error } = await db
        .from('booking_schedule')
        .select('*')
        .in('status', [
          'pending',
          'pending_guarantee'
        ])
        .order(
          'starts_at',
          { ascending: true }
        )
        .limit(5);

      if (error) throw error;

      if (!box.isConnected) return;

      const bookings = data || [];

      if (!bookings.length) {
        box.textContent =
          '✅ No hay reservas pendientes.';
        return;
      }

      box.innerHTML = bookings.map(booking => `
        <article class="home-booking">

          <div class="home-booking-title">
            ${safeHtml(
              booking.service_name || 'Actividad'
            )}
          </div>

          <div class="home-booking-date">
            ${formatDateTime(booking.starts_at)}
            · ${safeHtml(
              booking.client_name || 'Cliente'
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
        'Error cargando reservas:',
        error
      );

      if (box.isConnected) {
        box.textContent =
          'No se pudieron cargar las reservas.';
      }
    }
  }

  /*
   * FUNCIÓN PÚBLICA
   */

  window.renderStaffHomeV2 =
    renderStaffHomeV2;

})();
