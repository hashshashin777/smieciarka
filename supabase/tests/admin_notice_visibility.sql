begin;
do $$ declare op uuid; postid text:='admin-notice-'||gen_random_uuid(); begin
 select id into strict op from account_moderation.operators join listing_settings.editors on user_id=id limit 1;
 perform set_config('request.jwt.claim.sub',op::text,true);
 perform set_config('request.headers','{"x-client-info":"wystawka/web"}',true);
 set local role authenticated;
 insert into public.board_posts(id,title,content,tag,author_name,user_id,location_area,likes_count,created_at)
 values(postid,'Test K','Próba widoczności komunikatu','info','Administrator Wystawki',op,'Cała społeczność',0,now());
 reset role;
 perform set_config('request.jwt.claim.sub','',true);
 set local role anon;
 if not exists(select from public.board_posts where id=postid and title='Test K') then raise exception 'missing';end if;
 reset role;
end $$;
select 'pass notice' result;
rollback;
