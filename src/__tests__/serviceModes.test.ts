import {
  standard,
  allowedView,
  entryMode,
  publicationError,
  validOptions,
  getOptions,
} from '../utils/platformSettings';

it.each(['map', 'board', 'chat'] as const)('redirects a disabled %s on both layouts', (view) => {
  const off = { ...standard, [view]: false };
  expect(allowedView(view, standard, 'list')).toBe(view);
  expect(allowedView(view, off, 'list')).toBe('list');
  expect(allowedView(view, off, 'all')).toBe('all');
});
it('keeps an access route when guests are disabled', () => {
  const required = { ...standard, guests: false };
  expect(entryMode(required, false, false)).toBe('login');
  expect(entryMode(required, true, false)).toBe('normal');
  expect(validOptions({ ...required, login: false })).toBe(false);
  expect(validOptions({ ...required, accountsEnabled: false })).toBe(false);
  expect(publicationError(required, 'oddam', true)).toBeTruthy();
});
it('keeps maintenance controls reachable for the editor', () => {
  const o = { ...standard, maintenance: true };
  expect(entryMode(o, true, true)).toBe('normal');
  expect(entryMode(o, true, false)).toBe('maintenance');
  expect(entryMode(o, false, false)).toBe('maintenance');
});
it.each(['maintenance', 'readOnly'])('pauses all post types for %s', (flag) => {
  for (const kind of ['oddam', 'wystawka', 'board'])
    for (const guest of [true, false]) {
      expect(publicationError({ ...standard, [flag]: true }, kind, guest)).toBeTruthy();
    }
});
it('preserves older saved options and respects disabled board', () => {
  const o = getOptions({ web: { ...standard, board: false } }, 'web');
  expect(publicationError(o, 'board', false)).toBeTruthy();
  expect(publicationError(o, 'oddam', false)).toBe('');
});
