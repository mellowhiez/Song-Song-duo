import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
export async function checkPush(db, a, b, c) {
  const q = async (sql, args = []) => (await db.query(sql, args)).rows
  const reset = () => db.exec('reset role')
  const login = async (id) => db.exec("reset role;set role authenticated;set mock.uid='" + id + "'")
  const base = {
    endpoint: 'https://web.push.apple.com/fixture-',
    key: 'a'.repeat(87),
    p256dh: 'f'.repeat(87),
    auth: 'k'.repeat(22),
    chat: true,
    reminder: true,
  }
  const prefs = async (action, form) =>
    (await q('select public.duo_push_settings($1,$2::jsonb) v', [action, JSON.stringify(form)]))[0].v
  const worker = async (what, id, res = {}) =>
    (await q('select public.duo_push_worker($1,$2::uuid,$3::jsonb) v', [what, id, JSON.stringify(res)]))[0].v
  await reset()
  await db.exec(`
  create table auth.sessions(id uuid primary key,user_id uuid not null,not_after timestamptz);
  insert into auth.sessions select id,id,null from auth.users;
  create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',auth.uid())$$;
  create schema net; create schema cron; create schema vault;
  create table vault.decrypted_secrets(id uuid default gen_random_uuid(),decrypted_secret text);
  create function vault.create_secret(text,text,text) returns uuid language sql as $$insert into vault.decrypted_secrets(decrypted_secret) values($1) returning id$$;
  create table public.outbound(body jsonb);
  create function net.http_post(url text,body jsonb,headers jsonb,timeout_milliseconds int) returns bigint language sql as $$insert into public.outbound values($2) returning 1::bigint$$;
  create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;
  delete from public.duo_checkins;
 `)
  const ddl = readFileSync('backend/notifications.sql', 'utf8').replace(/^create extension.*$/gm, '')
  await db.exec(ddl)
  await db.exec(readFileSync('backend/event-reminders.sql', 'utf8'))
  const jobs = async (kind) =>
    q('select ticket,device,state from duo_private.push_jobs where kind=$1 order by created_at', [kind])
  const setup = (await jobs('setup'))[0]
  assert.ok(setup.ticket)
  const packet = (await q('select body from public.outbound'))[0].body
  assert.deepEqual(packet, { ticket: setup.ticket })
  await db.exec('set role anon')
  await assert.rejects(() => prefs('read', {}))
  await login(c)
  await assert.rejects(() => prefs('read', {}))
  await login(a)
  await assert.rejects(() => worker('claim', setup.ticket))
  await assert.rejects(() => q('select * from duo_private.push_devices'))
  await db.exec('reset role; set role service_role')
  const config = await worker('claim', setup.ticket)
  assert.equal(config.kind, 'setup')
  assert.equal(await worker('claim', setup.ticket), null)
  assert.equal(
    await worker('finish', config.receipt, { status: 201, publicKey: base.key, privateKey: 's'.repeat(43) }),
    true,
  )
  await reset()
  const minute = (
    await q(
      "select (extract(hour from now() at time zone 'Asia/Ho_Chi_Minh')*60+extract(minute from now() at time zone 'Asia/Ho_Chi_Minh'))::int as n",
    )
  )[0].n
  const A = { ...base, minute, endpoint: base.endpoint + 'a' }
  const B = { ...base, minute, endpoint: base.endpoint + 'b' }
  await login(a)
  assert.equal((await prefs('read', A)).active, false)
  assert.equal((await prefs('save', A)).active, true)
  await assert.rejects(() => prefs('save', { ...A, minute: 1440 }))
  await assert.rejects(() => prefs('save', { ...A, endpoint: 'https://example.org/fixture' }))
  await login(b)
  assert.equal((await prefs('read', A)).active, false)
  await assert.rejects(() => prefs('save', A))
  assert.equal((await prefs('save', B)).minute, minute)
  assert.equal((await prefs('read', B)).events, false)
  await assert.rejects(() => q('select * from duo_private.due_activities(now())'))
  await reset()
  const put = async (lane, entries) =>
    q(
      "update public.duo_books set rev=rev+1,payload=jsonb_set(payload,'{entries}',$2::jsonb) where slot=$1",
      [lane, JSON.stringify(entries)],
    )
  const sample = {
    id: 'daily',
    date: '2026-12-01',
    days: [2],
    until: '2026-12-23',
    skip: [],
    start: 5,
    end: 25,
    remindBefore: 10,
  }
  const dueAt = async (time) =>
    q('select entry_id from duo_private.due_activities($1::timestamptz)', [time + '+07'])
  await put('both', [
    sample,
    { ...sample, id: 'skipped', skip: ['2026-12-23'] },
    { ...sample, id: 'cancelled', cancelled: ['2026-12-23'] },
    { ...sample, id: 'off', remindBefore: undefined },
    { ...sample, id: 'invalid', start: 'oops' },
    { ...sample, id: 'past', until: '2026-12-16' },
  ])
  assert.deepEqual(await dueAt('2026-12-22 23:54:59'), [])
  assert.deepEqual(await dueAt('2026-12-22 23:55:00'), [{ entry_id: 'daily' }])
  assert.deepEqual(await dueAt('2026-12-23 00:05:00'), [])
  assert.deepEqual(await dueAt('2026-12-29 23:59:00'), [])
  await put('both', [{ ...sample, start: 1380, end: 1860 }])
  assert.deepEqual(await dueAt('2026-12-23 22:50'), [{ entry_id: 'daily' }])
  assert.deepEqual(await dueAt('2026-12-24 06:50'), [])
  await put('both', [])
  const { day, start } = (
    await q(
      "select to_char(t,'YYYY-MM-DD') as day,(extract(hour from t)*60+extract(minute from t))::int as start from (select (now() at time zone 'Asia/Ho_Chi_Minh') + interval '8 minutes' t) s",
    )
  )[0]
  const single = { ...sample, id: 'private', date: day, days: [], until: '', start }
  await put('a', [single])
  await put('both', [{ ...single, id: 'shared' }])
  await q('select duo_private.push_tick()')
  assert.equal((await jobs('event')).length, 0)
  await login(a)
  assert.equal((await prefs('save', { ...A, events: true, chat: false, reminder: false })).events, true)
  await login(b)
  assert.equal((await prefs('save', { ...B, events: true })).events, true)
  await reset()
  await q('select duo_private.push_tick()')
  await q('select duo_private.push_tick()')
  const alerts = await q(
    "select ticket,event_id,slot from duo_private.push_jobs j join duo_private.push_devices d on d.id=j.device where j.kind='event'",
  )
  assert.equal(alerts.length, 3)
  assert.deepEqual(
    alerts.filter((r) => r.event_id === 'private').map((r) => r.slot),
    ['a'],
  )
  const ticket = (slot, id = 'shared') => alerts.find((r) => r.slot === slot && r.event_id === id).ticket
  await put('a', [{ ...single, remindBefore: undefined }])
  assert.equal(await worker('claim', ticket('a', 'private')), null)
  await login(b)
  await prefs('save', { ...B, events: false })
  await reset()
  assert.equal(await worker('claim', ticket('b')), null)
  const upcoming = await worker('claim', ticket('a'))
  assert.equal(upcoming.kind, 'event')
  assert.equal(upcoming.day, day)
  assert.equal(upcoming.minute, start)
  assert.match(upcoming.ref, /^[0-9a-f]{20}$/)
  assert.equal(await worker('claim', ticket('a')), null)
  await worker('finish', upcoming.receipt, { status: 201 })
  await put('both', [{ ...single, id: 'shared', remindBefore: 30 }])
  await q('select duo_private.push_tick()')
  assert.equal((await jobs('event')).length, 3)
  await put('both', [{ ...single, id: 'cancel' }])
  await q('select duo_private.push_tick()')
  const pendingEvent = (await q("select ticket from duo_private.push_jobs where event_id='cancel'"))[0]
  await put('both', [{ ...single, id: 'cancel', cancelled: [day] }])
  assert.equal(await worker('claim', pendingEvent.ticket), null)
  await put('both', [])
  await put('a', [])
  await q("delete from duo_private.push_jobs where kind='pet'")
  await login(a)
  await prefs('save', { ...A, events: false })
  await login(b)
  console.log(
    'PASS per-device, personal and shared activity reminders, midnight, recurrence, edits, opt-out and cancellation',
  )
  const send = () =>
    q(
      "insert into public.duo_messages(id,nonce,sealed,sender) values(gen_random_uuid(),substr(replace(gen_random_uuid()::text,'-',''),1,16),repeat('x',40),'a')",
    )
  await login(a)
  await send()
  await reset()
  const chats = await jobs('chat')
  assert.equal(chats.length, 1)
  const message = await worker('claim', chats[0].ticket)
  assert.equal(message.subscription.endpoint, B.endpoint)
  assert.equal(message.kind, 'chat')
  assert.equal(message.privateKey, 's'.repeat(43))
  assert.equal(message.sealed, undefined)
  await worker('finish', message.receipt, { status: 201 })
  await login(b)
  await prefs('save', { ...B, chat: false })
  await login(a)
  await send()
  await q("insert into public.duo_checkins(slot) values('a')")
  await reset()
  assert.equal((await jobs('chat')).length, 1)
  const tick = () => q('select duo_private.push_tick()')
  await tick()
  await tick()
  let pets = await jobs('pet')
  assert.equal(pets.length, 1)
  assert.equal(pets[0].device, chats[0].device)
  await login(b)
  await q("insert into public.duo_checkins(slot) values('b')")
  await reset()
  assert.equal(await worker('claim', pets[0].ticket), null)
  assert.equal((await jobs('pet'))[0].state, 'skipped')
  await q('delete from public.duo_checkins')
  await q("delete from duo_private.push_jobs where kind='pet'")
  await login(a)
  await prefs('save', { ...A, reminder: false })
  await reset()
  await tick()
  pets = await jobs('pet')
  assert.equal(pets.length, 1)
  const due = await worker('claim', pets[0].ticket)
  assert.equal(due.kind, 'pet')
  assert.equal(due.subscription.endpoint, B.endpoint)
  await worker('finish', due.receipt, { status: 202 })
  await login(b)
  assert.equal((await prefs('test', B)).test, 'waiting')
  await assert.rejects(() => prefs('test', B))
  await reset()
  const trial = await worker('claim', (await jobs('test'))[0].ticket)
  await worker('finish', trial.receipt, { status: 410 })
  await login(b)
  assert.equal((await prefs('read', B)).active, false)
  await login(a)
  assert.equal((await prefs('remove', A)).active, false)
  await reset()
  assert.equal((await q('select * from duo_private.push_devices')).length, 0)
  console.log(
    'PASS queue, other-person alerts, per-device toggles, time, cancellation after check-in, one-use jobs and expired devices',
  )
}
