import type { PostItem } from '../types';
import { calculateDistance } from './helpers';

// Each tab's count comes from the same array that it displays.
export function listingTabs(items: PostItem[]) {
  return {
    all: items,
    wystawka: items.filter((item) => item.type === 'wystawka'),
    oddam: items.filter((item) => item.type === 'oddam'),
  };
}

type Filters = {
  query: string;
  coords: { latitude: number; longitude: number } | null;
  maxDistanceKm?: number;
};

export function mobileListingTabs(visibleItems: PostItem[], { query, coords, maxDistanceKm = 0 }: Filters) {
  const phrase = query.trim().toLowerCase();
  const outside = { all: 0, wystawka: 0, oddam: 0 };
  const matching = visibleItems.filter((item) => {
    if (
      phrase &&
      !item.title.toLowerCase().includes(phrase) &&
      !item.description?.toLowerCase().includes(phrase) &&
      !item.category.toLowerCase().includes(phrase) &&
      !item.location.address?.toLowerCase().includes(phrase)
    ) return false;

    if (maxDistanceKm > 0 && coords) {
      const { latitude, longitude } = item.location;
      const distance = calculateDistance(coords.latitude, coords.longitude, latitude, longitude).value;
      if (distance > maxDistanceKm) {
        outside.all++;
        outside[item.type]++;
        return false;
      }
    }
    return true;
  });
  return { tabs: listingTabs(matching), outside };
}
