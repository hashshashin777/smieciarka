import { ListingShareDialog } from './ListingShareDialog';
import { listingShareData, isMobileBrowser } from '../utils/listingShare';
import { BookingPanel } from './BookingPanel';
import {AvailabilityBadge} from './AvailabilityBadge';
import { useSettings } from '../hooks/useGlobalSettings';
import { listingExpiryMs } from '../utils/listingExpiry';
import {useThemeStyles} from '../hooks/useThemeStyles';
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Image,
  TouchableOpacity,
  ScrollView,
  Alert,
  Share,
  Platform,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { PostItem, UserProfile } from '../types';
import { StorageCache } from '../services/storageCache';
import { useWebModalEscape } from '../hooks/useWebModalEscape';
import { THEME, CATEGORIES, APP_FONT } from '../constants/categories';
import { calculateDistance, formatRelativeTime, openNavigation, formatRemainingCountdown } from '../utils/helpers';

interface ItemDetailModalProps {
  item: PostItem | null;
  visible: boolean;
  onClose: () => void;
  onDismissListing?: () => void;
  userCoords?: { latitude: number; longitude: number } | null;
  onVoteStillThere: (itemId: string) => void | Promise<void>;
  onVoteTaken: (itemId: string) => void | Promise<void>;
  isSaved?: boolean;
  onToggleSave?: () => void;
  currentUser?: UserProfile | null;
  accountsEnabled?: boolean;
  onProfile?: () => void;
  onOpenChat?: () => void;
  onReportItem?: (item: PostItem, reason: string) => void;
  onBlockAuthor?: (authorName: string) => void;
  onDeleteItem?: (itemId: string) => void | Promise<void>;
  onArchiveItem?: (itemId: string) => void | Promise<void>;
  extensionHours: number;
  onExtendOddam?: (itemId: string) => void | Promise<void>;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  visible,
  onClose,
  onDismissListing=onClose,
  userCoords,
  onVoteStillThere,
  onVoteTaken,
  isSaved = false,
  onToggleSave,
  currentUser,
  accountsEnabled = true,
  onProfile,
  onOpenChat,
  onReportItem,
  onBlockAuthor,
  onDeleteItem,
  onArchiveItem,
  extensionHours,
  onExtendOddam,
}) => {
  const styles=useThemeStyles(baseStyles);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isVoting, setIsVoting] = useState(false);
  const [failedPhotos, setFailedPhotos] = useState<Record<string, boolean>>({});
  const globalConfig = useSettings();
  const [isOwner, setIsOwner] = useState(false);

  const [showShare, setShowShare] = useState(false);
  useWebModalEscape(visible && !showShare, onDismissListing);

  useEffect(() => {
    let isMounted = true;
    async function checkOwnership() {
      if (!item) {
        if (isMounted) setIsOwner(false);
        return;
      }
      if (currentUser?.id && item.userId && currentUser.id === item.userId) {
        if (isMounted) setIsOwner(true);
        return;
      }
      const guestToken = await StorageCache.getGuestItemToken(item.id);
      if (isMounted) {
        setIsOwner(Boolean(guestToken));
      }
    }
    checkOwnership();
    return () => {
      isMounted = false;
    };
  }, [item, currentUser]);

  useEffect(() => {
    if (!visible) return;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => clearInterval(interval);
  }, [visible]);

  if (!item) return null;

  const windowWidth = Dimensions.get('window').width;

  const categoryMeta = CATEGORIES.find((c) => c.id === item.category) || CATEGORIES[CATEGORIES.length - 1];
  const isWystawka = item.type === 'wystawka';
  const publicPickupAddress = item.location.publishExactPickupAddress ? item.location.address : undefined;
  const expiry = listingExpiryMs(item);
  const deadline = Number.isFinite(expiry) ? new Date(expiry) : null;
  const countdown = formatRemainingCountdown(deadline?.toISOString(), undefined, undefined, nowMs);
  const distance = userCoords
    ? calculateDistance(userCoords.latitude, userCoords.longitude, item.location.latitude, item.location.longitude)
    : null;

  const handleNavigate = () => {
    openNavigation(
      item.location.latitude,
      item.location.longitude,
      `Śmieciarka: ${item.title}`
    );
  };

  const handleStillThere = async () => {
    if (isVoting) return;
    setIsVoting(true);
    try {
      await onVoteStillThere(item.id);
    } finally {
      setIsVoting(false);
    }
  };

  const handleTaken = () => {
    if (isVoting) return;
    Alert.alert(
      'Potwierdź zabranie',
      'Czy na pewno przedmiot został już zabrany?',
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Tak, zabrane',
          style: 'destructive',
          onPress: async () => {
            if (isVoting) return;
            setIsVoting(true);
            try {
              await onVoteTaken(item.id);
              onClose();
            } finally {
              setIsVoting(false);
            }
          },
        },
      ]
    );
  };

  const handleReportMenu = () => {
    Alert.alert(
      'Zgłoś ogłoszenie lub zablokuj autora',
      `Czy chcesz zgłosić to ogłoszenie lub zablokować użytkownika ${item.authorName || 'Anonim'}?`,
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Zgłoś niestosowną treść / spam',
          style: 'destructive',
          onPress: () => {
            if (onReportItem) {
              onReportItem(item, 'Niestosowna treść lub spam');
            } else {
              Alert.alert('Zgłoszenie przyjęte', 'Dziękujemy. Ogłoszenie zostało przekazane do moderacji i zostanie zweryfikowane w ciągu 24h.');
            }
          },
        },
        {
          text: `Zablokuj autora (${item.authorName || 'użytkownika'})`,
          style: 'destructive',
          onPress: () => {
            if (onBlockAuthor && item.authorName) {
              onBlockAuthor(item.authorName);
              onClose();
            } else {
              Alert.alert('Zablokowano', 'Użytkownik został zablokowany.');
              onClose();
            }
          },
        },
      ]
    );
  };

  const handleShare = async () => {
    const data = listingShareData(item);
    if (Platform.OS === 'web') {
      if (isMobileBrowser(navigator) && navigator.share) {
        try {
          await navigator.share(data);
          return;
        } catch (error) {
          if ((error as Error)?.name === 'AbortError') return;
        }
      }
      setShowShare(true);
      return;
    }
    try {
      await Share.share(Platform.OS === 'ios'
        ? { title: data.title, message: data.text, url: data.url }
        : { title: data.title, message: data.text + '\n' + data.url });
    } catch {
      Alert.alert('Nie udało się udostępnić', 'Spróbuj ponownie za chwilę.');
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onShow={() => {
        setNowMs(Date.now());
        setFailedPhotos({});
      }}
      onRequestClose={onDismissListing}
    >
      <SafeAreaView style={styles.safeArea}>
        {/* Top bar with close, share, and save buttons */}
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={onDismissListing}
            style={styles.closeBtn}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityLabel="Zamknij"
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="close" size={24} color={THEME.text} />
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>Szczegóły ogłoszenia</Text>
          <View style={styles.topBarActions}>
            <TouchableOpacity
              onPress={handleShare}
              style={styles.actionIconBtn}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityLabel="Udostępnij znalezisko"
              accessibilityRole="button"
            >
              <MaterialCommunityIcons name="share-variant-outline" size={22} color={THEME.text} />
            </TouchableOpacity>
            {onToggleSave && (
              <TouchableOpacity
                onPress={onToggleSave}
                style={[styles.actionIconBtn, { marginLeft: 8 }]}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityLabel={isSaved ? 'Usuń z zapisanych' : 'Zapisz'}
                accessibilityRole="button"
              >
                <MaterialCommunityIcons
                  name={isSaved ? 'star' : 'star-outline'}
                  size={22}
                  color={isSaved ? THEME.starYellow : THEME.text}
                />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={handleReportMenu}
              style={[styles.actionIconBtn, { marginLeft: 8 }]}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityLabel="Zgłoś to ogłoszenie lub zablokuj autora"
              accessibilityRole="button"
            >
              <MaterialCommunityIcons name="dots-vertical" size={22} color={THEME.text} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Main Photo */}
          <View style={styles.imageWrapper}>
            {item.photos && item.photos.length > 0 ? (
              item.photos.length === 1 ? (
                failedPhotos[item.photos[0]] ? (
                  <View style={styles.placeholderWrapper}>
                    <MaterialCommunityIcons name="image-off-outline" size={48} color="#94A3B8" />
                  </View>
                ) : (
                  <Image
                    source={{ uri: item.photos[0] }}
                    style={styles.photo}
                    resizeMode="cover"
                    onError={() =>
                      setFailedPhotos((prev) => ({ ...prev, [item.photos[0]]: true }))
                    }
                  />
                )
              ) : (
                <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
                  {item.photos.map((uri, idx) =>
                    failedPhotos[uri] ? (
                      <View
                        key={`${uri}-${idx}`}
                        style={[styles.placeholderWrapper, { width: windowWidth }]}
                      >
                        <MaterialCommunityIcons name="image-off-outline" size={48} color="#94A3B8" />
                      </View>
                    ) : (
                      <Image
                        key={`${uri}-${idx}`}
                        source={{ uri }}
                        style={[styles.photo, { width: windowWidth }]}
                        resizeMode="cover"
                        onError={() => setFailedPhotos((prev) => ({ ...prev, [uri]: true }))}
                      />
                    )
                  )}
                </ScrollView>
              )
            ) : (
              <View style={styles.placeholderWrapper}>
                <MaterialCommunityIcons name="image-off-outline" size={48} color="#94A3B8" />
              </View>
            )}

            {/* Badges on image */}
            <View style={[styles.typeBadge, isWystawka ? styles.wystawkaBadge : styles.oddamBadge]}>
              <MaterialCommunityIcons 
                name={isWystawka ? 'dump-truck' : 'gift-outline'} 
                size={14} 
                color="#FFFFFF" 
              />
              <Text style={styles.typeBadgeText}>
                {isWystawka ? 'WYSTAWKA ULICZNA' : 'ODDAM ZA DARMO'}
              </Text>
            </View>
          </View>

          {/* Details body */}
          <View style={styles.body}>
            {/* Header info */}
            <View style={styles.categoryRow}>
              <View style={[styles.categoryTag, { backgroundColor: `${categoryMeta.color}15` }]}>
                <Text style={[styles.categoryText, { color: categoryMeta.color }]}>
                  {categoryMeta.label}
                </Text>
              </View>
              <Text style={styles.relativeTime}>{formatRelativeTime(item.createdAt)}</Text>
            </View>

            <Text style={styles.title}>{item.title}</Text>
            <AvailabilityBadge item={item}/>

            {/* Licznik czasu ważności dla "Oddam za darmo" */}
            {!isWystawka && (
              <View
                style={[
                  styles.countdownBox,
                  countdown.isExpired
                    ? styles.countdownBoxExpired
                    : countdown.days === 0
                    ? styles.countdownBoxUrgent
                    : null,
                ]}
              >
                <MaterialCommunityIcons
                  name={countdown.isExpired ? 'timer-off-outline' : 'clock-fast'}
                  size={20}
                  color={countdown.isExpired ? '#EF4444' : countdown.days === 0 ? '#D97706' : '#047857'}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.countdownBoxTitle,
                      countdown.isExpired
                        ? styles.countdownBoxTitleExpired
                        : countdown.days === 0
                        ? styles.countdownBoxTitleUrgent
                        : null,
                    ]}
                  >
                    {countdown.isExpired
                      ? 'Czas ważności ogłoszenia upłynął'
                      : `Pozostały czas ważności: ${countdown.formatted}`}
                  </Text>
                  <Text style={styles.countdownBoxSub}>
                    {countdown.isExpired
                      ? 'To ogłoszenie wygasło. Autor lub moderator może je przywrócić.'
                      : 'Zegar odlicza czas do wygaśnięcia od momentu wystawienia ogłoszenia.'}
                  </Text>
                </View>
              </View>
            )}

            {/* Distance & Location bar */}
            <View style={styles.locationCard}>
              <MaterialCommunityIcons 
                name={isWystawka ? 'map-marker-radius' : 'shield-account-outline'} 
                size={22} 
                color={isWystawka ? THEME.wystawka : THEME.oddam} 
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.locationTitle}>
                  {isWystawka
                    ? item.location.address || 'Dokładna pozycja GPS na mapie'
                    : publicPickupAddress || 'Przybliżony obszar odbioru'}
                </Text>
                <Text style={styles.locationSub}>
                  {globalConfig.showDistance && distance ? `${distance.formatted} • ` : ''}
                  {isWystawka
                    ? 'Dokładny punkt na chodniku'
                    : publicPickupAddress
                      ? item.location.isExact ? 'Dokładny punkt odbioru na mapie' : 'Publiczny adres odbioru · przybliżony obszar na mapie'
                      : 'Dokładne miejsce odbioru ustalisz w prywatnej rozmowie'}
                </Text>
              </View>
            </View>

            {/* Description */}
            <Text style={styles.sectionHeader}>Opis i stan</Text>
            <Text style={styles.descriptionText}>{item.description}</Text>

            {/* Author info */}
            {(item.authorName || item.userId) && (
              <TouchableOpacity disabled={!item.userId} onPress={onProfile} accessibilityRole="button" style={styles.authorCard}>
                <MaterialCommunityIcons name="account-circle-outline" size={20} color={THEME.textMuted} />
                <Text style={styles.authorText}>Wystawione przez: <Text style={{ fontWeight: '700' }}>{item.authorName || 'Sąsiad'}</Text></Text>
                {item.userId && <MaterialCommunityIcons name="chevron-right" size={22} color="#065F46"/>}
              </TouchableOpacity>
            )}

            {/* Specyficzne szczegóły odbioru dla "Oddam za darmo" (AUDIT-P1-04) */}
            {!isWystawka && (item.pickupDetails || item.expiresAt) && (
              <View style={styles.pickupDetailsCard}>
                <View style={styles.pickupDetailsHeader}>
                  <MaterialCommunityIcons name="truck-delivery-outline" size={18} color="#059669" />
                  <Text style={styles.pickupDetailsTitle}>Logistyka odbioru</Text>
                </View>

                {item.pickupDetails?.floor !== undefined && (
                  <View style={styles.pickupItemRow}>
                    <Text style={styles.pickupItemLabel}>Piętro:</Text>
                    <Text style={styles.pickupItemValue}>
                      {item.pickupDetails.floor === 0 ? 'Parter' : `${item.pickupDetails.floor}. piętro`}
                      {item.pickupDetails.hasElevator !== undefined && (
                        ` (${item.pickupDetails.hasElevator ? 'jest winda' : 'brak windy'})`
                      )}
                    </Text>
                  </View>
                )}

                {item.pickupDetails?.requiresTransport && (
                  <View style={styles.pickupItemRow}>
                    <Text style={styles.pickupItemLabel}>Gabaryt:</Text>
                    <Text style={[styles.pickupItemValue, { color: '#B45309' }]}>
                      Wymaga vana/kombi lub pomocy 2 osób
                    </Text>
                  </View>
                )}

                {Boolean(item.pickupDetails?.preferredHours) && (
                  <View style={styles.pickupItemRow}>
                    <Text style={styles.pickupItemLabel}>Godziny:</Text>
                    <Text style={styles.pickupItemValue}>{item.pickupDetails?.preferredHours}</Text>
                  </View>
                )}

                <View style={styles.pickupItemRow}>
                  <Text style={styles.pickupItemLabel}>Ważność:</Text>
                  <Text style={styles.pickupItemValue}>
                    {deadline ? deadline.toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' }) : 'Brak terminu'}
                  </Text>
                </View>
              </View>
            )}

            {/* Czas zauważenia dla wystawki */}
            {isWystawka && Boolean(item.spottedAt) && (
              <View style={styles.spottedInfoRow}>
                <MaterialCommunityIcons name="eye-outline" size={16} color="#D97706" />
                <Text style={styles.spottedInfoText}>
                  Zauważono na ulicy: <Text style={{ fontWeight: '700' }}>{item.spottedAt}</Text>
                </Text>
              </View>
            )}

            {/* Community status for Wystawka */}
            {isWystawka && (
              <View style={styles.wystawkaStatusBox}>
                <View style={styles.statusBoxHeader}>
                  <MaterialCommunityIcons name="clock-outline" size={20} color={THEME.wystawka} />
                  <Text style={styles.statusBoxTitle}>
                    Ważność wystawki: {countdown.formatted}
                  </Text>
                </View>
                <Text style={styles.statusBoxDesc}>
                  Potwierdź w odległości do {globalConfig.confirmMeters} m. Sprawdzimy GPS i wyślemy tylko odległość.
                </Text>
                <View style={styles.voteRow}>
                  <TouchableOpacity
                    style={[styles.voteBtnGreen, isVoting && { opacity: 0.7 }]}
                    onPress={handleStillThere}
                    disabled={isVoting}
                  >
                    {isVoting ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <MaterialCommunityIcons name="thumb-up-outline" size={18} color="#FFFFFF" />
                    )}
                    <Text style={styles.voteBtnText}>Jeszcze stoi ({item.stillThereVotes})</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.voteBtnGray, isVoting && { opacity: 0.7 }]}
                    onPress={handleTaken}
                    disabled={isVoting}
                  >
                    <MaterialCommunityIcons name="check" size={18} color="#DC2626" />
                    <Text style={[styles.voteBtnText, { color: '#DC2626' }]}>
                      {item.takenVotes > 0 ? `Potwierdź brak (${item.takenVotes}/${globalConfig.voteThreshold})` : 'Już zabrane'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {item.takenVotes > 0 && (
                  <View style={styles.takenWarningBox}>
                    <MaterialCommunityIcons name="alert-circle" size={18} color="#D97706" />
                    <Text style={styles.takenWarningText}>
                      Zgłoszenia zabrania: {item.takenVotes}/{globalConfig.voteThreshold}. Jeśli wciąż stoi, kliknij „Jeszcze stoi”!
                    </Text>
                  </View>
                )}
              </View>
            )}

            {visible && !isWystawka && accountsEnabled && item.userId && item.status==='active' && !countdown.isExpired && (
              currentUser ? <BookingPanel key={item.id+currentUser.id} id={item.id} onDone={onClose}/> :
              globalConfig.bookingOn===1 && <Text>Zaloguj się, aby zarezerwować ten przedmiot.</Text>
            )}
            {/* Przycisk czatu / wiadomości o wystawce (Konta służą do wiadomości) */}
            <TouchableOpacity
              style={styles.chatActionBtn}
              onPress={onOpenChat}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Otwórz prywatne rozmowy o ogłoszeniu"
              disabled={!accountsEnabled || !item.userId}
            >
              <View style={styles.chatActionIconBox}>
                <MaterialCommunityIcons name="chat-processing" size={20} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.chatActionTitle}>
                  {item.userId && item.userId === currentUser?.id ? 'Rozmowy o ogłoszeniu' : 'Napisz prywatnie do autora'}
                </Text>
                <Text style={styles.chatActionSub}>
                  {!accountsEnabled || !item.userId
                    ? 'Prywatne rozmowy są dostępne przy ogłoszeniach dodanych z konta'
                    : currentUser ? 'Wiadomości widzą uczestnicy rozmowy' : 'Zaloguj się, aby napisać wiadomość'}
                </Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#059669" />
            </TouchableOpacity>

            {/* Zarządzanie przez autora (zalogowanego lub gościa z tokenem) */}
            {isOwner && (
              <View style={styles.ownerManageBox}>
                <View style={styles.ownerManageHeader}>
                  <MaterialCommunityIcons name="shield-account" size={20} color="#047857" />
                  <Text style={styles.ownerManageTitle}>Twoje ogłoszenie</Text>
                  <View style={styles.ownerBadge}>
                    <Text style={styles.ownerBadgeText}>Autor</Text>
                  </View>
                </View>
                <Text style={styles.ownerManageDesc}>
                  Możesz oznaczyć ten przedmiot jako oddany lub bezpowrotnie usunąć ogłoszenie.
                </Text>
                <View style={styles.ownerActionRow}>
                  {item.type === 'oddam' && item.status !== 'taken' && item.status !== 'archived' && onExtendOddam && (
                    <TouchableOpacity
                      style={styles.ownerArchiveBtn}
                      onPress={() => void onExtendOddam(item.id)}
                      accessibilityRole="button"
                      accessibilityLabel={item.status === 'expired' || countdown.isExpired ? 'Przywróć ogłoszenie' : `Przedłuż ogłoszenie o ${extensionHours} godz.`}
                    >
                      <MaterialCommunityIcons name="clock-plus-outline" size={16} color="#047857" />
                      <Text style={styles.ownerArchiveBtnText}>{item.status === 'expired' || countdown.isExpired ? 'Przywróć' : `Przedłuż o ${extensionHours} godz.`}</Text>
                    </TouchableOpacity>
                  )}
                  {item.status === 'active' && onArchiveItem && (
                    <TouchableOpacity
                      style={styles.ownerArchiveBtn}
                      onPress={() => {
                        Alert.alert(
                          'Oznacz jako oddany',
                          'Czy ten przedmiot został już odebrany?',
                          [
                            { text: 'Anuluj', style: 'cancel' },
                            {
                              text: 'Tak, oznacz jako oddany',
                              onPress: async () => {
                                await onArchiveItem(item.id);
                              },
                            },
                          ]
                        );
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Oznacz ogłoszenie jako oddane"
                    >
                      <MaterialCommunityIcons name="check-circle-outline" size={16} color="#047857" />
                      <Text style={styles.ownerArchiveBtnText}>Oznacz jako oddany</Text>
                    </TouchableOpacity>
                  )}
                  {onDeleteItem && (
                    <TouchableOpacity
                      style={styles.ownerDeleteBtn}
                      onPress={() => {
                        Alert.alert(
                          'Usuń ogłoszenie',
                          'Czy na pewno chcesz bezpowrotnie usunąć to ogłoszenie z mapy?',
                          [
                            { text: 'Anuluj', style: 'cancel' },
                            {
                              text: 'Usuń',
                              style: 'destructive',
                              onPress: async () => {
                                await onDeleteItem(item.id);
                                onClose();
                              },
                            },
                          ]
                        );
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Usuń ogłoszenie"
                    >
                      <MaterialCommunityIcons name="trash-can-outline" size={16} color="#DC2626" />
                      <Text style={styles.ownerDeleteBtnText}>Usuń</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            {/* Action buttons (Nawiguj + Udostępnij) */}
            <View style={styles.actionContainer}>
              <TouchableOpacity style={styles.navigateBtn} onPress={handleNavigate} activeOpacity={0.85}>
                <MaterialCommunityIcons name="navigation-variant" size={20} color="#FFFFFF" />
                <Text style={styles.navigateBtnText}>Nawiguj do celu</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.shareRowBtn} onPress={handleShare} activeOpacity={0.85}>
                <MaterialCommunityIcons name="share-variant-outline" size={18} color={THEME.primary} />
                <Text style={styles.shareRowBtnText}>Udostępnij</Text>
              </TouchableOpacity>
            </View>

            {/* Dyskretny link zgłaszania na dole karty */}
            <TouchableOpacity
              style={styles.bottomReportLink}
              onPress={handleReportMenu}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons name="flag-outline" size={14} color="#94A3B8" />
              <Text style={styles.bottomReportLinkText}>Zgłoś naruszenie regulaminu lub spam</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
      {showShare && <ListingShareDialog item={item} onClose={() => setShowShare(false)} />}
    </Modal>
  );
};

const baseStyles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.text,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  imageWrapper: {
    height: 280,
    width: '100%',
    position: 'relative',
    backgroundColor: '#E2E8F0',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  placeholderWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeBadge: {
    position: 'absolute',
    top: 16,
    left: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  wystawkaBadge: {
    backgroundColor: THEME.wystawka,
  },
  oddamBadge: {
    backgroundColor: THEME.oddam,
  },
  typeBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  body: {
    padding: 20,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  categoryTag: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  relativeTime: {
    fontSize: 13,
    color: THEME.textMuted,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: THEME.text,
    marginBottom: 16,
    lineHeight: 28,
  },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 20,
  },
  locationTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.text,
  },
  locationSub: {
    fontSize: 12,
    color: THEME.textMuted,
    marginTop: 2,
  },
  sectionHeader: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.text,
    marginBottom: 8,
  },
  descriptionText: {
    fontSize: 15,
    color: '#334155',
    lineHeight: 22,
    marginBottom: 16,
  },
  authorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 20,
  },
  authorText: {
    fontSize: 13,
    color: THEME.textMuted,
  },
  pickupDetailsCard: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
  },
  pickupDetailsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  pickupDetailsTitle: {
    fontFamily: APP_FONT,
    fontSize: 14,
    fontWeight: '700',
    color: '#065F46',
  },
  pickupItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  pickupItemLabel: {
    fontFamily: APP_FONT,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#047857',
    width: 75,
  },
  pickupItemValue: {
    fontFamily: APP_FONT,
    fontSize: 12.5,
    color: '#1E293B',
    flex: 1,
  },
  spottedInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  spottedInfoText: {
    fontFamily: APP_FONT,
    fontSize: 12.5,
    color: '#92400E',
  },
  wystawkaStatusBox: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 16,
    marginBottom: 24,
  },
  statusBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  statusBoxTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#B45309',
  },
  statusBoxDesc: {
    fontSize: 13,
    color: '#7C2D12',
    lineHeight: 18,
    marginBottom: 14,
  },
  voteRow: {
    flexDirection: 'row',
    gap: 10,
  },
  voteBtnGreen: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: THEME.primary,
    paddingVertical: 10,
    borderRadius: 10,
  },
  voteBtnGray: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 10,
    borderRadius: 10,
  },
  takenWarningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 10,
    marginTop: 10,
    gap: 8,
  },
  takenWarningText: {
    flex: 1,
    fontFamily: APP_FONT,
    fontSize: 12,
    color: '#92400E',
    fontWeight: '600',
    lineHeight: 16,
  },
  voteBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionIconBtn: {
    padding: 6,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderRadius: 16,
    padding: 12,
    marginTop: 8,
    marginBottom: 6,
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    gap: 12,
  },
  chatActionIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatActionTitle: {
    fontFamily: APP_FONT,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#065F46',
  },
  chatActionSub: {
    fontFamily: APP_FONT,
    fontSize: 11,
    color: '#047857',
    marginTop: 2,
  },
  actionContainer: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 10,
  },
  navigateBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    paddingVertical: 14,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  navigateBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  shareRowBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingVertical: 14,
    borderRadius: 14,
  },
  shareRowBtnText: {
    color: THEME.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  bottomReportLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    marginTop: 6,
  },
  bottomReportLinkText: {
    fontFamily: APP_FONT,
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  ownerManageBox: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  ownerManageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  ownerManageTitle: {
    fontFamily: APP_FONT,
    fontSize: 15,
    fontWeight: '800',
    color: '#065F46',
    flex: 1,
  },
  ownerBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  ownerBadgeText: {
    fontFamily: APP_FONT,
    fontSize: 11,
    fontWeight: '800',
    color: '#047857',
  },
  ownerManageDesc: {
    fontFamily: APP_FONT,
    fontSize: 12,
    color: '#065F46',
    lineHeight: 17,
    marginBottom: 10,
  },
  ownerActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  ownerArchiveBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#059669',
    paddingVertical: 10,
    borderRadius: 10,
  },
  ownerArchiveBtnText: {
    fontFamily: APP_FONT,
    fontSize: 13,
    fontWeight: '700',
    color: '#047857',
  },
  ownerDeleteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingVertical: 10,
    borderRadius: 10,
  },
  ownerDeleteBtnText: {
    fontFamily: APP_FONT,
    fontSize: 13,
    fontWeight: '700',
    color: '#DC2626',
  },
  countdownBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  countdownBoxUrgent: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  countdownBoxExpired: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  countdownBoxTitle: {
    fontFamily: APP_FONT,
    fontSize: 14,
    fontWeight: '700',
    color: '#065F46',
  },
  countdownBoxTitleUrgent: {
    color: '#B45309',
  },
  countdownBoxTitleExpired: {
    color: '#DC2626',
  },
  countdownBoxSub: {
    fontFamily: APP_FONT,
    fontSize: 12,
    color: '#047857',
    marginTop: 2,
  },
});