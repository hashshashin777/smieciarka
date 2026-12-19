-- Shared revision with numeric settings. Older clients keep their 21-key payload.
alter table listing_settings.config add column platforms jsonb not null default '{}'::jsonb;

create or replace function public.listing_settings_read() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('revision',revision,'settings',settings,'platforms',platforms,
 'editable',exists(select 1 from listing_settings.editors where user_id=auth.uid()))
 from listing_settings.config where singleton
$$;

create or replace function listing_settings.record_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into listing_settings.history(revision, editor, previous, current_values)
  values (new.revision, auth.uid(), old.settings || jsonb_build_object('platforms',old.platforms),
          new.settings || jsonb_build_object('platforms',new.platforms));
  return new;
end $$;

create function listing_settings.save_platform(expected_revision integer, device text, proposed jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from listing_settings.editors where user_id=auth.uid()) then
   raise insufficient_privilege using message='Settings editor required';
 end if;
 if device is null or device not in ('web','android','ios')
 or jsonb_typeof(proposed) is distinct from 'object'
 or (select count(*) from jsonb_object_keys(proposed))<>8
 or exists(select from unnest(array['adsEnabled','accountsEnabled','autoExpireEnabled','bannerEnabled']) k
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
revoke all on function listing_settings.save_platform(integer,text,jsonb) from public,anon;
grant execute on function listing_settings.save_platform(integer,text,jsonb) to authenticated;
create function public.listing_platform_save(expected_revision integer, device text, proposed jsonb)
returns jsonb language sql security invoker set search_path=''
return listing_settings.save_platform(expected_revision,device,proposed);
revoke all on function public.listing_platform_save(integer,text,jsonb) from public,anon;
grant execute on function public.listing_platform_save(integer,text,jsonb) to authenticated;
