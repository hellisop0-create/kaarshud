/* Firebase Cloud Messaging Service Worker for Blue Collor */
self.addEventListener('push', function (event) {
  if (!event.data) return;
  try {
    const payload = event.data.json();
    const title = payload.notification?.title || 'Blue Collor';
    const options = {
      body: payload.notification?.body || 'You have a new marketplace update.',
      data: payload.data || {},
    };
    event.waitUntil(self.registration.showNotification(title, options));
  } catch {
    // ignore malformed push payloads
  }
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const target = event.notification.data?.link || '/';
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (windowClients) {
    for (const client of windowClients) {
      if ('focus' in client) {
        client.navigate(target);
        return client.focus();
      }
    }
    return clients.openWindow(target);
  }));
});
