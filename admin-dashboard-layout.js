(() => {
  'use strict';

  /*
   * HÍPICA DE LLÍVIA
   * Dashboard Layout V2
   *
   * ADMIN:
   * Mantiene Operativa y Gestión.
   *
   * STAFF:
   * Utiliza el nuevo inicio V2.
   * No reconstruye el Dashboard antiguo.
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

  const STYLE_ID = 'adminDashboardLayoutV2Styles';

  /*
   * PERMISOS
   */

  function isAdmin() {
    return state?.profile?.role === 'admin';
  }

  function isStaff() {
    return state?.profile?.role === 'staff';
  }

  /*
   * ESTILOS
   */

  if (!document.getElementById(STYLE_ID)) {

    const style = document.createElement('style');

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
   * CONSTRUIR DASHBOARD
   *
   * Solo para administradores.
   */

  function buildDashboardLayout() {

    if (state.view !== 'admin') {
      return;
    }

    /*
     * El trabajador tiene su propio
     * Dashboard V2.
     */

    if (isStaff()) {
      return;
    }

    if (!isAdmin()) {
      return;
    }

    /*
     * No reconstruir el Dashboard
     * dentro de Gestión de personal.
     */

    if (
      window.staffManagementMenuActive === true
    ) {
      return;
    }

    const hero = content.querySelector('.hero');

    if (!hero) {
      return;
    }

    let grid = content.querySelector(
      '#adminDashboardGrid'
    );

    if (!grid) {

      grid = document.createElement('div');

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
      grid.querySelector('#adminOperational');

    const management =
      grid.querySelector('#adminManagement');

    if (!operational || !management) {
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
   * Únicamente reconstruye las
   * columnas para administradores.
   */

  let scheduled = false;

  const observer = new MutationObserver(() => {

    if (!isAdmin()) return;

    if (state.view !== 'admin') return;

    if (scheduled) return;

    scheduled = true;

    requestAnimationFrame(() => {
      scheduled = false;
      buildDashboardLayout();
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

    if (isStaff()) {
      clearInterval(timer);
      return;
    }

    if (!isAdmin()) {
      clearInterval(timer);
      return;
    }

    buildDashboardLayout();

    const ready = BUTTON_IDS.every(id =>
      document.getElementById(id)
    );

    if (ready) {
      clearInterval(timer);
    }

  }, 250);

})();
