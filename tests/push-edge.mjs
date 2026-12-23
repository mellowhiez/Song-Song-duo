// Deno test: replace the transport before importing the Edge entry point.
// No requests leave this process, including requests with sample key material.
import webpush from 'npm:web-push@3.6.7'
import assert from 'node:assert/strict'
const host = 'https://local-test.supabase.co'
Deno.env.set('SUPABASE_URL', host)
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'local-fixture')
Deno.env.delete('SUPABASE_SECRET_KEYS')
const sub = {
  endpoint: 'https://web.push.apple.com/local-fixture',
  keys: { p256dh: webpush.generateVAPIDKeys().publicKey, auth: 'AAABBBCCCDDDEEEFFFGGGA' },
}
let handle,
  job,
  result,
  deliveries = 0
Deno.serve = (fn) => {
  handle = fn
}
globalThis.fetch = async (url, opts) => {
  assert.equal(opts.redirect, 'error')
  if (String(url) === host + '/rest/v1/rpc/duo_push_worker') {
    const { p_action, p_result, p_ticket } = JSON.parse(opts.body)
    if (p_action === 'claim') return Response.json(job)
    assert.equal(p_ticket, job.receipt)
    result = p_result
    return Response.json(true)
  }
  assert.equal(String(url), sub.endpoint)
  assert.equal(opts.method, 'POST')
  assert.equal(opts.headers.get('Content-Encoding'), 'aes128gcm')
  assert.ok(opts.headers.get('Authorization').startsWith('vapid '))
  assert.equal(opts.headers.get('Topic'), job.kind === 'event' ? 'event-' + job.ref : 'song-song-' + job.kind)
  assert.ok(opts.body.byteLength > 80)
  assert.ok(!new TextDecoder().decode(opts.body).includes('{"kind"'))
  deliveries++
  return new Response(null, { status: 201 })
}
await import('../backend/functions/duo-push/index.ts')
async function fire(data = { ticket: crypto.randomUUID() }) {
  return (
    await handle(
      new Request(host, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
    )
  ).status
}
job = null
assert.equal(await fire({ ticket: 'bad' }), 403)
assert.equal(await fire(), 403)
job = { kind: 'setup', receipt: crypto.randomUUID() }
assert.equal(await fire(), 204)
assert.equal(result.privateKey.length, 43)
assert.equal(result.publicKey.length, 87)
const key = result
for (const kind of ['chat', 'pet', 'test']) {
  job = { kind, receipt: crypto.randomUUID(), subscription: sub, ttl: 60, ...key }
  assert.equal(await fire(), 204)
  assert.deepEqual(result, { status: 201 })
}
assert.equal(deliveries, 3)
job = { ...job, kind: 'event', ref: 'f'.repeat(20), day: '2026-12-23', minute: 5 }
assert.equal(await fire(), 204)
assert.equal(deliveries, 4)
job = { ...job, minute: 1440 }
assert.equal(await fire(), 502)
assert.equal(deliveries, 4)
job = { ...job, minute: 5, subscription: { ...sub, endpoint: 'https://example.org/test' } }
assert.equal(await fire(), 502)
assert.equal(deliveries, 4)
assert.equal(result.status, 400)
console.log('PASS one-use worker, VAPID initialization, encrypted requests and destination restrictions')
