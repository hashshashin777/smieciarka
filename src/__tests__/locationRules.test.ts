import { defaults, mapListings } from '../utils/globalSettings';
import type { PostItem } from '../types';

it('changes approximate pins only and keeps stored coordinates intact', () => {
  const location = { latitude: 51.25, longitude: 22.56, isExact: false };
  const item = { type: 'oddam', location } as PostItem;
  const pin = (meters: number) =>
    mapListings([item], null, { ...defaults, privacyMeters: meters })[0].location;
  expect(pin(100)).not.toEqual(pin(2000));
  expect(location.latitude).toBe(51.25);
  item.location = { ...location, isExact: true, publishExactPickupAddress: true, address: 'Test' };
  expect(pin(300)).toEqual(item.location);
  item.type = 'wystawka';
  expect(pin(500)).toEqual(item.location);
});
