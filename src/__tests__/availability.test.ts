import { availability, bookingTime, liveLabel, distanceInMeters } from '../utils/availability';
import { defaults } from '../utils/globalSettings';
const item = { createdAt: '2026-01-01T10:00:00Z', type: 'wystawka' as const, status: 'active' as const };
const hour = 3600000,
  start = Date.parse(item.createdAt);
const c = { ...defaults, hideUnconfirmed: 1 };
it('requests confirmation and hides only after the selected interval', () => {
  expect(availability(item, c, start + 4 * hour - 1).due).toBe(false);
  expect(availability(item, c, start + 4 * hour)).toMatchObject({ due: true, hidden: true });
  expect(availability(item, defaults, start + 4 * hour).hidden).toBe(false);
  expect(availability(item, { ...c, confirmAfterHours: 5 }, start + 4 * hour).due).toBe(false);
});
it('uses the last confirmation and a separate badge lifetime', () => {
  const fresh = { ...item, confirmedAt: new Date(start + 5 * hour).toISOString() };
  expect(availability(fresh, c, start + 6 * hour)).toMatchObject({
    confirmed: true,
    highlight: true,
    hidden: false,
  });
  expect(availability(fresh, c, start + 7 * hour).highlight).toBe(false);
  expect(availability(fresh, { ...c, highlightConfirmed: 0 }, start + 6 * hour).highlight).toBe(false);
  expect(availability(fresh, c, start + 9 * hour).hidden).toBe(true);
  expect(availability(fresh, { ...c, confirmValidHours: 6 }, start + 9 * hour).hidden).toBe(false);
});
it('never hides giveaways or asks to confirm taken items', () => {
  expect(availability({ ...item, type: 'oddam' }, c, start + 5 * hour).hidden).toBe(false);
  expect(availability({ ...item, status: 'taken' }, c, start + 5 * hour).due).toBe(false);
});
it('checks real geographic distance in metres', () => {
  const pos = { latitude: 52, longitude: 20 };
  expect(distanceInMeters(pos, pos)).toBe(0);
  expect(distanceInMeters(pos, { ...pos, latitude: 52.001 })).toBe(112);
  expect(distanceInMeters(pos, { ...pos, latitude: 52.002 })).toBeGreaterThan(defaults.confirmMeters);
});

it('shows age only for valid confirmations and warns about conflicting reports', () => {
  const post = { ...item, takenVotes: 0, confirmedAt: item.createdAt };
  expect(liveLabel(post, defaults, start)).toContain('przed chwilą');
  expect(liveLabel(post, defaults, start + 60000)).toContain('1 min temu');
  expect(liveLabel(post, defaults, start + hour)).toContain('1 godz.');
  expect(liveLabel({ ...post, takenVotes: 1 }, defaults, start)).toContain('Sprzeczne');
  expect(liveLabel(post, defaults, start - 1)).toBe('');
  expect(liveLabel(post, defaults, start + 2 * hour)).toBe('');
  expect(liveLabel(post, { ...defaults, highlightConfirmed: 0 }, start)).toBe('');
});
it('rounds booking time up and handles expired or missing deadlines', () => {
  expect(bookingTime(item.createdAt, start - hour - 1)).toBe('Pozostało 1 godz. 1 min');
  expect(bookingTime(item.createdAt, start - 1)).toBe('Pozostało 1 min');
  expect(bookingTime(item.createdAt, start)).toBe('Termin minął');
  expect(bookingTime(undefined, start)).toBe('');
});
