(() => {
  'use strict';

  const STAFF_ROLES = ['staff', 'admin'];

  let shellApplied = false;

  function isStaffUser() {
    return !!state.profile &&
      STAFF_ROLES.includes(state.profile.role);
  }

  function applyStaffShell() {
    if (!isStaffUser() || shellApplied) return;

    shellApplied = true;

    const nav = document.querySelector('.bottom-nav');

    if (nav) {
      nav.classList.add('hidden');
    }

    const goHome = () => {
      if (state.profile?.role === 'staff') {

        state.view = 'admin';

        if (
          typeof window.renderStaffHomeV2 === 'function'
        ) {
          window.renderStaffHomeV2();
        } else {
          setView('admin');
        }

      } else {
        setView('admin');
      }
    };

    setTimeout(goHome, 350);
  }

  const navObserver = new MutationObserver(() => {
    if (!isStaffUser()) return;

    const nav = document.querySelector('.bottom-nav');

    if (nav && !nav.classList.contains('hidden')) {
      nav.classList.add('hidden');
    }
  });

  navObserver.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class']
  });

  const timer = setInterval(() => {
    if (state?.profile) {
      applyStaffShell();
      clearInterval(timer);
    }
  }, 150);

})();
