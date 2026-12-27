-- Run inside a rollback-only transaction on a development database.
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 sid uuid:=gen_random_uuid();
 m public.item_messages; thread uuid; reverse_thread uuid;
begin
 insert into auth.users(id,created_at,is_anonymous) values(a,now(),false),(b,now(),false),(c,now(),false);
 insert into auth.sessions(id,user_id,created_at) values(sid,c,now());
 insert into public.items(id,user_id,title,author_name,category,type,latitude,longitude,photos)
 values(a::text,a,'Fotel','Ada','meble','oddam',52,21,array['https://example.org/a.jpg']),
 (b::text,b,'Stół','Bartek','meble','oddam',52,21,array['https://example.org/b.jpg']);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'is_anonymous',false)::text,true);
 set local role authenticated;
 insert into public.member_profiles(display_name,town) values('Ada','Łódź');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'is_anonymous',false)::text,true);
 assert (public.member_card(a)->>'town')='Łódź';
 assert not exists(select from public.member_profiles where id=a);
 m:=public.send_member_message(gen_random_uuid()::text,'Profil',a::text,null,false,a);
 assert m.listing_title is null and m.item_id is null;
 thread:=m.conversation_id;
 m:=public.send_member_message(gen_random_uuid()::text,'Z ogłoszenia',a::text,null,true,a);
 assert m.listing_title='Fotel' and m.listing_photo='https://example.org/a.jpg' and m.conversation_id=thread;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'is_anonymous',false)::text,true);
 m:=public.send_member_message(gen_random_uuid()::text,'W drugą stronę',b::text,null,true,b);
 reverse_thread:=m.conversation_id;
 assert reverse_thread<>thread;
 m:=public.send_private_item_message(gen_random_uuid()::text,'Stara wersja',b::text,null);
 assert m.conversation_id=reverse_thread and m.listing_title='Stół';
 m:=public.send_private_item_message(gen_random_uuid()::text,'Odpowiedź',null,thread);
 assert m.conversation_id=thread and m.listing_title is null;
 update public.items set status='taken' where id=a::text;
 insert into public.pickup_confirmations values(a::text,b);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',c,'is_anonymous',false)::text,true);
 begin
  insert into public.pickup_reviews(item_id,body) values(a::text,'Fałszywa opinia');
  raise exception 'unconfirmed review';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'is_anonymous',false)::text,true);
 insert into public.pickup_reviews(item_id,body) values(a::text,'Szybki odbiór');
 assert public.member_card(a)->'reviews'->>0='Szybki odbiór';
 assert public.member_card(a)->>'given'='1';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'is_anonymous',false)::text,true);
 update public.member_profiles set visible=false,contact=false where id=a;
 insert into public.problem_reports(body) values('Błąd ustawień profilu');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'is_anonymous',false)::text,true);
 assert public.member_card(a) is null;
 assert not exists(select from public.problem_reports where reporter=a);
 begin
  perform public.send_member_message(gen_random_uuid()::text,'Wyłączony kontakt',null,thread);
  raise exception 'disabled contact bypass';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'is_anonymous',false)::text,true);
 update public.member_profiles set visible=true,contact=true where id=a;
 insert into public.member_blocks(target,label) values(b,'Bartek');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'is_anonymous',false)::text,true);
 assert public.member_card(a) is null;
 assert not exists(select from public.item_messages where conversation_id=thread);
 begin
  perform public.send_member_message(gen_random_uuid()::text,'Test',null,thread);
  raise exception 'block bypass';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'is_anonymous',false)::text,true);
 delete from public.member_blocks where target=b;
 assert (select count(*) from public.item_messages where conversation_id=thread)=3;
 assert (select count(*) from public.item_messages where conversation_id=reverse_thread)=2;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',c,'session_id',sid,'is_anonymous',false)::text,true);
 assert not exists(select from public.item_messages where conversation_id=thread);
 begin
  perform public.erase_self('wrong');
  raise exception 'confirmation bypass';
 exception when insufficient_privilege then null;end;
 perform public.erase_self('USUŃ KONTO');
 reset role;
 assert not exists(select from auth.users where id=c);
 assert exists(select from auth.users where id=a);
 raise notice 'Member tests OK';
end $test$;
