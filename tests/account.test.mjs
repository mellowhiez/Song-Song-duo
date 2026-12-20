import test from 'node:test'
import assert from 'node:assert/strict'
import { accountAccess, LoginProblem } from '../src/account.ts'

test('Existing members use Auth directly. Activation submits the invite only to the function.', async () => {
  const original = globalThis.fetch
  const credentials = { email: 'alpha@gmail.com', password: 'a fixture password' }
  const input = { ...credentials, code: 'abcdef-ghjklm-npqrst-uvwxyz' }
  const calls = []
  let status = 200,
    badLogin = false
  const api = accountAccess('https://test.supabase.co', 'test-key', async (c) => {
    assert.deepEqual(c, credentials)
    calls.push('auth')
    return { error: badLogin ? { status: 400 } : null }
  })
  globalThis.fetch = async (url, opts) => {
    assert.equal(String(url), 'https://test.supabase.co/functions/v1/calendar-activate')
    assert.equal(opts.credentials, 'omit')
    assert.equal(opts.redirect, 'error')
    if (opts.method === 'POST') {
      assert.deepEqual(JSON.parse(opts.body), { ...credentials, code: 'ABCDEFGHJKLMNPQRSTUVWXYZ' })
    }
    calls.push(opts.method ?? 'GET')
    return Response.json({ ok: status === 200 }, { status })
  }
  try {
    await api.login(credentials)
    await api.checkInvitationService()
    await api.login(input)
    assert.deepEqual(calls, ['auth', 'GET', 'POST', 'auth'])
    status = 403
    await assert.rejects(api.login(input), (e) => e instanceof LoginProblem && !e.activated)
    assert.equal(calls.at(-1), 'POST')
    await assert.rejects(api.login({ ...input, code: 'short' }), LoginProblem)
    await assert.rejects(api.login({ ...input, password: 'short' }), LoginProblem)
    assert.equal(calls.length, 5)
    status = 200
    badLogin = true
    await assert.rejects(api.login(input), (e) => e instanceof LoginProblem && e.activated)
    await assert.rejects(api.login(credentials), (e) => e instanceof LoginProblem && !e.activated)
  } finally {
    globalThis.fetch = original
  }
})
