/**
 * دار سَرَّة — Lightweight Service Worker for App-Like Notifications & Always-Fresh Updates
 * Navigation requests always revalidate with the network first so Home Screen launches never get stuck on old versions.
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.mode === 'navigate' || req.url.includes('version.json')) {
    event.respondWith(
      fetch(new Request(req.url, { cache: 'reload', credentials: 'same-origin' })).catch(() => fetch(req))
    );
  }
});

self.addEventListener('push', event => {
  let payload = { title: 'دار سَرَّة 🌿', body: 'لديك مستجد جديد في الدار', data: { tab: 'home', url: './index.html' } };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = Object.assign(payload, parsed);
      }
    }
  } catch (e) {
    try {
      const txt = event.data && event.data.text();
      if (txt) payload.body = txt;
    } catch (_) {}
  }
  const iconUrl = new URL('../assets/dar-sarrah-icon-192.png', self.location.href).href;
  const badgeUrl = new URL('../assets/dar-sarrah-notif-badge.png', self.location.href).href;
  event.waitUntil(
    self.registration.showNotification(payload.title || 'دار سَرَّة', {
      body: payload.body || '',
      icon: iconUrl,
      badge: badgeUrl,
      dir: 'rtl',
      lang: 'ar',
      vibrate: [140, 60, 140],
      tag: (payload.data && payload.data.key) || `dar_push_${Date.now()}`,
      renotify: true,
      data: Object.assign({ url: './index.html' }, payload.data || {})
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || './index.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({ type: 'DAR_NOTIF_CLICK', data: event.notification.data || {} });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
