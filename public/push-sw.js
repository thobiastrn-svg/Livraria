// Reading reminder: shows the push sent by the reading-reminder function and opens the right page when tapped.
self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = { body: event.data && event.data.text() } }
  const scope = self.registration.scope
  event.waitUntil(self.registration.showNotification(data.title || 'Minha Livraria', {
    body: data.body || 'Que tal ler um pouco hoje?',
    icon: scope + 'icon-192.png',
    badge: scope + 'icon-192.png',
    tag: 'lembrete-de-leitura',
    data: { url: scope + (data.url || '') },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope)) { await w.focus(); return w.navigate(url) }
    }
    return self.clients.openWindow(url)
  })())
})
