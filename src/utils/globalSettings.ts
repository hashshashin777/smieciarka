import type { PostItem } from '../types';
import { calculateDistance } from './helpers';

export const defaults = {
adEvery: 10,
adFull: 0,
adDaily: 2,
adGap: 15,
adBoard: 1,
adMap: 0,
adChat: 0,
radarDaily: 10,
radarProfiles: 5, radarRange: 50, radarHistory: 50, radarLive: 1,
radarKm: 3,
radarPlaces: 5,
radarPhrases: 10,
radarGroup: 1,
radarNew: 1,
radarChanges: 1,
bookingOn: 1,
bookingHours: 24,
bookingLimit: 3,
bookingReply: 12,
bookingAuto: 1,
missLimit: 3,
missDays: 7,
warnLimit: 3,
hideReports: 3,
firstHours: 24,
repeatDays: 7,
firstReview: 0,
spamFilter: 1,
listingLinks: 1,
guestLinks: 1,
wordFilter: 1,
searchKm: 5,
duplicateMeters: 50,
duplicateHours: 6,
privacyMeters: 300,
publishKm: 10,
clusterPins: 1,
showDistance: 1,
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
{"key":"warnLimit","min":1,"max":10,"label":"Ostrzeżenia do ograniczenia konta","unit":"szt."},
{"key":"hideReports","min":2,"max":20,"label":"Zgłoszenia do ukrycia oferty","unit":"szt."},
{"key":"firstHours","min":1,"max":168,"label":"Pierwsze ograniczenie","unit":"h"},
{"key":"repeatDays","min":1,"max":90,"label":"Kolejne ograniczenia","unit":"dni"},
{"key":"firstReview","min":0,"max":1,"label":"Sprawdzaj pierwszą ofertę konta","unit":""},
{"key":"spamFilter","min":0,"max":1,"label":"Wykrywaj spam","unit":""},
{"key":"listingLinks","min":0,"max":1,"label":"Blokuj linki w ogłoszeniach","unit":""},
{"key":"guestLinks","min":0,"max":1,"label":"Blokuj linki w wiadomościach gości","unit":""},
{"key":"wordFilter","min":0,"max":1,"label":"Filtruj zakazane słowa","unit":""},
  { key: 'voteThreshold', min: 2, max: 10, label: 'Głosy do zdjęcia z mapy', unit: 'gł.' },
  { key: 'reportDaily', min: 1, max: 100, label: 'Zgłoszenia dziennie', unit: 'szt.' },
{"key":"searchKm","min":1,"max":50,"label":"Początkowy promień wyszukiwania","unit":"km"},
{"key":"duplicateMeters","min":10,"max":500,"label":"Odległość między duplikatami","unit":"m"},
{"key":"duplicateHours","min":1,"max":48,"label":"Czas wykrywania duplikatów","unit":"h"},
{"key":"privacyMeters","min":100,"max":2000,"label":"Rozmiar pola mapy dla „Oddam”","unit":"m"},
{"key":"publishKm","min":1,"max":100,"label":"Odległość publikacji od urządzenia","unit":"km"},
{"key":"clusterPins","min":0,"max":1,"label":"Grupuj pobliskie pinezki","unit":""},
{"key":"showDistance","min":0,"max":1,"label":"Pokazuj odległość do przedmiotu","unit":""},
  { key: 'radiusKm', min: 1, max: 100, label: 'Promień mapy od pozycji GPS', unit: 'km' },
  { key: 'markers', min: 10, max: 100, label: 'Znaczniki na mapie', unit: 'szt.' },
{"key":"bookingOn","min":0,"max":1,"label":"Przyjmuj rezerwacje „Oddam”","unit":""},
{"key":"bookingHours","min":1,"max":168,"label":"Czas na odbiór","unit":"h"},
{"key":"bookingLimit","min":1,"max":20,"label":"Aktywne rezerwacje na konto","unit":"szt."},
{"key":"bookingReply","min":1,"max":72,"label":"Czas na potwierdzenie","unit":"h"},
{"key":"bookingAuto","min":0,"max":1,"label":"Anuluj po upływie terminu","unit":""},
{"key":"missLimit","min":1,"max":10,"label":"Nieodebrane przedmioty do ograniczenia","unit":"szt."},
{"key":"missDays","min":1,"max":90,"label":"Przerwa w rezerwowaniu","unit":"dni"},
  { key: 'messageLength', min: 10, max: 1000, label: 'Długość wiadomości', unit: 'zn.' },
  { key: 'messagesMinute', min: 1, max: 60, label: 'Wiadomości na minutę', unit: 'szt.' },
{"key":"radarDaily","min":1,"max":100,"label":"Dzienny limit alertów radaru","unit":"szt."},
{key:'radarProfiles',min:1,max:10,label:'Profile wyszukiwania',unit:'szt.'},
{key:'radarRange',min:1,max:50,label:'Maksymalny promień profilu',unit:'km'},
{key:'radarHistory',min:0,max:200,label:'Historia dopasowań',unit:'szt.'},
{key:'radarLive',min:0,max:1,label:'Radar LIVE',unit:''},
{"key":"radarKm","min":1,"max":50,"label":"Początkowy promień radaru","unit":"km"},
{"key":"radarPlaces","min":1,"max":20,"label":"Obserwowane miejscowości","unit":"szt."},
{"key":"radarPhrases","min":1,"max":50,"label":"Obserwowane frazy","unit":"szt."},
{"key":"radarGroup","min":0,"max":1,"label":"Grupuj powiadomienia","unit":""},
{"key":"radarNew","min":0,"max":1,"label":"Alerty o nowych ogłoszeniach","unit":""},
{"key":"radarChanges","min":0,"max":1,"label":"Zmiany dostępności","unit":""},
  { key: 'quietStart', min: 0, max: 23, label: 'Cisza od (czas lokalny)', unit: 'h' },
  { key: 'quietEnd', min: 0, max: 23, label: 'Cisza do (czas lokalny)', unit: 'h' },
  { key: 'alertMinutes', min: 1, max: 180, label: 'Odstęp alertów radaru', unit: 'min' },
{"key":"adEvery","min":1,"max":100,"label":"Odstęp na liście ogłoszeń","unit":"ogł."},
{"key":"adFull","min":0,"max":1,"label":"Reklamy pełnoekranowe","unit":""},
{"key":"adDaily","min":1,"max":10,"label":"Dzienny limit pełnoekranowych","unit":"szt."},
{"key":"adGap","min":1,"max":1440,"label":"Przerwa między pełnoekranowymi","unit":"min"},
{"key":"adBoard","min":0,"max":1,"label":"Reklamy na tablicy","unit":""},
{"key":"adMap","min":0,"max":1,"label":"Reklamy na mapie","unit":""},
{"key":"adChat","min":0,"max":1,"label":"Reklamy w czacie","unit":""},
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
  const pin = (item: PostItem) => {
    const loc = item.location;
    if (item.type !== 'oddam' || (loc.isExact && loc.publishExactPickupAddress)) return item;
    const step = cfg.privacyMeters / 111320;
    const latitude = Math.round(loc.latitude / step) * step;
    const width = step / Math.max(0.01, Math.cos(latitude * Math.PI / 180));
    return {...item, location: {...loc, latitude, longitude: Math.round(loc.longitude / width) * width}};
  };
  if (!coords) return items.slice(0, cfg.markers).map(pin);
  return items.map(item => ({item, distance: calculateDistance(coords.latitude, coords.longitude, item.location.latitude, item.location.longitude).value}))
    .filter(x => x.distance <= cfg.radiusKm).sort((a,b) => a.distance - b.distance)
    .slice(0,cfg.markers).map(x => pin(x.item));
}