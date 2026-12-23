// Part of the service worker (see vite.config.ts), so it can show reminders while the app is closed.
self.addEventListener('push', (event) => {
  let reminder = {}
  try {
    reminder = event.data.json()
  } catch {
    // Phones stop delivering when a notification isn't shown, so always show something.
  }
  const { title = 'Life companion', body = 'Open the app to see what is new.', url = '/', tag } = reminder
  event.waitUntil(self.registration.showNotification(title, { body, tag, icon: '/road-192.png', data: { url } }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { url } = event.notification.data
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (!open) return self.clients.openWindow(url)
    // The app decides whether to go there, so it never closes a form someone is filling in.
    open.postMessage({ open: url })
    return open.focus()
  })())
})
