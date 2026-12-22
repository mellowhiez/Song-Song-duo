import test from 'node:test'
import assert from 'node:assert/strict'
import { activeClocks, journalLength, journalReward } from '../src/daily.ts'

test('Journal counts Vietnamese text in NFC, excludes spaces and hidden separators', () => {
  assert.equal(journalLength(' ấ\na\u0302\u0301  😺\u200b\u00a0'), 3)
  assert.equal(journalLength('\t\uFEFF \u200B\u2028\u200d'), 0)
})
test('Journal preview uses the same thresholds as the daily SQL reward', () => {
  assert.deepEqual(
    [0, 1, 199, 200, 399, 400, 599, 600, 799, 800, 12000].map(journalReward),
    [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5],
  )
})
test('Stop showing each clock at its own deadline without another server event', () => {
  const snapshot = { server: 10000, clocks: { a: 15000, b: 18000 } }
  assert.deepEqual(activeClocks(snapshot, 0), { active: ['a', 'b'], next: 5000 })
  assert.deepEqual(activeClocks(snapshot, 5000), { active: ['b'], next: 3000 })
  assert.deepEqual(activeClocks(snapshot, 8000), { active: [], next: Infinity })
  assert.deepEqual(activeClocks({ ...snapshot, clocks: {} }, 0).active, [])
})
