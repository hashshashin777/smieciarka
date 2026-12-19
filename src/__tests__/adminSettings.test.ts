import { defaults, fields } from '../utils/globalSettings';
import { help, groups, parseSettings, resetGroup, differences } from '../utils/adminSettings';

it('covers every setting once in the panel', () => {
  expect(groups.flatMap((g) => g.items)).toEqual(fields);
  expect(new Set(fields.map((f) => f.key)).size).toBe(Object.keys(defaults).length);
});
it.each(fields)('explains, imports and restores $key without affecting other sections', (f) => {
  expect(help[f.key].length).toBeGreaterThan(45);
  const changed = { ...defaults, [f.key]: defaults[f.key] === f.min ? f.max : f.min };
  const copy = parseSettings(JSON.stringify(changed));
  expect(copy).toEqual(changed);
  expect(differences(defaults, changed)).toEqual([f]);
  for (const group of groups) {
    expect(resetGroup(changed, defaults, group.items)).toEqual(group.items.includes(f) ? defaults : changed);
  }
  expect(parseSettings(JSON.stringify({ ...defaults, [f.key]: f.max + 1 }))).toBeNull();
});
it.each(['{', 'null', '{}', JSON.stringify({ ...defaults, editable: true })])(
  'rejects invalid snapshots',
  (raw) => expect(parseSettings(raw)).toBeNull(),
);
