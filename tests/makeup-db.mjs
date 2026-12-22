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

  const fingerprint = 'a'.repeat(43)
  await exec(
    "create table public.duo_chat_room(singleton boolean primary key, fingerprint text);insert into public.duo_chat_room values(true,'" +
      fingerprint +
      "')",
  )
  const migration = readFileSync('backend/shared-journal-cash.sql', 'utf8').replaceAll(
    'clock_timestamp()',
    "current_setting('localtest.instant')::timestamptz",
  )
  const diary = async (author, day = null, packet = null, rev = null, room = fingerprint) =>
    (
      await db.query('select public.duo_shared_journal($1,$2,$3,$4,$5) as j', [
        author,
        room,
        day,
        packet,
        rev,
      ])
    ).rows[0].j
  const cash = async (slot, day = null, change = null, rev = null) =>
    (await db.query('select public.duo_cash_day($1,$2,$3,$4) as c', [slot, day, change, rev])).rows[0].c

  await exec('begin;' + migration + ';commit;')
  const upgrade = readFileSync('backend/journal-makeup.sql', 'utf8').replaceAll(
    'clock_timestamp()',
    "current_setting('localtest.instant')::timestamptz",
  )

  const day = '2026-12-22'
  const packet = { nonce: 'N'.repeat(16), sealed: 'A'.repeat(1240), reward: 5 }
  const fee = (cost) => ({ ...packet, cost })
  const yesterday = '2026-12-21',
    previous = '2026-12-20',
    third = '2026-11-03'
  await login(a)
  const original = await diary('a', day, packet, 0)
  await exec('reset role;begin;' + upgrade + ';commit;')
  await login(a)
  assert.equal((await diary('a', day)).sealed, original.sealed)
  assert.equal((await state()).total, 5)
  assert.deepEqual((await diary('a', yesterday)).quote, { cost: 5, available: 5 })
  await assert.rejects(diary('a', yesterday, packet, 0))
  await assert.rejects(diary('a', yesterday, { remove: true }, 0))
  await assert.rejects(diary('a', yesterday, { ...fee(5), sealed: 'short' }, 0))
  await assert.rejects(diary('a', day, fee(5), 1))
  await assert.rejects(diary('a', '2026-12-23', fee(5), 0))
  await assert.rejects(diary('b', yesterday, fee(5), 0))
  assert.equal((await diary('a', yesterday, fee(0), 0)).blocked, 'price')
  assert.equal((await state()).spent, 0)
  const first = await diary('a', yesterday, fee(5), 0)
  assert.equal(first.summary.total, 0)
  assert.equal(first.summary.makeups, 1)
  assert.equal(first.summary.earned, 5)
  assert.equal(first.summary.spent, 5)
  assert.equal(first.summary.reward, 5)
  assert.equal(first.summary.entries, 2)
  assert.equal(first.summary.nextCost, 10)
  assert.equal(first.cost, 5)
  assert.ok(first.late && first.marked.includes(yesterday))
  assert.equal((await diary('a', yesterday, fee(5), 0)).conflict, true)
  assert.equal((await diary('a', yesterday, fee(10), 1)).conflict, true)
  assert.equal((await diary('a', yesterday)).rev, 1)
  assert.equal((await state()).spent, 5)
  const short = await diary('a', previous, fee(10), 0)
  assert.equal(short.blocked, 'funds')
  assert.deepEqual(short.quote, { available: 0, cost: 10 })
  assert.equal(short.rev, 0)
  assert.equal((await state()).spent, 5)
  await login(b)
  const peer = await diary('a', yesterday)
  assert.equal(peer.sealed, packet.sealed)
  assert.equal(peer.cost, null)
  assert.equal(peer.summary.spent, 0)
  assert.equal((await diary('a', previous)).quote, null)
  assert.equal((await diary('b', previous)).quote.cost, 5)
  assert.equal((await diary('b', previous, fee(5), 0)).blocked, 'funds')
  await assert.rejects(diary('a', third, fee(5), 0))
  await assert.rejects(one('update duo_private.journal_entries set makeup_cost=0 returning rev'))
  // Test-only earned work hours. No real wallet or user data is accessed.
  await exec("reset role;update duo_private.focus_wallets set bank=30::bigint*3600000 where slot='a'")
  await login(a)
  assert.deepEqual((await diary('a', previous)).quote, { cost: 10, available: 30 })
  assert.equal((await diary('a', previous, fee(5), 0)).blocked, 'price')
  const second = await diary('a', previous, fee(10), 0)
  assert.equal(second.summary.total, -10)
  assert.equal(second.summary.spent, 15)
  assert.equal(second.summary.nextCost, 15)
  assert.equal((await diary('a', third, fee(10), 0)).blocked, 'price')
  assert.deepEqual((await diary('a', third)).quote, { cost: 15, available: 20 })
  assert.equal((await diary('a', third, fee(15), 0)).summary.spent, 30)
  assert.equal((await state()).nextCost, 20)
  await diary('a', day, { remove: true }, 1)
  await clock('2027-01-01 00:02')
  assert.deepEqual((await diary('a', day)).quote, { cost: 20, available: 0 })
  await assert.rejects(diary('a', day, packet, 2))
  await exec("reset role;update duo_private.focus_wallets set bank=50::bigint*3600000 where slot='a'")
  await login(a)
  const repaired = await diary('a', day, fee(20), 2)
  assert.equal(repaired.rev, 3)
  assert.equal(repaired.summary.spent, 50)
  assert.equal(repaired.summary.nextCost, 25)
  assert.equal(repaired.summary.reward, 0)
  assert.equal((await diary('a', '2027-01-01', packet, 0)).summary.total, -45)
  assert.equal((await cash('a')).balance, null)
  console.log(
    'PASS existing ciphertext, stale or missing quotes, daily rewards, prices 5/10/15/20, insufficient funds, independent wallets, retries, previously cleared dates, midnight and new year',
  )
} finally {
  await db.close()
}
