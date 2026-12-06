/* Hípica de Llívia: controles de notificaciones push. */
(() => {
  'use strict';
  function init() {
    const host = document.getElementById('privateView');
    if (!host || document.getElementById('hipica-push-controls')) return;
    const box = document.createElement('div');
    box.id = 'hipica-push-controls';
    box.style.cssText = 'padding:10px 16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center';
    const enable = document.createElement('button');
    enable.type = 'button'; enable.className = 'secondary';
    enable.textContent = '🔔 Activar notificaciones';
    const disable = document.createElement('button');
    disable.type = 'button'; disable.className = 'ghost';
    disable.textContent = 'Desactivar notificaciones';
    const status = document.createElement('span');
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    status.style.fontSize = '0.9em';
    async function run(action) {
      enable.disabled = disable.disabled = true;
      status.textContent = 'Procesando…';
      try {
        if (!window.HipicaPush) throw new Error('Módulo Push no cargado');
        await window.HipicaPush[action]();
        status.textContent = action === 'enable' ? 'Notificaciones activadas en este dispositivo.' : 'Notificaciones desactivadas en este dispositivo.';
      } catch (err) {
        status.textContent = err?.message || 'No se pudo completar la operación.';
      } finally { enable.disabled = disable.disabled = false; }
    }
    enable.addEventListener('click', () => run('enable'));
    disable.addEventListener('click', () => run('disable'));
    box.append(enable, disable, status);
    const content = document.getElementById('content');
    if (content?.parentNode === host) host.insertBefore(box, content);
    else host.append(box);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
