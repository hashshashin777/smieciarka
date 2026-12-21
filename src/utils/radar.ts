import type { PostItem } from '../types';
import type { NeighborhoodSettings } from '../services/storageCache';
import { radarAllowed, type GlobalSettings } from './globalSettings';
import { normalizePolishText, POLISH_CITIES } from '../constants/cities';
import { calculateDistance } from './helpers';

type Point = Pick<PostItem['location'], 'latitude' | 'longitude'>;
export type RadarEvent = { item: PostItem; changed: boolean; live?: boolean; audience?: string };
export type RadarHit = { id:string; names:string[]; at:number; live:boolean };
export function mergeHits(previous: RadarHit[], fresh: RadarHit[], limit:number) {
  const seen = new Set<string>();
  return [...fresh,...previous].filter(hit=>{
    if (!hit || typeof hit.id !== 'string' || seen.has(hit.id) || !Array.isArray(hit.names) || !Number.isFinite(hit.at)) return false;
    seen.add(hit.id);
    return true;
  }).slice(0,limit);
}
export function phrasesFrom(value: string) {
  const unique = new Map<string, string>();
  for (const raw of value.split(/[,\n]/)) {
    const term = raw.trim().replace(/^-\s*/, '-').replace(/\s+/g, ' ');
    if (term === '-') continue;
    const key = normalizePolishText(term);
    if (key && !unique.has(key)) unique.set(key, term);
  }
  return [...unique.values()];
}
export function radarDistance(
  item: PostItem,
  prefs: NeighborhoodSettings,
  point: Point | null | undefined,
  cfg: GlobalSettings,
) {
  const ids = prefs.radarCities?.slice(0, cfg.radarPlaces) ?? [];
  const points = ids.length ? POLISH_CITIES.filter((city) => ids.includes(city.id)) : point ? [point] : [];
  const phrases = (prefs.radarTerms ?? []).slice(0, cfg.radarPhrases);
  const body = normalizePolishText(item.title + ' ' + (item.description || '')).replace(/\s+/g, ' ');
  if (!points.length) return null;
  let hasRequired = false;
  let matched = false;
  for (const raw of phrases) {
    const term = normalizePolishText(raw).replace(/\s+/g, ' ');
    if (!term || term === '-') continue;
    if (term.startsWith('-')) {
      if (body.includes(term.slice(1).trim())) return null;
    } else {
      hasRequired = true;
      if (body.includes(term)) matched = true;
    }
  }
  if (hasRequired && !matched) return null;
  return Math.min(
    ...points.map(
      (p) =>
        calculateDistance(p.latitude, p.longitude, item.location.latitude, item.location.longitude).value,
    ),
  );
}
export function eventEnabled(
  event: RadarEvent,
  prefs: NeighborhoodSettings,
  cfg: GlobalSettings,
  saved: string[],
) {
  if (!prefs.alertsEnabled) return false;
  if (event.live) return !!cfg.radarLive && !!cfg.radarChanges && prefs.changeAlerts !== false;
  return event.changed
    ? !!cfg.radarChanges && prefs.changeAlerts !== false && saved.includes(event.item.id)
    : !!cfg.radarNew && prefs.newAlerts !== false;
}
export function radarBudget(sent: number[], cfg: GlobalSettings, now: Date) {
  const today = sent.filter((t) => new Date(t).toDateString() === now.toDateString());
  if (today.length >= cfg.radarDaily || !radarAllowed(cfg, now, sent[sent.length - 1] ?? 0)) return null;
  return [...today, now.getTime()];
}
export function radarBatch(deliver: (events: RadarEvent[]) => Promise<void>) {
  const pending = new Map<string, RadarEvent>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain = Promise.resolve();
  function send(events: RadarEvent[]) {
    chain = chain.then(() => deliver(events)).catch(() => {});
  }
  return {
    push(event: RadarEvent, group: boolean) {
      if (!group) {
        send([event]);
        return;
      }
      pending.set(event.item.id, event);
      if (!timer)
        timer = setTimeout(() => {
          timer = undefined;
          send([...pending.values()]);
          pending.clear();
        }, 30000);
    },
    stop() {
      clearTimeout(timer);
      pending.clear();
    },
  };
}