(() => {
  'use strict';

  const MENU_ID = 'openStaffManagementMenu';
  const MODULES = [
    { id: 'openStaffTimeControl', label: '🕒 Mi control horario', adminOnly: false },
    { id: 'openAdminStaffAbsences', label: '🏖️ Solicitudes del personal', adminOnly: true },
    { id: 'openStaffManagement', label: '👥 Trabajadores', adminOnly: true },
    { id: 'openAdminStaffTimeCorrections', label: '✏️ Corrección administrativa de jornadas', adminOnly: true }
  ];

  let menuOpen = false;
  let scheduled = false;

  function allowed() {
    return state?.profile?.active === true &&
      ['staff', 'admin'].includes(state.profile.role);
  }
  function isAdmin() {
    return allowed() && state.profile.role === 'admin';
  }
  function openMenu() {
    if (!allowed()) return;
    menuOpen = true;
    window.staffManagementMenuActive = true;

    const dashboardGrid = document.getElementById('adminDashboardGrid');
    if (dashboardGrid) dashboardGrid.style.display = 'none';

    const options = MODULES.filter(item => !item.adminOnly || isAdmin());
    content.innerHTML = `
      <button id="staffMenuBack" class="ghost" type="button">← Volver a Gestión</button>
      <section class="staff-menu-heading">
        <h2>👥 Gestión de personal</h2>
        <p>Control horario, solicitudes y gestión de trabajadores.</p>
      </section>
      <div class="staff-management-options">
        ${options.map(item => `
          <button type="button" class="secondary" data-staff-module="${item.id}">${item.label}</button>
        `).join('')}
      </div>`;

    const styleId = 'staffManagementMenuStyles';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        .staff-menu-heading{padding:16px 4px;margin-bottom:12px}
        .staff-menu-heading h2{margin:0 0 8px;color:#24513f}
        .staff-menu-heading p{margin:0;color:#667b70;font-size:14px}
        .staff-management-options{display:grid;gap:10px;margin-top:18px}
        .staff-management-options button{width:100%;padding:13px 16px;border-radius:10px;border:1px solid #d7e5dc;background:#fff;color:#24513f;font-size:15px;font-weight:600;text-align:left;box-shadow:none;display:flex;align-items:center;justify-content:space-between}
        .staff-management-options button::after{content:'›';font-size:22px;font-weight:400;color:#789989}
        .staff-management-options button:hover{background:#f1f7f3;border-color:#a7c8b4}
      `;
      document.head.appendChild(style);
    }

    document.getElementById('staffMenuBack').addEventListener('click', () => {
      menuOpen = false;
      window.staffManagementMenuActive = false;
      setView('admin');
    });

    content.querySelectorAll('[data-staff-module]').forEach(button => {
      button.addEventListener('click', () => {
        const targetId = button.dataset.staffModule;
        const item = MODULES.find(module => module.id === targetId);
        if (!item || (item.adminOnly && !isAdmin())) return;
        const actions = {
          openStaffTimeControl: window.openStaffTimeControl,
          openAdminStaffAbsences: window.openAdminStaffAbsences,
          openStaffManagement: window.openStaffEmployees,
          openAdminStaffTimeCorrections: window.openAdminStaffTimeCorrections
        };
        const action = actions[targetId];
        if (typeof action !== 'function') {
          alert(targetId === 'openAdminStaffTimeCorrections'
            ? 'La pantalla de corrección administrativa todavía está pendiente de conectar.'
            : 'No se ha encontrado el módulo solicitado.');
          return;
        }
        menuOpen = false;
        window.staffManagementMenuActive = true;
        try {
          const result = action();
          if (result && typeof result.catch === 'function') {
            result.catch(error => {
              console.error('Error abriendo módulo de personal:', error);
              alert('No se pudo abrir el módulo.');
            });
          }
        } catch (error) {
          console.error('Error abriendo módulo de personal:', error);
          alert('No se pudo abrir el módulo.');
        }
      });
    });
  }

  function installMenu() {
    if (!allowed() || state.view !== 'admin' || menuOpen) return;
    const management = document.getElementById('adminManagement');
    if (!management) return;
    const isStaffUser = state.profile.role === 'staff';
    const menuButton = document.getElementById(MENU_ID);
    const timeButton = document.getElementById('openStaffTimeControl');
    if (isStaffUser) {
      if (menuButton) menuButton.remove();
      if (timeButton) timeButton.style.display = '';
      ['openAdminStaffAbsences', 'openStaffManagement', 'openAdminStaffTimeCorrections'].forEach(id => {
        const button = document.getElementById(id);
        if (button) button.style.display = 'none';
      });
      return;
    }
    if (!menuButton) {
      const button = document.createElement('button');
      button.id = MENU_ID;
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = '👥 Gestión de personal';
      button.addEventListener('click', openMenu);
      management.appendChild(button);
    }
    MODULES.forEach(item => {
      const button = document.getElementById(item.id);
      if (button) button.style.display = 'none';
    });
  }

  window.openStaffManagementMenu = openMenu;
  const observer = new MutationObserver(() => {
    if (scheduled || menuOpen) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      installMenu();
    });
  });
  observer.observe(content, { childList: true, subtree: true });
  const timer = setInterval(() => {
    if (!state?.profile) return;
    clearInterval(timer);
    installMenu();
  }, 250);
})();
