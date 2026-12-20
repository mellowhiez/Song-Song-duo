import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
await db.exec(`
create role anon;
create role authenticated;
create role supabase_auth_admin;
create schema auth;
create table auth.users(id text primary key,email text,email_confirmed_at timestamp,deleted_at timestamp);
create table auth.identities(user_id text,provider text,identity_data jsonb);
create function auth.uid() returns text language sql stable as $$select current_setting('mock.uid',true)$$;
create function auth.jwt() returns jsonb language sql stable as $$select '{"app_metadata":{"provider":"google"}}'::jsonb$$;
insert into auth.users values ('one','alpha@gmail.com',now(),null),('two','beta@gmail.com',now(),null),('third','gamma@gmail.com',now(),null),('unverified','alpha@gmail.com',null,null);
insert into auth.identities select id,'google',jsonb_build_object('email',email,'email_verified',true) from auth.users;
`)
const ddl = readFileSync('backend/supabase.sql', 'utf8')
await db.exec(ddl)
await db.exec(ddl)
await db.exec("insert into duo_private.members values ('a','alpha@gmail.com'), ('b','beta@gmail.com');")
await db.exec('set role anon')
await assert.rejects(() => db.query('select * from public.duo_books'))
await assert.rejects(() => db.query('select public.my_calendar_slot()'))
await assert.rejects(() => db.query('select duo_private.verified_slot()'))
await assert.rejects(() => db.query('select email from duo_private.members'))
await db.exec('reset role;set role supabase_auth_admin')
for (const email of ['alpha', 'beta', 'gamma']) {
  const hook = (
    await db.query(
      "select public.invited_only(jsonb_build_object('user',jsonb_build_object('email',$1::text))) res",
      [email + '@gmail.com'],
    )
  ).rows[0].res
  assert.equal(!!hook.error, email === 'gamma')
}
await db.exec('reset role; set role authenticated')
await assert.rejects(() => db.query('select * from duo_private.members'))
await assert.rejects(() => db.query("select public.invited_only('{}'::jsonb)"))
for (const [id, slot] of [
  ['one', 'a'],
  ['two', 'b'],
  ['third', null],
  ['unverified', null],
]) {
  await db.query("select set_config('mock.uid',$1,false)", [id])
  const who = (await db.query('select public.my_calendar_slot() as slot')).rows[0].slot
  assert.equal(who, slot)
  assert.equal((await db.query('select slot from public.duo_books')).rows.length, slot ? 3 : 0)
  const update = await db.query('update public.duo_books set rev=rev+1,payload=payload returning slot')
  assert.deepEqual(update.rows.map((r) => r.slot).sort(), slot ? [slot, 'both'].sort() : [])
  if (slot) await assert.rejects(() => db.query('update public.duo_books set rev=rev+3'))
  await assert.rejects(() => db.query('delete from public.duo_books'))
  console.log('PASS', id, 'can modify', update.rows)
}
await db.exec(
  "reset role; delete from duo_private.members where slot='a'; set role authenticated; set mock.uid='one';",
)
assert.equal((await db.query('select public.my_calendar_slot() as slot')).rows[0].slot, null)
assert.equal((await db.query('select slot from public.duo_books')).rows.length, 0)
console.log('PASS removed invitation cannot access calendar')
await db.close()
