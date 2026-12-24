-- Read only visible pictures of the signed-in user's existing chat partners.
-- Limit each response because portraits are stored as inline JPEGs.
create function account_private.chat_avatars(viewer uuid, peers uuid[])
returns table(peer_id uuid, avatar text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.avatar
  from public.member_profiles p
  join auth.users u on u.id = p.id
  where viewer = (select auth.uid())
    and coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') = 'false'
    and cardinality(peers) between 1 and 12
    and p.id = any(peers) and p.id <> viewer
    and p.visible and p.avatar is not null
    and u.deleted_at is null and not u.is_anonymous
    and not account_private.blocked(p.id)
    and exists (
      select 1 from public.item_conversations c
      where (c.owner_id = viewer and c.requester_id = p.id)
         or (c.requester_id = viewer and c.owner_id = p.id)
    )
$$;

create function public.chat_avatars(viewer uuid, peers uuid[])
returns table(peer_id uuid, avatar text)
language sql stable security invoker set search_path = '' as $$
  select * from account_private.chat_avatars(viewer, peers)
$$;

revoke all on function account_private.chat_avatars(uuid, uuid[]) from public, anon;
revoke all on function public.chat_avatars(uuid, uuid[]) from public, anon;
grant execute on function account_private.chat_avatars(uuid, uuid[]) to authenticated;
grant execute on function public.chat_avatars(uuid, uuid[]) to authenticated;
