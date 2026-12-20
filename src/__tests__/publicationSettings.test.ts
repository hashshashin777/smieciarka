import { standard, getOptions, validOptions, publicationError } from '../utils/platformSettings';

it.each([
  ['streetPosts', 'wystawka'],
  ['giveaways', 'oddam'],
  ['boardPosts', 'board'],
])('pauses %s independently', (key, kind) => {
  const off = { ...standard, [key]: false };
  for (const target of ['wystawka', 'oddam', 'board']) {
    expect(Boolean(publicationError(off, target, false))).toEqual(target === kind);
    expect(publicationError(standard, target, true)).toBe('');
    expect(publicationError({ ...standard, guestPosts: false }, target, true)).toBeTruthy();
    expect(publicationError({ ...standard, guestPosts: false }, target, false)).toBe('');
  }
});
it('preserves old platform values and fills new defaults', () => {
  const legacy = JSON.parse(JSON.stringify(standard));
  delete legacy.welcomeText;
  delete legacy.chatSend;
  legacy.adsEnabled = false;
  expect(getOptions({ web: legacy }, 'web')).toEqual({ ...standard, adsEnabled: false });
});
it('limits public greetings', () => {
  expect(validOptions({ ...standard, welcomeText: 'Witaj' })).toBe(true);
  expect(validOptions({ ...standard, welcomeText: 'x'.repeat(181) })).toBe(false);
});
