import type { BannerSlotId } from '../constants/banners';
import type { GlobalSettings } from './globalSettings';
export type AdRange = { status: 'draft' | 'published'; startDate?: string; endDate?: string };
export type Calendar = Partial<Record<BannerSlotId, AdRange>>;
function day(now: number) {
  const d = new Date(now);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export function validRange(range: AdRange) {
  const dates = [range.startDate, range.endDate];
  return (
    dates.every(
      (x) =>
        !x ||
        (/^\d{4}-\d{2}-\d{2}$/.test(x) &&
          Number.isFinite(Date.parse(x)) &&
          new Date(x).toISOString().slice(0, 10) === x),
    ) && !(range.startDate && range.endDate && range.startDate > range.endDate)
  );
}
export function canAdvertise(
  slot: BannerSlotId,
  cfg: GlobalSettings & { adsEnabled: boolean },
  calendar: Calendar | undefined,
  now: number,
) {
  if (
    !cfg.adsEnabled ||
    (slot === 'chat' && !cfg.adChat) ||
    (slot === 'map' && !cfg.adMap) ||
    (slot === 'board' && !cfg.adBoard)
  )
    return false;
  const range = calendar?.[slot];
  if (!range) return true;
  const today = day(now);
  return (
    range.status === 'published' &&
    (!range.startDate || range.startDate <= today) &&
    (!range.endDate || range.endDate >= today)
  );
}
export function insertAdAfter(index: number, every: number) {
  return (index + 1) % every === 0;
}
export function nextImpressions(times: number[], cfg: GlobalSettings, now: number) {
  if (!cfg.adFull || times.some((t) => now - t < cfg.adGap * 60000)) return null;
  const today = times.filter((t) => day(t) === day(now));
  return today.length >= cfg.adDaily ? null : [...today, now];
}

/** The desktop landing page starts on the map. Only one header placement may be visible. */
export function desktopBanner(tab: string, enabled: (slot: BannerSlotId) => boolean) {
  if (tab === 'map' && enabled('map')) return 'map';
  if (!['map', 'all', 'wystawka', 'oddam'].includes(tab)) return null;
  return enabled('web') ? 'web' : null;
}
