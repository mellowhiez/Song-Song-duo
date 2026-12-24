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
const event = (kind, start, end, extras = {}) => ({
  kind,
  start,
  end,
  date: '2026-12-22',
  days: [],
  skip: [],
  until: '',
  ...extras,
})
async function assign(slot, events) {
  await db.query(
    "update public.duo_books set rev=rev+1,payload=jsonb_set(payload,'{entries}',$1::jsonb) where slot=$2",
    [JSON.stringify(events), slot],
  )
}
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
  await assign('a', [
    event(0, 480, 540),
    event(2, 510, 570),
    ...[1, 3, 4, 5, 6, 7, 8, 9].map((k) => event(k, 0, 420)),
    event(0, 1380, 1500, { date: '2026-12-21', days: [0], until: '2026-12-21' }),
    event(0, 750, 810, { days: [1], skip: ['2026-12-22'] }),
    event(2, 1080, 1140, { days: [1], until: '2026-12-22' }),
  ])
  await assign('both', [event(2, 600, 630), event(5, 0, 120)])
  await exec('set role anon')
  await assert.rejects(rpc())
  await exec("set role authenticated;set localtest.id='33333333-3333-4333-8333-333333333333'")
  await assert.rejects(rpc())
  await exec("set localtest.id='" + a + "'")
  await assert.rejects(one('select * from duo_private.focus_wallets'))
  await assert.rejects(rpc('start', 181, 0))
  await assert.rejects(rpc('start', 0, 0))
  await clock('2026-12-22 08:15')
  const early = await rpc()
  assert.equal(early.total, 75 * min)
  assert.equal(early.jobTotal, 75 * min)
  assert.equal(early.onJob, true)
  assert.equal(early.next - early.server, 45 * min)
  await clock('2026-12-22 09:00')
  const first = await rpc('start', 60, 0)
  assert.equal(first.rev, 1)
  assert.equal(first.onJob, false)
  assert.equal(first.working, true)
  assert.equal(first.next - first.server, 30 * min)
  assert.equal((await rpc('start', 90, 0)).stale, true)
  await clock('2026-12-22 09:45')
  const paused = await rpc('pause', null, first.rev)
  assert.equal(paused.left, 15 * min)
  assert.equal(paused.focus, 45 * min)
  assert.equal(paused.total, 165 * min)
  assert.deepEqual([paused.jobTotal, paused.studyTotal, paused.focusTotal], [120 * min, 30 * min, 15 * min])
  await clock('2026-12-22 10:40')
  assert.equal((await rpc()).total, 195 * min)
  const resumed = await rpc('resume', null, paused.rev)
  assert.equal(resumed.mode, 'running')
  await clock('2026-12-22 14:00')
  const done = await rpc()
  assert.equal(done.mode, 'done')
  assert.equal(done.focus, 60 * min)
  assert.equal(done.total, 210 * min)
  assert.deepEqual(await rpc(), done)
  await exec("set localtest.id='" + b + "'")
  const peer = await rpc()
  assert.equal(peer.total, 30 * min)
  assert.equal(peer.focus, 0)
  assert.deepEqual([peer.jobTotal, peer.studyTotal, peer.focusTotal], [0, 30 * min, 0])
  assert.equal(peer.mode, 'idle')
  await exec("set localtest.id='" + a + "'")
  await exec('reset role')
  await assign('b', [event(0, 480, 540)])
  await exec("set role authenticated;set localtest.id='" + b + "'")
  await clock('2026-12-22 08:30')
  await rpc('start', 60, 0)
  await clock('2026-12-22 09:30')
  const combined = await rpc()
  assert.equal(combined.total, 90 * min)
  assert.equal(combined.focus, 60 * min)
  assert.deepEqual([combined.jobTotal, combined.studyTotal, combined.focusTotal], [60 * min, 0, 30 * min])
  await exec("set localtest.id='" + a + "'")
  await clock('2026-12-22 23:45')
  const night = await rpc('start', 60, done.rev)
  await clock('2026-12-23 00:10')
  assert.equal((await rpc()).today, 10 * min)
  assert.equal((await rpc()).total, 295 * min)
  await clock('2026-12-23 00:15')
  const stopped = await rpc('stop', null, night.rev)
  assert.equal(stopped.mode, 'idle')
  assert.equal(stopped.total, 300 * min)
  assert.equal(stopped.focus, 15 * min)
  assert.deepEqual(
    [stopped.jobTotal, stopped.studyTotal, stopped.focusTotal],
    [120 * min, 120 * min, 60 * min],
  )
  await clock('2026-12-25 12:45')
  assert.equal((await rpc()).total, 300 * min)
  await assert.rejects(rpc('pomodoro', 26, stopped.rev))
  await assert.rejects(rpc('pomodoro', null, stopped.rev))
  const start = await rpc('pomodoro', 25, stopped.rev)
  assert.equal(start.left, 25 * min)
  assert.equal(start.pomodoro, true)
  assert.equal(start.breakUntil, null)
  await clock('2026-12-25 13:00')
  const pause = await rpc('pause', null, start.rev)
  assert.equal(pause.left, 10 * min)
  await clock('2026-12-25 13:12')
  const resume = await rpc('resume', null, pause.rev)
  await clock('2026-12-25 13:24')
  const rest = await rpc()
  assert.equal(rest.mode, 'done')
  assert.equal(rest.pomodoro, true)
  assert.equal(rest.focus, 25 * min)
  assert.equal(rest.breakUntil - rest.server, 3 * min)
  assert.equal(rest.total, 325 * min)
  assert.equal((await rpc('pomodoro', 25, resume.rev)).stale, true)
  await clock('2026-12-25 13:52')
  const after = await rpc()
  assert.equal(after.total, rest.total)
  assert.ok(after.breakUntil < after.server)
  const again = await rpc('pomodoro', 25, after.rev)
  assert.equal(again.breakUntil, null)
  await clock('2026-12-25 13:55')
  const exit = await rpc('stop', null, again.rev)
  assert.equal(exit.focus, 28 * min)
  assert.equal(exit.pomodoro, false)
  assert.equal(exit.breakUntil, null)
  const normal = await rpc('start', 25, exit.rev)
  assert.equal(normal.pomodoro, false)
  await clock('2026-12-25 14:21')
  const standard = await rpc()
  assert.equal(standard.breakUntil, null)
  assert.equal(standard.total, 353 * min)
  await clock('2026-12-25 23:34')
  await rpc('pomodoro', 25, standard.rev)
  await clock('2026-12-26 00:01')
  const midnight = await rpc()
  assert.equal(midnight.breakUntil - midnight.server, 3 * min)
  assert.equal(midnight.focus, 0)
  assert.equal(midnight.total, 378 * min)
  assert.deepEqual(
    [midnight.jobTotal, midnight.studyTotal, midnight.focusTotal],
    [120 * min, 120 * min, 138 * min],
  )
  assert.equal(midnight.jobTotal + midnight.studyTotal + midnight.focusTotal, midnight.total)
  console.log('PASS source totals, no double credit and carry across days')
  const dismissed = await rpc('dismiss', null, midnight.rev)
  assert.equal(dismissed.pomodoro, false)
  assert.equal(dismissed.breakUntil, null)
  console.log(
    'PASS Pomodoro timing, pause, delayed rest, extra rounds, skip, midnight and no credit for breaks',
  )
  console.log(
    'PASS permissions, account isolation, shared schedule, exclusions, recurrence, partial time, overlap, stale actions, pause/resume, completion, overnight carry and early stop',
  )
  // Exercise a fresh ledger with real schedule payloads and a simulated server clock.
  await exec(
    "reset role; update duo_private.focus_wallets set since='2026-12-28',bank=0,job_bank=0,study_bank=0,focus_bank=0,spans='{}',mode='idle',started=null",
  )
  const viewer = async (id) => {
    await exec("set role authenticated;set localtest.id='" + id + "'")
    const result = await rpc()
    await exec('reset role')
    return result
  }
  const monday = '2026-12-28'
  const work = event(0, 480, 720, { date: monday, days: [0] })
  await assign('both', [])
  await assign('b', [])
  await assign('a', [work])
  await clock('2026-12-28 10:00')
  assert.equal((await viewer(a)).total, 120 * min)
  await assign('a', [{ ...work, cancelled: [monday] }])
  assert.equal((await viewer(a)).total, 0)
  assert.equal((await viewer(a)).working, false)
  await clock('2026-12-28 11:30')
  assert.equal((await viewer(a)).total, 0)
  await assign('a', [work])
  assert.equal((await viewer(a)).total, 210 * min)
  await assign('a', [{ ...work, cancelled: [monday] }])
  const nightShift = event(2, 1320, 1590, { date: monday })
  await assign('both', [nightShift])
  await clock('2026-12-28 23:30')
  await exec("set role authenticated;set localtest.id='" + a + "'")
  await rpc('start', 60, (await rpc()).rev)
  await exec('reset role')
  await clock('2026-12-29 00:30')
  assert.equal((await viewer(a)).total, 150 * min)
  assert.equal((await viewer(b)).total, 150 * min)
  await assign('both', [{ ...nightShift, cancelled: [monday] }])
  const afterCancel = await viewer(a)
  assert.deepEqual(
    [afterCancel.total, afterCancel.studyTotal, afterCancel.focusTotal, afterCancel.today],
    [60 * min, 0, 60 * min, 30 * min],
  )
  assert.equal((await viewer(b)).total, 0)
  await clock('2027-01-04 10:00')
  assert.equal((await viewer(a)).total, 180 * min)
  assert.equal((await viewer(b)).total, 0)
  console.log(
    'PASS cancelled occurrence removes accrued credit, keeps overlapping focus and next week, handles midnight for both wallets',
  )
} finally {
  await db.close()
}
