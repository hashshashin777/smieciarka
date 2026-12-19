import { isLibrary, publicImages, withSlot, bannerFormat, maxBytes } from '../utils/bannerLibrary';
const path = 'web/aa55aabb-11aa-41bc-8dea-c973101a7bdb.png';
const valid = { revision: 2, undo_count: 1, slides: { web: [path] } };
it('only accepts shared paths assigned to the right location', () => {
  expect(isLibrary(valid)).toBe(true);
  expect(isLibrary({ ...valid, slides: {} })).toBe(true);
  for (const slides of [
    { web: ['file:///tmp/image.png'] },
    { home: [path] },
    { web: [path + '?old'] },
    { web: Array(21).fill(path) },
    { web: ['data:image/png;base64,test'] },
    { board: null },
    [],
  ])
    expect(isLibrary({ ...valid, slides })).toBe(false);
});
it('keeps the original order and clears only the reset location', () => {
  const next = withSlot(valid.slides, 'home', ['hero', 'second']);
  expect(publicImages(next, (p) => 'public/' + p).home).toEqual(['public/hero', 'public/second']);
  expect(withSlot(next, 'home', [])).toEqual(valid.slides);
  expect(() => withSlot(next, 'home', Array(21).fill('a'))).toThrow();
});
it('checks image bytes, not a supplied filename', () => {
  expect(
    bannerFormat(
      Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 2, 0, 0, 0, 2])
        .buffer,
    )[0],
  ).toBe('png');
  for (const bad of [
    new ArrayBuffer(0),
    new ArrayBuffer(maxBytes + 1),
    new Uint8Array([60, 115, 118, 103, 62]).buffer,
  ])
    expect(() => bannerFormat(bad)).toThrow();
});
