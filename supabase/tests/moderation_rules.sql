-- Run only against a fresh test database with an operator and default rules.
begin;
do $$ declare me uuid; person uuid:=gen_random_uuid(); begin
 select id into me from account_moderation.operators limit 1;
 if me is null then raise exception 'operator missing';end if;
 begin perform public.review_console();raise exception 'unauthorized';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',me::text,true);
 perform public.review_console(1,'zakazane','domena.pl');
 begin insert into public.items(id,type,title,description,category,photos,latitude,longitude,status,expires_at,user_id) values ('neg','wystawka','www.test.pl','Test','inne',array['test'],51.2,22.5,'active',now()+interval '3 hours',null); raise exception 'miss_links_blocked';exception when others then if sqlerrm<>'links_blocked' then raise;end if;end; begin insert into public.items(id,type,title,description,category,photos,latitude,longitude,status,expires_at,user_id) values ('neg','wystawka','Oto zakazane słowo','Test','inne',array['test'],51.2,22.5,'active',now()+interval '3 hours',null); raise exception 'miss_words_blocked';exception when others then if sqlerrm<>'words_blocked' then raise;end if;end; begin insert into public.items(id,type,title,description,category,photos,latitude,longitude,status,expires_at,user_id) values ('neg','wystawka','aaaaaaaaaaaaa','Test','inne',array['test'],51.2,22.5,'active',now()+interval '3 hours',null); raise exception 'miss_spam_blocked';exception when others then if sqlerrm<>'spam_blocked' then raise;end if;end;
 update listing_settings.config set settings=settings||'{"firstReview":1,"postGapSeconds":0,"listingLinks":0,"hideReports":2,"warnLimit":2}';
 begin insert into public.items(id,type,title,description,category,photos,latitude,longitude,status,expires_at,user_id) values ('neg','wystawka','www.domena.pl','Test','inne',array['test'],51.2,22.5,'active',now()+interval '3 hours',null); raise exception 'miss_domain_blocked';exception when others then if sqlerrm<>'domain_blocked' then raise;end if;end;
 insert into auth.users(id) values(person);
 perform set_config('request.jwt.claim.sub',person::text,true);
 insert into public.items(id,type,title,description,category,photos,latitude,longitude,status,expires_at,user_id) values ('first','wystawka','Oferta testowa','Test','inne',array['test'],51.2,22.5,'active',now()+interval '3 hours',person);
 if public.listing_visible('first') then raise exception 'first review';end if;
 perform set_config('request.jwt.claim.sub',me::text,true);
 perform public.review_console(listing=>'first',decision=>'allow');
 insert into public.item_reports(id,item_id,reporter_key,reason,status) values('r1','first','key1','test','pending'),('r2','first','key2','test','pending');
 if not public.listing_visible('first') then raise exception 'double vote';end if;
 perform set_config('request.jwt.claim.sub',person::text,true);
 insert into public.item_reports(id,item_id,reporter_key,reason,status) values('r3','first','key3','test','pending');
 if public.listing_visible('first') then raise exception 'no hide';end if;
 perform set_config('request.jwt.claim.sub',me::text,true);
 perform public.review_console(listing=>'first',decision=>'reject');
 for i in 1..2 loop
 insert into account_moderation.events(actor,target,action,reason) values(me,person,'warn','Próba');
 insert into account_moderation.events(actor,target,action,reason) values(me,person,'warn','Próba');
 if account_moderation.restricted_until(person) is distinct from now()+(case when i=1 then interval '24 hours' else interval '7 days' end) then raise exception 'escalation';end if;
 insert into account_moderation.events(actor,target,action,reason) values(me,person,'restore','Próba');
 end loop;
end $$;select 'pass D' as result;rollback;
