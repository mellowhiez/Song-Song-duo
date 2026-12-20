import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
export async function checkTogether(db, a, b, c) {
  const query = async (sql) => (await db.query(sql)).rows
  const as = async (id) => db.exec("reset role; set role authenticated;set mock.uid='" + id + "'")
  const denied = async (sql) => assert.rejects(() => query(sql))
  const summary = async () => (await query('select public.duo_overview() as info'))[0].info
  const mark = (slot) => "insert into public.duo_checkins(slot) values ('" + slot + "')"
  const start = (slot) =>
    "insert into public.duo_chat_room(creator,fingerprint) values ('" + slot + "',repeat('a',43))"
  const send = (slot) =>
    "insert into public.duo_messages(sender,id,nonce,sealed) values ('" +
    slot +
    "',gen_random_uuid(),repeat('" +
    slot +
    "',16),repeat('x',54))"
  const tables = ['duo_checkins', 'duo_chat_room', 'duo_messages']
  await db.exec('reset role')
  await db.exec(readFileSync('backend/together.sql', 'utf8'))
  await db.exec('set role anon')
  for (const table of tables) await denied('select * from public.' + table)
  await denied('select public.duo_overview()')
  await as(c)
  assert.equal(await summary(), null)
  await denied(mark('a'))
  await denied(start('a'))
  await as(a)
  const today = (await query("select (now() at time zone 'Asia/Ho_Chi_Minh')::date::text as day"))[0].day
  const base = await summary()
  assert.deepEqual(base, {
    today,
    me: 'a',
    a: [],
    b: [],
    room: null,
    creator: null,
    streak: 0,
    best: 0,
    last_peer: 0,
  })
  await denied(mark('b'))
  await denied("insert into public.duo_checkins(slot,day) values ('a',current_date-1)")
  await denied(start('b'))
  await denied(send('a'))
  await query(start('a'))
  await denied(start('a'))
  await denied(send('b'))
  await query(send('a'))
  await denied(send('a'))
  assert.equal((await summary()).last_peer, 0)
  await as(b)
  assert.equal((await summary()).creator, 'a')
  assert.ok((await summary()).last_peer > 0)
  await denied(start('b'))
  await query(send('b'))
  assert.equal((await query('select * from public.duo_messages')).length, 2)
  for (const table of tables) await denied('delete from public.' + table)
  await denied("update public.duo_messages set sender='a'")
  await denied("update public.duo_chat_room set fingerprint=repeat('c',43)")
  await as(c)
  for (const table of tables) assert.equal((await query('select * from public.' + table)).length, 0)
  await denied(send('a'))
  await db.exec(`reset role;
 insert into public.duo_checkins select '${today}'::date - d, s
 from generate_series(1,9) d cross join (values('a'),('b')) v(s);`)
  await as(a)
  assert.equal((await summary()).streak, 9)
  await query(mark('a'))
  await denied(mark('a'))
  const waiting = await summary()
  assert.equal(waiting.streak, 9)
  assert.equal(waiting.a.length, 7)
  assert.equal(waiting.b.length, 6)
  assert.ok(waiting.a.includes(today))
  assert.ok(!waiting.b.includes(today))
  await as(b)
  await query(mark('b'))
  assert.equal((await summary()).streak, 10)
  assert.equal((await summary()).best, 10)
  await db.exec(`reset role;
 delete from public.duo_checkins where day>='${today}'::date-1;
 insert into public.duo_checkins values ('${today}'::date-1,'a');`)
  await as(a)
  assert.equal((await summary()).streak, 0)
  assert.equal((await summary()).best, 8)
  await query(mark('a'))
  assert.equal((await summary()).streak, 0)
  await as(b)
  await query(mark('b'))
  assert.equal((await summary()).streak, 1)
  assert.equal((await summary()).best, 8)
  console.log('PASS shared streak, missed day, verified slot, no backdating, protected append-only chat')
}
