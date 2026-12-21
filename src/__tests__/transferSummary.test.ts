import { transferSummary, multiplePendingReports } from '../services/transferSummary';

test('private history counts snapshot once on refresh, including equal titles', () => {
  const row = { given: true, title: 'Stół', completed: '2026-12-21' };
  const rows = [row, {...row, given: false}];
  for (let i = 0; i < 2; i++) expect(transferSummary(rows)).toEqual({given: 1, received: 1});
  expect(transferSummary([])).toEqual({given: 0, received: 0});
});
test('multiple reports require an open case, respect canonical count and support legacy fields', () => {
  expect(multiplePendingReports({reportCount: 2})).toBe(true);
  expect(multiplePendingReports({reportsCount: 1, reportCount: 3})).toBe(false);
  expect(multiplePendingReports({caseStatus: 'resolved', reportsCount: 4})).toBe(false);
  expect(multiplePendingReports({})).toBe(false);
});
