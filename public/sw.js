// Service Worker untuk Web Push Notification (PWA) — Absensi PTL PP Nurul Falah

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Menerima push notification dari server (meski browser sedang ditutup)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Absensi PTL — PP Nurul Falah',
    body: 'Ada pembaruan kegiatan pondok.',
    url: '/santri',
    tag: 'absensi-ptl-notif',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text();
    }
  }

  const options = {
    body: payload.body,
    icon: '/notif-icon.png',
    badge: '/notif-badge.png?v=2',
    tag: payload.tag || 'absensi-ptl-notif',
    renotify: true,
    vibrate: [200, 100, 200],
    data: {
      url: payload.url || '/santri',
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

// Saat santri mengetuk notifikasi di HP -> langsung buka halaman tujuan
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/santri';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
