// Push only. No network interception, offline caches, auth tokens or chat keys.
const home = new URL('./', self.registration.scope)
const icons = new URL('icon-192.png', home).href
const kinds = {
  chat: ['Song song', 'Bạn có tin nhắn mới.'],
  pet: ['Mochi đang đợi bạn', 'Điểm danh hôm nay để giữ chuỗi của hai đứa nhé!'],
  test: ['Song song', 'Thông báo đã hoạt động trên thiết bị này.'],
}
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('push', (event) => {
  let kind
  try {
    kind = event.data?.json()?.kind
  } catch {}
  if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(kinds, kind)) return
  const [title, body] = kinds[kind]
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: icons,
      lang: 'vi',
      tag: 'song-song-' + kind,
      data: { kind },
    }),
  )
})
self.addEventListener('notificationclick', (event) => {
  const kind = event.notification.data?.kind
  event.notification.close()
  if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(kinds, kind)) return
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const tab of windows) {
        const current = new URL(tab.url)
        if (current.origin !== home.origin || current.pathname !== home.pathname) continue
        try {
          const active = await tab.focus()
          active.postMessage({ type: 'song-song:notification', kind })
          return
        } catch {}
      }
      await self.clients.openWindow(new URL('#' + (kind === 'test' ? 'notifications' : kind), home).href)
    })(),
  )
})
