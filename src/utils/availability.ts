import type { PostItem } from '../types';
import type { GlobalSettings } from './globalSettings';
type Listing = Pick<PostItem, 'type' | 'status' | 'createdAt' | 'confirmedAt'>;
export function availability(item: Listing, cfg: GlobalSettings, now: number) {
  if (item.type !== 'wystawka' || item.status !== 'active')
    return { due: false, highlight: false, hidden: false, confirmed: false };
  const timestamp = Date.parse(item.confirmedAt || '');
  const last = timestamp <= now && timestamp >= Date.parse(item.createdAt) ? timestamp : NaN;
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

export function liveLabel(item: Listing & { takenVotes: number }, cfg: GlobalSettings, now: number) {
  const state = availability(item, cfg, now);
  if (state.highlight) {
    if (item.takenVotes > 0) return 'Sprzeczne zgłoszenia · sprawdź na miejscu';
    const minutes = Math.floor((now - Date.parse(item.confirmedAt!)) / 60000);
    const age = minutes === 0 ? 'przed chwilą' : minutes < 60 ? minutes + ' min temu' :
      Math.floor(minutes / 60) + ' godz. ' + (minutes % 60) + ' min temu';
    return 'LIVE · potwierdzono ' + age;
  }
  return state.due ? 'Czy nadal stoi? Sprawdź na miejscu' : '';
}

export function bookingTime(deadline: string | undefined, now: number) {
  const minutes = Math.ceil((Date.parse(deadline || '') - now) / 60000);
  if (!Number.isFinite(minutes)) return '';
  if (minutes <= 0) return 'Termin minął';
  return 'Pozostało ' + (minutes >= 60 ? Math.floor(minutes / 60) + ' godz. ' : '') + (minutes % 60) + ' min';
}
