import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { Platform, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: (initial: unknown) => [initial, jest.fn()],
  useEffect: jest.fn(),
}));

jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'MaterialCommunityIcons' }));

jest.mock('../services/authService', () => ({ AuthService: {} }));

type ElementProps = {
  accessibilityLabel?: string;
  accessibilityRole?: string;
  children?: ReactNode;
  placeholder?: string;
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
