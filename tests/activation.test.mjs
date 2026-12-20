import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { createClient } from '@supabase/supabase-js'

// Run the Deno entry point with the real JS client and a local fake HTTP transport.
// No external calls, keys, email delivery or test accounts on the hosted project.
test('Activation checks a digest and creates only the reserved account', async () => {
  let handler
  const src = readFileSync('backend/functions/calendar-activate/index.ts', 'utf8')
  assert.ok(
    src.includes(
      'npm:@supabase/supabase-js@' +
        JSON.parse(readFileSync('node_modules/@supabase/supabase-js/package.json')).version,
    ),
  )
  const deno = {
    serve: (h) => {
      handler = h
    },
    env: {
      get: (k) => ({ SUPABASE_URL: 'https://test.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'fake-key' })[k],
    },
  }
  const entry = stripTypeScriptTypes(src.replace(/^import .*$/m, ''))
  new Function('Deno', 'createClient', entry)(deno, createClient)
  const origin = 'https://mellowhiez.github.io'
  const id = '00000000-0000-4000-a000-000000000001'
  const email = 'alpha@gmail.com'
  const code = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const password = 'test fixture only'
  const form = { email, code, password }
  const digest = createHash('sha256').update(code).digest('hex')
  const request = async (body = form, method = 'POST', from = origin) => {
    const r = await handler(
      new Request('https://test.supabase.co/functions/v1/calendar-activate', {
        headers: { origin: from, 'content-type': 'application/json' },
        method,
        body: method === 'POST' ? JSON.stringify(body) : undefined,
      }),
    )
    assert.equal(r.headers.get('access-control-allow-origin'), origin)
    if (method !== 'OPTIONS') assert.deepEqual(await r.json(), { ok: r.ok })
    return r.status
  }
  const orig = globalThis.fetch
  const calls = []
  let used = false
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname
    const body = JSON.parse(options.body)
    calls.push([path, body])
    if (path === '/rest/v1/rpc/duo_activation_grant') {
      return Response.json(!used && body.p_digest === digest && body.p_email === email ? id : null)
    }
    if (path === '/auth/v1/admin/users') {
      used = true
      return Response.json({ id, email, aud: 'authenticated' })
    }
    throw Error('unexpected request')
  }
  try {
    assert.equal(await request(form, 'OPTIONS'), 204)
    assert.equal(await request(form, 'POST', 'https://example.org'), 403)
    assert.equal(await request({ ...form, code: 'too short' }), 403)
    assert.equal(await request({ ...form, password: 'bad' }), 400)
    assert.equal(await request({ ...form, password: 'ấ'.repeat(25) }), 400)
    assert.equal(await request({ ...form, extra: 'X'.repeat(2050) }), 400)
    assert.equal(calls.length, 0)
    assert.equal(await request(form, 'GET'), 200)
    assert.equal(await request({ ...form, email: 'beta@gmail.com' }), 403)
    assert.equal(
      await request({
        ...form,
        code: code.toLowerCase().match(/.{4}/g).join('-'),
        email: email.toUpperCase(),
      }),
      200,
    )
    assert.deepEqual(calls.at(-2), [
      '/rest/v1/rpc/duo_activation_grant',
      { p_email: email, p_digest: digest },
    ])
    assert.deepEqual(calls.at(-1), ['/auth/v1/admin/users', { id, email, password, email_confirm: true }])
    assert.equal(await request(), 403)
    assert.equal(calls.filter((c) => c[0].includes('admin')).length, 1)
  } finally {
    globalThis.fetch = orig
  }
})
