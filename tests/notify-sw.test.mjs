import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { defaultAlerts, notificationKind } from '../src/notifications.ts'

const scope = 'https://example.test/Song-Song-duo/'
function start(tabs = []) {
  const listeners = {},
    notices = [],
    opened = []
  const self = {
    registration: {
      scope,
      async showNotification(title, options) {
        notices.push({ title, ...options })
      },
    },
    clients: {
      async matchAll() {
        return tabs
      },
      async openWindow(url) {
        opened.push(url)
      },
    },
    addEventListener(t, fn) {
      listeners[t] = fn
    },
  }
  runInNewContext(readFileSync('public/notify-sw.js', 'utf8'), { self, URL })
  async function dispatch(type, opts) {
    const waiting = []
    listeners[type]({
      ...opts,
      waitUntil(p) {
        waiting.push(p)
      },
    })
    await Promise.all(waiting)
  }
  return {
    push: (packet) => dispatch('push', { data: { json: () => packet } }),
    async tap(kind) {
      let closed = 0
      await dispatch('notificationclick', {
        notification: {
          data: { kind },
          close() {
            closed++
          },
        },
      })
      assert.equal(closed, 1)
    },
    notices,
    opened,
  }
}
test('Push only displays fixed text and preserves the Pages subdirectory on cold start', async () => {
  const worker = start()
  assert.equal(defaultAlerts.minute, 21 * 60)
  for (const [kind, hash] of [
    ['chat', '#chat'],
    ['pet', '#pet'],
    ['test', '#notifications'],
  ]) {
    await worker.push({ kind, body: 'private fixture', url: 'https://example.org/' })
    const notice = worker.notices.at(-1)
    assert.equal(notice.icon, scope + 'icon-192.png')
    assert.equal(notice.data.kind, kind)
    assert.doesNotMatch(JSON.stringify(notice), /private fixture|example\.org/)
    await worker.tap(kind)
    assert.equal(worker.opened.at(-1), scope + hash)
    assert.equal(notificationKind(hash), kind)
  }
  assert.equal(worker.notices[0].body, 'Bạn có tin nhắn mới.')
  assert.equal(worker.notices.length, 3)
})
test('Click focuses only the current app and opens the right panel', async () => {
  let focused = 0,
    wrong = 0,
    selected
  const worker = start([
    {
      url: 'https://example.test/another/',
      async focus() {
        wrong++
      },
    },
    {
      url: 'https://elsewhere.test/Song-Song-duo/',
      async focus() {
        wrong++
      },
    },
    {
      url: scope + '?mode=mobile',
      async focus() {
        focused++
        return {
          postMessage(data) {
            selected = data
          },
        }
      },
    },
  ])
  await worker.tap('pet')
  assert.equal(wrong, 0)
  assert.equal(focused, 1)
  assert.equal(selected.type, 'song-song:notification')
  assert.equal(selected.kind, 'pet')
  assert.deepEqual(worker.opened, [])
})
test('Unknown notification kinds cannot display content or open arbitrary locations', async () => {
  const worker = start()
  for (const kind of [null, 'constructor', '__proto__', ['chat'], 'https://example.org/']) {
    await worker.push({ kind })
    await worker.tap(kind)
  }
  assert.deepEqual(worker.notices, [])
  assert.deepEqual(worker.opened, [])
  assert.equal(notificationKind('#unrelated'), null)
})
