-- Run after chat_per_listing. All accounts, listings and messages are rolled back.
begin;
do $test$
declare
  owner_id_ uuid := gen_random_uuid();
  buyer uuid := gen_random_uuid();
  another uuid := gen_random_uuid();
  first_item text := gen_random_uuid()::text;
  second_item text := gen_random_uuid()::text;
  first_thread uuid;
  second_thread uuid;
  first_message text := gen_random_uuid()::text;
  m public.item_messages;
begin
  insert into auth.users(id,created_at,is_anonymous)
    values(owner_id_,now(),false),(buyer,now(),false),(another,now(),false);
  insert into public.items(id,user_id,title,author_name,category,type,latitude,longitude,photos,status,expires_at)
    values(first_item,owner_id_,'Fotel testowy','Ada','meble','oddam',52,21,array['https://example.org/a.jpg'],'active',now()+interval '3 hours'),
          (second_item,null,'Stół testowy','Ada','meble','oddam',52.1,21.1,array['https://example.org/b.jpg'],'active',now()+interval '3 hours');
  -- Assign the second fixture after insertion to respect the publisher cooldown.
  update public.items set user_id=owner_id_ where id=second_item;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',buyer,'is_anonymous',false)::text,true);
  set local role authenticated;
  m := public.send_member_message(first_message,'Pytanie o fotel',first_item,null,true,owner_id_);
  first_thread := m.conversation_id;
  assert first_thread is not null and m.item_id = first_item;
  m := public.send_member_message(gen_random_uuid()::text,'Pytanie o stół',second_item,null,true,owner_id_);
  second_thread := m.conversation_id;
  assert second_thread <> first_thread and m.item_id = second_item;
  m := public.send_member_message(first_message,'Pytanie o fotel',first_item,null,true,owner_id_);
  assert m.conversation_id = first_thread;
  assert (select count(*) from public.item_messages where conversation_id = first_thread) = 1;
  m := public.send_private_item_message(gen_random_uuid()::text,'Ponownie o fotel',first_item,null);
  assert m.conversation_id = first_thread;
  assert (select count(*) from public.item_conversations where owner_id = owner_id_ and requester_id = buyer) = 2;
  begin
    insert into public.item_messages(id,item_id,conversation_id,user_id,recipient_id,sender_id,sender_name,sender_provider,text)
      values(gen_random_uuid()::text,second_item,first_thread,buyer,owner_id_,buyer::text,'Sąsiad','email','Nieprawidłowy wątek');
    raise exception 'cross-listing insert accepted';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id_,'is_anonymous',false)::text,true);
  assert (public.inbox_counts(owner_id_)->>'messages')::int = 3;
  perform public.inbox_counts(owner_id_,(select id from public.item_messages where conversation_id=first_thread order by created_at desc,id desc limit 1));
  assert (public.inbox_counts(owner_id_)->>'messages')::int = 1;
  m := public.send_member_message(gen_random_uuid()::text,'Stół jest dostępny',null,second_thread);
  assert m.conversation_id = second_thread and m.recipient_id = buyer and m.item_id is null;
  assert (select count(*) from public.item_messages where conversation_id = second_thread) = 2;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',another,'is_anonymous',false)::text,true);
  assert not exists(select from public.item_conversations where id in (first_thread,second_thread));
  m := public.send_member_message(gen_random_uuid()::text,'Pytanie innej osoby',first_item,null,true,owner_id_);
  assert m.conversation_id not in (first_thread,second_thread);
  reset role;
end $test$;
select true as separate_threads;
rollback;
