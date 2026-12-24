import { useEffect, useState } from 'react';
import { StorageCache } from '../services/storageCache';
import type { PostItem, UserProfile } from '../types';

export interface ItemDetailModalProps {
  item: PostItem | null;
  visible: boolean;
  onClose: () => void;
  onDismissListing?: () => void;
  userCoords?: { latitude: number; longitude: number } | null;
  onVoteStillThere: (itemId: string) => void | Promise<void>;
  onVoteTaken: (itemId: string) => void | Promise<void>;
  isSaved?: boolean;
  onToggleSave?: () => void;
  currentUser?: UserProfile | null;
  accountsEnabled?: boolean;
  onProfile?: () => void;
  onOpenChat?: () => void;
  onReportItem?: (item: PostItem, reason: string) => void;
  onBlockAuthor?: (authorName: string) => void;
  onDeleteItem?: (itemId: string) => void | Promise<void>;
  onArchiveItem?: (itemId: string) => void | Promise<void>;
  extensionHours: number;
  onExtendOddam?: (itemId: string) => void | Promise<void>;
}

export function useItemDetail({
  item,
  currentUser,
  visible,
}: Pick<ItemDetailModalProps, 'item' | 'currentUser' | 'visible'>) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isOwner, setIsOwner] = useState(false);
  useEffect(() => {
    let isMounted = true;
    async function checkOwnership() {
      if (!item) {
        if (isMounted) setIsOwner(false);
        return;
      }
      if (currentUser?.id && item.userId && currentUser.id === item.userId) {
        if (isMounted) setIsOwner(true);
        return;
      }
      const guestToken = await StorageCache.getGuestItemToken(item.id);
      if (isMounted) {
        setIsOwner(Boolean(guestToken));
      }
    }
    checkOwnership();
    return () => {
      isMounted = false;
    };
  }, [item, currentUser]);

  useEffect(() => {
    if (!visible) return;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => clearInterval(interval);
  }, [visible]);

  return { isOwner, nowMs, setNowMs };
}
