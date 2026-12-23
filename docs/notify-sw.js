// Push only. No network interception, offline caches, auth tokens or chat keys.
const home = new URL('./', self.registration.scope)
const icons = new URL('icon-192.png', home).href
const kinds = {
  chat: ['Song song', 'Bạn có tin nhắn mới.'],
  pet: ['Mochi đang đợi bạn', 'Điểm danh hôm nay để giữ chuỗi của hai đứa nhé!'],
  test: ['Song song', 'Thông báo đã hoạt động trên thiết bị này.'],
  event: ['Sắp đến giờ', 'Chạm để xem hoạt động trong Song song.'],
}
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('push', (event) => {
  let payload
  try {
    payload = event.data?.json()
  } catch {
    return
  }
  const kind = payload?.kind
  if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(kinds, kind)) return
  let [title, body] = kinds[kind]
  let hash = '#' + (kind === 'test' ? 'notifications' : kind)
  let tag = 'song-song-' + kind
  if (kind === 'event') {
    const { day, minute, ref } = payload
    if (
      typeof day !== 'string' ||
      !/^\d{4}-\d\d-\d\d$/.test(day) ||
      !Number.isInteger(minute) ||
      minute < 0 ||
      minute >= 1440 ||
      !/^[0-9a-f]{20}$/.test(ref)
    )
      return
    const pad = (n) => String(n).padStart(2, '0')
    title = 'Sắp đến giờ · ' + pad(Math.floor(minute / 60)) + ':' + pad(minute % 60)
    hash = '#event/' + day + '/' + minute
    tag += '-' + ref
  }
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: icons,
      lang: 'vi',
      tag,
      data: { kind, hash },
    }),
  )
})
self.addEventListener('notificationclick', (event) => {
  const kind = event.notification.data?.kind
  const hash =
    kind === 'event' ? event.notification.data?.hash : '#' + (kind === 'test' ? 'notifications' : kind)
  event.notification.close()
  if (kind === 'event' && !/^#event\/\d{4}-\d\d-\d\d\/\d{1,4}$/.test(hash)) return
  if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(kinds, kind)) return
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const tab of windows) {
        const current = new URL(tab.url)
        if (current.origin !== home.origin || current.pathname !== home.pathname) continue
        try {
          const active = await tab.focus()
          active.postMessage(
            kind === 'event'
              ? { type: 'song-song:notification', kind, hash }
              : { type: 'song-song:notification', kind },
          )
          return
        } catch {}
      }
      await self.clients.openWindow(new URL(hash, home).href)
    })(),
  )
})
