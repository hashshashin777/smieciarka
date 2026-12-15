import { readEmailConfirmationCallback } from '../services/emailConfirmationCallback';

const origin = 'https://wystawka.example';

test.each([
  '/auth/callback#access_token=example&type=signup',
  '/auth/callback#type=signup&access_token=example',
])('recognizes the signup token on the web callback %s', path => {
  expect(readEmailConfirmationCallback(new URL(path, origin))).toEqual({ accessToken: 'example' });
});

test.each([
  '/auth/callback',
  '/auth/callback#error_code=otp_expired&access_token=example&type=signup',
  '/auth/callback#access_token=example&type=recovery',
])('rejects unusable signup callbacks %s', path => {
  expect(readEmailConfirmationCallback(new URL(path, origin))).toEqual({ accessToken: null });
});

test('ignores the independent password recovery route', () => {
  expect(readEmailConfirmationCallback(new URL('/auth/reset#type=recovery', origin))).toBeNull();
});
