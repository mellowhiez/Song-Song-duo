import test from 'node:test'
import assert from 'node:assert/strict'
import { newPairCode, openVault, seal, unseal } from '../src/chatCrypto.ts'
import { progress, together } from '../src/together.ts'

test('The same pairing code works on a second device, without exporting CryptoKeys', async () => {
  const code = newPairCode()
  const a = await openVault(code),
    b = await openVault(' ' + code + '\n')
  assert.equal(a.fingerprint, b.fingerprint)
  assert.equal(a.key.extractable, false)
  assert.equal(a.key.algorithm.name, 'AES-GCM')
  assert.equal(a.key.algorithm.length, 256)
  assert.equal(a.fingerprint.length, 43)
  assert.notEqual(a.fingerprint, code.slice(4))
  const text = 'Hôm nay rảnh lúc mấy giờ?\nĐi chơi với Mochi 🐱'
  const one = await seal(a, 'a', text),
    two = await seal(a, 'a', text)
  assert.equal(await unseal(b, one), text)
  assert.equal(await unseal(a, await seal(b, 'b', '❤️')), '❤️')
  assert.notEqual(one.nonce, two.nonce)
  assert.notEqual(one.sealed, two.sealed)
  assert.deepEqual(Object.keys(one).sort(), ['id', 'nonce', 'sealed', 'sender'])
  assert.ok(!JSON.stringify(one).includes(text))
  assert.ok(!JSON.stringify(one).includes(code))
  await assert.rejects(openVault('invalid'))
  await assert.rejects(seal(a, 'a', '  '))
  await assert.rejects(seal(a, 'a', 'x'.repeat(2001)))
})
test('Unauthenticated, corrupted or mismatched envelopes are never displayed as plain text', async () => {
  const key = await openVault(newPairCode())
  const message = await seal(key, 'b', 'Hello!')
  await assert.rejects(unseal(await openVault(newPairCode()), message))
  await assert.rejects(unseal(key, { ...message, id: crypto.randomUUID() }))
  await assert.rejects(unseal(key, { ...message, sender: 'a' }))
  await assert.rejects(unseal(key, { ...message, sealed: message.sealed.slice(0, -3) }))
})
test('The transport allows only four envelope fields and recovers the receipt on retry', async () => {
  const key = await openVault(newPairCode())
  const packet = await seal(key, 'a', 'private')
  const receipt = { ...packet, seq: 2, created_at: '2026-12-20T16:25:11Z' }
  let sends = 0
  const table = {
    insert(data) {
      assert.deepEqual(data, packet)
      return table
    },
    select() {
      return table
    },
    single() {
      return ++sends === 1 ? { data: receipt } : { error: { code: '23505' } }
    },
    eq(col, value) {
      assert.equal(col, 'id')
      assert.equal(value, packet.id)
      return table
    },
    maybeSingle() {
      return { data: receipt }
    },
  }
  const api = together(
    {
      from(name) {
        assert.equal(name, 'duo_messages')
        return table
      },
    },
    'mock',
  )
  assert.deepEqual(await api.send({ ...packet, body: 'private', key }), receipt)
  assert.deepEqual(await api.send(packet), receipt)
})
test('Mochi grows only after each 10 completed days and returns to kitten size on reset', () => {
  const zero = progress(0)
  assert.equal(zero.size, 0)
  assert.equal(zero.next, 10)
  for (let i = 0; i < 366; i++) {
    const before = progress(i),
      after = progress(i + 1)
    assert.equal(after.size > before.size, (i + 1) % 10 === 0)
    assert.equal(before.next - i, before.remaining)
  }
  assert.equal(progress(9).remaining, 1)
  assert.equal(progress(10).next, 20)
  assert.equal(progress(0).level, 0)
})
