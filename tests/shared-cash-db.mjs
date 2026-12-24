// Run locally with @electric-sql/pglite installed. No connection to Supabase.
import { encryptedCash } from './encrypted-cash.mjs'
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

  const day = '2026-12-22',
    fromYesterday = '2026-12-21'
  await exec(
    "begin;insert into duo_private.journal_entries(owner_id,day,body,coins,rev) values('" +
      a +
      "','2026-12-22','legacy',1,1)",
  )
  await assert.rejects(exec(migration), /Private entries exist/)
  await exec('rollback')
  await exec('begin;' + migration + ';commit;')
  await exec('set role anon')
  await assert.rejects(diary('a'))
  await assert.rejects(cash('a'))
  await login('33333333-3333-4333-8333-333333333333')
  await assert.rejects(diary('b'))
  await assert.rejects(cash('b'))
  await login(a)
  await assert.rejects(journal('a', day, 'old', 0))
  await assert.rejects(one('select body from duo_private.journal_entries'))
  await assert.rejects(one('select * from duo_private.cash_entries'))
  await assert.rejects(diary('a', null, null, null, 'bad-room'))
  assert.equal((await diary('b')).rev, 0)
  const packet = { nonce: 'N'.repeat(16), sealed: 'B'.repeat(450), reward: 2 }
  await assert.rejects(diary('a', fromYesterday, packet, 0))
  await assert.rejects(diary('b', day, packet, 0))
  for (const bad of [
    { body: 'abc' },
    { ...packet, note: 'do not persist' },
    { ...packet, sealed: 'short' },
    { ...packet, reward: 8 },
    { ...packet, nonce: null },
  ])
    await assert.rejects(diary('a', day, bad, 0))
  let first = await diary('a', day, packet, 0)
  assert.equal(first.summary.total, 2)
  assert.equal(first.rev, 1)
  assert.equal(first.body, undefined)
  assert.equal((await diary('a', day, packet, 0)).conflict, true)
  assert.equal((await state()).total, 2)
  await login(b)
  const shared = await diary('a', day)
  assert.deepEqual(shared.marked, [day])
  assert.equal(shared.sealed, packet.sealed)
  assert.equal(shared.summary.total, 0)
  await assert.rejects(diary('a', day, { remove: true }, 1))
  assert.equal((await diary('b', day, packet, 0)).rev, 1)
  await login(a)
  assert.equal((await diary('a', day, { remove: true }, 1)).summary.total, 0)
  assert.equal((await diary('a', day, packet, 2)).rev, 3)
  assert.equal((await cash('a')).balance, null)
  const input = (kind, amount, category = kind) => ({
    action: 'create',
    id: crypto.randomUUID(),
    kind,
    amount,
    category,
    note: 'Cà phê',
  })
  const opening = input('balance', 2000000),
    coffee = input('expense', 35000, 'food'),
    income = input('income', 250000)
  await assert.rejects(cash('a', day, coffee, 0))
  await assert.rejects(cash('b', day, opening, 0))
  assert.equal((await cash('a', day, opening, 0)).balance, 2000000)
  assert.equal((await cash('a', day, coffee, 1)).balance, 1965000)
  const retry = await cash('a', day, coffee, 1)
  assert.equal(retry.conflict, true)
  assert.equal(retry.balance, 1965000)
  assert.equal(retry.rows.length, 2)
  await login(b)
  assert.deepEqual((await cash('b')).rows, [])
  await assert.rejects(cash('a'))
  await cash('b', day, input('balance', 0), 0)
  await assert.rejects(cash('b', day, { ...coffee, action: 'remove' }, 1))
  await login(a)
  for (const amount of [0, -1, 0.25, 1000000000000000, null])
    await assert.rejects(cash('a', day, { ...coffee, id: crypto.randomUUID(), amount }, 2))
  assert.equal((await cash('a', day, income, 2)).balance, 2215000)
  assert.equal((await cash('a', day, { ...coffee, action: 'edit', amount: 50000 }, 3)).balance, 2200000)
  assert.equal((await cash('a', day, { ...income, action: 'remove' }, 4)).balance, 1950000)
  assert.equal((await cash('a', fromYesterday, input('expense', 90000, 'transport'), 5)).balance, 1860000)
  assert.equal((await cash('a', day, input('balance', 1110000), 6)).balance, 1110000)
  assert.equal((await cash('a', day)).rows.length, 3)
  const earlier = { ...input('expense', 120000, 'food'), included: true }
  const retrospective = await cash('a', day, earlier, 7)
  assert.equal(retrospective.balance, 1110000)
  assert.equal(retrospective.rows.length, 4)
  assert.equal((await cash('a', day, { ...earlier, action: 'edit', amount: 80000 }, 8)).balance, 1110000)
  assert.equal((await cash('a', day, { ...coffee, action: 'remove' }, 9)).balance, 1110000)
  assert.equal((await cash('a', day, { ...earlier, action: 'remove' }, 10)).balance, 1110000)
  await clock('2026-12-23 00:00')
  assert.equal((await cash('a')).balance, 1110000)
  assert.equal((await cash('a')).rows.length, 0)
  await assert.rejects(diary('a', day, packet, 3))
  assert.equal((await diary('a', day)).rev, 3)
  assert.equal((await state()).reward, 0)
  console.log(
    'PASS legacy guard, authenticated pair reads, owner edits, tier bounds, conflict and reward isolation, private VND ledger, replay, dates and balance',
  )
  await encryptedCash({ db, exec, one, login, a, b, cash })
} finally {
  await db.close()
}
