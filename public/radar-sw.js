self.addEventListener('push', event => {
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.some(client => client.visibilityState === 'visible')) return;
    await self.registration.showNotification('Radar okazji', {
      body: 'Nowe dopasowanie. Otwórz Wystawkę, żeby sprawdzić dostępność.',
      tag: 'wystawka-radar'
    });
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/?radar=1'));
});
