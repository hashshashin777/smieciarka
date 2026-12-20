import { availability, distanceInMeters } from '../utils/availability';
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
