import type { ItemMessage, PostItem } from '../types';

export type ListingMessage = Pick<ItemMessage, 'id' | 'itemId' | 'senderId' | 'listingTitle' | 'listingPhoto'>;

export interface ThreadListing {
  key: string;
  itemId: string | null;
  title: string;
  photo?: string;
  senderId?: string;
}

// Messages arrive oldest first. Keep the latest snapshot and sender for each listing.
export function threadListings(messages: ListingMessage[], pending: PostItem | null): ThreadListing[] {
  const listings = new Map<string, ThreadListing>();
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (!message.listingTitle) continue;
    const key = message.itemId ?? 'removed:' + message.id;
    if (!listings.has(key)) {
      listings.set(key, {
        key,
        itemId: message.itemId,
        title: message.listingTitle,
        photo: message.listingPhoto,
        senderId: message.senderId,
      });
    }
  }

  if (!pending) return Array.from(listings.values());
  const previous = listings.get(pending.id);
  listings.delete(pending.id);
  return [{
    key: pending.id,
    itemId: pending.id,
    title: pending.title,
    photo: pending.photos[0] ?? previous?.photo,
    senderId: previous?.senderId,
  }, ...listings.values()];
}
