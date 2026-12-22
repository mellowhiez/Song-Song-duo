-- Install after supabase.sql and focus.sql. Date boundaries are in Vietnam.
-- Only this two-column signal is published. Wallets and journals stay private.
create table public.duo_focus_status (
  slot text primary key check(slot in ('a','b')),
  until_ms bigint
);
alter table public.duo_focus_status enable row level security;
revoke all on public.duo_focus_status from public,anon,authenticated,service_role;
grant select on public.duo_focus_status to authenticated;
create policy pair_reads_clock on public.duo_focus_status for select to authenticated
  using ((select public.my_calendar_slot()) is not null);

create function duo_private.sync_focus_status() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  deadline bigint;
begin
  if new.mode='running' then
    deadline:=(extract(epoch from new.started)*1000)::bigint + new.left_ms;
  end if;
  insert into public.duo_focus_status as current_status(slot,until_ms) values (new.slot,deadline)
  on conflict(slot) do update set until_ms=excluded.until_ms
  where current_status.until_ms is distinct from excluded.until_ms;
  return new;
end;
$$;
revoke all on function duo_private.sync_focus_status() from public,anon,authenticated,service_role;
create trigger focus_status_changed after insert or update of started,left_ms,mode
  on duo_private.focus_wallets for each row execute function duo_private.sync_focus_status();
insert into public.duo_focus_status(slot,until_ms)
select slot,case when mode='running' then (extract(epoch from started)*1000)::bigint+left_ms end
  from duo_private.focus_wallets on conflict(slot) do nothing;
alter publication supabase_realtime add table public.duo_focus_status;

create table duo_private.journal_entries (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  body text not null check(char_length(body)<=12000),
  coins smallint not null check(coins between 0 and 5),
  rev bigint not null check(rev>0),
  primary key(owner_id,day)
);
alter table duo_private.journal_entries enable row level security;
revoke all on duo_private.journal_entries from public,anon,authenticated,service_role;

-- Count normalized code points. Exclude whitespace and invisible separators.
create function duo_private.journal_reward(content text) returns integer
language sql immutable strict security invoker set search_path='' as $$
  with size(n) as (select char_length(regexp_replace(normalize(content,NFC),
    U&'[\0009-\000D\0020\0085\00A0\1680\2000-\200F\2028-\202F\205F\2060\3000\FEFF]','','g')))
  select case when n=0 then 0 else least(5,1+n/200) end from size
$$;
revoke all on function duo_private.journal_reward(text) from public,anon,authenticated,service_role;

-- A summary refresh never loads journal text or anyone else's rewards.
create function duo_private.daily_state() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  member text := duo_private.verified_slot();
  uid uuid := auth.uid();
  stamp timestamptz:=clock_timestamp();
  today date:=(stamp at time zone 'Asia/Ho_Chi_Minh')::date;
  server_ms bigint:=(extract(epoch from stamp)*1000)::bigint;
  clocks jsonb;
begin
  if member is null or uid is null then raise exception 'Membership required' using errcode='42501';end if;
  select coalesce(jsonb_object_agg(slot,until_ms),'{}') into clocks
    from public.duo_focus_status where until_ms>server_ms;
  return (select jsonb_build_object('today',today,'server',server_ms,'clocks',clocks,
    'total',coalesce(sum(coins),0),'entries',count(*) filter(where coins>0),
    'reward',coalesce(max(coins) filter(where day=today),0))
    from duo_private.journal_entries where owner_id=uid);
end;
$$;
revoke all on function duo_private.daily_state() from public,anon,authenticated,service_role;
grant execute on function duo_private.daily_state() to authenticated;
create function public.duo_daily_state() returns jsonb
language sql security invoker set search_path='' as $$ select duo_private.daily_state() $$;
revoke all on function public.duo_daily_state() from public,anon,authenticated,service_role;
grant execute on function public.duo_daily_state() to authenticated;

-- A null body reads the requested day. A non-null body replaces today's one
-- entry if its revision still matches. A repeat after a lost response is safe.
create function duo_private.journal_day(p_slot text,p_day date,p_body text,p_rev bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  member text:=duo_private.verified_slot();
  uid uuid:=auth.uid();
  stamp timestamptz:=clock_timestamp();
  today date:=(stamp at time zone 'Asia/Ho_Chi_Minh')::date;
  selected_day date:=coalesce(p_day,today);
  monday date:=selected_day-(extract(isodow from selected_day)::integer-1);
  item duo_private.journal_entries%rowtype;
  amount integer;
  conflict boolean:=false;
  marked jsonb;
begin
  if member is null or uid is null or p_slot is distinct from member then
    raise exception 'Membership required' using errcode='42501';
  end if;
  if selected_day>today or selected_day<date '1900-01-01' then raise exception 'Invalid date'; end if;
  if p_body is not null then
    if p_day is distinct from today or p_rev is null or p_rev<0 or char_length(p_body)>12000 then
      raise exception 'Invalid day, revision or length';
    end if;
    amount:=duo_private.journal_reward(p_body);
    if amount=0 and p_body<>'' then raise exception 'Empty entry';end if;
    if p_rev=0 then
      insert into duo_private.journal_entries(owner_id,day,body,coins,rev)
        values(uid,today,p_body,amount,1) on conflict (owner_id,day) do nothing;
    else
      update duo_private.journal_entries set body=p_body,coins=amount,rev=rev+1
        where owner_id=uid and day=today and rev=p_rev and body is distinct from p_body;
    end if;
    conflict:=not found;
  end if;
  select * into item from duo_private.journal_entries where owner_id=uid and day=selected_day;
  select coalesce(jsonb_agg(day order by day),'[]') into marked from duo_private.journal_entries
    where owner_id=uid and day between monday and monday+6 and coins>0;
  return jsonb_build_object('today',today,'day',selected_day,'body',coalesce(item.body,''),
    'rev',coalesce(item.rev,0),'reward',coalesce(item.coins,0),'marked',marked,
    'conflict',conflict and p_body is distinct from item.body,
    'summary',duo_private.daily_state());
end;
$$;
revoke all on function duo_private.journal_day(text,date,text,bigint) from public,anon,authenticated,service_role;
grant execute on function duo_private.journal_day(text,date,text,bigint) to authenticated;
create function public.duo_journal(p_slot text,p_day date default null,p_body text default null,p_rev bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
  select duo_private.journal_day(p_slot,p_day,p_body,p_rev)
$$;
revoke all on function public.duo_journal(text,date,text,bigint) from public,anon,authenticated,service_role;
grant execute on function public.duo_journal(text,date,text,bigint) to authenticated;
