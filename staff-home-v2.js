(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * DASHBOARD COMPARTIDO V3.2
   *
   * Personal y Administración.
   *
   * Incluye:
   * - Horario del trabajador
   * - Agenda de hoy
   * - Avisos operativos
   * - Comunicaciones pendientes
   * - Jornadas sin registrar
   * - Reservas pendientes
   * - Accesos administrativos
   *
   * No modifica datos.
   */

  const ROLES = ['staff', 'admin'];

  /*
   * PERMISOS
   */

  function allowed() {
    return (
      state?.profile?.active === true &&
      ROLES.includes(state.profile.role)
    );
  }

  function isAdmin() {
    return (
      allowed() &&
      state.profile.role === 'admin'
    );
  }

  function isWorker() {
    return (
      allowed() &&
      state.profile.role === 'staff'
    );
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

  function notify(message) {
    if (typeof window.toast === 'function') {
      window.toast(message);
    } else {
      alert(message);
    }
  }

  function openModule(name, ...args) {
    if (!allowed()) return;

    const action = window[name];

    if (typeof action !== 'function') {
      console.warn(
        'Módulo no disponible:',
        name
      );

      notify(
        'Este módulo todavía no está disponible.'
      );

      return;
    }

    try {
      const result = action(...args);

      if (
        result &&
        typeof result.catch === 'function'
      ) {
        result.catch(error => {
          console.error(
            'Error abriendo módulo:',
            name,
            error
          );

          notify(
            'No se pudo abrir el módulo.'
          );
        });
      }

    } catch (error) {
      console.error(
        'Error abriendo módulo:',
        name,
        error
      );

      notify(
        'No se pudo abrir el módulo.'
      );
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

    return new Intl.DateTimeFormat(
      'es-ES',
      {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Madrid'
      }
    ).format(date);
  }

  function formatDateTime(value) {
    if (!value) return 'Sin fecha';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Sin fecha';
    }

    return new Intl.DateTimeFormat(
      'es-ES',
      {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Madrid'
      }
    ).format(date);
  }

  function formatWorkDate(value) {
    if (!value) return 'Sin fecha';

    const date = new Date(
      String(value).slice(0, 10) +
      'T12:00:00'
    );

    if (Number.isNaN(date.getTime())) {
      return 'Sin fecha';
    }

    return date.toLocaleDateString(
      'es-ES',
      {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      }
    );
  }

  /*
   * DASHBOARD PRINCIPAL
   */

  function renderStaffHomeV2() {
    if (!allowed()) return;

    window.staffManagementMenuActive = false;

    state.view = 'admin';

    const name = (
      state.profile?.full_name ||
      'Personal'
    ).split(' ')[0];

    const title =
      document.getElementById('pageTitle');

    if (title) {
      title.textContent = 'Inicio';
    }

    const dateLabel =
      new Date().toLocaleDateString(
        'es-ES',
        {
          weekday: 'long',
          day: 'numeric',
          month: 'long'
        }
      );

    /*
     * HORARIO EXCLUSIVO DEL TRABAJADOR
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
     * HERRAMIENTAS ADMINISTRATIVAS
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
              title="Pendiente de desarrollo"
            >
              📊 Informes de actividad
            </button>

          </div>

        </section>
      `
      : '';

    /*
     * CONSTRUIR INICIO
     */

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

        <!-- HORARIO STAFF -->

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

        <!-- AVISOS UNIFICADOS -->

        <section class="staff-home-section">

          <h3>🔔 Avisos</h3>

          <div
            id="staffHomeAlertSummary"
            class="notice"
            aria-live="polite"
          >
            Consultando avisos…
          </div>

          <div id="staffHomeAlerts">
            Cargando avisos operativos…
          </div>

          ${
            isAdmin()
              ? `
                <div
                  id="adminHomeTimeAlerts"
                  aria-live="polite"
                >
                  Consultando control horario…
                </div>
              `
              : ''
          }

          <div class="staff-home-actions">

            <button
              id="staffHomeOpenAlerts"
              class="secondary"
              type="button"
            >
              🔔 Ver bandeja de avisos
            </button>

            ${
              isAdmin()
                ? `
                  <button
                    id="adminHomeTimeAlertsButton"
                    class="secondary hidden"
                    type="button"
                  >
                    🕒 Gestión de personal
                  </button>
                `
                : ''
            }

          </div>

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
      document.getElementById(
        'staffHomeTime'
      );

    if (timeButton) {
      timeButton.onclick = () =>
        openModule(
          'openStaffTimeControl'
        );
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
      openModule(
        'openAdminPhoneBooking'
      );

    document.getElementById(
      'staffHomeOpenAlerts'
    ).onclick = () =>
      openModule(
        'openAdminAlerts'
      );

    document.getElementById(
      'staffHomeAllBookings'
    ).onclick = () =>
      openModule(
        'openAdminBookings',
        'all'
      );

    document.getElementById(
      'staffHomeConfirmed'
    ).onclick = () =>
      openModule(
        'openAdminBookings',
        'confirmed'
      );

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
          openModule(
            'openStaffManagementMenu'
          );
      }

      const timeAlertsButton =
        document.getElementById(
          'adminHomeTimeAlertsButton'
        );

      if (timeAlertsButton) {
        timeAlertsButton.onclick = () =>
          openModule(
            'openStaffManagementMenu'
          );
      }
    }

    /*
     * CARGAR DATOS
     */

    if (isWorker()) {
      loadTodayHours();
    }

    loadTodayAgenda();
    loadUnifiedAlerts();
    loadStaffPendingBookings();
  }

  /*
   * HORARIO DEL TRABAJADOR
   */

  async function loadTodayHours() {
    if (!isWorker()) return;

    const box =
      document.getElementById(
        'staffHomeTodayHours'
      );

    if (!box) return;

    const dateKey =
      localDateKey(new Date());

    try {
      const { data, error } = await db.rpc(
        'staff_get_my_week_control',
        {
          p_week_date: dateKey
        }
      );

      if (error) throw error;

      const row = (data || []).find(
        item =>
          String(item.work_date).slice(0, 10) ===
          dateKey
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
        value
          ? String(value).slice(0, 5)
          : '';

      const start1 =
        shortTime(row.expected_start_1);

      const end1 =
        shortTime(row.expected_end_1);

      if (!start1 || !end1) {
        box.textContent =
          'Sin horario previsto.';
        return;
      }

      let hours =
        `${start1} – ${end1}`;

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

    const tomorrow =
      new Date(today);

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

      const bookings =
        data || [];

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
              ${safeHtml(
                booking.service_name ||
                'Actividad'
              )}
            </div>

            <div class="home-booking-date">
              🕒 ${formatHour(
                booking.starts_at
              )}

              · ${safeHtml(
                booking.client_name ||
                'Cliente'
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
   * AVISOS UNIFICADOS
   *
   * ADMIN:
   * - Avisos internos
   * - Comunicaciones de clientes
   * - Jornadas sin registrar
   *
   * STAFF:
   * - Avisos internos
   *
   * No se insertan registros.
   */

  async function loadUnifiedAlerts() {
    if (!allowed()) return;

    const box =
      document.getElementById(
        'staffHomeAlerts'
      );

    const summary =
      document.getElementById(
        'staffHomeAlertSummary'
      );

    const timeBox =
      document.getElementById(
        'adminHomeTimeAlerts'
      );

    if (!box || !summary) return;

    const adminMode = isAdmin();

    /*
     * Ejecutar consultas.
     *
     * Para el administrador consultamos
     * todas las audiencias pendientes.
     *
     * Para el trabajador consultamos
     * únicamente avisos internos.
     */

    const operationalQuery = db
      .from('operational_alerts')
      .select(
        'id,title,message,created_at,audience,status',
        { count: 'exact' }
      )
      .eq('status', 'pending')
      .order(
        'created_at',
        { ascending: false }
      )
      .limit(5);

    if (!adminMode) {
      operationalQuery.eq(
        'audience',
        'internal'
      );
    }

    const requests = [
      operationalQuery
    ];

    if (adminMode) {
      requests.push(
        db.rpc(
          'admin_get_missing_staff_time_records'
        )
      );
    }

    const results =
      await Promise.allSettled(requests);

    /*
     * AVISOS OPERATIVOS
     */

    let operationalCount = 0;
    let timeCount = 0;

    let operationalOk = false;
    let timeOk = !adminMode;

    const operationalResult =
      results[0];

    if (
      operationalResult.status === 'fulfilled' &&
      !operationalResult.value.error
    ) {
      operationalOk = true;

      const response =
        operationalResult.value;

      const alerts =
        response.data || [];

      operationalCount =
        response.count ?? alerts.length;

      if (!box.isConnected) return;

      if (!alerts.length) {
        box.innerHTML = `
          <p class="muted">
            ✅ No hay avisos operativos pendientes.
          </p>
        `;
      } else {
        box.innerHTML = alerts.map(
          alert => `

            <article class="home-booking">

              <div class="home-booking-title">
                ${
                  alert.audience === 'internal'
                    ? '🔒'
                    : '👤'
                }

                ${safeHtml(
                  alert.title || 'Aviso'
                )}
              </div>

              <div class="muted">
                ${safeHtml(
                  alert.message || ''
                )}
              </div>

              <div
                class="home-booking-date"
                style="margin-top:7px"
              >
                ${formatDateTime(
                  alert.created_at
                )}
              </div>

              <span class="status pending">
                Pendiente
              </span>

            </article>

          `
        ).join('');
      }

    } else {
      console.error(
        'Error cargando avisos operativos:',
        operationalResult.status === 'fulfilled'
          ? operationalResult.value.error
          : operationalResult.reason
      );

      if (box.isConnected) {
        box.textContent =
          'No se pudieron consultar los avisos operativos.';
      }
    }

    /*
     * JORNADAS SIN REGISTRAR
     *
     * Exclusivo de administración.
     */

    if (adminMode && timeBox) {

      const timeResult =
        results[1];

      if (
        timeResult?.status === 'fulfilled' &&
        !timeResult.value.error
      ) {
        timeOk = true;

        const missing =
          timeResult.value.data || [];

        timeCount = missing.length;

        if (!timeBox.isConnected) return;

        if (!missing.length) {
          timeBox.innerHTML = `
            <p class="muted">
              ✅ No hay jornadas pendientes
              de registrar en el periodo consultado.
            </p>
          `;

        } else {

          /*
           * Mostrar hasta cinco incidencias.
           *
           * El total se conserva en el resumen.
           */

          const visible =
            missing.slice(0, 5);

          timeBox.innerHTML = `
            <div
              class="notice"
              style="margin-top:14px"
            >
              <strong>
                🕒 ${timeCount}
                jornada(s) sin registrar
              </strong>

              <div class="muted">
                Control horario del personal
              </div>
            </div>

            ${visible.map(item => `

              <article class="home-booking">

                <div class="home-booking-title">
                  ⚠️ ${safeHtml(
                    item.full_name ||
                    'Trabajador'
                  )}
                </div>

                <div class="home-booking-date">
                  📅 ${formatWorkDate(
                    item.work_date
                  )}

                  · ${Math.round(
                    Number(
                      item.expected_minutes || 0
                    )
                  )} minutos previstos
                </div>

                <span class="status pending">
                  ${
                    item.issue_type ===
                    'partial_absence'
                      ? 'Permiso parcial sin registro'
                      : 'Jornada sin registrar'
                  }
                </span>

              </article>

            `).join('')}

            ${
              timeCount > visible.length
                ? `
                  <p class="muted">
                    Y ${
                      timeCount - visible.length
                    } jornada(s) más.
                  </p>
                `
                : ''
            }
          `;

          const button =
            document.getElementById(
              'adminHomeTimeAlertsButton'
            );

          if (button) {
            button.classList.remove(
              'hidden'
            );
          }
        }

      } else {

        console.error(
          'Error consultando control horario:',
          timeResult?.status === 'fulfilled'
            ? timeResult.value.error
            : timeResult?.reason
        );

        if (timeBox.isConnected) {
          timeBox.textContent =
            'No se pudieron consultar las jornadas pendientes.';
        }
      }
    }

    /*
     * RESUMEN GENERAL
     *
     * No mostramos cero incidencias
     * cuando una consulta ha fallado.
     */

    if (!summary.isConnected) return;

    if (operationalOk && timeOk) {

      const total =
        operationalCount + timeCount;

      if (total === 0) {
        summary.innerHTML = `
          <strong>
            ✅ Todo al día
          </strong>

          <div>
            No hay avisos pendientes.
          </div>
        `;

      } else {

        summary.innerHTML = `
          <strong>
            🔔 ${total}
            aviso(s) pendiente(s)
          </strong>

          <div style="margin-top:6px">
            📩 ${operationalCount}
            aviso(s) operativos
          </div>

          ${
            adminMode
              ? `
                <div>
                  🕒 ${timeCount}
                  jornada(s) sin registrar
                </div>
              `
              : ''
          }
        `;
      }

    } else {

      summary.innerHTML = `
        <strong>
          ⚠️ Consulta incompleta
        </strong>

        <div>
          No se han podido comprobar
          todos los avisos.
        </div>

        ${
          operationalOk
            ? `
              <div>
                📩 ${operationalCount}
                avisos operativos consultados.
              </div>
            `
            : ''
        }

        ${
          adminMode && timeOk
            ? `
              <div>
                🕒 ${timeCount}
                jornadas pendientes detectadas.
              </div>
            `
            : ''
        }
      `;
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

      const bookings =
        data || [];

      if (!bookings.length) {
        box.textContent =
          '✅ No hay reservas pendientes.';
        return;
      }

      box.innerHTML = bookings.map(
        booking => `

          <article class="home-booking">

            <div class="home-booking-title">
              ${safeHtml(
                booking.service_name ||
                'Actividad'
              )}
            </div>

            <div class="home-booking-date">
              ${formatDateTime(
                booking.starts_at
              )}

              · ${safeHtml(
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
