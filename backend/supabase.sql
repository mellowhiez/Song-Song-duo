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

-- The project is dedicated to the two calendar members.
-- Reserve a random Auth user ID for each invitation. Only the server can look it up.
alter table duo_private.members
 add column if not exists account_id uuid not null unique default gen_random_uuid(),
 add column if not exists code_hash text check (code_hash ~ '^[0-9a-f]{64}$'),
 add column if not exists expires_at timestamptz,
 add column if not exists activated_at timestamptz;

revoke all on duo_private.members from public, anon, authenticated;
grant usage on schema duo_private to service_role, supabase_auth_admin;
grant select(email, account_id, expires_at, activated_at) on duo_private.members to supabase_auth_admin;
grant select(email, account_id, code_hash, expires_at, activated_at) on duo_private.members to service_role;

-- Only the Edge Function can exchange a matching digest for a reserved account ID.
create or replace function public.duo_activation_grant(p_email text, p_digest text)
returns uuid language sql stable security invoker set search_path = '' as $$
 select account_id from duo_private.members
 where email=lower(btrim(p_email)) and code_hash=p_digest
   and activated_at is null and expires_at > now()
$$;
revoke all on function public.duo_activation_grant(text,text) from public, anon, authenticated;
grant execute on function public.duo_activation_grant(text,text) to service_role;

-- Enable Authentication / Hooks / Before User Created. Direct public signups
-- receive unrelated Auth IDs and cannot reserve an invited address.
create or replace function public.invited_only(event jsonb) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
 if not exists(
   select 1 from duo_private.members where email=lower(event->'user'->>'email')
     and account_id::text=event->'user'->>'id'
     and activated_at is null and expires_at > now()
 ) then
  return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','Access denied'));
 end if;
 return '{}'::jsonb;
end;
$$;
revoke all on function public.invited_only(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.invited_only(jsonb) to supabase_auth_admin;

-- Consume the invitation atomically with Auth's insert, including admin creates.
-- A failed transaction rolls this back. Expired, reused and unmatched IDs fail closed.
create or replace function duo_private.claim_calendar_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 update duo_private.members set activated_at=now(), code_hash=null
 where account_id=new.id and email=lower(new.email)
   and activated_at is null and code_hash is not null and expires_at > now();
 if not found then
   raise exception 'Invitation required';
 end if;
 return new;
end;
$$;
revoke all on function duo_private.claim_calendar_invite() from public, anon, authenticated;
drop trigger if exists claim_calendar_invite on auth.users;
create trigger claim_calendar_invite after insert on auth.users
 for each row execute function duo_private.claim_calendar_invite();

-- Check the live account as well as the JWT subject on every calendar read/write.
-- Neither membership nor the slot is taken from user-controlled profile metadata.
create or replace function duo_private.verified_slot() returns text
language sql stable security definer set search_path = '' as $$
 select m.slot from duo_private.members as m
 join auth.users as u on u.id=m.account_id and lower(u.email)=m.email
 where u.id=(select auth.uid()) and u.email_confirmed_at is not null
   and u.deleted_at is null and m.activated_at is not null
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

do $$
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and
    not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='duo_books') then
  alter publication supabase_realtime add table public.duo_books;
 end if;
end $$;
commit;
