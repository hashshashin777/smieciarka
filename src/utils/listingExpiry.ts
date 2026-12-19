import type { ItemType, PostItem } from '../types';

export const WYSTAWKA_HOURS = 12;
export const ODDAM_DAYS = 30;

export function listingDeadline(
  type: ItemType,
  start: number,
  hours = WYSTAWKA_HOURS,
  days = ODDAM_DAYS,
): number {
  return start + (type === 'oddam' ? days * 24 : hours) * 3_600_000;
}

type TimedListing = Pick<PostItem, 'type' | 'createdAt' | 'expiresAt' | 'durationHours' | 'durationDays'>;

export function listingExpiryMs(item: TimedListing, hours = WYSTAWKA_HOURS, days = ODDAM_DAYS): number {
  // A chosen or extended deadline overrides the defaults, even for shorter listings.
  if (item.expiresAt) {
    const saved = Date.parse(item.expiresAt);
    if (Number.isFinite(saved)) return saved;
  }
  return listingDeadline(item.type, Date.parse(item.createdAt), item.durationHours ?? hours, item.durationDays ?? days);
}

export function isListingActive(
  item: TimedListing & Pick<PostItem, 'status'>,
  now: number,
  settings: { autoExpireEnabled: boolean; autoExpireHours: number; autoExpireOddamDays: number },
): boolean {
  if (item.status !== 'active') return false;
  return !settings.autoExpireEnabled ||
    now < listingExpiryMs(item, settings.autoExpireHours, settings.autoExpireOddamDays);
}
