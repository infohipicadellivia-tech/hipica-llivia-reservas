(() => {
  'use strict';
  /* Hípica de Llívia: acciones de pendientes desde Inicio.
   * No realiza RPCs de negocio. Usa el puente de admin.js para mantener
   * las validaciones de aforo, garantías, bonos y confirmaciones.
   */
  const ID = 'homeBookingActionsV1Styles';
  if (!document.getElementById(ID)) {
    const style = document.createElement('style');
    style.id = ID;
    style.textContent = `
      #staffHomePending .home-pending-actions {display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}
      #staffHomePending .home-pending-actions button {width:auto;min-height:34px;margin:0;padding:7px 11px;border-radius:9px;font-size:12px;font-weight:750}
      #staffHomePending .home-pending-actions .home-pending-reject {background:#f7e6e1;color:#955247;border:1px solid #ecd0c9}
      #staffHomePending .home-pending-actions .home-pending-detail {background:#fff;border:1px solid #d7e2da;color:#214d3d}
      #staffHomePending .home-pending-actions button:disabled {opacity:.55}
    `;
    document.head.appendChild(style);
  }
  const notify = message => typeof window.toast === 'function' ? window.toast(message) : alert(message);
  const isStaff = () => !!state?.profile && ['admin','staff'].includes(state.profile.role);
  let running = false;
  let scheduled = false;
  let currentRoot = null;

  function createButton(text, className, action, bookingId) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.className = className;
    button.dataset.homePendingAction = action;
    button.dataset.bookingId = bookingId;
    return button;
  }

  async function invoke(action, bookingId, row) {
    if (!isStaff() || running) return;
    if (typeof window.runAdminBookingActionFromHome !== 'function') {
      return notify('No está cargado el puente de Gestión. Revisa admin.js.');
    }
    running = true;
    const buttons = [...row.querySelectorAll('button')];
    buttons.forEach(button => button.disabled = true);
    try {
      // admin.js conserva sus confirmaciones y validaciones originales.
      await window.runAdminBookingActionFromHome(action, bookingId);
    } catch (error) {
      console.error('Error gestionando reserva desde Inicio:', error);
      notify('No se pudo completar la gestión.');
    } finally {
      running = false;
      buttons.forEach(button => { if (button.isConnected) button.disabled = false; });
    }
  }

  function enhance() {
    scheduled = false;
    if (!isStaff()) return;
    const root = document.getElementById('staffHomePending');
    if (!root) return;
    currentRoot = root;
    root.querySelectorAll('[data-home-manage-booking]').forEach(manage => {
      const bookingId = manage.dataset.homeManageBooking;
      const row = manage.closest('.home-booking');
      if (!bookingId || !row || row.dataset.homeActionsInstalled === '1') return;
      row.dataset.homeActionsInstalled = '1';
      const status = row.querySelector('.status')?.textContent?.toLowerCase() || '';
      const guarantee = status.includes('garantía');
      const actions = document.createElement('div');
      actions.className = 'home-pending-actions';
      if (guarantee) {
        actions.appendChild(createButton('Generar enlace de garantía','secondary','guarantee-link',bookingId));
      } else {
        actions.appendChild(createButton('Confirmar','primary','confirm',bookingId));
        actions.appendChild(createButton('Rechazar','home-pending-reject','reject',bookingId));
      }
      // Keep original Gestión access as a fallback for complex cases.
      manage.textContent = 'Gestión completa';
      manage.classList.add('home-pending-detail');
      manage.parentElement?.insertAdjacentElement('beforebegin',actions);
      actions.querySelectorAll('[data-home-pending-action]').forEach(button => {
        button.addEventListener('click', () => invoke(button.dataset.homePendingAction, bookingId, row));
      });
    });
  }
  const observer = new MutationObserver(() => {
    if (scheduled || running) return;
    scheduled = true;
    setTimeout(enhance, 0);
  });
  observer.observe(document.body, {childList:true,subtree:true});
  enhance();
})();
