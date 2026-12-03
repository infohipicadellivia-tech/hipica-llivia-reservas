(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * INICIO DEL PERSONAL V2.6
   *
   * Navegación directa a módulos.
   * Sin pasar por el Dashboard antiguo.
   *
   * Mantiene:
   * - Horario de hoy
   * - Agenda de hoy
   * - Avisos
   * - Reservas pendientes
   * - Accesos rápidos
   */

  const STAFF_ROLE = 'staff';

  /*
   * PERMISOS
   */

  function allowed() {
    return (
      state?.profile?.role === STAFF_ROLE &&
      state.profile.active === true
    );
  }

  /*
   * ABRIR MÓDULOS DIRECTAMENTE
   */

  function openModule(actionName, ...args) {
    if (!allowed()) return;

    const action = window[actionName];

    if (typeof action !== 'function') {
      console.warn(
        'Módulo no disponible:',
        actionName
      );

      toast(
        'Este módulo no está disponible.'
      );

      return;
    }

    try {
      action(...args);
    } catch (error) {
      console.error(
        'Error abriendo módulo:',
        actionName,
        error
      );

      toast(
        'No se pudo abrir el módulo.'
      );
    }
  }

  /*
   * FECHA LOCAL
   */

  function localDateKey(date) {
    return [
      date.getFullYear(),
      String(
        date.getMonth() + 1
      ).padStart(2, '0'),
      String(
        date.getDate()
      ).padStart(2, '0')
    ].join('-');
  }

  /*
   * FORMATO DE HORA
   */

  function formatStaffHour(value) {
    if (!value) return '--:--';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '--:--';
    }

    return new Intl.DateTimeFormat(
      'es-ES',
      {
        hour: '2-digit',
        minute: '2-digit'
      }
    ).format(date);
  }

  /*
   * FORMATO DE FECHA Y HORA
   */

  function formatStaffDateTime(value) {
    if (!value) return 'Sin fecha';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Sin fecha';
    }

    return date.toLocaleString(
      'es-ES',
      {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      }
    );
  }

  /*
   * INICIO DEL PERSONAL
   */

  function renderStaffHomeV2() {
    if (!allowed()) return;

    window.staffManagementMenuActive = false;

    state.view = 'admin';

    const name = (
      state.profile?.full_name ||
      'Personal'
    ).split(' ')[0];

    const pageTitle =
      document.getElementById('pageTitle');

    if (pageTitle) {
      pageTitle.textContent = 'Inicio';
    }

    content.innerHTML = `
      <div class="staff-home-v2">

        <section class="staff-home-hero">
          <h2>
            ¡Hola, ${esc(name)}!
          </h2>

          <p>
            Tu día en la Hípica de Llívia
          </p>
        </section>

        <!-- HORARIO -->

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

        <!-- AGENDA -->

        <section class="staff-home-section">

          <h3>📅 Tu agenda de hoy</h3>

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

        <!-- ACCESOS RÁPIDOS -->

        <section class="staff-home-section">

          <h3>Accesos rápidos</h3>

          <div class="staff-home-shortcuts">

            <button
              id="staffHomeClients"
              type="button"
            >
              👥 Clientes
            </button>

            <button
              id="staffHomeHorses"
              type="button"
            >
              🐴 Caballos
            </button>

            <button
              id="staffHomePasses"
              type="button"
            >
              🎟️ Bonos
            </button>

            <button
              id="staffHomeConsents"
              type="button"
            >
              📄 Consentimientos
            </button>

            <button
              id="staffHomeCharges"
              type="button"
            >
              💳 Histórico de cobros
            </button>

 
