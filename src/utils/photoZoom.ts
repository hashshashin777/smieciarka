export interface Size { width: number; height: number }
export interface PhotoTransform { scale: number; x: number; y: number }
interface Touch { locationX: number; locationY: number }

export const initialPhoto = { scale: 1, x: 0, y: 0 };
export const maxZoom = 5;

export function photoGesture(touches: readonly Touch[], viewport: Size) {
  const [a, b = a] = touches;
  return {
    x: (a.locationX + b.locationX - viewport.width) / 2,
    y: (a.locationY + b.locationY - viewport.height) / 2,
    distance: Math.hypot(a.locationX - b.locationX, a.locationY - b.locationY),
  };
}

// Coordinates are relative to the center of the untransformed viewport.
export function zoomPhoto(
  current: PhotoTransform,
  viewport: Size,
  image: Size,
  requestedScale: number,
  from = { x: 0, y: 0 },
  to = from,
): PhotoTransform {
  const scale = Math.max(1, Math.min(requestedScale, maxZoom));
  if (scale === 1 || !image.width || !image.height) return initialPhoto;

  const fit = Math.min(viewport.width / image.width, viewport.height / image.height);
  const ratio = scale / current.scale;
  function offset(axis: 'x' | 'y', size: keyof Size) {
    const limit = Math.max(0, (image[size] * fit * scale - viewport[size]) / 2);
    const shift = to[axis] - (from[axis] - current[axis]) * ratio;
    return Math.max(-limit, Math.min(shift, limit));
  }
  return { scale, x: offset('x', 'width'), y: offset('y', 'height') };
}
