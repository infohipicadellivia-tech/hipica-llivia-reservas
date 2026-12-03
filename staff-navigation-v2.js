(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * NAVEGACIÓN COMPARTIDA V3.0
   *
   * Personal:
   * - Mantiene Dashboard V2.
   * - Barra inferior permanente.
   *
   * Administración:
   * - Preparado para Dashboard V3.
   * - Activación pendiente.
   *
   * No modifica datos de negocio.
   */

  const ROLES = ['staff', 'admin'];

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

  const NAV_ID = 'staffBottomNavV2';
  const MORE_ID = 'staffMoreMenuV2';

  let scheduled = false;
  let navigatingHome = false;
  let phoneBookingFromHome = false;
  let activeSection = 'home';
  let formDirty = false;

  /*
   * PERMISOS
   */

  function allowedRole() {
    return (
      state?.profile?.active === true &&
      ROLES.includes(state.profile.role)
    );
  }

  function isAdmin() {
    return (
      allowedRole() &&
      state.profile.role === 'admin'
    );
  }

  function isWorker() {
    return (
      allowedRole() &&
      state.profile.role === 'staff'
    );
  }

  /*
   * ACTIVACIÓN CONTROLADA
   *
   * Personal funciona inmediatamente.
   *
   * Administración se activará cuando
   * staff-admin-shell.js habilite V3.
   */

  function navigationEnabled() {
    if (!allowedRole()) return false;

    if (isWorker()) return true;

    return (
      isAdmin() &&
      window.adminHomeV3Enabled === true
    );
  }

  function isSharedHome() {
    return Boolean(
      content.querySelector('.staff-home-v2')
    );
  }

  /*
   * UTILIDADES
   */

  function notify(message) {
    if (typeof window.toast === 'function') {
      window.toast(message);
    } else {
      alert(message);
    }
  }

  function scrollTop() {
    window.scrollTo(0, 0);
  }

  /*
   * ABRIR MÓDULOS DIRECTAMENTE
   */

  function openModule(name, ...args) {
    if (!navigationEnabled()) return false;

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

  /*
   * REGRESAR AL DASHBOARD COMPARTIDO
   */

  function openSharedHome() {
    if (
      !navigationEnabled() ||
      navigatingHome
    ) {
      return;
    }

    if (
      typeof window.renderStaffHomeV2 !==
      'function'
    ) {
      notify(
        'No se ha cargado el inicio.'
      );
      return;
    }

    navigatingHome = true;

    try {
      window.staffManagementMenuActive = false;

      phoneBookingFromHome = false;
      formDirty = false;

      /*
       * Los módulos existentes necesitan
       * state.view === 'admin'.
       */

      state.view = 'admin';

      window.renderStaffHomeV2();

      const title =
        document.getElementById('pageTitle');

      if (title) {
        title.textContent = 'Inicio';
      }

      activeSection = 'home';

      updateActiveNav();
      closeMore();
      scrollTop();

    } finally {
      navigatingHome = false;
    }
  }

  /*
   * Compatibilidad con módulos existentes.
   */

  window.openStaffHome = openSharedHome;
  window.openSharedHomeV3 = openSharedHome;

  /*
   * FORMULARIOS CON CAMBIOS
   */

  document.addEventListener(
    'input',
    event => {
      if (!navigationEnabled()) return;

      if (
        event.target.matches(
          'input,textarea,select'
        ) &&
        !event.target.matches(
          '[type="search"]'
        )
      ) {
        formDirty = true;
      }
    }
  );

  document.addEventListener(
    'change',
    event => {
      if (!navigationEnabled()) return;

      if (
        event.target.matches(
          'input,textarea,select'
        ) &&
        !event.target.matches(
          '[type="search"]'
        )
      ) {
        formDirty = true;
      }
    }
  );

  function confirmNavigation() {
    if (!formDirty) return true;

    const confirmed = confirm(
      'Tienes cambios que podrían no haberse guardado.\n\n' +
      '¿Quieres salir de esta pantalla?'
    );

    if (confirmed) {
      formDirty = false;
    }

    return confirmed;
  }

  /*
   * BARRA INFERIOR COMPARTIDA
   */

  function installBottomNav() {
    if (!navigationEnabled()) return;

    let nav = document.getElementById(NAV_ID);

    if (!nav) {
      nav = document.createElement('nav');

      nav.id = NAV_ID;
      nav.className = 'staff-bottom-nav-v2';

      nav.setAttribute(
        'aria-label',
        'Navegación de la Hípica'
      );

      nav.innerHTML = `
        <button
          type="button"
          data-staff-nav="home"
        >
          <span class="staff-nav-icon">🏠</span>
          <span>Inicio</span>
        </button>

        <button
          type="button"
          data-staff-nav="clients"
        >
          <span class="staff-nav-icon">👥</span>
          <span>Clientes</span>
        </button>

        <button
          type="button"
          data-staff-nav="horses"
        >
          <span class="staff-nav-icon">🐴</span>
          <span>Caballos</span>
        </button>

        <button
          type="button"
          data-staff-nav="passes"
        >
          <span class="staff-nav-icon">🎟️</span>
          <span>Bonos</span>
        </button>

        <button
          type="button"
          data-staff-nav="more"
          aria-expanded="false"
          aria-controls="${MORE_ID}"
        >
          <span class="staff-nav-icon">☰</span>
          <span>Más</span>
        </button>
      `;

      document.body.appendChild(nav);

      nav.querySelectorAll(
        '[data-staff-nav]'
      ).forEach(button => {
        button.addEventListener(
          'click',
          () => navigate(
            button.dataset.staffNav
          )
        );
      });
    }

    /*
     * Menú Más.
     *
     * Se reconstruye únicamente cuando
     * cambia el perfil de navegación.
     */

    installMoreMenu();

    updateActiveNav();
  }

  /*
   * MENÚ MÁS
   */

  function installMoreMenu() {
    if (!navigationEnabled()) return;

    let menu = document.getElementById(MORE_ID);

    if (!menu) {
      menu = document.createElement('div');

      menu.id = MORE_ID;
      menu.className =
        'staff-more-menu-v2 hidden';

      document.body.appendChild(menu);
    }

    const role =
      isAdmin() ? 'admin' : 'staff';

    if (menu.dataset.role === role) {
      return;
    }

    menu.dataset.role = role;

    menu.innerHTML = `
      <button
        type="button"
        data-staff-more="consents"
      >
        📄 Consentimientos
      </button>

      <button
        type="button"
        data-staff-more="charges"
      >
        💳 Histórico de cobros
      </button>

      ${
        isAdmin()
          ? `
            <button
              type="button"
              data-staff-more="personnel"
            >
              👥 Gestión de personal
            </button>

            <button
              type="button"
              data-staff-more="reports"
              disabled
              title="Pendiente de desarrollo"
            >
              📊 Informes de actividad
            </button>
          `
          : ''
      }
    `;

    menu.querySelectorAll(
      '[data-staff-more]'
    ).forEach(button => {
      button.addEventListener(
        'click',
        () => navigate(
          button.dataset.staffMore
        )
      );
    });
  }

  /*
   * ESTADO VISUAL DE LA BARRA
   */

  function updateActiveNav() {
    const nav =
      document.getElementById(NAV_ID);

    if (!nav) return;

    const moreSections = [
      'consents',
      'charges',
      'personnel',
      'reports'
    ];

    nav.querySelectorAll(
      '[data-staff-nav]'
    ).forEach(button => {
      const section =
        button.dataset.staffNav;

      const active =
        section === activeSection ||
        (
          section === 'more' &&
          moreSections.includes(activeSection)
        );

      button.classList.toggle(
        'active',
        active
      );

      if (active) {
        button.setAttribute(
          'aria-current',
          'page'
        );
      } else {
        button.removeAttribute(
          'aria-current'
        );
      }
    });
  }

  /*
   * ABRIR Y CERRAR MÁS
   */

  function closeMore() {
    const menu =
      document.getElementById(MORE_ID);

    menu?.classList.add('hidden');

    document.querySelector(
      '[data-staff-nav="more"]'
    )?.setAttribute(
      'aria-expanded',
      'false'
    );
  }

  function toggleMore() {
    const menu =
      document.getElementById(MORE_ID);

    if (!menu) return;

    const opening =
      menu.classList.contains('hidden');

    menu.classList.toggle(
      'hidden',
      !opening
    );

    document.querySelector(
      '[data-staff-nav="more"]'
    )?.setAttribute(
      'aria-expanded',
      String(opening)
    );
  }

  /*
   * NAVEGACIÓN PRINCIPAL
   */

  function navigate(section) {
    if (!navigationEnabled()) return;

    if (section === 'more') {
      toggleMore();
      return;
    }

    if (!confirmNavigation()) return;

    if (section === 'home') {
      openSharedHome();
      return;
    }

    const actions = {
      clients: 'openAdminClients',
      horses: 'openAdminHorseDirectory',
      passes: 'openAdminPasses',
      consents: 'openAdminConsents',
      charges: 'openAdminChargeHistory'
    };

    /*
     * Gestión de personal:
     * solo para administradores.
     */

    if (section === 'personnel') {
      if (!isAdmin()) return;

      if (
        openModule(
          'openStaffManagementMenu'
        )
      ) {
        activeSection = section;
        updateActiveNav();
        closeMore();
        scrollTop();
      }

      return;
    }

    /*
     * Informes todavía no desarrollados.
     */

    if (section === 'reports') {
      if (!isAdmin()) return;

      notify(
        'Los informes de actividad estarán disponibles próximamente.'
      );

      return;
    }

    const action = actions[section];

    if (!action) return;

    if (openModule(action)) {
      activeSection = section;

      updateActiveNav();
      closeMore();
      scrollTop();
    }
  }

  /*
   * ACCESOS ANTIGUOS
   */

  function getLegacyContainer() {
    let container =
      document.getElementById(
        'staffLegacyActionsV2'
      );

    if (!container) {
      container = document.createElement('div');

      container.id =
        'staffLegacyActionsV2';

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
    if (!navigationEnabled()) return;

    const container =
      getLegacyContainer();

    LEGACY_BUTTON_IDS.forEach(id => {
      const button =
        document.getElementById(id);

      if (
        !button ||
        !content.contains(button)
      ) {
        return;
      }

      container.appendChild(button);
    });
  }

  /*
   * RETIRAR DASHBOARD ANTIGUO
   *
   * Solo cuando la navegación V3
   * está habilitada.
   */

  function removeLegacyDashboard() {
    if (!navigationEnabled()) return;

    content.querySelector(
      '#adminDashboardGrid'
    )?.remove();

    content.querySelectorAll(
      '.admin-dashboard-column'
    ).forEach(column => {
      column.remove();
    });
  }

  /*
   * REGRESOS PRINCIPALES
   */

  function isHomeBackButton(button) {
    return Boolean(
      button &&
      content.contains(button) &&
      HOME_BACK_IDS.includes(button.id)
    );
  }

  function isLegacyManagementBack(button) {
    if (
      !button ||
      !content.contains(button) ||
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
   * LISTADOS DE RESERVAS
   */

  function isAdminBookingList() {
    return Boolean(
      navigationEnabled() &&
      state.view === 'admin' &&
      !isSharedHome() &&
      content.querySelector(
        '[data-filter="pending"]'
      ) &&
      content.querySelector(
        '[data-filter="confirmed"]'
      ) &&
      content.querySelector(
        '[data-filter="all"]'
      )
    );
  }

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
      content.querySelector('.admin-tabs');

    if (!tabs) return;

    const button =
      document.createElement('button');

    button.id = 'staffBookingsBackV2';
    button.type = 'button';
    button.className = 'ghost';

    button.textContent =
      '← Volver a Inicio';

    button.onclick = openSharedHome;

    tabs.insertAdjacentElement(
      'beforebegin',
      button
    );
  }

  /*
   * INTERCEPTAR REGRESOS
   */

  function handleBackClick(event) {
    if (!navigationEnabled()) return;

    const button =
      event.target.closest('button');

    if (
      !button ||
      !content.contains(button)
    ) {
      return;
    }

    /*
     * Nueva reserva abierta desde Inicio.
     */

    if (button.id === 'pbBack') {
      if (!phoneBookingFromHome) return;

      event.preventDefault();
      event.stopImmediatePropagation();

      openSharedHome();
      return;
    }

    /*
     * Conservar navegación interna.
     */

    if (
      INTERNAL_BACK_IDS.includes(button.id)
    ) {
      return;
    }

    const shouldGoHome =
      isHomeBackButton(button) ||
      isLegacyManagementBack(button);

    if (!shouldGoHome) return;

    /*
     * Control horario:
     * conservar limpieza interna original.
     */

    if (button.id === 'staffTimeBack') {
      queueMicrotask(() => {
        if (navigationEnabled()) {
          openSharedHome();
        }
      });

      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    openSharedHome();
  }

  /*
   * TEXTOS DE REGRESO
   */

  function updateBackButtons() {
    if (!navigationEnabled()) return;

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
   * LIMPIEZA Y PREPARACIÓN
   */

  function cleanSharedScreen() {
    if (!navigationEnabled()) return;

    installBottomNav();
    moveLegacyButtons();
    removeLegacyDashboard();
    installBookingBackButton();
    updateBackButtons();

    document.body.classList.add(
      'staff-v2-active'
    );
  }

  /*
   * OBSERVADOR
   */

  const observer = new MutationObserver(() => {
    if (
      !navigationEnabled() ||
      scheduled
    ) {
      return;
    }

    scheduled = true;

    requestAnimationFrame(() => {
      scheduled = false;
      cleanSharedScreen();
    });
  });

  observer.observe(content, {
    childList: true,
    subtree: true
  });

  /*
   * REGISTRAR ORIGEN DE NUEVA RESERVA
   */

  document.addEventListener(
    'click',
    event => {
      if (!navigationEnabled()) return;

      const button =
        event.target.closest('button');

      if (
        button?.id === 'staffHomeNewBooking' &&
        isSharedHome()
      ) {
        phoneBookingFromHome = true;
      }
    },
    true
  );

  /*
   * REGRESOS
   */

  document.addEventListener(
    'click',
    handleBackClick,
    true
  );

  /*
   * INSTALACIÓN INICIAL
   */

  const timer = setInterval(() => {
    if (!state?.profile) return;

    clearInterval(timer);

    if (navigationEnabled()) {
      cleanSharedScreen();
    }
  }, 250);

  /*
   * FUNCIONES PÚBLICAS
   */

  window.cleanStaffNavigationV2 =
    cleanSharedScreen;

  window.refreshSharedNavigationV3 =
    cleanSharedScreen;

})();
