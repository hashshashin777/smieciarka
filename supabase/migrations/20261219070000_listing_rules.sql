create or replace function listing_settings.with_rules(values_in jsonb) returns jsonb language sql immutable set search_path='' as $$ select '{"maxExtensions":3,"restoreDays":7,"photoCount":5,"photoMB":5,"titleLimit":80,"descriptionLimit":1000,"postGapSeconds":60,"streetPhoto":1,"giveawayPhoto":1}'::jsonb||values_in $$;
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
 if (select count(*) from jsonb_object_keys(proposed))=21 and not proposed ?| array['maxExtensions','restoreDays','photoCount','photoMB','titleLimit','descriptionLimit','postGapSeconds','streetPhoto','giveawayPhoto'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if jsonb_typeof(proposed) is distinct from 'object' or
 (select count(*) from jsonb_object_keys(proposed)) <> 30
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
('giveawayPhoto',0,1)) as bounds(k,lo,hi)
 where jsonb_typeof(proposed->k) is distinct from 'number' or (proposed->>k) !~ '^[0-9]+$' or (proposed->>k)::int not between lo and hi)
 then raise invalid_parameter_value using message='Invalid settings'; end if;
 update listing_settings.config set settings=proposed,revision=revision+1
 where singleton and revision=expected_revision returning revision into next_revision;
 if not found then raise exception 'Revision conflict' using errcode='40001'; end if;
 return public.listing_settings_read();
end $function$
;

alter table public.items add column extension_count integer not null default 0,
 add column published_at timestamptz;
create index items_publication_time on public.items(user_id,published_at desc);
create function listing_settings.listing_rules() returns trigger
language plpgsql security definer set search_path='' as $$
declare c jsonb; last_time timestamptz;
begin
 select listing_settings.with_rules(settings) into c from listing_settings.config where singleton;
 if tg_op='INSERT' then
   new.extension_count:=0;
   new.published_at:=statement_timestamp();
   if new.user_id is not null and (c->>'postGapSeconds')::int>0 then
    perform pg_advisory_xact_lock(hashtextextended('publish:'||new.user_id::text,0));
    select max(coalesce(published_at,created_at)) into last_time from public.items where user_id=new.user_id;
    if last_time+make_interval(secs=>(c->>'postGapSeconds')::int)>new.published_at then raise exception 'post_gap'; end if;
   end if;
 else
   new.published_at:=old.published_at;
   new.extension_count:=old.extension_count;
   if new.status='active' and (new.expires_at is distinct from old.expires_at or old.status<>'active') then
    if old.status<>'active' or old.expires_at<=now() then
     if old.expires_at+make_interval(days=>(c->>'restoreDays')::int)<now() then raise exception 'restore_window';end if;
     new.extension_count:=0;
    elsif new.expires_at>old.expires_at then
     if old.extension_count>=(c->>'maxExtensions')::int then raise exception 'extension_limit';end if;
     if new.expires_at>old.expires_at+make_interval(hours=>(c->>'extensionHours')::int) then raise exception 'extension_duration';end if;
     new.extension_count:=old.extension_count+1;
    end if;
   end if;
 end if;
 if tg_op='INSERT' or new.title is distinct from old.title or new.description is distinct from old.description then
   if length(new.title)>(c->>'titleLimit')::int or length(new.description)>(c->>'descriptionLimit')::int then raise exception 'listing_text_limit'; end if;
 end if;
 if tg_op='INSERT' or new.photos is distinct from old.photos or new.type is distinct from old.type then
   if coalesce(cardinality(new.photos),0)>(c->>'photoCount')::int then raise exception 'photo_count';end if;
   if c->>(case when new.type='oddam' then 'giveawayPhoto' else 'streetPhoto' end)='1'
     and not exists(select from unnest(new.photos) p where btrim(p)<>'') then raise exception 'photo_required';end if;
   if exists(select from unnest(new.photos) p join storage.objects o on o.bucket_id='items-photos' and o.name=split_part(p,'/public/items-photos/',2)
    where (o.metadata->>'size')::bigint>(c->>'photoMB')::int*1048576) then raise exception 'photo_size';end if;
 end if;
 return new;
end $$;
revoke all on function listing_settings.listing_rules() from public,anon,authenticated;
create trigger enforce_listing_rules before insert or update on public.items for each row execute function listing_settings.listing_rules();
