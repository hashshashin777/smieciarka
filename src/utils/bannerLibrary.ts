import type { BannerSlotId, CustomBannerImages } from '../constants/banners';

export type Slides = Partial<Record<BannerSlotId, string[]>>;
export type Library = { revision: number; slides: Slides; undo_count: number };
export const bucket = 'ad-banners';
export const maxBytes = 5 * 1024 * 1024;
export const maxSlides = 20;
export function isLibrary(value: unknown): value is Library {
  const row = value as Library;
  if (
    !row ||
    !Number.isInteger(row.revision) ||
    row.revision < 1 ||
    !Number.isInteger(row.undo_count) ||
    !row.slides ||
    typeof row.slides !== 'object' ||
    Array.isArray(row.slides)
  )
    return false;
  return Object.entries(row.slides).every(
    ([slot, paths]) =>
      /^(home|web|list|board|map|chat|saved)$/.test(slot) &&
      Array.isArray(paths) &&
      paths.length > 0 &&
      paths.length <= maxSlides &&
      paths.every(
        (path) =>
          typeof path === 'string' &&
          path.startsWith(slot + '/') &&
          /^[a-z]+\/[a-f0-9-]{36}\.(png|jpg|gif|webp)$/.test(path),
      ),
  );
}
export function publicImages(slides: Slides, resolve: (path: string) => string): CustomBannerImages {
  return Object.fromEntries(Object.entries(slides).map(([key, paths]) => [key, paths.map(resolve)]));
}
export function withSlot(slides: Slides, slot: BannerSlotId, values: string[]) {
  if (values.length > maxSlides) throw Error('Jedno miejsce może mieć do 20 slajdów.');
  const next = { ...slides };
  if (values.length) next[slot] = values;
  else delete next[slot];
  return next;
}
export function bannerFormat(buffer: ArrayBuffer) {
  const b = new Uint8Array(buffer);
  if (b.length > maxBytes) throw Error('Pojedynczy obraz może mieć maksymalnie 5 MB.');
  const tag = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
  if (b.length >= 24 && b[0] === 137 && tag(1, 7) === 'PNG\r\n\x1a\n' && tag(12, 4) === 'IHDR')
    return ['png', 'image/png'];
  if (b.length > 12 && b[0] === 255 && b[1] === 216 && b[2] === 255) return ['jpg', 'image/jpeg'];
  if (b.length > 13 && ['GIF87a', 'GIF89a'].includes(tag(0, 6))) return ['gif', 'image/gif'];
  if (b.length > 16 && tag(0, 4) === 'RIFF' && tag(8, 4) === 'WEBP') return ['webp', 'image/webp'];
  throw Error('Wybierz prawidłowy obraz PNG, JPG, GIF lub WebP.');
}
