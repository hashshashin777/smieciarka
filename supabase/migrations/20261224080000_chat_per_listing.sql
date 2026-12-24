-- The original UNIQUE(item_id, owner_id, requester_id) still prevents duplicate
-- threads. Keep existing thread IDs so replies, push links and read markers survive.
drop index public.conversation_pair;

-- Plain replies have no attached item. An attachment must belong to this thread,
-- including when a client writes via the table instead of the messaging RPC.
create policy matching_chat_listing on public.item_messages
  as restrictive for insert to authenticated
  with check (
    item_id is null or exists (
      select 1 from public.item_conversations c
      where c.id = item_messages.conversation_id and c.item_id = item_messages.item_id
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
      ON CONFLICT (item_id, owner_id, requester_id) DO NOTHING;
    SELECT c.* INTO conversation FROM public.item_conversations AS c
      WHERE c.item_id = listing.id AND c.owner_id = listing.user_id AND c.requester_id = account_id;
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
