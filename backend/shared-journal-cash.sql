-- Install once after daily.sql and chat, as one atomic Supabase migration.
-- Never treat a private entry as shared or silently discard it.
lock table duo_private.journal_entries in access exclusive mode;
do $$
begin
 if exists(select 1 from duo_private.journal_entries where body<>'' or coins<>0) then
   raise exception 'Private entries exist. Stop and migrate them with their authors on-device first.';
 end if;
end $$;
revoke all on function public.duo_journal(text,date,text,bigint) from public,anon,authenticated,service_role;
revoke all on function duo_private.journal_day(text,date,text,bigint) from public,anon,authenticated,service_role;
alter table duo_private.journal_entries
 add column nonce text,
 add column sealed text,
 add column room text,
 add constraint encrypted_entries_only check (
   body='' and ((coins=0 and nonce is null and sealed is null and room is null)
   or (coins>0 and room is not null and nonce is not null and sealed is not null
     and char_length(sealed) between 23 and 64024
     and sealed ~ '^[A-Za-z0-9_-]+$' and nonce ~ '^[A-Za-z0-9_-]{16}$'))
 );

create function duo_private.shared_journal(p_author text,p_room text,p_day date,p_packet jsonb,p_rev bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 viewer text:=duo_private.verified_slot();
 uid uuid;
 today date:=(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date;
 d date:=coalesce(p_day,today);
 monday date:=d-(extract(isodow from d)::int-1);
 item duo_private.journal_entries%rowtype;
 marked jsonb;
 points int;
 clash boolean:=false;
 fingerprint text:=p_room;
begin
 if viewer is null or p_author is null or p_author not in ('a','b') or
    not exists(select 1 from public.duo_chat_room r where r.singleton and r.fingerprint=p_room) then
   raise exception 'Pair required' using errcode='42501';
 end if;
 select m.account_id into uid from duo_private.members m where m.slot=p_author and m.activated_at is not null;
 if uid is null or d>today or d<date '1900-01-01' then raise exception 'Invalid journal request';end if;
 if p_packet is not null then
   if p_author<>viewer or uid<>auth.uid() or p_day is distinct from today or p_rev is null or p_rev<0 then
     raise exception 'Author and current day required' using errcode='42501';
   end if;
   if p_packet='{"remove":true}'::jsonb then
     points:=0;
     fingerprint:=null;
   else
     if jsonb_typeof(p_packet)<>'object' or not (p_packet ?& array['nonce','sealed','reward'])
        or (p_packet - array['nonce','sealed','reward'])<>'{}'::jsonb
        or jsonb_typeof(p_packet->'sealed')<>'string' or jsonb_typeof(p_packet->'nonce')<>'string'
        or jsonb_typeof(p_packet->'reward')<>'number' then raise exception 'Invalid envelope';end if;
     points:=(p_packet->>'reward')::integer;
     if points not between 1 and 5 or
       char_length(p_packet->>'sealed') < ceil((16+greatest(1,(points-1)*200))*4.0/3) then
       raise exception 'Invalid journal tier';
     end if;
   end if;
   if p_rev=0 then
     insert into duo_private.journal_entries(owner_id,day,body,coins,rev,room,nonce,sealed)
       values(uid,d,'',points,1,fingerprint,p_packet->>'nonce',p_packet->>'sealed')
       on conflict(owner_id,day) do nothing;
   else
     update duo_private.journal_entries
        set coins=points,rev=rev+1,nonce=p_packet->>'nonce',sealed=p_packet->>'sealed',room=fingerprint
        where owner_id=uid and day=d and rev=p_rev and (room is null or room=p_room);
   end if;
   clash:=not found;
 end if;
 select * into item from duo_private.journal_entries where owner_id=uid and day=d;
 if item.room is not null and item.room<>p_room then raise exception 'Different room';end if;
 select coalesce(jsonb_agg(day order by day),'[]') into marked from duo_private.journal_entries
    where owner_id=uid and day between monday and monday+6 and room=p_room and coins>0;
 return jsonb_build_object('author',p_author,'day',d,'today',today,'rev',coalesce(item.rev,0),
     'nonce',item.nonce,'sealed',item.sealed,'reward',coalesce(item.coins,0),'marked',marked,
     'conflict',clash,'summary',duo_private.daily_state());
end $$;
revoke all on function duo_private.shared_journal(text,text,date,jsonb,bigint) from public,anon,authenticated,service_role;
grant execute on function duo_private.shared_journal(text,text,date,jsonb,bigint) to authenticated;
create function public.duo_shared_journal(p_author text,p_room text,p_day date default null,
 p_packet jsonb default null,p_rev bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
 select duo_private.shared_journal(p_author,p_room,p_day,p_packet,p_rev)
$$;
revoke all on function public.duo_shared_journal(text,text,date,jsonb,bigint) from public,anon,authenticated,service_role;
grant execute on function public.duo_shared_journal(text,text,date,jsonb,bigint) to authenticated;

-- Private VND accounts are independent of the coin wallet and the shared journal.
create table duo_private.cash_accounts (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 balance bigint not null default 0 check(balance between -999999999999999 and 999999999999999),
 rev bigint not null default 0 check(rev>=0)
);
create table duo_private.cash_entries (
 owner_id uuid not null references duo_private.cash_accounts(owner_id) on delete cascade,
 id uuid not null,
 day date not null,
 kind text not null check(kind in ('expense','income','balance')),
 amount bigint not null check(amount between 0 and 999999999999999 and (kind='balance' or amount>0)),
 category text not null check(category in ('food','transport','shopping','home','health','fun','other','income','balance')),
 included boolean not null default false,
 note text not null check(char_length(note)<=140),
 created_at timestamptz not null default clock_timestamp(),
 primary key(owner_id,id)
);
create index cash_day_idx on duo_private.cash_entries(owner_id,day,created_at desc);
alter table duo_private.cash_accounts enable row level security;
alter table duo_private.cash_entries enable row level security;
revoke all on duo_private.cash_accounts,duo_private.cash_entries from public,anon,authenticated,service_role;

create function duo_private.cash_day(p_slot text,p_day date,p_change jsonb,p_rev bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 viewer text:=duo_private.verified_slot();
 today date:=(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date;
 d date:=coalesce(p_day,today);
 acct duo_private.cash_accounts%rowtype;
 prev duo_private.cash_entries%rowtype;
 operation text:=p_change->>'action';
 target uuid:=(p_change->>'id')::uuid;
 k text:=p_change->>'kind';
 val bigint;
 cat text;
 memo text;
 covered boolean:=false;
 amount_after bigint;
 clash boolean:=false;
begin
 if viewer is null or uid is null or p_slot is distinct from viewer then
   raise exception 'Account required' using errcode='42501';
 end if;
 if d>today or d<date '1900-01-01' then raise exception 'Invalid date';end if;
 if p_change is not null then
   if p_day is null or p_rev is null or p_rev<0 or target is null or operation is null or
      operation not in ('create','edit','remove') then raise exception 'Invalid change';end if;
   insert into duo_private.cash_accounts(owner_id) values(uid) on conflict do nothing;
   select * into acct from duo_private.cash_accounts where owner_id=uid for update;
   if p_rev<>acct.rev then
     clash:=true;
   else
     amount_after:=acct.balance;
     if operation in ('edit','remove') then
       select * into prev from duo_private.cash_entries where owner_id=uid and id=target and day=d;
       if not found or prev.kind='balance' then raise exception 'No editable item';end if;
       covered:=prev.included;
       if not covered then
         amount_after:=amount_after+case when prev.kind='expense' then prev.amount else -prev.amount end;
       end if;
     end if;
     if operation='remove' then
       delete from duo_private.cash_entries where owner_id=uid and id=target;
     else
       if k is null or k not in ('expense','income','balance') or
          (k='balance' and (operation<>'create' or d<>today)) or
          (acct.rev=0 and k<>'balance') or
          (p_change->>'amount') is null or (p_change->>'amount') !~ '^[0-9]{1,15}$' then
         raise exception 'Invalid cash amount or type';
       end if;
       val:=(p_change->>'amount')::bigint;
       memo:=btrim(coalesce(p_change->>'note',''));
       cat:=case when k='expense' then p_change->>'category' else k end;
       if k='expense' and (cat is null or cat in ('income','balance')) then raise exception 'Invalid category'; end if;
       if operation='create' then
         -- A balance snapshot reconciles earlier entries. Editing those entries
         -- later should not silently alter a more recent manual balance.
         if k='balance' then
           update duo_private.cash_entries set included=true where owner_id=uid and kind<>'balance' and not included;
         else
           covered:=coalesce((p_change->>'included')::boolean,false);
         end if;
         insert into duo_private.cash_entries(owner_id,id,day,kind,amount,category,note,included)
           values(uid,target,d,k,val,cat,memo,covered);
       else
         update duo_private.cash_entries set kind=k,amount=val,category=cat,note=memo where owner_id=uid and id=target;
       end if;
       amount_after:=case when k='balance' then val when covered then amount_after when k='expense' then amount_after-val else amount_after+val end;
     end if;
     update duo_private.cash_accounts set balance=amount_after,rev=rev+1 where owner_id=uid;
   end if;
 end if;
 -- The summary and day rows come from one snapshot. Never accept an owner ID as input.
 return (
   select jsonb_build_object('day',d,'today',today,'balance',a.balance,'rev',coalesce(a.rev,0),
     'conflict',clash,'rows',coalesce((
       select jsonb_agg(jsonb_build_object('id',e.id,'kind',e.kind,'amount',e.amount,
            'included',e.included,'category',e.category,'note',e.note,'time',to_char(e.created_at at time zone 'Asia/Ho_Chi_Minh','HH24:MI'))
            order by e.created_at desc,e.id)
         from duo_private.cash_entries e where e.owner_id=uid and e.day=d
     ),'[]'::jsonb))
   from (select 1) base left join duo_private.cash_accounts a on a.owner_id=uid
 );
end $$;
revoke all on function duo_private.cash_day(text,date,jsonb,bigint) from public,anon,authenticated,service_role;
grant execute on function duo_private.cash_day(text,date,jsonb,bigint) to authenticated;
create function public.duo_cash_day(p_slot text,p_day date default null,p_change jsonb default null,p_rev bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
 select duo_private.cash_day(p_slot,p_day,p_change,p_rev)
$$;
revoke all on function public.duo_cash_day(text,date,jsonb,bigint) from public,anon,authenticated,service_role;
grant execute on function public.duo_cash_day(text,date,jsonb,bigint) to authenticated;
