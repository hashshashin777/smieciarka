import type { PostItem } from '../types';

export function publicListingLocation(type: PostItem['type'], location: PostItem['location']): PostItem['location'] {
  if (type !== 'oddam') return location;

  return {
    latitude: Math.round(location.latitude * 100) / 100,
    longitude: Math.round(location.longitude * 100) / 100,
    isExact: false,
  };
}
