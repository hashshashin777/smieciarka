import { listingProblem, renewalProblem } from '../utils/listingRules';
import { defaults } from '../utils/globalSettings';
it.each(['oddam', 'wystawka'])('changes photo requirements for %s', (type) => {
  const x = { ...defaults, [type === 'oddam' ? 'giveawayPhoto' : 'streetPhoto']: 0 };
  expect(listingProblem(type, 'A', '', [], x)).toBe('');
  expect(listingProblem(type, 'A', '', [], defaults)).toBeTruthy();
  expect(listingProblem(type, 'A', '', [1, 2], { ...x, photoCount: 1 })).toBeTruthy();
  expect(listingProblem(type, 'A', '', [1048576], { ...x, photoMB: 1 })).toBe('');
  expect(listingProblem(type, 'A', '', [1048577], { ...x, photoMB: 1 })).toBeTruthy();
});
it('validates both text bounds at submission', () => {
  expect(listingProblem('oddam', 'a'.repeat(81), '', [1], defaults)).toBeTruthy();
  expect(listingProblem('oddam', 'A', 'a'.repeat(1001), [1], defaults)).toBeTruthy();
  expect(listingProblem('oddam', 'a'.repeat(80), 'a'.repeat(1000), [1], defaults)).toBe('');
});
it('enforces renewal count and restoration cutoff independently', () => {
  expect(renewalProblem('extend', 0, 0, 0, { maxExtensions: 0 })).toBeTruthy();
  expect(renewalProblem('extend', 2, 0, 0, { maxExtensions: 3 })).toBe('');
  expect(renewalProblem('restore', 3, 0, 86400000, { restoreDays: 1 })).toBe('');
  expect(renewalProblem('restore', 0, 0, 86400001, { restoreDays: 1 })).toBeTruthy();
});
