import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { passwordAccess, validatePassword } from '../src/passwords.ts'

const url = 'https://example.invalid'
const password = 'fictional-password'
const change = async () => ({ error: null })
const api = passwordAccess(url, 'public', change, async () => true)
test('Password limits match the activation policy, including UTF-8 byte length', () => {
  for (const value of ['too-short', ' '.repeat(14), 'à'.repeat(37), 'abcdefghi\0jk'])
    assert.throws(() => validatePassword(value))
  assert.doesNotThrow(() => validatePassword('à'.repeat(36)))
})
test('Update uses the active session and reports required reauthentication', async () => {
  let calls = 0
  const p = passwordAccess(
    url,
    'public',
    async (value) => {
      assert.equal(value, password)
      calls++
      return { error: { code: 'reauthentication_needed' } }
    },
    async () => false,
  )
  await assert.rejects(p.update('short'))
  await assert.rejects(p.update(password), /xác minh lại/)
  assert.equal(calls, 1)
})
test('Only a normalized backup digest is registered, and revocation clears it', async () => {
  const calls = []
  const p = passwordAccess(url, 'public', change, async (h) => {
    calls.push(h)
    return true
  })
  const first = await p.issue()
  assert.match(first, /^[a-f0-9]{4}(-[a-f0-9]{4}){7}$/)
  assert.equal(calls[0], createHash('sha256').update(first.replaceAll('-', '')).digest('hex'))
  assert.notEqual(first, await p.issue())
  await p.revoke()
  assert.equal(calls[2], null)
  await assert.rejects(passwordAccess(url, 'public', change, async () => false).issue())
})
test('Invalid input never reaches the reset endpoint. Responses do not reveal account status', async (t) => {
  const code = '0123456789abcdef'.repeat(2)
  const email = 'sample' + '@gmail.com'
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (target, opts) => {
    calls++
    assert.equal(String(target), url + '/functions/v1/calendar-recover')
    assert.equal(opts.method, 'POST')
    assert.equal(opts.redirect, 'error')
    assert.equal(opts.cache, 'no-store')
    assert.deepEqual(JSON.parse(opts.body), { email, code, password })
    return calls === 1 ? Response.json({ ok: false }, { status: 403 }) : Response.json({ ok: true })
  })
  for (const params of [
    [email, code, 'short'],
    [email, code.slice(0, 24), password],
    ['bad', code, password],
  ])
    await assert.rejects(api.recover(...params))
  assert.equal(calls, 0)
  await assert.rejects(api.recover(email, code, password), /Gmail hoặc mã khôi phục/)
  const spaced = code.toUpperCase().match(/.{4}/g).join(' - ')
  await api.recover(' ' + email.toUpperCase() + ' ', spaced, password)
  assert.equal(calls, 2)
})
