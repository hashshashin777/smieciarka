-- Development DB only. Run in psql from this file against the original private chat schema.
\set ON_ERROR_STOP on
begin;
-- Fixture for an upgrade from the original per-listing chat schema.
create temporary table upgrade_pair as select gen_random_uuid() a,gen_random_uuid() b;
insert into auth.users(id,is_anonymous,created_at) select a,false,now() from upgrade_pair union all select b,false,now() from upgrade_pair;
insert into public.items(id,user_id,title,category,type,latitude,longitude) select id::text,id,'Krzesło','meble','oddam',52,21 from (select a id from upgrade_pair union all select b from upgrade_pair) u;
insert into public.item_conversations(item_id,owner_id,requester_id,item_title,owner_name,requester_name)
 select a::text,a,b,'Krzesło','A','B' from upgrade_pair union all select b::text,b,a,'Krzesło','B','A' from upgrade_pair;
insert into public.item_messages(id,item_id,conversation_id,user_id,recipient_id,sender_id,sender_name,text)
 select gen_random_uuid()::text,item_id,id,requester_id,owner_id,requester_id::text,requester_name,'Historia'
 from public.item_conversations,upgrade_pair where owner_id in (a,b);
\ir ../migrations/20261218000100_member_accounts.sql
do $test$
begin
 assert (select count(*) from public.item_conversations,upgrade_pair where owner_id in (a,b))=1;
 assert (select count(distinct conversation_id)=1 and count(*)=2 from public.item_messages,upgrade_pair where user_id in (a,b));
 delete from public.items using upgrade_pair where user_id in (a,b);
 assert (select count(*)=2 from public.item_messages,upgrade_pair where user_id in (a,b));
 raise notice 'Upgrade OK';
end $test$;
\ir ../migrations/20261224080000_chat_per_listing.sql
\ir member_accounts.sql
rollback;
