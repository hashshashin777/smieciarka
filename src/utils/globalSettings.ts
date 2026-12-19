import type { PostItem } from '../types';
import { calculateDistance } from './helpers';

export const defaults = {
confirmAfterHours: 4,
confirmMeters: 200,
confirmValidHours: 2,
voteAgeHours: 24,
guestVotes: 0,
hideUnconfirmed: 0,
highlightConfirmed: 1,
maxExtensions: 3,
restoreDays: 7,
photoCount: 5,
photoMB: 5,
titleLimit: 80,
descriptionLimit: 1000,
postGapSeconds: 60,
streetPhoto: 1,
giveawayPhoto: 1,
  "autoExpireHours": 12,
  "autoExpireOddamDays": 30,
  "extensionHours": 2,
  "boardDays": 14,
  "reminderHours": 24,
  "expiringWindowHours": 48,
  "guestDaily": 5,
  "accountDaily": 15,
  "guestActive": 5,
  "accountActive": 30,
  "voteThreshold": 2,
  "reportDaily": 10,
  "radiusKm": 50,
  "markers": 100,
  "messageLength": 1000,
  "messagesMinute": 20,
  "quietStart": 22,
  "quietEnd": 8,
  "alertMinutes": 15,
  "bannerIntervalSeconds": 5,
  "adPauseSeconds": 0
};
export type GlobalSettings = typeof defaults;
export type Field = keyof GlobalSettings;
export const fields: {key: Field; min: number; max: number; label: string; unit: string}[] = [
{"key":"confirmAfterHours","min":1,"max":24,"label":"Poproś o potwierdzenie po","unit":"h"},
{"key":"confirmMeters","min":50,"max":1000,"label":"Odległość potwierdzenia","unit":"m"},
{"key":"confirmValidHours","min":1,"max":12,"label":"Ważność potwierdzenia","unit":"h"},
{"key":"voteAgeHours","min":0,"max":168,"label":"Minimalny wiek konta","unit":"h"},
{"key":"guestVotes","min":0,"max":1,"label":"Głosowanie gości","unit":""},
{"key":"hideUnconfirmed","min":0,"max":1,"label":"Ukrywaj niepotwierdzone","unit":""},
{"key":"highlightConfirmed","min":0,"max":1,"label":"Wyróżniaj potwierdzone","unit":""},
{"key":"maxExtensions","min":0,"max":10,"label":"Liczba przedłużeń","unit":"razy"},
{"key":"restoreDays","min":1,"max":90,"label":"Czas na przywrócenie","unit":"dni"},
{"key":"photoCount","min":1,"max":15,"label":"Zdjęcia w ogłoszeniu","unit":"szt."},
{"key":"photoMB","min":1,"max":5,"label":"Rozmiar jednego zdjęcia","unit":"MB"},
{"key":"titleLimit","min":30,"max":150,"label":"Długość tytułu","unit":"zn."},
{"key":"descriptionLimit","min":100,"max":5000,"label":"Długość opisu","unit":"zn."},
{"key":"postGapSeconds","min":0,"max":600,"label":"Odstęp między publikacjami","unit":"s"},
{"key":"streetPhoto","min":0,"max":1,"label":"Wymagaj zdjęcia Wystawki","unit":""},
{"key":"giveawayPhoto","min":0,"max":1,"label":"Wymagaj zdjęcia Oddam","unit":""},
  { key: 'autoExpireHours', min: 1, max: 72, label: 'Ważność Wystawki', unit: 'h' },
  { key: 'autoExpireOddamDays', min: 1, max: 60, label: 'Ważność Oddam', unit: 'dni' },
  { key: 'extensionHours', min: 1, max: 24, label: 'Przedłużenie', unit: 'h' },
  { key: 'boardDays', min: 1, max: 60, label: 'Wpis na tablicy', unit: 'dni' },
  { key: 'reminderHours', min: 1, max: 72, label: 'Przypomnienie przed końcem', unit: 'h' },
  { key: 'expiringWindowHours', min: 1, max: 168, label: 'Lista wygasających', unit: 'h' },
  { key: 'guestDaily', min: 1, max: 50, label: 'Publikacje gościa dziennie', unit: 'szt.' },
  { key: 'accountDaily', min: 1, max: 100, label: 'Publikacje konta dziennie', unit: 'szt.' },
  { key: 'guestActive', min: 1, max: 50, label: 'Aktywne oferty gościa', unit: 'szt.' },
  { key: 'accountActive', min: 1, max: 200, label: 'Aktywne oferty konta', unit: 'szt.' },
  { key: 'voteThreshold', min: 2, max: 10, label: 'Głosy do zdjęcia z mapy', unit: 'gł.' },
  { key: 'reportDaily', min: 1, max: 100, label: 'Zgłoszenia dziennie', unit: 'szt.' },
  { key: 'radiusKm', min: 1, max: 100, label: 'Promień mapy od pozycji GPS', unit: 'km' },
  { key: 'markers', min: 10, max: 100, label: 'Znaczniki na mapie', unit: 'szt.' },
  { key: 'messageLength', min: 10, max: 1000, label: 'Długość wiadomości', unit: 'zn.' },
  { key: 'messagesMinute', min: 1, max: 60, label: 'Wiadomości na minutę', unit: 'szt.' },
  { key: 'quietStart', min: 0, max: 23, label: 'Cisza od (czas lokalny)', unit: 'h' },
  { key: 'quietEnd', min: 0, max: 23, label: 'Cisza do (czas lokalny)', unit: 'h' },
  { key: 'alertMinutes', min: 1, max: 180, label: 'Odstęp alertów radaru', unit: 'min' },
  { key: 'bannerIntervalSeconds', min: 5, max: 60, label: 'Rotacja banerów', unit: 's' },
  { key: 'adPauseSeconds', min: 0, max: 120, label: 'Przerwa między cyklami reklam', unit: 's' },
];

export function isConfig(value: unknown): value is GlobalSettings {
  if (!value || typeof value !== 'object') return false;
  return fields.every(({key,min,max}) => {
    const n = (value as GlobalSettings)[key];
    return Number.isInteger(n) && n >= min && n <= max;
  });
}

export function guestLimitReached(items: PostItem[], now: number, cfg: GlobalSettings) {
  const warsaw = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw' });
  const today = warsaw.format(now);
  const daily = items.filter(it => Number.isFinite(Date.parse(it.createdAt)) && warsaw.format(new Date(it.createdAt)) === today);
  return daily.length >= cfg.guestDaily || items.filter(item => item.status === 'active' &&
    (!item.expiresAt || Date.parse(item.expiresAt) > now)).length >= cfg.guestActive;
}

export function radarAllowed(cfg: GlobalSettings, now: Date, previous: number) {
  const hour = now.getHours();
  const {quietStart: a, quietEnd: b} = cfg;
  const quiet = a < b ? hour >= a && hour < b : hour >= a || hour < b;
  return (a === b || !quiet) && now.getTime() - previous >= cfg.alertMinutes * 60000;
}

export function mapListings(items: PostItem[], coords: PostItem['location'] | {latitude:number;longitude:number} | null | undefined, cfg: GlobalSettings) {
  if (!coords) return items.slice(0, cfg.markers);
  return items.map(item => ({item, distance: calculateDistance(coords.latitude, coords.longitude, item.location.latitude, item.location.longitude).value}))
    .filter(x => x.distance <= cfg.radiusKm).sort((a,b) => a.distance - b.distance)
    .slice(0,cfg.markers).map(x => x.item);
}