import type { ItemConversation, ItemMessage, PostItem } from '../types';

export type ListingMessage = Pick<ItemMessage, 'itemId' | 'senderId' | 'listingTitle' | 'listingPhoto'>;

export interface ThreadListing {
  itemId: string | null;
  title: string;
  photo?: string;
  senderId?: string;
}

// The conversation fixes the subject. Only a matching attachment grants a pickup action.
export function threadListing(
  conversation: Pick<ItemConversation, 'itemId' | 'itemTitle' | 'itemPhoto'> | null,
  pending: Pick<PostItem, 'id' | 'title' | 'photos'> | null,
  messages: ListingMessage[],
  older: ListingMessage | null,
): ThreadListing | null {
  const itemId = conversation ? conversation.itemId : pending?.id ?? null;
  const preview = pending?.id === itemId ? pending : null;
  let attachment = older?.itemId === itemId ? older : null;
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message.itemId === itemId && message.listingTitle) {
      attachment = message;
      break;
    }
  }
  const title = (conversation?.itemPhoto && conversation.itemTitle) ||
    preview?.title || attachment?.listingTitle || conversation?.itemTitle;
  if (!title) return null;
  return {
    itemId, title,
    photo: conversation?.itemPhoto ?? preview?.photos[0] ?? attachment?.listingPhoto,
    senderId: attachment?.senderId,
  };
}
