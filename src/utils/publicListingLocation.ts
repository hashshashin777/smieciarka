import type { PostItem } from '../types';

export function publicListingLocation(type: PostItem['type'], location: PostItem['location']): PostItem['location'] {
  if (type !== 'oddam') return location;

  const address = location.publishExactPickupAddress === true ? location.address?.trim() : undefined;

  if (address && location.isExact) return { ...location, address };

  return {
    ...(address ? { address, publishExactPickupAddress: true } : {}),
    latitude: Math.round(location.latitude * 100) / 100,
    longitude: Math.round(location.longitude * 100) / 100,
    isExact: false,
  };
}
