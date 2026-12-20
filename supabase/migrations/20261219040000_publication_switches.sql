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
 if device is null or device not in ('web','android','ios')
 or jsonb_typeof(proposed) is distinct from 'object'
 or (select count(*) from jsonb_object_keys(proposed))<>14
 or jsonb_typeof(proposed->'welcomeText') is distinct from 'string'
 or length(proposed->>'welcomeText')>180
 or exists(select from unnest(array['guestPosts','giveaways','streetPosts','boardPosts','chatSend','adsEnabled','accountsEnabled','autoExpireEnabled','bannerEnabled']) k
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

-- Platform identifies client behaviour, not identity. When all clients are paused
-- the database denies every insert, including old and unidentified clients.
create function listing_settings.check_publication() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  cfg jsonb;
  client text := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'x-client-info';
  device text;
  required text[];
  flag text;
begin
  device:=case client when 'wystawka/web' then 'web' when 'wystawka/android' then 'android' when 'wystawka/ios' then 'ios' end;
  select platforms into cfg from listing_settings.config where singleton;
  if tg_table_name='item_messages' then required:=array['chatSend'];
  else
    if tg_table_name='items' then
      required:=array[case when new.type='oddam' then 'giveaways' else 'streetPosts' end];
    else required:=array['boardPosts']; end if;
    if auth.uid() is null or new.user_id is null then required:=array_append(required,'guestPosts'); end if;
  end if;
  foreach flag in array required loop
    if (cfg->device->>flag)='false' or (device is null and not exists(
      select from unnest(array['web','ios','android']) d where (cfg->d->>flag) is distinct from 'false'
    )) then raise exception 'publication_paused';end if;
  end loop;
  return new;
end $$;
revoke all on function listing_settings.check_publication() from public,anon,authenticated;
create trigger check_publication before insert on public.items for each row execute function listing_settings.check_publication();
create trigger check_publication before insert on public.board_posts for each row execute function listing_settings.check_publication();
create trigger check_publication before insert on public.item_messages for each row execute function listing_settings.check_publication();
