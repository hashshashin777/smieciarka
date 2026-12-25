import type { PostItem } from '../types';
import { listingTabs, mobileListingTabs } from '../utils/listingFilters';

const coords = { latitude: 51.25, longitude: 22.57 };
const chair = {
  id: 'chair',
  title: 'Fotel',
  description: 'Zielony',
  category: 'meble',
  type: 'oddam',
  location: { ...coords, isExact: false },
} as PostItem;
const lamp: PostItem = {
  ...chair, id: 'lamp', title: 'Lampa', description: 'Biała',
  location: { ...chair.location, latitude: 51.35 },
};
const shelf: PostItem = { ...lamp, id: 'shelf', title: 'Regał', type: 'wystawka' };
const items = [chair, lamp, shelf];

describe('listing tabs', () => {
  it('shows both giveaways by default even when both are outside the initial map radius', () => {
    const { tabs, outside } = mobileListingTabs([chair, lamp], {
      query: '',
      coords: { latitude: 52.23, longitude: 21.01 },
    });
    expect(tabs.all).toEqual([chair, lamp]);
    expect(tabs.oddam).toEqual(tabs.all);
    expect(tabs.wystawka).toEqual([]);
    expect(outside.oddam).toBe(0);
  });

  it('counts only visible results in each tab and separates more distant matches by type', () => {
    const { tabs, outside } = mobileListingTabs(items, { query: '', coords, maxDistanceKm: 1 });
    expect(tabs).toEqual({ all: [chair], wystawka: [], oddam: [chair] });
    expect(outside).toEqual({ all: 2, oddam: 1, wystawka: 1 });
  });

  it('removes just the distance filter and retains the search and selected tab', () => {
    const filters = { query: '  LAmpA ', coords };
    const nearby = mobileListingTabs(items, { ...filters, maxDistanceKm: 3 });
    expect(nearby.tabs.oddam).toHaveLength(0);
    expect(nearby.outside).toEqual({ all: 1, oddam: 1, wystawka: 0 });
    const anyDistance = mobileListingTabs(items, { ...filters, maxDistanceKm: 0 });
    expect(anyDistance.tabs.oddam).toEqual([lamp]);
    expect(anyDistance.outside.oddam).toBe(0);
  });

  it('does not offer to expand the distance for a search that has no matches', () => {
    const result = mobileListingTabs(items, { query: 'kanapa', coords, maxDistanceKm: 1 });
    expect(result.tabs.all).toHaveLength(0);
    expect(result.outside.all).toBe(0);
  });

  it('keeps matches without GPS and preserves the order of the filtered results', () => {
    const result = mobileListingTabs(items, { query: 'biała', coords: null, maxDistanceKm: 1 });
    expect(result.tabs).toEqual({ all: [lamp, shelf], oddam: [lamp], wystawka: [shelf] });
    expect(listingTabs([shelf, lamp, chair]).oddam).toEqual([lamp, chair]);
  });
});
