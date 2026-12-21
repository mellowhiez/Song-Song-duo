-- Apply once, after supabase.sql. One outstanding code per activated member.
-- The client generates its code locally. Only its SHA-256 digest reaches this table.
create table duo_private.recovery_codes (
 account_id uuid primary key references duo_private.members(account_id) on delete cascade,
 digest text not null check (digest ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null
);
alter table duo_private.recovery_codes enable row level security;
revoke all on duo_private.recovery_codes from public, anon, authenticated, service_role;

-- Called by a member with an active session. Never accept a target ID from the browser.
create function duo_private.set_my_recovery(p_digest text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
 member_id uuid := auth.uid();
begin
 if member_id is null or duo_private.verified_slot() is null or
    (p_digest is not null and p_digest !~ '^[a-f0-9]{64}$') then return false; end if;
 if not exists (
   select 1 from auth.sessions s where s.user_id = member_id
    and s.id::text = (auth.jwt()->>'session_id')
    and (s.not_after is null or s.not_after > now())
 ) then return false; end if;
 if p_digest is null then
   delete from duo_private.recovery_codes where account_id=member_id;
 else
   insert into duo_private.recovery_codes(account_id,digest,expires_at)
   values (member_id,p_digest,now()+interval '90 days')
   on conflict(account_id) do update set digest=excluded.digest,expires_at=excluded.expires_at;
 end if;
 return true;
end;
$$;
revoke all on function duo_private.set_my_recovery(text) from public, anon, authenticated, service_role;
grant execute on function duo_private.set_my_recovery(text) to authenticated;
create function public.duo_set_my_recovery(p_digest text) returns boolean
language sql security invoker set search_path = '' as $$
 select duo_private.set_my_recovery(p_digest)
$$;
revoke all on function public.duo_set_my_recovery(text) from public, anon, authenticated, service_role;
grant execute on function public.duo_set_my_recovery(text) to authenticated;

-- Emergency issuance in the owner's SQL editor only, never through the Data API.
create function duo_private.issue_reset(p_slot text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
 code uuid := gen_random_uuid();
begin
 insert into duo_private.recovery_codes(account_id,digest,expires_at)
 select m.account_id,encode(sha256(convert_to(replace(code::text,'-',''),'UTF8')),'hex'),now()+interval '15 minutes'
 from duo_private.members m join auth.users u on u.id=m.account_id and lower(u.email)=m.email
 where m.slot=p_slot and m.activated_at is not null and u.deleted_at is null
   and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())
 on conflict(account_id) do update set digest=excluded.digest,expires_at=excluded.expires_at;
 if not found then raise exception 'No active member'; end if;
 return code;
end;
$$;
revoke all on function duo_private.issue_reset(text) from public, anon, authenticated, service_role;

-- Match the exact member and atomically spend the code before calling the Auth admin API.
create function duo_private.take_recovery(p_email text,p_digest text) returns uuid
language sql security definer set search_path = '' as $$
 delete from duo_private.recovery_codes c
 using duo_private.members m, auth.users u
 where m.account_id=c.account_id and u.id=m.account_id and lower(u.email)=m.email
   and m.email=lower(btrim(p_email)) and m.activated_at is not null and u.deleted_at is null
   and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now())
   and c.digest=p_digest and c.expires_at>now()
 returning c.account_id
$$;
revoke all on function duo_private.take_recovery(text,text) from public, anon, authenticated, service_role;
grant execute on function duo_private.take_recovery(text,text) to service_role;
create function public.duo_take_recovery(p_email text,p_digest text) returns uuid
language sql security invoker set search_path = '' as $$
 select duo_private.take_recovery(p_email,p_digest)
$$;
revoke all on function public.duo_take_recovery(text,text) from public, anon, authenticated, service_role;
grant execute on function public.duo_take_recovery(text,text) to service_role;

-- Also invalidate any backup after an ordinary password or email change.
create function duo_private.invalidate_recovery() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 delete from duo_private.recovery_codes where account_id=new.id;
 return new;
end;
$$;
revoke all on function duo_private.invalidate_recovery() from public, anon, authenticated, service_role;
create trigger invalidate_duo_recovery after update of encrypted_password,email on auth.users
 for each row when (old.encrypted_password is distinct from new.encrypted_password or old.email is distinct from new.email)
 execute function duo_private.invalidate_recovery();
