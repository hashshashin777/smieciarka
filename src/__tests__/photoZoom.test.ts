import { initialPhoto, maxZoom, photoGesture, zoomPhoto } from '../utils/photoZoom';

const screen = { width: 400, height: 800 };
const landscape = { width: 1600, height: 800 };

test('pinching stays anchored to the point under the fingers', () => {
  const pinch = photoGesture([{ locationX: 200, locationY: 400 }, { locationX: 300, locationY: 400 }], screen);
  expect(pinch).toEqual({ x: 50, y: 0, distance: 100 });
  expect(zoomPhoto(initialPhoto, screen, landscape, 3, pinch)).toEqual({ x: -100, y: 0, scale: 3 });
});

test('panning respects the fitted image, including letterboxing', () => {
  const point = photoGesture([{ locationX: 180, locationY: 410 }], screen);
  expect(point).toEqual({ x: -20, y: 10, distance: 0 });
  const result = zoomPhoto({ ...initialPhoto, scale: 2 }, screen, landscape, 2, point, { x: 600, y: 600 });
  expect(result).toEqual({ scale: 2, x: 200, y: 0 });
});

test('portrait photos can pan vertically and reset without an offset', () => {
  const portrait = { width: 600, height: 1800 };
  const zoomed = zoomPhoto(initialPhoto, screen, portrait, 10, { x: 0, y: 400 });
  expect(zoomed).toEqual({ scale: maxZoom, x: 0, y: -1600 });
  expect(zoomPhoto(zoomed, screen, portrait, 0.1)).toEqual(initialPhoto);
});
