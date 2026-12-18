import { Children, isValidElement, type ReactElement, type ReactNode, useState } from 'react';
import { Platform, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthService } from '../services/authService';

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: jest.fn((initial: unknown) => [initial, jest.fn()]),
  useRef: (initial: unknown) => ({ current: initial }),
  useEffect: jest.fn(),
  useContext: () => false,
}));

jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'MaterialCommunityIcons' }));

jest.mock('../services/authService', () => ({ AuthService: { resetPassword: jest.fn() } }));

type ElementProps = {
  accessibilityLabel?: string;
  accessibilityRole?: string;
  children?: ReactNode;
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  onChangeText?: (text: string) => void;
  onPress?: () => void | Promise<void>;
  style?: StyleProp<ViewStyle>;
};

function collectElements(children: ReactNode): ReactElement<ElementProps>[] {
  const elements: ReactElement<ElementProps>[] = [];
  Children.forEach(children, (child) => {
    if (isValidElement<ElementProps>(child)) {
      elements.push(child, ...collectElements(child.props.children));
    }
  });
  return elements;
}

test('retains the light account panel and the eight-character registration hint on web', async () => {
  const originalPlatform = Platform.OS;
  try {
    Platform.OS = 'web';
    const { LoginScreenModal } =
      jest.requireActual<typeof import('../components/LoginScreenModal')>('../components/LoginScreenModal');

    const modal = await LoginScreenModal({
      visible: true,
      onClose: jest.fn(),
      onLoginProvider: jest.fn(),
      onContinueAsGuest: jest.fn(),
    });
    const elements = collectElements(modal);
    const dialog = elements.find(({ props }) => props.accessibilityLabel === 'Logowanie i rejestracja');
    const panel = collectElements(dialog?.props.children).find(({ type }) => type === SafeAreaView);
    const heading = elements.find(({ props }) => props.accessibilityRole === 'header');

    expect(heading?.props.children).toBe('Twoje Konto');
    expect(StyleSheet.flatten(panel?.props.style)?.backgroundColor).toBe('#FFFFFF');
    expect(elements.some(({ props }) => props.placeholder === 'Minimum 8 znaków')).toBe(true);
  } finally {
    Platform.OS = originalPlatform;
  }
});

test('routes a direct web password-reset link to the Expo app', () => {
  const { rewrites } = jest.requireActual<{ rewrites: { source: string; destination: string }[] }>('../../vercel.json');
  const reset = rewrites.find(({ source }) => source === '/auth/reset' || source === '/(.*)');

  expect(reset?.destination).toBe('/');
});

test('opens recovery from empty login and reports validation and sending in the form', async () => {
  const values: unknown[] = [];
  let cursor = 0;
  const state = jest.mocked(useState);
  const original = state.getMockImplementation();
  state.mockImplementation((initial?: unknown) => {
    const index = cursor++;
    if (!(index in values)) values[index] = initial;
    return [values[index], (value: unknown) => { values[index] = value; }];
  });
  const reset = jest.mocked(AuthService.resetPassword);
  reset.mockResolvedValueOnce({ ok: true });

  try {
    const { LoginScreenModal } =
      jest.requireActual<typeof import('../components/LoginScreenModal')>('../components/LoginScreenModal');
    const props = { visible: true, onClose: jest.fn(), onLoginProvider: jest.fn(), onContinueAsGuest: jest.fn() };
    async function render() {
      cursor = 0;
      return collectElements(await LoginScreenModal(props));
    }
    function button(elements: ReactElement<ElementProps>[], label: string) {
      const match = elements.find(({ props }) => props.onPress &&
        collectElements(props.children).some(({ props }) => props.children === label));
      expect(match).toBeDefined();
      return match!.props;
    }

    await button(await render(), 'Logowanie').onPress?.();
    await button(await render(), 'Nie pamiętasz hasła?').onPress?.();
    const recovery = await render();
    const input = recovery.find(({ props }) => props.accessibilityLabel === 'Adres e-mail' && props.autoFocus);
    expect(input).toBeDefined();
    expect(recovery.some(({ props }) => props.placeholder === 'Wpisz hasło')).toBe(false);
    expect(reset).not.toHaveBeenCalled();

    await button(recovery, 'Wyślij link do resetu').onPress?.();
    expect((await render()).some(({ props }) =>
      props.accessibilityRole === 'alert' && props.children === 'Podaj adres e-mail powiązany z kontem.')).toBe(true);
    expect(reset).not.toHaveBeenCalled();

    input!.props.onChangeText?.(' test@example.com ');
    await button(await render(), 'Wyślij link do resetu').onPress?.();
    expect(reset).toHaveBeenCalledWith('test@example.com');
    const sent = await render();
    expect(sent.some(({ props }) =>
      props.accessibilityRole === 'alert' && typeof props.children === 'string' && props.children.includes('Sprawdź pocztę'))).toBe(true);
    expect(button(sent, 'Wyślij link do resetu').disabled).toBe(true);

    await button(sent, 'Wróć do logowania').onPress?.();
    expect((await render()).some(({ props }) => props.placeholder === 'Wpisz hasło')).toBe(true);
  } finally {
    if (original) state.mockImplementation(original);
    reset.mockReset();
  }
});
