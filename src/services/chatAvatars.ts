import type { ItemConversation } from '../types';
import { supabase } from './supabase';

export function chatPeer(conversation: ItemConversation, viewer: string) {
  if (viewer === conversation.ownerId) {
    return { id: conversation.requesterId, name: conversation.requesterName };
  }
  if (viewer === conversation.requesterId) {
    return { id: conversation.ownerId, name: conversation.ownerName };
  }
  return null;
}

export async function getChatAvatars(viewer: string, peers: string[], beforeFirstMessage = false) {
  const pictures: Record<string, string> = {};
  if (!supabase || !peers.length) return pictures;
  try {
    if (beforeFirstMessage) {
      // A new conversation can only use the listing author's public card.
      const { data, error } = await supabase.rpc('member_card', { peer: peers[0] });
      if (!error && data?.visible && data.avatar) pictures[peers[0]] = data.avatar;
      return pictures;
    }
    for (let i = 0; i < peers.length; i += 12) {
      const batch = peers.slice(i, i + 12);
      const { data, error } = await supabase.rpc('chat_avatars', { viewer, peers: batch });
      if (error) continue;
      for (const row of data ?? []) {
        if (batch.includes(row.peer_id) && row.avatar) pictures[row.peer_id] = row.avatar;
      }
    }
  } catch {
    // A missing picture must never prevent access to messages.
  }
  return pictures;
}
