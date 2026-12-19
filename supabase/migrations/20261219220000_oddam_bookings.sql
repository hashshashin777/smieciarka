create or replace function listing_settings.with_rules(values_in jsonb) returns jsonb language sql immutable set search_path='' as $$ select '{"maxExtensions":3,"restoreDays":7,"photoCount":5,"photoMB":5,"titleLimit":80,"descriptionLimit":1000,"postGapSeconds":60,"streetPhoto":1,"giveawayPhoto":1,"confirmAfterHours":4,"confirmMeters":200,"confirmValidHours":2,"voteAgeHours":24,"guestVotes":0,"hideUnconfirmed":0,"highlightConfirmed":1,"searchKm":5,"duplicateMeters":50,"duplicateHours":6,"privacyMeters":300,"publishKm":10,"clusterPins":1,"showDistance":1,"warnLimit":3,"hideReports":3,"firstHours":24,"repeatDays":7,"firstReview":0,"spamFilter":1,"listingLinks":1,"guestLinks":1,"wordFilter":1,"bookingOn":1,"bookingHours":24,"bookingLimit":3,"bookingReply":12,"bookingAuto":1,"missLimit":3,"missDays":7}'::jsonb||values_in $$;
revoke all on function listing_settings.with_rules(jsonb) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.listing_settings_read()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('revision',revision,'settings',listing_settings.with_rules(settings),'platforms',platforms,
 'editable',exists(select 1 from listing_settings.editors where user_id=auth.uid()))
 from listing_settings.config where singleton
$function$
;
CREATE OR REPLACE FUNCTION public.listing_settings_save(expected_revision integer, proposed jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare next_revision integer;
begin
 if not exists(select 1 from listing_settings.editors where user_id=auth.uid()) then
  raise insufficient_privilege using message='Settings editor required';
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=21 and not proposed ?| array['maxExtensions','restoreDays','photoCount','photoMB','titleLimit','descriptionLimit','postGapSeconds','streetPhoto','giveawayPhoto','confirmAfterHours','confirmMeters','confirmValidHours','voteAgeHours','guestVotes','hideUnconfirmed','highlightConfirmed','searchKm','duplicateMeters','duplicateHours','privacyMeters','publishKm','clusterPins','showDistance','warnLimit','hideReports','firstHours','repeatDays','firstReview','spamFilter','listingLinks','guestLinks','wordFilter','bookingOn','bookingHours','bookingLimit','bookingReply','bookingAuto','missLimit','missDays'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=30 and not proposed ?| array['confirmAfterHours','confirmMeters','confirmValidHours','voteAgeHours','guestVotes','hideUnconfirmed','highlightConfirmed'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=37 and not proposed ?| array['searchKm'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=44 and not proposed ?| array['warnLimit'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=53 and not proposed ?| array['bookingOn'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if jsonb_typeof(proposed) is distinct from 'object' or
 (select count(*) from jsonb_object_keys(proposed)) <> 60
 or exists(select from (values ('autoExpireHours',1,72),
('autoExpireOddamDays',1,60),
('extensionHours',1,24),
('boardDays',1,60),
('reminderHours',1,72),
('expiringWindowHours',1,168),
('guestDaily',1,50),
('accountDaily',1,100),
('guestActive',1,50),
('accountActive',1,200),
('voteThreshold',2,10),
('reportDaily',1,100),
('radiusKm',1,100),
('markers',10,100),
('messageLength',10,1000),
('messagesMinute',1,60),
('quietStart',0,23),
('quietEnd',0,23),
('alertMinutes',1,180),
('bannerIntervalSeconds',5,60),
('adPauseSeconds',0,120),
('maxExtensions',0,10),
('restoreDays',1,90),
('photoCount',1,15),
('photoMB',1,5),
('titleLimit',30,150),
('descriptionLimit',100,5000),
('postGapSeconds',0,600),
('streetPhoto',0,1),
('giveawayPhoto',0,1),
('confirmAfterHours',1,24),
('confirmMeters',50,1000),
('confirmValidHours',1,12),
('voteAgeHours',0,168),
('guestVotes',0,1),
('hideUnconfirmed',0,1),
('highlightConfirmed',0,1),
('searchKm',1,50),
('duplicateMeters',10,500),
('duplicateHours',1,48),
('privacyMeters',100,2000),
('publishKm',1,100),
('clusterPins',0,1),
('showDistance',0,1),
('warnLimit',1,10),
('hideReports',2,20),
('firstHours',1,168),
('repeatDays',1,90),
('firstReview',0,1),
('spamFilter',0,1),
('listingLinks',0,1),
('guestLinks',0,1),
('wordFilter',0,1),
('bookingOn',0,1),
('bookingHours',1,168),
('bookingLimit',1,20),
('bookingReply',1,72),
('bookingAuto',0,1),
('missLimit',1,10),
('missDays',1,90)) as bounds(k,lo,hi)
 where jsonb_typeof(proposed->k) is distinct from 'number' or (proposed->>k) !~ '^[0-9]+$' or (proposed->>k)::int not between lo and hi)
 then raise invalid_parameter_value using message='Invalid settings'; end if;
 update listing_settings.config set settings=proposed,revision=revision+1
 where singleton and revision=expected_revision returning revision into next_revision;
 if not found then raise exception 'Revision conflict' using errcode='40001'; end if;
 return public.listing_settings_read();
end $function$
;

create table account_moderation.bookings(
 id uuid primary key default gen_random_uuid(), listing text not null references public.items(id) on delete cascade,
 giver uuid not null references auth.users on delete cascade, receiver uuid not null references auth.users on delete cascade,
 phase text not null check(phase in ('waiting','accepted','late','closed')),
 deadline timestamptz not null, check(giver<>receiver)
);
create unique index booking_slot on account_moderation.bookings(listing) where phase in ('waiting','accepted');
create index booking_receiver on account_moderation.bookings(receiver,phase);
create table account_moderation.misses(person uuid primary key references auth.users on delete cascade,
 strikes int not null default 0, until_at timestamptz);
alter table account_moderation.bookings enable row level security;
alter table account_moderation.misses enable row level security;
revoke all on account_moderation.bookings,account_moderation.misses from public,anon,authenticated;

create function account_moderation.booking(target text, op text, ticket uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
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
 if op<>'read' and op<>'cancel' and account_moderation.restricted_until(me) is not null then raise exception 'restricted';end if;
 if c->>'bookingAuto'='1' then
  update account_moderation.bookings set phase=case when phase='accepted' then 'late' else 'closed' end
  where listing=target and phase in ('waiting','accepted') and deadline<=now();
 end if;
 select * into b from account_moderation.bookings where listing=target and phase in ('waiting','accepted');
 if op='reserve' then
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
  elsif op='done' and owner and b.phase='accepted' then
   update account_moderation.bookings set phase='closed' where id=b.id;
   update public.items set status='taken' where id=target;
   return '{"phase":"done"}';
  else raise insufficient_privilege;end if;
 end if;
 select * into b from account_moderation.bookings where listing=target and phase in ('waiting','accepted');
 if owner then select id into late_id from account_moderation.bookings where listing=target and giver=me and phase in ('late','accepted') and deadline<=now() order by deadline desc limit 1;end if;
 select until_at into limited from account_moderation.misses where person=me and until_at>now();
 return jsonb_build_object('phase',coalesce(b.phase,'free'),'mine',me=b.receiver,'owner',owner,
 'deadline',b.deadline,'limited',limited,'ticket',case when me in (b.giver,b.receiver) then b.id end,'late',late_id,'lateAt',(select deadline from account_moderation.bookings where id=late_id));
end $$;
revoke all on function account_moderation.booking from public,anon;
grant execute on function account_moderation.booking to authenticated;
create function public.oddam_booking(target text,op text default 'read',ticket uuid default null)
returns jsonb language sql security invoker set search_path='' as $$select account_moderation.booking($1,$2,$3)$$;
revoke all on function public.oddam_booking from public,anon;
grant execute on function public.oddam_booking to authenticated;
create function account_moderation.close_booking() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update account_moderation.bookings set phase='closed' where listing=new.id and phase<>'closed';
 return new;
end $$;
revoke all on function account_moderation.close_booking from public,anon,authenticated;
create trigger close_booking after update on public.items for each row
when(new.status<>'active' or new.type<>'oddam' or new.user_id is distinct from old.user_id)
execute function account_moderation.close_booking();
