-- Apply once after shared-journal-cash.sql. The encrypted entry is also
-- the receipt. Existing entries cost zero and their ciphertext is untouched.
alter table duo_private.journal_entries add column makeup_cost bigint not null default 0
  check (makeup_cost=0 or (makeup_cost>0 and makeup_cost%5=0 and coins>0));
create unique index journal_makeup_price on duo_private.journal_entries(owner_id,makeup_cost)
  where makeup_cost>0;

-- coins is the authenticated text's length tier. Only on-time entries earn it.
-- total remains the net amount to add to the work/study/focus balance.
create or replace function duo_private.daily_state() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 member text:=duo_private.verified_slot();
 uid uuid:=auth.uid();
 stamp timestamptz:=clock_timestamp();
 today date:=(stamp at time zone 'Asia/Ho_Chi_Minh')::date;
 server_ms bigint:=(extract(epoch from stamp)*1000)::bigint;
 clocks jsonb;
begin
 if member is null or uid is null then raise exception 'Membership required' using errcode='42501';end if;
 select coalesce(jsonb_object_agg(slot,until_ms),'{}') into clocks
   from public.duo_focus_status where until_ms>server_ms;
 return (
   select jsonb_build_object('today',today,'server',server_ms,'clocks',clocks,
     'entries',entries,'reward',reward,'earned',earned,'spent',spent,'total',earned-spent,
     'makeups',makeups,'nextCost',5*(makeups+1))
   from (
     select count(*) filter(where coins>0) as entries,
       coalesce(max(coins) filter(where day=today and makeup_cost=0),0) as reward,
       coalesce(sum(coins) filter(where makeup_cost=0),0) as earned,
       coalesce(sum(makeup_cost),0) as spent,
       count(*) filter(where makeup_cost>0) as makeups
     from duo_private.journal_entries where owner_id=uid
   ) stats
 );
end $$;
revoke all on function duo_private.daily_state() from public,anon,authenticated,service_role;
grant execute on function duo_private.daily_state() to authenticated;

create or replace function duo_private.shared_journal(p_author text,p_room text,p_day date,p_packet jsonb,p_rev bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 viewer text:=duo_private.verified_slot();
 uid uuid;
 today date;
 d date;
 monday date;
 item duo_private.journal_entries%rowtype;
 marked jsonb;
 points int;
 clash boolean:=false;
 fingerprint text:=p_room;
 late boolean;
 charge bigint:=0;
 available bigint;
 quote jsonb;
 blocked text;
 summary jsonb;
begin
 if viewer is null or p_author is null or p_author not in ('a','b') or
    not exists(select 1 from public.duo_chat_room r where r.singleton and r.fingerprint=p_room) then
   raise exception 'Pair required' using errcode='42501';
 end if;
 select m.account_id into uid from duo_private.members m where m.slot=p_author and m.activated_at is not null;
 if uid is null then raise exception 'Invalid journal request';end if;

 if p_packet is not null then
   if p_author<>viewer or uid is distinct from auth.uid() or p_day is null or p_rev is null or p_rev<0 then
     raise exception 'Author required' using errcode='42501';
   end if;
   -- Serialize purchases on different dates as well as changes to today's reward.
   perform 1 from duo_private.focus_wallets where slot=viewer for update;
   if not found then raise exception 'Wallet required';end if;
 end if;
 today:=(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date;
 d:=coalesce(p_day,today);
 if d>today or d<date '1900-01-01' then raise exception 'Invalid journal day';end if;
 monday:=d-(extract(isodow from d)::int-1);
 late:=d<today;
 select * into item from duo_private.journal_entries where owner_id=uid and day=d;
 if item.room is not null and item.room<>p_room then raise exception 'Different room';end if;

 if p_packet is not null then
   -- Yesterday's autosave must never become a paid operation at midnight.
   if late is distinct from (p_packet ? 'cost') then raise exception 'Wrong payment mode';end if;
   if not late and p_packet='{"remove":true}'::jsonb then
     points:=0;
     fingerprint:=null;
   else
     if jsonb_typeof(p_packet)<>'object' or not (p_packet ?& array['nonce','sealed','reward'])
        or (p_packet - array['nonce','sealed','reward','cost'])<>'{}'::jsonb
        or jsonb_typeof(p_packet->'sealed')<>'string' or jsonb_typeof(p_packet->'nonce')<>'string'
        or jsonb_typeof(p_packet->'reward')<>'number'
        or (late and jsonb_typeof(p_packet->'cost') is distinct from 'number') then
       raise exception 'Invalid envelope';
     end if;
     points:=(p_packet->>'reward')::integer;
     if points not between 1 and 5 or
       char_length(p_packet->>'sealed') < ceil((16+greatest(1,(points-1)*200))*4.0/3) then
       raise exception 'Invalid journal tier';
     end if;
   end if;
   -- If a response was lost, return the existing ciphertext for comparison.
   clash:=p_rev<>coalesce(item.rev,0) or (late and coalesce(item.coins,0)>0);
 end if;

 if late and viewer=p_author and coalesce(item.coins,0)=0 then
   -- The server provides both the exact current hourly earnings and the
   -- official next price. A client quote can only confirm it, never set it.
   available:=((duo_private.focus_action('sync',null,null)->>'total')::bigint / 3600000);
   summary:=duo_private.daily_state();
   available:=greatest(0,available+(summary->>'total')::bigint);
   charge:=(summary->>'nextCost')::bigint;
   quote:=jsonb_build_object('cost',charge,'available',available);
   if p_packet is not null and not clash then
     if (p_packet->>'cost')::numeric<>charge then blocked:='price';
     elsif available<charge then blocked:='funds';
     end if;
   end if;
 end if;

 if p_packet is not null and not clash and blocked is null then
   if p_rev=0 then
     insert into duo_private.journal_entries(owner_id,day,body,coins,rev,room,nonce,sealed,makeup_cost)
     values(uid,d,'',points,1,fingerprint,p_packet->>'nonce',p_packet->>'sealed',charge)
     returning * into item;
   else
     update duo_private.journal_entries
       set coins=points,rev=rev+1,nonce=p_packet->>'nonce',sealed=p_packet->>'sealed',
           room=fingerprint,makeup_cost=charge
       where owner_id=uid and day=d and rev=p_rev and makeup_cost=0 and (not late or coins=0)
       returning * into strict item;
   end if;
   quote:=null;
   summary:=null;
 end if;
 select coalesce(jsonb_agg(day order by day),'[]') into marked from duo_private.journal_entries
   where owner_id=uid and day between monday and monday+6 and room=p_room and coins>0;
 return jsonb_build_object('author',p_author,'day',d,'today',today,'rev',coalesce(item.rev,0),
     'nonce',item.nonce,'sealed',item.sealed,'reward',coalesce(item.coins,0),'marked',marked,
     'conflict',clash,'summary',coalesce(summary,duo_private.daily_state()),
     'quote',quote,'blocked',blocked,'late',coalesce(item.makeup_cost>0,false),
     'cost',case when viewer=p_author then coalesce(item.makeup_cost,0) else null end);
end $$;
revoke all on function duo_private.shared_journal(text,text,date,jsonb,bigint) from public,anon,authenticated,service_role;
grant execute on function duo_private.shared_journal(text,text,date,jsonb,bigint) to authenticated;
