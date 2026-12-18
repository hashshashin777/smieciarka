export function squareCrop(
  w: number,
  h: number,
  zoom: number,
  x: number,
  y: number,
) {
  const width = Math.max(1, Math.floor(Math.min(w, h) / zoom));
  return {
    width,
    height: width,
    originX: Math.round((w - width) * x),
    originY: Math.round((h - width) * y),
  };
}
