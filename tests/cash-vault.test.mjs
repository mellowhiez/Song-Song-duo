import assert from 'node:assert/strict'
import test from 'node:test'
import { newPairCode, openVault, sealCash, unsealCash, unsealJournal } from '../src/chatCrypto.ts'
import { checkRows, updatedCash } from '../src/cash.ts'

test('Paired devices read the right ledger, date and revision only. Large days round trip.', async () => {
  const code = newPairCode(),
    first = await openVault(code),
    second = await openVault(code)
  const day = '2026-12-24'
  const body = Array.from({ length: 600 }, (_, i) => ({ id: i, note: 'Tiền đi chợ 🍓'.repeat(10) }))
  const packet = await sealCash(first, 'a', day, 71, body)
  assert.equal(packet.nonce.length, 16)
  assert.notEqual((await sealCash(first, 'a', day, 71, body)).nonce, packet.nonce)
  assert.deepEqual(await unsealCash(second, 'a', day, 71, packet), body)
  for (const [owner, part, rev] of [
    ['b', day, 71],
    ['a', 'head', 71],
    ['a', '2026-12-23', 71],
    ['a', day, 70],
  ])
    await assert.rejects(unsealCash(second, owner, part, rev, packet))
  const small = await sealCash(first, 'a', day, 1, [{ amount: 29 }])
  await assert.rejects(unsealJournal(second, 'a', day, 1, small.nonce, small.sealed))
  await assert.rejects(unsealCash(await openVault(newPairCode()), 'a', day, 1, small))
  await assert.rejects(
    unsealCash(first, 'a', day, 1, {
      ...small,
      sealed: (small.sealed[0] === 'a' ? 'b' : 'a') + small.sealed.slice(1),
    }),
  )
})
test('Balance snapshots, edits, removals and included expenses stay consistent', () => {
  const empty = { rev: 0, day: '2026-12-24', today: '2026-12-24', balance: null, cutoff: 0, rows: [] }
  const initial = {
    kind: 'balance',
    action: 'create',
    id: '1',
    note: '',
    category: 'balance',
    amount: 100000,
    included: false,
  }
  const expense = { ...initial, id: '2', kind: 'expense', category: 'food', amount: 40000 }
  const change = (state, change) => ({ ...state, ...updatedCash(state, change, '14:20'), rev: state.rev + 1 })
  assert.throws(() => change(empty, expense))
  const first = change(empty, initial)
  const after = change(first, expense)
  assert.equal(after.balance, 60000)
  const edited = change(after, { ...expense, action: 'edit', amount: 20000 })
  assert.equal(edited.balance, 80000)
  assert.equal(change(edited, { action: 'remove', id: '2' }).balance, 100000)
  assert.throws(() => change(after, expense))
  assert.throws(() => change(after, { action: 'remove', id: '1' }))
  assert.throws(() => change(first, { ...expense, category: 'unknown' }))
  assert.throws(() => change(first, { ...expense, amount: 0 }))
  const reset = change(after, { ...initial, id: '3', amount: 70000 })
  assert.equal(change(reset, { action: 'remove', id: '2' }).balance, 70000)
  assert.equal(change(first, { ...expense, included: true }).balance, 100000)
  assert.throws(() => checkRows([...after.rows, ...after.rows], after.rev))
})
