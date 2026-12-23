import type { AppNotificationRecord } from '../services/storageCache';

export function radarCount(log: AppNotificationRecord[], remote: string[]) {
  const pending = new Set(remote);
  let count = 0;
  for (const notification of log) {
    if (notification.kind !== 'radar_item' || notification.read) continue;
    count++;
    if (notification.itemId) pending.delete(notification.itemId);
  }
  return count + pending.size;
}

export const badgeText = (count: number) => count > 99 ? '99+' : String(count);

