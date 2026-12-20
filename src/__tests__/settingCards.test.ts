import { defaults, fields } from '../utils/globalSettings';
import { devices, toggles, keys, labels, describe, standard } from '../utils/platformSettings';
import { groups, help } from '../utils/adminSettings';
import { settingCards, parseNumber, suggestions, displayValue } from '../utils/settingCards';

it('puts every setting in exactly one card in the right section', () => {
  for (const {items} of groups) {
    const actual = settingCards(items).flatMap(card => card.rows.map(row => row.key));
    expect(actual.sort()).toEqual(items.map(row => row.key).sort());
  }
  const all = groups.flatMap(group => settingCards(group.items).flatMap(card => card.rows.map(row => row.key)));
  expect(all).toHaveLength(74);
  expect(new Set(all)).toEqual(new Set(Object.keys(defaults)));
  expect(new Set(all).size).toBe(74);
  for (const key of all) expect(help[key].trim()).toBeTruthy();
});

it('keeps labels and help for all 84 platform settings', () => {
  expect(Object.keys(devices)).toEqual(['web', 'android', 'ios']);
  const mobileOnly = ['minimumVersion', 'suggestedVersion', 'storeUrl'];
  const counts = Object.keys(devices).map(device =>
    keys.filter(key => device !== 'web' || !mobileOnly.includes(key)).length);
  expect(counts).toEqual([26, 29, 29]);
  for (const [, tip] of Object.values(toggles)) expect(tip.trim()).toBeTruthy();
  for (const key of keys) {
    expect(labels[key].trim()).toBeTruthy();
    expect(describe(key, standard).trim()).toBeTruthy();
  }
});
it('searches by card or by parameter name', () => {
  expect(settingCards(fields,'Rotacja grafik').flatMap(c=>c.rows.map(r=>r.key))).toEqual(['bannerIntervalSeconds','adPauseSeconds']);
  expect(settingCards(fields, '   ROTACJA BANERÓW  ')[0].rows).toHaveLength(1);
  expect(settingCards(fields, 'xyzzy')).toHaveLength(0);
});
it.each(fields.filter(f => f.unit))('validates numbers and offers safe shortcuts for $key', row => {
  expect(parseNumber(String(row.min),row)).toBe(row.min);
  expect(parseNumber(String(row.max),row)).toBe(row.max);
  for (const text of ['', ' ', '4.5','2e1', '0x10', 'abc', String(row.min-1),String(row.max+1)]) {
    expect(parseNumber(text,row)).toBeNull();
  }
  const options = suggestions(row);
  expect(options).toContain(defaults[row.key]);
  expect(new Set(options).size).toBe(options.length);
  for (const n of options) expect(parseNumber(String(n),row)).toBe(n);
});
it('offers a full day of local hours and distinguishes midnight from off', () => {
  const hour=fields.find(f=>f.key==='quietStart')!;
  expect(suggestions(hour)).toHaveLength(24);
  expect(displayValue(hour,0)).toEqual('00:00');
  expect(displayValue(hour,23)).toEqual('23:00');
  expect(displayValue(fields.find(f=>f.key==='guestVotes')!,0)).toEqual('Nie');
});
