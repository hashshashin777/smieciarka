type EmailConfirmationCallback = { accessToken: string | null };

export function readEmailConfirmationCallback(url: URL): EmailConfirmationCallback | null {
  if (url.pathname !== '/auth/callback') return null;
  const hash = new URLSearchParams(url.hash.slice(1));
  if (hash.has('error') || hash.has('error_code') || url.searchParams.has('error') || url.searchParams.has('error_code')) {
    return { accessToken: null };
  }
  return { accessToken: hash.get('type') === 'signup' ? hash.get('access_token') : null };
}
