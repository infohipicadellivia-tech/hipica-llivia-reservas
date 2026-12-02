(() => {
  'use strict';

  const MENU_ID = 'openStaffManagementMenu';

  const MODULES = [
    {
      id: 'openStaffTimeControl',
      label: '🕒 Mi control horario',
      adminOnly: false
    },
    {
      id: 'openAdminStaffAbsences',
      label: '🏖️ Solicitudes del personal',
      adminOnly: true
    },
    {
      id: 'openStaffManagement',
      label: '👥 Trabajadores',
      adminOnly: true
    }
  ];

  let menuOpen = false;
    window.openStaffManagementMenu = openMenu;
  let scheduled = false;

  function allowed() {
    return (
      state?.profile?.active === true &&
      ['staff', 'admin'].includes(state.profile.role)
    );
  }

  function isAdmin() {
    return state?.profile?.role === 'admin';
  }

  function openMenu() {
    if (!allowed()) return;

    menuOpen = true;
    window.staffManagementMenuActive = true;

// Ocultar el panel principal mientras
// mostramos el submenú de personal.
// Ocultar todo el Dashboard principal
// mientras mostramos Gestión de personal.

const dashboardGrid =
  document.getElementById('adminDashboardGrid');

if (dashboardGrid) {
  dashboardGrid.style.display = 'none';
}
    const options = MODULES.filter(
      item => !item.adminOnly || isAdmin()
    );

    content.innerHTML = `
      <button
        id="staffMenuBack"
        class="ghost"
        type="button"
      >
        ← Volver a Gestión
      </button>

    <section class="staff-menu-heading">
  <h2>👥 Gestión de personal</h2>
  <p>
    Control horario, solicitudes
    y gestión de trabajadores.
  </p>
</section>

      <div class="staff-management-options">
        ${options.map(item => `
          <button
            type="button"
            class="secondary"
            data-staff-module="${item.id}"
          >
            ${item.label}
          </button>
        `).join('')}
      </div>
    `;

    const styleId = 'staffManagementMenuStyles';

    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;

    style.textContent = `
  .staff-menu-heading {
  padding: 16px 4px;
  margin-bottom: 12px;
}

.staff-menu-heading h2 {
  margin: 0 0 8px;
  color: #24513f;
}

.staff-menu-heading p {
  margin: 0;
  color: #667b70;
  font-size: 14px;
}
  .staff-management-options {
    display: grid;
    gap: 10px;
    margin-top: 18px;
  }

  .staff-management-options button {
    width: 100%;
    padding: 13px 16px;
    border-radius: 10px;
    border: 1px solid #d7e5dc;
    background: #ffffff;
    color: #24513f;
    font-size: 15px;
    font-weight: 600;
    text-align: left;
    box-shadow: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .staff-management-options button::after {
    content: '›';
    font-size: 22px;
    font-weight: 400;
    color: #789989;
  }

  .staff-management-options button:hover {
    background: #f1f7f3;
    border-color: #a7c8b4;
  }
`;

      document.head.appendChild(style);
    }

  document.getElementById('staffMenuBack')
  .addEventListener('click', () => {
    menuOpen = false;
window.staffManagementMenuActive = false;

setView('admin');
  });

    content.querySelectorAll(
      '[data-staff-module]'
    ).forEach(button => {

      button.addEventListener('click', () => {

        const targetId =
          button.dataset.staffModule;
const actions = {
  openStaffTimeControl:
    window.openStaffTimeControl,

  openAdminStaffAbsences:
    window.openAdminStaffAbsences,

  openStaffManagement:
    window.openStaffEmployees
};

const action = actions[targetId];

if (typeof action !== 'function') {
  alert('No se ha encontrado el módulo solicitado.');
  return;
}

menuOpen = false;
window.staffManagementMenuActive = true;
action();
       
      });

    });
  }

 function installMenu() {
  if (!allowed()) return;
  if (state.view !== 'admin') return;
  if (menuOpen) return;

  const management =
    document.getElementById('adminManagement');

  if (!management) return;

  const isStaffUser = state.profile.role === 'staff';

  const menuButton =
    document.getElementById(MENU_ID);

  const timeButton =
    document.getElementById('openStaffTimeControl');

  // TRABAJADOR: acceso directo
  if (isStaffUser) {
    if (menuButton) {
      menuButton.remove();
    }

    if (timeButton) {
      timeButton.style.display = '';
    }

    // Ocultar módulos exclusivos de administración
    [
      'openAdminStaffAbsences',
      'openStaffManagement'
    ].forEach(id => {
      const button = document.getElementById(id);
      if (button) button.style.display = 'none';
    });

    return;
  }

  // ADMINISTRADOR: menú unificado
  if (!menuButton) {
    const button = document.createElement('button');

    button.id = MENU_ID;
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = '👥 Gestión de personal';

    button.addEventListener('click', openMenu);

    management.appendChild(button);
  }

  // Ocultar botones individuales del administrador
  MODULES.forEach(item => {
    const button = document.getElementById(item.id);

    if (button) {
      button.style.display = 'none';
    }
  });
}
// Vigilar los cambios del Dashboard
// para mantener los botones correctos
// según el rol del usuario.

const observer = new MutationObserver(() => {

  if (scheduled || menuOpen) return;

  scheduled = true;

  requestAnimationFrame(() => {
    scheduled = false;
    installMenu();
  });

});

observer.observe(content, {
  childList: true,
  subtree: true
});

// Comprobar la instalación inicial
// cuando ya se haya cargado el perfil.

const timer = setInterval(() => {

  if (!state?.profile) return;

  clearInterval(timer);
  installMenu();

}, 250);

})();
