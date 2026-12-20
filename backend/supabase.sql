-- Song song / fresh dedicated Supabase project. Deploy via the SQL editor.
-- Real identities must be configured separately and must never be checked into Git.
begin;
create schema if not exists duo_private;
revoke all on schema duo_private from public, anon, authenticated;
create table if not exists duo_private.members(
 slot text primary key check (slot in ('a','b')),
 email text unique not null check (email=lower(trim(email)) and email like '%@gmail.com')
);
revoke all on duo_private.members from public, anon, authenticated;
alter table duo_private.members enable row level security;
drop policy if exists read_for_invite_check on duo_private.members;
create policy read_for_invite_check on duo_private.members for select to supabase_auth_admin using (true);
create table if not exists public.duo_books(
 slot text primary key check (slot in ('a','b','both')),
 rev integer not null default 0 check(rev>=0),
 payload jsonb not null check (
   jsonb_typeof(payload)='object' and payload ?& array['name','color','avatar','entries']
   and jsonb_typeof(payload->'name')='string' and length(trim(payload->>'name')) between 1 and 20
   and (payload->>'color') in ('0','1','2','3','4','5')
   and (payload->>'avatar') in ('0','1','2','3','4','5')
   and jsonb_typeof(payload->'entries')='array'
   and jsonb_array_length(payload->'entries')<=2000 and octet_length(payload::text)<950000
 )
);
alter table public.duo_books enable row level security;
revoke all on public.duo_books from public, anon, authenticated;
grant select, update(rev,payload) on public.duo_books to authenticated;
insert into public.duo_books(slot,payload) values
 ('a','{"name":"Anh","avatar":0,"color":0,"entries":[]}'),
 ('b','{"name":"Em","avatar":1,"color":1,"entries":[]}'),
 ('both','{"name":"Lịch chung","avatar":0,"color":2,"entries":[]}')
 on conflict (slot) do nothing;

-- Verify the session via a live Google identity. The profile in user_metadata is not used.
create or replace function duo_private.verified_slot() returns text
language sql stable security definer set search_path = '' as $$
 select m.slot from duo_private.members as m
 join auth.users as u on lower(u.email)=m.email
 join auth.identities as i on i.user_id=u.id and i.provider='google'
 where u.id=(select auth.uid()) and u.email_confirmed_at is not null
   and u.deleted_at is null
   and lower(i.identity_data->>'email')=m.email
   and i.identity_data->>'email_verified'='true'
   and (auth.jwt()->'app_metadata'->>'provider')='google'
 limit 1
$$;
revoke all on function duo_private.verified_slot() from public, anon, authenticated;
grant usage on schema duo_private to authenticated;
grant execute on function duo_private.verified_slot() to authenticated;

-- Only return the caller's calendar slot. The private lookup is outside the Data API.
create or replace function public.my_calendar_slot() returns text
language sql stable security invoker set search_path = '' as $$
 select duo_private.verified_slot()
$$;
revoke all on function public.my_calendar_slot() from public, anon;
grant execute on function public.my_calendar_slot() to authenticated;

drop policy if exists read_invited on public.duo_books;
create policy read_invited on public.duo_books for select to authenticated
 using ((select public.my_calendar_slot()) is not null);
drop policy if exists update_owned on public.duo_books;
create policy update_owned on public.duo_books for update to authenticated
 using ((select public.my_calendar_slot()) is not null
  and (slot='both' or slot=(select public.my_calendar_slot())))
 with check ((select public.my_calendar_slot()) is not null
  and (slot='both' or slot=(select public.my_calendar_slot())));

create or replace function duo_private.ensure_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
 if new.rev <> old.rev+1 or new.slot<>old.slot then
   raise exception 'Invalid calendar revision';
 end if;
 return new;
end $$;
revoke all on function duo_private.ensure_revision() from public, anon, authenticated;
drop trigger if exists check_duo_rev on public.duo_books;
create trigger check_duo_rev before update on public.duo_books
 for each row execute function duo_private.ensure_revision();

-- Activate this function under Authentication / Hooks / Before User Created.
create or replace function public.invited_only(event jsonb) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
 if not exists(select 1 from duo_private.members where email=lower(event->'user'->>'email')) then
  return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','Access denied'));
 end if;
 return '{}'::jsonb;
end;
$$;
revoke all on function public.invited_only(jsonb) from public, anon, authenticated;
grant usage on schema public, duo_private to supabase_auth_admin;
grant select(email) on duo_private.members to supabase_auth_admin;
grant execute on function public.invited_only(jsonb) to supabase_auth_admin;
do $$
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and
    not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='duo_books') then
  alter publication supabase_realtime add table public.duo_books;
 end if;
end $$;
commit;
