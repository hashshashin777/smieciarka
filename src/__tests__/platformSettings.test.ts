import {
  activeNotice,
  getOptions,
  parseTime,
  formatTime,
  standard,
  validOptions,
  toggles,
  keys,
  labels,
} from '../utils/platformSettings';

it.each(Object.keys(toggles))('changes %s only on the chosen platform', (k) => {
  const option = { ...standard, [k]: false };
  expect(validOptions(option)).toBe(true);
  const state = { android: option };
  expect(getOptions(state, 'web')).toEqual(standard);
  expect(getOptions(state, 'ios')).toEqual(standard);
  expect(getOptions(state, 'android')).toEqual(option);
  expect(validOptions({ ...option, [k]: 1 })).toBe(false);
});
it('observes both schedule boundaries and the switch', () => {
  const x = { ...standard, start: 100, end: 200 };
  expect([99, 100, 199, 200].map((t) => activeNotice(x, t))).toEqual([false, true, true, false]);
  expect(activeNotice({ ...x, bannerEnabled: false }, 120)).toBe(false);
  expect(activeNotice(standard, 123)).toBe(true);
});
it.each([
  { bannerText: ' ' },
  { bannerText: 'a'.repeat(241) },
  { start: 99, end: 98 },
  { tone: 'invalid' },
  { end: NaN },
  { start: -1 },
  { extra: 1 },
])('rejects invalid options %p', (patch) =>
  expect(validOptions({ ...standard, ...patch } as typeof standard)).toBe(false),
);
it('uses local minutes and rejects impossible dates', () => {
  expect(parseTime('')).toBe(0);
  expect(parseTime('2027-02-29 12:00')).toBeNaN();
  expect(formatTime(parseTime('2028-02-29 12:00'))).toBe('2028-02-29 12:00');
  expect(keys.every((k) => labels[k])).toBe(true);
});
