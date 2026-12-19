import { ODDAM_DAYS, WYSTAWKA_HOURS } from './listingExpiry';

export const timeDefaults = {
  autoExpireHours: WYSTAWKA_HOURS,
  autoExpireOddamDays: ODDAM_DAYS,
  extensionHours: 2,
  boardDays: 14,
  reminderHours: 24,
  expiringWindowHours: 48,
};

export type TimeSettings = typeof timeDefaults;
export type TimeKey = keyof TimeSettings;

export const timeControls: { key: TimeKey; label: string; max: number; unit: 'h' | 'dni' }[] = [
  { key: 'autoExpireHours', label: 'Ważność Wystawki', max: 72, unit: 'h' },
  { key: 'autoExpireOddamDays', label: 'Ważność Oddam', max: 60, unit: 'dni' },
  { key: 'extensionHours', label: 'Jedno przedłużenie', max: 24, unit: 'h' },
  { key: 'boardDays', label: 'Wpis na tablicy', max: 60, unit: 'dni' },
  { key: 'reminderHours', label: 'Przypomnienie Oddam przed końcem', max: 72, unit: 'h' },
  { key: 'expiringWindowHours', label: 'Oddam na liście wygasających przed końcem', max: 168, unit: 'h' },
];

export function readTimes(input: Partial<TimeSettings>): TimeSettings {
  const values = { ...timeDefaults };
  for (const { key, max } of timeControls) {
    const n = input[key];
    if (typeof n === 'number' && n >= 1 && n <= max) values[key] = Math.round(n);
  }
  return values;
}

export function durationOptions(options: number[], selected: number, days: boolean) {
  return [...new Set([...options, selected])].sort((a, b) => a - b).map(value => ({
    value,
    label: value + (days ? (value === 1 ? ' dzień' : ' dni') : ' godz.') +
      (value === selected ? ' (domyślnie)' : ''),
  }));
}
