-- One versioned, public, numeric configuration. No account data in the public payload.
create schema if not exists listing_settings;
revoke all on schema listing_settings from public, anon, authenticated;
create table listing_settings.editors(user_id uuid primary key references auth.users(id) on delete cascade);
create table listing_settings.config(
 singleton boolean primary key default true check(singleton),
 revision integer not null default 1,
 settings jsonb not null
);
alter table listing_settings.config enable row level security;
alter table listing_settings.editors enable row level security;
revoke all on all tables in schema listing_settings from public, anon, authenticated;
insert into listing_settings.config(settings) values ('{"autoExpireHours":12,"autoExpireOddamDays":30,"extensionHours":2,"boardDays":14,"reminderHours":24,"expiringWindowHours":48,"guestDaily":5,"accountDaily":15,"guestActive":5,"accountActive":30,"voteThreshold":2,"reportDaily":10,"radiusKm":50,"markers":100,"messageLength":1000,"messagesMinute":20,"quietStart":22,"quietEnd":8,"alertMinutes":15,"bannerIntervalSeconds":5,"adPauseSeconds":0}');

create function public.listing_settings_read() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('revision',revision,'settings',settings,
 'editable',exists(select 1 from listing_settings.editors where user_id=auth.uid()))
 from listing_settings.config where singleton
$$;
revoke all on function public.listing_settings_read() from public;
grant execute on function public.listing_settings_read() to anon,authenticated;

create function public.listing_settings_save(expected_revision integer, proposed jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare next_revision integer;
begin
 if not exists(select 1 from listing_settings.editors where user_id=auth.uid()) then
  raise insufficient_privilege using message='Settings editor required';
 end if;
 if jsonb_typeof(proposed) is distinct from 'object' or
 (select count(*) from jsonb_object_keys(proposed)) <> 21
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
('adPauseSeconds',0,120)) as bounds(k,lo,hi)
 where jsonb_typeof(proposed->k) is distinct from 'number' or (proposed->>k) !~ '^[0-9]+$' or (proposed->>k)::int not between lo and hi)
 then raise invalid_parameter_value using message='Invalid settings'; end if;
 update listing_settings.config set settings=proposed,revision=revision+1
 where singleton and revision=expected_revision returning revision into next_revision;
 if not found then raise exception 'Revision conflict' using errcode='40001'; end if;
 return public.listing_settings_read();
end $$;
revoke all on function public.listing_settings_save(integer,jsonb) from public,anon;
grant execute on function public.listing_settings_save(integer,jsonb) to authenticated;
