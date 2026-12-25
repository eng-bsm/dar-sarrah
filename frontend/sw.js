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
