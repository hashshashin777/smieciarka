-- Shared, versioned banner lists. Only public, immutable file names are broadcast.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('ad-banners','ad-banners',true,5242880,array['image/jpeg','image/png','image/webp','image/gif']);

create function account_moderation.can_publish_banner() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select from listing_settings.editors where user_id=auth.uid())
$$;
revoke all on function account_moderation.can_publish_banner from public,anon;
grant execute on function account_moderation.can_publish_banner to authenticated;
create policy banner_upload on storage.objects for insert to authenticated with check(
 bucket_id='ad-banners' and (select account_moderation.can_publish_banner())
 and name ~ '^(home|web|list|board|map|chat|saved)/[a-f0-9-]{36}[.](jpg|png|gif|webp)$'
);

create table public.ad_creatives(
 singleton boolean primary key default true check(singleton),
 revision integer not null default 1,
 slides jsonb not null default '{}',
 undo_count integer not null default 0
);
alter table public.ad_creatives enable row level security;
revoke all on public.ad_creatives from public,anon,authenticated;
grant select on public.ad_creatives to anon,authenticated;
create policy read_published_banners on public.ad_creatives for select to anon,authenticated using(true);
insert into public.ad_creatives default values;
alter publication supabase_realtime add table public.ad_creatives;
create table listing_settings.ad_versions(revision integer primary key,slides jsonb not null);
alter table listing_settings.ad_versions enable row level security;
revoke all on listing_settings.ad_versions from public,anon,authenticated;

create function account_moderation.publish_banners(expected integer, proposed jsonb, undo boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_row public.ad_creatives; slot text; paths jsonb; filename text; prior integer;
begin
 if not account_moderation.can_publish_banner() then raise insufficient_privilege;end if;
 select * into strict current_row from public.ad_creatives where singleton for update;
 if current_row.revision is distinct from expected then raise exception 'Revision conflict' using errcode='40001';end if;
 if undo then
  select max(revision) into prior from listing_settings.ad_versions;
  if prior is null then raise exception 'No previous version';end if;
  delete from listing_settings.ad_versions where revision=prior returning slides into proposed;
 end if;
 if jsonb_typeof(proposed) is distinct from 'object' or pg_column_size(proposed)>65536 then raise invalid_parameter_value;end if;
 for slot,paths in select * from jsonb_each(proposed) loop
  if slot not in ('home','web','list','board','map','chat','saved') or jsonb_typeof(paths)<>'array'
   or jsonb_array_length(paths) not between 1 and 20 then raise invalid_parameter_value;end if;
  for filename in select jsonb_array_elements_text(paths) loop
   if filename is null or filename !~ ('^'||slot||'/[a-f0-9-]{36}[.](jpg|png|gif|webp)$') or
   not exists(select from storage.objects where bucket_id='ad-banners' and name=filename
    and metadata->>'mimetype' in ('image/jpeg','image/png','image/gif','image/webp')
    and (metadata->>'size')::bigint between 1 and 5242880)
   then raise invalid_parameter_value using message='Invalid banner file';end if;
  end loop;
 end loop;
 if undo is not true then
  if current_row.slides=proposed then return to_jsonb(current_row);end if;
  insert into listing_settings.ad_versions values(current_row.revision,current_row.slides);
  delete from listing_settings.ad_versions where revision in (select revision from listing_settings.ad_versions order by revision desc offset 5);
 end if;
 update public.ad_creatives set slides=proposed,revision=revision+1,undo_count=(select count(*) from listing_settings.ad_versions)
 where singleton returning * into current_row;
 return to_jsonb(current_row);
end $$;
revoke all on function account_moderation.publish_banners from public,anon;
grant execute on function account_moderation.publish_banners to authenticated;
create function public.publish_banners(expected integer,proposed jsonb,undo boolean default false)
returns jsonb language sql security invoker set search_path='' as $$select account_moderation.publish_banners($1,$2,$3)$$;
revoke all on function public.publish_banners from public,anon;
grant execute on function public.publish_banners to authenticated;
