import { AdStrip } from './AdStrip';
import { insertAdAfter } from '../utils/adRules';
import { useSettings } from '../hooks/useGlobalSettings';
import {AvailabilityBadge} from './AvailabilityBadge';
import {useThemeStyles} from '../hooks/useThemeStyles';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
import { PostItem, ItemType, UserProfile } from '../types';
import { THEME, APP_FONT } from '../constants/categories';
import { CustomBannerImages, resolveBannerSource, resolveBannerImages } from '../constants/banners';
import { CityOption, getCityDisplayLabel } from '../constants/cities';
import { calculateDistance } from '../utils/helpers';
import { EcoImpactCard } from './EcoImpactCard';
import { AirQualityCard } from './AirQualityCard';
import {
  EcoStats,
  NeighborhoodSettings,
  NeighborhoodScope,
  MAX_NEIGHBORHOOD_RADIUS_KM,
  NEIGHBORHOOD_SCOPE_OPTIONS,
  clampNeighborhoodRadius,
  getNeighborhoodScope,
  getNeighborhoodDisplayValue,
  getNeighborhoodSubtitle,
} from '../services/storageCache';
import { TutorialTooltip } from './TutorialTooltip';
import { TUTORIAL_STEPS } from '../constants/tutorialSteps';

interface WystawkaDashboardProps {
  searchQuery: string;
  onSearchChange: (text: string) => void;
  onOpenMap: () => void;
  onOpenList: (typeFilter?: 'all' | ItemType) => void;
  onOpenSaved: () => void;
  onOpenBoard: () => void;
  onOpenMessages: () => void;
  onAddNew: () => void;
  onOpenDetail?: (item: PostItem) => void;
  savedCount: number;
  wystawkaCount: number;
  oddamCount: number;
  recentItems: PostItem[];
  usersCount?: number;
  ecoStats?: EcoStats;
  streakDays?: number;
  neighborhoodSettings?: NeighborhoodSettings;
  onOpenNeighborhoodModal?: () => void;
  onChangeRadius?: (newRadius: number) => void;
  onSelectNeighborhoodScope?: (scope: NeighborhoodScope) => void;
  currentUser?: UserProfile | null;
  showAuthControls?: boolean;
  onOpenLogin?: () => void;
  onSignOut?: () => void;
  isDark?: boolean;
  tutorialStepIndex?: number | null;
  onNextTutorialStep?: () => void;
  onDismissTutorial?: () => void;
  onRestartTutorial?: () => void;
  selectedCity?: CityOption | null;
  gpsCityName?: string | null;
  onOpenCityPicker?: () => void;
  userCoords?: { latitude: number; longitude: number } | null;
  adsEnabled?: boolean;
  customBanners?: CustomBannerImages;
  adPauseSeconds?: number;
  bannerIntervalSeconds?: number;
  showOnlineBadge?: boolean;
  onOpenAdmin?: () => void;
}

export const WystawkaDashboard: React.FC<WystawkaDashboardProps> = ({
  searchQuery,
  onSearchChange,
  onOpenMap,
  onOpenList,
  onOpenSaved,
  onOpenBoard,
  onOpenMessages,
  onAddNew,
  onOpenDetail,
  savedCount,
  wystawkaCount,
  oddamCount,
  recentItems,
  usersCount = 128,
  ecoStats = { itemsRescued: 2, co2SavedKg: 28, postsCreated: 1 },
  streakDays = 3,
  neighborhoodSettings = { radiusKm: 2, scope: 'radius', alertsEnabled: true, label: 'Mój rewir (2 km)' },
  onOpenNeighborhoodModal,
  onChangeRadius,
  onSelectNeighborhoodScope,
  currentUser,
  showAuthControls = true,
  onOpenLogin,
  onSignOut,
  isDark = false,
  tutorialStepIndex = null,
  onNextTutorialStep,
  onDismissTutorial,
  onRestartTutorial,
  selectedCity = null,
  gpsCityName = null,
  onOpenCityPicker,
  userCoords = null,
  adsEnabled = true,
  customBanners,
  adPauseSeconds = 0,
  bannerIntervalSeconds = 3,
  showOnlineBadge = true,
  onOpenAdmin,
}) => {
  const cfg = useSettings();
  const styles=useThemeStyles(baseStyles);
  // Pulpit jest zawsze w jasnym motywie (Light Mode)

  const scrollRef = React.useRef<React.ElementRef<typeof ScrollView>>(null);

  // Rotacja banerów na pulpicie mobilnym (co 3 sekundy)
  const homeBanners = React.useMemo(() => resolveBannerImages('home', customBanners), [customBanners]);
  const [activeBannerIdx, setActiveBannerIdx] = React.useState(0);
  const [failedBannerIndices, setFailedBannerIndices] = React.useState<Record<number, boolean>>({});

  React.useEffect(() => {
    if (homeBanners.length <= 1) return;
    const intervalMs = Math.max(1, bannerIntervalSeconds + (activeBannerIdx === homeBanners.length - 1 ? adPauseSeconds : 0)) * 1000;
    const timer = setInterval(() => {
      setActiveBannerIdx((prev) => (prev + 1) % homeBanners.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [homeBanners, bannerIntervalSeconds, adPauseSeconds, activeBannerIdx]);

  // Samoczynne przewijanie do wskazanego elementu w samouczku
  React.useEffect(() => {
    if (tutorialStepIndex === 1) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } else if (tutorialStepIndex === 2) {
      scrollRef.current?.scrollTo({ y: 110, animated: true });
    } else if (tutorialStepIndex === 3) {
      scrollRef.current?.scrollTo({ y: 260, animated: true });
    } else if (tutorialStepIndex === 4) {
      scrollRef.current?.scrollTo({ y: 440, animated: true });
    } else if (tutorialStepIndex === 5) {
      scrollRef.current?.scrollTo({ y: 560, animated: true });
    } else if (tutorialStepIndex === 6) {
      scrollRef.current?.scrollTo({ y: 780, animated: true });
    }
  }, [tutorialStepIndex]);

  // Filtrowanie ogłoszeń na pulpicie (jeśli użytkownik wpisał frazę w wyszukiwarkę)
  const displayedItems = searchQuery.trim().length > 0
    ? recentItems.filter((item) =>
        item.title.toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
        (item.location.address && item.location.address.toLowerCase().includes(searchQuery.toLowerCase().trim()))
      )
    : recentItems;
  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* 0. PASEK STATUSU KONTA / GÓRNY PASEK PULPITU */}
        {(showAuthControls || onRestartTutorial || onOpenAdmin) && (
          <LinearGradient
            colors={isDark ? ['#132425', '#0A1516'] : ['#FFFFFF', '#F2FAF7']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.authStatusBar, isDark && styles.authStatusBarDark]}
          >
            {!showAuthControls ? (
              <View style={styles.authStatusLeft}>
                <View style={styles.guestStatusIcon}>
                  <MaterialCommunityIcons name="recycle" size={20} color="#059669" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.guestStatusTitle, isDark && styles.textWhite]}>
                    Wystawka • Zero-Waste
                  </Text>
                  <Text style={styles.guestStatusSub}>
                    Przeglądaj wystawki i oddawaj za darmo
                  </Text>
                </View>
                <View style={styles.topHeaderActions}>
                  {onRestartTutorial && (
                    <TouchableOpacity
                      style={[styles.tutorialLauncherBtn, { marginRight: 0 }]}
                      onPress={onRestartTutorial}
                      activeOpacity={0.8}
                    >
                      <MaterialCommunityIcons name="school-outline" size={13} color="#059669" />
                      <Text style={styles.tutorialLauncherText}>Samouczek</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ) : currentUser ? (
            <View style={styles.authStatusLeft}>
              {currentUser.avatarUrl ? (
                <Image source={{ uri: currentUser.avatarUrl }} style={styles.userAvatarImage} />
              ) : (
                <View
                  style={[
                    styles.userAvatarBox,
                    currentUser.provider === 'apple' && { backgroundColor: '#000000' },
                    currentUser.provider === 'google' && { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
                    currentUser.provider === 'facebook' && { backgroundColor: '#1877F2' },
                    currentUser.provider === 'email' && { backgroundColor: '#10B981' },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={
                      currentUser.provider === 'apple'
                        ? 'apple'
                        : currentUser.provider === 'google'
                        ? 'google'
                        : currentUser.provider === 'facebook'
                        ? 'facebook'
                        : 'email'
                    }
                    size={15}
                    color={
                      currentUser.provider === 'apple'
                        ? '#FFFFFF'
                        : currentUser.provider === 'google'
                        ? '#EA4335'
                        : currentUser.provider === 'email'
                        ? '#FFFFFF'
                        : '#FFFFFF'
                    }
                  />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={[styles.authStatusName, isDark && styles.textWhite]} numberOfLines={1}>
                  {currentUser.name}
                </Text>
                <TouchableOpacity onPress={onOpenMessages} accessibilityRole="button">
                  <Text style={styles.authStatusSub}>Prywatne wiadomości</Text>
                </TouchableOpacity>
              </View>
              {onRestartTutorial && (
                <TouchableOpacity
                  style={styles.tutorialLauncherBtn}
                  onPress={onRestartTutorial}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons name="school-outline" size={13} color="#059669" />
                  <Text style={styles.tutorialLauncherText}>Samouczek</Text>
                </TouchableOpacity>
              )}
              {onSignOut && (
                <TouchableOpacity
                  style={styles.signOutBtn}
                  onPress={() =>
                    Alert.alert('Wylogowanie', 'Czy na pewno chcesz się wylogować i przejść do trybu Gościa?', [
                      { text: 'Wyloguj', style: 'destructive', onPress: onSignOut },
                      { text: 'Anuluj', style: 'cancel' },
                    ])
                  }
                >
                  <Text style={styles.signOutBtnText}>Wyloguj</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <TouchableOpacity style={styles.authStatusGuestRow} onPress={onOpenLogin} activeOpacity={0.8}>
              <View style={styles.guestStatusIcon}>
                <MaterialCommunityIcons name="account-circle-outline" size={20} color="#64748B" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.guestStatusTitle, isDark && styles.textWhite]}>
                  Tryb Gościa (bez konta)
                </Text>
                <Text style={styles.guestStatusSub}>Zaloguj się, aby pisać wiadomości</Text>
              </View>
              {onRestartTutorial && (
                <TouchableOpacity
                  style={styles.tutorialLauncherBtn}
                  onPress={onRestartTutorial}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons name="school-outline" size={13} color="#059669" />
                  <Text style={styles.tutorialLauncherText}>Samouczek</Text>
                </TouchableOpacity>
              )}
              <LinearGradient
                colors={['#10B981', '#059669']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.loginPill}
              >
                <Text style={styles.loginPillText}>Zaloguj</Text>
              </LinearGradient>
            </TouchableOpacity>
            )}
          </LinearGradient>
        )}

        {/* BANER REKLAMOWY (Własna grafika z zaokrąglonymi brzegami i rotacją) */}
        {adsEnabled && (
          <TouchableOpacity
            style={styles.adBannerCard}
            activeOpacity={0.9}
            onPress={() =>
              Alert.alert(
                'Daj przedmiotom drugie życie! 🚛💚',
                'Wystawki i rzeczy do oddania za darmo w Twojej okolicy!\n\nAplikacja dostępna na Android i iOS.',
                [{ text: 'Super!', style: 'default' }]
              )
            }
          >
            <Image
              source={
                failedBannerIndices[activeBannerIdx % homeBanners.length]
                  ? resolveBannerSource('home')
                  : (homeBanners[activeBannerIdx % homeBanners.length] || resolveBannerSource('home', customBanners))
              }
              style={styles.adBannerImage}
              resizeMode="cover"
              onError={() => {
                setFailedBannerIndices((prev) => ({
                  ...prev,
                  [activeBannerIdx % homeBanners.length]: true,
                }));
              }}
            />
            {homeBanners.length > 1 && (
              <View style={styles.bannerDotsContainer}>
                {homeBanners.map((_, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.bannerDot,
                      idx === (activeBannerIdx % homeBanners.length) && styles.bannerDotActive,
                    ]}
                  />
                ))}
              </View>
            )}
          </TouchableOpacity>
        )}

        {/* 1. DUŻY SEARCH BAR ("Czego szukasz w okolicy?") */}
        <View style={[styles.searchBarCard, tutorialStepIndex === 1 && styles.highlightedCard]}>
          <MaterialCommunityIcons name="magnify" size={26} color="#475569" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Czego szukasz w okolicy?"
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={onSearchChange}
            onSubmitEditing={() => {
              if (searchQuery.trim().toLowerCase() === '#admin') {
                onSearchChange('');
                onOpenAdmin?.();
              }
            }}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => onSearchChange('')}
              style={{ padding: 6 }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Wyczyść wyszukiwanie"
            >
              <MaterialCommunityIcons name="close-circle" size={22} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>

        {/* Chmurka samouczka - Krok 2 (Wyszukiwarka) */}
        {tutorialStepIndex === 1 && (
          <View style={styles.tutorialTooltipWrapper}>
            <TutorialTooltip
              {...TUTORIAL_STEPS[1]}
              onNext={() => onNextTutorialStep?.()}
              onDismiss={() => onDismissTutorial?.()}
            />
          </View>
        )}

        {/* 2. PASEK MÓJ REWIR & WYBÓR MIASTA (Geofencing, Miasto & Alerty sąsiedzkie) */}
        {(onOpenNeighborhoodModal || onOpenCityPicker) && (
          <View style={tutorialStepIndex === 2 && styles.highlightedCardWrapper}>
            <LinearGradient
              colors={isDark ? ['#132E2F', '#0B1B1C'] : ['#FFFFFF', '#EEFAF5']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                styles.rewirCard,
                isDark && styles.rewirCardDark,
                tutorialStepIndex === 2 && styles.highlightedCard,
              ]}
            >
              {/* Górny wiersz paska: Tytuł, zasięg i przycisk alertów */}
              <View style={styles.rewirTopRow}>
                <View style={styles.rewirLeft}>
                  <View style={styles.rewirIconBox}>
                    <MaterialCommunityIcons name="map-marker-radius" size={20} color="#10B981" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[styles.rewirTitle, isDark && styles.textWhite]}>
                        Mój rewir: <Text style={{ color: '#059669', fontWeight: '900' }}>{getNeighborhoodDisplayValue(neighborhoodSettings)}</Text>
                      </Text>
                    </View>
                    <Text style={styles.rewirSub}>
                      {getNeighborhoodSubtitle(neighborhoodSettings)}
                    </Text>
                  </View>
                </View>

                {onOpenNeighborhoodModal && (
                  <TouchableOpacity
                    style={[styles.rewirAlertBadge, neighborhoodSettings.alertsEnabled ? styles.rewirAlertOn : styles.rewirAlertOff]}
                    onPress={onOpenNeighborhoodModal}
                    activeOpacity={0.8}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <MaterialCommunityIcons
                      name={neighborhoodSettings.alertsEnabled ? 'bell-ring' : 'bell-off'}
                      size={14}
                      color={neighborhoodSettings.alertsEnabled ? '#047857' : '#94A3B8'}
                    />
                    <Text style={[styles.rewirAlertText, neighborhoodSettings.alertsEnabled ? styles.rewirAlertTextOn : styles.rewirAlertTextOff]}>
                      {neighborhoodSettings.alertsEnabled ? 'Alerty WŁ.' : 'WYŁ.'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Zintegrowany wybór miasta w module Mój rewir */}
              {onOpenCityPicker && (
                <TouchableOpacity
                  style={styles.rewirCityRow}
                  onPress={onOpenCityPicker}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`Wybrane miasto: ${getCityDisplayLabel(selectedCity, gpsCityName)}. Dotknij, aby zmienić miasto.`}
                >
                  <View style={styles.rewirCityLeft}>
                    <MaterialCommunityIcons
                      name={selectedCity ? 'city-variant-outline' : 'crosshairs-gps'}
                      size={16}
                      color="#059669"
                    />
                    <Text style={styles.rewirCityLabel}>Miasto:</Text>
                    <Text style={styles.rewirCityValue} numberOfLines={1}>
                      {getCityDisplayLabel(selectedCity, gpsCityName)}
                    </Text>
                  </View>
                  <View style={styles.rewirCityAction}>
                    <Text style={styles.rewirCityActionText}>Zmień</Text>
                    <MaterialCommunityIcons name="chevron-down" size={16} color="#047857" />
                  </View>
                </TouchableOpacity>
              )}

              {/* Suwak regulacji zasięgu (1 - 50 km) */}
              <View style={styles.sliderSection}>
                <Slider
                  style={styles.slider}
                  minimumValue={1}
                  maximumValue={MAX_NEIGHBORHOOD_RADIUS_KM}
                  step={1}
                  value={clampNeighborhoodRadius(neighborhoodSettings.radiusKm)}
                  onValueChange={(val) => onChangeRadius?.(val)}
                  minimumTrackTintColor={getNeighborhoodScope(neighborhoodSettings) === 'radius' ? '#10B981' : '#94A3B8'}
                  maximumTrackTintColor={isDark ? '#334155' : '#E2E8F0'}
                  thumbTintColor={getNeighborhoodScope(neighborhoodSettings) === 'radius' ? '#059669' : '#64748B'}
                />
                <View style={styles.sliderLabelsRow}>
                  <Text style={styles.sliderLabelMin}>1 km</Text>
                  <Text style={styles.sliderLabelMid}>15 km</Text>
                  <Text style={styles.sliderLabelMid}>30 km</Text>
                  <Text style={styles.sliderLabelMax}>50 km</Text>
                </View>
              </View>

              {/* Szybki wybór szerszego obszaru: Całe miasto / Całe województwo / Cała Polska */}
              <View style={styles.scopeChipsRow}>
                {NEIGHBORHOOD_SCOPE_OPTIONS.map((opt) => {
                  const isActive = getNeighborhoodScope(neighborhoodSettings) === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.scopeChip, isActive && styles.scopeChipActive]}
                      onPress={() => onSelectNeighborhoodScope?.(opt.id)}
                      activeOpacity={0.8}
                    >
                      <MaterialCommunityIcons
                        name={opt.icon}
                        size={13}
                        color={isActive ? '#FFFFFF' : '#475569'}
                      />
                      <Text style={[styles.scopeChipText, isActive && styles.scopeChipTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </LinearGradient>

            {/* Chmurka samouczka - Krok 3 (Mój rewir) */}
            {tutorialStepIndex === 2 && (
              <View style={styles.tutorialTooltipWrapper}>
                <TutorialTooltip
                  {...TUTORIAL_STEPS[2]}
                  onNext={() => onNextTutorialStep?.()}
                  onDismiss={() => onDismissTutorial?.()}
                />
              </View>
            )}
          </View>
        )}

        {/* 3. 4 KAFELKI SKRÓTÓW (Wystawki / Oddam / Tablica / Zapisane z gradientem) */}
        <View style={[styles.quickGridRow, tutorialStepIndex === 3 && styles.highlightedCard]}>
          {/* Kafelek 1: Wystawki */}
          <TouchableOpacity
            style={styles.gridTileWrapper}
            onPress={() => onOpenList('wystawka')}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={isDark ? ['#142526', '#0C1819'] : ['#FFFFFF', '#F2FAF7']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.gridTile}
            >
              <View style={[styles.tileBadgePlus, { backgroundColor: '#F59E0B' }]}>
                <Text style={styles.plusText}>{wystawkaCount}</Text>
              </View>
              <View style={styles.tileIconContainer}>
                <MaterialCommunityIcons name="dump-truck" size={50} color="#F59E0B" />
              </View>
              <Text style={styles.tileLabel}>Wystawki</Text>
            </LinearGradient>
          </TouchableOpacity>

          {/* Kafelek 2: Oddam */}
          <TouchableOpacity
            style={styles.gridTileWrapper}
            onPress={() => onOpenList('oddam')}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={isDark ? ['#142526', '#0C1819'] : ['#FFFFFF', '#F2FAF7']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.gridTile}
            >
              <View style={[styles.tileBadgePlus, { backgroundColor: '#059669' }]}>
                <Text style={[styles.plusText, { color: '#FFFFFF' }]}>{oddamCount}</Text>
              </View>
              <View style={styles.tileIconContainer}>
                <MaterialCommunityIcons name="gift" size={50} color="#059669" />
              </View>
              <Text style={styles.tileLabel}>Oddam</Text>
            </LinearGradient>
          </TouchableOpacity>

          {/* Kafelek 3: Tablica */}
          <TouchableOpacity
            style={styles.gridTileWrapper}
            onPress={onOpenBoard}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={isDark ? ['#142526', '#0C1819'] : ['#FFFFFF', '#F2FAF7']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.gridTile}
            >
              <View style={styles.tileIconContainer}>
                <MaterialCommunityIcons name="bulletin-board" size={50} color="#475569" />
              </View>
              <Text style={styles.tileLabel}>Tablica</Text>
            </LinearGradient>
          </TouchableOpacity>

          {/* Kafelek 4: Zapisane (dokładnie jak gwiazdka w Yanosiku) */}
          <TouchableOpacity
            style={styles.gridTileWrapper}
            onPress={onOpenSaved}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={isDark ? ['#142526', '#0C1819'] : ['#FFFFFF', '#F2FAF7']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.gridTile}
            >
              <View style={[styles.tileBadgePlus, { backgroundColor: THEME.starYellow }]}>
                <Text style={[styles.plusText, { color: '#78350F' }]}>{savedCount}</Text>
              </View>
              <View style={styles.tileIconContainer}>
                <MaterialCommunityIcons name="star" size={50} color={THEME.starYellow} />
              </View>
              <Text style={styles.tileLabel}>Zapisane</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Chmurka samouczka - Krok 4 (Kafelki szybkiego dostępu) */}
        {tutorialStepIndex === 3 && (
          <View style={styles.tutorialTooltipWrapper}>
            <TutorialTooltip
              {...TUTORIAL_STEPS[3]}
              onNext={() => onNextTutorialStep?.()}
              onDismiss={() => onDismissTutorial?.()}
            />
          </View>
        )}

        {/* 4. DWA KAFELKI AKCJI (Ostatnie znaleziska + Mapa Otwórz nawigację) */}
        <View style={styles.splitCardsRow}>
          {/* Lewy kafelek: Ostatnie znaleziska (biały z gradientem) */}
          <TouchableOpacity
            style={styles.splitCardWrapper}
            onPress={() => onOpenList('all')}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={isDark ? ['#142526', '#0C1819'] : ['#FFFFFF', '#F0F9F6']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.splitCardLeft}
            >
              <View style={styles.splitCardLeftIconRow}>
                <MaterialCommunityIcons name="format-list-bulleted-square" size={26} color="#334155" />
              </View>
              <Text style={styles.splitCardLeftTitle}>Lista znalezisk</Text>
              <Text style={styles.splitCardLeftSub}>Zobacz szczegóły</Text>
            </LinearGradient>
          </TouchableOpacity>

          {/* Prawy kafelek: Mapa (Zieleń i delikatny gradient jak button aparatu) */}
          <TouchableOpacity
            style={[styles.splitCardWrapper, tutorialStepIndex === 4 && styles.highlightedSplitCard]}
            onPress={onOpenMap}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={['#10B981', '#059669']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.splitCardRight}
            >
              <View style={styles.splitCardRightIconRow}>
                <MaterialCommunityIcons name="navigation-variant" size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.splitCardRightTitle}>Mapa</Text>
              <Text style={styles.splitCardRightSub}>Wystawki na żywo</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Chmurka samouczka - Krok 5 (Mapa) */}
        {tutorialStepIndex === 4 && (
          <View style={styles.tutorialTooltipWrapper}>
            <TutorialTooltip
              {...TUTORIAL_STEPS[4]}
              onNext={() => onNextTutorialStep?.()}
              onDismiss={() => onDismissTutorial?.()}
            />
          </View>
        )}

        {/* MODUŁ EDUKACYJNY: Czym różni się Wystawka od Oddam za darmo? */}
        <View style={[styles.explainerCard, isDark && styles.explainerCardDark]}>
          {/* Wystawka uliczna */}
          <View style={styles.explainerRow}>
            <View style={styles.explainerIconWrapWystawka}>
              <MaterialCommunityIcons name="dump-truck" size={19} color="#D97706" />
            </View>
            <View style={styles.explainerContent}>
              <View style={styles.explainerHeaderRow}>
                <Text style={styles.explainerTitleWystawka}>Wystawka uliczna</Text>
                <View style={styles.wystawkaPill}>
                  <Text style={styles.wystawkaPillText}>Na ulicy / wiacie</Text>
                </View>
              </View>
              <Text style={[styles.explainerDesc, isDark && styles.textWhite]}>
                Rzeczy w przestrzeni publicznej. <Text style={[styles.boldHighlight, isDark && styles.textWhite]}>Brak kontaktu i rezerwacji</Text> — podjeżdżasz i zabierasz prosto z chodnika (kto pierwszy, ten lepszy).
              </Text>
            </View>
          </View>

          <View style={[styles.explainerDividerHorizontal, isDark && styles.explainerDividerHorizontalDark]} />

          {/* Oddam za darmo */}
          <View style={styles.explainerRow}>
            <View style={styles.explainerIconWrapOddam}>
              <MaterialCommunityIcons name="gift-outline" size={19} color="#059669" />
            </View>
            <View style={styles.explainerContent}>
              <View style={styles.explainerHeaderRow}>
                <Text style={styles.explainerTitleOddam}>Oddam za darmo</Text>
                <View style={styles.oddamPill}>
                  <Text style={styles.oddamPillText}>Z rąk do rąk</Text>
                </View>
              </View>
              <Text style={[styles.explainerDesc, isDark && styles.textWhite]}>
                Przedmioty z domu sąsiada. <Text style={[styles.boldHighlight, isDark && styles.textWhite]}>Odbiór osobisty</Text> — piszesz na czacie i bezpiecznie umawiasz termin spotkania.
              </Text>
            </View>
          </View>
        </View>

        {/* 5. TWÓJ WPŁYW ZERO-WASTE */}
        <View style={tutorialStepIndex === 5 && styles.highlightedCard}>
          <EcoImpactCard stats={ecoStats} streakDays={streakDays} isDark={isDark} />
        </View>

        {/* Chmurka samouczka - Krok 6 (Zero-Waste & Seria) */}
        {tutorialStepIndex === 5 && (
          <View style={styles.tutorialTooltipWrapper}>
            <TutorialTooltip
              {...TUTORIAL_STEPS[5]}
              onNext={() => onNextTutorialStep?.()}
              onDismiss={() => onDismissTutorial?.()}
            />
          </View>
        )}

        {/* MODUŁ: CZYSTE POWIETRZE (GPS na żywo) */}
        <View style={tutorialStepIndex === 6 && styles.highlightedCard}>
          <AirQualityCard
            userCoords={userCoords}
            locationName={selectedCity ? getCityDisplayLabel(selectedCity) : gpsCityName}
            isDark={isDark}
          />
        </View>

        {/* Chmurka samouczka - Krok 7 (Czyste Powietrze) */}
        {tutorialStepIndex === 6 && (
          <View style={styles.tutorialTooltipWrapper}>
            <TutorialTooltip
              {...TUTORIAL_STEPS[6]}
              onNext={() => onNextTutorialStep?.()}
              onDismiss={() => onDismissTutorial?.()}
            />
          </View>
        )}

        {/* 6. ZNALEZISKA W OKOLICY (Wszystkie ogłoszenia z możliwością przewijania) */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeaderTitle}>
            {searchQuery ? `Wyniki wyszukiwania (${displayedItems.length})` : `Wszystkie ogłoszenia (${displayedItems.length})`}
          </Text>
          <TouchableOpacity onPress={() => onOpenList('all')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.sectionHeaderLink}>Pokaż w liście</Text>
          </TouchableOpacity>
        </View>

        {displayedItems.map((item, idx) => {
          const distance = userCoords
            ? calculateDistance(
                userCoords.latitude,
                userCoords.longitude,
                item.location.latitude,
                item.location.longitude
              )
            : null;
          return (
          <React.Fragment key={item.id}>
          <TouchableOpacity
            style={[styles.recentItemBannerWrapper, idx > 0 && { marginTop: 10 }]}
            onPress={() => (onOpenDetail ? onOpenDetail(item) : onOpenList('all'))}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={isDark ? ['#132425', '#0B1516'] : ['#FFFFFF', '#F8FCFB']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.recentItemBanner}
            >
              {item.photos && item.photos.length > 0 ? (
                <Image source={{ uri: item.photos[0] }} style={styles.recentItemImg} />
              ) : (
                <View style={styles.recentItemPlaceholder}>
                  <MaterialCommunityIcons
                    name={item.type === 'wystawka' ? 'dump-truck' : 'gift'}
                    size={24}
                    color={item.type === 'wystawka' ? '#F59E0B' : '#059669'}
                  />
                </View>
              )}
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={styles.recentBadgeRow}>
                  <Text
                    style={[
                      styles.recentBadgeText,
                      item.type === 'wystawka' ? { color: '#D97706' } : { color: '#047857' },
                    ]}
                  >
                    {idx === 0 ? 'NAJBLIŻSZE ZNALEZISKO' : item.type === 'wystawka' ? 'WYSTAWKA W OKOLICY' : 'ODDAM ZA DARMO'}
                  </Text>
                </View>
                <Text style={styles.recentItemTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <AvailabilityBadge item={item}/>
                <Text style={styles.recentItemSub} numberOfLines={1}>
                  {item.location.address || 'Sprawdź odległość'}
                  {cfg.showDistance && distance ? ` • ${distance.formatted}` : ''}
                </Text>
              </View>
              <View style={styles.playArrowCircle}>
                <MaterialCommunityIcons name="chevron-right" size={24} color="#FFFFFF" />
              </View>
            </LinearGradient>
          </TouchableOpacity>
          {insertAdAfter(idx,cfg.adEvery)&&<AdStrip slot="list"/>}
          </React.Fragment>
          );
        })}
        {displayedItems.length === 0 && (
          <View style={styles.emptyContainer}>
            <MaterialCommunityIcons name="file-search-outline" size={44} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Brak wyników dla „{searchQuery}”</Text>
          </View>
        )}
      </ScrollView>

      {/* 7. Licznik zarejestrowanych kont */}
      {showOnlineBadge && (
        <TouchableOpacity
          style={styles.floatingCommunityBadge}
          activeOpacity={0.85}
          onPress={() =>
            Alert.alert(
              'Zarejestrowane konta',
              `Liczba zarejestrowanych kont: ${usersCount}.`,
              [{ text: 'Super!', style: 'default' }]
            )
          }
        >
          <LinearGradient
            colors={['#10B981', '#059669']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.floatingBadgeInner}
          >
            <MaterialCommunityIcons name="account-multiple" size={24} color="#FFFFFF" />
            <Text style={[styles.floatingBadgeCount, { color: '#FFFFFF' }]}>{usersCount}</Text>
          </LinearGradient>
        </TouchableOpacity>
      )}
    </View>
  );
};

const baseStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
    position: 'relative',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 125,
  },
  // Status konta / Gość
  authStatusBar: {
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 13,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  authStatusBarDark: {
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  authStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  userAvatarBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarImage: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#10B981',
  },
  authStatusName: {
    fontFamily: APP_FONT,
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  authStatusSub: {
    fontFamily: APP_FONT,
    fontSize: 10.5,
    color: '#059669',
    fontWeight: '600',
  },
  signOutBtn: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  signOutBtnText: {
    fontFamily: APP_FONT,
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  authStatusGuestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  guestStatusIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestStatusTitle: {
    fontFamily: APP_FONT,
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  guestStatusSub: {
    fontFamily: APP_FONT,
    fontSize: 10.5,
    color: '#64748B',
  },
  loginPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
  },
  loginPillText: {
    fontFamily: APP_FONT,
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Baner reklamowy (Własna grafika dopasowana do proporcji 1024x237)
  adBannerCard: {
    width: '100%',
    aspectRatio: 1024 / 237,
    backgroundColor: '#032C24',
    borderRadius: 18,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#064E3B',
    overflow: 'hidden', // Gwarantuje idealnie zaokrąglone brzegi obrazka
    alignItems: 'center',
    justifyContent: 'center',
  },
  adBannerImage: {
    width: '100%',
    height: '100%',
  },
  bannerDotsContainer: {
    position: 'absolute',
    bottom: 6,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  bannerDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  bannerDotActive: {
    width: 14,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 2,
  },
  // 1. Search bar
  searchBarCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 16,
    height: 56,
    marginBottom: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 7,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: APP_FONT,
    fontSize: 15.5,
    color: '#0F172A',
    fontWeight: '500',
    height: '100%',
  },

  // 2. Mój Rewir (ze zintegrowanym wyborem miasta)
  rewirCard: {
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 15,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  rewirCardDark: {
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  rewirTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  rewirCityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 11,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  rewirCityLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    marginRight: 8,
  },
  rewirCityLabel: {
    fontFamily: APP_FONT,
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  rewirCityValue: {
    flexShrink: 1,
    fontFamily: APP_FONT,
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  rewirCityAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 9,
  },
  rewirCityActionText: {
    fontFamily: APP_FONT,
    fontSize: 11.5,
    fontWeight: '800',
    color: '#047857',
  },
  rewirLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  rewirIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  rewirTitle: {
    fontFamily: APP_FONT,
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  textWhite: {
    color: '#F8FAFC',
  },
  rewirSub: {
    fontFamily: APP_FONT,
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  rewirAlertBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  rewirAlertOn: {
    backgroundColor: '#D1FAE5',
    borderColor: '#A7F3D0',
  },
  rewirAlertOff: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
  },
  rewirAlertText: {
    fontFamily: APP_FONT,
    fontSize: 11,
    fontWeight: '700',
  },
  rewirAlertTextOn: {
    color: '#047857',
  },
  rewirAlertTextOff: {
    color: '#64748B',
  },
  sliderSection: {
    marginTop: 4,
    paddingTop: 4,
  },
  slider: {
    width: '100%',
    height: 34,
  },
  sliderLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginTop: -4,
  },
  sliderLabelMin: {
    fontFamily: APP_FONT,
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
  },
  sliderLabelMid: {
    fontFamily: APP_FONT,
    fontSize: 10,
    fontWeight: '500',
    color: '#94A3B8',
  },
  sliderLabelMax: {
    fontFamily: APP_FONT,
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  scopeChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  scopeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  scopeChipActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  scopeChipText: {
    fontFamily: APP_FONT,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
  },
  scopeChipTextActive: {
    color: '#FFFFFF',
  },

  // 3. Quick 4 Tiles
  quickGridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  gridTileWrapper: {
    width: '23.5%',
    minHeight: 92,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  gridTile: {
    position: 'relative',
    width: '100%',
    minHeight: 92,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingTop: 10,
    paddingBottom: 8,
    paddingHorizontal: 2,
  },
  tileIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  tileBadgePlus: {
    position: 'absolute',
    top: 5,
    right: 5,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    zIndex: 2,
  },
  plusText: {
    fontFamily: APP_FONT,
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  tileLabel: {
    fontFamily: APP_FONT,
    fontSize: 10.5,
    fontWeight: '600',
    color: '#1E293B',
    textAlign: 'center',
  },

  // 4. Split Cards (Lewa biała z gradientem / Prawa zielona z gradientem)
  splitCardsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  splitCardWrapper: {
    flex: 1,
    borderRadius: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  splitCardLeft: {
    flex: 1,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  splitCardLeftIconRow: {
    marginBottom: 10,
  },
  splitCardLeftTitle: {
    fontFamily: APP_FONT,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  splitCardLeftSub: {
    fontFamily: APP_FONT,
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 2,
  },
  splitCardRight: {
    flex: 1,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
  },
  splitCardRightIconRow: {
    marginBottom: 10,
  },
  splitCardRightTitle: {
    fontFamily: APP_FONT,
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  splitCardRightSub: {
    fontFamily: APP_FONT,
    fontSize: 12,
    color: '#E6FAF5',
    fontWeight: '600',
    marginTop: 2,
  },

  // Moduł edukacyjny: Czym różni się Wystawka od Oddam za darmo (Wersja mobilna)
  explainerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 13,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  explainerCardDark: {
    backgroundColor: '#142526',
    borderColor: '#1E3A3A',
  },
  explainerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
  },
  explainerIconWrapWystawka: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  explainerIconWrapOddam: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  explainerContent: {
    flex: 1,
  },
  explainerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  explainerTitleWystawka: {
    fontFamily: APP_FONT,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#B45309',
  },
  explainerTitleOddam: {
    fontFamily: APP_FONT,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#047857',
  },
  wystawkaPill: {
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  wystawkaPillText: {
    fontFamily: APP_FONT,
    fontSize: 10,
    fontWeight: '700',
    color: '#D97706',
  },
  oddamPill: {
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  oddamPillText: {
    fontFamily: APP_FONT,
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
  },
  explainerDesc: {
    fontFamily: APP_FONT,
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16.5,
  },
  explainerDividerHorizontal: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 10,
  },
  explainerDividerHorizontalDark: {
    backgroundColor: '#1E3A3A',
  },
  boldHighlight: {
    fontWeight: '700',
    color: '#334155',
  },

  // 5. Section Header
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    marginTop: 6,
    paddingHorizontal: 2,
  },
  sectionHeaderTitle: {
    fontFamily: APP_FONT,
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionHeaderLink: {
    fontFamily: APP_FONT,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#047857',
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    overflow: 'hidden',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  emptyTitle: {
    fontFamily: APP_FONT,
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 8,
    textAlign: 'center',
  },

  // 6. Recent Item
  recentItemBannerWrapper: {
    borderRadius: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  recentItemBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  recentItemImg: {
    width: 54,
    height: 54,
    borderRadius: 12,
  },
  recentItemPlaceholder: {
    width: 54,
    height: 54,
    borderRadius: 12,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  recentBadgeRow: {
    marginBottom: 2,
  },
  recentBadgeText: {
    fontFamily: APP_FONT,
    fontSize: 9,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.5,
  },
  recentItemTitle: {
    fontFamily: APP_FONT,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  recentItemSub: {
    fontFamily: APP_FONT,
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  playArrowCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // 7. Floating Community Badge (Prawy dolny róg jak "290 K" w Yanosiku!)
  floatingCommunityBadge: {
    position: 'absolute',
    bottom: 96,
    right: 18,
    zIndex: 30,
  },
  floatingBadgeInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  floatingBadgeCount: {
    fontFamily: APP_FONT,
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    marginTop: 2,
  },

  // Style samouczka (Kroki 2, 3, 4 oraz przycisk restartu)
  tutorialTooltipWrapper: {
    marginTop: 6,
    marginBottom: 8,
    zIndex: 100,
  },
  highlightedCardWrapper: {
    marginBottom: 12,
  },
  highlightedCard: {
    borderWidth: 2,
    borderColor: '#10B981',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  highlightedSplitCard: {
    transform: [{ scale: 1.02 }],
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 10,
  },
  tutorialLauncherBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 20,
    marginRight: 6,
  },
  tutorialLauncherText: {
    fontFamily: APP_FONT,
    fontSize: 11,
    fontWeight: '700',
    color: '#065F46',
  },
  topHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  adminLauncherBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#064E3B',
    borderWidth: 1,
    borderColor: '#047857',
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 20,
    marginRight: 4,
  },
  adminLauncherText: {
    fontFamily: APP_FONT,
    fontSize: 11,
    fontWeight: '800',
    color: '#FDE68A',
  },
});