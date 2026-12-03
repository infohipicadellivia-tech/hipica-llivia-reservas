(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * Navegación del personal V2
   *
   * Centraliza:
   * - Regreso al nuevo inicio del trabajador.
   * - Ocultación de accesos antiguos.
   * - Conservación de la navegación interna.
   *
   * No modifica datos ni lógica de negocio.
   */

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

  /*
   * Solo interceptamos botones que sabemos
   * que regresan al panel principal.
   *
   * No interceptamos regresos internos
   * como clientBack, historyBack,
   * passBack, etc.
   */

  const HOME_BACK_IDS = [
    'staffTimeBack',
    'calendarBack',
    'clBack',
    'chargeHistoryBack',
    'staffMenuBack'
  ];

  let scheduled = false;
  let navigatingHome = false;

  /*
   * PERMISOS
   */

  function isStaff() {
    return (
      state?.profile?.role === 'staff' &&
      state.profile.active === true
    );
  }

  /*
   * IDENTIFICAR INICIO V2
   */

  function isStaffHome() {
    return Boolean(
      content.querySelector('.staff-home-v2')
    );
  }

  /*
   * REGRESAR AL INICIO
   */

  function openStaffHome() {
    if (!isStaff()) return;

    if (navigatingHome) return;

    navigatingHome = true;

    try {
      window.staffManagementMenuActive = false;

      /*
       * Los módulos del personal utilizan
       * state.view = 'admin'.
       *
       * Lo mantenemos para no romper
       * sus comprobaciones internas.
       */

      state.view = 'admin';

      if (
        typeof window.renderStaffHomeV2 !==
        'function'
      ) {
        toast(
          'No se ha cargado el inicio del personal.'
        );
        return;
      }

      window.renderStaffHomeV2();

      const title =
        document.getElementById('pageTitle');

      if (title) {
        title.textContent = 'Inicio';
      }

    } finally {
      navigatingHome = false;
    }
  }

  window.openStaffHome = openStaffHome;

  /*
   * CONSERVAR BOTONES ANTIGUOS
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
   * MOVER ACCESOS ANTIGUOS FUERA
   * DE LAS PANTALLAS VISIBLES.
   */

  function moveLegacyButtons() {
    if (!isStaff()) return;

    const container = getLegacyContainer();

    LEGACY_BUTTON_IDS.forEach(id => {
      const button =
        document.getElementById(id);

      if (!button) return;

      if (button.parentElement === container) {
        return;
      }

      if (!content.contains(button)) {
        return;
      }

      container.appendChild(button);
    });
  }

  /*
   * RETIRAR CONTENEDORES ANTIGUOS
   */

  function removeLegacyDashboard() {
    if (!isStaff()) return;

    const grid = content.querySelector(
      '#adminDashboardGrid'
    );

    if (grid) {
      grid.remove();
    }

    content.querySelectorAll(
      '.admin-dashboard-column'
    ).forEach(column => {
      column.remove();
    });
  }

  /*
   * IDENTIFICAR BOTONES DE REGRESO
   */

  function isHomeBackButton(button) {
    if (!button || !isStaff()) {
      return false;
    }

    if (!HOME_BACK_IDS.includes(button.id)) {
      return false;
    }

    /*
     * Solo actuamos si el botón
     * está dentro de la pantalla visible.
     */

    if (!content.contains(button)) {
      return false;
    }

    return true;
  }

  /*
   * CAMBIAR REGRESO A INICIO V2
   *
   * Usamos captura para evitar que
   * el controlador antiguo abra Gestión.
   */

  function handleBackClick(event) {
    if (!isStaff()) return;

    const button = event.target.closest(
      'button'
    );

    if (!isHomeBackButton(button)) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    openStaffHome();
  }

  /*
   * Actualizar el texto visible.
   */

  function updateBackButtons() {
    if (!isStaff()) return;

    HOME_BACK_IDS.forEach(id => {
      const button =
        document.getElementById(id);

      if (
        !button ||
        !content.contains(button)
      ) {
        return;
      }

      button.textContent =
        '← Volver a Inicio';
    });
  }

  /*
   * LIMPIEZA GENERAL
   */

  function cleanStaffScreen() {
    if (!isStaff()) return;

    moveLegacyButtons();
    removeLegacyDashboard();
    updateBackButtons();
  }

  /*
   * Interceptamos clics antes de que
   * se ejecuten los onclick originales.
   *
   * No afecta a los botones del admin.
   */

  document.addEventListener(
    'click',
    handleBackClick,
    true
  );

  /*
   * OBSERVAR CAMBIOS DE PANTALLA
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
   * INSTALACIÓN INICIAL
   */

  const timer = setInterval(() => {
    if (!state?.profile) return;

    clearInterval(timer);

    if (isStaff()) {
      cleanStaffScreen();
    }
  }, 250);

  /*
   * ACCESO PÚBLICO
   */

  window.cleanStaffNavigationV2 =
    cleanStaffScreen;

})();
