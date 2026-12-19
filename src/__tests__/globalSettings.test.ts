import type { PostItem } from '../types';
import { defaults, fields, isConfig, radarAllowed, mapListings, guestLimitReached } from '../utils/globalSettings';

const point = { latitude: 51, longitude: 22 };
const now = Date.parse('2026-03-15T23:05:00Z');
const offer = { id: 'one', location: point, status: 'active', createdAt: new Date(now).toISOString() } as PostItem;

describe('global configuration', () => {
  it('requires all 21 controls, with valid defaults', () => {
    expect(fields).toHaveLength(21);
    expect(isConfig(defaults)).toBe(true);
    expect(isConfig({})).toBe(false);
  });
  it.each(fields)('validates $key', ({ key, min, max }) => {
    for (const n of [min, max]) expect(isConfig({ ...defaults, [key]: n })).toBe(true);
    for (const n of [min - 1, max + 1, min + 0.1, null]) expect(isConfig({ ...defaults, [key]: n })).toBe(false);
  });
  it('uses the Polish calendar day and counts active listings separately', () => {
    const yesterday = { ...offer, createdAt: new Date(now - 600000).toISOString() };
    expect(guestLimitReached([yesterday], now, { ...defaults, guestDaily: 1 })).toBe(false);
    expect(guestLimitReached([yesterday], now, { ...defaults, guestActive: 1 })).toBe(true);
    expect(guestLimitReached([offer], now, { ...defaults, guestDaily: 1 })).toBe(true);
  });
  it('handles quiet hours across midnight and the exact cooldown', () => {
    const at = (hour: number) => new Date(2026, 0, 3, hour);
    expect(radarAllowed(defaults, at(22), 0)).toBe(false);
    expect(radarAllowed(defaults, at(7), 0)).toBe(false);
    expect(radarAllowed(defaults, at(8), +at(8) - 900000)).toBe(true);
    expect(radarAllowed(defaults, at(8), +at(8) - 899999)).toBe(false);
    expect(radarAllowed({ ...defaults, quietEnd: 22 }, at(22), 0)).toBe(true);
  });
  it('limits only markers, retaining closest offers', () => {
    const distant = { ...offer, id: 'two', location: { ...point, latitude: 52, isExact: false } };
    expect(mapListings([distant, offer], point, defaults)).toEqual([offer]);
    expect(mapListings(Array(20).fill(offer), null, { ...defaults, markers: 10 })).toHaveLength(10);
  });
});
