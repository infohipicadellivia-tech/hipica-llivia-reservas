(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * SHELL COMPARTIDO V3.0
   *
   * Staff y Admin utilizan el
   * Dashboard compartido.
   *
   * Los clientes mantienen su navegación.
   */

  const STAFF_ROLES = ['staff', 'admin'];

  let shellApplied = false;

  /*
   * PERMISOS
   */

  function isStaffUser() {
    return (
      state?.profile?.active === true &&
      STAFF_ROLES.includes(
        state.profile.role
      )
    );
  }

  /*
   * OCULTAR NAVEGACIÓN DEL CLIENTE
   */

  function hideClientNavigation() {
    if (!isStaffUser()) return;

    const nav =
      document.querySelector('.bottom-nav');

    if (
      nav &&
      !nav.classList.contains('hidden')
    ) {
      nav.classList.add('hidden');
    }
  }

  /*
   * ABRIR DASHBOARD COMPARTIDO
   */

  function openSharedDashboard() {
    if (!isStaffUser()) return;

    /*
     * Activar navegación V3
     * exclusivamente para administración.
     */

    if (
      state.profile.role === 'admin'
    ) {
      window.adminHomeV3Enabled = true;
    }

    /*
     * Los módulos existentes siguen
     * utilizando state.view = 'admin'.
     */

    state.view = 'admin';

    if (
      typeof window.renderStaffHomeV2 ===
      'function'
    ) {
      window.renderStaffHomeV2();
    } else {
      /*
       * Recuperación si el módulo V3
       * todavía no está disponible.
       */
      if (
        typeof setView === 'function'
      ) {
        setView('admin');
      }
    }

    /*
     * Preparar barra inferior compartida.
     */

    if (
      typeof window.refreshSharedNavigationV3 ===
      'function'
    ) {
      window.refreshSharedNavigationV3();
    }

    hideClientNavigation();
  }

  /*
   * INSTALACIÓN INICIAL
   */

  function applyStaffShell() {
    if (
      !isStaffUser() ||
      shellApplied
    ) {
      return;
    }

    shellApplied = true;

    hideClientNavigation();

    /*
     * Esperamos brevemente a que
     * los módulos estén registrados.
     */

    setTimeout(
      openSharedDashboard,
      350
    );
  }

  /*
   * OBSERVAR NAVEGACIÓN DE CLIENTES
   */

  const navObserver =
    new MutationObserver(() => {
      if (!isStaffUser()) return;

      hideClientNavigation();
    });

  navObserver.observe(
    document.body,
    {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class']
    }
  );

  /*
   * ESPERAR PERFIL
   */

  const timer = setInterval(() => {
    if (!state?.profile) return;

    clearInterval(timer);

    applyStaffShell();
  }, 150);

})();
