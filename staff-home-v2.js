(() => {
  'use strict';

  /*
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

  function openModule(actionName) {
    const action = window[actionName];

    if (typeof action !== 'function') {
      toast('Este módulo no está disponible.');
      return;
    }

    action();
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

    document.getElementById(
      'staffHomeOpenAlerts'
    ).onclick = () =>
      openModule('openAdminAlerts');

    content.querySelectorAll(
      '[data-staff-action]'
    ).forEach(button => {
      button.onclick = () =>
        openModule(button.dataset.staffAction);
    });
  }

  window.renderStaffHomeV2 = renderStaffHomeV2;

})();
