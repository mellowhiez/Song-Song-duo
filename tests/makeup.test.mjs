import test from 'node:test'
import assert from 'node:assert/strict'
import { newPairCode, openVault } from '../src/chatCrypto.ts'
import { together } from '../src/together.ts'

test('Only an explicit makeup purchase adds cost to an encrypted packet', async () => {
  const vault = await openVault(newPairCode())
  const day = '2026-12-21',
    today = '2026-12-22',
    text = 'Mấy hôm nay trời lạnh.'
  const packets = []
  const api = together(
    {
      rpc(name, params) {
        assert.equal(name, 'duo_shared_journal')
        assert(!JSON.stringify(params).includes(text))
        const packet = params.p_packet
        packets.push(packet)
        const late = params.p_day === day
        const row = {
          day: params.p_day,
          today,
          author: 'a',
          marked: [],
          summary: {},
          conflict: false,
          rev: 0,
          reward: 0,
          sealed: null,
          nonce: null,
          quote: { cost: 10, available: 14 },
        }
        if (packet && packet.cost === 5) row.blocked = 'price'
        else if (packet) Object.assign(row, packet, { late, quote: null, rev: 1 })
        return { abortSignal: async () => ({ data: row }) }
      },
    },
    'scope',
  )
  const offer = await api.journal(vault, 'a', day)
  assert.deepEqual(offer.quote, { cost: 10, available: 14 })
  assert.equal(packets[0], null)
  await api.journal(vault, 'a', today, text, 0)
  assert(!('cost' in packets[1]))
  const changed = await api.journal(vault, 'a', day, text, 0, 5)
  assert.equal(changed.blocked, 'price')
  assert.equal(changed.quote.cost, 10)
  const written = await api.journal(vault, 'a', day, text, 0, 10)
  assert.equal(written.body, text)
  assert.equal(written.cost, 10)
  assert(written.late)
  assert.deepEqual(Object.keys(packets[3]).sort(), ['cost', 'nonce', 'reward', 'sealed'])
  for (const cost of [0, -5, 1.5, NaN]) await assert.rejects(api.journal(vault, 'a', day, text, 0, cost))
  await assert.rejects(api.journal(vault, 'a', day, '', 0, 10))
  await assert.rejects(api.journal(vault, 'a', day, '    ', 0, 10))
  assert.equal(packets.length, 4)
})
