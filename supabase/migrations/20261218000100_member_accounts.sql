-- Apply after the private chat section of supabase_schema.sql.
create schema if not exists account_private;
revoke all on schema account_private from public;
grant usage on schema account_private to anon, authenticated;


-- Retain pre-release definitions only. No account or message data is copied.
create table account_private.prior_definitions as
 select 'legacy_rpc' as name, pg_get_functiondef('public.send_private_item_message(text,text,text,uuid)'::regprocedure) as definition
 union all select policyname,with_check from pg_policies where schemaname='public' and policyname in
 ('Requester starts a conversation with the owner','Participants send to the other participant')
 union all select conname,pg_get_constraintdef(oid) from pg_constraint where conrelid in
 ('public.item_messages'::regclass,'public.item_conversations'::regclass) and conname in ('item_conversations_item_id_fkey','item_messages_item_id_fkey');
revoke all on account_private.prior_definitions from public,anon,authenticated;
alter table account_private.prior_definitions enable row level security;
do $preflight$
begin
 if (select count(*) from account_private.prior_definitions where definition is not null)<>5 then
  raise exception 'Unexpected legacy chat definitions';
 end if;
end $preflight$;

create table public.member_profiles (
 id uuid primary key default auth.uid() references auth.users on delete cascade,
 display_name text check (length(trim(display_name)) between 2 and 60 and display_name not like '%@%'),
 town text check(length(town)<=80),
 bio text check(length(bio)<=320),
 avatar text check(length(avatar)<=350000 and avatar ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$'),
 visible boolean not null default true,
 contact boolean not null default true
);
create table public.member_blocks (
 actor uuid default auth.uid() references auth.users on delete cascade,
 target uuid references auth.users on delete cascade,
 label text not null check(length(label)<=80),
 primary key(actor,target), check(actor<>target)
);
create index member_blocks_target on public.member_blocks(target,actor);
create table public.problem_reports (
 id uuid primary key default gen_random_uuid(),
 reporter uuid not null default auth.uid() references auth.users on delete cascade,
 body text not null check(length(trim(body)) between 5 and 2000),
 created_at timestamptz not null default now()
);
-- Only a trusted pickup workflow may publish a review.
create table public.pickup_reviews (
 item_id text primary key references public.items on delete cascade,
 body text not null check(length(trim(body)) between 1 and 500),
 published_at timestamptz not null default now()
);
alter table public.member_profiles enable row level security;
alter table public.member_blocks enable row level security;
alter table public.problem_reports enable row level security;
alter table public.pickup_reviews enable row level security;
revoke all on public.member_profiles,public.member_blocks,public.problem_reports,public.pickup_reviews from public,anon,authenticated;
grant select,insert,update on public.member_profiles to authenticated;
grant select,insert,delete on public.member_blocks to authenticated;
grant select on public.problem_reports to authenticated;
create policy support_reads on public.problem_reports for select to authenticated
 using (exists(select from public.admin_users where user_id=auth.uid()));
grant insert(body) on public.problem_reports to authenticated;
create policy manage_profile on public.member_profiles for all to authenticated
 using (id=auth.uid() and auth.jwt()->>'is_anonymous'='false')
 with check (id=auth.uid() and auth.jwt()->>'is_anonymous'='false');
create policy manage_blocks on public.member_blocks for all to authenticated
 using (actor=auth.uid() and auth.jwt()->>'is_anonymous'='false')
 with check (actor=auth.uid() and auth.jwt()->>'is_anonymous'='false');
create policy report_problem on public.problem_reports for insert to authenticated
 with check(reporter=auth.uid() and auth.jwt()->>'is_anonymous'='false');

create function account_private.blocked(peer uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.member_blocks where (actor,target) in ((auth.uid(),peer),(peer,auth.uid())))
$$;
create function account_private.contactable(peer uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not account_private.blocked(peer)
 and not exists(select from public.member_profiles where id=peer and not contact)
$$;
create function account_private.card(peer uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('visible',coalesce(p.visible,true),'display_name',p.display_name,'town',p.town,'bio',p.bio,'avatar',p.avatar,
 'since',to_char(u.created_at,'YYYY-MM'),'contact',coalesce(p.contact,true),
 'given',(select count(*) from public.items where user_id=peer and type='oddam' and status='taken'),
 'reviews',(select jsonb_agg(r.body order by r.published_at desc) from public.pickup_reviews r
 join public.items i on i.id=r.item_id where i.user_id=peer and i.type='oddam' and i.status='taken'))
 from auth.users u left join public.member_profiles p on p.id=u.id
 where u.id=peer and not u.is_anonymous and not account_private.blocked(peer)
 and (peer=auth.uid() or (coalesce(p.visible,true) and exists(select from public.items where user_id=peer and status in ('active','taken'))))
$$;
revoke execute on all functions in schema account_private from public;
grant execute on function account_private.card(uuid),account_private.blocked(uuid) to anon,authenticated;
grant execute on function account_private.contactable(uuid) to authenticated;
create function public.member_card(peer uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select account_private.card(peer)
$$;
grant execute on function public.member_card(uuid) to anon,authenticated;
create policy personal_item_block on public.items as restrictive for select to authenticated using(not account_private.blocked(user_id));
create policy personal_board_block on public.board_posts as restrictive for select to authenticated using(not account_private.blocked(user_id));

alter table public.item_conversations drop constraint item_conversations_item_id_fkey,
 alter item_id drop not null, add foreign key(item_id) references public.items on delete set null;
alter table public.item_messages drop constraint item_messages_item_id_fkey,
 alter item_id drop not null, add foreign key(item_id) references public.items on delete set null,
 add column listing_title text, add column listing_photo text;
update public.item_messages m set listing_title=i.title,listing_photo=i.photos[1]
 from public.items i where i.id=m.item_id and m.conversation_id is not null;
create temporary table merged_threads on commit drop as
 select id,first_value(id) over(partition by least(owner_id,requester_id),greatest(owner_id,requester_id)
 order by created_at,id) as canonical from public.item_conversations;
update public.item_messages m set conversation_id=t.canonical from merged_threads t
 where m.conversation_id=t.id and t.id<>t.canonical;
delete from public.item_conversations c using merged_threads t where c.id=t.id and t.id<>t.canonical;
create unique index conversation_pair on public.item_conversations(least(owner_id,requester_id),greatest(owner_id,requester_id));
create policy block_threads on public.item_conversations as restrictive for select to authenticated
 using(not account_private.blocked(case when auth.uid()=owner_id then requester_id else owner_id end));
DROP POLICY IF EXISTS "Requester starts a conversation with the owner" ON public.item_conversations;
CREATE POLICY "Requester starts a conversation with the owner"
  ON public.item_conversations FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT auth.jwt()) ->> 'is_anonymous', 'false') = 'false'
    AND requester_id = (SELECT auth.uid())
    AND requester_name = coalesce((select display_name from public.member_profiles where id=auth.uid()),'Sąsiad')
    AND EXISTS (
      SELECT 1 FROM public.items AS listing
      WHERE listing.id = item_id
        AND listing.user_id = owner_id
        AND listing.status IN ('active', 'taken')
        AND listing.title = item_title
        AND COALESCE(NULLIF(BTRIM(listing.author_name), ''), 'Autor ogłoszenia') = owner_name
    )
  );

create policy block_start on public.item_conversations as restrictive for insert to authenticated
 with check(account_private.contactable(owner_id));
create policy block_send on public.item_messages as restrictive for insert to authenticated
 with check(account_private.contactable(recipient_id));
create function account_private.attach_listing() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.item_id is not null then
  select title,photos[1] into new.listing_title,new.listing_photo from public.items
   where id=new.item_id and user_id=new.recipient_id and status in ('active','taken');
  if not found then raise insufficient_privilege; end if;
 end if;
 return new;
end $$;
create trigger attach_listing before insert on public.item_messages for each row execute function account_private.attach_listing();

-- Storage objects must be removed through the Storage API. Only a deleted
-- account's own objects can be removed with its remaining short-lived JWT.
create function account_private.erased() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not exists(select from auth.users where id=auth.uid())
$$;
revoke all on function account_private.erased() from public,anon;
grant execute on function account_private.erased() to authenticated;
create policy erase_owned_listing_photos on storage.objects for delete to authenticated
 using (bucket_id='items-photos' and owner_id=auth.uid()::text and account_private.erased());

-- Require a recently authenticated, still active session. Never accept a target id.
create function account_private.erase_self(confirmation text) returns text[] language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); paths text[];
begin
 if confirmation is distinct from 'USUŃ KONTO' or me is null or auth.jwt()->>'is_anonymous' is distinct from 'false'
 or not exists(select from auth.sessions where user_id=me and id=(auth.jwt()->>'session_id')::uuid and created_at>now()-interval '10 minutes')
 then raise insufficient_privilege; end if;
 select coalesce(array_agg(name),'{}') into paths from storage.objects
  where bucket_id='items-photos' and owner_id=me::text;
 delete from public.items where user_id=me;
 delete from public.board_posts where user_id=me;
 delete from public.item_messages where user_id=me;
 delete from auth.users where id=me;
 if not found then raise insufficient_privilege; end if;
 return paths;
end $$;
create function public.erase_self(confirmation text) returns text[] language sql security invoker set search_path='' as $$
 select account_private.erase_self(confirmation)
$$;
revoke all on function public.erase_self(text),account_private.erase_self(text) from public,anon;
grant execute on function public.erase_self(text),account_private.erase_self(text) to authenticated;
DROP POLICY IF EXISTS "Participants send to the other participant" ON public.item_messages;
CREATE POLICY "Participants send to the other participant"
  ON public.item_messages FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT auth.jwt()) ->> 'is_anonymous', 'false') = 'false'
    AND user_id = (SELECT auth.uid())
    AND sender_id = user_id::TEXT
    AND char_length(BTRIM(text)) BETWEEN 1 AND 1000
    AND EXISTS (
      SELECT 1 FROM public.item_conversations AS conversation
      WHERE conversation.id = conversation_id

        AND (
          (user_id = conversation.owner_id AND recipient_id = conversation.requester_id
            AND sender_name = conversation.owner_name)
          OR
          (user_id = conversation.requester_id AND recipient_id = conversation.owner_id
            AND sender_name = conversation.requester_name)
        )
    )
  );

CREATE OR REPLACE FUNCTION public.send_member_message(
  p_message_id TEXT,
  p_text TEXT,
  p_item_id TEXT DEFAULT NULL,
  p_conversation_id UUID DEFAULT NULL, p_attach boolean DEFAULT false, p_peer uuid default null
)
RETURNS public.item_messages
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $private_chat$
DECLARE
  account_id UUID := auth.uid();
  conversation public.item_conversations%ROWTYPE;
  message public.item_messages%ROWTYPE;
  listing public.items%ROWTYPE;
  display_name TEXT;
  provider TEXT := COALESCE(auth.jwt() -> 'app_metadata' ->> 'provider', 'email');
BEGIN
  IF account_id IS NULL OR COALESCE(auth.jwt() ->> 'is_anonymous', 'false') <> 'false' THEN
    RAISE insufficient_privilege USING MESSAGE = 'Account required';
  END IF;
  IF p_message_id IS NULL OR char_length(p_message_id) NOT BETWEEN 1 AND 80
    OR p_text IS NULL OR char_length(BTRIM(p_text)) NOT BETWEEN 1 AND 1000
    OR (p_item_id IS NULL) = (p_conversation_id IS NULL) THEN
    RAISE invalid_parameter_value USING MESSAGE = 'Invalid message or conversation';
  END IF;
  IF provider NOT IN ('email', 'google', 'facebook', 'apple') THEN
    provider := 'email';
  END IF;

  IF p_conversation_id IS NOT NULL THEN
    SELECT c.* INTO conversation FROM public.item_conversations AS c
      WHERE c.id = p_conversation_id;
  ELSE
    SELECT i.* INTO listing FROM public.items AS i
      WHERE i.id = p_item_id AND i.status IN ('active', 'taken');
    IF listing.user_id IS DISTINCT FROM p_peer OR listing.user_id IS NULL OR listing.user_id = account_id THEN
      RAISE insufficient_privilege USING MESSAGE = 'Private chat unavailable for this listing';
    END IF;
    display_name := coalesce((select p.display_name from public.member_profiles p where p.id=account_id),'Sąsiad');
    INSERT INTO public.item_conversations (item_id, owner_id, requester_id, item_title, owner_name, requester_name)
      VALUES (listing.id, listing.user_id, account_id, listing.title,
        COALESCE(NULLIF(BTRIM(listing.author_name), ''), 'Autor ogłoszenia'), display_name)
      ON CONFLICT DO NOTHING;
    SELECT c.* INTO conversation FROM public.item_conversations AS c
      WHERE (c.owner_id,c.requester_id) IN ((listing.user_id,account_id),(account_id,listing.user_id));
  END IF;
  IF conversation.id IS NULL OR account_id NOT IN (conversation.owner_id, conversation.requester_id) THEN
    RAISE insufficient_privilege USING MESSAGE = 'Conversation unavailable';
  END IF;

  INSERT INTO public.item_messages (
    id, item_id, conversation_id, user_id, recipient_id, sender_id, sender_name, sender_provider, text
  ) VALUES (
    p_message_id, CASE WHEN p_attach THEN p_item_id END, conversation.id, account_id,
    CASE WHEN account_id = conversation.owner_id THEN conversation.requester_id ELSE conversation.owner_id END,
    account_id::TEXT,
    CASE WHEN account_id = conversation.owner_id THEN conversation.owner_name ELSE conversation.requester_name END,
    provider, BTRIM(p_text)
  ) ON CONFLICT (id) DO NOTHING;

  SELECT m.* INTO message FROM public.item_messages AS m
    WHERE m.id = p_message_id AND m.conversation_id = conversation.id
      AND m.user_id = account_id AND m.text = BTRIM(p_text);
  IF message.id IS NULL THEN
    RAISE unique_violation USING MESSAGE = 'Message identifier already in use';
  END IF;
  RETURN message;
END;
$private_chat$;

REVOKE EXECUTE ON FUNCTION public.send_member_message(TEXT, TEXT, TEXT, UUID, boolean, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_member_message(TEXT, TEXT, TEXT, UUID, boolean, uuid)
  TO authenticated;

-- An owner confirms the recipient from a listing message after marking it given.
create table public.pickup_confirmations(
 item_id text primary key references public.items on delete cascade,
 recipient uuid not null references auth.users on delete cascade
);
alter table public.pickup_confirmations enable row level security;
revoke all on public.pickup_confirmations from public,anon,authenticated;
grant select,insert on public.pickup_confirmations to authenticated;
create policy pickup_participants on public.pickup_confirmations for select to authenticated
 using (recipient=auth.uid() or exists(select from public.items i where i.id=item_id and i.user_id=auth.uid()));
create policy pickup_owner on public.pickup_confirmations for insert to authenticated
 with check(auth.jwt()->>'is_anonymous'='false' and recipient<>auth.uid() and not account_private.blocked(recipient)
 and exists(select from public.items i where i.id=item_id and i.type='oddam' and i.status='taken' and i.user_id=auth.uid())
 and exists(select from public.item_messages m where m.item_id=pickup_confirmations.item_id and m.user_id=recipient and m.recipient_id=auth.uid()));
alter table public.pickup_reviews add foreign key(item_id) references public.pickup_confirmations on delete cascade;
grant insert(item_id,body),select on public.pickup_reviews to authenticated;
create policy own_review on public.pickup_reviews for select to authenticated using
 (exists(select from public.pickup_confirmations c where c.item_id=pickup_reviews.item_id and c.recipient=auth.uid()));
create policy confirmed_review on public.pickup_reviews for insert to authenticated with check(
 auth.jwt()->>'is_anonymous'='false' and exists(
 select from public.pickup_confirmations c join public.items i on i.id=c.item_id
 where c.item_id=pickup_reviews.item_id and c.recipient=auth.uid() and i.status='taken' and i.type='oddam'
 and i.user_id<>auth.uid() and not account_private.blocked(i.user_id)));

-- Keep the existing RPC signature and row type usable by installed clients.
create or replace function public.send_private_item_message(
 p_message_id text,p_text text,p_item_id text default null,p_conversation_id uuid default null
) returns public.item_messages language plpgsql security invoker set search_path='' as $compat$
declare peer uuid;
begin
 if p_item_id is not null then
  select user_id into peer from public.items where id=p_item_id;
 end if;
 return public.send_member_message(p_message_id,p_text,p_item_id,p_conversation_id,p_item_id is not null,peer);
end $compat$;
revoke all on function public.send_private_item_message(text,text,text,uuid) from public,anon;
grant execute on function public.send_private_item_message(text,text,text,uuid) to authenticated;
