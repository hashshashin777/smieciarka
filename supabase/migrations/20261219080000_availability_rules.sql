create or replace function listing_settings.with_rules(values_in jsonb) returns jsonb language sql immutable set search_path='' as $$ select '{"maxExtensions":3,"restoreDays":7,"photoCount":5,"photoMB":5,"titleLimit":80,"descriptionLimit":1000,"postGapSeconds":60,"streetPhoto":1,"giveawayPhoto":1,"confirmAfterHours":4,"confirmMeters":200,"confirmValidHours":2,"voteAgeHours":24,"guestVotes":0,"hideUnconfirmed":0,"highlightConfirmed":1}'::jsonb||values_in $$;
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
 if (select count(*) from jsonb_object_keys(proposed))=21 and not proposed ?| array['maxExtensions','restoreDays','photoCount','photoMB','titleLimit','descriptionLimit','postGapSeconds','streetPhoto','giveawayPhoto','confirmAfterHours','confirmMeters','confirmValidHours','voteAgeHours','guestVotes','hideUnconfirmed','highlightConfirmed'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=30 and not proposed ?| array['confirmAfterHours','confirmMeters','confirmValidHours','voteAgeHours','guestVotes','hideUnconfirmed','highlightConfirmed'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if jsonb_typeof(proposed) is distinct from 'object' or
 (select count(*) from jsonb_object_keys(proposed)) <> 37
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
('highlightConfirmed',0,1)) as bounds(k,lo,hi)
 where jsonb_typeof(proposed->k) is distinct from 'number' or (proposed->>k) !~ '^[0-9]+$' or (proposed->>k)::int not between lo and hi)
 then raise invalid_parameter_value using message='Invalid settings'; end if;
 update listing_settings.config set settings=proposed,revision=revision+1
 where singleton and revision=expected_revision returning revision into next_revision;
 if not found then raise exception 'Revision conflict' using errcode='40001'; end if;
 return public.listing_settings_read();
end $function$
;

alter table public.items add column confirmed_at timestamptz;
-- Only the measured distance, never the voter's coordinates, reaches the API.
create function listing_settings.vote_nearby(p_item_id text,p_vote_type text,p_voter_key text,p_distance integer)
returns table(still_there_votes integer,taken_votes integer,status text)
language plpgsql security definer set search_path='' as $$
declare c jsonb; person uuid:=auth.uid(); key text; kind text; v_still int; v_taken int; latest timestamptz; v_status text;
begin
 if p_vote_type is null or p_vote_type not in ('taken','still_there') then raise exception 'invalid_vote';end if;
 select listing_settings.with_rules(settings) into c from listing_settings.config where singleton;
 if person is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
   if c->>'guestVotes'<>'1' then raise exception 'vote_login';end if;
   if nullif(btrim(p_voter_key),'') is null or length(p_voter_key)>256 then raise exception 'invalid_vote';end if;
   key:='guest:'||p_voter_key;
 else
   if not exists(select from auth.users where id=person and created_at<=now()-make_interval(hours=>(c->>'voteAgeHours')::int)) then raise exception 'vote_age'; end if;
   key:='account:'||person::text;
 end if;
 select i.type into kind from public.items i where i.id=p_item_id and i.status='active' for update;
 if not found then raise exception 'vote_inactive'; end if;
 if kind='wystawka' and p_vote_type='still_there' and
   (p_distance is null or p_distance<0 or p_distance>(c->>'confirmMeters')::integer)
 then raise exception 'vote_distance'; end if;
 insert into public.item_votes(item_id,voter_key,vote_type) values(p_item_id,key,p_vote_type)
 on conflict(item_id,voter_key) do update set vote_type=excluded.vote_type,created_at=now();
 select count(*) filter(where vote_type='still_there'), count(*) filter(where vote_type='taken'),
 max(created_at) filter(where vote_type='still_there')
 into v_still,v_taken,latest from public.item_votes where item_id=p_item_id;
 v_status:=case when v_taken>=(c->>'voteThreshold')::int then 'taken' else 'active' end;
 update public.items set still_there_votes=v_still,taken_votes=v_taken,status=v_status,confirmed_at=latest where id=p_item_id;
 return query select v_still,v_taken,v_status;
end $$;
revoke all on function listing_settings.vote_nearby(text,text,text,integer) from public;
grant execute on function listing_settings.vote_nearby(text,text,text,integer) to anon,authenticated;
create function public.vote_nearby(p_item_id text,p_vote_type text,p_voter_key text,p_distance integer)
returns table(still_there_votes integer,taken_votes integer,status text)
language sql security invoker set search_path=''
begin atomic
 select * from listing_settings.vote_nearby(p_item_id,p_vote_type,p_voter_key,p_distance);
end;
revoke all on function public.vote_nearby(text,text,text,integer) from public;
grant execute on function public.vote_nearby(text,text,text,integer) to anon,authenticated;
create or replace function public.vote_item_status(p_item_id text,p_vote_type text,p_voter_key text)
returns table(still_there_votes integer,taken_votes integer,status text)
language sql security invoker set search_path=''
begin atomic
 select * from listing_settings.vote_nearby(p_item_id,p_vote_type,p_voter_key,null);
end;
