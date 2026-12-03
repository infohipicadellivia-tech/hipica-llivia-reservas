(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * DASHBOARD LAYOUT V3.1
   *
   * STAFF:
   * Utiliza el inicio compartido V3.
   *
   * ADMIN:
   * Utiliza el inicio compartido V3
   * cuando adminHomeV3Enabled = true.
   *
   * El Dashboard antiguo se conserva
   * como respaldo.
   */

  const BUTTON_IDS = [
    'newPhoneBooking',
    'openAdminCalendar',
    'openAlerts',
    'openClients',
    'openHorseDirectory',
    'openPasses',
    'openAdminConsents',
    'adminChargeHistory'
  ];

  const STYLE_ID = 'adminDashboardLayoutV3Styles';

  let scheduled = false;

  /*
   * PERMISOS
   */

  function isAdmin() {
    return (
      state?.profile?.role === 'admin'
    );
  }

  function isStaff() {
    return (
      state?.profile?.role === 'staff'
    );
  }

  /*
   * COMPROBAR SI ESTÁ ACTIVO V3
   */

  function isSharedDashboardEnabled() {
    return (
      isStaff() ||
      (
        isAdmin() &&
        window.adminHomeV3Enabled === true
      )
    );
  }

  /*
   * ESTILOS DEL DASHBOARD ANTIGUO
   *
   * Se conservan únicamente para
   * compatibilidad y recuperación.
   */

  if (!document.getElementById(STYLE_ID)) {

    const style =
      document.createElement('style');

    style.id = STYLE_ID;

    style.textContent = `
      #adminDashboardGrid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
        margin: 14px 0 18px;
      }

      .admin-dashboard-column {
        background: #ffffff;
        border: 1px solid #e5ede7;
        border-radius: 20px;
        padding: 18px;

        box-shadow:
          0 5px 22px rgba(25,55,39,.06);
      }

      .admin-dashboard-column h3 {
        margin: 0 0 12px;
        color: #214d3d;
        font-size: 17px;
      }

      .admin-dashboard-column button {
        display: block;
        width: 100%;
        margin: 8px 0;
      }

      .admin-dashboard-column button:first-of-type {
        margin-top: 0;
      }

      .admin-dashboard-column button:last-of-type {
        margin-bottom: 0;
      }

      @media (max-width: 650px) {

        #adminDashboardGrid {
          grid-template-columns: 1fr;
          gap: 10px;
        }

        .admin-dashboard-column {
          padding: 14px;
        }

      }
    `;

    document.head.appendChild(style);
  }

  /*
   * CONSTRUIR DASHBOARD ANTIGUO
   *
   * Únicamente cuando V3 no está activo.
   */

  function buildDashboardLayout() {

    if (state.view !== 'admin') {
      return;
    }

    /*
     * No reconstruir el Dashboard
     * cuando el inicio compartido V3
     * está habilitado.
     */

    if (isSharedDashboardEnabled()) {
      return;
    }

    /*
     * El Dashboard antiguo solo
     * corresponde a administración.
     */

    if (!isAdmin()) {
      return;
    }

    /*
     * No reconstruir dentro de
     * Gestión de personal.
     */

    if (
      window.staffManagementMenuActive === true
    ) {
      return;
    }

    const hero =
      content.querySelector('.hero');

    if (!hero) {
      return;
    }

    let grid =
      content.querySelector(
        '#adminDashboardGrid'
      );

    if (!grid) {

      grid =
        document.createElement('div');

      grid.id = 'adminDashboardGrid';

      grid.innerHTML = `
        <section class="admin-dashboard-column">

          <h3>Operativa</h3>

          <div id="adminOperational"></div>

        </section>

        <section class="admin-dashboard-column">

          <h3>Gestión</h3>

          <div id="adminManagement"></div>

        </section>
      `;

      hero.insertAdjacentElement(
        'afterend',
        grid
      );
    }

    const operational =
      grid.querySelector(
        '#adminOperational'
      );

    const management =
      grid.querySelector(
        '#adminManagement'
      );

    if (
      !operational ||
      !management
    ) {
      return;
    }

    /*
     * OPERATIVA
     */

    [
      'newPhoneBooking',
      'openAdminCalendar',
      'openAlerts'
    ].forEach(id => {

      const button =
        document.getElementById(id);

      if (
        button &&
        button.parentElement !== operational
      ) {
        operational.appendChild(button);
      }

    });

    /*
     * GESTIÓN
     */

    [
      'openClients',
      'openHorseDirectory',
      'openPasses',
      'openAdminConsents',
      'adminChargeHistory'
    ].forEach(id => {

      const button =
        document.getElementById(id);

      if (
        button &&
        button.parentElement !== management
      ) {
        management.appendChild(button);
      }

    });

  }

  /*
   * OBSERVADOR
   *
   * Solo trabaja cuando el Dashboard
   * antiguo está habilitado.
   */

  const observer =
    new MutationObserver(() => {

      if (!isAdmin()) {
        return;
      }

      if (
        state.view !== 'admin'
      ) {
        return;
      }

      if (
        isSharedDashboardEnabled()
      ) {
        return;
      }

      if (scheduled) {
        return;
      }

      scheduled = true;

      requestAnimationFrame(() => {
        scheduled = false;

        if (
          !isSharedDashboardEnabled()
        ) {
          buildDashboardLayout();
        }
      });

    });

  observer.observe(content, {
    childList: true,
    subtree: true
  });

  /*
   * INSTALACIÓN INICIAL
   *
   * Conservamos la posibilidad
   * de construir el Dashboard antiguo
   * si V3 todavía no está activado.
   */

  const timer = setInterval(() => {

    if (!state?.profile) {
      return;
    }

    if (isSharedDashboardEnabled()) {
      clearInterval(timer);
      return;
    }

    if (!isAdmin()) {
      clearInterval(timer);
      return;
    }

    buildDashboardLayout();

    const ready =
      BUTTON_IDS.every(id =>
        document.getElementById(id)
      );

    if (ready) {
      clearInterval(timer);
    }

  }, 250);

})();
