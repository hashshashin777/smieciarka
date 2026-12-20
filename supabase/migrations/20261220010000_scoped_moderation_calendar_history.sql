-- K: keep calendar snapshots and restore just one placement under optimistic locking.
create or replace function listing_settings.record_change() returns trigger
language plpgsql set search_path='' as $$
begin
  insert into listing_settings.history(revision,editor,previous,current_values)
  values(new.revision,auth.uid(),
    old.settings || jsonb_build_object('platforms',old.platforms,'calendar',old.ad_calendar),
    new.settings || jsonb_build_object('platforms',new.platforms,'calendar',new.ad_calendar));
  return new;
end $$;

create function account_moderation.restore_slot(expected_revision int, source_revision int, placement text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare prev jsonb; curr jsonb;
begin
  if not exists(select from listing_settings.editors where user_id=auth.uid()) then raise insufficient_privilege; end if;
  select previous->'calendar',current_values->'calendar' into prev,curr
    from listing_settings.history where revision=source_revision;
  if prev is null or curr is null or prev->placement is not distinct from curr->placement then
    raise invalid_parameter_value;
  end if;
  update listing_settings.config set revision=revision+1,ad_calendar=
    case when prev ? placement then jsonb_set(ad_calendar,array[placement],prev->placement)
    else ad_calendar-placement end
  where singleton and revision=expected_revision;
  if not found then raise serialization_failure; end if;
  return public.listing_settings_read();
end $$;
create function public.restore_ad_slot(expected_revision int,source_revision int,placement text)
returns jsonb language sql security invoker set search_path='' as $$
  select account_moderation.restore_slot($1,$2,$3)
$$;
revoke all on function account_moderation.restore_slot(int,int,text),public.restore_ad_slot(int,int,text) from public,anon;
grant execute on function account_moderation.restore_slot(int,int,text),public.restore_ad_slot(int,int,text) to authenticated;

-- Only verified account IDs carry a restriction. No ambiguous legacy nicknames are imported.
create table account_moderation.scoped_blocks(
 id uuid primary key default gen_random_uuid(),
 subject uuid not null references auth.users(id) on delete cascade,
 label text not null,
 scope text not null check(scope in ('items','board','all')),
 reason text not null,
 actor uuid not null,
 created_at timestamptz not null default now(),
 expires_at timestamptz,
 revoked_at timestamptz,
 revoked_by uuid
);
alter table account_moderation.scoped_blocks enable row level security;
revoke all on account_moderation.scoped_blocks from public,anon,authenticated;
create index scoped_blocks_subject on account_moderation.scoped_blocks(subject,scope) where revoked_at is null;

create function account_moderation.manage_scope(action_name text, details jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare person uuid; ids uuid[]; nick text:=btrim(details->>'name'); kind text:=details->>'scope';
  duration text:=details->>'duration'; target uuid; result jsonb;
begin
  if not exists(select from account_moderation.operators where id=auth.uid()) then raise insufficient_privilege; end if;
  if action_name='create' then
    if coalesce(kind,'') not in ('items','board','all') or coalesce(duration,'') not in ('7d','30d','permanent')
      or coalesce(length(btrim(details->>'reason')),0) not between 1 and 300 or coalesce(nick,'')='' then
      raise invalid_parameter_value;
    end if;
    if details->>'subject' is not null then
      person:=(details->>'subject')::uuid;
      if not exists(select from public.items where user_id=person and lower(btrim(author_name))=lower(nick))
         and not exists(select from public.board_posts where user_id=person and lower(btrim(author_name))=lower(nick))
      then raise exception 'unknown_author'; end if;
    else
      select array_agg(distinct id) into ids from (
        select id from public.member_profiles where lower(btrim(display_name))=lower(nick)
        union all select user_id from public.items where user_id is not null and lower(btrim(author_name))=lower(nick)
        union all select user_id from public.board_posts where user_id is not null and lower(btrim(author_name))=lower(nick)
      ) u;
      if coalesce(cardinality(ids),0)=0 then raise exception 'unknown_author'; end if;
      if cardinality(ids)>1 then raise exception 'ambiguous_author'; end if;
      person:=ids[1];
    end if;
    if person=auth.uid() or exists(select from account_moderation.operators where id=person)
      or exists(select from listing_settings.editors where user_id=person)
      or exists(select from auth.users where id=person and raw_app_meta_data->>'role' in ('admin','moderator'))
      then raise exception 'protected_author'; end if;
    perform pg_advisory_xact_lock(hashtextextended('scoped:'||person::text,0));
    if exists(select from account_moderation.scoped_blocks b where b.subject=person and b.revoked_at is null
      and (b.expires_at is null or b.expires_at>now()) and (b.scope in (kind,'all') or kind='all'))
    then raise exception 'scope_overlap'; end if;
    insert into account_moderation.scoped_blocks(subject,label,scope,reason,actor,expires_at)
    values(person,nick,kind,details->>'reason',auth.uid(),
       case duration when '7d' then now()+interval '7 days' when '30d' then now()+interval '30 days' end)
    returning id into target;
  elsif action_name='revoke' then
    update account_moderation.scoped_blocks set revoked_at=now(),revoked_by=auth.uid()
    where id=(details->>'id')::uuid and revoked_at is null and (expires_at is null or expires_at>now());
    if not found then raise exception 'inactive_block'; end if;
    return 'true'::jsonb;
  elsif action_name is distinct from 'list' then raise invalid_parameter_value;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'targetType','user_id','targetValue',subject,
    'authorName',label,'reason',reason,'scope',scope,'createdAt',created_at,'expiresAt',expires_at,
    'blockedByName','Moderator','blockedById',actor) order by created_at desc),'[]') into result
  from account_moderation.scoped_blocks where revoked_at is null and (expires_at is null or expires_at>now())
    and (target is null or id=target);
  return case when target is null then result else result->0 end;
end $$;
create function public.moderation_scope(action_name text,details jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select account_moderation.manage_scope($1,$2)
$$;
revoke all on function account_moderation.manage_scope(text,jsonb),public.moderation_scope(text,jsonb) from public,anon;
grant execute on function account_moderation.manage_scope(text,jsonb),public.moderation_scope(text,jsonb) to authenticated;

create function account_private.scope_visible(person uuid, kind text)
returns boolean language sql stable security definer set search_path='' as $$
 select person is null or exists(select from account_moderation.operators where id=auth.uid())
   or not exists(select from account_moderation.scoped_blocks b where b.subject=person
      and b.scope in ('all',kind) and b.revoked_at is null and (b.expires_at is null or b.expires_at>now()))
$$;
revoke all on function account_private.scope_visible(uuid,text) from public;
grant execute on function account_private.scope_visible(uuid,text) to anon,authenticated;
create policy scoped_items on public.items as restrictive for select to anon,authenticated
 using(account_private.scope_visible(user_id,'items'));
create policy scoped_board on public.board_posts as restrictive for select to anon,authenticated
 using(account_private.scope_visible(user_id,'board'));
create function account_moderation.guard_scope() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from account_moderation.scoped_blocks b where b.subject in (new.user_id,auth.uid())
    and b.scope in ('all',tg_argv[0]) and b.revoked_at is null and (b.expires_at is null or b.expires_at>now()))
 then raise exception 'Account restricted'; end if;
 return new;
end $$;
revoke all on function account_moderation.guard_scope() from public,anon,authenticated;
create trigger guard_scope before insert or update of title,description,author_name,user_id on public.items
for each row execute function account_moderation.guard_scope('items');
create trigger guard_scope before insert or update of title,content,author_name,user_id on public.board_posts
for each row execute function account_moderation.guard_scope('board');
