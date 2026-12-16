create schema if not exists wystawka_metrics;
revoke all on schema wystawka_metrics from public, anon, authenticated;
create table wystawka_metrics.readers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table wystawka_metrics.daily_views (
  day date not null,
  visitor uuid not null,
  views bigint not null default 1,
  primary key(day, visitor)
);
alter table wystawka_metrics.readers enable row level security;
alter table wystawka_metrics.daily_views enable row level security;

create function public.record_web_view(visitor_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into wystawka_metrics.daily_views as d(day,visitor)
  values ((now() at time zone 'Europe/Warsaw')::date,visitor_id)
  on conflict(day,visitor) do update set views=d.views+1;
$$;
revoke all on function public.record_web_view(uuid) from public;
grant execute on function public.record_web_view(uuid) to anon,authenticated;

create function public.dashboard_metrics(period text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Warsaw')::date;
  first_day date := case period when 'all' then '-infinity'::date when 'today' then today
    when '7d' then today-6 when '30d' then today-29 end;
  since timestamptz := first_day::timestamp at time zone 'Europe/Warsaw';
begin
  if not exists(select from wystawka_metrics.readers where user_id=auth.uid())
    and not exists(select from public.admin_users where user_id=auth.uid())
    and coalesce(auth.jwt()->'app_metadata'->>'role','') not in ('admin','moderator')
  then raise insufficient_privilege using message='Metrics access required'; end if;
  if first_day is null then raise invalid_parameter_value; end if;
  return (
    with offers as (
      select *, status='active' and (expires_at is null or expires_at>now()) as live
      from public.items where created_at<=now()
    ), selected as (select * from offers where created_at>=since),
    views as (select coalesce(sum(views),0) as hits,count(distinct visitor) as visitors
      from wystawka_metrics.daily_views where day between first_day and today),
    accounts as (select count(*) as total,count(*) filter(where created_at>=since) as recent
      from auth.users where deleted_at is null and is_anonymous is not true),
    categories as (select category,count(*) as n from selected where category is not null group by category)
    select jsonb_build_object(
      'pageviewsCount',(select hits from views),
      'uniqueVisitorsCount',(select visitors from views),
      'registeredAccountsCount',(select total from accounts),
      'newAccounts',(select recent from accounts),
      'categoryCounts',coalesce((select jsonb_object_agg(category,n) from categories),'{}'::jsonb),
      'activeItems',(select count(*) from offers where live),
      'wystawkaActive',(select count(*) from offers where live and type='wystawka'),
      'oddamActive',(select count(*) from offers where live and type='oddam'),
      'openCasesCount',(select count(*) from public.item_reports where status='pending')
                       +(select count(*) from public.board_reports where status='pending'),
      'totalItemsPeriod',count(*),
      'oddamTotal',count(*) filter(where type='oddam'),
      'oddamGivenCount',count(*) filter(where type='oddam' and status='taken'),
      'wystawkaTotal',count(*) filter(where type='wystawka'),
      'wystawkaUnconfirmed',count(*) filter(where type='wystawka' and coalesce(still_there_votes,0)=0),
      'globalRescuedCount',count(*) filter(where status='taken'),
      'globalCo2Kg',coalesce(sum(case when category='meble' then 25 when category in ('elektronika','agd') then 35
        when category in ('ubrania','dla_dzieci','ksiazki') then 5 when category='rosliny' then 2 else 10 end)
        filter(where status='taken'),0)
    ) from selected
  );
end;
$$;
revoke all on function public.dashboard_metrics(text) from public,anon;
grant execute on function public.dashboard_metrics(text) to authenticated;
