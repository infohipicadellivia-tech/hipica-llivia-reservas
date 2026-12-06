/* Hípica de Llívia - Web Push service worker.
   Deliberately does not intercept fetch or cache app resources. */
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) { data = {}; }
  const title = typeof data.title === 'string' ? data.title.slice(0, 100) : 'Hípica de Llívia';
  const body = typeof data.body === 'string' ? data.body.slice(0, 240) : 'Tienes una nueva notificación.';
  const target = typeof data.url === 'string' ? data.url : './';
  const appBase = new URL('./', self.registration.scope);
  let url = appBase.href;
  try {
    const parsed = new URL(target, appBase);
    if (parsed.origin === self.location.origin && parsed.pathname.startsWith(appBase.pathname)) url = parsed.href;
  } catch (_) {}
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: new URL('logo-hipica.png', appBase).href,
    badge: new URL('logo-hipica.png', appBase).href,
    tag: typeof data.tag === 'string' ? data.tag.slice(0, 100) : undefined,
    data: { url }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url || self.registration.scope;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.navigate(url);
        return client.focus();
      }
    }
    return clients.openWindow(url);
  })());
});
