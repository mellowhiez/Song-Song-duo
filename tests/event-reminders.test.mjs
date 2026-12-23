import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { edit, entry, validate } from '../src/engine.ts'
import { notificationKind } from '../src/notifications.ts'

test('A reminder is optional and can be disabled for just one weekly occurrence', () => {
  const day = '2026-12-23'
  const base = entry(day, 1380, 1860, { title: 'Ngủ', days: [2] })
  assert.equal(base.remindBefore, undefined)
  for (const m of [5, 10, 15, 30, 60]) assert.equal(validate({ ...base, remindBefore: m }), '')
  for (const m of [0, 8, -5, '10', null]) assert.ok(validate({ ...base, remindBefore: m }))
  const e = { ...base, remindBefore: 10 }
  const [series, once] = edit([e], { e, day, lane: 'both' }, { ...e, remindBefore: undefined }, 'one')
  assert.deepEqual(series.skip, [day])
  assert.equal(series.remindBefore, 10)
  assert.equal('remindBefore' in JSON.parse(JSON.stringify(once)), false)
})

test('Notification links accept a calendar day and an exact minute only', () => {
  assert.deepEqual(notificationKind('#event/2028-02-29/0'), { day: '2028-02-29', minute: 0 })
  assert.deepEqual(notificationKind('#event/2026-12-23/1439'), { day: '2026-12-23', minute: 1439 })
  for (const path of [
    '2026-02-29/120',
    '2026-04-31/0',
    '2026-12-23/1440',
    '2026-12-23/-1',
    '2026-12-23/30?x',
    '//outside/1',
  ])
    assert.equal(notificationKind('#event/' + path), null)
  assert.equal(notificationKind('#chat'), 'chat')
  assert.equal(notificationKind('#pet'), 'pet')
  assert.equal(notificationKind('#notifications'), 'test')
})

test('Push only shows start time and opens the correct day in an existing or new window', async () => {
  const scope = 'https://example.test/Song-Song-duo/'
  const listeners = new Map()
  const shown = [],
    opened = [],
    messages = [],
    tabs = []
  const self = {
    registration: { scope, showNotification: async (title, options) => shown.push({ title, ...options }) },
    addEventListener: (kind, fn) => listeners.set(kind, fn),
    clients: { matchAll: async () => tabs, openWindow: async (url) => opened.push(url) },
  }
  runInNewContext(readFileSync(new URL('../public/notify-sw.js', import.meta.url), 'utf8'), { self, URL })
  async function fire(kind, event) {
    let job
    listeners.get(kind)({
      ...event,
      waitUntil(task) {
        job = task
      },
    })
    await job
  }
  const payload = {
    kind: 'event',
    day: '2026-12-24',
    minute: 5,
    ref: 'a'.repeat(20),
    title: 'private',
    note: 'private',
  }
  const push = (value) => fire('push', { data: { json: () => value } })
  await push(payload)
  assert.equal(shown.length, 1)
  assert.match(shown[0].title, /00:05/)
  assert.ok(!JSON.stringify(shown).includes('private'))
  assert.equal(shown[0].tag, 'song-song-event-' + payload.ref)
  let closed = 0
  const click = (data) =>
    fire('notificationclick', {
      notification: {
        data,
        close() {
          closed++
        },
      },
    })
  await click(shown[0].data)
  assert.deepEqual(opened, [scope + '#event/2026-12-24/5'])
  tabs.push(
    { url: 'https://example.test/unrelated/' },
    { url: scope, focus: async () => ({ postMessage: (m) => messages.push(m) }) },
  )
  await click(shown[0].data)
  assert.equal(messages.length, 1)
  assert.equal(messages[0].hash, '#event/2026-12-24/5')
  assert.equal(messages[0].type, 'song-song:notification')
  assert.equal(closed, 2)
  await click({ kind: 'event', hash: 'https://outside.example/' })
  assert.equal(messages.length, 1)
  assert.equal(opened.length, 1)
  await push({ ...payload, minute: 1440 })
  await push({ ...payload, ref: 'wrong' })
  assert.equal(shown.length, 1)
  await push({ kind: 'chat' })
  await click(shown[1].data)
  assert.equal(messages[1].kind, 'chat')
})
