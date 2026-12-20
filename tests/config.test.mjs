import test from 'node:test'
import assert from 'node:assert/strict'
import { publicConfig, WaitingForConfig, WaitingForEmail, pagesConfig } from '../src/connection.ts'
const url = 'https://projecttest.supabase.co'
const publishableKey = 'sb_publishable_' + 'test_only_123'
test('Accept public Supabase settings and normalize the URL', () => {
  assert.deepEqual(publicConfig({ url: url + '/', publishableKey }), { url, publishableKey })
})
test('Keep the login closed when the project, URL or key is invalid', () => {
  for (const data of [
    null,
    {},
    { url: '', publishableKey: '' },
    { url, publishableKey: 'private' },
    { url, publishableKey: 'sb_' + 'secret_' + 'test_only_123' },
    { url: url + '.invalid', publishableKey },
    { url: 'http://projecttest.supabase.co', publishableKey },
    { url: url + '/?redirect=bad', publishableKey },
  ]) {
    assert.throws(() => publicConfig(data), WaitingForConfig)
  }
})

test('Verify the email provider status before offering login, even when Pages uses a subpath', async () => {
  const originalFetch = globalThis.fetch
  globalThis.location = { href: 'https://example.github.io/duo/?code=test' }
  let mode = 'disabled'
  globalThis.fetch = async (input, options) => {
    const target = String(input)
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    if (target === 'https://example.github.io/duo/supabase.json') {
      assert.equal(options.headers, undefined)
      return Response.json({ url, publishableKey })
    }
    assert.equal(target, url + '/auth/v1/settings')
    assert.equal(options.headers.apikey, publishableKey)
    if (mode === 'unavailable') return new Response(null, { status: 503 })
    return Response.json({ external: { google: false, email: mode === 'enabled' } })
  }
  try {
    await assert.rejects(pagesConfig, WaitingForEmail)
    mode = 'unavailable'
    await assert.rejects(pagesConfig, /unavailable/)
    mode = 'enabled'
    assert.deepEqual(await pagesConfig(), { url, publishableKey })
  } finally {
    globalThis.fetch = originalFetch
    delete globalThis.location
  }
})
