-- Run once after shared-journal-cash.sql and the creation of duo_chat_room.
-- No book is shared or converted by deploying this migration.
-- Both old functions must be disabled, including the security-definer entry point.
revoke all on function public.duo_cash_day(text,date,jsonb,bigint) from public,anon,authenticated,service_role;
revoke all on function duo_private.cash_day(text,date,jsonb,bigint) from public,anon,authenticated,service_role;

create table duo_private.cash_books (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 room text not null check(length(room)=43),
 shared boolean not null default false,
 rev bigint not null check(rev>0),
 head jsonb not null
);
create table duo_private.cash_pages (
 owner_id uuid not null references duo_private.cash_books(owner_id) on delete cascade,
 day date not null,
 rev bigint not null check(rev>0),
 packet jsonb not null,
 primary key(owner_id,day)
);
alter table duo_private.cash_books enable row level security;
alter table duo_private.cash_pages enable row level security;
revoke all on duo_private.cash_books,duo_private.cash_pages from public,anon,authenticated,service_role;

-- Only strictly shaped, size-bounded envelopes enter the new tables.
create function duo_private.cash_packet_ok(p jsonb, max_size integer) returns boolean
language sql immutable security invoker set search_path='' as $$
 select coalesce(jsonb_typeof(p)='object' and (p-'nonce'-'sealed')='{}'::jsonb
   and jsonb_typeof(p->'nonce')='string' and p->>'nonce' ~ '^[A-Za-z0-9_-]{16}$'
   and jsonb_typeof(p->'sealed')='string' and length(p->>'sealed') between 24 and max_size
   and p->>'sealed' ~ '^[A-Za-z0-9_-]+$',false)
$$;
revoke all on function duo_private.cash_packet_ok(jsonb,integer) from public,anon,authenticated,service_role;

create function duo_private.cash_book(p_owner text,p_room text,p_day date,p_action text,p_rev bigint,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 viewer text:=duo_private.verified_slot();
 uid uuid;
 mine boolean;
 today date:=(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date;
 d date:=coalesce(p_day,today);
 book duo_private.cash_books%rowtype;
 old_book duo_private.cash_accounts%rowtype;
 old_pages jsonb;
 current_rev bigint;
 clash boolean:=false;
 next_share boolean;
begin
 if viewer is null or p_owner is null or p_owner not in ('a','b') or
    not exists(select 1 from public.duo_chat_room r where r.singleton and r.fingerprint=p_room) then
   raise exception 'Pair required' using errcode='42501';
 end if;
 select m.account_id into uid from duo_private.members m
 join auth.users u on u.id=m.account_id and lower(u.email)=m.email
 where m.slot=p_owner and m.activated_at is not null and u.deleted_at is null and u.email_confirmed_at is not null;
 mine:=viewer=p_owner and uid=auth.uid();
 if uid is null or p_action is null or p_action not in ('read','legacy','import','save','share')
    or (p_action<>'read' and mine is not true)
    or (p_action in ('read','legacy') and (p_data is not null or p_rev is not null)) then
   raise exception 'Owner required' using errcode='42501';
 end if;
 if d>today or d<date '1900-01-01' then raise exception 'Invalid date';end if;
 -- Serialize first writes as well as updates. Readers see one head and page.
 if p_action not in ('read','legacy') then
   perform 1 from duo_private.members where account_id=uid for update;
 end if;
 select * into book from duo_private.cash_books where owner_id=uid for share;
 if not mine and book.shared is not true then
   return jsonb_build_object('owner',p_owner,'locked',true);
 end if;
 if book.room is not null and book.room<>p_room then raise exception 'Wrong room';end if;
 if book.owner_id is null then
   select * into old_book from duo_private.cash_accounts where owner_id=uid for share;
 end if;
 current_rev:=coalesce(book.rev,old_book.rev,0);
 if p_action='legacy' then
   if old_book.owner_id is null then raise exception 'No legacy book'; end if;
   -- Only the authenticated owner receives their own rows to encrypt in the browser.
   select coalesce(jsonb_object_agg(day,items),'{}'::jsonb) into old_pages from (
     select day,jsonb_agg(jsonb_build_object('id',id,'kind',kind,'amount',amount,
       'category',category,'included',included,'note',note,'time',to_char(created_at at time zone 'Asia/Ho_Chi_Minh','HH24:MI'))
       order by created_at desc,id) items from duo_private.cash_entries where owner_id=uid group by day
   ) x;
   return jsonb_build_object('owner',p_owner,'rev',current_rev,'balance',old_book.balance,'pages',old_pages);
 end if;
 if p_action<>'read' then
   if p_rev is null or p_rev<0 or p_day is null or jsonb_typeof(p_data) is distinct from 'object'
      or not duo_private.cash_packet_ok(p_data->'head',1024) then raise exception 'Invalid encrypted book';end if;
   if p_rev<>current_rev then
     clash:=true;
   else
     next_share:=coalesce(book.shared,false);
     if p_action='import' then
       if old_book.owner_id is null or (p_data-'head'-'pages')<>'{}'::jsonb
         or jsonb_typeof(p_data->'pages') is distinct from 'object'
         or exists(select from jsonb_each(p_data->'pages') x where not duo_private.cash_packet_ok(x.value,2000000))
         or (select coalesce(jsonb_agg(distinct day::text order by day::text),'[]'::jsonb)
             from duo_private.cash_entries where owner_id=uid)
            is distinct from (select coalesce(jsonb_agg(k order by k),'[]'::jsonb)
                              from jsonb_object_keys(p_data->'pages') k)
       then raise exception 'Incomplete migration';end if;
     elsif old_book.owner_id is not null then
       raise exception 'Convert this book before editing';
     elsif p_action='share' then
       if book.owner_id is null or (p_data-'head'-'shared')<>'{}'::jsonb
         or jsonb_typeof(p_data->'shared') is distinct from 'boolean' then raise exception 'Invalid share';end if;
       next_share:=(p_data->>'shared')::boolean;
     elsif (p_data-'head'-'page')<>'{}'::jsonb or not duo_private.cash_packet_ok(p_data->'page',2000000) then
       raise exception 'Invalid encrypted page';
     end if;
     insert into duo_private.cash_books as c(owner_id,room,rev,shared,head)
       values(uid,p_room,current_rev+1,next_share,p_data->'head')
       on conflict(owner_id) do update set rev=excluded.rev,shared=excluded.shared,head=excluded.head
       returning * into book;
     if p_action='save' then
       insert into duo_private.cash_pages(owner_id,day,rev,packet) values(uid,d,book.rev,p_data->'page')
         on conflict(owner_id,day) do update set rev=excluded.rev,packet=excluded.packet;
     elsif p_action='import' then
       insert into duo_private.cash_pages(owner_id,day,rev,packet)
         select uid,x.key::date,book.rev,x.value from jsonb_each(p_data->'pages') x;
       -- Owner-confirmed conversion commits all encrypted dates or rolls back in full.
       delete from duo_private.cash_accounts where owner_id=uid and rev=current_rev;
       if not found then raise exception 'Old book changed';end if;
     end if;
   end if;
 end if;
 return jsonb_build_object('owner',p_owner,'day',d,'today',today,'conflict',clash,
   'legacy',book.owner_id is null and old_book.owner_id is not null,
   'rev',coalesce(book.rev,current_rev),'shared',coalesce(book.shared,false),'head',book.head,
   'page',(select jsonb_build_object('rev',rev,'packet',packet) from duo_private.cash_pages where owner_id=uid and day=d));
end $$;
revoke all on function duo_private.cash_book(text,text,date,text,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function duo_private.cash_book(text,text,date,text,bigint,jsonb) to authenticated;
create function public.duo_cash_book(p_owner text,p_room text,p_day date default null,p_action text default 'read',
  p_rev bigint default null,p_data jsonb default null)
returns jsonb language sql security invoker set search_path='' as $$
 select duo_private.cash_book(p_owner,p_room,p_day,p_action,p_rev,p_data)
$$;
revoke all on function public.duo_cash_book(text,text,date,text,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.duo_cash_book(text,text,date,text,bigint,jsonb) to authenticated;
