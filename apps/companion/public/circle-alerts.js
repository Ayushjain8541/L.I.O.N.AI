// No fetch handler, account credentials or automatic acknowledgement.
self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('L.I.O.N. · Trusted Circle / 信任圈', {
    body: event.data.text(),
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/circle'))
})
