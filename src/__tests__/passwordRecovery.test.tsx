import type { Session } from '@supabase/supabase-js';
import { PasswordRecoveryModal } from '../components/PasswordRecoveryModal';
import { supabase } from '../services/supabase';

jest.mock('../services/supabase', () => ({
  supabase: { auth: { onAuthStateChange: jest.fn() } },
}));

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: (initial: unknown) => [initial, jest.fn()],
  useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot(),
}));

const [[onAuthEvent]] = jest.mocked(supabase!.auth.onAuthStateChange).mock.calls;
const session = { user: { id: 'recovery-account' } } as Session;

test('opens the recovery form for a verified event received before the form mounts', () => {
  onAuthEvent('PASSWORD_RECOVERY', session);
  expect(PasswordRecoveryModal().props.visible).toBe(true);

  onAuthEvent('SIGNED_OUT', null);
  expect(PasswordRecoveryModal().props.visible).toBe(false);

  onAuthEvent('SIGNED_IN', session);
  expect(PasswordRecoveryModal().props.visible).toBe(false);
});
