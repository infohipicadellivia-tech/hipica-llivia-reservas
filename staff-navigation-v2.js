(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * Navegación del personal V2
   *
   * Controla los accesos heredados
   * del Dashboard antiguo.
   *
   * No modifica reservas, cobros,
   * consentimientos ni control horario.
   */

  const STAFF_ROLE = 'staff';

  const LEGACY_BUTTON_IDS = [
    'newPhoneBooking',
    'openAdminCalendar',
    'openAlerts',
    'openClients',
    'openHorseDirectory',
    'openPasses',
    'openAdminConsents',
    'adminChargeHistory',
    'openStaffTimeControl',
    'openAdminStaffAbsences',
    'openStaffManagement',
    'openStaffManagementMenu'
  ];

  let scheduled = false;

  function isStaff() {
    return (
      state?.profile?.role === STAFF_ROLE &&
      state.profile.active === true
    );
  }

  /*
   * Identificamos el nuevo inicio.
   */

  function isStaffHome() {
    return Boolean(
      content.querySelector('.staff-home-v2')
    );
  }

  /*
   * Contenedor invisible donde conservamos
   * los botones antiguos.
   *
   * Importante:
   * No eliminamos sus eventos.
   */

  function getLegacyContainer() {
    let container = document.getElementById(
      'staffLegacyActionsV2'
    );

    if (!container) {
      container = document.createElement('div');

      container.id = 'staffLegacyActionsV2';

      container.hidden = true;

      container.setAttribute(
        'aria-hidden',
        'true'
      );

      document.body.appendChild(container);
    }

    return container;
  }

  /*
   * Guardamos los botones antiguos
   * fuera de las pantallas visibles.
   */

  function moveLegacyButtons() {
    if (!isStaff()) return;

    const container = getLegacyContainer();

    LEGACY_BUTTON_IDS.forEach(id => {
      const button = document.getElementById(id);

      if (!button) return;

      if (button.parentElement === container) {
        return;
      }

      /*
       * Solo trasladamos botones que
       * estén dentro del contenido principal.
       */

      if (!content.contains(button)) {
        return;
      }

      container.appendChild(button);
    });
  }

  /*
   * Eliminar únicamente contenedores
   * vacíos del Dashboard antiguo.
   */

  function removeEmptyDashboard() {
    if (!isStaff()) return;

    const grid = content.querySelector(
      '#adminDashboardGrid'
    );

    if (grid) {
      grid.remove();
    }

    const emptyColumns =
      content.querySelectorAll(
        '.admin-dashboard-column'
      );

    emptyColumns.forEach(column => {
      column.remove();
    });
  }

  /*
   * Aplicar limpieza visual.
   */

  function cleanStaffScreen() {
    if (!isStaff()) return;

    moveLegacyButtons();
    removeEmptyDashboard();

    /*
     * El inicio V2 conserva sus propios
     * accesos rápidos.
     */

    if (isStaffHome()) {
      return;
    }
  }

  /*
   * Observador de cambios.
   *
   * Algunos módulos insertan botones
   * después de cargar sus datos.
   */

  const observer = new MutationObserver(() => {
    if (!isStaff()) return;

    if (scheduled) return;

    scheduled = true;

    requestAnimationFrame(() => {
      scheduled = false;
      cleanStaffScreen();
    });
  });

  observer.observe(content, {
    childList: true,
    subtree: true
  });

  /*
   * Instalación inicial.
   */

  const timer = setInterval(() => {
    if (!state?.profile) return;

    clearInterval(timer);

    if (isStaff()) {
      cleanStaffScreen();
    }
  }, 250);

  /*
   * Acceso público para ejecutar
   * una limpieza cuando sea necesario.
   */

  window.cleanStaffNavigationV2 =
    cleanStaffScreen;

})();
