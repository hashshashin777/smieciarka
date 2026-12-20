import type { PostItem } from '../types';
import type { GlobalSettings } from './globalSettings';
type Listing = Pick<PostItem, 'type' | 'status' | 'createdAt' | 'confirmedAt'>;
export function availability(item: Listing, cfg: GlobalSettings, now: number) {
  if (item.type !== 'wystawka' || item.status !== 'active')
    return { due: false, highlight: false, hidden: false, confirmed: false };
  const last = Date.parse(item.confirmedAt || '');
  const confirmed = Number.isFinite(last) && now < last + cfg.confirmValidHours * 3600000;
  const reference = Number.isFinite(last) ? last : Date.parse(item.createdAt);
  const due = !confirmed && now >= reference + cfg.confirmAfterHours * 3600000;
  return {
    confirmed,
    due,
    highlight: confirmed && !!cfg.highlightConfirmed,
    hidden: due && !!cfg.hideUnconfirmed,
  };
}
export function distanceInMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const rad = Math.PI / 180;
  const z =
    Math.sin(((a.latitude - b.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((a.longitude - b.longitude) * rad) / 2) ** 2;
  return Math.ceil(12742000 * Math.asin(Math.sqrt(Math.min(1, z))));
}
