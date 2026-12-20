create or replace function listing_settings.with_rules(values_in jsonb) returns jsonb language sql immutable set search_path='' as $$ select '{"maxExtensions":3,"restoreDays":7,"photoCount":5,"photoMB":5,"titleLimit":80,"descriptionLimit":1000,"postGapSeconds":60,"streetPhoto":1,"giveawayPhoto":1,"confirmAfterHours":4,"confirmMeters":200,"confirmValidHours":2,"voteAgeHours":24,"guestVotes":0,"hideUnconfirmed":0,"highlightConfirmed":1,"searchKm":5,"duplicateMeters":50,"duplicateHours":6,"privacyMeters":300,"publishKm":10,"clusterPins":1,"showDistance":1,"warnLimit":3,"hideReports":3,"firstHours":24,"repeatDays":7,"firstReview":0,"spamFilter":1,"listingLinks":1,"guestLinks":1,"wordFilter":1}'::jsonb||values_in $$;
revoke all on function listing_settings.with_rules(jsonb) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.listing_settings_read()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('revision',revision,'settings',listing_settings.with_rules(settings),'platforms',platforms,
 'editable',exists(select 1 from listing_settings.editors where user_id=auth.uid()))
 from listing_settings.config where singleton
$function$
;
CREATE OR REPLACE FUNCTION public.listing_settings_save(expected_revision integer, proposed jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare next_revision integer;
begin
 if not exists(select 1 from listing_settings.editors where user_id=auth.uid()) then
  raise insufficient_privilege using message='Settings editor required';
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=21 and not proposed ?| array['maxExtensions','restoreDays','photoCount','photoMB','titleLimit','descriptionLimit','postGapSeconds','streetPhoto','giveawayPhoto','confirmAfterHours','confirmMeters','confirmValidHours','voteAgeHours','guestVotes','hideUnconfirmed','highlightConfirmed','searchKm','duplicateMeters','duplicateHours','privacyMeters','publishKm','clusterPins','showDistance','warnLimit','hideReports','firstHours','repeatDays','firstReview','spamFilter','listingLinks','guestLinks','wordFilter'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=30 and not proposed ?| array['confirmAfterHours','confirmMeters','confirmValidHours','voteAgeHours','guestVotes','hideUnconfirmed','highlightConfirmed'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=37 and not proposed ?| array['searchKm'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=44 and not proposed ?| array['warnLimit'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if jsonb_typeof(proposed) is distinct from 'object' or
 (select count(*) from jsonb_object_keys(proposed)) <> 53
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
('adPauseSeconds',0,120),
('maxExtensions',0,10),
('restoreDays',1,90),
('photoCount',1,15),
('photoMB',1,5),
('titleLimit',30,150),
('descriptionLimit',100,5000),
('postGapSeconds',0,600),
('streetPhoto',0,1),
('giveawayPhoto',0,1),
('confirmAfterHours',1,24),
('confirmMeters',50,1000),
('confirmValidHours',1,12),
('voteAgeHours',0,168),
('guestVotes',0,1),
('hideUnconfirmed',0,1),
('highlightConfirmed',0,1),
('searchKm',1,50),
('duplicateMeters',10,500),
('duplicateHours',1,48),
('privacyMeters',100,2000),
('publishKm',1,100),
('clusterPins',0,1),
('showDistance',0,1),
('warnLimit',1,10),
('hideReports',2,20),
('firstHours',1,168),
('repeatDays',1,90),
('firstReview',0,1),
('spamFilter',0,1),
('listingLinks',0,1),
('guestLinks',0,1),
('wordFilter',0,1)) as bounds(k,lo,hi)
 where jsonb_typeof(proposed->k) is distinct from 'number' or (proposed->>k) !~ '^[0-9]+$' or (proposed->>k)::int not between lo and hi)
 then raise invalid_parameter_value using message='Invalid settings'; end if;
 update listing_settings.config set settings=proposed,revision=revision+1
 where singleton and revision=expected_revision returning revision into next_revision;
 if not found then raise exception 'Revision conflict' using errcode='40001'; end if;
 return public.listing_settings_read();
end $function$
;
create or replace function account_moderation.console(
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
        or (decision='restrict' and (expiry is not null or days is null or days not in (0,1,7,30,90)))
        or char_length(btrim(coalesce(explanation,''))) not between 5 and 500
      then raise invalid_parameter_value; end if;
      insert into account_moderation.events(actor,target,action,reason,until_at)
        values(me,subject,decision,btrim(explanation),case when decision='restrict'
          then case when days=0 then 'infinity'::timestamptz else now()+make_interval(days=>days) end end);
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


insert into account_moderation.operators(id)
 select e.user_id from listing_settings.editors e join public.admin_users a using(user_id)
 join auth.users u on u.id=e.user_id where raw_app_meta_data->>'role'='admin' and u.email_confirmed_at is not null
 on conflict do nothing;

create function account_moderation.escalate() returns trigger language plpgsql security definer set search_path='' as $$
declare c jsonb; last_id bigint; duration interval;
begin
 select listing_settings.with_rules(settings) into c from listing_settings.config where singleton;
 select max(id) into last_id from account_moderation.events where target=new.target and action in ('restrict','restore');
 if account_moderation.restricted_until(new.target) is null and
 (select count(*) from account_moderation.events where target=new.target and id>coalesce(last_id,0) and action='warn') >= (c->>'warnLimit')::int then
 duration:=case when last_id is null then make_interval(hours=>(c->>'firstHours')::int) else make_interval(days=>(c->>'repeatDays')::int) end;
 insert into account_moderation.events(actor,target,action,reason,until_at) values(new.actor,new.target,'restrict','Osiągnięto limit ostrzeżeń.',now()+duration);
 end if;
 return new;
end $$;
create trigger escalate_warnings after insert on account_moderation.events for each row when(new.action='warn') execute function account_moderation.escalate();

create table listing_settings.filters(singleton boolean primary key default true check(singleton), words text not null default '',domains text not null default '', version int not null default 1);
insert into listing_settings.filters default values;
create table listing_settings.review(item text primary key references public.items(id) on delete cascade, why text not null, added timestamptz default now());
alter table listing_settings.review enable row level security;
alter table listing_settings.filters enable row level security;
revoke all on listing_settings.review,listing_settings.filters from anon,authenticated,public;
create function public.listing_visible(listing text) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select from listing_settings.review where item=listing)
$$;
revoke all on function public.listing_visible from public;
grant execute on function public.listing_visible to anon,authenticated;
create policy review_visibility on public.items as restrictive for select to anon,authenticated using(public.listing_visible(id));

create function public.review_console(expected int default null, new_words text default null,new_domains text default null, listing text default null, decision text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from listing_settings.editors where user_id=auth.uid()) then raise insufficient_privilege;end if;
 if expected is not null then
  if length(new_words)>4000 or length(new_domains)>4000 or exists(select from regexp_split_to_table(lower(new_domains),E'\n') d where trim(d)<>'' and trim(d)!~'^[a-z0-9-]+([.][a-z0-9-]+)+$') then raise exception 'invalid_list';end if;
  update listing_settings.filters set words=lower(trim(new_words)),domains=lower(trim(new_domains)),version=version+1 where version=expected;
  if not found then raise exception 'conflict';end if;
 end if;
 if listing is not null then
  if decision is null or decision not in ('allow','reject') then raise invalid_parameter_value;end if;
  perform 1 from public.items where id=listing for update;
  delete from listing_settings.review where item=listing;
  if not found then raise exception 'conflict';end if;
  update public.item_reports set status=case when decision='allow' then 'dismissed' else 'action_taken' end,reviewed_at=now(),reviewed_by=auth.uid() where item_id=listing and status='pending';
  if decision='reject' then update public.items set status='expired' where id=listing;
   insert into listing_settings.review(item,why) values(listing,'rejected'); end if;
 end if;
 return (select to_jsonb(f)||jsonb_build_object('queue',coalesce((select jsonb_agg(q) from
 (select id,title,description,photos,why from listing_settings.review join public.items on item=id where why<>'rejected' order by added limit 50) q),'[]'::jsonb)) from listing_settings.filters f);
end $$;
revoke all on function public.review_console from public,anon;
grant execute on function public.review_console to authenticated;

alter table public.item_reports add column verified_reporter uuid;
create function listing_settings.report_identity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.verified_reporter:=case when auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')<>'true' then auth.uid() end;
 return new;
end $$;
create trigger assign_reporter before insert on public.item_reports for each row execute function listing_settings.report_identity();

create function listing_settings.queue_review() returns trigger language plpgsql security definer set search_path='' as $$
declare c jsonb;
begin
 select listing_settings.with_rules(settings) into c from listing_settings.config where singleton;
 if tg_table_name='items' then
  if c->>'firstReview'='1' and new.user_id is not null then
   perform pg_advisory_xact_lock(hashtext(new.user_id::text));
   if not exists(select from public.items where user_id=new.user_id and id<>new.id and public.listing_visible(id)) then
    insert into listing_settings.review(item,why) values(new.id,'Pierwsza oferta');
   end if;
  end if;
 else
  perform pg_advisory_xact_lock(hashtext(new.item_id));
  if (select count(distinct verified_reporter) from public.item_reports where item_id=new.item_id and status='pending') >= (c->>'hideReports')::int then
    insert into listing_settings.review(item,why) values(new.item_id,'Zgłoszenia użytkowników') on conflict do nothing;
  end if;
 end if;
 return new;
end $$;
create trigger first_review after insert on public.items for each row execute function listing_settings.queue_review();
create trigger report_review after insert on public.item_reports for each row execute function listing_settings.queue_review();

create function listing_settings.filter_text() returns trigger language plpgsql security definer set search_path='' as $$
declare c jsonb; f listing_settings.filters; body text; contact text; guest boolean; has_link text:='(https?://|www[.]|[[:alnum:]-]+[.][[:alpha:]]{2,}([/:?#]|[[:space:]]|$))';
begin
 select listing_settings.with_rules(settings) into c from listing_settings.config where singleton;
 select * into f from listing_settings.filters;
 guest:=auth.uid() is null or auth.jwt()->>'is_anonymous'='true';
 if tg_table_name='item_messages' then body:=new.text;contact:=body;
 elsif tg_table_name='items' then body:=concat_ws(' ',new.title,new.description,new.contact_info,new.address);
 else body:=concat_ws(' ',new.title,new.content,new.contact_info);contact:=new.contact_info;
 end if;
 body:=lower(body);
 if (tg_table_name<>'item_messages' and c->>'listingLinks'='1' and body~has_link) or
 (guest and c->>'guestLinks'='1' and contact~*has_link) then raise exception 'links_blocked';end if;
 if c->>'spamFilter'='1' and body~'([[:alnum:]])\1{9,}|\m([[:alnum:]]{2,})([[:space:]]+\2){4,}\M' then raise exception 'spam_blocked';end if;
 if c->>'wordFilter'='1' and exists(select from regexp_split_to_table(f.words,E'\n') w where trim(w)<>'' and
 strpos(' '||regexp_replace(body,'[^[:alnum:]]+',' ','g')||' ',' '||regexp_replace(trim(w),'[^[:alnum:]]+',' ','g')||' ')>0) then raise exception 'words_blocked';end if;
 if exists(select from regexp_split_to_table(f.domains,E'\n') d where trim(d)<>'' and body~('(^|[^a-z0-9-])'||replace(trim(d),'.','[.]')||'([^a-z0-9-]|$)')) then raise exception 'domain_blocked';end if;
 return new;
end $$;
create trigger text_filter before insert or update of title,description,contact_info,address on public.items for each row execute function listing_settings.filter_text();
create trigger text_filter before insert or update of title,content,contact_info on public.board_posts for each row execute function listing_settings.filter_text();
create trigger text_filter before insert or update of text on public.item_messages for each row execute function listing_settings.filter_text();
revoke all on function listing_settings.filter_text,listing_settings.report_identity,listing_settings.queue_review,account_moderation.escalate from public,anon,authenticated;
