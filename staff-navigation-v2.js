(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * Navegación centralizada del personal V2.4
   *
   * Objetivos:
   * - Regresar al nuevo inicio V2.
   * - Conservar navegación interna.
   * - Respetar reservas abiertas desde calendario.
   * - Ocultar accesos heredados.
   * - No alterar navegación de administración.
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
   * Botones identificados que regresan
   * al panel principal.
   *
   * No incluir aquí botones internos como:
   * - clientBack
   * - newHorseCustomerBack
   * - historyBack
   * - moveBack
   * - backFlexible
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

  /*
   * Identificadores internos de regreso
   * que nunca deben redirigirse al inicio.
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

  /*
   * Origen de Nueva reserva.
   *
   * Se activa cuando el trabajador pulsa
   * Nueva reserva desde el inicio V2.
   */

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
   * REGRESAR AL NUEVO INICIO
   */

  function openStaffHome() {
    if (!isStaff()) return;

    if (navigatingHome) return;

    navigatingHome = true;

    try {
      window.staffManagementMenuActive = false;

      phoneBookingFromHome = false;

      /*
       * Conservamos la vista admin porque
       * los módulos actuales dependen de ella.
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

      window.scrollTo({
        top: 0,
        behavior: 'instant'
      });

    } finally {
      navigatingHome = false;
    }
  }

  window.openStaffHome = openStaffHome;

  /*
   * CONSERVAR ACCESOS ANTIGUOS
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
   * RETIRAR COLUMNAS DEL DASHBOARD ANTIGUO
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
    if (!button || !isStaff()) {
      return false;
    }

    if (!content.contains(button)) {
      return false;
    }

    if (button.closest('form')) {
      return false;
    }

    return HOME_BACK_IDS.includes(button.id);
  }

  /*
   * DETECTAR REGRESOS A GESTIÓN
   *
   * Algunos módulos, como Bandeja de avisos,
   * pueden utilizar un identificador diferente.
   *
   * Solo interceptamos textos explícitos
   * que regresan al panel principal.
   */

  function isLegacyManagementBack(button) {
    if (!button || !isStaff()) {
      return false;
    }

    if (!content.contains(button)) {
      return false;
    }

    if (button.closest('form')) {
      return false;
    }

    if (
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

    const labels = [
      '← volver a gestión',
      'volver a gestión',
      '← volver a solicitudes',
      'volver a solicitudes',
      '← volver al panel',
      'volver al panel'
    ];

    return labels.includes(text);
  }

  /*
   * NUEVA RESERVA
   *
   * Detectamos si el formulario se abre
   * desde el nuevo inicio del trabajador.
   *
   * Si se abre desde calendario, dejamos
   * que admin-phone-booking.js gestione
   * el regreso original.
   */

  function registerPhoneBookingOrigin(event) {
    if (!isStaff()) return;

    const button =
      event.target.closest('button');

    if (!button) return;

    if (
      button.id === 'staffHomeNewBooking' &&
      isStaffHome()
    ) {
      phoneBookingFromHome = true;
    }
  }

  /*
   * INTERCEPTAR BOTONES DE REGRESO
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
     * REGRESO DESDE NUEVA RESERVA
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
     * CONSERVAR NAVEGACIÓN INTERNA
     */

    if (
      INTERNAL_BACK_IDS.includes(button.id)
    ) {
      return;
    }

    /*
     * REGRESOS PRINCIPALES
     */

    const homeBack =
      isHomeBackButton(button) ||
      isLegacyManagementBack(button);

    if (!homeBack) {
      return;
    }

    /*
     * Control horario:
     *
     * Permitimos ejecutar su controlador
     * original para restablecer screenOpen
     * y activeDate.
     *
     * Después sustituimos el destino
     * por el nuevo inicio V2.
     */

    if (button.id === 'staffTimeBack') {

      queueMicrotask(() => {
        if (isStaff()) {
          openStaffHome();
        }
      });

      return;
    }

    /*
     * Resto de pantallas:
     * evitamos que se ejecute setView('admin').
     */

    event.preventDefault();
    event.stopImmediatePropagation();

    openStaffHome();
  }

  /*
   * ACTUALIZAR TEXTOS DE REGRESO
   */

  function updateBackButtons() {
    if (!isStaff()) return;

    const buttons =
      content.querySelectorAll('button');

    buttons.forEach(button => {

      if (
        isHomeBackButton(button) ||
        isLegacyManagementBack(button)
      ) {
        if (
          button.textContent.trim() !==
          '← Volver a Inicio'
        ) {
          button.textContent =
            '← Volver a Inicio';
        }
      }

      /*
       * Nueva reserva abierta desde Inicio.
       */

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
   * LIMPIEZA GENERAL
   */

  function cleanStaffScreen() {
    if (!isStaff()) return;

    moveLegacyButtons();
    removeLegacyDashboard();
    updateBackButtons();
  }

  /*
   * CAPTURA GLOBAL DE CLICS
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
   * FUNCIONES PÚBLICAS
   */

  window.cleanStaffNavigationV2 =
    cleanStaffScreen;

})();
