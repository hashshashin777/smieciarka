create or replace function listing_settings.save_platform(expected_revision integer, device text, proposed jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from listing_settings.editors where user_id=auth.uid()) then
   raise insufficient_privilege using message='Settings editor required';
 end if;
 if jsonb_typeof(proposed)='object' and (select count(*) from jsonb_object_keys(proposed))=8 and not proposed ?| array['guestPosts','giveaways','streetPosts','boardPosts','chatSend','welcomeText'] then
   proposed := '{"guestPosts":true,"giveaways":true,"streetPosts":true,"boardPosts":true,"chatSend":true,"welcomeText":""}'::jsonb
      || coalesce((select platforms->device from listing_settings.config where singleton),'{}') || proposed;
 end if;
 if jsonb_typeof(proposed)='object' and (select count(*) from jsonb_object_keys(proposed))=14 and not proposed ?| array['registration','login','guests','map','board','chat','maintenance','readOnly'] then
   proposed := '{"registration":true,"login":true,"guests":true,"map":true,"board":true,"chat":true,"maintenance":false,"readOnly":false}'::jsonb
      || coalesce((select platforms->device from listing_settings.config where singleton),'{}') || proposed;
 end if;
 if jsonb_typeof(proposed)='object' and (select count(*) from jsonb_object_keys(proposed))=22 and not proposed ?| array['beta','persistent','bannerColor','maintenanceText','minimumVersion','suggestedVersion','storeUrl'] then
   proposed := '{"beta":true,"persistent":false,"bannerColor":"auto","maintenanceText":"Wróć za chwilę. Sprawdzamy dostępność co minutę.","minimumVersion":"","suggestedVersion":"","storeUrl":""}'::jsonb
      || coalesce((select platforms->device from listing_settings.config where singleton),'{}') || proposed;
 end if;
 if device is null or device not in ('web','android','ios')
 or jsonb_typeof(proposed) is distinct from 'object'
 or (select count(*) from jsonb_object_keys(proposed))<>29
 or jsonb_typeof(proposed->'beta') is distinct from 'boolean'
 or jsonb_typeof(proposed->'persistent') is distinct from 'boolean'
 or exists(select from unnest(array['maintenanceText','bannerColor','minimumVersion','suggestedVersion','storeUrl']) k where jsonb_typeof(proposed->k) is distinct from 'string')
 or length(btrim(proposed->>'maintenanceText')) not between 1 and 240
 or proposed->>'bannerColor' not in ('auto','red','green','blue','orange')
 or exists(select from unnest(array['minimumVersion','suggestedVersion']) k
   where proposed->>k<>'' and proposed->>k !~ '^(0|[1-9][0-9]{0,3})([.](0|[1-9][0-9]{0,3})){2}$')
 or (proposed->>'storeUrl'<>'' and not (
   (device='android' and proposed->>'storeUrl'='https://play.google.com/store/apps/details?id=fun.wystawka.app')
   or (device='ios' and proposed->>'storeUrl' ~ '^https://apps[.]apple[.]com/([a-z]{2}/)?app/([a-zA-Z0-9_-]+/)?id[0-9]{6,15}$')))
 or (proposed->>'storeUrl'='' and (proposed->>'minimumVersion'<>'' or proposed->>'suggestedVersion'<>''))
 or (proposed->>'guests'='false' and (proposed->>'login'='false' or proposed->>'accountsEnabled'='false'))
 or jsonb_typeof(proposed->'welcomeText') is distinct from 'string'
 or length(proposed->>'welcomeText')>180
 or exists(select from unnest(array['registration','login','guests','map','board','chat','maintenance','readOnly','guestPosts','giveaways','streetPosts','boardPosts','chatSend','adsEnabled','accountsEnabled','autoExpireEnabled','bannerEnabled']) k
           where jsonb_typeof(proposed->k) is distinct from 'boolean')
 or jsonb_typeof(proposed->'bannerText') is distinct from 'string'
 or length(btrim(proposed->>'bannerText')) not between 1 and 240
 or jsonb_typeof(proposed->'tone') is distinct from 'string'
 or proposed->>'tone' not in ('info','warning','urgent')
 or exists(select from unnest(array['start','end']) k where
   jsonb_typeof(proposed->k) is distinct from 'number' or (proposed->>k) !~ '^[0-9]{1,13}$')
 or ((proposed->>'end')::bigint<>0 and (proposed->>'end')::bigint <= (proposed->>'start')::bigint)
 then raise invalid_parameter_value using message='Invalid platform settings'; end if;
 if proposed->>'minimumVersion'<>'' and proposed->>'suggestedVersion'<>'' and
    string_to_array(proposed->>'minimumVersion','.')::integer[]>string_to_array(proposed->>'suggestedVersion','.')::integer[]
 then raise invalid_parameter_value using message='Invalid update order'; end if;
 update listing_settings.config set platforms=jsonb_set(platforms,array[device],proposed),revision=revision+1
 where singleton and revision=expected_revision;
 if not found then raise exception 'Revision conflict' using errcode='40001'; end if;
 return public.listing_settings_read();
end $$;
