-- Song song / install once after supabase.sql on the dedicated two-member project.
begin;
create table public.duo_checkins (
  day date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  slot text not null check (slot in ('a','b')),
  primary key (day,slot)
);
create table public.duo_chat_room (
  singleton boolean primary key default true check (singleton),
  fingerprint text not null check (fingerprint ~ '^[A-Za-z0-9_-]{43}$'),
  creator text not null check (creator in ('a','b'))
);
create table public.duo_messages (
  seq bigint generated always as identity primary key,
  id uuid not null unique,
  sender text not null check (sender in ('a','b')),
  created_at timestamptz not null default now(),
  nonce text not null unique check (nonce ~ '^[A-Za-z0-9_-]{16}$'),
  sealed text not null check (length(sealed) between 23 and 11000 and sealed ~ '^[A-Za-z0-9_-]+$')
);
create index duo_latest_sender on public.duo_messages (sender, seq desc);

alter table public.duo_checkins enable row level security;
alter table public.duo_chat_room enable row level security;
alter table public.duo_messages enable row level security;
revoke all on public.duo_checkins, public.duo_chat_room, public.duo_messages from public, anon, authenticated;
grant select on public.duo_checkins, public.duo_chat_room, public.duo_messages to authenticated;
-- Column grants keep date, sequence and timestamp server-generated. No edits or deletions.
grant insert(slot) on public.duo_checkins to authenticated;
grant insert(fingerprint,creator) on public.duo_chat_room to authenticated;
grant insert(id,sender,nonce,sealed) on public.duo_messages to authenticated;
create policy view_pair_days on public.duo_checkins for select to authenticated
 using ((select public.my_calendar_slot()) is not null);
create policy mark_self_today on public.duo_checkins for insert to authenticated
 with check (slot=(select public.my_calendar_slot()) and day=(now() at time zone 'Asia/Ho_Chi_Minh')::date);
create policy view_pair_room on public.duo_chat_room for select to authenticated
 using ((select public.my_calendar_slot()) is not null);
create policy start_pair_room on public.duo_chat_room for insert to authenticated
 with check (creator=(select public.my_calendar_slot()));
create policy view_pair_chat on public.duo_messages for select to authenticated
 using ((select public.my_calendar_slot()) is not null);
create policy send_as_self on public.duo_messages for insert to authenticated
 with check (sender=(select public.my_calendar_slot()) and exists(select 1 from public.duo_chat_room));

-- A day counts only after both members check in. Yesterday stays current until
-- midnight in Vietnam. Gaps start new runs even across year boundaries.
create function public.duo_overview() returns jsonb
language sql stable security invoker set search_path = '' as $$
 with ctx as (
   select (now() at time zone 'Asia/Ho_Chi_Minh')::date as today, public.my_calendar_slot() as me
 ), complete as (
   select day from public.duo_checkins where day <= (select today from ctx)
   group by day having count(*)=2
 ), numbered as (
   select day, day - (row_number() over (order by day))::integer as grp from complete
 ), runs as (
   select max(day) as last_day, count(*)::integer as length from numbered group by grp
 )
 select jsonb_build_object(
   'today',ctx.today,'me',ctx.me,
   'streak',coalesce((select max(length) from runs where last_day>=ctx.today-1),0),
   'best',coalesce((select max(length) from runs),0),
   'a',array(select day from public.duo_checkins where slot='a' and day between ctx.today-6 and ctx.today order by day),
   'b',array(select day from public.duo_checkins where slot='b' and day between ctx.today-6 and ctx.today order by day),
   'room',(select fingerprint from public.duo_chat_room),
   'creator',(select creator from public.duo_chat_room),
   'last_peer',coalesce((select max(seq) from public.duo_messages where sender=case ctx.me when 'a' then 'b' else 'a' end),0)
 ) from ctx where ctx.me is not null
$$;
revoke all on function public.duo_overview() from public, anon, authenticated;
grant execute on function public.duo_overview() to authenticated;

do $$
begin
 if exists (select 1 from pg_publication where pubname='supabase_realtime') then
   alter publication supabase_realtime add table public.duo_checkins, public.duo_chat_room, public.duo_messages;
 end if;
end $$;
commit;
