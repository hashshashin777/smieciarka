-- Test database only. Expected visible_from_anon = 0 and result = pass.
begin;
create temp table board_posts(title text,content text,contact_info text);
create trigger text_filter before insert on board_posts for each row execute function listing_settings.filter_text();
create temp table item_messages("text" text);
create trigger text_filter before insert on item_messages for each row execute function listing_settings.filter_text();
do $$ begin
 perform set_config('request.jwt.claim.sub',(select id::text from account_moderation.operators limit 1),true);
 update listing_settings.config set revision=revision+1,settings=settings||'{"listingLinks":0,"guestLinks":1}'; perform set_config('request.jwt.claim.sub','',true);
 begin insert into board_posts values('Próba','Test','strona.pl');raise exception 'guest';exception when others then if sqlerrm<>'links_blocked' then raise;end if;end;
 begin insert into item_messages values('link https://strona.pl');raise exception 'guest msg';exception when others then if sqlerrm<>'links_blocked' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',(select id::text from account_moderation.operators limit 1),true);
 update listing_settings.config set revision=revision+1,settings=settings||'{"guestLinks":0}'; perform set_config('request.jwt.claim.sub','',true);
 insert into board_posts values('Próba','Test','strona.pl');
 insert into item_messages values('link https://strona.pl');
 begin insert into item_messages values('kup kup kup kup kup');raise exception 'spam';exception when others then if sqlerrm<>'spam_blocked' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',(select id::text from account_moderation.operators limit 1),true);
 update listing_settings.config set revision=revision+1,settings=settings||'{"spamFilter":0}'; perform set_config('request.jwt.claim.sub','',true);
 insert into item_messages values('kup kup kup kup kup');
 end $$;
 insert into public.items(id,type,title,description,category,photos,latitude,longitude,status,expires_at,user_id) values ('hidden','wystawka','Próba C','Test','inne',array['test'],51.2,22.5,'active',now()+interval '3 hours',null); insert into listing_settings.review(item,why) values('hidden','test');
 set local role anon;
 select count(*) as visible_from_anon from public.items where id='hidden'; rollback;
begin;
do $$ begin insert into public.items(id,type,title,description,category,photos,latitude,longitude,status,expires_at,user_id) values ('test-c1','wystawka','Próba C','Test','inne',array['test'],51.2,22.5,'active',now()+interval '3 hours',null); begin insert into public.items(id,type,title,description,category,photos,latitude,longitude,status,expires_at,user_id) values ('test-c2','wystawka','próba c','Test','inne',array['test'],51.2001,22.5,'active',now()+interval '3 hours',null); raise exception 'miss';exception when others then if sqlerrm<>'duplicate_pin' then raise;end if;end;insert into public.items(id,type,title,description,category,photos,latitude,longitude,status,expires_at,user_id) values ('test-c3','wystawka','próba c','Test','inne',array['test'],51.21,22.5,'active',now()+interval '3 hours',null); end $$;
do $$ declare cfg jsonb; rev int; begin
 select revision,listing_settings.with_rules(settings) into rev,cfg from listing_settings.config where singleton;
 perform set_config('request.jwt.claim.sub',(select user_id::text from listing_settings.editors limit 1),true);
 perform public.listing_settings_save(rev,cfg||'{"searchKm":12}');
 if public.listing_settings_read()->'settings'->>'searchKm'<>'12' then raise exception 'save';end if;
 begin perform public.listing_settings_save(rev+1,cfg||'{"duplicateMeters":8}'); raise exception 'range'; exception when invalid_parameter_value then null;end;
end $$;
select 'pass' as result; rollback;
