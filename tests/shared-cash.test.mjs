import test from 'node:test'
import assert from 'node:assert/strict'
import { newPairCode, openVault, sealJournal, unsealJournal, unseal } from '../src/chatCrypto.ts'
import { cashTotals, parseCash } from '../src/cash.ts'
import { together } from '../src/together.ts'

const day = '2026-12-22'
test('Two paired devices can open the same journal. Chat messages, authors and revisions stay distinct.', async () => {
  const code = newPairCode(),
    a = await openVault(code),
    b = await openVault(code)
  const message = 'Nhật ký của em 💌'.repeat(430)
  const packet = await sealJournal(a, 'b', day, 1, message)
  const { nonce, sealed } = packet
  assert.notEqual(nonce, (await sealJournal(a, 'b', day, 1, message)).nonce)
  assert.equal(await unsealJournal(b, 'b', day, 1, nonce, sealed), message)
  await assert.rejects(unsealJournal(b, 'b', day, 2, nonce, sealed))
  await assert.rejects(unsealJournal(b, 'b', '2026-12-21', 1, nonce, sealed))
  await assert.rejects(unsealJournal(b, 'a', day, 1, nonce, sealed))
  await assert.rejects(unsealJournal(await openVault(newPairCode()), 'b', day, 1, nonce, sealed))
  await assert.rejects(unseal(b, { ...packet, id: day, sender: 'b' }))
  await assert.rejects(sealJournal(a, 'a', day, 1, 'a'.repeat(12001)))
  const full = 'ế'.repeat(12000)
  const max = await sealJournal(a, 'a', day, 1, full)
  assert.equal(await unsealJournal(b, 'a', day, 1, max.nonce, max.sealed), full)
})
test('The journal sends only a sealed packet, room fingerprint and tier. Retrying a saved draft is idempotent.', async () => {
  const code = newPairCode(),
    vault = await openVault(code)
  const secret = 'Chuyện của hai đứa. '.repeat(16)
  let calls = 0,
    previous
  const api = together(
    {
      rpc(name, params) {
        calls++
        assert.equal(name, 'duo_shared_journal')
        assert(!JSON.stringify(params).includes(secret))
        assert(!JSON.stringify(params).includes(code))
        assert.deepEqual(Object.keys(params.p_packet).sort(), ['nonce', 'reward', 'sealed'])
        assert.equal(params.p_packet.reward, 2)
        previous ??= params.p_packet
        return {
          abortSignal: async () => ({
            data: {
              ...previous,
              day,
              today: day,
              marked: [day],
              author: 'a',
              summary: {},
              rev: 1,
              conflict: calls > 1,
            },
          }),
        }
      },
    },
    'scope',
  )
  for (let n = 0; n < 2; n++) {
    const saved = await api.journal(vault, 'a', day, secret, 0)
    assert.equal(saved.body, secret)
    assert(!saved.conflict)
  }
  assert((await api.journal(vault, 'a', day, secret + '!', 0)).conflict)
  previous.reward = 3
  await assert.rejects(api.journal(vault, 'a', day, secret, 0), /journal-decrypt/)
})
test('Cash accepts only integer VND. Balance updates stay outside income and expenses.', () => {
  assert.equal(parseCash('1.200.000'), 1200000)
  assert.equal(parseCash('30000'), 30000)
  assert.equal(parseCash('0'), 0)
  for (const bad of ['', '12.5', '-1', '1e3', '1,56', '1000000000000000', 'abc'])
    assert.equal(parseCash(bad), null)
  const totals = cashTotals([
    { kind: 'income', amount: 50000 },
    { kind: 'expense', amount: 15000 },
    { kind: 'expense', amount: 20000 },
    { kind: 'balance', amount: 1500000 },
  ])
  assert.equal(totals.income, '50.000 ₫')
  assert.equal(totals.expense, '35.000 ₫')
})
