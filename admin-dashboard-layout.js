(() => {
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

  const style = document.createElement('style');

  style.textContent = `
    #adminDashboardGrid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin: 14px 0 18px;
    }

    .admin-dashboard-column {
      background: #f7f9f8;
      border: 1px solid var(--line);
      border-radius: 15px;
      padding: 14px;
    }

    .admin-dashboard-column h3 {
      margin: 0 0 12px;
      color: var(--green);
      font-size: 16px;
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
        padding: 10px;
      }
    }
  `;

  document.head.appendChild(style);

  function buildDashboardLayout() {
    if (state.view !== 'admin') return;

  // No reconstruir el Dashboard cuando
  // estamos dentro de Gestión de personal.
  if (window.staffManagementMenuActive === true) {
    return;
  }
    const hero = content.querySelector('.hero');
    if (!hero) return;

    let grid = content.querySelector('#adminDashboardGrid');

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

      hero.insertAdjacentElement('afterend', grid);
    }

    const operational =
      grid.querySelector('#adminOperational');

    const management =
      grid.querySelector('#adminManagement');

    [
      'newPhoneBooking',
      'openAdminCalendar',
      'openAlerts'
    ].forEach(id => {
      const button = document.getElementById(id);

      if (
        button &&
        button.parentElement !== operational
      ) {
        operational.appendChild(button);
      }
    });

[
  'openClients',
  'openHorseDirectory',
  'openPasses',
  'openAdminConsents',
  'adminChargeHistory'
].forEach(id => {
      const button = document.getElementById(id);

      if (
        button &&
        button.parentElement !== management
      ) {
        management.appendChild(button);
      }
    });
  }

  const observer = new MutationObserver(() => {
    if (state.view === 'admin') {
      requestAnimationFrame(buildDashboardLayout);
    }
  });

  observer.observe(content, {
    childList: true,
    subtree: true
  });

  const timer = setInterval(() => {
    if (!state?.profile) return;

    buildDashboardLayout();

    const ready = BUTTON_IDS.every(id =>
      document.getElementById(id)
    );

    if (ready) {
      clearInterval(timer);
    }
  }, 250);
})();
