begin;do $$ declare op uuid; rev int; p uuid:=gen_random_uuid(); b jsonb;begin
 select id into strict op from account_moderation.operators join listing_settings.editors on user_id=id limit 1;
 insert into auth.users(id) values(p);
 insert into public.board_posts(id,title,content,tag,author_name,user_id) values(p::text,'Test K','Test roli','info',p::text,p);
 perform set_config('request.jwt.claim.sub',op::text,true);
 set local role authenticated;
 b:=public.moderation_scope('create',jsonb_build_object('name',p::text,'subject',p,'scope','all','duration','permanent','reason','Test'));
 if not public.moderation_scope('list','{}') @> jsonb_build_array(b) then raise exception 'missing block';end if;
 perform public.moderation_scope('revoke',b);
 rev:=(public.listing_settings_read()->>'revision')::int;
 perform public.ad_calendar_save(rev,'home','{"status":"draft"}');
 if public.listing_settings_history(null)->0->'current_values'->'calendar'->'home'->>'status' is distinct from 'draft' then raise exception 'history api';end if;
 perform public.restore_ad_slot(rev+1,rev+1,'home');
 reset role;
end $$;select 'pass authenticated' result;rollback;
