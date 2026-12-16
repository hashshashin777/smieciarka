import { publicListingLocation } from '../utils/publicListingLocation';

const exact = { latitude: 52.231917, longitude: 21.006713, address: 'Fikcyjna 123', isExact: true };

test('publiczne Oddam zawiera przybliżony punkt bez adresu, również przy ponownym zapisie', () => {
  const publicLocation = publicListingLocation('oddam', exact);
  expect(publicLocation).toEqual({ latitude: 52.23, longitude: 21.01, isExact: false });
  expect(publicListingLocation('oddam', publicLocation)).toEqual(publicLocation);
});

test('publiczna wystawka uliczna zachowuje punkt i adres', () => {
  expect(publicListingLocation('wystawka', exact)).toEqual(exact);
});
