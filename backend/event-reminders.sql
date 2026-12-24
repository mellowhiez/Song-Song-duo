-- Apply after notifications.sql. No new cron job or change to existing subscriptions.
-- Existing devices opt in to calendar notifications independently of chat and check-in.
alter table duo_private.push_devices add column events boolean not null default false;
alter table duo_private.push_devices drop constraint push_devices_check,
  add constraint push_devices_check check(chat or reminder or events);
alter table duo_private.push_jobs drop constraint push_jobs_kind_check,
  add constraint push_jobs_kind_check check(kind in ('setup','chat','pet','test','event')),
  add column event_slot text,
  add column event_id text,
  add column event_minute integer,
  add column event_lead integer;
create unique index push_activity_once on duo_private.push_jobs
  (device, event_slot, event_id, due_date, event_minute, event_lead) where kind='event';

-- Look at starts today AND tomorrow, including a reminder before midnight.
-- Dates are compared to server-generated ISO days. No untrusted date casts.
create or replace function duo_private.due_activities(p_now timestamptz)
returns table (lane text, entry_id text, day date, minute integer, lead_min integer, starts_at timestamptz)
language sql stable security invoker set search_path='' as $$
  with days as (
    select (p_now at time zone 'Asia/Ho_Chi_Minh')::date + i as d from (values (0),(1)) v(i)
  ), items as (
    select b.slot, e, e->>'id' as eid,
      case when jsonb_typeof(e->'start')='number' and e->>'start' ~ '^[0-9]{1,4}$'
        then (e->>'start')::int end as m,
      case when e->'remindBefore' in ('5'::jsonb,'10'::jsonb,'15'::jsonb,'30'::jsonb,'60'::jsonb)
        then (e->'remindBefore')::numeric::int end as lead_min
    from public.duo_books b cross join lateral jsonb_array_elements(b.payload->'entries') e
    where e ? 'remindBefore' and jsonb_typeof(e->'id')='string'
      and length(e->>'id') between 1 and 100 and e->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  ), occurrences as (
    select slot,eid,d,m,lead_min,
      ((d + make_interval(mins=>m)) at time zone 'Asia/Ho_Chi_Minh') as starts
    from items cross join days
    where m between 0 and 1439 and lead_min is not null
      and not (coalesce(e->'cancelled','[]'::jsonb) ? to_char(d,'YYYY-MM-DD'))
      and ((e->'days'='[]'::jsonb and e->>'date'=to_char(d,'YYYY-MM-DD'))
        or (jsonb_typeof(e->'days')='array'
          and e->>'date'<=to_char(d,'YYYY-MM-DD')
          and (e->>'until'='' or e->>'until'>=to_char(d,'YYYY-MM-DD'))
          and e->'days' @> jsonb_build_array(extract(isodow from d)::int-1)
          and not (e->'skip' ? to_char(d,'YYYY-MM-DD'))))
  )
  select slot,eid,d,m,lead_min,starts from occurrences
  where starts>p_now and starts<=p_now+make_interval(mins=>lead_min)
$$;
revoke all on function duo_private.due_activities(timestamptz) from public,anon,authenticated,service_role;


create or replace function duo_private.push_preferences(p_action text,p_data jsonb) returns jsonb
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
  insert into duo_private.push_devices as old(owner_id,session_id,slot,endpoint,p256dh,auth_secret,chat,reminder,minute,events)
   values(me,sid,who,ep,p_data->>'p256dh',p_data->>'auth',(p_data->>'chat')::boolean,(p_data->>'reminder')::boolean,(p_data->>'minute')::int,coalesce((p_data->>'events')::boolean,false))
   on conflict (endpoint) do update set
    session_id=sid,p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,
    events=case when p_data ? 'events' then excluded.events else old.events end,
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
 return jsonb_build_object('key',pub,'active',d.id is not null,'chat',d.chat,'events',d.events,'reminder',d.reminder,'minute',d.minute,'test',last_status);
end;
$$;

create or replace function duo_private.push_worker(p_action text,p_ticket uuid,p_result jsonb) returns jsonb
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
       (j.kind='event' and dev.events and j.event_slot in ('both',dev.slot)
        and exists(select 1 from duo_private.due_activities(now()) a
         where a.lane=j.event_slot and a.entry_id=j.event_id and a.day=j.due_date
          and a.minute=j.event_minute and a.lead_min=j.event_lead)) or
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
    'ttl',case when j.kind='chat' then 1800 else greatest(1,least(120,floor(extract(epoch from j.expires-now()))::int)) end)
    || case when j.kind='event' then jsonb_build_object(
      'day',to_char(j.due_date,'YYYY-MM-DD'),'minute',j.event_minute,
      'ref',left(replace(j.id::text,'-',''),20)) else '{}'::jsonb end;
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

create or replace function duo_private.push_tick() returns void
language plpgsql security invoker set search_path='' as $$
declare local_now timestamp:=now() at time zone 'Asia/Ho_Chi_Minh';
begin
 -- A late tick or a newly enabled reminder can catch up until the activity starts.
 begin
  if exists(select from duo_private.push_devices where events) then
   insert into duo_private.push_jobs
     (device,kind,due_date,event_slot,event_id,event_minute,event_lead,expires)
    select d.id,'event',a.day,a.lane,a.entry_id,a.minute,a.lead_min,
           least(a.starts_at,now()+interval '4 minutes')
    from duo_private.due_activities(now()) a
    join duo_private.push_devices d on d.events and a.lane in ('both',d.slot)
    where not exists (
      select 1 from duo_private.push_jobs sent where sent.kind='event' and sent.state='accepted'
       and sent.device=d.id and sent.event_slot=a.lane and sent.event_id=a.entry_id
       and sent.due_date=a.day and sent.event_minute=a.minute)
    on conflict do nothing;
  end if;
 exception when others then
  raise warning 'Activity reminder queue unavailable';
 end;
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
