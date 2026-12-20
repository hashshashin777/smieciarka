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
 if device is null or device not in ('web','android','ios')
 or jsonb_typeof(proposed) is distinct from 'object'
 or (select count(*) from jsonb_object_keys(proposed))<>22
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
 update listing_settings.config set platforms=jsonb_set(platforms,array[device],proposed),revision=revision+1
 where singleton and revision=expected_revision;
 if not found then raise exception 'Revision conflict' using errcode='40001'; end if;
 return public.listing_settings_read();
end $$;

-- Content writes only. User reports, account actions and configuration remain accessible.
create function listing_settings.guard_content() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  cfg jsonb;
  client text := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'x-client-info';
  device text;
  blocked boolean;
begin
  if tg_op='DELETE' and pg_trigger_depth()>1 then return old; end if;
  device:=case client when 'wystawka/web' then 'web' when 'wystawka/android' then 'android' when 'wystawka/ios' then 'ios' end;
  select platforms into cfg from listing_settings.config where singleton;
  select bool_and(coalesce((cfg->d->>'maintenance')::boolean,false)
       or coalesce((cfg->d->>'readOnly')::boolean,false)
       or (auth.uid() is null and cfg->d->>'guests'='false') is true
       or (tg_table_name in ('board_posts','board_likes') and cfg->d->>'board'='false') is true
       or (tg_table_name in ('item_messages','item_conversations') and cfg->d->>'chat'='false') is true)
  into blocked from unnest(array['web','ios','android']) d where device is null or d=device;
  if blocked then raise exception 'publication_paused'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function listing_settings.guard_content() from public,anon,authenticated;
create trigger block_paused_writes before insert or update or delete on public.items for each row execute function listing_settings.guard_content();
create trigger block_paused_writes before insert or update or delete on public.item_votes for each row execute function listing_settings.guard_content();
create trigger block_paused_writes before insert or update or delete on public.board_posts for each row execute function listing_settings.guard_content();
create trigger block_paused_writes before insert or update or delete on public.board_likes for each row execute function listing_settings.guard_content();
create trigger block_paused_writes before insert or update or delete on public.item_messages for each row execute function listing_settings.guard_content();
create trigger block_paused_writes before insert or update or delete on public.item_conversations for each row execute function listing_settings.guard_content();
