(() => {
  'use strict';

  /*
   * ==========================================
   * HÍPICA DE LLÍVIA
   * DASHBOARD COMPARTIDO V3.7
   * ==========================================
   *
   * CLIENTE: navegación independiente.
   *
   * STAFF:
   * - Horario de hoy.
   * - Agenda.
   * - Avisos.
   * - Reservas.
   *
   * ADMIN:
   * - Agenda.
   * - Avisos.
   * - Reservas.
   * - Gestión de personal.
   * - Informes (pendientes).
   *
   * MEJORAS V3.7:
   * - Indicadores compactos.
   * - Grupos plegados.
   * - Consentimientos unificados visualmente.
   * - Botones de gestión compactos.
   *
   * No modifica datos de negocio.
   */

  const ROLES = ['staff', 'admin'];

  const EXCLUDED_ALERT_TYPES = [
    'booking_confirmed',
    'booking_created_confirmed',
    'booking_reminder_24h'
  ];

  const RESOLVED_CONSENTS = [
    'accepted',
    'accepted_paper'
  ];

  /*
   * ==========================================
   * PERMISOS
   * ==========================================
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
   * ==========================================
   * UTILIDADES
   * ==========================================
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
    } else if (typeof toast === 'function') {
      toast(message);
    } else {
      alert(message);
    }
  }

  function openModule(name, ...args) {
    if (!allowed()) return false;

    const action = window[name];

    if (typeof action !== 'function') {
      console.warn(
        'Módulo no disponible:',
        name
      );

      notify('Este módulo no está disponible.');
      return false;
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

          notify('No se pudo abrir el módulo.');
        });
      }

      return true;

    } catch (error) {
      console.error(
        'Error abriendo módulo:',
        name,
        error
      );

      notify('No se pudo abrir el módulo.');
      return false;
    }
  }

  function safeNumber(value, fallback = 0) {
    const number = Number(value);

    return Number.isFinite(number) && number >= 0
      ? number
      : fallback;
  }

  function madridDateKey(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    const parts = new Intl.DateTimeFormat(
      'en-GB',
      {
        timeZone: 'Europe/Madrid',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }
    ).formatToParts(date);

    const values = Object.fromEntries(
      parts.map(part => [
        part.type,
        part.value
      ])
    );

    return [
      values.year,
      values.month,
      values.day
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
   * ==========================================
   * NAVEGACIÓN
   * ==========================================
   */

  function openBookingFromHome(bookingId) {
    if (!bookingId) {
      notify('No se pudo identificar la reserva.');
      return;
    }

    openModule(
      'openBookingDetailFromHome',
      bookingId
    );
  }

  function openPendingManagement() {
    openModule(
      'openAdminBookings',
      'pending'
    );
  }

  /*
   * ==========================================
   * ESTILOS AGENDA V3.7
   * ==========================================
   */

  function installAgendaStyles() {
    const STYLE_ID = 'staffAgendaV36Styles';

    let style = document.getElementById(
      STYLE_ID
    );

    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      document.head.appendChild(style);
    }

    /*
     * Actualizamos el contenido aunque
     * el elemento ya exista.
     */

    style.textContent = `

      /* SESIÓN */

      .staff-agenda-session {
        margin: 12px 0;
        padding: 13px;

        background: #f7f9f7;

        border: 1px solid #e5ede7;
        border-radius: 15px;
      }

      .staff-agenda-session h4 {
        margin: 0 0 4px;

        color: #214d3d;

        font-size: 16px;
        font-weight: 800;
      }

      .staff-agenda-duration {
        font-size: 12px;
        color: #66756d;
      }

      /* CUATRO INDICADORES EN UNA FILA */

      .staff-agenda-metrics {
        display: grid;

        grid-template-columns:
          repeat(4, minmax(0, 1fr));

        gap: 5px;
        margin: 10px 0;
      }

      .staff-agenda-metric {
        min-width: 0;

        background: #ffffff;

        border: 1px solid #e5ede7;
        border-radius: 9px;

        padding: 8px 3px;

        font-size: 10px;
        line-height: 1.25;

        text-align: center;

        overflow-wrap: anywhere;
      }

      .staff-agenda-metric strong {
        display: block;

        color: #214d3d;

        font-size: 18px;
        font-weight: 800;

        margin-bottom: 3px;
      }

      /* SEMÁFORO */

      .staff-agenda-consents {
        margin: 9px 0;

        padding: 9px 11px;

        border-radius: 10px;

        font-size: 12px;
        font-weight: 750;
        line-height: 1.4;
      }

      .staff-agenda-consents.complete {
        background: #daf6e5;
        color: #176b3a;
      }

      .staff-agenda-consents.pending,
      .staff-agenda-consents.review {
        background: #fff1c7;
        color: #805600;
      }

      .staff-agenda-consents.unknown {
        background: #e8edf0;
        color: #46525b;
      }

      /* GRUPOS */

      .staff-agenda-groups {
        margin-top: 8px;
      }

      .staff-agenda-groups summary {
        cursor: pointer;

        color: #214d3d;

        font-size: 13px;
        font-weight: 750;

        padding: 8px 0;
      }

      .staff-agenda-group {
        background: white;

        border: 1px solid #e5ede7;
        border-radius: 11px;

        padding: 11px;

        margin-top: 8px;
      }

      .staff-agenda-group strong {
        color: #214d3d;
      }

      .staff-agenda-group .muted {
        font-size: 12px;
        margin-top: 5px;
      }

      .staff-agenda-group .secondary {
        width: auto;
        min-height: 36px;

        margin-top: 8px;

        padding: 7px 12px;

        font-size: 12px;
      }

      /* RESERVAS PENDIENTES */

      .staff-home-v2 .home-booking {
        padding: 11px 0;
      }

      .staff-home-v2
      [data-home-manage-booking] {
        width: auto;

        min-height: 34px;

        padding: 6px 11px;

        font-size: 12px;
        font-weight: 700;

        border-radius: 9px;

        margin: 0;
      }

      .staff-home-v2
      .home-booking .admin-actions {
        margin-top: 8px;
      }

      /* MÓVILES PEQUEÑOS */

      @media (max-width: 360px) {

        .staff-agenda-session {
          padding: 10px;
        }

        .staff-agenda-metrics {
          gap: 4px;
        }

        .staff-agenda-metric {
          padding: 7px 2px;
          font-size: 9px;
        }

        .staff-agenda-metric strong {
          font-size: 17px;
        }

      }

    `;
  }

  /*
   * ==========================================
   * DASHBOARD PRINCIPAL
   * ==========================================
   */

  function renderStaffHomeV2() {
    if (!allowed()) return;

    window.staffManagementMenuActive = false;

    state.view = 'admin';

    installAgendaStyles();

    const name = (
      state.profile?.full_name ||
      'Personal'
    ).split(' ')[0];

    const title = document.getElementById(
      'pageTitle'
    );

    if (title) {
      title.textContent = 'Inicio';
    }

    const dateLabel =
      new Date().toLocaleDateString(
        'es-ES',
        {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          timeZone: 'Europe/Madrid'
        }
      );

    /*
     * HORARIO STAFF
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
     * ADMINISTRACIÓN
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
              Gestión de personal
            </button>

            <button
  id="adminHomeReports"
  class="secondary"
  type="button"
>
  📊 Informes de actividad
</button>

          </div>

        </section>
      `
      : '';

    /*
     * CONTENIDO
     */

    content.innerHTML = `
      <div class="staff-home-v2">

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

          <p>${safeHtml(dateLabel)}</p>

        </section>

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

          <div
            id="staffHomeAlertSummary"
            class="notice"
            aria-live="polite"
          >
            Consultando avisos…
          </div>

          <div id="staffHomeAlerts">
            Cargando avisos…
          </div>

          ${
            isAdmin()
              ? `
                <div id="adminHomeTimeAlerts">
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
              Ver bandeja de avisos
            </button>

            ${
              isAdmin()
                ? `
                  <button
                    id="adminHomeTimeAlertsButton"
                    class="secondary hidden"
                    type="button"
                  >
                    Gestión de personal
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

        ${adminToolsHtml}

      </div>
    `;

    /*
     * ACCIONES
     */

    const timeButton =
      document.getElementById(
        'staffHomeTime'
      );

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

    if (isAdmin()) {

      const personnel =
        document.getElementById(
          'adminHomePersonnel'
        );
const reports =
  document.getElementById(
    'adminHomeReports'
  );

if (reports) {
  reports.onclick = () =>
    openModule(
      'openAdminActivityReport'
    );
}

      if (personnel) {
        personnel.onclick = () =>
          openModule(
            'openStaffManagementMenu'
          );
      }

      const timeAlerts =
        document.getElementById(
          'adminHomeTimeAlertsButton'
        );

      if (timeAlerts) {
        timeAlerts.onclick = () =>
          openModule(
            'openStaffManagementMenu'
          );
      }
    }

    /*
     * CARGAR INFORMACIÓN
     */

    if (isWorker()) {
      loadTodayHours();
    }

    loadTodayAgenda();
    loadUnifiedAlerts();
    loadStaffPendingBookings();
  }

  /*
   * ==========================================
   * HORARIO DEL TRABAJADOR
   * ==========================================
   */

  async function loadTodayHours() {
    if (!isWorker()) return;

    const box =
      document.getElementById(
        'staffHomeTodayHours'
      );

    if (!box) return;

    const dateKey =
      madridDateKey(new Date());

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
   * ==========================================
   * CONSENTIMIENTOS
   * ==========================================
   */

  async function loadBookingConsentStatus(
    bookingId
  ) {
    if (!bookingId) {
      return {
        verified: false,
        rows: []
      };
    }

    try {
      const { data, error } = await db.rpc(
        'get_booking_liability_status',
        {
          p_booking_id: bookingId
        }
      );

      if (error) throw error;

      return {
        verified: true,
        rows: data || []
      };

    } catch (error) {
      console.error(
        'Error consultando consentimientos:',
        bookingId,
        error
      );

      return {
        verified: false,
        rows: []
      };
    }
  }

  /*
   * PARTICIPANTES
   */

  async function loadTodayParticipants(
    bookingIds
  ) {
    if (!bookingIds.length) return [];

    const { data, error } = await db
      .from('booking_participants')
      .select(
        'booking_id,full_name,is_minor,age'
      )
      .in('booking_id', bookingIds);

    if (error) throw error;

    return data || [];
  }

  /*
   * ==========================================
   * RESUMEN POR GRUPO
   * ==========================================
   */

  function summarizeBookingGroup(
    booking,
    participants,
    consentResult
  ) {
    const listedParticipants =
      participants.filter(
        person =>
          person.booking_id ===
          booking.booking_id
      );

    const expectedCount = Math.max(
      listedParticipants.length,
      safeNumber(
        booking.participant_count,
        1
      )
    );

    if (
      !consentResult?.verified ||
      !Array.isArray(consentResult.rows)
    ) {
      return {
        booking,
        participants: expectedCount,
        minors: null,
        covered: null,
        status: 'unknown',
        label: 'Consentimientos sin comprobar'
      };
    }

    const consents = consentResult.rows;

    if (!consents.length) {
      return {
        booking,
        participants: expectedCount,
        minors: null,
        covered: null,
        status: 'unknown',
        label: 'Consentimientos sin comprobar'
      };
    }

    const notParticipating =
      consents.filter(
        item =>
          item.consent_status ===
          'not_participating'
      );

    const effectiveConsents =
      consents.filter(
        item =>
          item.consent_status !==
          'not_participating'
      );

    const effectiveCount = Math.max(
      0,
      expectedCount -
      notParticipating.length
    );

    const covered =
      effectiveConsents.filter(
        item =>
          RESOLVED_CONSENTS.includes(
            item.consent_status
          )
      ).length;

    const hasIdentityIssue =
      effectiveConsents.some(
        item =>
          [
            'identity_required',
            'document_not_active'
          ].includes(
            item.consent_status
          )
      );

    const missingRows =
      effectiveConsents.length <
      effectiveCount;

    /*
     * MENORES EFECTIVOS
     */

    let minors =
      listedParticipants.filter(
        person => person.is_minor
      ).length;

    if (notParticipating.length) {
      const excludedMinors =
        notParticipating.filter(
          item =>
            item.is_minor === true
        ).length;

      minors = Math.max(
        0,
        minors - excludedMinors
      );
    }

    /*
     * ESTADOS
     *
     * review y pending mantienen
     * significados distintos.
     *
     * Ambos se muestran en naranja.
     */

    let status = 'complete';
    let label =
      'Consentimientos completos';

    if (hasIdentityIssue) {
      status = 'review';

      label =
        'Consentimientos pendientes de revisar';

    } else if (
      missingRows ||
      covered < effectiveCount
    ) {
      status = 'pending';

      label =
        'Consentimientos pendientes';
    }

    return {
      booking,
      participants: effectiveCount,
      minors,
      covered,
      status,
      label
    };
  }

  /*
   * ==========================================
   * RESUMEN GLOBAL DE SESIÓN
   * ==========================================
   */

  function summarizeSession(groups) {
    const totalParticipants =
      groups.reduce(
        (sum, group) =>
          sum + group.participants,
        0
      );

    const minorsKnown =
      groups.every(
        group =>
          group.minors !== null
      );

    const totalMinors =
      minorsKnown
        ? groups.reduce(
            (sum, group) =>
              sum + group.minors,
            0
          )
        : null;

    const allVerified =
      groups.every(
        group =>
          group.covered !== null
      );

    const totalCovered =
      allVerified
        ? groups.reduce(
            (sum, group) =>
              sum + group.covered,
            0
          )
        : null;

    let status = 'complete';
    let label =
      'Consentimientos completos';

    if (
      groups.some(
        group =>
          group.status === 'review'
      )
    ) {
      status = 'review';

      label =
        'Consentimientos pendientes de revisar';

    } else if (
      groups.some(
        group =>
          group.status === 'unknown'
      )
    ) {
      status = 'unknown';

      label =
        'Consentimientos sin comprobar';

    } else if (
      groups.some(
        group =>
          group.status === 'pending'
      )
    ) {
      status = 'pending';

      label =
        'Consentimientos pendientes';
    }

    return {
      totalParticipants,
      totalMinors,
      totalCovered,
      status,
      label
    };
  }

  /*
   * ==========================================
   * AGENDA DE HOY
   * ==========================================
   */

  async function loadTodayAgenda() {
    if (!allowed()) return;

    const box =
      document.getElementById(
        'staffHomeAgenda'
      );

    if (!box) return;

    const todayKey =
      madridDateKey(new Date());

    const now = new Date();

    const from = new Date(
      now.getTime() -
      48 * 3600000
    );

    const to = new Date(
      now.getTime() +
      48 * 3600000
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
          from.toISOString()
        )
        .lt(
          'starts_at',
          to.toISOString()
        )
        .order(
          'starts_at',
          {
            ascending: true
          }
        );

      if (error) throw error;

      if (!box.isConnected) return;

      const bookings =
        (data || []).filter(
          booking =>
            madridDateKey(
              booking.starts_at
            ) === todayKey
        );

      if (!bookings.length) {
        box.innerHTML = `
          <p class="muted">
            No hay actividades previstas para hoy.
          </p>
        `;
        return;
      }

      const bookingIds =
        [...new Set(
          bookings
            .map(
              booking =>
                booking.booking_id
            )
            .filter(Boolean)
        )];

      /*
       * PARTICIPANTES Y CONSENTIMIENTOS
       */

      const [
        participantsResult,
        ...consentResults
      ] = await Promise.all([
        loadTodayParticipants(bookingIds),

        ...bookings.map(
          booking =>
            loadBookingConsentStatus(
              booking.booking_id
            )
        )
      ].map(async promise => {
        try {
          return await promise;
        } catch (error) {
          console.error(error);
          return null;
        }
      }));

      if (!box.isConnected) return;

      const participants =
        participantsResult || [];

      const groups = bookings.map(
        (booking, index) =>
          summarizeBookingGroup(
            booking,
            participants,
            consentResults[index] || {
              verified: false,
              rows: []
            }
          )
      );

      /*
       * AGRUPAR POR ACTIVIDAD Y HORA
       */

      const sessions = new Map();

      groups.forEach(group => {
        const booking = group.booking;

        const serviceKey =
          booking.service_id ||
          booking.service_name ||
          'actividad';

        const key = [
          serviceKey,
          booking.starts_at
        ].join('|');

        if (!sessions.has(key)) {
          sessions.set(key, {
            serviceName:
              booking.service_name ||
              'Actividad',

            startsAt:
              booking.starts_at,

            duration:
              booking.duration_minutes,

            groups: []
          });
        }

        sessions.get(key).groups.push(
          group
        );
      });

      /*
       * RENDERIZAR AGENDA
       */

      box.innerHTML = [
        ...sessions.values()
      ].map(session => {
        const summary =
          summarizeSession(
            session.groups
          );

        const consentText =
          summary.totalCovered === null
            ? '—'
            : (
                summary.totalCovered +
                '/' +
                summary.totalParticipants
              );

        const statusIcon =
          summary.status === 'complete'
            ? '🟢'
            : summary.status === 'unknown'
              ? '⚪'
              : '🟠';

        return `
          <article
            class="staff-agenda-session"
          >

            <h4>
              ${formatHour(
                session.startsAt
              )}
              ·
              ${safeHtml(
                session.serviceName
              )}
            </h4>

            <div
              class="staff-agenda-duration"
            >
              ${
                safeNumber(
                  session.duration
                )
                  ? safeNumber(
                      session.duration
                    ) + ' minutos'
                  : ''
              }
            </div>

            <!-- INDICADORES -->

            <div
              class="staff-agenda-metrics"
            >

              <div
                class="staff-agenda-metric"
              >
                <strong>
                  ${summary.totalParticipants}
                </strong>
                Participantes
              </div>

              <div
                class="staff-agenda-metric"
              >
                <strong>
                  ${session.groups.length}
                </strong>
                Grupos
              </div>

              <div
                class="staff-agenda-metric"
              >
                <strong>
                  ${
                    summary.totalMinors === null
                      ? '—'
                      : summary.totalMinors
                  }
                </strong>
                Menores
              </div>

              <div
                class="staff-agenda-metric"
              >
                <strong>
                  ${consentText}
                </strong>
                Firmas
              </div>

            </div>

            <!-- SEMÁFORO -->

            <div
              class="
                staff-agenda-consents
                ${summary.status}
              "
            >
              ${statusIcon}

              ${safeHtml(
                summary.label
              )}
            </div>

            <!-- GRUPOS PLEGADOS -->

            <details
              class="staff-agenda-groups"
            >

              <summary>
                Ver grupos
                (${session.groups.length})
              </summary>

              ${session.groups.map(
                group => `

                  <div
                    class="staff-agenda-group"
                  >

                    <strong>
                      ${safeHtml(
                        group.booking.client_name ||
                        'Cliente'
                      )}
                    </strong>

                    <div class="muted">
                      ${group.participants}
                      participante(s)

                      ·

                      ${
                        group.minors === null
                          ? 'Menores sin comprobar'
                          : (
                              group.minors +
                              ' menor(es)'
                            )
                      }
                    </div>

                    <div
                      class="
                        staff-agenda-consents
                        ${group.status}
                      "
                    >
                      ${safeHtml(
                        group.label
                      )}

                      ${
                        group.covered !== null
                          ? (
                              ' · ' +
                              group.covered +
                              '/' +
                              group.participants
                            )
                          : ''
                      }
                    </div>

                    <button
                      class="secondary"
                      type="button"
                      data-home-booking-detail="${
                        safeHtml(
                          group.booking.booking_id ||
                          ''
                        )
                      }"
                    >
                      Ver detalle
                    </button>

                  </div>

                `
              ).join('')}

            </details>

          </article>
        `;
      }).join('');

      /*
       * DETALLE DE RESERVA
       */

      box.querySelectorAll(
        '[data-home-booking-detail]'
      ).forEach(button => {
        button.onclick = () =>
          openBookingFromHome(
            button.dataset.homeBookingDetail
          );
      });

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
   * ==========================================
   * AVISOS UNIFICADOS
   * ==========================================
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

    let operationalQuery = db
      .from('operational_alerts')
      .select(
        'id,title,message,created_at,audience,status,alert_type',
        {
          count: 'exact'
        }
      )
      .eq(
        'status',
        'pending'
      )
      .or(
        `alert_type.is.null,alert_type.not.in.(${EXCLUDED_ALERT_TYPES.join(',')})`
      )
      .order(
        'created_at',
        {
          ascending: false
        }
      )
      .limit(3);

    if (!adminMode) {
      operationalQuery =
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
      await Promise.allSettled(
        requests
      );

    let operationalCount = 0;
    let timeCount = 0;

    let operationalOk = false;
    let timeOk = !adminMode;

    /*
     * AVISOS OPERATIVOS
     */

    const operationalResult =
      results[0];

    if (
      operationalResult.status ===
        'fulfilled' &&
      !operationalResult.value.error
    ) {
      operationalOk = true;

      const response =
        operationalResult.value;

      const alerts =
        response.data || [];

      operationalCount =
        response.count ??
        alerts.length;

      if (!box.isConnected) return;

      if (!alerts.length) {
        box.innerHTML = `
          <p class="muted">
            ✅ No hay avisos relevantes pendientes.
          </p>
        `;

      } else {

        box.innerHTML = alerts.map(
          alert => `

            <article class="home-booking">

              <div
                class="home-booking-title"
              >
                ${
                  alert.audience ===
                    'internal'
                    ? '🔒'
                    : '👤'
                }

                ${safeHtml(
                  alert.title ||
                  'Aviso'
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

              <span
                class="status pending"
              >
                Pendiente
              </span>

              <div class="admin-actions">

                <button
                  class="ghost"
                  type="button"
                  data-home-alert-read="${
                    safeHtml(alert.id)
                  }"
                >
                  ✓ Marcar como leído
                </button>

              </div>

            </article>

          `
        ).join('');
      }

      /*
       * MARCAR COMO LEÍDO
       */

      box.querySelectorAll(
        '[data-home-alert-read]'
      ).forEach(button => {

        button.onclick = async () => {

          const alertId =
            button.dataset.homeAlertRead;

          if (!alertId) return;

          button.disabled = true;
          button.textContent =
            'Marcando…';

          const { error } = await db.rpc(
            'admin_set_alert_status',
            {
              p_alert_id: alertId,
              p_status: 'handled'
            }
          );

          if (error) {
            console.error(
              'Error marcando aviso:',
              error
            );

            button.disabled = false;

            button.textContent =
              '✓ Marcar como leído';

            return notify(
              'No se pudo marcar el aviso.'
            );
          }

          notify(
            'Aviso marcado como leído.'
          );

          await loadUnifiedAlerts();
        };
      });

    } else {

      console.error(
        'Error cargando avisos:',
        operationalResult.status ===
          'fulfilled'
          ? operationalResult.value.error
          : operationalResult.reason
      );

      if (box.isConnected) {
        box.textContent =
          'No se pudieron consultar los avisos.';
      }
    }

    /*
     * JORNADAS SIN REGISTRAR
     */

    if (adminMode && timeBox) {

      const timeResult =
        results[1];

      if (
        timeResult?.status ===
          'fulfilled' &&
        !timeResult.value.error
      ) {
        timeOk = true;

        const missing =
          timeResult.value.data || [];

        timeCount =
          missing.length;

        if (!timeBox.isConnected) return;

        if (!missing.length) {
          timeBox.innerHTML = `
            <p class="muted">
              ✅ No hay jornadas pendientes
              de registrar en el periodo consultado.
            </p>
          `;

        } else {

          const visible =
            missing.slice(0, 3);

          timeBox.innerHTML = `
            <div
              class="notice"
              style="margin-top:14px"
            >
              <strong>
                🕒 ${timeCount}
                jornada(s) sin registrar
              </strong>
            </div>

            ${visible.map(item => `

              <article class="home-booking">

                <div
                  class="home-booking-title"
                >
                  ⚠️ ${safeHtml(
                    item.full_name ||
                    'Trabajador'
                  )}
                </div>

                <div
                  class="home-booking-date"
                >
                  📅 ${formatWorkDate(
                    item.work_date
                  )}

                  ·

                  ${Math.round(
                    safeNumber(
                      item.expected_minutes
                    )
                  )}
                  minutos previstos
                </div>

                <span
                  class="status pending"
                >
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
                      timeCount -
                      visible.length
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
          timeResult?.status ===
            'fulfilled'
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
     */

    if (!summary.isConnected) return;

    if (operationalOk && timeOk) {

      const total =
        operationalCount +
        timeCount;

      if (total === 0) {
        summary.innerHTML = `
          <strong>
            ✅ Todo al día
          </strong>

          <div>
            No hay avisos relevantes pendientes.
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
      `;
    }
  }

  /*
   * ==========================================
   * RESERVAS PENDIENTES
   * ==========================================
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
          {
            ascending: true
          }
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

            <div
              class="home-booking-title"
            >
              ${safeHtml(
                booking.service_name ||
                'Actividad'
              )}
            </div>

            <div
              class="home-booking-date"
            >
              ${formatDateTime(
                booking.starts_at
              )}

              ·

              ${safeHtml(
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

            <div class="admin-actions">

              <button
                class="secondary"
                type="button"
                data-home-manage-booking="${
                  safeHtml(
                    booking.booking_id ||
                    ''
                  )
                }"
              >
                Gestionar reserva
              </button>

            </div>

          </article>

        `
      ).join('');

      box.querySelectorAll(
        '[data-home-manage-booking]'
      ).forEach(button => {
        button.onclick =
          openPendingManagement;
      });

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
   * ==========================================
   * FUNCIÓN PÚBLICA
   * ==========================================
   */

  window.renderStaffHomeV2 =
    renderStaffHomeV2;

})();
