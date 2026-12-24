-- Install after supabase.sql. Safe to reapply for Pomodoro and the source breakdown.
-- Amounts are milliseconds. No writes to calendar or Auth.
create table if not exists duo_private.focus_wallets (
  slot text primary key check (slot in ('a','b')),
  since date not null,
  bank bigint not null default 0 check (bank>=0),
  spans tstzmultirange not null default '{}',
  rev bigint not null default 0,
  mode text not null default 'idle' check (mode in ('idle','running','paused','done')),
  minutes integer not null default 60 check (minutes between 1 and 180),
  left_ms integer not null default 0 check (left_ms between 0 and 10800000),
  started timestamptz,
  check ((mode='running')=(started is not null))
);
alter table duo_private.focus_wallets
  add column if not exists pomodoro boolean not null default false,
  add column if not exists break_until timestamptz,
  add column if not exists job_bank bigint not null default 0 check (job_bank>=0),
  add column if not exists study_bank bigint not null default 0 check (study_bank>=0),
  add column if not exists focus_bank bigint not null default 0 check (focus_bank>=0);
alter table duo_private.focus_wallets enable row level security;
revoke all on duo_private.focus_wallets from public,anon,authenticated,service_role;
insert into duo_private.focus_wallets(slot,since)
  select slot,(now() at time zone 'Asia/Ho_Chi_Minh')::date from public.duo_books where slot in ('a','b')
  on conflict (slot) do nothing;

-- Merge overlapping productive appointments. Include yesterday's night work and
-- match repetition and exceptions against the start date, not the second morning.
create or replace function duo_private.kind_time(p_slot text, p_day date, p_today date, p_kind text)
returns tstzmultirange language sql stable security invoker set search_path='' as $$
  with tasks as (
    select item as e from public.duo_books b
    cross join lateral jsonb_array_elements(b.payload->'entries') as item
    where b.slot in (p_slot,'both') and item->>'kind'=p_kind and p_kind in ('0','2')
      and item->>'date' <= p_today::text
      and (coalesce(item->>'until','')='' or item->>'until'>=(p_day-1)::text)
  ), spans as (
    select e, (d::timestamp at time zone 'Asia/Ho_Chi_Minh') as base
    from tasks cross join generate_series(-1,p_today-p_day) as n
    cross join lateral (select p_day+n as d) as days
    where not (coalesce(e->'cancelled','[]'::jsonb) ? d::text)
      and ((e->'days'='[]'::jsonb and e->>'date'=d::text)
       or (e->>'date'<=d::text and (coalesce(e->>'until','')='' or e->>'until'>=d::text)
          and (e->'days') @> jsonb_build_array(extract(isodow from d)::integer-1)
          and not (coalesce(e->'skip','[]'::jsonb) ? d::text)))
  )
  select coalesce(range_agg(tstzrange(base+(e->>'start')::integer*interval '1 minute',
                                      base+(e->>'end')::integer*interval '1 minute','[)')), '{}')
  from spans where (e->>'start')::integer between 0 and 1439
    and (e->>'end')::integer-(e->>'start')::integer between 1 and 1440
$$;
revoke all on function duo_private.kind_time(text,date,date,text) from public,anon,authenticated,service_role;

-- Preserve the old internal API for existing installs.
create or replace function duo_private.work_time(p_slot text, p_day date, p_today date)
returns tstzmultirange language sql stable security invoker set search_path='' as $$
 select duo_private.kind_time(p_slot,p_day,p_today,'0')+duo_private.kind_time(p_slot,p_day,p_today,'2')
$$;
revoke all on function duo_private.work_time(text,date,date) from public,anon,authenticated,service_role;

create or replace function duo_private.span_ms(p_ranges tstzmultirange)
returns bigint language sql immutable security invoker set search_path='' as $$
 select coalesce(sum(extract(epoch from (upper(x)-lower(x)))*1000),0)::bigint
 from unnest(p_ranges) x
$$;
revoke all on function duo_private.span_ms(tstzmultirange) from public,anon,authenticated,service_role;

-- One serialized clock per member. Only the server can supply timestamps and balances.
create or replace function duo_private.focus_action(p_action text,p_minutes integer,p_rev bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who text := duo_private.verified_slot();
  w duo_private.focus_wallets%rowtype;
  stamp timestamptz;
  today date;
  midnight timestamptz;
  first_day timestamptz;
  elapsed integer := 0;
  remaining integer;
  job tstzmultirange;
  study tstzmultirange;
  extra_focus tstzmultirange;
  work tstzmultirange;
  focused tstzmultirange;
  productive tstzmultirange;
  today_window tstzmultirange;
  prior_window tstzmultirange;
  unbanked tstzmultirange;
  cutoff timestamptz;
  stale boolean := false;
  changed boolean := false;
  focus_ms bigint;
  today_ms bigint;
  until_change timestamptz;
begin
  if who is null then raise exception 'Membership required' using errcode='42501'; end if;
  select * into strict w from duo_private.focus_wallets where slot=who for update;
  stamp:=date_trunc('milliseconds',clock_timestamp());
  today:=(stamp at time zone 'Asia/Ho_Chi_Minh')::date;
  midnight:=today::timestamp at time zone 'Asia/Ho_Chi_Minh';
  first_day:=w.since::timestamp at time zone 'Asia/Ho_Chi_Minh';
  if p_action is null or p_action not in ('sync','start','pomodoro','pause','resume','stop','dismiss') then
    raise exception 'Unknown action';
  end if;
  if p_action='start' and (p_minutes is null or p_minutes not between 1 and 180) then
    raise exception 'Invalid duration';
  end if;
  if p_action='pomodoro' and p_minutes is distinct from 25 then
    raise exception 'Pomodoro requires 25 minutes';
  end if;
  stale:=p_action<>'sync' and p_rev is distinct from w.rev;
  if w.mode='running' then
    elapsed:=least(w.left_ms,greatest(0,extract(epoch from (stamp-w.started))*1000))::integer;
    if elapsed>=w.left_ms or (not stale and p_action in ('pause','stop')) then
      w.spans:=w.spans+tstzmultirange(tstzrange(w.started,w.started+elapsed*interval '1 millisecond','[)'));
      -- Anchor rest to the actual finish even if both browsers were closed.
      -- Only the focus interval above enters the ledger.
      if w.pomodoro and elapsed=w.left_ms then
        w.break_until:=w.started + elapsed*interval '1 millisecond' + interval '5 minutes';
      end if;
      w.started:=null;
      w.left_ms:=w.left_ms-elapsed;
      w.mode:=case when w.left_ms=0 then 'done' else 'paused' end;
      changed:=true;
      elapsed:=0;
    end if;
  end if;
  if not stale then
    if p_action in ('start','pomodoro') and w.mode in ('idle','done') then
      w.pomodoro:=(p_action='pomodoro');
      w.break_until:=null;
      w.minutes:=p_minutes;
      w.started:=stamp;
      w.left_ms:=p_minutes*60000;
      w.mode:='running';
      changed:=true;
    elsif p_action='resume' and w.mode='paused' then
      w.started:=stamp;
      w.mode:='running';
      changed:=true;
    elsif (p_action='stop' and w.mode='paused') or (p_action='dismiss' and w.mode='done') then
      w.mode:='idle'; w.left_ms:=0; w.pomodoro:=false; w.break_until:=null;
      changed:=true;
    end if;
  end if;
  if changed then w.rev:=w.rev+1; end if;
  remaining:=w.left_ms-elapsed;
  focused:=w.spans;
  if w.mode='running' then
    focused:=focused+tstzmultirange(tstzrange(w.started,w.started+elapsed*interval '1 millisecond','[)'));
  end if;
  -- Attribute each elapsed minute to one source. Overlap never changes total credit.
  job:=duo_private.kind_time(who,w.since,today,'0');
  study:=duo_private.kind_time(who,w.since,today,'2')-job;
  work:=job+study;
  extra_focus:=focused-work;
  productive:=work+focused;
  -- The longest appointment lasts 24h. Keep yesterday's source ranges live
  -- so cancelling after midnight can also remove the pre-midnight portion.
  -- Never move the boundary back into an already settled day.
  cutoff:=greatest(first_day, (today-1)::timestamp at time zone 'Asia/Ho_Chi_Minh');
  if first_day<cutoff then
    prior_window:=tstzmultirange(tstzrange(first_day,cutoff,'[)'));
    w.bank:=w.bank+duo_private.span_ms(productive*prior_window);
    w.job_bank:=w.job_bank+duo_private.span_ms(job*prior_window);
    w.study_bank:=w.study_bank+duo_private.span_ms(study*prior_window);
    w.focus_bank:=w.focus_bank+duo_private.span_ms(extra_focus*prior_window);
    w.since:=today-1;
    w.spans:=w.spans*tstzmultirange(tstzrange(cutoff,null,'[)'));
    changed:=true;
  end if;
  if changed then
    update duo_private.focus_wallets set since=w.since,bank=w.bank,spans=w.spans,rev=w.rev,
      job_bank=w.job_bank,study_bank=w.study_bank,focus_bank=w.focus_bank,
      mode=w.mode,minutes=w.minutes,left_ms=w.left_ms,started=w.started,
      pomodoro=w.pomodoro,break_until=w.break_until where slot=who;
  end if;
  today_window:=tstzmultirange(tstzrange(midnight,stamp,'[)'));
  unbanked:=tstzmultirange(tstzrange(cutoff,stamp,'[)'));
  focus_ms:=duo_private.span_ms(focused*today_window);
  today_ms:=duo_private.span_ms(productive*today_window);
  -- The browser may animate locally until the next change in earning rate.
  select min(case when lower(r)>stamp then lower(r) else upper(r) end)
    into until_change from (select unnest(job) as r union all select unnest(study)) x where upper(r)>stamp;
  return jsonb_build_object('rev',w.rev,'stale',stale,'mode',w.mode,'minutes',w.minutes,
    'pomodoro',w.pomodoro,'breakUntil',(extract(epoch from w.break_until)*1000)::bigint,
    'left',remaining,'server', (extract(epoch from stamp)*1000)::bigint,
    'today',today_ms,'focus',focus_ms,'total',w.bank+duo_private.span_ms(productive*unbanked),
    'jobTotal', w.job_bank+duo_private.span_ms(job*unbanked),
    'studyTotal',w.study_bank+duo_private.span_ms(study*unbanked),
    'focusTotal',w.focus_bank+duo_private.span_ms(extra_focus*unbanked),
    'onJob',job @> stamp,
    'working',work @> stamp,'next',(extract(epoch from least(until_change,midnight+interval '1 day'))*1000)::bigint);
end;
$$;
revoke all on function duo_private.focus_action(text,integer,bigint) from public,anon,authenticated,service_role;
grant execute on function duo_private.focus_action(text,integer,bigint) to authenticated;

create or replace function public.duo_focus(p_action text default 'sync',p_minutes integer default null,p_rev bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
 select duo_private.focus_action(p_action,p_minutes,p_rev)
$$;
revoke all on function public.duo_focus(text,integer,bigint) from public,anon,authenticated,service_role;
grant execute on function public.duo_focus(text,integer,bigint) to authenticated;
