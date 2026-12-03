(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * Inicio del personal V2
   *
   * Diseño visual y conexiones con
   * los módulos existentes.
   *
   * No se activa automáticamente.
   */

  const STAFF_ROLE = 'staff';

  function allowed() {
    return (
      state?.profile?.role === STAFF_ROLE &&
      state.profile.active === true
    );
  }

  function openModule(actionName, ...args) {
    if (!allowed()) return;

    const action = window[actionName];

    if (typeof action !== 'function') {
      toast('Este módulo no está disponible.');
      return;
    }

    action(...args);
  }

  /*
   * Abrir módulos que actualmente
   * funcionan mediante botones de Gestión.
   *
   * Reconstruimos Gestión antes de buscar
   * el botón, porque el nuevo inicio
   * sustituye el contenido anterior.
   */

  function openExistingModule(buttonId) {
    if (!allowed()) return;

    window.staffManagementMenuActive = false;

    setView('admin');

    let attempts = 0;

    const timer = setInterval(() => {
      attempts++;

      const button =
        document.getElementById(buttonId);

      if (button && !button.disabled) {
        clearInterval(timer);
        button.click();
        return;
      }

      if (attempts >= 30) {
        clearInterval(timer);

        toast(
          'No se pudo abrir el módulo solicitado.'
        );
      }
    }, 150);
  }

  /*
   * Formato de fecha local.
   */

  function localDateKey(date) {
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-');
  }

  function formatHour(value) {
    return new Intl.DateTimeFormat(
      'es-ES',
      {
        hour: '2-digit',
        minute: '2-digit'
      }
    ).format(new Date(value));
  }

  /*
   * INICIO DEL PERSONAL
   */

  function renderStaffHomeV2() {
    if (!allowed()) return;

    window.staffManagementMenuActive = false;

    const name = (
      state.profile?.full_name ||
      'Personal'
    ).split(' ')[0];

    $('#pageTitle').textContent = 'Inicio';

    content.innerHTML = `
      <div class="staff-home-v2">

        <section class="staff-home-hero">
          <h2>¡Hola, ${esc(name)}!</h2>
          <p>Tu día en la Hípica de Llívia</p>
        </section>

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

        <section class="staff-home-section">

          <div class="home-section-header">
            <h3>📅 Tu agenda de hoy</h3>
          </div>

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

        <section class="staff-home-section">

          <h3>🔔 Avisos</h3>

          <div id="staffHomeAlerts">
            Cargando avisos…
          </div>

          <button
            id="staffHomeOpenAlerts"
            class="secondary"
            type="button"
          >
            Ver bandeja de avisos
          </button>

        </section>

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

        <section class="staff-home-section">

          <h3>Accesos rápidos</h3>

          <div class="staff-home-shortcuts">

            <button
              data-staff-button="openClients"
              type="button"
            >
              👥 Clientes
            </button>

            <button
              data-staff-button="openHorseDirectory"
              type="button"
            >
              🐴 Caballos
            </button>

            <button
              data-staff-button="openPasses"
              type="button"
            >
              🎟️ Bonos
            </button>

            <button
              data-staff-button="openAdminConsents"
              type="button"
            >
              📄 Consentimientos
            </button>

            <button
              data-staff-button="adminChargeHistory"
              type="button"
            >
              💳 Histórico de cobros
            </button>

          </div>

        </section>

      </div>
    `;

    /*
     * ACCIONES PRINCIPALES
     */

    $('#staffHomeTime').onclick = () =>
      openModule('openStaffTimeControl');

    $('#staffHomeCalendar').onclick = () =>
      openModule(
        'openAdminCalendarAtDate',
        null,
        'today'
      );

    $('#staffHomeNewBooking').onclick = () =>
      openModule('openAdminPhoneBooking');

    $('#staffHomeOpenAlerts').onclick = () =>
      openModule('openAdminAlerts');

    $('#staffHomeAllBookings').onclick = () =>
      openModule('openAdminBookings', 'all');

    $('#staffHomeConfirmed').onclick = () =>
      openModule(
        'openAdminBookings',
        'confirmed'
      );

    /*
     * ACCESOS RÁPIDOS
     */

    content.querySelectorAll(
      '[data-staff-button]'
    ).forEach(button => {

      button.onclick = () => {
        openExistingModule(
          button.dataset.staffButton
        );
      };

    });

    /*
     * CARGAR DATOS REALES
     */

    loadTodayHours();
    loadTodayAgenda();
    loadStaffHomeAlerts();
    loadStaffPendingBookings();
  }

  /*
   * HORARIO DE HOY
   */

  async function loadTodayHours() {
    if (!allowed()) return;

    const box = $('#staffHomeTodayHours');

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
        box.textContent =
          'Sin horario previsto.';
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

    const box = $('#staffHomeAgenda');

    if (!box) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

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

      box.innerHTML = bookings.map(
        booking => `

          <article class="home-booking">

            <div class="home-booking-title">
              ${esc(
                booking.service_name ||
                'Actividad'
              )}
            </div>

            <div class="home-booking-date">

              🕒 ${formatHour(
                booking.starts_at
              )}

              · ${esc(
                booking.client_name ||
                'Cliente'
              )}

              · ${Number(
                booking.participant_count || 1
              )} participante(s)

            </div>

            <span class="status ${
              esc(booking.status)
            }">

              ${
                booking.status === 'confirmed'
                  ? 'Confirmada'
                  : 'Solicitada'
              }

            </span>

          </article>

        `
      ).join('');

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

    const box = $('#staffHomeAlerts');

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
          '✅ No hay avisos pendientes.';
        return;
      }

      box.innerHTML = alerts.map(
        alert => `

          <article class="home-booking">

            <strong>
              ${esc(
                alert.title || 'Aviso'
              )}
            </strong>

            <div class="muted">
              ${esc(
                alert.message || ''
              )}
            </div>

          </article>

        `
      ).join('');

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

    const box = $('#staffHomePending');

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

      const formatDate = value =>
        new Date(value).toLocaleString(
          'es-ES',
          {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
          }
        );

      box.innerHTML = bookings.map(
        booking => `

          <article class="home-booking">

            <div class="home-booking-title">
              ${esc(
                booking.service_name ||
                'Actividad'
              )}
            </div>

            <div class="home-booking-date">

              ${formatDate(
                booking.starts_at
              )}

              · ${esc(
                booking.client_name ||
                'Cliente'
              )}

            </div>

            <span class="status pending">

              ${
                booking.status ===
                'pending_guarantee'
                  ? 'Pendiente de garantía'
                  : 'Pendiente de confirmación'
              }

            </span>

          </article>

        `
      ).join('');

    } catch (error) {
      console.error(
        'Error cargando reservas pendientes:',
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
   *
   * La pantalla se activará posteriormente,
   * cuando integremos la navegación.
   */

  window.renderStaffHomeV2 =
    renderStaffHomeV2;

})();
