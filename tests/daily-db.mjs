// Run locally with @electric-sql/pglite installed. No connection to Supabase.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const db = new PGlite()
const exec = (q) => db.exec(q)
const one = async (q) => Object.values((await db.query(q)).rows[0])[0]
const a = '11111111-1111-4111-8111-111111111111',
  b = '22222222-2222-4222-8222-222222222222'
const clock = (ts) => exec("set localtest.instant='" + ts + "+07'")
const rpc = (act = 'sync', mins = null, rev = null) =>
  one("select public.duo_focus('" + act + "'," + mins + ',' + rev + ')')
const min = 60000
const state = () => one('select public.duo_daily_state()')
const journal = async (slot, day = null, body = null, rev = null) =>
  (await db.query('select public.duo_journal($1,$2,$3,$4) as log', [slot, day, body, rev])).rows[0].log
const login = (id) => exec("set role authenticated;set localtest.id='" + id + "'")
try {
  await exec(`create role anon;create role authenticated;create role service_role bypassrls;create role supabase_auth_admin;
 create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$ select current_setting('localtest.id')::uuid $$;
 insert into auth.users values ('${a}','a@example.org',now()),('${b}','b@example.org',now());`)
  await exec(readFileSync('backend/supabase.sql', 'utf8'))
  await exec(`insert into duo_private.members(slot,email,account_id,activated_at) values
 ('a','a'||'@gmail.com','${a}',now()),('b','b'||'@gmail.com','${b}',now());
 update auth.users set email=replace(email,'example.org','gmail.com');`)
  await clock('2026-12-22 00:00')
  await exec(
    readFileSync('backend/focus.sql', 'utf8')
      .replace('clock_timestamp()', "current_setting('localtest.instant')::timestamptz")
      .replace('now() at time zone', "current_setting('localtest.instant')::timestamptz at time zone"),
  )
  await exec('create publication supabase_realtime')
  await exec(
    readFileSync('backend/daily.sql', 'utf8').replaceAll(
      'clock_timestamp()',
      "current_setting('localtest.instant')::timestamptz",
    ),
  )

  const day = '2026-12-22'
  await exec('set role anon')
  await assert.rejects(journal('a'))
  await assert.rejects(state())
  await assert.rejects(one('select * from public.duo_focus_status'))
  await login('33333333-3333-4333-8333-333333333333')
  await assert.rejects(state())
  await assert.rejects(journal('b'))
  assert.equal(await one('select count(*)::int from public.duo_focus_status'), 0)
  await login(a)
  await assert.rejects(one('select * from duo_private.journal_entries'))
  await assert.rejects(exec('update public.duo_focus_status set until_ms=42'))
  await assert.rejects(journal('b', day, 'write as another member', 0))
  await assert.rejects(journal('a', '2026-12-21', 'old', 0))
  await assert.rejects(journal('a', '2026-12-23', 'early', 0))
  await assert.rejects(journal('a', day, '  \n\u200b', 0))
  await assert.rejects(journal('a', day, 'x'.repeat(12001), 0))
  assert.equal((await journal('a')).rev, 0)
  const line = 'Một buổi sáng yên tĩnh 🌷'
  let saved = await journal('a', day, line, 0)
  assert.equal(saved.summary.total, 1)
  assert.equal(saved.body, line)
  assert.deepEqual(saved.marked, [day])
  assert.equal((await journal('a', day, line, 0)).conflict, false)
  assert.equal((await journal('a', day, 'duplicate', 0)).conflict, true)
  assert.equal((await journal('a')).body, line)
  for (const [content, coins] of [
    ['x'.repeat(199) + ' \n\t', 1],
    ['e\u0301'.repeat(200), 2],
    ['x'.repeat(400), 3],
    ['x'.repeat(600), 4],
    ['x'.repeat(800), 5],
    ['🌷'.repeat(995), 5],
    ['short', 1],
  ]) {
    saved = await journal('a', day, content, saved.rev)
    assert.equal(saved.reward, coins)
    assert.equal(saved.summary.total, coins)
    assert.equal(saved.summary.entries, 1)
  }
  const old = await journal('a', day, 'overwritten?', 1)
  assert.equal(old.conflict, true)
  assert.equal(old.body, 'short')
  await login(b)
  assert.equal((await state()).total, 0)
  assert.equal((await journal('b', day)).body, '')
  await assert.rejects(journal('a', day))
  await journal('b', day, 'private b', 0)
  const start = await rpc('pomodoro', 25, 0)
  await login(a)
  const shared = await state()
  assert.equal(shared.clocks.b - shared.server, 25 * min)
  assert.ok(!JSON.stringify(shared).includes('private b'))
  assert.equal((await journal('a', day)).body, 'short')
  const empty = await journal('a', day, '', saved.rev)
  assert.equal(empty.summary.total, 0)
  assert.equal(empty.summary.entries, 0)
  await journal('a', day, line, empty.rev)
  await clock('2026-12-22 00:10')
  await login(b)
  const pause = await rpc('pause', null, start.rev)
  await login(a)
  assert.deepEqual((await state()).clocks, {})
  await login(b)
  await clock('2026-12-22 00:20')
  await rpc('resume', null, pause.rev)
  await login(a)
  const watch = await state()
  assert.equal(watch.clocks.b - watch.server, 15 * min)
  await clock('2026-12-22 00:36')
  assert.deepEqual((await state()).clocks, {})
  await login(b)
  const done = await rpc()
  assert.equal(done.mode, 'done')
  assert.ok(done.breakUntil > done.server)
  const next = await rpc('start', 60, done.rev)
  await rpc('stop', null, next.rev)
  await login(a)
  assert.deepEqual((await state()).clocks, {})
  await clock('2026-12-23 00:00')
  assert.equal((await state()).reward, 0)
  assert.equal((await state()).total, 1)
  assert.equal((await journal('a', day)).body, line)
  await assert.rejects(journal('a', day, 'past edit', 8))
  const tomorrow = await journal('a', '2026-12-23', 'x'.repeat(405), 0)
  assert.equal(tomorrow.summary.total, 4)
  assert.equal(tomorrow.summary.entries, 2)
  assert.deepEqual(tomorrow.marked, [day, '2026-12-23'])
  console.log(
    'PASS authenticated authors only, daily revisions, reward tiers, duplicate retries, midnight, paired timer start/pause/resume/expiry/break/stop',
  )
} finally {
  await db.close()
}
