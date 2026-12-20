/* Hipica de Llivia: mostrar controles push solo en Inicio. */
(() => {
  'use strict';

  function init() {
    const host = document.getElementById('privateView');
    const content = document.getElementById('content');
    if (!host || !content) return;
    if (document.getElementById('hipica-push-controls')) return;

    const box = document.createElement('div');
    box.id = 'hipica-push-controls';
    box.style.cssText = 'padding:10px 16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center';

    const enable = document.createElement('button');
    enable.type = 'button';
    enable.className = 'secondary';
    enable.textContent = '🔔 Activar notificaciones';

    const disable = document.createElement('button');
    disable.type = 'button';
    disable.className = 'ghost';
    disable.textContent = 'Desactivar notificaciones';

    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.style.fontSize = '0.9em';

    async function run(action) {
      enable.disabled = true;
      disable.disabled = true;
      status.textContent = 'Procesando…';
      try {
        if (!window.HipicaPush || typeof window.HipicaPush[action] !== 'function') {
          throw new Error('Módulo Push no cargado');
        }
        await window.HipicaPush[action]();
        status.textContent = action === 'enable'
          ? 'Notificaciones activadas en este dispositivo.'
          : 'Notificaciones desactivadas en este dispositivo.';
      } catch (error) {
        status.textContent = error?.message || 'No se pudo completar la operación.';
      } finally {
        enable.disabled = false;
        disable.disabled = false;
      }
    }

    enable.addEventListener('click', () => run('enable'));
    disable.addEventListener('click', () => run('disable'));
    box.append(enable, disable, status);

    // Los controles se mantienen fuera de content, que la app reconstruye
    // al navegar. Solo se muestran en la home del cliente o la home compartida
    // del personal y Administracion.
    if (content.parentNode === host) host.insertBefore(box, content);
    else host.append(box);

    function updateVisibility() {
      const appVisible = !host.classList.contains('hidden') &&
        getComputedStyle(host).display !== 'none';
      const view = typeof state !== 'undefined' ? state?.view : null;
      const clientHome = view === 'home';
      const staffAdminHome = !!content.querySelector('.staff-home-v2');
      const show = appVisible && (clientHome || staffAdminHome);
      box.style.display = show ? 'flex' : 'none';
      box.setAttribute('aria-hidden', show ? 'false' : 'true');
    }

    // Los cambios de vista suelen reconstruir #content o alternar #privateView.
    // Observar ambos evita que los botones permanezcan visibles en otras pantallas.
    const observer = new MutationObserver(updateVisibility);
    observer.observe(content, { childList: true, subtree: true });
    observer.observe(host, { attributes: true, attributeFilter: ['class', 'style'] });
    updateVisibility();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
