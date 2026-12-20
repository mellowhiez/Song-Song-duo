import { checkPush } from './notifications.mjs'
import { checkTogether } from './together.mjs'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
const a = '00000000-0000-4000-a000-000000000001'
const b = '00000000-0000-4000-b000-000000000002'
const c = '00000000-0000-4000-c000-000000000003'
const first = 'alpha@gmail.com',
  second = 'beta@gmail.com',
  other = 'gamma@gmail.com'
await db.exec(`
create role anon;
create role authenticated;
create role service_role bypassrls;
create role supabase_auth_admin;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamp,deleted_at timestamp);
create function auth.uid() returns uuid language sql stable as $$select current_setting('mock.uid',true)::uuid$$;
insert into auth.users values ('${c}','${other}',now(),null);
`)
const ddl = readFileSync('backend/supabase.sql', 'utf8')
await db.exec(ddl)
await db.exec(ddl)
await db.exec(`insert into duo_private.members(slot,email,account_id,code_hash,expires_at) values
 ('a','${first}','${a}',repeat('a',64),now()+interval '1 day'),
 ('b','${second}','${b}',repeat('b',64),now()-interval '1 day');`)
const lookup = async (email, code) =>
  (await db.query('select public.duo_activation_grant($1,$2) as id', [email, code.repeat(64)])).rows[0].id
const hook = async (email, id) =>
  (
    await db.query('select public.invited_only($1::jsonb) as res', [
      JSON.stringify({ user: { email, id, user_metadata: { id: a } } }),
    ])
  ).rows[0].res
const create = (email, id) => db.query('insert into auth.users values ($1,$2,now(),null)', [id, email])
const as = async (role) => db.exec('reset role;set role ' + role)
const who = async (id) => {
  await db.query("select set_config('mock.uid',$1,false)", [id])
  return (await db.query('select public.my_calendar_slot() as slot')).rows[0].slot
}
for (const role of ['anon', 'authenticated']) {
  await as(role)
  await assert.rejects(() => db.query('select email from duo_private.members'))
  await assert.rejects(() => lookup(first, 'a'))
  await assert.rejects(() => hook(first, a))
  if (role === 'anon') {
    await assert.rejects(() => db.query('select * from public.duo_books'))
    await assert.rejects(() => db.query('select public.my_calendar_slot()'))
    await assert.rejects(() => db.query('select duo_private.verified_slot()'))
  }
}
await as('service_role')
assert.equal(await lookup(first.toUpperCase(), 'a'), a)
for (const [email, code] of [
  [other, 'a'],
  [second, 'b'],
  [first, 'b'],
  [second, 'a'],
])
  assert.equal(await lookup(email, code), null)
await as('supabase_auth_admin')
assert.deepEqual(await hook(first, a), {})
for (const [email, id] of [
  [first, b],
  [first, undefined],
  [other, a],
  [second, b],
])
  assert.equal((await hook(email, id)).error.http_code, 403)
await db.exec('reset role')
for (const [email, id] of [
  [first, b],
  [other, a],
  [second, b],
])
  await assert.rejects(() => create(email, id), /Invitation required/)
await db.exec("update duo_private.members set expires_at=now()+interval '1 day' where slot='b'")
await db.exec('begin')
await create(first, a)
await db.exec('rollback')
assert.equal(await lookup(first, 'a'), a)
await create(first, a)
await create(second, b)
assert.equal(await lookup(first, 'a'), null)
assert.equal(await lookup(second, 'b'), null)
assert.equal(
  (await db.query('select * from duo_private.members where activated_at is null or code_hash is not null'))
    .rows.length,
  0,
)
await as('supabase_auth_admin')
assert.equal((await hook(first, a)).error.http_code, 403)
console.log('PASS private grants, direct signup denied, mismatched, expired, rollback, single use')
await as('authenticated')
for (const [id, slot] of [
  [a, 'a'],
  [b, 'b'],
  [c, null],
]) {
  assert.equal(await who(id), slot)
  assert.equal((await db.query('select slot from public.duo_books')).rows.length, slot ? 3 : 0)
  const update = await db.query('update public.duo_books set rev=rev+1,payload=payload returning slot')
  assert.deepEqual(update.rows.map((r) => r.slot).sort(), slot ? [slot, 'both'].sort() : [])
  if (slot) await assert.rejects(() => db.query('update public.duo_books set rev=rev+3'))
  await assert.rejects(() => db.query('delete from public.duo_books'))
  console.log('PASS role', slot, 'can modify', update.rows)
}
await checkTogether(db, a, b, c)
await checkPush(db, a, b, c)
for (const change of [
  'update auth.users set email_confirmed_at=null',
  "update auth.users set email='other',email_confirmed_at=now()",
  "update auth.users set deleted_at=now(),email='" + first + "'",
  "delete from duo_private.members where slot='a'",
]) {
  await db.exec('reset role; begin; ' + change + ';set local role authenticated')
  assert.equal(await who(a), null)
  assert.equal((await db.query('select slot from public.duo_books')).rows.length, 0)
  await db.exec('rollback')
}
await db.exec(`reset role;delete from auth.users where id='${a}'`)
await assert.rejects(() => create(first, a), /Invitation required/)
console.log('PASS revoked invitation, changed email, unconfirmed or deleted user, replay after deletion')
await db.close()
