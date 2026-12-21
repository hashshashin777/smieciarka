import { defaults, fields, type Field } from './globalSettings';

export type Setting = (typeof fields)[number];

// Section order comes from adminSettings. Keep a field in exactly one card.
const cards: [string, Field[]][] = [
  ['Ważność oferty', ['maxExtensions', 'restoreDays']],
  ['Zdjęcia', ['photoCount', 'photoMB', 'streetPhoto', 'giveawayPhoto']],
  ['Treść i publikacja', ['titleLimit', 'descriptionLimit', 'postGapSeconds']],
  ['Terminy publikacji', ['autoExpireHours', 'autoExpireOddamDays', 'extensionHours', 'boardDays']],
  ['Przypomnienia', ['reminderHours', 'expiringWindowHours']],
  ['Potwierdzanie dostępności', ['confirmAfterHours', 'confirmMeters', 'confirmValidHours']],
  ['Głosy i widoczność', ['voteAgeHours', 'guestVotes', 'hideUnconfirmed', 'highlightConfirmed']],
  ['Goście', ['guestDaily', 'guestActive']],
  ['Zalogowani użytkownicy', ['accountDaily', 'accountActive']],
  ['Ograniczenia kont', ['warnLimit', 'firstHours', 'repeatDays']],
  ['Zgłoszenia i weryfikacja', ['firstReview', 'hideReports', 'reportDaily', 'voteThreshold']],
  ['Filtry treści', ['spamFilter', 'wordFilter', 'listingLinks', 'guestLinks']],
  ['Wyszukiwanie i publikacja', ['searchKm', 'publishKm', 'privacyMeters']],
  ['Widok mapy', ['radiusKm', 'markers', 'clusterPins', 'showDistance']],
  ['Podobne ogłoszenia', ['duplicateMeters', 'duplicateHours']],
  ['Zasady rezerwacji', ['bookingOn', 'bookingHours', 'bookingLimit', 'bookingReply', 'bookingAuto']],
  ['Nieodebrane przedmioty', ['missLimit', 'missDays']],
  ['Wiadomości', ['messageLength', 'messagesMinute']],
  ['Profile i historia', ['radarProfiles','radarRange','radarHistory','radarLive']],
  ['Zasięg radaru', ['radarKm', 'radarPlaces', 'radarPhrases']],
  ['Rodzaje alertów', ['radarNew', 'radarChanges', 'radarGroup']],
  ['Częstotliwość i cisza', ['radarDaily', 'alertMinutes', 'quietStart', 'quietEnd']],
  ['Miejsca emisji', ['adBoard', 'adMap', 'adChat', 'adEvery']],
  ['Rotacja grafik', ['bannerIntervalSeconds', 'adPauseSeconds']],
  ['Pełny ekran', ['adFull', 'adDaily', 'adGap']],
];

export function settingCards(items: Setting[], query = '') {
  const available = new Map(items.map(item => [item.key, item]));
  const term = query.trim().toLocaleLowerCase('pl');
  return cards.map(([title, keys]) => ({
    title,
    rows: keys.flatMap(key => {
      const row = available.get(key);
      return row && (title + ' ' + row.label).toLocaleLowerCase('pl').includes(term) ? [row] : [];
    }),
  })).filter(card => card.rows.length);
}

export function parseNumber(text: string, { min, max }: Setting) {
  const n = Number(text);
  return /^\d+$/.test(text.trim()) && Number.isSafeInteger(n) && n >= min && n <= max ? n : null;
}

export function clockField(key: Field) {
  return key === 'quietStart' || key === 'quietEnd';
}

export function displayValue({ key, unit }: Setting, n: number) {
  if (!unit) return n ? 'Tak' : 'Nie';
  if (clockField(key)) return String(n).padStart(2, '0') + ':00';
  return n + ' ' + (unit === 'dni' && n === 1 ? 'dzień' : unit);
}

export function suggestions({ key, unit, min, max }: Setting) {
  const byUnit: Record<string, number[]> = {
    h: [1, 6, 12, 24, 48, 72, 168], dni: [1, 3, 7, 14, 30, 60],
    km: [1, 5, 10, 25, 50], m: [50, 100, 250, 500, 1000],
    s: [0, 5, 10, 15, 30, 60], min: [5, 15, 30, 60, 120],
    'zn.': [50, 80, 120, 250, 500, 1000, 2000, 5000],
  };
  if (clockField(key)) return Array.from({ length: 24 }, (_, i) => i);
  const picks = max - min < 6 ? Array.from({length: max - min + 1}, (_, i) => min + i)
    : byUnit[unit] ?? [1, 3, 5, 10, 20, 50, 100];
  return [...new Set([defaults[key], ...picks.filter(n => n >= min && n <= max).slice(0, 5)])].sort((a,b) => a-b);
}
