(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * Navegación del personal V2.3
   *
   * Centraliza los regresos al inicio V2.
   * Mantiene la navegación interna.
   * Oculta los accesos heredados de Gestión.
   *
   * No modifica datos de negocio.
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
   * Botones que regresan al panel principal.
   *
   * No incluir aquí botones de navegación
   * interna como:
   * - clientBack
   * - newHorseCustomerBack
   * - historyBack
   * - moveBack
   */

  const HOME_BACK_IDS = [
    'staffTimeBack',
    'calendarBack',
    'clBack',
    'horseDirectoryBack',
    'passBack',
    'adminConsentsBack',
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
   * INICIO V2
   */

  function isStaffHome() {
    return Boolean(
      content.querySelector('.staff-home-v2')
    );
  }

  /*
   * VOLVER AL INICIO
   */

  function openStaffHome() {
    if (!isStaff()) return;

    if (navigatingHome) return;

    navigatingHome = true;

    try {
      window.staffManagementMenuActive = false;

      /*
       * Conservamos state.view = 'admin'
       * porque los módulos existentes
       * utilizan ese estado.
       */

      state.view = 'admin';

      if (
        typeof window.renderStaffHomeV2 !== 'function'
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
   * CONTENEDOR PARA ACCESOS ANTIGUOS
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
   * CONSERVAR BOTONES ANTIGUOS
   *
   * No eliminamos sus eventos.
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
   * ELIMINAR COLUMNAS ANTIGUAS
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
   * COMPROBAR SI ES UN REGRESO
   * AL INICIO PRINCIPAL.
   */

  function isHomeBackButton(button) {
    if (!button || !isStaff()) {
      return false;
    }

    if (!HOME_BACK_IDS.includes(button.id)) {
      return false;
    }

    if (!content.contains(button)) {
      return false;
    }

    /*
     * No interceptar botones dentro
     * de formularios internos.
     */

    if (button.closest('form')) {
      return false;
    }

    return true;
  }

  /*
   * INTERCEPTAR REGRESO
   *
   * Captura el clic antes del onclick
   * original que ejecuta setView('admin').
   */

  function handleBackClick(event) {
    if (!isStaff()) return;

    const button = event.target.closest('button');

    if (!isHomeBackButton(button)) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    openStaffHome();
  }

  /*
   * ACTUALIZAR TEXTOS DE REGRESO
   */

  function updateBackButtons() {
    if (!isStaff()) return;

    HOME_BACK_IDS.forEach(id => {
      const button =
        document.getElementById(id);

      if (!button || !content.contains(button)) {
        return;
      }

      if (
        button.textContent.trim() !==
        '← Volver a Inicio'
      ) {
        button.textContent =
          '← Volver a Inicio';
      }
    });
  }

  /*
   * LIMPIEZA VISUAL
   */

  function cleanStaffScreen() {
    if (!isStaff()) return;

    moveLegacyButtons();
    removeLegacyDashboard();
    updateBackButtons();
  }

  /*
   * INTERCEPTACIÓN GLOBAL
   *
   * Solo afecta a usuarios staff.
   */

  document.addEventListener(
    'click',
    handleBackClick,
    true
  );

  /*
   * OBSERVADOR DE CAMBIOS
   *
   * Los módulos reconstruyen contenido
   * mediante content.innerHTML.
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
   * FUNCIONES PÚBLICAS
   */

  window.cleanStaffNavigationV2 =
    cleanStaffScreen;

})();
