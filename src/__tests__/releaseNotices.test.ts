import {
  standard,
  validOptions,
  validStore,
  compareVersions,
  updateStatus,
  palette,
  getOptions,
  noticeColor,
  noticeText,
} from '../utils/platformSettings';

const storeUrl = 'https://play.google.com/store/apps/details?id=fun.wystawka.app';
const ios = 'https://apps.apple.com/pl/app/id123456789';
const settings = { ...standard, minimumVersion: '1.2.0', suggestedVersion: '1.10.0', storeUrl };
it('compares numeric components, not text', () => {
  expect(compareVersions('1.10.0', '1.2.0')).toBeGreaterThan(0);
  expect(compareVersions('2.0.0', '1.99.99')).toBeGreaterThan(0);
  expect(validOptions(settings)).toBe(true);
});
it.each([
  ['1.1.99', 'required'],
  ['1.2.0', 'suggested'],
  ['1.9.9', 'suggested'],
  ['1.10.0', 'none'],
  ['2.0.0', 'none'],
])('version %s shows %s', (version, result) => {
  expect(updateStatus(settings, 'android', version)).toBe(result);
  expect(updateStatus({ ...settings, storeUrl: ios }, 'ios', version)).toBe(result);
  expect(updateStatus(settings, 'web', version)).toBe('none');
});
it('keeps updates off by default and avoids unrelated platforms', () => {
  expect(updateStatus(standard, 'android', '1.0.0')).toBe('none');
  expect(updateStatus(settings, 'ios', '1.0.0')).toBe('none');
  expect(updateStatus(settings, 'android', null)).toBe('none');
  expect(validStore('web', ios)).toBe(false);
});
it.each([
  { minimumVersion: '2.0.0' },
  { minimumVersion: '1.1' },
  { minimumVersion: '1.0.x' },
  { suggestedVersion: '1.01.0' },
  { storeUrl: '' },
  { storeUrl: ios + '.example' },
  { storeUrl: storeUrl + '&x=1' },
  { maintenanceText: ' ' },
  { bannerColor: 'pink' },
])('rejects invalid %p', (patch) =>
  expect(validOptions({ ...settings, ...patch } as typeof settings)).toBe(false),
);
it('shows the chosen color, type and beta label', () => {
  expect(noticeColor({ ...standard, bannerColor: 'green' })).toBe('#065F46');
  expect(noticeText(standard)).toContain('Beta');
  expect(noticeText({ ...standard, beta: false })).not.toContain('Beta');
  expect(noticeText({ ...standard, beta: false, tone: 'urgent', bannerText: 'Próba' })).toBe('Pilne · Próba');
});

it('preserves every saved swatch and keeps it distinct from automatic tones', () => {
  const options = Object.keys(palette) as (keyof typeof palette)[];
  const backgrounds = new Set<string>();
  for (const bannerColor of options) {
    const saved = { ...standard, bannerColor };
    expect(validOptions(saved)).toBe(true);
    expect(getOptions({ web: saved }, 'web').bannerColor).toBe(bannerColor);
    const variants = (['info', 'warning', 'urgent'] as const).map(tone => noticeColor({ tone, bannerColor }));
    expect(new Set(variants).size).toBe(bannerColor === 'auto' ? 3 : 1);
    variants.forEach(hex => backgrounds.add(hex));
  }
  expect(backgrounds.size).toBe(15);
  for (const hex of backgrounds) {
    const [r, g, b] = [1, 3, 5].map(i => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    expect(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
});
