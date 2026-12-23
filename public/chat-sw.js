self.addEventListener('push', event => {
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    if (windows.some(client => client.visibilityState === 'visible')) return;
    await self.registration.showNotification('Nowa prywatna wiadomość', {
      body:'Otwórz Wystawkę, aby przeczytać wiadomość.', tag:'wystawka-chat'
    });
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/?chat=1'));
});
