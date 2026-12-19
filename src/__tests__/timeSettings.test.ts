import { durationOptions, readTimes, timeControls, timeDefaults } from '../utils/timeSettings';

describe('admin time controls', () => {
  it('restores previous defaults when no settings are stored', () => {
    expect(readTimes({})).toEqual({ autoExpireHours: 12, autoExpireOddamDays: 30,
      extensionHours: 2, boardDays: 14, reminderHours: 24, expiringWindowHours: 48 });
  });

  it.each(timeControls)('checks both ends of $key', ({ key, max }) => {
    for (const n of [1, max]) expect(readTimes({ [key]: n })[key]).toBe(n);
    for (const n of [0, max + 1, NaN]) expect(readTimes({ [key]: n })[key]).toBe(timeDefaults[key]);
  });

  it('offers the current admin value exactly once, including nonstandard durations', () => {
    expect(durationOptions([1, 3, 7], 5, true).map(o => o.value)).toEqual([1, 3, 5, 7]);
    expect(durationOptions([2, 4], 4, false).map(o => o.label)).toEqual(['2 godz.', '4 godz. (domyślnie)']);
  });
});
