import { exactPickupCoordinates } from '../services/pickupGeocoding';

const point = { city: 'Warszawa', number: '1', accuracy: '1', x: '21.0067752801751', y: '52.2319152245791' };

test('reads the address point in longitude/latitude order', () => {
  expect(exactPickupCoordinates({ type: 'address', results: { 1: point } }))
    .toEqual({ latitude: 52.2319152245791, longitude: 21.0067752801751 });
});

test('rejects imprecise, projected and ambiguous address results', () => {
  expect(exactPickupCoordinates({ type: 'address', results: { 1: { ...point, number: undefined } } })).toBeNull();
  expect(exactPickupCoordinates({ type: 'address', results: { 1: { ...point, x: '637005' } } })).toBeNull();
  expect(exactPickupCoordinates({ type: 'address', results: { 1: { ...point, accuracy: '0.8' } } })).toBeNull();
  expect(exactPickupCoordinates({ type: 'address', results: { 1: point, 2: point } })).toBeNull();
});
