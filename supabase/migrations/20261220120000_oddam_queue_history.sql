create table account_moderation.oddam_queue (
 seq bigint generated always as identity primary key,
 listing text not null references public.items(id) on delete cascade,
 person uuid not null references auth.users(id) on delete cascade,
 unique(listing,person)
);
create index oddam_order on account_moderation.oddam_queue(listing,seq);
alter table account_moderation.oddam_queue enable row level security;
revoke all on account_moderation.oddam_queue from public,anon,authenticated;
alter table account_moderation.bookings add column completed_at timestamptz;
create or replace function account_moderation.close_booking() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from account_moderation.oddam_queue where listing=new.id;
 update account_moderation.bookings set phase='closed' where listing=new.id and phase<>'closed';
 return new;
end $$;

-- Caller holds the item row lock. Recheck eligibility at promotion time.
create function account_moderation.promote_oddam(post public.items,c jsonb)
returns void language plpgsql set search_path='' as $$
declare q record;
begin
 if c->>'bookingOn' <> '1' or exists(select from account_moderation.bookings
    where listing=post.id and phase in ('waiting','accepted')) then return; end if;
 for q in select seq,person from account_moderation.oddam_queue where listing=post.id order by seq loop
   if not pg_try_advisory_xact_lock(hashtextextended('booking:'||q.person::text,0)) then
     raise exception 'stale_booking';
   end if;
   delete from account_moderation.oddam_queue where seq=q.seq;
   continue when q.person=post.user_id or account_private.blocked(q.person)
     or account_moderation.restricted_until(q.person) is not null
     or not exists(select from auth.users where id=q.person and deleted_at is null and is_anonymous is not true)
     or exists(select from account_moderation.misses where person=q.person and until_at>now())
     or (select count(*) from account_moderation.bookings r join public.items i on i.id=r.listing
          where r.receiver=q.person and r.phase in ('waiting','accepted') and i.status='active'
          and (i.expires_at is null or i.expires_at>now()) and (r.deadline>now() or c->>'bookingAuto'='0'))
          >=(c->>'bookingLimit')::int;
   insert into account_moderation.bookings(listing,giver,receiver,phase,deadline)
    values(post.id,post.user_id,q.person,'waiting',least(post.expires_at,now()+make_interval(hours=>(c->>'bookingReply')::int)));
   return;
 end loop;
end $$;
revoke all on function account_moderation.promote_oddam from public,anon,authenticated;

CREATE OR REPLACE FUNCTION account_moderation.booking(target text, op text, ticket uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); c jsonb; post public.items; b account_moderation.bookings; late_id uuid;
 limited timestamptz; owner boolean; count_active int;
begin
 if me is null or not exists(select from auth.users where id=me and deleted_at is null and is_anonymous is not true)
 then raise insufficient_privilege;end if;
 select listing_settings.with_rules(settings) into c from listing_settings.config where singleton;
 select * into post from public.items where id=target and type='oddam' and user_id is not null and status='active'
 and (expires_at is null or expires_at>now()) and public.listing_visible(id) and not account_private.blocked(user_id) for update;
 if not found then raise exception 'unavailable';end if;
 owner:=post.user_id=me;
 if op<>'read' and op not in ('cancel','leave') and account_moderation.restricted_until(me) is not null then raise exception 'restricted';end if;
 if c->>'bookingAuto'='1' then
  update account_moderation.bookings set phase=case when phase='accepted' then 'late' else 'closed' end
  where listing=target and phase in ('waiting','accepted') and deadline<=now();
 end if;
 if op='leave' then
   delete from account_moderation.oddam_queue where listing=target and person=me;
   op:='read';
 end if;
 if op in ('read','reserve','join') then perform account_moderation.promote_oddam(post,c); end if;
 select * into b from account_moderation.bookings where listing=target and phase in ('waiting','accepted');
 if op='join' then
   if owner or c->>'bookingOn'<>'1' or b.id is null or b.receiver=me or account_private.blocked(me)
     then raise exception 'unavailable'; end if;
   if exists(select from account_moderation.misses where person=me and until_at>now()) then raise exception 'cooldown'; end if;
   insert into account_moderation.oddam_queue(listing,person) values(target,me) on conflict do nothing;
 elsif op='reserve' then
  if owner or c->>'bookingOn'<>'1' or b.id is not null then raise exception 'unavailable';end if;
  perform pg_advisory_xact_lock(hashtextextended('booking:'||me::text,0));
  select until_at into limited from account_moderation.misses where person=me;
  if limited>now() then raise exception 'cooldown';end if;
  select count(*) into count_active from account_moderation.bookings r join public.items i on i.id=r.listing
   where r.receiver=me and r.phase in ('waiting','accepted') and i.status='active' and (i.expires_at is null or i.expires_at>now())
   and (r.deadline>now() or c->>'bookingAuto'='0');
  if count_active>=(c->>'bookingLimit')::int then raise exception 'booking_limit';end if;
  insert into account_moderation.bookings(listing,giver,receiver,phase,deadline)
  values(target,post.user_id,me,'waiting',least(post.expires_at,now()+make_interval(hours=>(c->>'bookingReply')::int)));
 elsif op='dismiss' and owner then
  update account_moderation.bookings set phase='closed' where id=ticket and listing=target and giver=me and phase='late';
 elsif op='miss' then
  if not owner then raise insufficient_privilege;end if;
  update account_moderation.bookings set phase='closed' where id=ticket and listing=target and giver=me and phase in ('late','accepted') and deadline<=now() returning * into b;
  if not found then raise exception 'stale_booking';end if;
  perform pg_advisory_xact_lock(hashtextextended('booking:'||b.receiver::text,0));
  insert into account_moderation.misses(person,strikes) values(b.receiver,1)
  on conflict(person) do update set strikes=account_moderation.misses.strikes+1;
  update account_moderation.misses set strikes=0,until_at=now()+make_interval(days=>(c->>'missDays')::int)
  where person=b.receiver and strikes>=(c->>'missLimit')::int;
 elsif op is distinct from 'read' then
  if b.id is null or b.id is distinct from ticket or me not in (b.giver,b.receiver) then raise exception 'stale_booking';end if;
  if op='accept' and owner and b.phase='waiting' then
   update account_moderation.bookings set phase='accepted',deadline=least(post.expires_at,now()+make_interval(hours=>(c->>'bookingHours')::int)) where id=b.id;
  elsif op='cancel' then
   update account_moderation.bookings set phase='closed' where id=b.id;
   perform account_moderation.promote_oddam(post,c);
  elsif op='done' and owner and b.phase='accepted' then
   update account_moderation.bookings set phase='closed',completed_at=now() where id=b.id;
   update public.items set status='taken' where id=target;
   return '{"phase":"done"}';
  else raise insufficient_privilege;end if;
 end if;
 select * into b from account_moderation.bookings where listing=target and phase in ('waiting','accepted');
 if owner then select id into late_id from account_moderation.bookings where listing=target and giver=me and phase in ('late','accepted') and deadline<=now() order by deadline desc limit 1;end if;
 select until_at into limited from account_moderation.misses where person=me and until_at>now();
 return jsonb_build_object('phase',coalesce(b.phase,'free'),'mine',me=b.receiver,'owner',owner,
 'position',(select count(*) from account_moderation.oddam_queue where listing=target and seq<=
   (select seq from account_moderation.oddam_queue where listing=target and person=me)),
 'queued',(select count(*) from account_moderation.oddam_queue where listing=target),
 'deadline',b.deadline,'limited',limited,'ticket',case when me in (b.giver,b.receiver) then b.id end,'late',late_id,'lateAt',(select deadline from account_moderation.bookings where id=late_id));
end $function$
;
create function public.oddam_history() returns table(title text, given boolean, completed timestamptz)
language sql stable security definer set search_path='' as $$
 select i.title::text,b.giver=auth.uid(),b.completed_at
 from account_moderation.bookings b join public.items i on i.id=b.listing
 where auth.uid() in (b.giver,b.receiver) and b.completed_at is not null
 order by b.completed_at desc,b.id limit 50
$$;
revoke all on function public.oddam_history() from public,anon;
grant execute on function public.oddam_history() to authenticated;

