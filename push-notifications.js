/* Hipica de Llivia - Web Push subscription management v2.
 * Paste your PUBLIC VAPID key below. Never put the private key here.
 * Exposes window.HipicaPush.enable(), .disable(), .status().
 * Call enable() only from a user-click handler after login.
 */
(() => {
  'use strict';
  const VAPID_PUBLIC_KEY = 'BGwjKMjYwOTKKthsUZjcRMTItMMfmEWJcd2tSm5ZdF_dtKdu-BB0nnaW_etkNHOq9GvQm7OYDAW1SF_AHmFCa8o';
  const SW_PATH = new URL('sw.js', document.baseURI).pathname;
  const decodeBase64Url = (s) => {
    const padded = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4);
    const raw = atob(padded);
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  };
  let client = null;
  const getDb = () => {
    if (client) return client;
    const cfg = window.HIPICA_CONFIG;
    if (!cfg?.supabaseUrl || !cfg?.supabasePublishableKey || !window.supabase?.createClient) {
      throw new Error('Configuracion de Supabase no disponible.');
    }
    client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    return client;
  };
  async function currentUser(db) {
    const { data, error } = await db.auth.getUser();
    if (error || !data?.user?.id) throw new Error('Debes iniciar sesion.');
    return data.user;
  }
  async function registration() {
    if (!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      throw new Error('Este navegador no admite Web Push en este contexto. En iPhone, instala la web en la pantalla de inicio.');
    }
    return navigator.serviceWorker.register(SW_PATH, { scope: new URL('./', document.baseURI).pathname });
  }
  async function enable() {
    if (VAPID_PUBLIC_KEY.startsWith('PEGA_AQUI')) throw new Error('Falta configurar la clave publica VAPID.');
    const db = getDb();
    const user = await currentUser(db);
    const reg = await registration();
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('Permiso de notificaciones no concedido.');
    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true, applicationServerKey: decodeBase64Url(VAPID_PUBLIC_KEY)
    });
    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error('Suscripcion incompleta.');
    const { error } = await db.from('push_subscriptions').upsert({
      user_id: user.id, endpoint: json.endpoint, p256dh: json.keys.p256dh,
      auth_key: json.keys.auth, user_agent: navigator.userAgent, enabled: true,
      updated_at: new Date().toISOString()
    }, { onConflict: 'endpoint' });
    if (error) throw new Error('No se pudo guardar la suscripcion: ' + error.message);
    return { enabled: true };
  }
  async function disable() {
    const db = getDb();
    const user = await currentUser(db);
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      const { error } = await db.from('push_subscriptions').delete()
        .eq('user_id', user.id).eq('endpoint', sub.endpoint);
      if (error) throw new Error('No se pudo eliminar la suscripcion: ' + error.message);
      await sub.unsubscribe();
    }
    return { enabled: false };
  }
  async function status() {
    if (!('Notification' in window)) return { supported: false, permission: 'unsupported', subscribed: false };
    const supported = window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window;
    const reg = supported ? await registration() : null;
    return { supported, permission: Notification.permission, subscribed: !!(reg && await reg.pushManager.getSubscription()) };
  }
  window.HipicaPush = Object.freeze({ enable, disable, status });
  window.addEventListener('load', () => { registration().catch(console.warn); }, { once: true });
})();
