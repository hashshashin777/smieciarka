-- Set wystawka.radar_url transaction-locally to the project's radar-dispatch endpoint before applying.
create extension if not exists pg_cron;
create extension if not exists pg_net;
create schema radar_private;
revoke all on schema radar_private from public,anon,authenticated;
create table radar_private.profiles(
 person uuid primary key references auth.users on delete cascade,
 prefs jsonb not null, rev int not null default 1);
create table radar_private.devices(
 id uuid primary key default gen_random_uuid(), person uuid not null references auth.users on delete cascade,
 destination jsonb not null, last_sent timestamptz, sent int not null default 0,
 unique(person,destination));
create table radar_private.events(
 person uuid references auth.users on delete cascade, listing text references public.items on delete cascade,
 day date default current_date, opened boolean default false, primary key(person,listing,day));
create table radar_private.jobs(
 id bigint generated always as identity primary key, device uuid references radar_private.devices on delete cascade,
 listing text references public.items on delete cascade, live boolean, created timestamptz default now(),
 lease timestamptz, attempts int default 0, outcome text);
create index radar_waiting on radar_private.jobs(id) where outcome is null;
create table radar_private.worker(singleton boolean primary key default true check(singleton),
 nonce uuid, vapid jsonb, endpoint text not null);
insert into radar_private.worker(endpoint) values(current_setting('wystawka.radar_url'));
revoke all on all tables in schema radar_private from public,anon,authenticated;
create function public.radar_account(account_id uuid, action text default 'read', payload jsonb default '{}', expected int default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); v int; p jsonb; device_id uuid;
begin
 if me is null or me is distinct from account_id or not exists(select from auth.users where id=me and deleted_at is null and is_anonymous is not true)
 then raise insufficient_privilege; end if;
 if action='save' then
   if pg_column_size(payload)>60000 or jsonb_typeof(payload->'profiles') is distinct from 'array'
     or jsonb_array_length(payload->'profiles') not between 1 and 10
     or exists(select from jsonb_array_elements(payload->'profiles') a where
       jsonb_typeof(a->'name') is distinct from 'string' or length(a->>'name') not between 1 and 36
       or jsonb_typeof(a->'enabled') is distinct from 'boolean' or jsonb_typeof(a->'liveOnly') is distinct from 'boolean'
       or jsonb_typeof(a->'alertRadiusKm') is distinct from 'number' or (a->>'alertRadiusKm')::numeric not between 0.5 and 50
       or jsonb_typeof(a->'radarCities') is distinct from 'array' or jsonb_typeof(a->'radarTerms') is distinct from 'array'
       or jsonb_typeof(a->'alertCategories') is distinct from 'array' or jsonb_array_length(a->'radarCities')>20
       or jsonb_array_length(a->'radarTerms')>50 or jsonb_array_length(a->'alertCategories')>100)
   then raise invalid_parameter_value;end if;
   if expected=0 then
    insert into radar_private.profiles(person,prefs) values(me,payload) on conflict do nothing returning rev into v;
   else
    update radar_private.profiles set prefs=payload,rev=rev+1 where person=me and rev=expected returning rev into v;
   end if;
   if v is null then raise exception 'conflict' using errcode='40001';end if;
 elsif action='subscribe' then
   if payload is null or length(payload::text)>2600 or not coalesce(
     payload->>'token' ~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$'
     or (payload->>'endpoint' ~ '^https://' and payload#>>'{keys,p256dh}' is not null and payload#>>'{keys,auth}' is not null),false)
     then raise invalid_parameter_value;end if;
   if (select count(*) from radar_private.devices where person=me)>=10 and not exists(select from radar_private.devices where person=me and destination=payload) then raise exception 'device_limit';end if;
   insert into radar_private.devices(person,destination) values(me,payload) on conflict(person,destination) do update set destination=excluded.destination returning id into device_id;
 elsif action='unsubscribe' then
   delete from radar_private.devices where person=me and id=(payload->>'id')::uuid;
 elsif action='matches' then
   insert into radar_private.events(person,listing)
    select me,i.id from public.items i where i.id in (select jsonb_array_elements_text(payload) limit 100)
    and i.status='active' and i.user_id is distinct from me and public.listing_visible(i.id) on conflict do nothing;
   return '{}';
 elsif action='open' then
   update radar_private.events set opened=true where person=me and listing=payload->>'id' and day=(select max(day) from radar_private.events where person=me and listing=payload->>'id');
   return '{}';
 elsif action='stats' then
   if not exists(select from listing_settings.editors where user_id=me) then raise insufficient_privilege;end if;
   return jsonb_build_object('accounts',(select count(*) from radar_private.profiles),
     'devices',(select count(*) from radar_private.devices),'matches',count(*),'opens',count(*) filter(where opened),
     'sent',(select count(*) from radar_private.jobs where outcome='sent' and created>=current_date-6))
     from radar_private.events where day>=current_date-6;
 elsif action<>'read' then raise invalid_parameter_value;end if;
 select prefs,rev into p,v from radar_private.profiles where person=me;
 return jsonb_build_object('prefs',p,'rev',coalesce(v,0),'device',device_id,
 'publicKey',(select vapid->>'publicKey' from radar_private.worker));
end $$;
revoke all on function public.radar_account from public,anon;
grant execute on function public.radar_account to authenticated;

create function radar_private.enqueue() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='active' and (tg_op='INSERT' or (new.confirmed_at is not null and new.confirmed_at is distinct from old.confirmed_at)) then
   insert into radar_private.jobs(device,listing,live)
    select d.id,new.id,tg_op='UPDATE' from radar_private.devices d join radar_private.profiles p using(person)
    where d.person is distinct from new.user_id and p.prefs->>'alertsEnabled'='true';
 end if;
 return new;
end $$;
create trigger radar_enqueue after insert or update of confirmed_at on public.items for each row execute function radar_private.enqueue();

create function public.radar_worker(secret uuid, task text, args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare w radar_private.worker; j radar_private.jobs; c jsonb; jobs jsonb;
begin
 select * into w from radar_private.worker;
 if secret is null or secret is distinct from w.nonce then raise insufficient_privilege;end if;
 if task='keys' then
   update radar_private.worker set vapid=args where vapid is null;
   return '{}';
 elsif task='finish' then
   update radar_private.jobs set outcome=args->>'outcome' where id=(args->>'id')::bigint and outcome is null returning * into j;
   if j.outcome='sent' then
     update radar_private.devices set sent=case when (last_sent at time zone 'Europe/Warsaw')::date=(now() at time zone 'Europe/Warsaw')::date then sent+1 else 1 end,last_sent=now() where id=j.device;
     insert into radar_private.events(person,listing) select person,j.listing from radar_private.devices where id=j.device on conflict do nothing;
   elsif j.outcome='gone' then delete from radar_private.devices where id=j.device;end if;
   return '{}';
 elsif task<>'claim' then raise invalid_parameter_value; end if;
 select public.listing_settings_read()->'settings' into c;

   with picked as (
     select distinct on (device) id from radar_private.jobs where outcome is null and attempts<3 and created>now()-interval '30 minutes'
       and (lease is null or lease<now()) order by device,id
   ), leased as (
     update radar_private.jobs set lease=now()+interval '90 seconds',attempts=attempts+1
     where id in (select id from picked order by id limit 50) and (lease is null or lease<now()) returning *
   )
   select jsonb_agg(jsonb_build_object('id',l.id,'live',l.live,'dest',d.destination,'prefs',p.prefs,
     'last',d.last_sent,'sent',d.sent,'item',jsonb_build_object('id',i.id,'title',i.title,'description',i.description,
     'category',i.category,'latitude',i.latitude,'longitude',i.longitude,'type',i.type,'confirmed',i.confirmed_at,'votes',i.taken_votes,'created',i.created_at)))
   into jobs from leased l join radar_private.devices d on d.id=l.device join radar_private.profiles p on p.person=d.person
   join public.items i on i.id=l.listing where i.status='active' and (i.expires_at is null or i.expires_at>now())
   and i.user_id is distinct from d.person and public.listing_visible(i.id)
   and not exists(select from public.member_blocks where (actor=d.person and target=i.user_id) or (actor=i.user_id and target=d.person))
 ; return jsonb_build_object('keys',w.vapid,'cfg',c,'jobs',jobs);
end $$;
revoke all on function public.radar_worker from public,anon,authenticated;
grant execute on function public.radar_worker to service_role;

create function radar_private.tick() returns void language plpgsql security definer set search_path='' as $$
declare w radar_private.worker;
begin
 delete from radar_private.events where day<current_date-6;
 delete from radar_private.jobs where created<now()-interval '7 days';
 if exists(select from radar_private.worker where vapid is null) or exists(select from radar_private.jobs where outcome is null and attempts<3 and created>now()-interval '30 minutes' and (lease is null or lease<now())) then
  update radar_private.worker set nonce=gen_random_uuid() returning * into w;
  perform net.http_post(url:=w.endpoint,headers:=jsonb_build_object('Content-Type','application/json','x-radar',w.nonce),body:='{}',timeout_milliseconds:=45000);
 end if;
end $$;
revoke all on all functions in schema radar_private from public,anon,authenticated;
select cron.schedule('radar-dispatch-v1','* * * * *','select radar_private.tick()');
