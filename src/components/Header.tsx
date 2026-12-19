import {useThemeStyles} from '../hooks/useThemeStyles';
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert, Image, ScrollView, Linking } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { THEME, APP_FONT } from '../constants/categories';
import { CustomBannerImages, resolveBannerSource, resolveBannerImages } from '../constants/banners';
import { ItemType } from '../types';
import { safeOpenUrl } from '../utils/helpers';

interface HeaderProps {
  filterType: 'all' | ItemType;
  onSelectFilter: (type: 'all' | ItemType) => void;
  viewMode: 'home' | 'map' | 'list' | 'board' | 'saved';
  wystawkaCount: number;
  oddamCount: number;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  usersCount?: number;
  onGoBackToHome?: () => void;
  isDark?: boolean;
  adsEnabled?: boolean;
  customBanners?: CustomBannerImages;
  adPauseSeconds?: number;
  bannerIntervalSeconds?: number;
}

export const Header: React.FC<HeaderProps> = ({
  filterType,
  onSelectFilter,
  viewMode,
  wystawkaCount,
  oddamCount,
  searchQuery,
  onSearchChange,
  usersCount = 1,
  onGoBackToHome,
  isDark = false,
  adsEnabled = true,
  customBanners,
  adPauseSeconds = 0,
  bannerIntervalSeconds = 4,
}) => {
  const styles=useThemeStyles(baseStyles);
  const currentSlotId = viewMode === 'home' ? null : viewMode;
  const currentSlotBanners = React.useMemo(() => {
    if (!currentSlotId) return [];
    return resolveBannerImages(currentSlotId, customBanners);
  }, [currentSlotId, customBanners]);

  const [activeSlideIdx, setActiveSlideIdx] = React.useState(0);


  React.useEffect(() => {
    if (currentSlotBanners.length <= 1) return;
    const intervalMs = Math.max(1, bannerIntervalSeconds + (activeSlideIdx === currentSlotBanners.length - 1 ? adPauseSeconds : 0)) * 1000;
    const timer = setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % currentSlotBanners.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [currentSlotBanners, bannerIntervalSeconds, adPauseSeconds, activeSlideIdx]);

  const currentBannerSource = currentSlotBanners[activeSlideIdx % currentSlotBanners.length] ||
    (currentSlotId ? resolveBannerSource(currentSlotId, customBanners) : undefined);
  return (
    <View style={[styles.container, isDark && styles.containerDark]}>
      {/* 1. Reklamy na samej górze (nad search barem) w zakładkach Mapa, Lista, Tablica i Zapisane */}
      {adsEnabled && viewMode === 'map' && (
        <TouchableOpacity
          style={styles.adBannerCard}
          activeOpacity={0.9}
          onPress={() =>
            Alert.alert(
              'Odkrywaj rzeczy do oddania! 🚛🗺️',
              'Przeglądaj ogłoszenia o wystawkach i rzeczach za darmo bezpośrednio na mapie w Twojej okolicy!\n\nAplikacja dostępna na Android i iOS.',
              [{ text: 'Super!', style: 'default' }]
            )
          }
        >
          {currentBannerSource && (
            <Image
              source={currentBannerSource}
              style={styles.adBannerImage}
              resizeMode="cover"
            />
          )}
          {currentSlotBanners.length > 1 && (
            <View style={styles.bannerDotsContainer}>
              {currentSlotBanners.map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.bannerDot,
                    idx === (activeSlideIdx % currentSlotBanners.length) && styles.bannerDotActive,
                  ]}
                />
              ))}
            </View>
          )}
        </TouchableOpacity>
      )}

      {adsEnabled && viewMode === 'list' && (
        <TouchableOpacity
          style={[styles.adBannerCard, styles.listAdBannerCard]}
          activeOpacity={0.9}
          onPress={() => {
            Alert.alert(
              'sprawdzto24.pl 🧪',
              'Testy użyteczności stron i sklepów internetowych z perspektywy klientów.\n\nCzy chcesz przejść do serwisu sprawdzto24.pl?',
              [
                { text: 'Otwórz sprawdzto24.pl', onPress: () => void safeOpenUrl('https://sprawdzto24.pl') },
                { text: 'Zamknij', style: 'cancel' },
              ]
            );
          }}
        >
          {currentBannerSource && (
            <Image
              source={currentBannerSource}
              style={styles.adBannerImage}
              resizeMode="cover"
            />
          )}
          {currentSlotBanners.length > 1 && (
            <View style={styles.bannerDotsContainer}>
              {currentSlotBanners.map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.bannerDot,
                    idx === (activeSlideIdx % currentSlotBanners.length) && styles.bannerDotActive,
                  ]}
                />
              ))}
            </View>
          )}
        </TouchableOpacity>
      )}

      {adsEnabled && viewMode === 'board' && (
        <TouchableOpacity
          style={[styles.adBannerCard, styles.boardAdBannerCard]}
          activeOpacity={0.9}
          onPress={() => {
            Alert.alert(
              'scraperek.online 🚀',
              'Automatyczne wyszukiwanie firm i zbieranie kontaktów B2B (Google, Facebook, Instagram).\n\nCzy chcesz przejść do serwisu scraperek.online?',
              [
                { text: 'Otwórz scraperek.online', onPress: () => void safeOpenUrl('https://scraperek.online') },
                { text: 'Zamknij', style: 'cancel' },
              ]
            );
          }}
        >
          {currentBannerSource && (
            <Image
              source={currentBannerSource}
              style={styles.adBannerImage}
              resizeMode="cover"
            />
          )}
          {currentSlotBanners.length > 1 && (
            <View style={styles.bannerDotsContainer}>
              {currentSlotBanners.map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.bannerDot,
                    idx === (activeSlideIdx % currentSlotBanners.length) && styles.bannerDotActive,
                  ]}
                />
              ))}
            </View>
          )}
        </TouchableOpacity>
      )}

      {adsEnabled && viewMode === 'saved' && (
        <TouchableOpacity
          style={[styles.adBannerCard, styles.savedAdBannerCard]}
          activeOpacity={0.9}
          onPress={() => {
            Alert.alert(
              'Wypożyczalnia Smaku 🍽️✨',
              'Catering na Twoją okazję – Wesela, Komunie, Przyjęcia.\n\n📍 Lublin, ul. Jantarowa 5/u5\n📞 Tel: 733 473 721\n🌐 wypozyczalnia-smaku.pl',
              [
                {
                  text: 'Zadzwoń',
                  onPress: () => Linking.openURL('tel:733473721').catch(() => {}),
                },
                {
                  text: 'Strona WWW',
                  onPress: () => Linking.openURL('https://wypozyczalnia-smaku.pl').catch(() => {}),
                },
                { text: 'Zamknij', style: 'cancel' },
              ]
            );
          }}
        >
          {currentBannerSource && (
            <Image
              source={currentBannerSource}
              style={styles.adBannerImage}
              resizeMode="cover"
            />
          )}
          {currentSlotBanners.length > 1 && (
            <View style={styles.bannerDotsContainer}>
              {currentSlotBanners.map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.bannerDot,
                    idx === (activeSlideIdx % currentSlotBanners.length) && styles.bannerDotActive,
                  ]}
                />
              ))}
            </View>
          )}
        </TouchableOpacity>
      )}

      {/* 2. Wiersz z przyciskiem wstecz po lewej stronie i search barem (identycznym jak na pulpicie) */}
      <View style={[styles.searchRow, (viewMode === 'board' || viewMode === 'saved') && styles.searchRowCompact]}>
        {onGoBackToHome && (
          <TouchableOpacity
            onPress={onGoBackToHome}
            style={[styles.backBtn, isDark && styles.backBtnDark]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color={isDark ? '#FFFFFF' : '#0F172A'} />
          </TouchableOpacity>
        )}

        <View style={[styles.searchContainer, isDark && styles.searchContainerDark]}>
          <MaterialCommunityIcons name="magnify" size={26} color={isDark ? '#94A3B8' : '#475569'} style={styles.searchIcon} />
          <TextInput
            style={[styles.searchInput, isDark && styles.searchInputDark]}
            placeholder={
              viewMode === 'board'
                ? 'Szukaj na tablicy ogłoszeń...'
                : viewMode === 'saved'
                ? 'Szukaj w zapisanych...'
                : viewMode === 'map'
                ? 'Szukaj skarbów...'
                : 'Szukaj mebli, elektroniki, skarbów...'
            }
            placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
            value={searchQuery}
            onChangeText={onSearchChange}
            onSubmitEditing={() => {
              if (searchQuery.trim().toLowerCase() === '#admin') {
                onSearchChange('#admin');
              }
            }}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => onSearchChange('')}
              style={{ padding: 4 }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Wyczyść wyszukiwanie"
            >
              <MaterialCommunityIcons name="close-circle" size={22} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Filter Tabs w stylu zaokrąglonych pigułek jak na wzorcu */}
      {viewMode !== 'board' && viewMode !== 'saved' && (
        <View style={styles.filtersContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filtersRow}
          >
            {/* Przycisk Wszystko */}
            <TouchableOpacity
              style={[
                styles.filterPill,
                isDark && styles.filterPillDark,
                filterType === 'all' && (isDark ? styles.filterPillActiveDark : styles.filterPillActive),
              ]}
              onPress={() => onSelectFilter('all')}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons
                name="view-grid-outline"
                size={15}
                color={filterType === 'all' ? '#0284C7' : (isDark ? '#94A3B8' : '#64748B')}
              />
              <Text
                style={[
                  styles.filterText,
                  isDark && styles.filterTextDark,
                  filterType === 'all' && (isDark ? styles.filterTextActiveDark : styles.filterTextActive),
                ]}
              >
                Wszystko ({wystawkaCount + oddamCount})
              </Text>
            </TouchableOpacity>

            {/* Przycisk Wystawki */}
            <TouchableOpacity
              style={[
                styles.filterPill,
                isDark && styles.filterPillDark,
                filterType === 'wystawka' && (isDark ? styles.filterPillWystawkaActiveDark : styles.filterPillWystawkaActive),
              ]}
              onPress={() => onSelectFilter('wystawka')}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons
                name="dump-truck"
                size={16}
                color={filterType === 'wystawka' ? THEME.wystawka : (isDark ? '#94A3B8' : '#64748B')}
              />
              <Text
                style={[
                  styles.filterText,
                  isDark && styles.filterTextDark,
                  filterType === 'wystawka' && (isDark ? styles.filterTextWystawkaActiveDark : styles.filterTextWystawkaActive),
                ]}
              >
                Wystawki ({wystawkaCount})
              </Text>
            </TouchableOpacity>

            {/* Przycisk Oddam */}
            <TouchableOpacity
              style={[
                styles.filterPill,
                isDark && styles.filterPillDark,
                filterType === 'oddam' && (isDark ? styles.filterPillOddamActiveDark : styles.filterPillOddamActive),
              ]}
              onPress={() => onSelectFilter('oddam')}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons
                name="gift"
                size={15}
                color={filterType === 'oddam' ? THEME.oddam : (isDark ? '#94A3B8' : '#64748B')}
              />
              <Text
                style={[
                  styles.filterText,
                  isDark && styles.filterTextDark,
                  filterType === 'oddam' && (isDark ? styles.filterTextOddamActiveDark : styles.filterTextOddamActive),
                ]}
              >
                Oddam ({oddamCount})
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      )}
    </View>
  );
};

const baseStyles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 10,
  },
  // Styl reklamy w zakładce Mapa (Własna grafika w formacie WebP)
  adBannerCard: {
    width: '100%',
    aspectRatio: 1024 / 341,
    backgroundColor: '#FEFAF4', // Dokładny kolor tła z nowej grafiki
    borderRadius: 16,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#EFE8DD',
    overflow: 'hidden', // Gwarantuje zachowanie zaokrąglonych brzegów
    alignItems: 'center',
    justifyContent: 'center',
  },
  listAdBannerCard: {
    aspectRatio: 1080 / 250,
    backgroundColor: '#172a29',
    borderColor: '#2d4742',
  },
  boardAdBannerCard: {
    aspectRatio: 1080 / 250,
    backgroundColor: '#14233c',
    borderColor: '#d7e2f3',
  },
  savedAdBannerCard: {
    aspectRatio: 1080 / 390,
    backgroundColor: '#241c1a',
    borderColor: '#3D2B24',
  },
  adBannerImage: {
    width: '100%',
    height: '100%',
  },
  bannerDotsContainer: {
    position: 'absolute',
    bottom: 5,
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
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  searchRowCompact: {
    marginBottom: 4,
  },
  backBtn: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 7,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 16,
    height: 56,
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
  clearBtn: {
    padding: 4,
    marginLeft: 4,
  },
  filtersContainer: {
    marginTop: 2,
    marginBottom: 4,
  },
  filtersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 16,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 999, // Pełna pigułka / capsule jak na zdjęciu
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  filterPillActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#38BDF8', // Błękitny pierścień jak na wzorcu ("All")
    borderWidth: 1.5,
    shadowColor: '#38BDF8',
    shadowOpacity: 0.16,
    shadowRadius: 5,
  },
  filterPillWystawkaActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#F59E0B',
    borderWidth: 1.5,
    shadowColor: '#F59E0B',
    shadowOpacity: 0.16,
    shadowRadius: 5,
  },
  filterPillOddamActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#10B981',
    borderWidth: 1.5,
    shadowColor: '#10B981',
    shadowOpacity: 0.16,
    shadowRadius: 5,
  },
  filterText: {
    fontFamily: APP_FONT,
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  filterTextActive: {
    color: '#0F172A',
    fontWeight: '700',
  },
  filterTextWystawkaActive: {
    color: '#0F172A',
    fontWeight: '700',
  },
  filterTextOddamActive: {
    color: '#0F172A',
    fontWeight: '700',
  },
  // Dark mode styles
  containerDark: {
    backgroundColor: '#0F172A',
    borderBottomColor: '#1E293B',
  },
  searchContainerDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  searchInputDark: {
    color: '#FFFFFF',
  },
  backBtnDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  filterPillDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  filterPillActiveDark: {
    backgroundColor: '#1E293B',
    borderColor: '#38BDF8',
    borderWidth: 1.5,
    shadowOpacity: 0.25,
  },
  filterPillWystawkaActiveDark: {
    backgroundColor: '#1E293B',
    borderColor: '#F59E0B',
    borderWidth: 1.5,
    shadowOpacity: 0.25,
  },
  filterPillOddamActiveDark: {
    backgroundColor: '#1E293B',
    borderColor: '#10B981',
    borderWidth: 1.5,
    shadowOpacity: 0.25,
  },
  filterTextDark: {
    color: '#94A3B8',
  },
  filterTextActiveDark: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  filterTextWystawkaActiveDark: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  filterTextOddamActiveDark: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
