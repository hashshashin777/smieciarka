const channel = 'radar';
const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });

self.addEventListener('push', event => {
  // WebKit requires a visible notification even with the app in the foreground.
  const alert = self.registration.showNotification('Radar okazji', {
    body: 'Nowe dopasowanie. Otwórz Wystawkę, żeby sprawdzić dostępność.',
    tag: 'wystawka-radar',
    renotify: true,
    icon: '/pwa-192.png',
  });
  const refresh = windows().then(clients => {
    for (const client of clients) {
      client.postMessage({ type: 'wystawka-push', channel, open: false });
    }
  });
  event.waitUntil(Promise.all([alert, refresh]));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const clients = (await windows()).filter(client => client.frameType !== 'nested');
    const current = clients.find(client => client.focused) ??
      clients.find(client => client.visibilityState === 'visible') ?? clients[0];
    if (current) {
      try {
        const focused = await current.focus();
        focused.postMessage({ type: 'wystawka-push', channel, open: true });
        return;
      } catch {
        // The window may have closed while the user was tapping the alert.
      }
    }
    await self.clients.openWindow('/?radar=1');
  })());
});
