create table radar_private.chat_devices(
 id uuid primary key default gen_random_uuid(),
 person uuid not null references auth.users on delete cascade,
 destination jsonb not null unique
);
create index chat_devices_person on radar_private.chat_devices(person);
create table radar_private.chat_dispatch(
 ticket uuid primary key, recipient uuid not null references auth.users on delete cascade,
 conversation uuid not null, created timestamptz default now()
);
revoke all on radar_private.chat_devices, radar_private.chat_dispatch from public,anon,authenticated;

create function public.chat_device(account uuid, previous uuid, destination jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if account is null or auth.uid() is distinct from account or not exists(
  select from auth.users where id=account and deleted_at is null and is_anonymous is not true
 ) then raise insufficient_privilege; end if;
 delete from radar_private.chat_devices where id=previous and person=account;
 if destination is null then return null; end if;
 if length(destination::text)>2000 or not coalesce(
  (jsonb_typeof(destination->'token')='string' and destination->>'token' ~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$')
  or (not destination?'token' and destination->>'endpoint' like 'https://%' and destination#>>'{keys,p256dh}' is not null and destination#>>'{keys,auth}' is not null),false)
 then raise invalid_parameter_value; end if;
 if (select count(*) from radar_private.chat_devices where person=account)>=10 then raise exception 'device_limit';end if;
 insert into radar_private.chat_devices(person,destination) values(account,destination)
 on conflict on constraint chat_devices_destination_key do update set person=excluded.person
 returning id into result;
 return result;
end $$;
revoke all on function public.chat_device from public,anon;
grant execute on function public.chat_device to authenticated;

create function radar_private.dispatch_chat() returns trigger language plpgsql security definer set search_path='' as $$
declare t uuid:=gen_random_uuid(); endpoint_url text;
begin
 if not exists(select from radar_private.chat_devices where person=new.recipient_id)
 or not exists(select from public.item_conversations c where c.id=new.conversation_id and
 ((c.owner_id=new.user_id and c.requester_id=new.recipient_id) or (c.requester_id=new.user_id and c.owner_id=new.recipient_id)))
 or new.user_id=new.recipient_id or exists(select from public.member_blocks where
 (actor=new.user_id and target=new.recipient_id) or (actor=new.recipient_id and target=new.user_id))
 then return new; end if;
 delete from radar_private.chat_dispatch where created<now()-interval '5 minutes';
 insert into radar_private.chat_dispatch(ticket,recipient,conversation) values(t,new.recipient_id,new.conversation_id);
 select replace(endpoint,'/radar-dispatch','/chat-dispatch') into endpoint_url from radar_private.worker;
 perform net.http_post(url:=endpoint_url,body:=jsonb_build_object('ticket',t),timeout_milliseconds:=25000);
 return new;
exception when others then
 raise warning 'chat dispatch failed %',sqlstate;
 return new;
end $$;
revoke all on function radar_private.dispatch_chat from public,anon,authenticated;
create trigger chat_push after insert on public.item_messages for each row execute function radar_private.dispatch_chat();

create function public.claim_chat_push(request_id uuid) returns jsonb language sql security definer set search_path='' as $$
 with job as (delete from radar_private.chat_dispatch where ticket=request_id and created>now()-interval '5 minutes' returning *)
 select jsonb_build_object('conversationId',conversation,'recipientId',recipient,
 'keys',(select vapid from radar_private.worker),
 'devices',(select jsonb_agg(destination) from radar_private.chat_devices where person=recipient)) from job
$$;
revoke all on function public.claim_chat_push from public,anon,authenticated;
grant execute on function public.claim_chat_push to service_role;
