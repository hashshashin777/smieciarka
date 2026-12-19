import {useThemeStyles} from '../hooks/useThemeStyles';
import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  TouchableOpacity,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
  Image,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { safeOpenUrl } from '../utils/helpers';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { APP_FONT } from '../constants/categories';
import { useWebModalEscape } from '../hooks/useWebModalEscape';
import { AuthProvider, UserProfile } from '../types';
import { AuthService } from '../services/authService';

// Oficjalne 4-kolorowe logo Google zgodne z Google Sign-In Branding Guidelines
const GoogleLogoIcon = ({ size = 20 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 48 48" style={{ marginRight: 10 }}>
    <Path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <Path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <Path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <Path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </Svg>
);

interface LoginScreenModalProps {
  registration?:boolean;login?:boolean;guests?:boolean;
  visible: boolean;
  onClose: () => void;
  onLoginProvider: (provider: AuthProvider, customName?: string, customEmail?: string) => void;
  onLoginSuccess?: (user: UserProfile) => void;
  onContinueAsGuest: () => void;
}

const socialProviders = (['facebook', 'apple'] as const).filter((provider) =>
  provider === 'facebook'
    ? process.env.EXPO_PUBLIC_FACEBOOK_AUTH_ENABLED === 'true'
    : process.env.EXPO_PUBLIC_APPLE_AUTH_ENABLED === 'true'
);

type AuthTab = 'register' | 'login' | 'recovery';

const WEB_PANEL_MAX_WIDTH = 440;
const WEB_PANEL_INSET = 12;
const isWeb = Platform.OS === 'web';

const webColors = {
  text: '#17382E',
  muted: '#4D645B',
  accent: '#08674B',
  border: '#82988D',
  divider: '#DBE7DF',
  mint: '#E5F3EA',
};

const iconColor = isWeb ? webColors.muted : '#94A3B8';
const tabAccent = isWeb ? webColors.accent : '#10B981';
const placeholderColor = isWeb ? webColors.muted : '#64748B';

export const LoginScreenModal: React.FC<LoginScreenModalProps> = ({
  visible,
  onClose,
  registration=true,login=true,guests=true,
  onLoginProvider,
  onLoginSuccess,
  onContinueAsGuest,
}) => {
  const styles=useThemeStyles(baseStyles);
  const { width, height } = useWindowDimensions();

  // Tryb: rejestracja nowego konta vs logowanie do istniejącego
  const [activeTab, setActiveTab] = useState<AuthTab>(registration?'register':'login');

  // Pola formularza e-mail
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ message: string; success?: boolean } | null>(null);

  const recoveryRequest = useRef(0);
  const recovering = activeTab === 'recovery';
  const resetLinkSent = recovering && emailFeedback?.success === true;

  const switchTab = (tab: AuthTab) => {
    setEmailFeedback(null);
    setActiveTab(tab);
  };

  const closePanel = (close: () => void) => {
    if (recovering) {
      recoveryRequest.current += 1;
      switchTab('login');
    }
    close();
  };

  useWebModalEscape(visible&&login, () => closePanel(onClose));

  // Reset pól przy zamykaniu/przełączaniu
  const resetForm = () => {
    setName('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
  };

  const handleSocialLogin = async (provider: AuthProvider) => {
    if (!login||!registration)return;
    if (provider !== 'google' && provider !== 'facebook' && provider !== 'apple') return;
    setIsLoading(true);
    try {
      const res = await AuthService.signInWithProvider(provider);
      setIsLoading(false);
      if (res.success && res.user) {
        if (onLoginSuccess) {
          onLoginSuccess(res.user);
        } else {
          onLoginProvider(provider, res.user.name, res.user.email);
        }
        onClose();
        Alert.alert(
          'Witaj w Wystawka zero-waste! 👋',
          `Pomyślnie połączono przez konto społecznościowe (${res.user.name}).\nMożesz teraz pisać i odbierać wiadomości od sąsiadów!`
        );
      } else if (res.error) {
        Alert.alert('Logowanie', res.error);
      }
    } catch {
      setIsLoading(false);
      Alert.alert('Błąd logowania', 'Nie udało się połączyć konta. Spróbuj ponownie.');
    }
  };

  const handleEmailSubmit = async () => {
    if (!login||(!registration&&activeTab==='register')||isLoading || resetLinkSent) return;
    const request = recovering ? ++recoveryRequest.current : null;
    setEmailFeedback(null);
    setIsLoading(true);

    try {
      if (recovering) {
        const address = email.trim();
        if (!address) {
          setEmailFeedback({ message: 'Podaj adres e-mail powiązany z kontem.' });
          return;
        }

        const result = await AuthService.resetPassword(address);
        if (request !== recoveryRequest.current) return;
        setEmailFeedback(result.ok
          ? { success: true, message: 'Jeśli konto z tym adresem istnieje, otrzymasz link do ustawienia nowego hasła. Sprawdź pocztę i folder spam.' }
          : { message: result.error || 'Nie udało się wysłać linku. Spróbuj ponownie.' });
        return;
      }

      const registering = activeTab === 'register';
      if (registering && password !== confirmPassword) {
        setEmailFeedback({ message: 'Wpisane hasła nie są identyczne.' });
        return;
      }

      const result = registering
        ? await AuthService.signUpWithEmail(name, email, password)
        : await AuthService.signInWithEmail(email, password);

      if ('needsEmailVerification' in result && result.needsEmailVerification) {
        setPassword('');
        setConfirmPassword('');
        setActiveTab('login');
        setEmailFeedback({
          success: true,
          message: 'Sprawdź pocztę, także folder spam. Aktywuj konto linkiem z wiadomości, a następnie zaloguj się.',
        });
        return;
      }

      if (!result.success || !result.user) {
        setEmailFeedback({ message: result.error || 'Nie udało się wykonać operacji. Spróbuj ponownie.' });
        return;
      }

      resetForm();
      if (onLoginSuccess) {
        onLoginSuccess(result.user);
      } else {
        onLoginProvider('email', result.user.name, result.user.email);
      }
      onClose();
    } catch {
      if (request === null || request === recoveryRequest.current) {
        setEmailFeedback({ message: 'Nie udało się połączyć z usługą kont. Spróbuj ponownie.' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  if(!login)return <Modal visible={visible} transparent onRequestClose={onClose}><View style={{flex:1,justifyContent:"center",padding:24,backgroundColor:"#0008"}}><TouchableOpacity accessibilityRole="button" onPress={onClose} style={{padding:24,backgroundColor:"white",borderRadius:14}}><Text style={{color:"#064E3B"}}>Logowanie jest wstrzymane. Zamknij</Text></TouchableOpacity></View></Modal>;
  return (
    <Modal
      visible={visible}
      animationType={isWeb ? 'fade' : 'slide'}
      transparent={isWeb}
      accessibilityLabel={isWeb ? 'Logowanie i rejestracja' : undefined}
      onRequestClose={() => recovering && !isLoading ? switchTab('login') : closePanel(guests?onContinueAsGuest:onClose)}
    >
      {isWeb && (
        <Pressable
          style={[StyleSheet.absoluteFill, styles.webBackdrop]}
          onPress={() => closePanel(onClose)}
          accessible={false}
          focusable={false}
        />
      )}
      <SafeAreaView
        style={isWeb ? [styles.webPanel, {
          width: Math.min(WEB_PANEL_MAX_WIDTH, width - WEB_PANEL_INSET * 2),
          maxHeight: height - WEB_PANEL_INSET * 2,
        }] : styles.safeArea}
      >
        {/* Pasek górny z przyciskiem zamknięcia do trybu Gość */}
        <View style={[styles.topBar, isWeb && styles.webTopBar]}>
          {isWeb && (
            <View style={styles.webBrand}>
              <Image source={require('../assets/icon.png')} style={styles.webLogo} />
              <Text accessibilityRole="header" style={styles.webTitle}>Twoje Konto</Text>
            </View>
          )}
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={() => closePanel(guests?onContinueAsGuest:onClose)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.7}
            accessibilityLabel={guests?'Zamknij i kontynuuj jako gość':'Zamknij'}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="close" size={24} color={iconColor} />
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={isWeb ? styles.webScrollArea : styles.fill}
        >
          <ScrollView
            contentContainerStyle={[styles.scrollContent, isWeb && styles.webScrollContent]}
            showsVerticalScrollIndicator={isWeb}
            keyboardShouldPersistTaps="handled"
          >
            {!isWeb && (
              <>
                <View style={styles.brandSection}>
                  <View style={styles.logoBadge}>
                    <Image
                      source={require('../assets/icon.png')}
                      style={styles.logoImage}
                      resizeMode="cover"
                    />
                  </View>
                  <Text style={styles.brandTitle}>Wystawka zero-waste</Text>
                  <Text style={styles.brandSlogan}>Daj rzeczom drugie życie.</Text>
                  <Text style={styles.brandSub}>Konto służy do bezpiecznej wymiany wiadomości o wystawkach</Text>
                </View>

                <View style={styles.infoBox}>
                  <View style={styles.infoIconBox}>
                    <MaterialCommunityIcons name="chat-processing-outline" size={22} color="#10B981" />
                  </View>
                  <View style={styles.fill}>
                    <Text style={styles.infoTitle}>Po co jest konto?</Text>
                    <Text style={styles.infoText}>
                      Przeglądanie i dodawanie wystawek jest bezpłatne i otwarte dla każdego. Konto jest potrzebne, aby <Text style={{ fontWeight: '800', color: '#10B981' }}>pisać i odbierać wiadomości</Text> o odbiorach bez spamu.
                    </Text>
                  </View>
                </View>
              </>
            )}

            {registration&&(process.env.EXPO_PUBLIC_GOOGLE_AUTH_ENABLED === 'true' || socialProviders.length > 0) && (
            <>
            <View style={styles.socialButtonsContainer}>
              {process.env.EXPO_PUBLIC_GOOGLE_AUTH_ENABLED === 'true' && (
              <TouchableOpacity
                style={styles.googleBtn}
                onPress={() => handleSocialLogin('google')}
                activeOpacity={0.85}
                disabled={isLoading}
                accessibilityRole="button"
                accessibilityLabel="Zarejestruj się przez Google"
              >
                <GoogleLogoIcon size={20} />
                <Text style={styles.googleBtnText}>Kontynuuj z Google</Text>
              </TouchableOpacity>
               )}
              {socialProviders.map(provider => (
                <TouchableOpacity key={provider} style={styles.googleBtn} onPress={() => handleSocialLogin(provider)} disabled={isLoading} accessibilityRole="button">
                  <MaterialCommunityIcons name={provider} size={22} color="#111827" />
                  <Text style={styles.googleBtnText}>{provider === 'apple' ? 'Kontynuuj z Apple' : 'Kontynuuj z Facebook'}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Separator "LUB ZA POMOCĄ E-MAIL" */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>LUB ADRESEM E-MAIL</Text>
              <View style={styles.dividerLine} />
            </View>

            </>
            )}

            {/* Formularz E-mail: Zakładki Rejestracja / Logowanie */}
            <View style={isWeb ? styles.webEmailCard : styles.emailCard}>
              {recovering ? (
                <View style={styles.recoveryIntro}>
                  <Text accessibilityRole="header" style={styles.recoveryTitle}>Odzyskaj hasło</Text>
                  <Text style={styles.recoveryHint}>Podaj adres e-mail użyty przy rejestracji. Wyślemy na niego link do ustawienia nowego hasła.</Text>
                </View>
              ) : (
                <View style={styles.tabsRow}>
                  {registration&&<TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'register' && styles.tabBtnActive]}
                    disabled={isLoading}
                    onPress={() => switchTab('register')}
                    activeOpacity={0.8}
                  >
                    <MaterialCommunityIcons
                      name="account-plus-outline"
                      size={18}
                      color={activeTab === 'register' ? tabAccent : iconColor}
                      style={{ marginRight: 6 }}
                    />
                    <Text style={[styles.tabBtnText, activeTab === 'register' && styles.tabBtnTextActive]}>
                      Rejestracja
                    </Text>
                  </TouchableOpacity>}

                  <TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'login' && styles.tabBtnActive]}
                    disabled={isLoading}
                    onPress={() => switchTab('login')}
                    activeOpacity={0.8}
                  >
                    <MaterialCommunityIcons
                      name="login-variant"
                      size={18}
                      color={activeTab === 'login' ? tabAccent : iconColor}
                      style={{ marginRight: 6 }}
                    />
                    <Text style={[styles.tabBtnText, activeTab === 'login' && styles.tabBtnTextActive]}>
                      Logowanie
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Pola formularza */}
              <View style={styles.formContainer}>
                {activeTab === 'register' && (
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Imię i nazwisko / Nick sąsiedzki</Text>
                    <View style={styles.inputBox}>
                      <MaterialCommunityIcons name="account-outline" size={20} color={iconColor} />
                      <TextInput
                        style={styles.inputField}
                        placeholder="np. Ania z Centrum lub Marek"
                        placeholderTextColor={placeholderColor}
                        value={name}
                        onChangeText={setName}
                        autoCapitalize="words"
                        returnKeyType="next"
                      />
                    </View>
                  </View>
                )}

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Adres e-mail</Text>
                  <View style={styles.inputBox}>
                    <MaterialCommunityIcons name="email-outline" size={20} color={iconColor} />
                    <TextInput
                      style={styles.inputField}
                      placeholder="twoj.email@poczta.pl"
                      placeholderTextColor={placeholderColor}
                      key={recovering ? 'recovery-email' : 'account-email'}
                      accessibilityLabel="Adres e-mail"
                      value={email}
                      onChangeText={(address) => {
                        setEmail(address);
                        if (recovering) setEmailFeedback(null);
                      }}
                      autoFocus={recovering}
                      editable={!recovering || !isLoading}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType={recovering ? 'send' : 'next'}
                      onSubmitEditing={recovering ? handleEmailSubmit : undefined}
                    />
                  </View>
                </View>

                {!recovering && (
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Hasło</Text>
                    <View style={styles.inputBox}>
                      <MaterialCommunityIcons name="lock-outline" size={20} color={iconColor} />
                      <TextInput
                        style={styles.inputField}
                        placeholder={activeTab === 'register' ? 'Minimum 8 znaków' : 'Wpisz hasło'}
                        placeholderTextColor={placeholderColor}
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                        returnKeyType={activeTab === 'register' ? 'next' : 'done'}
                        onSubmitEditing={activeTab === 'login' ? handleEmailSubmit : undefined}
                      />
                      <TouchableOpacity
                        onPress={() => setShowPassword(!showPassword)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <MaterialCommunityIcons
                          name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={20}
                          color={iconColor}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {activeTab === 'register' && (
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Powtórz hasło</Text>
                    <View style={styles.inputBox}>
                      <MaterialCommunityIcons name="lock-check-outline" size={20} color={iconColor} />
                      <TextInput
                        style={styles.inputField}
                        placeholder="Wpisz ponownie hasło"
                        placeholderTextColor={placeholderColor}
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                        returnKeyType="done"
                        onSubmitEditing={handleEmailSubmit}
                      />
                    </View>
                  </View>
                )}

                {activeTab === 'login' && (
                  <TouchableOpacity
                    style={styles.forgotBtn}
                    onPress={() => switchTab('recovery')}
                    disabled={isLoading}
                    accessibilityRole="button"
                    activeOpacity={0.7}
                  >
                    <Text style={styles.forgotBtnText}>Nie pamiętasz hasła?</Text>
                  </TouchableOpacity>
                )}

                {emailFeedback && (
                  <Text accessibilityRole="alert" style={[styles.emailFeedback, emailFeedback.success && styles.emailFeedbackSuccess]}>
                    {emailFeedback.message}
                  </Text>
                )}

                {/* Główny przycisk akcji E-mail z gradientem */}
                <TouchableOpacity
                  style={[styles.submitBtnWrapper, (isLoading || resetLinkSent) && styles.submitBtnDisabled]}
                  onPress={handleEmailSubmit}
                  disabled={isLoading || resetLinkSent}
                  accessibilityRole="button"
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={isWeb ? ['#087354', '#075F45'] : ['#10B981', '#059669']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.submitBtn}
                  >
                    {isLoading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <MaterialCommunityIcons
                          name={recovering ? 'email-outline' : activeTab === 'register' ? 'account-plus' : 'login'}
                          size={20}
                          color="#FFFFFF"
                          style={{ marginRight: 8 }}
                        />
                        <Text style={styles.submitBtnText}>
                          {recovering ? 'Wyślij link do resetu' : activeTab === 'register' ? 'Zarejestruj konto e-mail' : 'Zaloguj się e-mailem'}
                        </Text>
                      </>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
                {recovering && (
                  <TouchableOpacity
                    onPress={() => switchTab('login')}
                    disabled={isLoading}
                    accessibilityRole="button"
                    style={isWeb ? styles.webGuestBtn : styles.guestBtn}
                  >
                    <Text style={styles.forgotBtnText}>Wróć do logowania</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {guests&&<>
            {/* Separator "LUB BEZ LOGOWANIA" */}
            {!isWeb && (
              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>LUB KORZYSTAJ BEZ KONTA</Text>
                <View style={styles.dividerLine} />
              </View>
            )}

            {/* Przycisk Trybu Gość */}
            <TouchableOpacity
              style={isWeb ? styles.webGuestBtn : styles.guestBtn}
              onPress={() => closePanel(guests?onContinueAsGuest:onClose)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Kontynuuj jako gość bez logowania"
            >
              {isWeb ? (
                <Text style={styles.webGuestText}>Przeglądaj bez konta</Text>
              ) : (
                <>
                  <View style={styles.guestIconBox}>
                    <MaterialCommunityIcons name="account-arrow-right-outline" size={22} color="#10B981" />
                  </View>
                  <View style={styles.fill}>
                    <Text style={styles.guestBtnTitle}>Przeglądaj jako Gość</Text>
                    <Text style={styles.guestBtnSub}>
                      Mapa, lista i dodawanie wystawek w 100% bez logowania
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={22} color="#10B981" />
                </>
              )}
            </TouchableOpacity>

            </>}
            {/* Stopka informacyjna i linki prawne */}
            {guests&&!isWeb && (
              <Text style={styles.footerNote}>
                🛡️ Szanujemy Twoją prywatność. Dodawanie znalezisk nie wymaga logowania.
              </Text>
            )}

            <View style={[styles.legalLinksRow, isWeb && styles.webLegalLinksRow]}>
              <TouchableOpacity
                onPress={() =>
                  void safeOpenUrl(
                    process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || 'https://smieciarka.fun/privacy'
                  )
                }
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.legalLinkText}>Polityka prywatności</Text>
              </TouchableOpacity>
              <Text style={styles.legalDot}>•</Text>
              <TouchableOpacity
                onPress={() =>
                  void safeOpenUrl(
                    process.env.EXPO_PUBLIC_TERMS_URL || 'https://smieciarka.fun/terms'
                  )
                }
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.legalLinkText}>Regulamin</Text>
              </TouchableOpacity>
              <Text style={styles.legalDot}>•</Text>
              <TouchableOpacity
                onPress={() => {
                  Alert.alert(
                    'Usuń lokalne dane',
                    'Spowoduje to wylogowanie oraz wyczyszczenie zapisanej historii czatów, filtrów i danych profilu z tego urządzenia.',
                    [
                      { text: 'Anuluj', style: 'cancel' },
                      {
                        text: 'Usuń dane',
                        style: 'destructive',
                        onPress: async () => {
                          const result = await AuthService.deleteAccountAndLocalData();
                          if (!result.ok) {
                            Alert.alert('Nie udało się wyczyścić danych', result.error);
                            return;
                          }
                          Alert.alert('Wyczyszczono', 'Lokalne dane konta zostały usunięte.');
                          onContinueAsGuest();
                        },
                      },
                    ]
                  );
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.legalDangerText}>Usuń dane</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const baseStyles = StyleSheet.create({
  fill: { flex: 1 },
  webBackdrop: {
    backgroundColor: 'rgba(16, 43, 35, 0.32)',
  },
  webPanel: {
    alignSelf: 'center',
    marginVertical: 'auto',
    flexShrink: 1,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: webColors.divider,
    borderRadius: 20,
    boxShadow: '0 16px 48px rgba(16, 43, 35, 0.22)',
  },
  webTopBar: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 14,
    backgroundColor: '#F3FAF5',
    borderBottomWidth: 1,
    borderBottomColor: webColors.divider,
  },
  webBrand: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  webLogo: {
    width: 36,
    height: 36,
    borderRadius: 10,
  },
  webTitle: {
    flexShrink: 1,
    fontFamily: APP_FONT,
    fontSize: 18,
    fontWeight: '800',
    color: webColors.text,
  },
  webScrollArea: {
    flexShrink: 1,
    minHeight: 0,
  },
  webScrollContent: { paddingTop: 12, paddingBottom: 16 },
  webEmailCard: { width: '100%' },
  webGuestBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    marginTop: 8,
    paddingHorizontal: 12,
  },
  webGuestText: {
    fontFamily: APP_FONT,
    fontSize: 13,
    fontWeight: '700',
    color: webColors.accent,
  },
  webLegalLinksRow: {
    marginTop: 4,
    paddingBottom: 0,
  },
  emailFeedback: { color: '#991B1B', backgroundColor: '#FEF2F2', borderRadius: 8, padding: 12, marginVertical: 8 },
  emailFeedbackSuccess: { color: '#065F46', backgroundColor: '#ECFDF5' },
  safeArea: {
    flex: 1,
    backgroundColor: '#021e26',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: isWeb ? webColors.mint : 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    alignItems: 'center',
  },
  brandSection: {
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 20,
  },
  logoBadge: {
    width: 76,
    height: 76,
    borderRadius: 22,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: '#10B981',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
    marginBottom: 12,
    overflow: 'hidden',
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    fontFamily: APP_FONT,
    fontSize: 27,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  brandSlogan: {
    fontFamily: APP_FONT,
    fontSize: 15,
    fontWeight: '700',
    color: '#10B981',
    marginTop: 3,
  },
  brandSub: {
    fontFamily: APP_FONT,
    fontSize: 12.5,
    color: '#94A3B8',
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderRadius: 16,
    padding: 13,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    gap: 12,
    width: '100%',
  },
  infoIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoTitle: {
    fontFamily: APP_FONT,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  infoText: {
    fontFamily: APP_FONT,
    fontSize: 12,
    color: '#CBD5E1',
    lineHeight: 17,
  },
  socialButtonsContainer: {
    width: '100%',
    gap: 10,
  },
  btnIcon: {
    marginRight: 10,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: isWeb ? 1 : 0,
    borderColor: webColors.border,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  googleBtnText: {
    fontFamily: APP_FONT,
    fontSize: 14.5,
    fontWeight: '700',
    color: '#1F2937',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
    gap: 10,
    width: '100%',
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: isWeb ? webColors.divider : 'rgba(255, 255, 255, 0.15)',
  },
  dividerText: {
    fontFamily: APP_FONT,
    fontSize: 11,
    fontWeight: '800',
    color: iconColor,
    letterSpacing: 0.8,
  },
  emailCard: {
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    padding: 16,
    marginBottom: 8,
  },
  recoveryIntro: { gap: 6, marginBottom: 16 },
  recoveryTitle: { fontFamily: APP_FONT, fontSize: 18, fontWeight: '800', color: isWeb ? webColors.text : '#FFFFFF' },
  recoveryHint: { fontFamily: APP_FONT, fontSize: 13, lineHeight: 19, color: isWeb ? webColors.muted : '#CBD5E1' },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: isWeb ? '#F0F5F2' : 'rgba(0, 0, 0, 0.3)',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 9,
  },
  tabBtnActive: {
    backgroundColor: isWeb ? webColors.mint : 'rgba(16, 185, 129, 0.2)',
    borderWidth: 1,
    borderColor: isWeb ? '#6A9B82' : '#10B981',
  },
  tabBtnText: {
    fontFamily: APP_FONT,
    fontSize: 13,
    fontWeight: '700',
    color: iconColor,
  },
  tabBtnTextActive: {
    color: isWeb ? webColors.accent : '#FFFFFF',
    fontWeight: '800',
  },
  formContainer: {
    gap: 13,
  },
  inputGroup: {
    gap: 5,
  },
  inputLabel: {
    fontFamily: APP_FONT,
    fontSize: 12,
    fontWeight: '700',
    color: isWeb ? webColors.text : '#CBD5E1',
    marginLeft: 2,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: isWeb ? '#FBFDFB' : 'rgba(0, 0, 0, 0.35)',
    borderWidth: 1,
    borderColor: isWeb ? webColors.border : 'rgba(255, 255, 255, 0.15)',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
    gap: 8,
  },
  inputField: {
    flex: 1,
    fontFamily: APP_FONT,
    fontSize: 14,
    color: isWeb ? webColors.text : '#FFFFFF',
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginTop: -4,
    marginBottom: 2,
  },
  forgotBtnText: {
    fontFamily: APP_FONT,
    fontSize: 12,
    color: isWeb ? webColors.accent : '#38BDF8',
    fontWeight: '600',
  },
  submitBtnWrapper: {
    borderRadius: 14,
    marginTop: 6,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: isWeb ? 0.16 : 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    paddingVertical: 14,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    fontFamily: APP_FONT,
    fontSize: 15,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  guestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(6, 78, 59, 0.75)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#10B981',
    gap: 12,
    width: '100%',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  guestIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestBtnTitle: {
    fontFamily: APP_FONT,
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  guestBtnSub: {
    fontFamily: APP_FONT,
    fontSize: 11.5,
    color: '#A7F3D0',
    lineHeight: 16,
  },
  footerNote: {
    fontFamily: APP_FONT,
    fontSize: 11.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 20,
    lineHeight: 16,
    paddingHorizontal: 12,
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    paddingBottom: 16,
  },
  legalLinkText: {
    fontFamily: APP_FONT,
    fontSize: 12,
    fontWeight: '700',
    color: isWeb ? webColors.muted : '#34D399',
  },
  legalDot: {
    fontSize: 12,
    color: isWeb ? webColors.muted : '#475569',
  },
  legalDangerText: {
    fontFamily: APP_FONT,
    fontSize: 12,
    fontWeight: '700',
    color: isWeb ? '#9D3A3A' : '#F87171',
  },
});