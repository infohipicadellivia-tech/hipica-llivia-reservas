(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * Navegación centralizada del personal V2.5
   *
   * - Inicio V2 para trabajadores.
   * - Dashboard original para administradores.
   * - Regresos principales centralizados.
   * - Navegación interna conservada.
   * - Sin modificaciones de datos.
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
   * Todos estos IDs se han identificado
   * en los módulos existentes.
   */

  const HOME_BACK_IDS = [
    'staffTimeBack',
    'calendarBack',
    'clBack',
    'horseDirectoryBack',
    'passBack',
    'adminConsentsBack',
    'chargeHistoryBack',
    'staffMenuBack',
    'alertBack'
  ];

  /*
   * Botones de navegación interna.
   * No deben regresar al inicio V2.
   */

  const INTERNAL_BACK_IDS = [
    'clientBack',
    'newHorseCustomerBack',
    'historyBack',
    'moveBack',
    'backFlexible',
    'periodBack',
    'myHorseBack',
    'passBackClient'
  ];

  let scheduled = false;
  let navigatingHome = false;
  let phoneBookingFromHome = false;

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
   * VOLVER AL NUEVO INICIO
   */

  function openStaffHome() {
    if (!isStaff() || navigatingHome) return;

    if (
      typeof window.renderStaffHomeV2 !== 'function'
    ) {
      toast('No se ha cargado el inicio del personal.');
      return;
    }

    navigatingHome = true;

    try {
      window.staffManagementMenuActive = false;
      phoneBookingFromHome = false;

      /*
       * Conservamos esta vista porque
       * los módulos existentes dependen
       * de state.view === 'admin'.
       */

      state.view = 'admin';

      window.renderStaffHomeV2();

      const title =
        document.getElementById('pageTitle');

      if (title) {
        title.textContent = 'Inicio';
      }

      window.scrollTo(0, 0);

    } finally {
      navigatingHome = false;
    }
  }

  window.openStaffHome = openStaffHome;

  /*
   * CONTENEDOR DE BOTONES ANTIGUOS
   */

  function getLegacyContainer() {
    let container =
      document.getElementById(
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
   * SIN MOSTRARLOS EN PANTALLAS INTERIORES
   */

  function moveLegacyButtons() {
    if (!isStaff()) return;

    const container = getLegacyContainer();

    LEGACY_BUTTON_IDS.forEach(id => {
      const button =
        document.getElementById(id);

      if (!button || !content.contains(button)) {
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

    const grid =
      content.querySelector(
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
   * IDENTIFICAR REGRESOS PRINCIPALES
   */

  function isHomeBackButton(button) {
    return Boolean(
      isStaff() &&
      button &&
      content.contains(button) &&
      !button.closest('form') &&
      HOME_BACK_IDS.includes(button.id)
    );
  }

  /*
   * DETECTAR REGRESOS A GESTIÓN
   *
   * Solo para textos explícitos.
   */

  function isLegacyManagementBack(button) {
    if (
      !isStaff() ||
      !button ||
      !content.contains(button) ||
      button.closest('form') ||
      INTERNAL_BACK_IDS.includes(button.id)
    ) {
      return false;
    }

    const text = (
      button.textContent || ''
    )
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();

    return [
      '← volver a gestión',
      'volver a gestión',
      '← volver a solicitudes',
      'volver a solicitudes',
      '← volver al panel',
      'volver al panel'
    ].includes(text);
  }

  /*
   * IDENTIFICAR LISTADO PRINCIPAL DE RESERVAS
   *
   * renderAdmin() genera:
   * - .admin-tabs con data-filter
   * - tarjetas de reservas
   *
   * No genera un botón de regreso.
   *
   * Usamos estos elementos específicos
   * para no añadir el botón en otros módulos.
   */

  function isAdminBookingList() {
    if (!isStaff()) return false;

    if (state.view !== 'admin') return false;

    if (isStaffHome()) return false;

    /*
     * El listado de reservas contiene
     * las pestañas de filtro de admin.js.
     */

    const tabs =
      content.querySelector(
        '.admin-tabs [data-filter="pending"]'
      );

    const confirmed =
      content.querySelector(
        '.admin-tabs [data-filter="confirmed"]'
      );

    const all =
      content.querySelector(
        '.admin-tabs [data-filter="all"]'
      );

    return Boolean(
      tabs && confirmed && all
    );
  }

  /*
   * AÑADIR BOTÓN VOLVER A INICIO
   * EN LISTADOS DE RESERVAS.
   */

  function installBookingBackButton() {
    if (!isAdminBookingList()) return;

    if (
      content.querySelector(
        '#staffBookingsBackV2'
      )
    ) {
      return;
    }

    const tabs =
      content.querySelector(
        '.admin-tabs'
      );

    if (!tabs) return;

    const button =
      document.createElement('button');

    button.id = 'staffBookingsBackV2';
    button.type = 'button';
    button.className = 'ghost';

    button.textContent =
      '← Volver a Inicio';

    button.style.marginBottom = '14px';

    button.addEventListener(
      'click',
      openStaffHome
    );

    tabs.insertAdjacentElement(
      'beforebegin',
      button
    );
  }

  /*
   * REGISTRAR ORIGEN DE NUEVA RESERVA
   */

  function registerPhoneBookingOrigin(event) {
    if (!isStaff()) return;

    const button =
      event.target.closest('button');

    if (
      button?.id === 'staffHomeNewBooking' &&
      isStaffHome()
    ) {
      phoneBookingFromHome = true;
    }
  }

  /*
   * INTERCEPTAR REGRESOS
   */

  function handleBackClick(event) {
    if (!isStaff()) return;

    const button =
      event.target.closest('button');

    if (
      !button ||
      !content.contains(button)
    ) {
      return;
    }

    /*
     * NUEVA RESERVA DESDE INICIO
     */

    if (button.id === 'pbBack') {
      if (!phoneBookingFromHome) {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();

      openStaffHome();
      return;
    }

    /*
     * NAVEGACIÓN INTERNA
     */

    if (
      INTERNAL_BACK_IDS.includes(button.id)
    ) {
      return;
    }

    /*
     * REGRESOS PRINCIPALES
     */

    const shouldGoHome =
      isHomeBackButton(button) ||
      isLegacyManagementBack(button);

    if (!shouldGoHome) return;

    /*
     * CONTROL HORARIO
     *
     * Permitimos ejecutar el controlador
     * original para que restablezca
     * sus variables internas.
     */

    if (button.id === 'staffTimeBack') {
      queueMicrotask(() => {
        if (isStaff()) {
          openStaffHome();
        }
      });

      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    openStaffHome();
  }

  /*
   * ACTUALIZAR TEXTOS
   */

  function updateBackButtons() {
    if (!isStaff()) return;

    content.querySelectorAll(
      'button'
    ).forEach(button => {

      if (
        isHomeBackButton(button) ||
        isLegacyManagementBack(button)
      ) {
        button.textContent =
          '← Volver a Inicio';
      }

      if (
        button.id === 'pbBack' &&
        phoneBookingFromHome
      ) {
        button.textContent =
          '← Volver a Inicio';
      }

    });
  }

  /*
   * LIMPIEZA Y NAVEGACIÓN
   */

  function cleanStaffScreen() {
    if (!isStaff()) return;

    moveLegacyButtons();
    removeLegacyDashboard();
    installBookingBackButton();
    updateBackButtons();
  }

  /*
   * EVENTOS
   */

  document.addEventListener(
    'click',
    registerPhoneBookingOrigin,
    true
  );

  document.addEventListener(
    'click',
    handleBackClick,
    true
  );

  /*
   * OBSERVADOR
   */

  const observer = new MutationObserver(() => {
    if (!isStaff() || scheduled) return;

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
   * FUNCIÓN PÚBLICA
   */

  window.cleanStaffNavigationV2 =
    cleanStaffScreen;

})();
