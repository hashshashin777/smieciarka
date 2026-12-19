create or replace function listing_settings.with_rules(values_in jsonb) returns jsonb language sql immutable set search_path='' as $$ select '{"maxExtensions":3,"restoreDays":7,"photoCount":5,"photoMB":5,"titleLimit":80,"descriptionLimit":1000,"postGapSeconds":60,"streetPhoto":1,"giveawayPhoto":1,"confirmAfterHours":4,"confirmMeters":200,"confirmValidHours":2,"voteAgeHours":24,"guestVotes":0,"hideUnconfirmed":0,"highlightConfirmed":1,"searchKm":5,"duplicateMeters":50,"duplicateHours":6,"privacyMeters":300,"publishKm":10,"clusterPins":1,"showDistance":1}'::jsonb||values_in $$;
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
 if (select count(*) from jsonb_object_keys(proposed))=21 and not proposed ?| array['maxExtensions','restoreDays','photoCount','photoMB','titleLimit','descriptionLimit','postGapSeconds','streetPhoto','giveawayPhoto','confirmAfterHours','confirmMeters','confirmValidHours','voteAgeHours','guestVotes','hideUnconfirmed','highlightConfirmed','searchKm','duplicateMeters','duplicateHours','privacyMeters','publishKm','clusterPins','showDistance'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=30 and not proposed ?| array['confirmAfterHours','confirmMeters','confirmValidHours','voteAgeHours','guestVotes','hideUnconfirmed','highlightConfirmed'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=37 and not proposed ?| array['searchKm'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if jsonb_typeof(proposed) is distinct from 'object' or
 (select count(*) from jsonb_object_keys(proposed)) <> 44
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
('showDistance',0,1)) as bounds(k,lo,hi)
 where jsonb_typeof(proposed->k) is distinct from 'number' or (proposed->>k) !~ '^[0-9]+$' or (proposed->>k)::int not between lo and hi)
 then raise invalid_parameter_value using message='Invalid settings'; end if;
 update listing_settings.config set settings=proposed,revision=revision+1
 where singleton and revision=expected_revision returning revision into next_revision;
 if not found then raise exception 'Revision conflict' using errcode='40001'; end if;
 return public.listing_settings_read();
end $function$
;

create or replace function listing_settings.guard_duplicate() returns trigger
language plpgsql security definer set search_path='' as $$
declare cfg jsonb;
begin
 select listing_settings.with_rules(settings) into cfg from listing_settings.config where singleton;
 perform pg_advisory_xact_lock(hashtext(lower(trim(new.title))));
 if exists(select from public.items i where i.status='active' and i.type=new.type
   and (i.expires_at is null or i.expires_at>now())
   and i.created_at >= now()-make_interval(hours=>(cfg->>'duplicateHours')::int)
   and lower(trim(i.title))=lower(trim(new.title))
   and 12742000*asin(sqrt(least(1,sin(radians(i.latitude-new.latitude)/2)^2+
   cos(radians(i.latitude))*cos(radians(new.latitude))*sin(radians(i.longitude-new.longitude)/2)^2))) <= (cfg->>'duplicateMeters')::int)
 then raise exception 'duplicate_pin'; end if;
 return new;
end $$;
revoke all on function listing_settings.guard_duplicate() from public,anon,authenticated;
create trigger verify_duplicate_pin before insert on public.items for each row execute function listing_settings.guard_duplicate();
