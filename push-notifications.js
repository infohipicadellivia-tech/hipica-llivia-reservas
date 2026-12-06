/* Hipica de Llivia - Web Push bootstrap (phase 1).
 * Registers service worker only. No permission prompt or subscription yet.
 */
(() => {
  'use strict';
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  window.addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      console.info('[Hipica Push] Service worker registrado');
    } catch (error) {
      console.warn('[Hipica Push] No se pudo registrar el service worker:', error);
    }
  }, { once: true });
})();
