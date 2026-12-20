import { defaults } from '../utils/globalSettings';
import { desktopBanner, canAdvertise, insertAdAfter, nextImpressions, validRange } from '../utils/adRules';
const now = new Date(2026, 1, 1, 12).getTime();
const cfg = { ...defaults, adsEnabled: true };
it('places ads after each complete group of visible offers', () => {
  expect(
    Array.from({ length: 22 }, (_, i) => i + 1).filter((n) => insertAdAfter(n - 1, cfg.adEvery)),
  ).toEqual([10, 20]);
  expect(insertAdAfter(2, 3)).toBe(true);
});
it('respects master, placement and calendar switches', () => {
  expect(canAdvertise('map', cfg, {}, now)).toBe(false);
  expect(canAdvertise('chat', cfg, {}, now)).toBe(false);
  expect(canAdvertise('board', cfg, {}, now)).toBe(true);
  expect(canAdvertise('board', { ...cfg, adBoard: 0 }, {}, now)).toBe(false);
  expect(canAdvertise('map', { ...cfg, adMap: 1 }, {}, now)).toBe(true);
  expect(canAdvertise('chat', { ...cfg, adChat: 1 }, {}, now)).toBe(true);
  expect(canAdvertise('list', { ...cfg, adsEnabled: false }, {}, now)).toBe(false);
  expect(canAdvertise('list', cfg, { list: { status: 'draft' } }, now)).toBe(false);
  const period = { status: 'published' as const, startDate: '2026-02-01', endDate: '2026-02-01' };
  expect(validRange({ ...period, endDate: '2026-02-30' })).toBe(false);
  expect(validRange({ ...period, endDate: '2026-01-30' })).toBe(false);
  expect(canAdvertise('list', cfg, { list: period }, now)).toBe(true);
  expect(canAdvertise('list', cfg, { list: period }, now + 86400000)).toBe(false);
  expect(canAdvertise('list', cfg, { list: period }, now - 86400000)).toBe(false);
});
it('caps full screen ads and retains the gap across midnight', () => {
  expect(nextImpressions([], cfg, now)).toBeNull();
  const on = { ...cfg, adFull: 1 };
  expect(nextImpressions([now - 899999], on, now)).toBeNull();
  expect(nextImpressions([now - 900000], on, now)).toHaveLength(2);
  expect(nextImpressions([now - 1800000, now - 900000], on, now)).toBeNull();
  const midnight = new Date(2026, 1, 2).getTime();
  expect(nextImpressions([midnight - 60000], on, midnight)).toBeNull();
  expect(nextImpressions([midnight - 900000], on, midnight)).toEqual([midnight]);
});

describe('desktop landing banner', () => {
  const enabled = (slot: 'map' | 'web') => canAdvertise(slot, cfg, {}, now);
  it('displays the web carousel when the initial map has no dedicated ad', () => {
    expect(desktopBanner('map', slot => slot === 'web' && enabled(slot))).toBe('web');
  });
  it('uses the dedicated map ad alone when active and returns to the panorama outside its dates', () => {
    const on = { ...cfg, adMap: 1 };
    expect(desktopBanner('map', slot => canAdvertise(slot, on, {}, now))).toBe('map');
    const calendar = { map: { status: 'published' as const, startDate: '2027-01-01' } };
    expect(desktopBanner('map', slot => canAdvertise(slot, on, calendar, now))).toBe('web');
  });
  it('honors disabled ads and unpublished web schedules', () => {
    expect(desktopBanner('map', slot => canAdvertise(slot, { ...cfg, adsEnabled: false }, {}, now))).toBeNull();
    expect(desktopBanner('map', slot => canAdvertise(slot, cfg, {web:{status:'draft'}}, now))).toBeNull();
  });
  it('preserves listing and other dedicated placements', () => {
    for (const tab of ['all', 'wystawka', 'oddam']) expect(desktopBanner(tab, () => true)).toBe('web');
    for (const tab of ['chat', 'board', 'saved']) expect(desktopBanner(tab, () => true)).toBeNull();
  });
});
