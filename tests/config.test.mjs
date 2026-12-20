import test from 'node:test'
import assert from 'node:assert/strict'
import { publicConfig, WaitingForConfig } from '../src/connection.ts'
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
