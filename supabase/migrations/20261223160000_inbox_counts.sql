-- Store the last displayed message, never a client-provided timestamp.
create table radar_private.chat_reads(
 person uuid references auth.users on delete cascade,
 conversation uuid references public.item_conversations on delete cascade,
 seen_at timestamptz not null, message_id text not null,
 primary key(person,conversation)
);
create table radar_private.radar_reads(
 person uuid primary key references auth.users on delete cascade,
 seen_at timestamptz not null
);
revoke all on radar_private.chat_reads,radar_private.radar_reads from public,anon,authenticated;
create index if not exists item_messages_inbox_order on public.item_messages(recipient_id,conversation_id,created_at,id);

create function public.inbox_counts(account uuid, displayed_message text default null, radar_open boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); total bigint; alerts jsonb;
begin
 if me is null or me is distinct from account or coalesce(auth.jwt()->>'is_anonymous','false')!='false'
 then raise insufficient_privilege; end if;
 if displayed_message is not null then
   insert into radar_private.chat_reads as r(person,conversation,seen_at,message_id)
   select me,m.conversation_id,m.created_at,m.id from public.item_messages m
   join public.item_conversations c on c.id=m.conversation_id
   where m.id=displayed_message and me in (c.owner_id,c.requester_id)
     and me in (m.user_id,m.recipient_id)
   on conflict(person,conversation) do update set seen_at=excluded.seen_at,message_id=excluded.message_id
   where (r.seen_at,r.message_id)<(excluded.seen_at,excluded.message_id);
 end if;
 if radar_open then
   insert into radar_private.radar_reads as r values(me,now())
   on conflict(person) do update set seen_at=greatest(r.seen_at,excluded.seen_at);
 end if;
 select count(*) into total from public.item_messages m
 join public.item_conversations c on c.id=m.conversation_id
 left join radar_private.chat_reads r on r.person=me and r.conversation=c.id
 where m.recipient_id=me and me in (c.owner_id,c.requester_id)
 and (r.person is null or (m.created_at,m.id)>(r.seen_at,r.message_id))
 and not exists(select from public.member_blocks b where (b.actor=me and b.target=m.user_id) or (b.target=me and b.actor=m.user_id));
 select jsonb_agg(distinct j.listing) into alerts from radar_private.jobs j
 join radar_private.devices d on d.id=j.device
 where d.person=me and j.outcome='sent' and j.created>coalesce(
   (select seen_at from radar_private.radar_reads where person=me),now()-interval '7 days');
 return jsonb_build_object('messages',total,'radar',coalesce(alerts,'[]'::jsonb));
end $$;
revoke all on function public.inbox_counts from public,anon;
grant execute on function public.inbox_counts to authenticated;
