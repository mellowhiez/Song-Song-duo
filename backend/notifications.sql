-- Install once, AFTER together.sql and deployment of duo-push.
-- Substitute __PROJECT_REF__ with the project's public reference.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault;

create table duo_private.push_config(
 singleton boolean primary key default true check(singleton),
 public_key text check(public_key ~ '^[A-Za-z0-9_-]{87}$'),
 vault_id uuid
);
insert into duo_private.push_config default values;
create table duo_private.push_devices(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 session_id uuid not null,
 slot text not null check(slot in ('a','b')),
 endpoint text not null unique check(length(endpoint) between 25 and 1800 and
   endpoint ~ '^https://(fcm[.]googleapis[.]com|([a-z0-9-]+[.])*push[.]apple[.]com|updates[.]push[.]services[.]mozilla[.]com|([a-z0-9-]+[.])*notify[.]windows[.]com)/[^[:space:]#]+$'),
 p256dh text not null check(p256dh ~ '^[A-Za-z0-9_-]{87}$'),
 auth_secret text not null check(auth_secret ~ '^[A-Za-z0-9_-]{22}$'),
 chat boolean not null,
 reminder boolean not null,
 minute integer not null check(minute between 0 and 1439),
 since timestamptz not null default now(),
 last_test timestamptz,
 check(chat or reminder)
);
create table duo_private.push_jobs(
 id uuid primary key default gen_random_uuid(),
 device uuid references duo_private.push_devices(id) on delete cascade,
 kind text not null check(kind in ('setup','chat','pet','test')),
 due_date date,
 message_seq bigint,
 created_at timestamptz not null default now(),
 expires timestamptz not null,
 ticket uuid unique,
 receipt uuid unique,
 attempts int not null default 0,
 next_at timestamptz not null default now(),
 state text not null default 'waiting' check(state in ('waiting','accepted','failed','skipped')),
 check((kind='setup')=(device is null))
);
create unique index push_day_once on duo_private.push_jobs(device,due_date) where kind='pet';
create unique index push_chat_once on duo_private.push_jobs(device,message_seq) where kind='chat';
create index push_for_device on duo_private.push_jobs(device,created_at desc);
create index push_pending on duo_private.push_jobs(next_at) where state='waiting';
alter table duo_private.push_config enable row level security;
alter table duo_private.push_devices enable row level security;
alter table duo_private.push_jobs enable row level security;
revoke all on duo_private.push_config,duo_private.push_devices,duo_private.push_jobs from public,anon,authenticated,service_role;

-- pg_net sends a one-use capability after commit. Never put a service key,
-- chat payload, subscription URL or account identity into the webhook.
create function duo_private.dispatch_push() returns void
language plpgsql security invoker set search_path='' as $$
declare item record;
begin
 for item in
  with pending as (
    select id from duo_private.push_jobs
    where state='waiting' and next_at<=now() and expires>now() and attempts<3
    order by next_at limit 40 for update skip locked
  )
  update duo_private.push_jobs j set ticket=gen_random_uuid(), receipt=null,
    attempts=attempts+1, next_at=now()+interval '55 seconds'
  from pending where j.id=pending.id returning j.ticket
 loop
  perform net.http_post(
    url:='https://__PROJECT_REF__.supabase.co/functions/v1/duo-push',
    body:=jsonb_build_object('ticket',item.ticket),
    headers:='{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds:=20000
  );
 end loop;
exception when others then
 -- The jobs are still pending. A temporary pg_net problem must not block chat.
 raise warning 'Could not schedule notification delivery';
end;
$$;
revoke all on function duo_private.dispatch_push() from public,anon,authenticated,service_role;

-- One subscription per browser installation. Members cannot list devices
-- or retrieve subscription keys. Keep the device bound to its login session.
create function duo_private.push_preferences(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 sid uuid:=(auth.jwt()->>'session_id')::uuid;
 who text:=duo_private.verified_slot();
 ep text:=p_data->>'endpoint';
 d duo_private.push_devices%rowtype;
 pub text;
 last_status text;
begin
 if me is null or who is null or sid is null or not exists(
   select 1 from auth.sessions where id=sid and user_id=me and (not_after is null or not_after>now())
 ) then raise exception 'Membership required' using errcode='42501'; end if;
 select public_key into pub from duo_private.push_config;
 if p_action='save' then
  if pub is null or p_data->>'key' is distinct from pub then raise exception 'Key not available';end if;
  if not exists(select from duo_private.push_devices where owner_id=me and endpoint=ep)
    and (select count(*) from duo_private.push_devices where owner_id=me)>=12
  then raise exception 'Device limit';end if;
  insert into duo_private.push_devices as old(owner_id,session_id,slot,endpoint,p256dh,auth_secret,chat,reminder,minute)
   values(me,sid,who,ep,p_data->>'p256dh',p_data->>'auth',(p_data->>'chat')::boolean,(p_data->>'reminder')::boolean,(p_data->>'minute')::int)
   on conflict (endpoint) do update set
    session_id=sid,p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,
    chat=excluded.chat,reminder=excluded.reminder,minute=excluded.minute,
    since=case when (old.reminder,old.minute,old.session_id) is distinct from (excluded.reminder,excluded.minute,sid) then now() else old.since end
   where old.owner_id=me and old.slot=who;
  if not found then raise exception 'Different device owner';end if;
 elsif p_action='remove' then
  delete from duo_private.push_devices where owner_id=me and endpoint=ep;
 elsif p_action='test' then
  update duo_private.push_devices set last_test=now()
   where owner_id=me and endpoint=ep and session_id=sid and (last_test is null or last_test<now()-interval '15 seconds')
   returning * into d;
  if not found then raise exception 'Try again later';end if;
  insert into duo_private.push_jobs(device,kind,expires) values(d.id,'test',now()+interval '2 minutes');
  perform duo_private.dispatch_push();
 elsif p_action is distinct from 'read' then raise exception 'Bad action';
 end if;
 select * into d from duo_private.push_devices where owner_id=me and session_id=sid and endpoint=ep and slot=who;
 if d.id is not null then
  select case when state='waiting' and expires<=now() then 'failed' else state end into last_status
  from duo_private.push_jobs where device=d.id and kind='test' order by created_at desc limit 1;
 end if;
 return jsonb_build_object('key',pub,'active',d.id is not null,'chat',d.chat,'reminder',d.reminder,'minute',d.minute,'test',last_status);
end;
$$;
revoke all on function duo_private.push_preferences(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function duo_private.push_preferences(text,jsonb) to authenticated;
create function public.duo_push_settings(p_action text,p_data jsonb) returns jsonb language sql
security invoker set search_path='' as $$select duo_private.push_preferences(p_action,p_data)$$;
revoke all on function public.duo_push_settings(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.duo_push_settings(text,jsonb) to authenticated;

-- SELECT/INSERT rights on the private queue are not given to API roles.
-- Only the server can exchange a live one-use ticket or report a receipt.
create function duo_private.push_worker(p_action text,p_ticket uuid,p_result jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare j duo_private.push_jobs%rowtype;d duo_private.push_devices%rowtype;
 cfg duo_private.push_config%rowtype;sk text;status_code integer;
begin
 if p_action='claim' then
  update duo_private.push_jobs set ticket=null,receipt=gen_random_uuid()
   where ticket=p_ticket and expires>now() and state='waiting' and next_at>now()
   returning * into j;
  if not found then return null;end if;
  select * into cfg from duo_private.push_config;
  if j.kind='setup' and cfg.public_key is null then
    return jsonb_build_object('kind','setup','receipt',j.receipt);
  end if;
  select dev.* into d from duo_private.push_devices dev
   join duo_private.members m on m.account_id=dev.owner_id and m.slot=dev.slot
   join auth.users u on u.id=dev.owner_id and lower(u.email)=m.email
   join auth.sessions se on se.id=dev.session_id and se.user_id=dev.owner_id
   where dev.id=j.device and m.activated_at is not null and u.deleted_at is null
    and u.email_confirmed_at is not null and (se.not_after is null or se.not_after>now())
    and (j.kind='test' or
       (j.kind='chat' and dev.chat and exists(select 1 from public.duo_messages m2 where m2.seq=j.message_seq and m2.sender<>dev.slot)) or
       (j.kind='pet' and dev.reminder and dev.since<=j.created_at
        and j.due_date=(now() at time zone 'Asia/Ho_Chi_Minh')::date
        and not exists(select 1 from public.duo_checkins ck where ck.day=j.due_date and ck.slot=dev.slot)));
  if not found or cfg.vault_id is null then
    update duo_private.push_jobs set state='skipped',receipt=null where id=j.id;
    return null;
  end if;
  select decrypted_secret into sk from vault.decrypted_secrets where id=cfg.vault_id;
  if sk is null then raise exception 'Missing delivery key';end if;
  return jsonb_build_object('receipt',j.receipt,'kind',j.kind,'publicKey',cfg.public_key,'privateKey',sk,
    'subscription',jsonb_build_object('endpoint',d.endpoint,'keys',jsonb_build_object('p256dh',d.p256dh,'auth',d.auth_secret)),
    'ttl',case when j.kind='chat' then 1800 else greatest(1,least(120,floor(extract(epoch from j.expires-now()))::int)) end);
 elsif p_action='finish' then
  select * into j from duo_private.push_jobs where receipt=p_ticket and state='waiting' for update;
  if not found then return null;end if;
  status_code:=coalesce((p_result->>'status')::int,0);
  if j.kind='setup' and status_code=201 then
    if coalesce(p_result->>'privateKey','') !~ '^[A-Za-z0-9_-]{43}$' or
       coalesce(p_result->>'publicKey','') !~ '^[A-Za-z0-9_-]{87}$' then raise exception 'Invalid key pair';end if;
    update duo_private.push_config set public_key=p_result->>'publicKey',
      vault_id=vault.create_secret(p_result->>'privateKey','song_song_push_v1','Song song notification signing')
      where vault_id is null;
  end if;
  if status_code in (404,410) and j.device is not null then
   delete from duo_private.push_devices where id=j.device;
  else
   update duo_private.push_jobs set receipt=null,state=case
    when status_code between 200 and 299 then 'accepted'
    when (status_code in (0,408,429) or status_code>=500) and attempts<3 then 'waiting'
    else 'failed' end where id=j.id;
  end if;
  return 'true'::jsonb;
 end if;
 return null;
end;
$$;
revoke all on function duo_private.push_worker(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function duo_private.push_worker(text,uuid,jsonb) to service_role;
create function public.duo_push_worker(p_action text,p_ticket uuid,p_result jsonb) returns jsonb
language sql security invoker set search_path='' as $$select duo_private.push_worker(p_action,p_ticket,p_result)$$;
revoke all on function public.duo_push_worker(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.duo_push_worker(text,uuid,jsonb) to service_role;

create function duo_private.on_pair_message() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or duo_private.verified_slot() is distinct from new.sender then return new;end if;
 insert into duo_private.push_jobs(device,kind,message_seq,expires)
  select id,'chat',new.seq,now()+interval '4 minutes' from duo_private.push_devices where chat and slot<>new.sender
  on conflict do nothing;
 if found then perform duo_private.dispatch_push(); end if;
 return new;
exception when others then
 raise warning 'Could not enqueue message notification';
 return new;
end;
$$;
revoke all on function duo_private.on_pair_message() from public,anon,authenticated,service_role;
create trigger queue_after_message after insert on public.duo_messages for each row execute function duo_private.on_pair_message();

create function duo_private.push_tick() returns void
language plpgsql security invoker set search_path='' as $$
declare local_now timestamp:=now() at time zone 'Asia/Ho_Chi_Minh';
begin
 -- A short catch-up window tolerates late cron runs. A unique index enforces
 -- one reminder per subscribed device and local day, including time edits.
 insert into duo_private.push_jobs(device,kind,due_date,expires)
  select d.id,'pet',local_now::date,least(now()+interval '6 minutes',((local_now::date+1)::timestamp at time zone 'Asia/Ho_Chi_Minh'))
  from duo_private.push_devices d
  where d.reminder and local_now >= local_now::date + make_interval(mins=>d.minute)
    and local_now < local_now::date + make_interval(mins=>d.minute+5)
    and (d.since at time zone 'Asia/Ho_Chi_Minh') < local_now::date + make_interval(mins=>d.minute+1)
    and not exists(select 1 from public.duo_checkins c where c.slot=d.slot and c.day=local_now::date)
  on conflict do nothing;
 update duo_private.push_jobs set state='failed',ticket=null,receipt=null
   where state='waiting' and (expires<=now() or (attempts>=3 and next_at<=now()));
 perform duo_private.dispatch_push();
 if extract(minute from local_now)=0 then
   delete from duo_private.push_jobs where created_at<now()-interval '2 days';
   delete from duo_private.push_devices dev where not exists (
    select 1 from auth.sessions se join duo_private.members m on m.account_id=se.user_id and m.slot=dev.slot
    where se.user_id=dev.owner_id and se.id=dev.session_id and (se.not_after is null or se.not_after>now()));
 end if;
end;
$$;
revoke all on function duo_private.push_tick() from public,anon,authenticated,service_role;
select cron.schedule('song-song-notifications','* * * * *','select duo_private.push_tick()');
insert into duo_private.push_jobs(kind,expires) values('setup',now()+interval '10 minutes');
select duo_private.dispatch_push();
commit;
