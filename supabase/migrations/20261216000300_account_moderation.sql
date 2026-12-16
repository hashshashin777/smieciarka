create schema account_moderation;
revoke all on schema account_moderation from public, anon, authenticated;
create table account_moderation.operators (
  id uuid primary key references auth.users on delete cascade
);
create table account_moderation.events (
  id bigint generated always as identity primary key,
  actor uuid not null,
  target uuid not null,
  action text not null check(action in ('warn','restrict','restore','note')),
  reason text not null check(char_length(reason) between 5 and 500),
  created timestamptz not null default now(),
  until_at timestamptz,
  seen_at timestamptz,
  check(actor <> target)
);
create index events_by_account on account_moderation.events(target,id desc);
alter table account_moderation.operators enable row level security;
alter table account_moderation.events enable row level security;

create function account_moderation.restricted_until(person uuid)
returns timestamptz language sql stable set search_path='' as $$
  select case when until_at>now() then until_at end from account_moderation.events
  where target=person and action in ('restrict','restore') order by id desc limit 1
$$;

create function account_moderation.guard_write() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null and account_moderation.restricted_until(auth.uid()) is not null then
    raise insufficient_privilege using message='Account restricted';
  end if;
  return null;
end
$$;
do $$
declare t text;
begin
  foreach t in array array['items','board_posts','item_conversations','item_messages','item_votes','board_likes'] loop
    execute format('create trigger account_write_guard before insert or update or delete on public.%I
      for each statement execute function account_moderation.guard_write()',t);
  end loop;
end
$$;

create function account_moderation.protected(person uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from account_moderation.operators where id=person)
      or exists(select from public.admin_users where user_id=person)
      or exists(select from auth.users where id=person and
        (raw_app_meta_data->>'role' in ('admin','moderator') or is_super_admin is true))
$$;

create function account_moderation.console(
  search_term text, filter_by text, page_no integer, subject uuid, decision text,
  explanation text, days integer, revision bigint
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  expiry timestamptz;
  version_id bigint;
begin
  if not exists(select from account_moderation.operators o join auth.users u on u.id=o.id
    where o.id=me and u.deleted_at is null and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until<=now())
      and exists(select from auth.sessions s where s.user_id=me and s.id=(auth.jwt()->>'session_id')::uuid))
  then raise insufficient_privilege using message='Operator access required'; end if;

  if subject is not null then
    perform 1 from auth.users where id=subject and deleted_at is null and is_anonymous is not true for update;
    if not found then raise exception 'Missing account'; end if;
    select coalesce(max(id),0) into version_id from account_moderation.events where target=subject;
    expiry := account_moderation.restricted_until(subject);
    if decision is not null then
      if subject=me or account_moderation.protected(subject) then raise insufficient_privilege; end if;
      if revision is distinct from version_id then raise exception 'Stale decision'; end if;
      if decision not in ('warn','note','restrict','restore')
        or (decision='restore' and expiry is null)
        or (decision='restrict' and (expiry is not null or days is null or days not in (1,7,30,90)))
        or char_length(btrim(coalesce(explanation,''))) not between 5 and 500
      then raise invalid_parameter_value; end if;
      insert into account_moderation.events(actor,target,action,reason,until_at)
        values(me,subject,decision,btrim(explanation),case when decision='restrict'
          then now()+make_interval(days=>days) end);
    end if;
    return (select jsonb_build_object(
      'id',u.id,'email',u.email,'protected',account_moderation.protected(subject),
      'until',account_moderation.restricted_until(subject),
      'created',u.created_at,'last',u.last_sign_in_at,'verified',u.email_confirmed_at is not null,
      'items',(select count(*) from public.items where user_id=subject),
      'posts',(select count(*) from public.board_posts where user_id=subject),
      'reports',(select count(*) from public.item_reports r join public.items i on i.id=r.item_id where i.user_id=subject)
        +(select count(*) from public.board_reports r join public.board_posts b on b.id=r.post_id where b.user_id=subject),
      'flags',coalesce((select jsonb_agg(f order by f.created desc) from (
        select * from (
          select i.title,r.reason,r.status,r.created_at as created,'Ogłoszenie' as source
            from public.item_reports r join public.items i on i.id=r.item_id where i.user_id=subject
          union all
          select b.title,r.reason,r.status,r.created_at,'Tablica'
            from public.board_reports r join public.board_posts b on b.id=r.post_id where b.user_id=subject
        ) reports order by created desc limit 10
      ) f),'[]'::jsonb),
      'history',coalesce((select jsonb_agg(entry order by entry.id desc) from (
        select e.id,e.action,e.reason,e.created,e.until_at,e.seen_at,a.email as operator
        from account_moderation.events e left join auth.users a on a.id=e.actor
        where target=subject order by e.id desc limit 50
      ) entry),'[]'::jsonb)
    ) from auth.users u where u.id=subject);
  end if;

  if decision is not null or page_no is null or page_no not between 0 and 1000000
    or length(search_term)>120 then raise invalid_parameter_value; end if;
  return (
    with accounts as (
      select u.id,u.email,u.created_at as created,u.email_confirmed_at is not null as verified,
        left(coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name',''),80) as name,
        account_moderation.restricted_until(u.id) as until_at,
        (select count(*) from account_moderation.events where target=u.id and action='warn') as warnings
      from auth.users u where u.deleted_at is null and u.is_anonymous is not true
    ), matching as (
      select * from accounts where strpos(lower(concat_ws(' ',email,name,id)),lower(btrim(search_term)))>0
        and case filter_by when 'all' then true when 'restricted' then until_at is not null
          when 'active' then until_at is null and verified when 'pending' then not verified
          when 'warned' then warnings>0 else false end
    )
    select jsonb_build_object('total',count(*),'rows',coalesce((select jsonb_agg(row_data order by created desc,id)
      from (select * from matching order by created desc,id limit 15 offset page_no*15) row_data),'[]'::jsonb))
    from matching
  );
end
$$;

create function account_moderation.notice(ack bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  if ack is not null then
    update account_moderation.events set seen_at=now() where id=ack and target=auth.uid()
      and action<>'note' and seen_at is null;
  end if;
  return (select jsonb_build_object('id',id,'action',action,'reason',reason,'created',created,'until_at',until_at)
    from account_moderation.events where target=auth.uid() and action<>'note' and seen_at is null
    order by id limit 1);
end
$$;
revoke all on all functions in schema account_moderation from public,anon,authenticated;
grant usage on schema account_moderation to authenticated;
grant execute on function account_moderation.console, account_moderation.notice to authenticated;
create function public.account_console(search_term text default '', filter_by text default 'all',
  page_no integer default 0,subject uuid default null,decision text default null,
  explanation text default null,days integer default null,revision bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
  select account_moderation.console($1,$2,$3,$4,$5,$6,$7,$8)
$$;
create function public.my_account_notice(ack bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
  select account_moderation.notice($1)
$$;
revoke all on function public.account_console, public.my_account_notice from public,anon;
grant execute on function public.account_console, public.my_account_notice to authenticated;
