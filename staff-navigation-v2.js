(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * Navegación del personal V2.6
   *
   * Barra inferior permanente.
   * Navegación directa.
   * Regresos centralizados.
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

  const HOME_BACK_IDS = [
    'staffTimeBack',
    'calendarBack',
    'clBack',
    'horseDirectoryBack',
    'passBack',
    'adminConsentsBack',
    'chargeHistoryBack',
    'staffMenuBack',
    'alertBack',
    'horseDirectoryBack'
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

  function isStaff() {
    return (
      state?.profile?.role === 'staff' &&
      state.profile.active === true
    );
  }

  function isStaffHome() {
    return Boolean(
      content.querySelector('.staff-home-v2')
    );
  }

  /*
   * NAVEGACIÓN DIRECTA
   */

  function openModule(name, ...args) {
    const action = window[name];

    if (typeof action !== 'function') {
      toast('Este módulo no está disponible.');
      return false;
    }

    try {
      const result = action(...args);

      if (result && typeof result.catch === 'function') {
        result.catch(error => {
          console.error(error);
          toast('No se pudo abrir el módulo.');
        });
      }

      return true;

    } catch (error) {
      console.error(error);
      toast('No se pudo abrir el módulo.');
      return false;
    }
  }

  function openStaffHome() {
    if (!isStaff() || navigatingHome) return;

    navigatingHome = true;

    try {
      window.staffManagementMenuActive = false;
      phoneBookingFromHome = false;
      state.view = 'admin';

      if (
        typeof window.renderStaffHomeV2 !== 'function'
      ) {
        toast('No se ha cargado el inicio.');
        return;
      }

      window.renderStaffHomeV2();

      const title = document.getElementById('pageTitle');
      if (title) title.textContent = 'Inicio';

      activeSection = 'home';
      updateActiveNav();
      closeMore();

      window.scrollTo(0, 0);

    } finally {
      navigatingHome = false;
    }
  }

  window.openStaffHome = openStaffHome;

  /*
   * DETECTAR FORMULARIOS CON CAMBIOS
   *
   * Se registra el cambio cuando el usuario
   * modifica un campo.
   */

  let formDirty = false;

  document.addEventListener('input', event => {
    if (!isStaff()) return;

    if (
      event.target.matches(
        'input,textarea,select'
      )
    ) {
      formDirty = true;
    }
  });

  document.addEventListener('change', event => {
    if (!isStaff()) return;

    if (
      event.target.matches(
        'input,textarea,select'
      )
    ) {
      formDirty = true;
    }
  });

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
   * BARRA INFERIOR
   */

  function installBottomNav() {
    if (!isStaff()) return;

    if (document.getElementById(NAV_ID)) {
      return;
    }

    const nav = document.createElement('nav');

    nav.id = NAV_ID;
    nav.className = 'staff-bottom-nav-v2';

    nav.setAttribute(
      'aria-label',
      'Navegación del personal'
    );

    nav.innerHTML = `
      <button
        type="button"
        data-staff-nav="home"
        class="active"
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

    const more = document.createElement('div');

    more.id = MORE_ID;
    more.className = 'staff-more-menu-v2 hidden';

    more.innerHTML = `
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
    `;

    document.body.appendChild(more);

    nav.querySelectorAll('[data-staff-nav]')
      .forEach(button => {
        button.addEventListener('click', () => {
          navigate(button.dataset.staffNav);
        });
      });

    more.querySelectorAll('[data-staff-more]')
      .forEach(button => {
        button.addEventListener('click', () => {
          navigate(button.dataset.staffMore);
        });
      });

    updateActiveNav();
  }

  function updateActiveNav() {
    const nav = document.getElementById(NAV_ID);

    if (!nav) return;

    nav.querySelectorAll('[data-staff-nav]')
      .forEach(button => {
        const section = button.dataset.staffNav;

        const active =
          section === activeSection ||
          (
            section === 'more' &&
            ['consents', 'charges'].includes(activeSection)
          );

        button.classList.toggle('active', active);

        if (active) {
          button.setAttribute('aria-current', 'page');
        } else {
          button.removeAttribute('aria-current');
        }
      });
  }

  function closeMore() {
    document.getElementById(MORE_ID)
      ?.classList.add('hidden');

    document.querySelector(
      '[data-staff-nav="more"]'
    )?.setAttribute('aria-expanded', 'false');
  }

  function toggleMore() {
    const menu = document.getElementById(MORE_ID);
    if (!menu) return;

    const opening = menu.classList.contains('hidden');

    menu.classList.toggle('hidden', !opening);

    document.querySelector(
      '[data-staff-nav="more"]'
    )?.setAttribute(
      'aria-expanded',
      String(opening)
    );
  }

  function navigate(section) {
    if (!isStaff()) return;

    if (section === 'more') {
      toggleMore();
      return;
    }

    if (!confirmNavigation()) return;

    if (section === 'home') {
      openStaffHome();
      return;
    }

    const actions = {
      clients: 'openAdminClients',
      horses: 'openAdminHorseDirectory',
      passes: 'openAdminPasses',
      consents: 'openAdminConsents',
      charges: 'openAdminChargeHistory'
    };

    const action = actions[section];

    if (!action) return;

    if (openModule(action)) {
      activeSection = section;
      updateActiveNav();
      closeMore();
      window.scrollTo(0, 0);
    }
  }

  /*
   * OCULTAR ACCESOS ANTIGUOS
   */

  function getLegacyContainer() {
    let container = document.getElementById(
      'staffLegacyActionsV2'
    );

    if (!container) {
      container = document.createElement('div');
      container.id = 'staffLegacyActionsV2';
      container.hidden = true;
      container.setAttribute('aria-hidden', 'true');
      document.body.appendChild(container);
    }

    return container;
  }

  function moveLegacyButtons() {
    if (!isStaff()) return;

    const container = getLegacyContainer();

    LEGACY_BUTTON_IDS.forEach(id => {
      const button = document.getElementById(id);

      if (!button || !content.contains(button)) return;

      container.appendChild(button);
    });
  }

  function removeLegacyDashboard() {
    if (!isStaff()) return;

    content.querySelector('#adminDashboardGrid')?.remove();

    content.querySelectorAll('.admin-dashboard-column')
      .forEach(column => column.remove());
  }

  /*
   * REGRESOS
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
    ).trim().replace(/\s+/g, ' ').toLowerCase();

    return [
      '← volver a gestión',
      'volver a gestión',
      '← volver a solicitudes',
      'volver a solicitudes',
      '← volver al panel',
      'volver al panel'
    ].includes(text);
  }

  function isAdminBookingList() {
    return Boolean(
      state.view === 'admin' &&
      !isStaffHome() &&
      content.querySelector('[data-filter="pending"]') &&
      content.querySelector('[data-filter="confirmed"]') &&
      content.querySelector('[data-filter="all"]')
    );
  }

  function installBookingBackButton() {
    if (!isAdminBookingList()) return;

    if (content.querySelector('#staffBookingsBackV2')) return;

    const tabs = content.querySelector('.admin-tabs');
    if (!tabs) return;

    const button = document.createElement('button');

    button.id = 'staffBookingsBackV2';
    button.type = 'button';
    button.className = 'ghost';
    button.textContent = '← Volver a Inicio';

    button.onclick = openStaffHome;

    tabs.insertAdjacentElement('beforebegin', button);
  }

  function handleBackClick(event) {
    if (!isStaff()) return;

    const button = event.target.closest('button');

    if (!button || !content.contains(button)) return;

    if (button.id === 'pbBack') {
      if (!phoneBookingFromHome) return;

      event.preventDefault();
      event.stopImmediatePropagation();

      openStaffHome();
      return;
    }

    if (INTERNAL_BACK_IDS.includes(button.id)) return;

    if (
      !isHomeBackButton(button) &&
      !isLegacyManagementBack(button)
    ) {
      return;
    }

    if (button.id === 'staffTimeBack') {
      queueMicrotask(openStaffHome);
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    openStaffHome();
  }

  function updateBackButtons() {
    if (!isStaff()) return;

    content.querySelectorAll('button').forEach(button => {
      if (
        isHomeBackButton(button) ||
        isLegacyManagementBack(button)
      ) {
        button.textContent = '← Volver a Inicio';
      }
    });
  }

  /*
   * OBSERVADOR
   */

  function cleanStaffScreen() {
    if (!isStaff()) return;

    installBottomNav();
    moveLegacyButtons();
    removeLegacyDashboard();
    installBookingBackButton();
    updateBackButtons();

    document.body.classList.add('staff-v2-active');
  }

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

  document.addEventListener('click', event => {
    if (!isStaff()) return;

    const button = event.target.closest('button');

    if (
      button?.id === 'staffHomeNewBooking' &&
      isStaffHome()
    ) {
      phoneBookingFromHome = true;
    }
  }, true);

  document.addEventListener(
    'click',
    handleBackClick,
    true
  );

  const timer = setInterval(() => {
    if (!state?.profile) return;

    clearInterval(timer);

    if (isStaff()) {
      cleanStaffScreen();
    }
  }, 250);

  window.cleanStaffNavigationV2 = cleanStaffScreen;

})();
