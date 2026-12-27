import { AdContext, AdStrip, useAdBreak } from './src/components/AdStrip';
import { canAdvertise, insertAdAfter } from './src/utils/adRules';
import { AvailabilityTime } from './src/components/AvailabilityBadge';
import {listingExpiryMs} from './src/utils/listingExpiry';
import {availability,distanceInMeters} from './src/utils/availability';
import {renewalProblem} from './src/utils/listingRules';
import {nativeApplicationVersion} from 'expo-application';
import {UpdateNotice} from './src/components/UpdateNotice';
import {entryMode,allowedView,publicationError,getOptions,activeNotice,noticeColor,noticeText,updateStatus} from './src/utils/platformSettings';
import { AdminTimeControls } from './src/components/AdminTimeControls';
import { Modal as ConfigModal } from 'react-native';
import { GlobalSettingsContext, useGlobalSettings } from './src/hooks/useGlobalSettings';
import { RadarResults } from './src/components/RadarResults';
import { rankRadar } from './src/utils/radarRanking';
import { useRadarAccount } from './src/hooks/useRadarAccount';
import { stopPush, syncChatPush, hasChatPush } from './src/services/radarCloud';
import { RadarHistory } from './src/components/RadarHistory';
import { eventEnabled, radarBatch, radarBudget, mergeHits, type RadarHit } from './src/utils/radar';
import { guestLimitReached, mapListings } from './src/utils/globalSettings';
import { archiveListing as archiveItemInCloud, mergeListingPage, renewListing, renewalFor, type Renewal } from './src/services/listingLifecycle';
import { WYSTAWKA_HOURS, ODDAM_DAYS, isListingActive } from './src/utils/listingExpiry';
import { DarkMode, themed } from './src/hooks/useThemeStyles';
import { router, Slot } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AccountAvatar } from './src/components/AccountAvatar';
import { AccountContext, AccountButton } from './src/components/AccountScreen';
import { useFonts } from 'expo-font';
import { Montserrat_400Regular } from '@expo-google-fonts/montserrat';
import { EmailConfirmationNotice } from './src/components/EmailConfirmationNotice';
import { PasswordRecoveryModal } from './src/components/PasswordRecoveryModal';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  StyleSheet,
  View,
  FlatList,
  TouchableOpacity,
  Text,
  Alert,
  Image,
  Modal,
  ScrollView,
  Platform,
  LayoutAnimation,
  UIManager,
  RefreshControl,
  AppState,
  Keyboard,
  PanResponder,
  Animated,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';

import {
  PostItem,
  ItemType,
  BoardPost,
  UserProfile,
  AuthProvider,
} from './src/types';
import { INITIAL_ITEMS } from './src/mock/items';
import { INITIAL_BOARD_POSTS } from './src/mock/boardPosts';
import { THEME, APP_FONT } from './src/constants/categories';
import { Header } from './src/components/Header';
import { ItemCard } from './src/components/ItemCard';
import { MapViewTab } from './src/components/MapViewTab';
import { BoardTab } from './src/components/BoardTab';
import { SavedTab } from './src/components/SavedTab';
import { WystawkaDashboard } from './src/components/WystawkaDashboard';
import { DesktopWebLayout } from './src/components/DesktopWebLayout';
import { AddItemModal } from './src/components/AddItemModal';
import { AddBoardPostModal } from './src/components/AddBoardPostModal';
import { ItemDetailModal } from './src/components/ItemDetailModal';
import { NeighborhoodModal } from './src/components/NeighborhoodModal';
import { CityPickerModal } from './src/components/CityPickerModal';
import { SpotlightBackground } from './src/components/SpotlightBackground';
import { LoginScreenModal } from './src/components/LoginScreenModal';
import { CountBadge } from './src/components/CountBadge';
import { ReadMessage, useInboxCounts } from './src/hooks/useInboxCounts';
import { handleWebPush } from './src/utils/webPush';
import { radarCount } from './src/utils/inboxCounts';
import { ItemChatModal } from './src/components/ItemChatModal';
import { AccountNotice } from './src/components/AccountModerationTab';
import { AdminPanelModal } from './src/components/AdminPanelModal';
import { CityOption } from './src/constants/cities';
import { BannerSlotId } from './src/constants/banners';
import { calculateDistance } from './src/utils/helpers';
import { mobileListingTabs } from './src/utils/listingFilters';
import { AuthService } from './src/services/authService';
import { ChatRepository } from './src/services/chatRepository';
import { BoardRepository, CloudBoardRow, mergeBoardDeadline, mapCloudRowToBoardPost } from './src/services/boardRepository';
import { useAndroidBackHandler } from './src/hooks/useAndroidBackHandler';
import { useDeepLinks } from './src/hooks/useDeepLinks';
import { STRINGS_PL } from './src/i18n/pl';
import { TutorialTooltip } from './src/components/TutorialTooltip';
import { TUTORIAL_STEPS } from './src/constants/tutorialSteps';
import {
  StorageCache,
  EcoStats,
  NeighborhoodSettings,
  AdminSettings,
  AppNotificationRecord,
  DEFAULT_ADMIN_SETTINGS,
  clampNeighborhoodRadius,
  getNeighborhoodLabel,
  isDistanceInNeighborhood,
} from './src/services/storageCache';
import {
  ACTION_EXTEND_LISTING,
  cancelOddamExpiryReminder,
  formatRadarSummary,
  matchesRadarCriteria,
  notifyNewChatMessage,
  notifyNewRadarItem,
  registerForPushNotificationsAsync,
  scheduleOddamExpiryReminder,
} from './src/services/notifications';
import {
  CloudItemRow,
  mapCloudRowToPostItem,
  fetchItemsFromCloud,
  fetchSingleItemFromCloud,
  insertItemToCloud,
  voteStillThereInCloud,
  voteTakenInCloud,
  deleteItemFromCloud,
  reportItemInCloud,
  resetItemFlagsInCloud,
  updateItemInCloud,
  recordWebView,
  subscribeToOnlinePresence,
  isSupabaseConfigured,
  supabase,
} from './src/services/supabase';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type ViewMode = 'home' | 'map' | 'list' | 'board' | 'saved';

interface NavTabConfig {
  id: ViewMode;
  label: string;
  activeIcon: keyof typeof MaterialCommunityIcons.glyphMap;
  inactiveIcon: keyof typeof MaterialCommunityIcons.glyphMap;
  gradient: readonly [string, string];
}

const NAV_TABS: NavTabConfig[] = [
  {
    id: 'home',
    label: 'Pulpit',
    activeIcon: 'home',
    inactiveIcon: 'home-outline',
    gradient: ['#10B981', '#059669'],
  },
  {
    id: 'map',
    label: 'Mapa',
    activeIcon: 'map',
    inactiveIcon: 'map-outline',
    gradient: ['#10B981', '#0D9488'],
  },
  {
    id: 'list',
    label: 'Lista',
    activeIcon: 'format-list-bulleted-square',
    inactiveIcon: 'format-list-bulleted',
    gradient: ['#14B8A6', '#059669'],
  },
  {
    id: 'board',
    label: 'Tablica',
    activeIcon: 'clipboard-text',
    inactiveIcon: 'clipboard-text-outline',
    gradient: ['#38BDF8', '#0284C7'],
  },
  {
    id: 'saved',
    label: 'Zapisane',
    activeIcon: 'star',
    inactiveIcon: 'star-outline',
    gradient: ['#FBBF24', '#D97706'],
  },
];

const SAMPLE_ITEM_IDS = new Set([
  'post-1',
  'post-2',
  'post-3',
  'post-4',
  'post-5',
  'post-lublin-1',
  'post-lublin-2',
  'post-lublin-3',
  'post-lublin-4',
]);

const SAMPLE_BOARD_IDS = new Set([
  'board-1',
  'board-2',
  'board-3',
  'board-4',
  'board-5',
  'board-lublin-1',
  'board-lublin-2',
]);

export default function App() {
  const [fontsLoaded, fontError] = useFonts({ Montserrat: Montserrat_400Regular });
  const [allItems, setItems] = useState<PostItem[]>(INITIAL_ITEMS);
  const [allPosts, setBoardPosts] = useState<BoardPost[]>(INITIAL_BOARD_POSTS);
  const [savedItemIds, setSavedItemIds] = useState<string[]>([]);
  const [savedBoardPostIds, setSavedBoardPostIds] = useState<string[]>([]);
  const [likedBoardPostIds, setLikedBoardPostIds] = useState<string[]>([]);
  const [isCloudRefreshing, setIsCloudRefreshing] = useState(false);
  const [cloudLoadError, setCloudLoadError] = useState<string | null>(null);
  const [pendingDeepLinkItemId, setPendingDeepLinkItemId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<'all' | ItemType>('all');
  const [filterCategory, setFilterCategory] = useState<string | null>(null);
  const [requestedView, setViewMode] = useState<'home' | 'map' | 'list' | 'board' | 'saved'>('home');
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearchChange = (query: string) => {
    if (query.trim().toLowerCase() === '#admin') {
      setSearchQuery('');
      Keyboard.dismiss();
      setIsAdminModalVisible(true);
      return;
    }
    setSearchQuery(query);
  };
  const [gpsCoords, setGpsCoords] = useState<{ latitude: number; longitude: number } | null>({
    latitude: 51.2465,
    longitude: 22.5684,
  });
  const [gpsCityName, setGpsCityName] = useState<string | null>(null);
  const [selectedCity, setSelectedCity] = useState<CityOption | null>(null);
  const [isCityModalVisible, setIsCityModalVisible] = useState(false);

  const userCoords = selectedCity
    ? { latitude: selectedCity.latitude, longitude: selectedCity.longitude }
    : gpsCoords;
  const [isBoardTooltipDismissed, setIsBoardTooltipDismissed] = useState(false);
  const [tutorialStepIndex, setTutorialStepIndex] = useState<number | null>(null);
  const [showWelcome, setShowWelcome] = useState(true);

  // Zaawansowane filtry i sortowanie (Moduł E)
  const [sortMode, setSortMode] = useState<'nearest' | 'newest'>('nearest');
  const [chosenDistance, setMaxDistanceKm] = useState<number | null>(null);

  // Profil Ekologiczny Zero-Waste (Moduł D)
  const [ecoStats, setEcoStats] = useState<EcoStats>({
    itemsRescued: null,
    co2SavedKg: null,
    postsCreated: 0,
  });
  const [streakDays, setStreakDays] = useState<number>(3);

  // Mój Rewir & Geofencing (Moduł B)
  const [guestArea, saveArea] = useState<NeighborhoodSettings>({
    radiusKm: 2,
    scope: 'radius',
    alertsEnabled: true,
    label: 'Mój rewir (2 km)',
  });
  const [isNeighborhoodModalVisible, setIsNeighborhoodModalVisible] = useState(false);

  // Autoryzacja i konta (Apple, Google, Facebook) + Tryb Gość + Panel Admina
  const [localSettings, setAdminSettings] = useState<AdminSettings>(DEFAULT_ADMIN_SETTINGS);
  const [registeredCount, setRegisteredCount] = useState<number | null>(null);

  const [notificationsVisible, setNotificationsVisible] = useState(
    ()=>Platform.OS==='web' && typeof window!=='undefined' && new URLSearchParams(window.location.search).get('radar')==='1'
  );
  const [notificationsLog, setNotificationsLog] = useState<AppNotificationRecord[]>([]);
  const [extendingItemId, setExtendingItemId] = useState<string | null>(null);
  const [realOnlineCount, setRealOnlineCount] = useState<number | null>(null);
  const [isAdminModalVisible, setIsAdminModalVisible] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isLoginModalVisible, setIsLoginModalVisible] = useState(false);
  const [isChatModalVisible, setIsChatModalVisible] = useState(false);
  const [chatItem, setChatItem] = useState<PostItem | null>(null);
  const [chatConversationId, setChatConversationId] = useState<string | null>(null);

  const config = useGlobalSettings(currentUser?.id);
  const cloudRadar=useRadarAccount(currentUser?.id,isNeighborhoodModalVisible);
  const storedArea: NeighborhoodSettings=currentUser ? cloudRadar.current?.area??{radiusKm:2,alertsEnabled:false} : guestArea;
  const neighborhoodSettings = React.useMemo(() => ({
    ...storedArea, radiusKm: storedArea.useDefaultRadius ? config.settings.searchKm : storedArea.radiusKm,
    alertRadiusKm: storedArea.alertRadiusKm ?? config.settings.radarKm,
  }), [storedArea, config.settings.searchKm, config.settings.radarKm]);
  const setNeighborhoodSettings = (area: NeighborhoodSettings) => {
    const next={...area,useDefaultRadius:false};
    if(currentUser)cloudRadar.local(next);
    else {saveArea(next);void StorageCache.saveNeighborhoodSettings(next)}
  };
  const neighborhoodSettingsRef = useRef(neighborhoodSettings);
  neighborhoodSettingsRef.current = neighborhoodSettings;
  const userLocationRef = useRef(userCoords);
  userLocationRef.current = userCoords;
  const [publicName,setPublicName]=useState<string>();
  const [profileSource,setProfileSource]=useState<PostItem|null>(null);
  const [fromProfile,setFromProfile]=useState(false);
  const [dark,setDark]=useState(false);
  const styles=themed(baseStyles,dark);
  const [blocks,setBlocks]=useState<{target:string;label:string}[]>([]);
  useEffect(()=>{void AsyncStorage.getItem('appearance').then(v=>setDark(v==='dark')).catch(()=>{});},[]);
  const memberId=currentUser?.id;
  const [profilePhoto, setProfilePhoto] = useState<{ id: string; uri: string | null }>();
  const avatarUri = profilePhoto && profilePhoto.id === memberId ? profilePhoto.uri : null;
  useEffect(()=>{
    let live=true;
    setBlocks([]);
    setPublicName(undefined);
    setProfilePhoto(undefined);
    if(memberId&&supabase){
      void supabase.from('member_blocks').select('target,label').eq('actor',memberId).then(({data,error})=>{
        if(!live)return;
        if(error)Alert.alert('Nie udało się odczytać blokad.');
        else setBlocks(data);
      });
      void supabase.from('member_profiles').select('display_name,avatar').eq('id',memberId).maybeSingle().then(({data})=>{
        if (live && data) {
          // A photo saved while this request was pending takes precedence.
          setProfilePhoto(saved => saved ?? { id: memberId, uri: data.avatar });
        }
        if(live&&data?.display_name){setPublicName(data.display_name);setCurrentUser(u=>u&&({...u,name:data.display_name}));}
      });
    }
    return ()=>{live=false};
  },[memberId]);
  const changeBlock=async(target:string,label:string,add:boolean)=>{
    if(!supabase||!memberId)throw Error('Zaloguj się, aby zarządzać blokadami.');
    const table=supabase.from('member_blocks');
    const result=add?await table.insert({actor:memberId,target,label:label.slice(0,80)}):
      await table.delete().eq('actor',memberId).eq('target',target);
    if(result.error)throw Error('Nie udało się zmienić blokady.');
    setBlocks(old=>add?[...old,{target,label}]:old.filter(b=>b.target!==target));
    if(add)setDetailItem(null);
  };
  const hidden=React.useMemo(()=>new Set(blocks.map(b=>b.target)),[blocks]);
  const items=React.useMemo(()=>allItems.filter(i=>!i.userId||!hidden.has(i.userId)),[allItems,hidden]);
  const [nowTimestamp, setNowTimestamp] = useState<number>(() => Date.now());
  const visiblePosts = React.useMemo(() => allPosts.filter(post =>
    (!post.userId || !hidden.has(post.userId)) &&
    (!post.expiresAt || Date.parse(post.expiresAt) > nowTimestamp)
  ), [allPosts, hidden, nowTimestamp]);
  const [configVisible, showConfig] = useState(false);
  const device = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';
  const options = React.useMemo(()=>getOptions(config.platforms, device),[config.platforms,device]);
  const boardPosts=options.board?visiblePosts:[];
  const viewMode=allowedView(requestedView,options,'list');
  const update=updateStatus(options,device,nativeApplicationVersion);
  const mode=entryMode(options,!!currentUser,config.editable);
  const paused=options.readOnly||options.maintenance;
  const policyRef=useRef(options);
  policyRef.current=options;
  const adminSettings = React.useMemo(() => ({
    ...localSettings, ...config.settings, customBanners:config.library.images, ...(config.platforms ? {
      adsEnabled:options.adsEnabled, autoExpireEnabled:options.autoExpireEnabled,
      accountsEnabled:options.accountsEnabled || config.editable,
      bannerEnabled:options.bannerEnabled,bannerText:options.bannerText,
    } : {}),
  }), [localSettings, config.library.images, config.settings, config.platforms, config.editable, options]);
  const ads = React.useMemo(()=>({
    images:adminSettings.customBanners,
    enabled:(slot:BannerSlotId)=>canAdvertise(slot,adminSettings,config.calendar,nowTimestamp)
  }),[adminSettings,config.calendar,nowTimestamp]);
  const adBreak=useAdBreak(config.settings,ads.enabled('list'),currentUser?.id);
  const fromList=useRef<PostItem|null>(null);
  const [closedGreeting,closeGreeting]=useState('');
  const [closedNotice, dismissNotice] = useState('');
  const noticeKey = JSON.stringify([adminSettings.bannerText,options.start,options.end,options.tone,options.beta,options.bannerColor,options.persistent,adminSettings.bannerEnabled]);
  const settingsRef = useRef(config.settings);
  settingsRef.current = config.settings;
  const savedRef=useRef(savedItemIds);
  savedRef.current=savedItemIds;
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const isChatModalVisibleRef = useRef(isChatModalVisible);
  isChatModalVisibleRef.current = isChatModalVisible;

  const openChatConversation = useCallback((conversationId: string) => {
    if(!policyRef.current.chat)return;
    setChatItem(null);
    setChatConversationId(conversationId);
    setDetailItem(null);
    setIsChatModalVisible(true);
  }, []);

  const checkAuthAfterSplash = async () => {
    setShowWelcome(false);
    try {
      if (!policyRef.current.login || !policyRef.current.accountsEnabled || policyRef.current.maintenance || !policyRef.current.guests) return;
      const profile = await AuthService.getUserProfile();
      const isGuest = await AuthService.isGuestMode();
      if (!profile && !isGuest && policyRef.current.login && policyRef.current.guests && !policyRef.current.maintenance) {
        setIsLoginModalVisible(true);
      }
    } catch {
      // Ignore
    }
  };

  const { width: windowWidth, fontScale } = useWindowDimensions();
  const showAccountLabel = windowWidth >= 306 + (config.editable ? 44 : 0) + 84 * fontScale;
  const isDesktopWeb = Platform.OS === 'web' && windowWidth >= 800;
  const showNotice = (options.persistent || closedNotice !== noticeKey) && (config.platforms ? activeNotice(options,nowTimestamp) : !(Platform.OS==='web' && windowWidth >= 800) && adminSettings.bannerEnabled);

  // Okresowy znacznik czasu do czystego sprawdzania wygaśnięcia wystawek
  useEffect(() => {
    const interval = setInterval(() => {
      setNowTimestamp(Date.now());
    }, 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // Modals state
  const [isAddModalVisible, setIsAddModalVisible] = useState(false);
  const [isAddBoardModalVisible, setIsAddBoardModalVisible] = useState(false);
  const [detailItem, setDetailItem] = useState<PostItem | null>(null);

  // Ekran powitalny: 5 sekund z możliwością wcześniejszego zamknięcia
  useEffect(() => {
    if (!showWelcome || detailItem) return;
    const timer = setTimeout(() => {
      checkAuthAfterSplash();
    }, 5000);
    return () => clearTimeout(timer);
  }, [showWelcome, detailItem]);

  const openFromList=(item:PostItem)=>{fromList.current=item;setDetailItem(item)};
  const leaveDetail=()=>{
    const returning=detailItem && fromList.current===detailItem;
    fromList.current=null;
    setDetailItem(null);
    if(returning)void adBreak.request();
  };
  const [selectedMapItem, setSelectedMapItem] = useState<PostItem | null>(null);
  const itemsRef = useRef<PostItem[]>(items);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const flushing = useRef<Promise<void> | null>(null);
  const flushPendingSyncQueue = useCallback(async () => {
    if(policyRef.current.readOnly||policyRef.current.maintenance)return;
    if (!isSupabaseConfigured) return;
    if (flushing.current) return flushing.current;
    const run = async () => {
      const queue = await StorageCache.getPendingSyncQueue();
      const batch = queue.filter(action => !action.failed).slice(0, 20);
      if (!batch.length) return;
      const voterKey = await StorageCache.getVoterKey();
      for (const action of batch) {
        const res = action.kind === 'insert_item' ? await insertItemToCloud(action.payload)
          : action.kind === 'insert_board_post' ? await BoardRepository.insert(action.payload)
          : action.kind === 'vote_still_there' ? await voteStillThereInCloud(action.itemId, voterKey)
          : action.kind === 'vote_taken' ? await voteTakenInCloud(action.itemId, voterKey)
          : await BoardRepository.toggleLike(action.postId, voterKey);
        if (!res.ok && res.error.code === 'NETWORK') break;
        await StorageCache.finishSyncAction(action.id, res.ok);
        if (!res.ok) Alert.alert('Nie udało się zsynchronizować', 'Odrzucony wpis pozostaje na urządzeniu. Sprawdź dane i uprawnienia.');
      }
    };
    flushing.current = run().finally(() => { flushing.current = null; });
    return flushing.current;
  }, []);

  const refreshVersion = useRef(0);
  const applyListingPage = useCallback(async (page: PostItem[], version: number) => {
    const queue = await StorageCache.getPendingSyncQueue();
    if (version !== refreshVersion.current) return;
    const pending = queue.flatMap(action => action.kind === 'insert_item' && !action.failed ? [action.payload] : []);
    const next = mergeListingPage(page, pending);
    // An absent ID on a full page may be outside the 100-row window.
    const current = (prev: PostItem | null) =>
      prev && (next.find(item => item.id === prev.id) ?? (page.length >= 100 ? prev : null));
    setDetailItem(current);
    setSelectedMapItem(current);
    setItems(next);
    await StorageCache.saveCachedItems(next);
  }, []);

  const syncFromCloud = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setCloudLoadError(null);
      return;
    }

    try {
      await flushPendingSyncQueue();
    } catch {
      setCloudLoadError('Nie udało się odczytać lub zapisać kolejki synchronizacji.');
      return;
    }

    const version = ++refreshVersion.current;
    const [itemsRes, boardRes] = await Promise.all([
      fetchItemsFromCloud(),
      BoardRepository.fetchAll(),
    ]);

    if (itemsRes.ok) {
      setCloudLoadError(null);
      await applyListingPage(itemsRes.data, version);
    } else if (itemsRes.error.code === 'NETWORK') {
      setCloudLoadError(itemsRes.error.message);
    }

    if (boardRes.ok && version === refreshVersion.current) {
      setBoardPosts(prev => {
        const cached = new Map(prev.map(post => [post.id, post]));
        const next = boardRes.data.map(post => mergeBoardDeadline(post, cached.get(post.id)));
        StorageCache.saveCachedBoardPosts(next);
        return next;
      });
    }
  }, [applyListingPage, flushPendingSyncQueue]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const retry = async () => {
      if (flushing.current || AppState.currentState === 'background') return;
      try {
        const queue = await StorageCache.getPendingSyncQueue();
        if (queue.some(action => !action.failed)) await syncFromCloud();
      } catch {
        setCloudLoadError('Synchronizacja oczekuje na ponowienie.');
      }
    };
    const timer = setInterval(retry, 60_000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && !flushing.current) void syncFromCloud();
    });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [syncFromCloud]);

  const handleRefreshCloud = useCallback(async () => {
    setIsCloudRefreshing(true);
    try {
      await syncFromCloud();
    } finally {
      setIsCloudRefreshing(false);
    }
  }, [syncFromCloud]);

  const handleOpenItemById = useCallback((itemId: string) => {
    const found = itemsRef.current.find((it) => it.id === itemId);
    if (found) {
      setDetailItem(found);
      setViewMode('list');
    } else {
      setPendingDeepLinkItemId(itemId);
    }
  }, []);

  const openSharedListing = useCallback((itemId: string) => {
    setShowWelcome(false);
    setPendingDeepLinkItemId(itemId);
  }, []);
  useDeepLinks(openSharedListing);

  const pendingChanges = useRef(new Set<string>());

  const applyServerItem = useCallback((item: PostItem) => {
    refreshVersion.current += 1;
    const replace = (old: PostItem) => old.id === item.id ? item : old;
    setItems((prev) => {
      const next = prev.map(replace);
      StorageCache.saveCachedItems(next);
      return next;
    });
    setDetailItem((prev) => prev && replace(prev));
    setSelectedMapItem((prev) => prev && replace(prev));
  }, []);

  const changeDeadline = useCallback(async (item: PostItem, action: Renewal) => {
    if(policyRef.current.readOnly||policyRef.current.maintenance){Alert.alert('Zmiany są wstrzymane');return false;}
    if (pendingChanges.current.has(item.id)) return false;
    pendingChanges.current.add(item.id);
    try {
      const result = await renewListing(item, action, adminSettings);
      if (result.ok) {
        applyServerItem(result.data);
        return true;
      }
      const fresh = await fetchSingleItemFromCloud(item.id);
      if (fresh.ok && fresh.data) applyServerItem(fresh.data);
      return false;
    } catch {
      return false;
    } finally {
      pendingChanges.current.delete(item.id);
    }
  }, [adminSettings, applyServerItem]);

  const handleExtendOddam = useCallback(async (itemId: string, reminderExpiry?: string) => {
    const item = itemsRef.current.find((it) => it.id === itemId);
    if (!item || item.type !== 'oddam' || item.status === 'taken' || item.status === 'archived' ||
        (reminderExpiry && reminderExpiry !== item.expiresAt)) {
      Alert.alert('Ogłoszenie się zmieniło', 'Otwórz aktualne ogłoszenie i sprawdź jego termin.');
      return;
    }
    const action = renewalFor(item, Date.now(), adminSettings);
    const issue=renewalProblem(action,item.extensionCount??0,listingExpiryMs(item,adminSettings.autoExpireHours,adminSettings.autoExpireOddamDays),Date.now(),adminSettings);
    if(issue){if(Platform.OS==='web')window.alert(issue);else Alert.alert('Termin ogłoszenia',issue);return;}
    if (reminderExpiry && action !== 'extend') {
      Alert.alert('Ogłoszenie wygasło', 'Otwórz szczegóły, aby zdecydować o przywróceniu.');
      return;
    }
    if (pendingChanges.current.has(itemId)) return;
    setExtendingItemId(itemId);
    try {
      if (await changeDeadline(item, action)) {
        Alert.alert(action === 'extend' ? `Przedłużono o ${adminSettings.extensionHours} godz.` : 'Przywrócono ogłoszenie');
      } else {
        Alert.alert('Nie potwierdzono zmiany', 'Sprawdź połączenie i aktualny termin ogłoszenia.');
      }
    } finally {
      setExtendingItemId(null);
    }
  }, [adminSettings, changeDeadline]);

  // Rejestracja powiadomień Push + obsługa kliknięcia powiadomienia
  useEffect(() => {
    StorageCache.getNotifications().then(setNotificationsLog).catch(() => {});
  }, []);

  useEffect(() => {
    const anyAlertsEnabled =
      neighborhoodSettings.alertsEnabled ||
      neighborhoodSettings.chatAlertsEnabled !== false ||
      neighborhoodSettings.expiryAlertsEnabled !== false;
    if (anyAlertsEnabled) {
      registerForPushNotificationsAsync().catch(() => {});
    }
  }, [
    neighborhoodSettings.alertsEnabled,
    neighborhoodSettings.chatAlertsEnabled,
    neighborhoodSettings.expiryAlertsEnabled,
  ]);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as
        | { kind?: string; itemId?: string; extensionHours?: number; expiresAt?: string; conversationId?: string; recipientId?: string }
        | undefined;
      if (data?.kind === 'chat_message') {
        if (typeof data.conversationId === 'string' && data.recipientId === currentUserRef.current?.id) {
          openChatConversation(data.conversationId);
        }
        return;
      }
      const itemId = typeof data?.itemId === 'string' ? data.itemId : null;
      if (!itemId) return;

      if (response.actionIdentifier === ACTION_EXTEND_LISTING && data?.extensionHours === adminSettings.extensionHours && typeof data?.expiresAt === 'string') {
        void handleExtendOddam(itemId, data.expiresAt);
        return;
      }

      handleOpenItemById(itemId);
    });

    return () => {
      subscription.remove();
    };
  }, [adminSettings.extensionHours, handleExtendOddam, handleOpenItemById, openChatConversation]);

  const historyKey='radar-hits:'+process.env.EXPO_PUBLIC_SUPABASE_URL+':'+(currentUser?.id??'guest');
  const [historyVersion,bumpHistory]=useState(0);
  useEffect(()=>{
    if(config.settings.radarHistory===0)void AsyncStorage.removeItem(historyKey).catch(()=>{});
  },[historyKey,config.settings.radarHistory]);
  const adminRef=useRef(adminSettings);
  adminRef.current=adminSettings;
  const radar=React.useMemo(()=>radarBatch(async events=>{
    const prefs=neighborhoodSettingsRef.current;
    const cfg=settingsRef.current;
    const audience=currentUserRef.current?.id??'guest';
    const now=Date.now();
    const matches=events.flatMap<{item:PostItem;changed:boolean;distance:number;live?:boolean;names?:string[]}>(event=>{
      if(event.audience!==audience)return [];
      if(!eventEnabled(event,prefs,cfg,savedRef.current))return [];
      const {item,changed}=event;
      if(item.userId&&item.userId===currentUserRef.current?.id)return [];
      if(changed)return [{item,changed,distance:0}];
      if(!isListingActive(item,now,adminRef.current)||availability(item,cfg,now).hidden||
        adminRef.current.blockedAuthors.some(a=>a.toLowerCase()===item.authorName?.toLowerCase()))return [];
      if(event.live && (!availability(item,cfg,now).confirmed || item.takenVotes>0))return [];
      const result=matchesRadarCriteria(item,prefs,userLocationRef.current,cfg,now);
      return result.matches&&result.distanceKm!==null?[{item,changed,distance:result.distanceKm,live:event.live,names:result.names}]:[];
    });
    if(!matches.length)return;
    if(cfg.radarHistory){
      const key='radar-hits:'+process.env.EXPO_PUBLIC_SUPABASE_URL+':'+audience;
      const fresh:RadarHit[]=matches.filter(m=>!m.changed).reverse().map(m=>({
        id:m.item.id, at:now, names:m.names??['Mój radar'], live:!!m.live
      }));
      if(fresh.length)try{
        const prev=JSON.parse(await AsyncStorage.getItem(key)??'[]');
        await AsyncStorage.setItem(key,JSON.stringify(mergeHits(Array.isArray(prev)?prev:[],fresh,cfg.radarHistory)));
        bumpHistory(v=>v+1);
      }catch{ /* Alerts still work when local storage is unavailable. */ }
    }
    if(audience!==(currentUserRef.current?.id??'guest'))return;
    const key='radar-budget:'+process.env.EXPO_PUBLIC_SUPABASE_URL+':'+(currentUserRef.current?.id??'guest');
    const sent=JSON.parse(await AsyncStorage.getItem(key)??'[]');
    const next=radarBudget(sent,cfg,new Date());
    if(!next)return;
    await AsyncStorage.setItem(key,JSON.stringify(next));
    const {item,changed,distance,live}=matches[matches.length-1];
    await notifyNewRadarItem(item,distance,changed,matches.length,live,audience);
    setNotificationsLog(await StorageCache.getNotifications());
  }),[]);
  useEffect(()=>()=>radar.stop(),[radar]);

  const chatUserId = options.chat && adminSettings.accountsEnabled ? currentUser?.id : undefined;
  const { counts, refresh: refreshInbox } = useInboxCounts(currentUser?.id, notificationsVisible);
  const unreadMessages = chatUserId ? counts?.messages ?? 0 : 0;
  useEffect(() => {
    if (!notificationsVisible || !notificationsLog.some(n => !n.read && n.kind === 'radar_item' &&
      (!n.recipientId || n.recipientId === (currentUser?.id ?? 'guest')))) return;
    void StorageCache.markRadarRead(currentUser?.id).then(setNotificationsLog);
  }, [notificationsVisible, notificationsLog, currentUser?.id]);

  const openInboxFromPush = useRef(Platform.OS==='web' && typeof window!=='undefined' &&
    new URLSearchParams(window.location.search).get('chat')==='1');
  useEffect(()=>{
    if(!isDesktopWeb && openInboxFromPush.current && chatUserId){
      openInboxFromPush.current=false;
      setIsChatModalVisible(true);
    }
  },[chatUserId,isDesktopWeb]);

  const pushAccount = cloudRadar.current;
  const chatPushEnabled = options.chat && adminSettings.accountsEnabled && pushAccount?.area.chatAlertsEnabled !== false;
  useEffect(()=>{
    if(!pushAccount || pushAccount.rev<0)return;
    const refresh=()=>void syncChatPush(pushAccount.id,pushAccount.key,chatPushEnabled)
      .catch(()=>console.warn('Nie udało się zsynchronizować powiadomień czatu'));
    refresh();
    const listener=AppState.addEventListener('change',state=>{if(state==='active')refresh()});
    return ()=>listener.remove();
  },[pushAccount,chatPushEnabled]);

  useEffect(() => {
    if (!chatUserId) return;
    return ChatRepository.subscribe({ recipientId: chatUserId }, async (conversationId) => {
      void refreshInbox();
      if (currentUserRef.current?.id !== chatUserId || isChatModalVisibleRef.current ||
        neighborhoodSettingsRef.current.chatAlertsEnabled === false) return;
      await notifyNewChatMessage(conversationId, chatUserId, hasChatPush(chatUserId));
      setNotificationsLog(await StorageCache.getNotifications());
    });
  }, [chatUserId, refreshInbox]);

  // Harmonogram przypomnień o wygasających ogłoszeniach „Oddam” użytkownika
  useEffect(() => {
    const expiryEnabled = neighborhoodSettings.expiryAlertsEnabled !== false;
    let cancelled = false;

    async function syncExpiryReminders() {
      for (const item of items) {
        if (cancelled) break;
        if (item.type !== 'oddam' || item.status !== 'active' || !item.expiresAt) continue;

        const isUserOwned = Boolean(
          (currentUser && (item.userId === currentUser.id)) ||
            (await StorageCache.getGuestItemToken(item.id))
        );
        if (!isUserOwned) continue;

        if (expiryEnabled) {
          await scheduleOddamExpiryReminder(item, true, adminSettings);
        } else {
          await cancelOddamExpiryReminder(item.id);
        }
      }
    }

    syncExpiryReminders().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [items, currentUser, neighborhoodSettings.expiryAlertsEnabled, adminSettings]);

  // Dynamiczne metatagi na Web (SEO / Social / Tytuł karty) - AUDIT-P2-04
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    if (detailItem) {
      const pageTitle = `${detailItem.title} – ${
        detailItem.type === 'wystawka' ? 'Wystawka uliczna' : 'Oddam za darmo'
      } | Wystawka Zero-Waste`;
      document.title = pageTitle;

      const setMetaTag = (property: string, content: string) => {
        let el = document.querySelector(`meta[property="${property}"]`);
        if (!el) {
          el = document.createElement('meta');
          el.setAttribute('property', property);
          document.head.appendChild(el);
        }
        el.setAttribute('content', content);
      };

      setMetaTag('og:title', pageTitle);
      setMetaTag(
        'og:description',
        detailItem.description ||
          `Zobacz szczegóły i lokalizację: ${detailItem.title} (${detailItem.location.address || 'Polska'}). Ratuj rzeczy przed wyrzuceniem!`
      );
      if (detailItem.photos && detailItem.photos.length > 0) {
        setMetaTag('og:image', detailItem.photos[0]);
      }
    } else {
      document.title = 'Wystawka Zero-Waste – Darmowe rzeczy i wystawki w Twojej okolicy';
    }
  }, [detailItem]);

  const handleHardwareBack = useCallback((): boolean => {
    if (showWelcome) {
      setShowWelcome(false);
      return true;
    }
    if (isAdminModalVisible) {
      setIsAdminModalVisible(false);
      return true;
    }
    if (isChatModalVisible) {
      setIsChatModalVisible(false);
      return true;
    }
    if (isLoginModalVisible) {
      setIsLoginModalVisible(false);
      return true;
    }
    if (isCityModalVisible) {
      setIsCityModalVisible(false);
      return true;
    }
    if (isNeighborhoodModalVisible) {
      setIsNeighborhoodModalVisible(false);
      return true;
    }
    if (isAddModalVisible) {
      setIsAddModalVisible(false);
      return true;
    }
    if (isAddBoardModalVisible) {
      setIsAddBoardModalVisible(false);
      return true;
    }
    if (detailItem) {
      setDetailItem(null);
      return true;
    }
    if (viewMode !== 'home') {
      setViewMode('home');
      return true;
    }
    return false;
  }, [
    showWelcome,
    isAdminModalVisible,
    isChatModalVisible,
    isLoginModalVisible,
    isCityModalVisible,
    isNeighborhoodModalVisible,
    isAddModalVisible,
    isAddBoardModalVisible,
    detailItem,
    viewMode,
  ]);

  useAndroidBackHandler(handleHardwareBack);

  // Request GPS, load offline cache and fetch cloud data on startup
  useEffect(() => {
    let isMounted = true;

    (async () => {
      // 0. Ładowanie pamięci podręcznej (Offline Cache + migracja schematu)
      try {
        await StorageCache.ensureSchemaVersion();

        const [
          cached,
          cachedBoard,
          cachedSaved,
          cachedSavedBoard,
          cachedLikedBoard,
        ] = await Promise.all([
          StorageCache.getCachedItems(),
          StorageCache.getCachedBoardPosts(),
          StorageCache.getSavedIds(),
          StorageCache.getSavedBoardPostIds(),
          StorageCache.getLikedBoardPostIds(),
        ]);

        void recordWebView();

        const [
          nSettings,
          savedCity,
          stats,
          activeStreak,
          aSettings,
          tutorialDone,
        ] = await Promise.all([
          StorageCache.getNeighborhoodSettings(),
          StorageCache.getSelectedCity(),
          StorageCache.getEcoStats(),
          StorageCache.recordDailyActivity(),
          StorageCache.getAdminSettings(),
          StorageCache.isTutorialCompleted(),
        ]);

        if (!isMounted) return;

        // Wczytanie z pamięci podręcznej z odfiltrowaniem dawnych ogłoszeń przykładowych
        const realCachedItems = (cached || []).filter((it) => !SAMPLE_ITEM_IDS.has(it.id));
        setItems(realCachedItems);
        StorageCache.saveCachedItems(realCachedItems);

        const realCachedBoard = (cachedBoard || []).filter((p) => !SAMPLE_BOARD_IDS.has(p.id));
        setBoardPosts(realCachedBoard);
        StorageCache.saveCachedBoardPosts(realCachedBoard);

        const cleanSavedItems = (cachedSaved || []).filter((id) => !SAMPLE_ITEM_IDS.has(id));
        setSavedItemIds(cleanSavedItems);
        StorageCache.saveSavedIds(cleanSavedItems);

        const cleanSavedBoard = (cachedSavedBoard || []).filter((id) => !SAMPLE_BOARD_IDS.has(id));
        setSavedBoardPostIds(cleanSavedBoard);
        StorageCache.saveSavedBoardPostIds(cleanSavedBoard);

        if (cachedLikedBoard.length > 0) {
          const cleanLikedBoard = cachedLikedBoard.filter((id) => !SAMPLE_BOARD_IDS.has(id));
          setLikedBoardPostIds(cleanLikedBoard);
          StorageCache.saveLikedBoardPostIds(cleanLikedBoard);
        }

        saveArea(nSettings);
        if (savedCity) setSelectedCity(savedCity);
        setEcoStats(stats);
        setStreakDays(activeStreak);
        setAdminSettings(aSettings);

        {
          const profile = await AuthService.getUserProfile();
          if (isMounted && profile) {
            setCurrentUser(profile);
          }
        }
        if (!tutorialDone && isMounted) {
          setTutorialStepIndex(0);
        }
      } catch {
        // Pomijamy błąd cache
      }

      // 1. Pobieranie GPS
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          const nextGps = {
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
          };
          if (!isMounted) return;
          setGpsCoords(nextGps);
          if (Platform.OS !== 'web') {
            try {
              const reverse = await Location.reverseGeocodeAsync(nextGps);
              if (reverse.length > 0 && isMounted) {
                const detectedCity = reverse[0].city || reverse[0].subregion || null;
                if (detectedCity) setGpsCityName(detectedCity);
              }
            } catch {
              // Ignorujemy błąd reverse geocodingu
            }
          }
        }
      } catch {
        if (isMounted) {
          setGpsCoords({ latitude: 51.2465, longitude: 22.5684 });
        }
      }

      // 2. Pobieranie świeżych ogłoszeń i tablicy z chmury Supabase
      if (isMounted) {
        await syncFromCloud();
      }
    })();

    // 3. Nasłuchiwanie przyrostowe (Realtime) dla ogłoszeń i tablicy
    if (supabase) {
      const channel = supabase
        .channel('public:smieciarka-feed')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'items' },
          (payload) => {
            refreshVersion.current += 1;
            if (payload.eventType === 'INSERT' && payload.new) {
              const inserted = mapCloudRowToPostItem(payload.new as CloudItemRow);
              radar.push({item:inserted,changed:false,audience:currentUserRef.current?.id??'guest'},!!settingsRef.current.radarGroup);
              setItems((prev) => {
                if (prev.some((it) => it.id === inserted.id)) return prev;
                const next = [inserted, ...prev];
                StorageCache.saveCachedItems(next);
                return next;
              });
            } else if (payload.eventType === 'UPDATE' && payload.new) {
              const updatedItem = mapCloudRowToPostItem(payload.new as CloudItemRow);
              const previous=itemsRef.current.find(x=>x.id===updatedItem.id);
              if(previous&&previous.status!==updatedItem.status)radar.push({item:updatedItem,changed:true,audience:currentUserRef.current?.id??'guest'},!!settingsRef.current.radarGroup);
              else if(previous && updatedItem.confirmedAt && previous.confirmedAt!==updatedItem.confirmedAt)
                radar.push({item:updatedItem,changed:false,live:true,audience:currentUserRef.current?.id??'guest'},!!settingsRef.current.radarGroup);
              applyServerItem(updatedItem);
            } else if (payload.eventType === 'DELETE' && payload.old) {
              const deletedId = (payload.old as { id?: string }).id;
              if (!deletedId) return;
              setItems((prev) => {
                const next = prev.filter((it) => it.id !== deletedId);
                StorageCache.saveCachedItems(next);
                return next;
              });
              setDetailItem((prev) => (prev?.id === deletedId ? null : prev));
              setSelectedMapItem((prev) => (prev?.id === deletedId ? null : prev));
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'board_posts' },
          (payload) => {
            if (payload.eventType === 'INSERT' && payload.new) {
              const insertedPost = mapCloudRowToBoardPost(payload.new as CloudBoardRow);
              setBoardPosts((prev) => {
                if (prev.some((p) => p.id === insertedPost.id)) return prev;
                const next = [insertedPost, ...prev];
                StorageCache.saveCachedBoardPosts(next);
                return next;
              });
            } else if (payload.eventType === 'UPDATE' && payload.new) {
              const updatedPost = mapCloudRowToBoardPost(payload.new as CloudBoardRow);
              setBoardPosts((prev) => {
                const next = prev.map((p) => (p.id === updatedPost.id ? mergeBoardDeadline(updatedPost, p) : p));
                StorageCache.saveCachedBoardPosts(next);
                return next;
              });
            } else if (payload.eventType === 'DELETE' && payload.old) {
              const deletedId = (payload.old as { id?: string }).id;
              if (!deletedId) return;
              setBoardPosts((prev) => {
                const next = prev.filter((p) => p.id !== deletedId);
                StorageCache.saveCachedBoardPosts(next);
                return next;
              });
            }
          }
        )
        .subscribe();

      return () => {
        isMounted = false;
        if (supabase) {
          supabase.removeChannel(channel);
        }
      };
    }

    return () => {
      isMounted = false;
    };
  }, [applyServerItem, syncFromCloud, radar]);

  // 4. Śledzenie rzeczywistej liczby aktywnych użytkowników online przez Supabase Presence
  useEffect(() => {
    let unsub: (() => void) | null = null;
    let isMounted = true;

    const setupPresence = async () => {
      try {
        const voterKey = await StorageCache.getVoterKey();
        const clientKey = currentUser?.id ? `user_${currentUser.id}` : `anon_${voterKey}`;
        if (!isMounted) return;

        unsub = subscribeToOnlinePresence((count) => {
          if (isMounted) {
            setRealOnlineCount(count);
          }
        }, clientKey);
      } catch {
        if (isMounted) setRealOnlineCount(null);
      }
    };

    setupPresence();

    const appStateSub = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        if (unsub) {
          unsub();
          unsub = null;
        }
        setupPresence();
      }
    });

    return () => {
      isMounted = false;
      appStateSub.remove();
      if (unsub) {
        unsub();
      }
    };
  }, [currentUser?.id]);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;
    const refresh = async () => {
      const { data, error } = await client.rpc('get_registered_account_count');
      if (active && !error && typeof data === 'number') setRegisteredCount(data);
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 60_000);
    return () => { active = false; clearInterval(timer); };
  }, [currentUser?.id]);

  const openAccount = () => {
    if(!adminSettings.accountsEnabled){Alert.alert('Opcje konta są wyłączone');return;}
    if (currentUser) router.push('/konto/home');
    else setIsLoginModalVisible(true);
  };

  const autoExpireHours = adminSettings.autoExpireHours ?? WYSTAWKA_HOURS;
  const autoExpireOddamDays = adminSettings.autoExpireOddamDays ?? ODDAM_DAYS;
  const isItemActive = (item: PostItem) => isListingActive(item, nowTimestamp, adminSettings);

  const isAuthorBlocked = (authorName?: string): boolean => {
    if (!authorName) return false;
    const lower = authorName.trim().toLowerCase();
    return adminSettings.blockedAuthors.some((a) => a.toLowerCase() === lower);
  };

  const isItemVisible = (item: PostItem): boolean =>
    isItemActive(item) && !isAuthorBlocked(item.authorName) && !availability(item,config.settings,nowTimestamp).hidden;

  const canOpenListing = (item: PostItem) =>
    isItemVisible(item) && (!item.userId || !hidden.has(item.userId));

  const openFetchedListing = React.useEffectEvent((item: PostItem | null, failed: boolean) => {
    setPendingDeepLinkItemId(null);
    if (!item || !canOpenListing(item)) {
      const message = failed
        ? 'Nie udało się pobrać ogłoszenia. Sprawdź połączenie i spróbuj ponownie.'
        : 'To ogłoszenie nie jest już dostępne.';
      if (Platform.OS === 'web') window.alert(message);
      else Alert.alert('Wystawka', message);
      return;
    }
    setItems(prev => prev.some(it => it.id === item.id)
      ? prev.map(it => it.id === item.id ? item : it)
      : [item, ...prev]);
    setDetailItem(item);
    setViewMode('list');
  });

  // A shared link can be opened before the local cache or the first page is ready.
  useEffect(() => {
    if (!pendingDeepLinkItemId) return;
    let active = true;
    void fetchSingleItemFromCloud(pendingDeepLinkItemId).then(result => {
      if (!active) return;
      const item = result.ok && result.data?.id === pendingDeepLinkItemId ? result.data : null;
      openFetchedListing(item, !result.ok);
    }).catch(() => {
      if (active) openFetchedListing(null, true);
    });
    return () => { active = false; };
  }, [pendingDeepLinkItemId]);

  const visibleItems = items.filter(isItemVisible);
  // Start the list at "Wszystkie km". The map retains its configured initial radius.
  const maxDistanceKm = chosenDistance ?? (viewMode === 'map' ? config.settings.searchKm : 0);
  const { tabs, outside } = mobileListingTabs(visibleItems, {
    query: searchQuery,
    coords: userCoords,
    maxDistanceKm,
  });
  const filteredItems = tabs[filterType];
  const outsideCount = outside[filterType];
  const hasQuery = searchQuery.trim().length > 0;

  // Sort list view items by distance or date
  const sortedItems = [...filteredItems].sort((a, b) => {
    if (sortMode === 'nearest' && userCoords) {
      const distA = calculateDistance(userCoords.latitude, userCoords.longitude, a.location.latitude, a.location.longitude).value;
      const distB = calculateDistance(userCoords.latitude, userCoords.longitude, b.location.latitude, b.location.longitude).value;
      return distA - distB;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const itemsInRadiusCount = visibleItems.filter((item) => {
    if (!userCoords) return true;
    const dist = calculateDistance(
      userCoords.latitude,
      userCoords.longitude,
      item.location.latitude,
      item.location.longitude
    ).value;
    return isDistanceInNeighborhood(dist, neighborhoodSettings);
  }).length;

  const dashboardItems = [...visibleItems]
    .sort((a, b) => {
      if (!userCoords) return 0;
      const distA = calculateDistance(
        userCoords.latitude,
        userCoords.longitude,
        a.location.latitude,
        a.location.longitude
      ).value;
      const distB = calculateDistance(
        userCoords.latitude,
        userCoords.longitude,
        b.location.latitude,
        b.location.longitude
      ).value;
      return distA - distB;
    });

  const refreshGpsLocation = async (showPermissionAlerts: boolean) => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        if (showPermissionAlerts) {
          Alert.alert('Brak uprawnień GPS', 'Włącz dostęp do lokalizacji w ustawieniach telefonu.');
        }
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const nextGps = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
      setGpsCoords(nextGps);
      if (Platform.OS !== 'web') {
        try {
          const reverse = await Location.reverseGeocodeAsync(nextGps);
          if (reverse.length > 0) {
            const detectedCity = reverse[0].city || reverse[0].subregion || null;
            if (detectedCity) setGpsCityName(detectedCity);
          }
        } catch {
          // Ignorujemy błąd reverse geocodingu
        }
      }
    } catch {
      if (showPermissionAlerts) {
        Alert.alert('Błąd lokalizacji', 'Nie udało się ustalić pozycji GPS. Upewnij się, że usługa lokalizacji jest włączona w telefonie.');
      }
    }
  };

  const handleSelectCity = (city: CityOption | null) => {
    setSelectedCity(city);
    setSelectedMapItem(null);
    StorageCache.saveSelectedCity(city);
    if (!city) {
      refreshGpsLocation(false);
    }
  };

  // Handlers
  const handleAddItem = async (newItem: PostItem): Promise<boolean|'review'> => {
    const reason = publicationError(options,newItem.type,!currentUser);
    if(reason){Alert.alert('Publikacja wstrzymana',reason); return false;}
    newItem = {...newItem,authorName: currentUser ? publicName || 'Sąsiad' : 'Gość'};
    if (!currentUser) {
      const owned = await StorageCache.getGuestItemTokens();
      const mine = allItems.filter(it => !it.userId && (owned[it.id] || it.editToken));
      const last=Math.max(0,...mine.map(it=>Date.parse(it.createdAt)||0),Number(await AsyncStorage.getItem('lastGuestPost:'+process.env.EXPO_PUBLIC_SUPABASE_URL))||0);
      if(Date.now()-last<config.settings.postGapSeconds*1000){Alert.alert('Odczekaj przed publikacją','Odstęp między ogłoszeniami: '+config.settings.postGapSeconds+' s.');return false;}
      if (guestLimitReached(mine, Date.now(), config.settings)) {
        Alert.alert('Limit ogłoszeń gościa', 'Osiągnięto dzienny limit publikacji lub aktywnych ofert.');
        return false;
      }
    }
    let itemToSave = newItem;
    if (isSupabaseConfigured) {
      const res = await insertItemToCloud(newItem);
      if (!res.ok) {
        if (res.error.code === 'UPLOAD' || res.error.code === 'VALIDATION') {
          if (Platform.OS === 'web') window.alert(res.error.message);
          else Alert.alert('Nie można dodać ogłoszenia', res.error.message);
          return false;
        }
        if (res.error.code === 'NETWORK') {
          const queued = await StorageCache.enqueueSyncAction({
            id: `sync-item-${Date.now()}`,
            kind: 'insert_item',
            payload: newItem,
            createdAt: new Date().toISOString(),
          });
          if (!queued) {
            Alert.alert('Nie zapisano operacji', 'Kolejka jest pełna lub pamięć urządzenia jest niedostępna.');
            return false;
          }
          Alert.alert(
            'Zapisano lokalnie 📶',
            'Brak zasięgu – ogłoszenie pojawiło się na Twoim urządzeniu i wyśle się automatycznie po odzyskaniu sieci.'
          );
        }
      } else {
        if(currentUser && config.settings.firstReview){
          const visible = await fetchSingleItemFromCloud(res.data.id);
          if(!visible.ok || !visible.data) return 'review';
        }
        itemToSave = res.data;
      }
    }

    refreshVersion.current += 1;
    setItems((prev) => {
      const next = [itemToSave, ...prev];
      StorageCache.saveCachedItems(next);
      return next;
    });
    if(!currentUser)void AsyncStorage.setItem('lastGuestPost:'+process.env.EXPO_PUBLIC_SUPABASE_URL,String(Date.now())).catch(()=>{});
    setSelectedMapItem(itemToSave);
    setDetailItem(itemToSave);
    StorageCache.recordPostCreated()
      .then((s) => setEcoStats(s))
      .catch(() => {});
    return true;
  };

  const handleVote = async (itemId: string, kind: 'vote_taken' | 'vote_still_there') => {
    const notify=(title:string,body='')=>{if(Platform.OS==='web')window.alert([title,body].filter(Boolean).join('\n'));else Alert.alert(title,body)};
    if(!currentUser&&!config.settings.guestVotes){notify('Zaloguj się, aby zagłosować.');return;}
    if(paused){notify('Tylko do odczytu','Głosowanie jest wstrzymane.');return;}
    if (pendingChanges.current.has(itemId)) return;
    pendingChanges.current.add(itemId);
    try {
      const voterKey = await StorageCache.getVoterKey();
      let distance:number|undefined;
      const target=itemsRef.current.find(x=>x.id===itemId);
      if(kind==='vote_still_there'&&target?.type==='wystawka'){
        const {status}=await Location.requestForegroundPermissionsAsync();
        if(status!=='granted'){notify('Włącz lokalizację, aby potwierdzić obecność przedmiotu.');return;}
        const fix=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});
        distance=distanceInMeters(fix.coords,target.location);
        if(!Number.isFinite(distance)||distance>config.settings.confirmMeters){notify('Podejdź bliżej przedmiotu','Potwierdzenie jest możliwe w promieniu '+config.settings.confirmMeters+' m.');return;}
      }
      const result=kind==='vote_taken'?await voteTakenInCloud(itemId,voterKey):await voteStillThereInCloud(itemId,voterKey,distance);
      if (!result.ok) {
        if (result.error.code === 'NETWORK' && kind==='vote_taken') {
          const queued = await StorageCache.enqueueSyncAction({
            id: `sync-${kind}-${Date.now()}`, kind, itemId, createdAt: new Date().toISOString(),
          });
          if (!queued) {
            notify('Nie zapisano operacji', 'Kolejka jest pełna lub pamięć urządzenia jest niedostępna.');
            return;
          }
          notify('Głos oczekuje na synchronizację', 'Status zmieni się po potwierdzeniu przez serwer.');
        } else {
          notify('Nie potwierdzono głosu', result.error.message);
        }
        return;
      }

      const response = await fetchSingleItemFromCloud(itemId);
      if (!response.ok || !response.data) {
        notify('Głos przyjęty', 'Nie udało się odświeżyć statusu. Odśwież listę.');
        return;
      }
      const updated = response.data;
      applyServerItem(updated);
      if (updated.status === 'taken') {
        notify('Ogłoszenie oznaczone jako zabrane');
      } else if (kind === 'vote_taken') {
        notify('Głos przyjęty', `Potwierdzenia zabrania: ${updated.takenVotes}/${adminSettings.voteThreshold}`);
      } else {
        notify('Potwierdzono dostępność', updated.expiresAt
          ? `Termin na serwerze: ${new Date(updated.expiresAt).toLocaleString('pl-PL')}`
          : 'Odświeżono status ogłoszenia.');
      }
    } catch {
      notify('Nie udało się potwierdzić statusu','Sprawdź połączenie i dostęp do lokalizacji.');
    } finally {
      pendingChanges.current.delete(itemId);
    }
  };

  const handleVoteStillThere = (itemId: string) => handleVote(itemId, 'vote_still_there');
  const handleVoteTaken = (itemId: string) => handleVote(itemId, 'vote_taken');

  // Handlers dla Tablicy Ogłoszeń
  const handleAddBoardPost = async (newPost: BoardPost) => {
    let queuedOffline=false;
    const reason=publicationError(options,'board',!currentUser);
    if(reason){Alert.alert('Publikacja wstrzymana',reason);return false;}
    if (isSupabaseConfigured) {
      const res = await BoardRepository.insert(newPost); queuedOffline=!res.ok;
      if (!res.ok && res.error.code !== 'NETWORK'){if(Platform.OS==='web')window.alert(res.error.message);else Alert.alert('Nie opublikowano',res.error.message);return false;}
      if (!res.ok && res.error.code === 'NETWORK') {
        const queued = await StorageCache.enqueueSyncAction({
          id: `sync-board-${Date.now()}-${Math.random()}`,
          kind: 'insert_board_post',
          payload: newPost,
          createdAt: new Date().toISOString(),
        });
        if (!queued) {
          Alert.alert('Nie zapisano operacji', 'Kolejka jest pełna lub pamięć urządzenia jest niedostępna.');
          return false;
        }
      }
    }
    setBoardPosts((prev) => {
      const next = [newPost, ...prev];
      StorageCache.saveCachedBoardPosts(next);
      return next;
    });

    return queuedOffline ? 'queued' as const : true;
  };

  const handleLikeBoardPost = async (postId: string) => {
    if(paused){Alert.alert('Tylko do odczytu','Głosowanie jest wstrzymane.');return;}
    const alreadyLiked = likedBoardPostIds.includes(postId);
    const nextLikedIds = alreadyLiked
      ? likedBoardPostIds.filter((id) => id !== postId)
      : [...likedBoardPostIds, postId];

    setLikedBoardPostIds(nextLikedIds);
    StorageCache.saveLikedBoardPostIds(nextLikedIds);

    setBoardPosts((prev) => {
      const next = prev.map((p) => {
        if (p.id !== postId) return p;
        const delta = alreadyLiked ? -1 : 1;
        return { ...p, likesCount: Math.max(0, p.likesCount + delta) };
      });
      StorageCache.saveCachedBoardPosts(next);
      return next;
    });

    if (isSupabaseConfigured) {
      const voterKey = await StorageCache.getVoterKey();
      const res = await BoardRepository.toggleLike(postId, voterKey);
      if (res.ok) {
        setBoardPosts((prev) => {
          const synced = prev.map((p) =>
            p.id === postId ? { ...p, likesCount: res.data.likesCount } : p
          );
          StorageCache.saveCachedBoardPosts(synced);
          return synced;
        });
      } else if (res.error.code === 'NETWORK') {
        const queued = await StorageCache.enqueueSyncAction({
          id: `sync-like-${Date.now()}-${Math.random()}`,
          kind: 'toggle_board_like',
          postId,
          createdAt: new Date().toISOString(),
        });
        if (!queued) {
          Alert.alert('Nie zapisano operacji', 'Kolejka jest pełna lub pamięć urządzenia jest niedostępna.');
          return;
        }
      }
    }
  };

  // Handlers dla Zapisanych (Gwiazdka)
  const handleToggleSaveItem = (itemId: string) => {
    setSavedItemIds((prev) => {
      const next = prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId];
      StorageCache.saveSavedIds(next);
      return next;
    });
  };

  const handleToggleSaveBoardPost = (postId: string) => {
    setSavedBoardPostIds((prev) => {
      const next = prev.includes(postId) ? prev.filter((id) => id !== postId) : [...prev, postId];
      StorageCache.saveSavedBoardPostIds(next);
      return next;
    });
  };

  const handleLoginProvider = async (_provider: AuthProvider, _customName?: string, _customEmail?: string) => {
    const user = await AuthService.getUserProfile();
    if (user) {
      setCurrentUser(user);
      setIsLoginModalVisible(false);
    }
  };

  const handleLoginSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    setIsLoginModalVisible(false);
  };

  const handleContinueAsGuest = async () => {
    await AuthService.continueAsGuest();
    setIsLoginModalVisible(false);
  };

  const handleSignOut = async (incomplete=false) => {
    if(currentUser)await syncChatPush(currentUser.id,'',false).catch(()=>{});
    if(currentUser)await stopPush(currentUser.id).catch(()=>{});
    await AuthService.signOut();
    setIsChatModalVisible(false);
    setChatItem(null);
    setProfileSource(null);
    setCurrentUser(null);
    Alert.alert(
      incomplete?'Sprawdź usuwanie zdjęć':'Wylogowano',
      incomplete?'Konto usunięto. Nie udało się potwierdzić usunięcia wszystkich plików z magazynu. Skontaktuj się z pomocą.':'Przełączono do trybu Gościa. Możesz przeglądać i dodawać wystawki bez konta.'
    );
  };

  const handleOpenChat = (item: PostItem | null = null, profile = false) => {
    if(!options.chat){Alert.alert('Czat jest chwilowo niedostępny');return;}
    setFromProfile(profile);
    if (!adminSettings.accountsEnabled) return;
    if (!currentUser) {
      setDetailItem(null);
      setIsLoginModalVisible(true);
      return;
    }
    if (item && !item.userId) return;
    setChatItem(item);
    setChatConversationId(null);
    setDetailItem(null);
    setIsChatModalVisible(true);
  };

  const [pushInboxKey, setPushInboxKey] = useState(0);
  const onWorkerMessage = React.useEffectEvent((data: unknown) => {
    handleWebPush(data, channel => {
      void refreshInbox();
      if (channel === 'radar') bumpHistory(version => version + 1);
    }, channel => {
      setDetailItem(null);
      setShowWelcome(false);
      if (channel === 'radar') {
        setIsChatModalVisible(false);
        setNotificationsVisible(true);
        return;
      }
      setNotificationsVisible(false);
      if (!chatUserId) openInboxFromPush.current = true;
      // Reset a previously selected thread even if the inbox modal is already open.
      setPushInboxKey(key => key + 1);
      handleOpenChat();
    });
  });
  useEffect(() => {
    if (Platform.OS !== 'web' || !navigator.serviceWorker) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin && event.origin !== window.location.origin) return;
      onWorkerMessage(event.data);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  // Handlery Panelu Administratora
  const handleUpdateAdminSettings = (next: AdminSettings) => {
    next={...next,customBanners:localSettings.customBanners};
    setAdminSettings(next);
    void StorageCache.saveAdminSettings(next).then(saved => {
      if (!saved) Alert.alert('Nie zapisano ustawień', 'Zmiany działają tylko do ponownego uruchomienia aplikacji.');
    });
  };

  const restoreListings = async (ids: Set<string>) => {
    const confirmed: string[] = [];
    const now = Date.now();
    const snapshot = items.filter(item => ids.has(item.id));
    for (const item of snapshot) {
      const action = renewalFor(item, now, adminSettings);
      if (await changeDeadline(item, action)) confirmed.push(item.id);
    }
    const failed = ids.size - confirmed.length;
    Alert.alert(failed ? 'Nie wszystkie zmiany potwierdzono' : 'Zaktualizowano ważność',
      `Potwierdzone: ${confirmed.length} z ${ids.size}.`);
    return confirmed;
  };

  const handleAdminRestoreItem = (itemId: string) => restoreListings(new Set([itemId]));

  const archiveListings = async (ids: Set<string>, target: 'archived' | 'taken') => {
    if(paused){Alert.alert('Zmiany są wstrzymane');return [];}
    const confirmed: string[] = [];
    for (const item of items.filter(it => ids.has(it.id))) {
      if (pendingChanges.current.has(item.id)) continue;
      pendingChanges.current.add(item.id);
      try {
        const result = await archiveItemInCloud(item, target);
        if (result.ok) {
          applyServerItem(result.data);
          confirmed.push(item.id);
          setDetailItem(prev => prev?.id === item.id ? null : prev);
          setSelectedMapItem(prev => prev?.id === item.id ? null : prev);
          void cancelOddamExpiryReminder(item.id);
        } else {
          const fresh = await fetchSingleItemFromCloud(item.id);
          if (fresh.ok && fresh.data) applyServerItem(fresh.data);
        }
      } catch {
        // Count only confirmed records, including in a partially completed batch.
      } finally {
        pendingChanges.current.delete(item.id);
      }
    }
    if (confirmed.length !== ids.size) {
      Alert.alert('Nie potwierdzono wszystkich zmian',
        `Zapisano ${confirmed.length} z ${ids.size}. Sprawdź aktualny status i uprawnienia.`);
    }
    return confirmed;
  };

  const handleAdminArchiveItem = async (itemId: string) =>
    (await archiveListings(new Set([itemId]), 'archived')).length === 1;



  const handleAdminDeleteItem = (itemId: string) => {
    setItems((prev) => {
      const updated = prev.filter((it) => it.id !== itemId);
      StorageCache.saveCachedItems(updated);
      return updated;
    });
    setSavedItemIds((prev) => {
      const next = prev.filter((id) => id !== itemId);
      StorageCache.saveSavedIds(next);
      return next;
    });
    if (detailItem?.id === itemId) {
      setDetailItem(null);
    }
    if (selectedMapItem?.id === itemId) {
      setSelectedMapItem(null);
    }
    deleteItemFromCloud(itemId);
  };

  const handleReportItem = async (item: PostItem, reason: string) => {
    if (isSupabaseConfigured) {
      const voterKey = await StorageCache.getVoterKey();
      const res = await reportItemInCloud(item.id, reason, undefined, voterKey);
      if (!res.ok) {
        Alert.alert('Błąd zgłoszenia', res.error.message || 'Nie udało się zapisać zgłoszenia.');
        return;
      }
    }
    void syncFromCloud();
    Alert.alert(
      'Zgłoszenie przyjęte 🛡️',
      'Dziękujemy za dbanie o naszą społeczność! Zgłoszenie zostało zarejestrowane i trafiło do panelu moderacji.'
    );
  };

  const handleAdminDeleteBoardPost = (postId: string) => {
    setBoardPosts((prev) => {
      const next = prev.filter((p) => p.id !== postId);
      StorageCache.saveCachedBoardPosts(next);
      return next;
    });
    setSavedBoardPostIds((prev) => {
      const next = prev.filter((id) => id !== postId);
      StorageCache.saveSavedBoardPostIds(next);
      return next;
    });
    if (isSupabaseConfigured) {
      BoardRepository.remove(postId).catch(() => {});
    }
  };

  const handleAdminUpdateItem = (updatedItem: PostItem) => {
    setItems((prev) => {
      const next = prev.map((it) => (it.id === updatedItem.id ? updatedItem : it));
      StorageCache.saveCachedItems(next);
      return next;
    });
    if (detailItem?.id === updatedItem.id) {
      setDetailItem(updatedItem);
    }
    if (selectedMapItem?.id === updatedItem.id) {
      setSelectedMapItem(updatedItem);
    }
    updateItemInCloud(updatedItem);
  };

  const handleAdminResetItemFlags = (itemId: string) => {
    setItems((prev) => {
      const next = prev.map((it) =>
        it.id === itemId ? { ...it, takenVotes: 0, status: 'active' as const } : it
      );
      StorageCache.saveCachedItems(next);
      return next;
    });
    if (detailItem?.id === itemId) {
      setDetailItem((prev) => (prev ? { ...prev, takenVotes: 0, status: 'active' } : null));
    }
    resetItemFlagsInCloud(itemId);
  };

  const handleAdminBulkItemAction = (
    itemIds: string[],
    action: 'restore' | 'archive' | 'delete'
  ) => {
    const idSet = new Set(itemIds);
    if (action === 'restore') return restoreListings(idSet);
    if (action === 'archive') return archiveListings(idSet, 'archived');
    setItems((prev) => {
      const next = prev.filter(it => !idSet.has(it.id));
      StorageCache.saveCachedItems(next);
      return next;
    });

    if (action === 'delete') {
      setSavedItemIds((prev) => {
        const next = prev.filter((id) => !idSet.has(id));
        StorageCache.saveSavedIds(next);
        return next;
      });
    }

    if (detailItem && idSet.has(detailItem.id)) setDetailItem(null);
    if (selectedMapItem && idSet.has(selectedMapItem.id)) {
      setSelectedMapItem(null);
    }

    for (const id of itemIds) {
      deleteItemFromCloud(id);
    }
  };

  const handleAdminUpdateBoardPost = (updatedPost: BoardPost) => {
    setBoardPosts((prev) => {
      const next = prev.map((p) => (p.id === updatedPost.id ? updatedPost : p));
      StorageCache.saveCachedBoardPosts(next);
      return next;
    });
  };

  const handleAdminToggleBlockAuthor = (authorName: string) => {
    const cleaned = authorName.trim();
    if (!cleaned) return;
    const lower = cleaned.toLowerCase();
    const exists = adminSettings.blockedAuthors.some((a) => a.toLowerCase() === lower);
    const nextBlocked = exists
      ? adminSettings.blockedAuthors.filter((a) => a.toLowerCase() !== lower)
      : [...adminSettings.blockedAuthors, cleaned];
    handleUpdateAdminSettings({
      ...adminSettings,
      blockedAuthors: nextBlocked,
    });
  };

  const handleAdminPublishOfficialNotice = async (title: string, content: string) => {
    const newPost: BoardPost = {
      id: `admin-notice-${Date.now()}`,
      title,
      content,
      tag: 'info',
      authorName: 'Administrator Wystawki',
      userId: currentUser?.id,
      locationArea: selectedCity?.name || gpsCityName || 'Cała społeczność',
      createdAt: new Date().toISOString(),
      likesCount: 0,
    };
    if (!currentUser || !config.editable) return 'Zaloguj się na konto administratora online.';
    const result = await BoardRepository.insert(newPost);
    if (!result.ok) return result.error.message;
    setBoardPosts((prev) => {
      const next = [result.data, ...prev.filter(post => post.id !== result.data.id)];
      void StorageCache.saveCachedBoardPosts(next);
      return next;
    });
    return null;
  };

  const handleAdminSyncCloud = async (): Promise<number> => {
    await flushPendingSyncQueue();
    const version = ++refreshVersion.current;
    const res = await fetchItemsFromCloud();
    if (res.ok) {
      setCloudLoadError(null);
      await applyListingPage(res.data, version);
      return res.data.length;
    }
    return 0;
  };

  const handleAdminResetDemoData = () => {
    setItems(INITIAL_ITEMS);
    setBoardPosts(INITIAL_BOARD_POSTS);
    StorageCache.saveCachedItems(INITIAL_ITEMS);
    StorageCache.saveCachedBoardPosts(INITIAL_BOARD_POSTS);
  };

  const handleAdminClearCache = async () => {
    await StorageCache.clearCachedItems();
    setSavedItemIds([]);
    setSavedBoardPostIds([]);
    setLikedBoardPostIds([]);
    await StorageCache.saveSavedIds([]);
    await StorageCache.saveSavedBoardPostIds([]);
    await StorageCache.saveLikedBoardPostIds([]);
  };

  // Obsługa samouczka krok po kroku
  const handleNextTutorialStep = async () => {
    if (tutorialStepIndex === null) return;
    const nextIdx = tutorialStepIndex + 1;
    if (nextIdx >= TUTORIAL_STEPS.length) {
      setTutorialStepIndex(null);
      await StorageCache.setTutorialCompleted(true);
    } else {
      if (nextIdx <= 3 && viewMode !== 'home') {
        setViewMode('home');
      }
      setTutorialStepIndex(nextIdx);
    }
  };

  const handleDismissTutorial = async () => {
    setTutorialStepIndex(null);
    await StorageCache.setTutorialCompleted(true);
  };

  const handleRestartTutorial = async () => {
    setViewMode('home');
    setTutorialStepIndex(0);
    await StorageCache.setTutorialCompleted(false);
  };

  // Obsługa przełączania kart gestem przeciągnięcia (Swipe lewo / prawo)
  const viewModeRef = useRef<ViewMode>(viewMode);
  viewModeRef.current = viewMode;

  const navigateTabBySwipe = useCallback((direction: 'next' | 'prev') => {
    const tabOrder = (['home','map','list','board','saved'] as ViewMode[]).filter(v=>allowedView(v,policyRef.current,'list')===v);
    const currentIdx = tabOrder.indexOf(viewModeRef.current);
    if (currentIdx === -1) return;

    let targetIdx = currentIdx;
    if (direction === 'next' && currentIdx < tabOrder.length - 1) {
      targetIdx = currentIdx + 1;
    } else if (direction === 'prev' && currentIdx > 0) {
      targetIdx = currentIdx - 1;
    }

    if (targetIdx !== currentIdx) {
      setViewMode(tabOrder[targetIdx]);
    }
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Nie przechwytuj gestów na mapie, aby użytkownik mógł swobodnie przesuwać mapę
        if (viewModeRef.current === 'map') return false;
        // Aktywuj tylko przy wyraźnym poziomym geście (dx > 25 oraz dominacja nad ruchem pionowym)
        return (
          Math.abs(gestureState.dx) > 25 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.8
        );
      },
      onPanResponderRelease: (_, gestureState) => {
        const minSwipeDistance = 50;
        const minSwipeVelocity = 0.25;

        // Przeciągnięcie w lewo -> następna karta
        if (
          gestureState.dx < -minSwipeDistance ||
          (gestureState.dx < -25 && gestureState.vx < -minSwipeVelocity)
        ) {
          navigateTabBySwipe('next');
        }
        // Przeciągnięcie w prawo -> poprzednia karta
        else if (
          gestureState.dx > minSwipeDistance ||
          (gestureState.dx > 25 && gestureState.vx > minSwipeVelocity)
        ) {
          navigateTabBySwipe('prev');
        }
      },
    })
  ).current;

  if (!fontsLoaded && !fontError) return null;

  const dueItems=items.filter(i=>isItemActive(i)&&availability(i,config.settings,nowTimestamp).due&&
    ((!!currentUser&&i.userId===currentUser.id)||!!i.editToken||savedItemIds.includes(i.id)));
  const expiringOddamItems = items.filter((item) => {
    if (item.type !== 'oddam' || item.status === 'taken' || item.status === 'archived') return false;
    const isOwned = Boolean(
      currentUser && (item.userId === currentUser.id)
    );
    if (!isOwned || !item.expiresAt) return false;
    const msLeft = new Date(item.expiresAt).getTime() - Date.now();
    return msLeft <= adminSettings.expiringWindowHours * 60 * 60 * 1000;
  });

  const rankedOffers=notificationsVisible ? rankRadar(items.filter(i=>isItemVisible(i)&&!blocks.some(b=>b.target===i.userId)),neighborhoodSettings,userCoords,config.settings,nowTimestamp,currentUser?.id):[];
  const visibleNotifications = notificationsLog.filter(n =>
    n.kind === 'chat_message' ? Boolean(chatUserId && n.conversationId && n.recipientId === chatUserId)
      : n.kind !== 'radar_item' || !n.recipientId || n.recipientId === (currentUser?.id ?? 'guest')
  );
  const unreadRadar = notificationsVisible ? 0 : radarCount(visibleNotifications, counts?.radar ?? []);
  const openNotificationsModal = () => setNotificationsVisible(true);

  const authDialog=<LoginScreenModal
    key={[options.registration,options.login,options.guests,mode].join('-')}
    registration={options.registration&&mode!=='maintenance'}
    guests={options.guests&&mode==='normal'}
    login={options.login&&options.accountsEnabled}
    visible={isLoginModalVisible && !currentUser}
    onClose={()=>setIsLoginModalVisible(false)}
    onLoginProvider={handleLoginProvider}
    onLoginSuccess={handleLoginSuccess}
    onContinueAsGuest={handleContinueAsGuest}
  />;
  if(update==='required'&&!config.editable)return <SafeAreaProvider><SafeAreaView style={{flex:1,justifyContent:'center',backgroundColor:'#F0FDF4'}}><UpdateNotice options={options} required refresh={config.refresh}/></SafeAreaView></SafeAreaProvider>;
  if(mode!=='normal')return <SafeAreaProvider><SafeAreaView style={{flex:1,justifyContent:'center',padding:24,backgroundColor:'#F0FDF4'}}>
    <View style={{alignSelf:'center',width:'100%',maxWidth:480,padding:24,borderRadius:18,backgroundColor:'white'}}>
      <Text accessibilityRole="header" style={{fontWeight:'700',fontSize:24,color:'#064E3B'}}>{mode==='maintenance'?'Przerwa techniczna':'Zaloguj się do Wystawki'}</Text>
      <Text style={{color:'#334155',marginVertical:16,fontSize:16}}>{mode==='maintenance'?options.maintenanceText:'Przeglądanie bez konta jest teraz wyłączone.'}</Text>
      {!currentUser&&options.accountsEnabled&&options.login&&<TouchableOpacity accessibilityRole="button" onPress={()=>setIsLoginModalVisible(true)}><Text style={{color:'#047857',fontWeight:'700',paddingVertical:12}}>{mode==='maintenance'?'Logowanie administratora':'Otwórz logowanie'}</Text></TouchableOpacity>}
      {currentUser&&<TouchableOpacity accessibilityRole="button" onPress={()=>void handleSignOut()}><Text style={{color:'#047857',paddingVertical:12}}>Wyloguj się</Text></TouchableOpacity>}
      <TouchableOpacity accessibilityRole="button" onPress={()=>void config.refresh()}><Text style={{color:'#047857',paddingVertical:12}}>Sprawdź ponownie</Text></TouchableOpacity>
    </View>{authDialog}<PasswordRecoveryModal/><EmailConfirmationNotice/>
  </SafeAreaView></SafeAreaProvider>;
  return (
    <SafeAreaProvider><AvailabilityTime.Provider value={nowTimestamp}><GlobalSettingsContext.Provider value={config.settings}><AdContext.Provider value={ads}><DarkMode.Provider value={dark}>
      <EmailConfirmationNotice />
      <PasswordRecoveryModal />
      <AccountContext.Provider value={{
        user:currentUser, visibleItem:isItemVisible,source:profileSource,dark,enabled:adminSettings.accountsEnabled,
        blocks,changeBlock,signOut:handleSignOut,
        theme:async value=>{await AsyncStorage.setItem('appearance',value?'dark':'light');setDark(value)},
        onAvatarSaved: (id, uri) => {
          if (currentUserRef.current?.id === id) setProfilePhoto({ id, uri });
        },
        rename:name=>{setPublicName(name);setCurrentUser(u=>u&&({...u,name}))},
        notifications:()=>{router.replace('/');setIsNeighborhoodModalVisible(true)},
        open:item=>{router.replace('/');setDetailItem(item)},
        chat:item=>{router.replace('/');handleOpenChat(item,true)}
      }}><View style={{position:"absolute",width:0,height:0}}><Slot/></View>
      {[{ title: 'Powiadomienia', visible: notificationsVisible, close: () => setNotificationsVisible(false) }].map(({ title, visible, close }) => (
        <Modal key={title} visible={visible} transparent animationType="fade" onRequestClose={close}>
          <View style={styles.accountOverlay}>
            <View style={styles.accountPanel}>
              <Text style={styles.accountHeading} accessibilityRole="header">{title}</Text>
                <View style={{ gap: 10 }}>
                  <View style={styles.radarStatusBanner}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.radarStatusTitle}>
                        📡 Radar okazji: {neighborhoodSettings.alertsEnabled ? 'Aktywny' : 'Wyłączony'}
                      </Text>
                      <Text style={styles.radarStatusSub}>
                        {formatRadarSummary(neighborhoodSettings,config.settings.radarProfiles)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.radarConfigBtn}
                      onPress={() => {
                        close();
                        setIsNeighborhoodModalVisible(true);
                      }}
                    >
                      <Text style={styles.radarConfigBtnText}>Ustawienia</Text>
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={{ maxHeight: 300 }}>
                    {visible && neighborhoodSettings.alertsEnabled && <RadarResults rows={rankedOffers} account={currentUser?.id}
                      open={id=>{close();handleOpenItemById(id)}}/>}
                    {visible && config.settings.radarHistory>0 && <RadarHistory key={historyKey} storageKey={historyKey}
                      version={historyVersion} limit={config.settings.radarHistory} items={visibleItems}
                      onOpen={item=>{close();setDetailItem(item)}}/>}
                    {dueItems.map(item=><TouchableOpacity key={'confirm-'+item.id} accessibilityRole="button" style={styles.notifCard} onPress={()=>{close();setDetailItem(item)}}>
                      <Text style={styles.notifCardTitle}>Czy „{item.title}” nadal stoi?</Text>
                      <Text style={styles.notifCardBody}>Otwórz ogłoszenie i potwierdź na miejscu. Wymagana odległość do {config.settings.confirmMeters} m.</Text>
                    </TouchableOpacity>)}
                    {expiringOddamItems.map((item) => {
                      const expired = item.expiresAt
                        ? new Date(item.expiresAt).getTime() <= Date.now()
                        : false;
                      const isBusy = extendingItemId === item.id;
                      return (
                        <View key={`exp_${item.id}`} style={styles.notifCard}>
                          <Text style={styles.notifCardTitle}>
                            {expired ? '⚠️ Ogłoszenie wygasło' : '⏳ Wygasa wkrótce'}: „{item.title}”
                          </Text>
                          <Text style={styles.notifCardBody}>
                            Typ Oddam • {expired ? 'Przywrócić ogłoszenie?' : 'Nadal aktualne?'}
                          </Text>
                          <View style={styles.notifActionsRow}>
                            <TouchableOpacity
                              style={styles.renewBtn}
                              disabled={isBusy}
                              onPress={() => void handleExtendOddam(item.id)}
                            >
                              <Text style={styles.renewBtnText}>
                                {isBusy ? 'Zapisywanie...' : expired ? 'Przywróć' : `Przedłuż o ${adminSettings.extensionHours} godz.`}
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.notifLinkBtn}
                              onPress={() => {
                                close();
                                setDetailItem(item);
                              }}
                            >
                              <Text style={styles.notifLinkBtnText}>Zobacz</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })}

                    {visibleNotifications.map((notif) => (
                      <TouchableOpacity
                        key={notif.id}
                        style={styles.notifCard}
                        activeOpacity={0.8}
                        onPress={() => {
                          close();
                          if (notif.kind === 'chat_message' && notif.conversationId) {
                            openChatConversation(notif.conversationId);
                          } else if (notif.itemId) {
                            handleOpenItemById(notif.itemId);
                          }
                        }}
                      >
                        <Text style={styles.notifCardTitle}>{notif.title}</Text>
                        <Text style={styles.notifCardBody}>{notif.body}</Text>
                      </TouchableOpacity>
                    ))}

                    {items
                      .filter((item) => savedItemIds.includes(item.id) && !isItemActive(item))
                      .map((item) => (
                        <View key={`saved_${item.id}`} style={styles.notifCard}>
                          <Text style={styles.notifCardTitle}>Zapisane ogłoszenie nieaktywne</Text>
                          <Text style={styles.notifCardBody}>
                            Ogłoszenie „{item.title}” nie jest już aktywne.
                          </Text>
                        </View>
                      ))}

                    {dueItems.length===0&&expiringOddamItems.length === 0 &&
                      rankedOffers.length===0 && visibleNotifications.length === 0 &&
                      !items.some((item) => savedItemIds.includes(item.id) && !isItemActive(item)) && (
                        <Text style={{ color: '#64748B', paddingVertical: 12 }}>
                          Brak nowych powiadomień. Radar Skarbów czuwa w Twojej okolicy!
                        </Text>
                      )}
                  </ScrollView>
                </View>
              <TouchableOpacity accessibilityRole="button" onPress={close}>
                <Text style={{ color: '#047857', paddingVertical: 8 }}>Zamknij</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      ))}
      <View style={styles.rootContainer}>
        {!isDesktopWeb && <SpotlightBackground />}
        <SafeAreaView style={[styles.container, isDesktopWeb && { backgroundColor: '#F2F4F5' },dark&&styles.containerDark]}>
          <StatusBar style={dark?"light":"dark"} />

        {!isDesktopWeb && (
          <View style={styles.mobileAccountNav}>
            <View style={styles.mobileBrand}>
              <Image
                source={require('./src/assets/web_logo.png')}
                accessibilityLabel="Wystawka"
                resizeMode="contain"
                style={styles.mobileLogo}
              />
            </View>
            {config.editable && (
              <TouchableOpacity style={styles.mobileAccountButton} accessibilityRole="button" accessibilityLabel="Parametry globalne" onPress={() => currentUser?.role==='admin'?setIsAdminModalVisible(true):showConfig(true)}>
                <MaterialCommunityIcons name="tune" size={24} color={dark ? '#A7F3D0' : '#059669'} />
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.mobileAccountButton} onPress={() => setViewMode('saved')} accessibilityRole="button" accessibilityLabel="Zapisane">
              <MaterialCommunityIcons name="heart-outline" size={24} color={dark ? '#A7F3D0' : '#047857'} />
            </TouchableOpacity>
            {options.chat && adminSettings.accountsEnabled && (
              <TouchableOpacity style={styles.mobileAccountButton} onPress={() => handleOpenChat()}
                accessibilityRole="button" accessibilityLabel={`Wiadomości prywatne. Nieprzeczytane: ${unreadMessages}`}>
                <View>
                  <MaterialCommunityIcons name="message-text-outline" size={24} color={dark ? '#A7F3D0' : '#047857'} />
                  <CountBadge count={unreadMessages} />
                </View>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.mobileAccountButton} onPress={openNotificationsModal}
              accessibilityRole="button" accessibilityLabel={`Powiadomienia. Nowe alerty radaru: ${unreadRadar}`}>
              <View>
                <MaterialCommunityIcons name="bell-outline" size={24} color={dark ? '#A7F3D0' : '#047857'} />
                <CountBadge count={unreadRadar} />
              </View>
            </TouchableOpacity>
            {adminSettings.accountsEnabled&&<AccountButton style={styles.mobileAccountButton} onLogin={openAccount}>
              {showAccountLabel && <Text style={[styles.mobileAccountLabel,dark&&{color:'#A7F3D0'}]}>Moje konto</Text>}
              <AccountAvatar name={currentUser?.name|| (currentUser?'Sąsiad':undefined)} uri={avatarUri} color={dark ? '#A7F3D0' : '#047857'} />
            </AccountButton>}
          </View>
        )}
        {update==='suggested'&&<UpdateNotice options={options} required={false} refresh={config.refresh}/>}
        {paused&&<Text style={{backgroundColor:'#713F12',padding:10,color:'white',textAlign:'center'}}>{options.maintenance?'Trwa przerwa techniczna · widok edytora':'Tylko do odczytu · publikowanie i zmiany są wstrzymane'}</Text>}
        {requestedView!==viewMode&&!isDesktopWeb&&<Text style={{color:'#334155',backgroundColor:'#E2E8F0',padding:8}}>Ta sekcja jest niedostępna. Pokazujemy listę ogłoszeń.</Text>}
        {!!options.welcomeText.trim() && options.welcomeText!==closedGreeting && (
          <View style={[styles.orangeBanner,{backgroundColor:'#065F46'}]}>
            <Text style={styles.bannerText}>{options.welcomeText}</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Zamknij powitanie" onPress={()=>closeGreeting(options.welcomeText)} hitSlop={10}>
              <MaterialCommunityIcons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}
        {showNotice && (
          <View style={[styles.orangeBanner,{backgroundColor:noticeColor(options)}]}>
            <Text style={styles.bannerText}>{config.platforms?noticeText(options):adminSettings.bannerText}</Text>
            {!options.persistent&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Zamknij komunikat" style={styles.bannerCloseBtn} onPress={()=>dismissNotice(noticeKey)} hitSlop={10}>
              <MaterialCommunityIcons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>}
          </View>
        )}
        {isDesktopWeb ? (
          <DesktopWebLayout options={options}
            onOpenConfig={config.editable ? () => currentUser?.role==='admin'?setIsAdminModalVisible(true):showConfig(true) : undefined}
            items={visibleItems}
            boardPosts={boardPosts.filter((p) => !isAuthorBlocked(p.authorName))}
            savedItemIds={savedItemIds}
            savedBoardPostIds={savedBoardPostIds}
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
            filterType={filterType}
            onSelectFilterType={setFilterType}
            filterCategory={filterCategory}
            onSelectCategory={setFilterCategory}
            selectedCity={selectedCity}
            gpsCityName={gpsCityName}
            onOpenCityPicker={() => setIsCityModalVisible(true)}
            onOpenListDetail={openFromList}
            onOpenDetail={(item) => setDetailItem(item)}
            onOpenAddModal={() => paused?Alert.alert('Dodawanie ogłoszeń jest wstrzymane'):setIsAddModalVisible(true)}
            onOpenBoardModal={() => paused||!options.board?Alert.alert('Dodawanie wpisów jest wstrzymane'):setIsAddBoardModalVisible(true)}
            onToggleSaveItem={(item) => handleToggleSaveItem(item.id)}
            onToggleSaveBoardPost={(post) => handleToggleSaveBoardPost(post.id)}
            onStillThere={(itemId) => handleVoteStillThere(itemId)}
            onTakeItem={(item) => handleVoteTaken(item.id)}
            currentUser={currentUser}
            avatarUri={avatarUri}
            onOpenAuth={openAccount}
            onOpenNotifications={openNotificationsModal}
            onOpenConversation={(conversation) => openChatConversation(conversation.id)}
            onOpenAdmin={() => setIsAdminModalVisible(true)}
            ecoStats={ecoStats}
            usersCount={registeredCount}
            userCoords={userCoords}
            adminSettings={adminSettings}
            streakDays={streakDays}
            neighborhoodSettings={neighborhoodSettings}
            onOpenNeighborhoodModal={() => setIsNeighborhoodModalVisible(true)}
            onChangeRadius={(val) => {
              const clamped = clampNeighborhoodRadius(val);
              const updated: NeighborhoodSettings = {
                ...neighborhoodSettings,
                radiusKm: clamped,
                scope: 'radius',
                label: getNeighborhoodLabel({
                  ...neighborhoodSettings,
                  radiusKm: clamped,
                  scope: 'radius',
                }),
              };
              setNeighborhoodSettings(updated);
            }}
            onSelectNeighborhoodScope={(scope) => {
              const updated: NeighborhoodSettings = {
                ...neighborhoodSettings,
                scope,
                label: getNeighborhoodLabel({
                  ...neighborhoodSettings,
                  scope,
                }),
              };
              setNeighborhoodSettings(updated);
            }}
            onToggleAlerts={() => {
              const updated: NeighborhoodSettings = {
                ...neighborhoodSettings,
                alertsEnabled: !neighborhoodSettings.alertsEnabled,
              };
              setNeighborhoodSettings(updated);
            }}
          />
        ) : (
          <>

        {/* Top Header & Filters (widoczne poza pulpitem głównym) */}
        {viewMode !== 'home' && (
          <Header
            filterType={filterType}
            onSelectFilter={setFilterType}
            viewMode={viewMode}
            wystawkaCount={tabs.wystawka.length}
            oddamCount={tabs.oddam.length}
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
            onGoBackToHome={() => setViewMode('home')}
            isDark={dark}
            adsEnabled={ads.enabled(viewMode)}
            customBanners={adminSettings.customBanners}
            bannerIntervalSeconds={adminSettings.bannerIntervalSeconds}
            adPauseSeconds={adminSettings.adPauseSeconds}
          />
        )}

        {/* Main Content: Home Dashboard, Map, List, Board or Saved */}
        <View style={[styles.content,dark&&styles.contentDark]} {...panResponder.panHandlers}>
          {viewMode === 'home' ? (
            <WystawkaDashboard
              searchQuery={searchQuery}
              onSearchChange={handleSearchChange}
              onOpenMap={() => setViewMode('map')}
              onOpenList={(type) => {
                if (type) setFilterType(type);
                setViewMode('list');
              }}
              onOpenSaved={() => setViewMode('saved')}
              onOpenBoard={() => setViewMode('board')}
              onOpenMessages={() => handleOpenChat()}
              onAddNew={() => paused?Alert.alert('Dodawanie ogłoszeń jest wstrzymane'):setIsAddModalVisible(true)}
              onOpenDetail={(item) => setDetailItem(item)}
              savedCount={savedItemIds.length + savedBoardPostIds.length}
              wystawkaCount={tabs.wystawka.length}
              oddamCount={tabs.oddam.length}
              recentItems={dashboardItems}
              usersCount={registeredCount ?? 0}
              ecoStats={ecoStats}
              streakDays={streakDays}
              neighborhoodSettings={neighborhoodSettings}
              selectedCity={selectedCity}
              gpsCityName={gpsCityName}
              onOpenCityPicker={() => setIsCityModalVisible(true)}
              userCoords={userCoords}
              onOpenNeighborhoodModal={() => setIsNeighborhoodModalVisible(true)}
              onChangeRadius={(val) => {
                const clamped = clampNeighborhoodRadius(val);
                const updated: NeighborhoodSettings = {
                  ...neighborhoodSettings,
                  radiusKm: clamped,
                  scope: 'radius',
                  label: getNeighborhoodLabel({
                    ...neighborhoodSettings,
                    radiusKm: clamped,
                    scope: 'radius',
                  }),
                };
                setNeighborhoodSettings(updated);
              }}
              onSelectNeighborhoodScope={(scope) => {
                const updated: NeighborhoodSettings = {
                  ...neighborhoodSettings,
                  scope,
                  label: getNeighborhoodLabel({
                    ...neighborhoodSettings,
                    scope,
                  }),
                };
                setNeighborhoodSettings(updated);
              }}
              currentUser={adminSettings.accountsEnabled ? currentUser : null}
              showAuthControls={adminSettings.accountsEnabled}
              adsEnabled={ads.enabled('home')}
              customBanners={adminSettings.customBanners}
              bannerIntervalSeconds={adminSettings.bannerIntervalSeconds}
            adPauseSeconds={adminSettings.adPauseSeconds}
              showOnlineBadge={registeredCount !== null}
              onOpenAdmin={() => setIsAdminModalVisible(true)}
              onOpenLogin={adminSettings.accountsEnabled ? () => setIsLoginModalVisible(true) : undefined}
              onSignOut={adminSettings.accountsEnabled ? ()=>{void handleSignOut().catch(e=>Alert.alert(e.message))} : undefined}
              isDark={dark}
              tutorialStepIndex={tutorialStepIndex}
              onNextTutorialStep={handleNextTutorialStep}
              onDismissTutorial={handleDismissTutorial}
              onRestartTutorial={handleRestartTutorial}
            />
          ) : viewMode === 'map' ? (
            <MapViewTab
              items={mapListings(filteredItems, userCoords, config.settings)}
              userCoords={userCoords}
              selectedItem={selectedMapItem}
              onSelectItem={setSelectedMapItem}
              onOpenDetail={(item) => setDetailItem(item)}
              usersCount={registeredCount ?? 0}
              showOnlineBadge={registeredCount !== null}
              themeMode="light"
              isDark={dark}
              selectedCity={selectedCity}
              gpsCityName={gpsCityName}
              onOpenCityPicker={() => setIsCityModalVisible(true)}
              onRecenterGPS={async () => {
                handleSelectCity(null);
                await refreshGpsLocation(true);
              }}
            />
          ) : viewMode === 'list' ? (
            <FlatList
              data={sortedItems}
              keyExtractor={(item) => item.id}
              refreshControl={
                <RefreshControl
                  refreshing={isCloudRefreshing}
                  onRefresh={handleRefreshCloud}
                  tintColor={THEME.primary}
                  colors={[THEME.primary]}
                />
              }
              ListHeaderComponent={
                <View>
                  {cloudLoadError ? (
                    <View style={styles.cloudErrorBanner}>
                      <MaterialCommunityIcons name="wifi-off" size={16} color="#B45309" />
                      <Text style={styles.cloudErrorText} numberOfLines={2}>
                        {cloudLoadError}
                      </Text>
                      <TouchableOpacity
                        onPress={handleRefreshCloud}
                        style={styles.cloudErrorRetryBtn}
                        accessibilityRole="button"
                        accessibilityLabel={STRINGS_PL.common.retry}
                      >
                        <Text style={styles.cloudErrorRetryText}>{STRINGS_PL.common.retry}</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                  <View style={styles.listFiltersContainer}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterPillsScroll}
                  >
                      {/* Sortowanie: Najbliżej */}
                      <TouchableOpacity
                        style={[styles.filterPill, sortMode === 'nearest' && styles.filterPillActive]}
                        onPress={() => setSortMode('nearest')}
                        activeOpacity={0.8}
                      >
                        <MaterialCommunityIcons
                          name="map-marker-distance"
                          size={14}
                          color={sortMode === 'nearest' ? '#FFFFFF' : '#475569'}
                        />
                        <Text
                          style={[
                            styles.filterPillText,
                            sortMode === 'nearest' && styles.filterPillTextActive,
                          ]}
                        >
                          Najbliżej
                        </Text>
                      </TouchableOpacity>

                      {/* Sortowanie: Najnowsze */}
                      <TouchableOpacity
                        style={[styles.filterPill, sortMode === 'newest' && styles.filterPillActive]}
                        onPress={() => setSortMode('newest')}
                        activeOpacity={0.8}
                      >
                        <MaterialCommunityIcons
                          name="clock-outline"
                          size={14}
                          color={sortMode === 'newest' ? '#FFFFFF' : '#475569'}
                        />
                        <Text
                          style={[
                            styles.filterPillText,
                            sortMode === 'newest' && styles.filterPillTextActive,
                          ]}
                        >
                          Najnowsze
                        </Text>
                      </TouchableOpacity>

                      <View style={styles.filterPillsDivider} />

                      {/* Filtr odległości */}
                      {[
                        { label: 'Wszystkie km', val: 0 },
                        { label: '< 1 km', val: 1 },
                        { label: '< 3 km', val: 3 },
                        { label: '< 5 km', val: 5 },
                        ...([1,3,5].includes(config.settings.searchKm) ? [] : [{label: config.settings.searchKm+' km', val:config.settings.searchKm}]),
                      ].map((distOpt) => (
                        <TouchableOpacity
                          key={distOpt.val}
                          accessibilityRole="button"
                          accessibilityState={{ selected: maxDistanceKm === distOpt.val }}
                          style={[
                            styles.filterPill,
                            maxDistanceKm === distOpt.val && styles.filterPillActive,
                          ]}
                          onPress={() => setMaxDistanceKm(distOpt.val)}
                          activeOpacity={0.8}
                        >
                          <Text
                            style={[
                              styles.filterPillText,
                              maxDistanceKm === distOpt.val && styles.filterPillTextActive,
                            ]}
                          >
                            {distOpt.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                </View>
              }
              renderItem={({ item,index }) => (
                <>
                <ItemCard
                  item={item}
                  userCoords={userCoords}
                  onPress={() => openFromList(item)}
                  isSaved={savedItemIds.includes(item.id)}
                  onToggleSave={() => handleToggleSaveItem(item.id)}
                />
                {insertAdAfter(index,adminSettings.adEvery)&&<AdStrip slot="list"/>}
                </>
              )}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <MaterialCommunityIcons 
                    name={hasQuery ? 'file-search-outline' : 'emoticon-sad-outline'}
                    size={48} 
                    color="#94A3B8" 
                  />
                  <Text style={styles.emptyTitle}>
                    {outsideCount > 0
                      ? `Brak ogłoszeń do ${maxDistanceKm} km`
                      : hasQuery
                        ? `Brak wyników dla „${searchQuery}”`
                        : 'Brak ogłoszeń w tej kategorii'}
                  </Text>
                  <Text style={styles.emptySub}>
                    {outsideCount > 0
                      ? 'Zwiększ zasięg, aby zobaczyć pasujące ogłoszenia.'
                      : hasQuery
                        ? 'Spróbuj wpisać inną frazę lub wyczyść pasek wyszukiwania.'
                        : 'Wybierz inną kategorię lub dodaj ogłoszenie.'}
                  </Text>
                  {outsideCount > 0 || hasQuery ? (
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => {
                        if (outsideCount > 0) setMaxDistanceKm(0);
                        else setSearchQuery('');
                      }}
                      style={{
                        marginTop: 12,
                        backgroundColor: '#F1F5F9',
                        minHeight: 44,
                        justifyContent: 'center',
                        paddingVertical: 8,
                        paddingHorizontal: 16,
                        borderRadius: 12,
                      }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '700', color: THEME.text }}>
                        {outsideCount > 0 ? `Pokaż dalsze oferty (${outsideCount})` : 'Wyczyść wyszukiwanie'}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              }
            />
          ) : viewMode === 'board' ? (
            <BoardTab
              posts={boardPosts.filter((p) => !isAuthorBlocked(p.authorName))}
              searchQuery={searchQuery}
              likedPostIds={likedBoardPostIds}
              onLikeToggle={handleLikeBoardPost}
              onOpenAddPost={() => paused||!options.board?Alert.alert('Dodawanie wpisów jest wstrzymane'):setIsAddBoardModalVisible(true)}
              savedPostIds={savedBoardPostIds}
              onToggleSavePost={handleToggleSaveBoardPost}
              isRefreshing={isCloudRefreshing}
              onRefresh={handleRefreshCloud}
              onBlockAuthor={(name,id)=>{if(id)void changeBlock(id,name,true).catch(e=>Alert.alert(e.message));else Alert.alert("Brak konta autora.")}}
            />
          ) : (
            <SavedTab
              savedItems={items.filter((i) => savedItemIds.includes(i.id) && !isAuthorBlocked(i.authorName))}
              savedBoardPosts={boardPosts.filter(
                (p) => savedBoardPostIds.includes(p.id) && !isAuthorBlocked(p.authorName)
              )}
              likedPostIds={likedBoardPostIds}
              onLikeToggle={handleLikeBoardPost}
              userCoords={userCoords}
              onOpenItemDetail={(item) => setDetailItem(item)}
              onToggleSaveItem={handleToggleSaveItem}
              onToggleSavePost={handleToggleSaveBoardPost}
              onExplore={() => setViewMode('map')}
            />
          )}
        </View>

        {/* Dolny panel: Wyeksponowany Hero Button Dodawania ZNALEZISKA + 5 Zakładek */}
        <View style={styles.bottomNavWrapper} pointerEvents="box-none">
          {/* SAMOUCZEK - Krok 1 (Aparat): Zastępuje dawną statyczną chmurkę */}
          {tutorialStepIndex === 0 && (
            <View style={styles.tutorialStep0Container} pointerEvents="box-none">
              <TutorialTooltip
                {...TUTORIAL_STEPS[0]}
                onNext={handleNextTutorialStep}
                onDismiss={handleDismissTutorial}
              />
            </View>
          )}

          {/* SAMOUCZEK - Ostatni Krok (Tablica ogłoszeń): Wskazuje zakładkę Tablica */}
          {tutorialStepIndex === 7 && (
            <View style={styles.tutorialStep4Container} pointerEvents="box-none">
              <TutorialTooltip
                {...TUTORIAL_STEPS[7]}
                isLastStep={true}
                onNext={handleNextTutorialStep}
                onDismiss={handleDismissTutorial}
              />
            </View>
          )}

          {/* Domyślna chmurka tablicy, gdy samouczek jest nieaktywny */}
          {tutorialStepIndex === null && viewMode === 'board' && !isBoardTooltipDismissed && (
            <View style={styles.tooltipBubbleContainer} pointerEvents="box-none">
              <View
                style={[
                  styles.tooltipBubble,
                  styles.tooltipBubbleBoard,
                ]}
              >
                <MaterialCommunityIcons
                  name="comment-text-outline"
                  size={15}
                  color="#38BDF8"
                  style={{ marginRight: 6 }}
                />
                <Text style={styles.tooltipText}>
                  Dodawaj ogłoszenia sąsiedzkie i pytaj o pomoc
                </Text>
                <TouchableOpacity
                  style={styles.tooltipCloseBtn}
                  onPress={() => setIsBoardTooltipDismissed(true)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  activeOpacity={0.7}
                >
                  <MaterialCommunityIcons name="close" size={14} color="#94A3B8" />
                </TouchableOpacity>
              </View>
              {/* Strzałka chmurki skierowana w dół ku przyciskowi */}
              <View
                style={[
                  styles.tooltipArrow,
                  styles.tooltipArrowBoard,
                ]}
              />
            </View>
          )}

          {/* Wyeksponowany Przycisk ze szmaragdowym gradientem i powiększoną ikoną */}
          <TouchableOpacity
            style={[
              styles.heroAddButtonWrapper,
              tutorialStepIndex === 0 && styles.heroAddButtonHighlighted,
            ]}
            onPress={() => {
              if (viewMode === 'board') {
                paused||!options.board?Alert.alert('Dodawanie wpisów jest wstrzymane'):setIsAddBoardModalVisible(true);
              } else {
                paused?Alert.alert('Dodawanie ogłoszeń jest wstrzymane'):setIsAddModalVisible(true);
              }
            }}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={viewMode === 'board' ? ['#38BDF8', '#0284C7'] : ['#10B981', '#059669']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroAddButton}
            >
              <MaterialCommunityIcons
                name={viewMode === 'board' ? 'pencil-plus' : 'camera-plus'}
                size={32}
                color="#FFFFFF"
              />
            </LinearGradient>
          </TouchableOpacity>

          <View style={[styles.modernBottomBar,dark&&styles.modernBottomBarDark]}>
            {NAV_TABS.map((tab) => {
              const isActive = viewMode === tab.id;
              const badgeCount = tab.id === 'saved' ? savedItemIds.length + savedBoardPostIds.length : 0;

              if (isActive) {
                return (
                  <TouchableOpacity
                    key={tab.id}
                    style={[
                      styles.navTabPill,
                      tab.id === 'board' && tutorialStepIndex === 7 && styles.highlightedBoardTab,
                    ]}
                    onPress={() => {
                      if (viewMode !== tab.id) {
                        try {
                          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                        } catch {}
                        setViewMode(tab.id);
                      }
                    }}
                    activeOpacity={0.85}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: true }}
                    accessibilityLabel={`${tab.label}, aktywna zakładka`}
                  >
                    <LinearGradient
                      colors={tab.gradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.navTabPillGradientCircle}
                    >
                      <MaterialCommunityIcons name={tab.activeIcon} size={22} color="#FFFFFF" />
                    </LinearGradient>
                    <Text style={styles.navTabPillText} numberOfLines={1}>
                      {tab.label.toUpperCase()}
                    </Text>
                    {badgeCount > 0 && (
                      <View style={styles.navStarBadgePill}>
                        <Text style={styles.navStarBadgeText}>{badgeCount}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              }

              return (
                <TouchableOpacity
                  key={tab.id}
                  style={[
                    styles.navTabCircle,
                    tab.id === 'board' && tutorialStepIndex === 7 && styles.highlightedBoardTab,
                  ]}
                  onPress={() => {
                    if (viewMode !== tab.id) {
                      setViewMode(tab.id);
                    }
                  }}
                  activeOpacity={0.75}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: false }}
                  accessibilityLabel={tab.label}
                >
                  <MaterialCommunityIcons
                    name={tab.inactiveIcon}
                    size={25}
                    color="#64748B"
                  />
                  {badgeCount > 0 && (
                    <View style={styles.navStarBadgeCircle}>
                      <Text style={styles.navStarBadgeText}>{badgeCount}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
        </>
      )}

        {/* Modals */}
        <AddItemModal
          key={`${autoExpireHours}-${autoExpireOddamDays}`}
          visible={isAddModalVisible&&!paused}
          onClose={() => setIsAddModalVisible(false)}
          onAddItem={handleAddItem}
          userCoords={gpsCoords}
          autoExpireHours={adminSettings.autoExpireHours}
          autoExpireOddamDays={adminSettings.autoExpireOddamDays}
        />

        <AddBoardPostModal
          key={adminSettings.boardDays}
          boardDays={adminSettings.boardDays}
          visible={isAddBoardModalVisible&&options.board&&!paused}
          onClose={() => setIsAddBoardModalVisible(false)}
          onAddPost={handleAddBoardPost}
        />

        <ItemDetailModal
          key={detailItem?.id}
          extensionHours={adminSettings.extensionHours}
          item={detailItem}
          visible={!!detailItem}
          onDismissListing={leaveDetail}
          onClose={() => {fromList.current=null;setDetailItem(null)}}
          userCoords={userCoords}
          onVoteStillThere={handleVoteStillThere}
          onVoteTaken={handleVoteTaken}
          isSaved={detailItem ? savedItemIds.includes(detailItem.id) : false}
          onToggleSave={() => detailItem && handleToggleSaveItem(detailItem.id)}
          currentUser={adminSettings.accountsEnabled ? currentUser : null}
          accountsEnabled={adminSettings.accountsEnabled}
          onProfile={()=>{setProfileSource(detailItem);setDetailItem(null);router.push('/konto/profile')}}
          onOpenChat={() => handleOpenChat(detailItem)}
          onBlockAuthor={name=>{if(detailItem?.userId)void changeBlock(detailItem.userId,name,true).catch(e=>Alert.alert(e.message));else Alert.alert("Brak konta autora.")}}
          onDeleteItem={handleAdminDeleteItem}
          onArchiveItem={async id => { await archiveListings(new Set([id]), 'taken'); }}
          onExtendOddam={handleExtendOddam}
          onReportItem={handleReportItem}
        />

        <NeighborhoodModal account={currentUser?.id} publicKey={cloudRadar.current?.key??""}
          extensionHours={adminSettings.extensionHours}
          reminderHours={adminSettings.reminderHours}
          visible={isNeighborhoodModalVisible}
          onClose={() => setIsNeighborhoodModalVisible(false)}
          settings={neighborhoodSettings}
          onSaveSettings={async (newSettings) => {
            if(currentUser)await cloudRadar.save({...newSettings,useDefaultRadius:false});
            else setNeighborhoodSettings(newSettings);
            if(newSettings.alertsEnabled)setNotificationsVisible(true);
          }}
          itemsInRadiusCount={itemsInRadiusCount}
        />

        <CityPickerModal
          visible={isCityModalVisible}
          onClose={() => setIsCityModalVisible(false)}
          selectedCity={selectedCity}
          onSelectCity={handleSelectCity}
          gpsCityName={gpsCityName}
          items={visibleItems}
        />

        {/* Modal Logowania / Rejestracji */}
        {adminSettings.accountsEnabled && authDialog}

        {/* Modal czatu sąsiedzkiego o wystawce */}
        <ReadMessage.Provider value={refreshInbox}>
        <ItemChatModal key={pushInboxKey} sendEnabled={options.chatSend&&!paused}
          fromProfile={fromProfile}
          visible={isChatModalVisible&&options.chat}
          onOpenListing={(item) => {
            if (!canOpenListing(item)) return false;
            setIsChatModalVisible(false);
            setDetailItem(item);
            return true;
          }}
          onClose={() => setIsChatModalVisible(false)}
          item={chatItem}
          conversationId={chatConversationId}
          currentUser={adminSettings.accountsEnabled ? currentUser : null}
        />

        </ReadMessage.Provider>

        {/* Panel Administratora */}
        {currentUser?.id && <AccountNotice key={currentUser.id} />}
        <ConfigModal visible={configVisible} animationType="slide" onRequestClose={() => showConfig(false)}>
          <SafeAreaView style={{flex:1, backgroundColor:'#fff'}}>
            <View style={{width:'100%', maxWidth:640, flex:1, alignSelf:'center', paddingHorizontal:16}}>
              <TouchableOpacity accessibilityRole="button" style={{paddingVertical:16,alignSelf:'flex-end'}} onPress={() => showConfig(false)}>
                <Text style={{color:'#047857',fontWeight:'700'}}>Zamknij</Text>
              </TouchableOpacity>
              <ScrollView contentContainerStyle={{paddingBottom:30}}>
                {configVisible && <AdminTimeControls config={config} />}
              </ScrollView>
            </View>
          </SafeAreaView>
        </ConfigModal>
        <AdminPanelModal
          config={config}
          visible={isAdminModalVisible}
          onClose={() => setIsAdminModalVisible(false)}
          items={items}
          boardPosts={boardPosts}
          savedCount={savedItemIds.length + savedBoardPostIds.length}
          ecoStats={ecoStats}
          streakDays={streakDays}
          selectedCity={selectedCity}
          gpsCityName={gpsCityName}
          neighborhoodSettings={neighborhoodSettings}
          adminSettings={adminSettings}
          realOnlineCount={realOnlineCount}
          onOpenItemDetail={(item) => {
            setIsAdminModalVisible(false);
            setDetailItem(item);
          }}
          onUpdateItem={handleAdminUpdateItem}
          onResetItemFlags={handleAdminResetItemFlags}
          onRestoreItem={handleAdminRestoreItem}
          onArchiveItem={handleAdminArchiveItem}
          onDeleteItem={handleAdminDeleteItem}
          onBulkItemAction={handleAdminBulkItemAction}
          onUpdateBoardPost={handleAdminUpdateBoardPost}
          onDeleteBoardPost={handleAdminDeleteBoardPost}
          onToggleBlockAuthor={handleAdminToggleBlockAuthor}
          legacyBanners={localSettings.customBanners}
          onPublishOfficialNotice={handleAdminPublishOfficialNotice}
          onSyncCloud={handleAdminSyncCloud}
          onResetDemoData={handleAdminResetDemoData}
          onClearCache={handleAdminClearCache}
          onRestartTutorial={handleRestartTutorial}
          isItemActiveCheck={isItemActive}
        />

        {/* Ekran powitalny (Splash Screen - 5 sekund z możliwością wcześniejszego zamknięcia przyciskiem X) */}
        <Modal
          visible={!isDesktopWeb && showWelcome}
          animationType="fade"
          transparent={false}
          onRequestClose={checkAuthAfterSplash}
        >
          <View style={styles.welcomeContainer}>
            <Image
              source={require('./src/assets/welcome_splash.webp')}
              style={styles.welcomeImage}
              resizeMode="contain"
            />
            <SafeAreaView style={styles.welcomeSafeArea} pointerEvents="box-none">
              <TouchableOpacity
                style={styles.welcomeCloseBtn}
                onPress={checkAuthAfterSplash}
                hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
                activeOpacity={0.7}
              >
                <MaterialCommunityIcons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>
            </SafeAreaView>
          </View>
        </Modal>
        </SafeAreaView>
      </View>
    </AccountContext.Provider></DarkMode.Provider>{adBreak.modal}</AdContext.Provider></GlobalSettingsContext.Provider></AvailabilityTime.Provider></SafeAreaProvider>
  );
}

const baseStyles = StyleSheet.create({
  mobileAccountNav: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, gap: 2, zIndex: 2 },
  mobileBrand: { marginRight: 'auto', flexShrink: 1, backgroundColor: '#002F34', borderRadius: 10, overflow: 'hidden' },
  mobileLogo: { width: 78, maxWidth: '100%', height: 50 },
  mobileAccountButton: { minWidth: 44, minHeight: 44, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5 },
  mobileAccountLabel: { fontFamily: APP_FONT, color: '#065F46', fontSize: 13 },
  accountOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#0008' },
  accountPanel: { backgroundColor: 'white', width: '100%', maxWidth: 420, padding: 24, borderRadius: 20, gap: 12 },
  accountHeading: { fontFamily: APP_FONT, fontSize: 22, fontWeight: '700' },
  rootContainer: {
    flex: 1,
    backgroundColor: '#CBD5E1',
  },
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  containerDark: {
    backgroundColor: '#0B0F19',
  },
  orangeBanner: {
    backgroundColor: THEME.orange,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.12)',
    zIndex: 50,
  },
  bannerCloseBtn: {
    padding: 3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bannerText: {
    flex: 1,
    fontFamily: APP_FONT,
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
  },
  bannerChevronBtn: {
    padding: 3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  contentDark: {
    backgroundColor: '#0B0F19',
  },
  listContent: {
    paddingTop: 10,
    paddingBottom: 125, // Zoptymalizowana przestrzeń pod powiększony dolny pasek nawigacyjny
  },
  listFiltersContainer: {
    marginBottom: 12,
  },
  filterPillsScroll: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F1F5F9',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterPillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  filterPillText: {
    fontFamily: APP_FONT,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  filterPillsDivider: {
    width: 1,
    height: 20,
    backgroundColor: '#CBD5E1',
    marginHorizontal: 4,
  },
  adBannerCard: {
    height: 86,
    backgroundColor: '#012026',
    borderRadius: 18,
    marginHorizontal: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#032B33',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adBannerImage: {
    width: '100%',
    height: '100%',
  },
  bottomNavWrapper: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 20 : 12,
    left: 10,
    right: 10,
    zIndex: 30,
    alignItems: 'center',
  },
  modernBottomBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    backgroundColor: 'rgba(241, 245, 249, 0.92)',
    borderRadius: 34,
    paddingVertical: 8,
    paddingHorizontal: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.9)',
  },
  modernBottomBarDark: {
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    borderColor: 'rgba(51, 65, 85, 0.6)',
  },
  navTabCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    position: 'relative',
  },
  navTabCircleDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  navTabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FFFFFF',
    paddingLeft: 5,
    paddingRight: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 7,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    position: 'relative',
  },
  navTabPillDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  navTabPillGradientCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTabPillText: {
    fontFamily: APP_FONT,
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.6,
    marginLeft: 8,
  },
  navTabPillTextDark: {
    color: '#F8FAFC',
  },
  navStarBadgeCircle: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: THEME.starYellow,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  navStarBadgePill: {
    marginLeft: 6,
    backgroundColor: THEME.starYellow,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  tooltipBubbleContainer: {
    alignItems: 'center',
    marginBottom: 6,
    maxWidth: '92%',
  },
  tooltipBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  tooltipBubbleGeneral: {
    backgroundColor: '#064E3B',
    borderWidth: 1,
    borderColor: '#059669',
  },
  tooltipBubbleBoard: {
    backgroundColor: '#082F49',
    borderWidth: 1,
    borderColor: '#0284C7',
  },
  tooltipText: {
    fontFamily: APP_FONT,
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
    flexShrink: 1,
    lineHeight: 16,
  },
  tooltipCloseBtn: {
    marginLeft: 8,
    padding: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 10,
  },
  tooltipArrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    alignSelf: 'center',
  },
  tooltipArrowGeneral: {
    borderTopColor: '#059669',
  },
  tooltipArrowBoard: {
    borderTopColor: '#0284C7',
  },
  tutorialStep0Container: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 4,
    zIndex: 100,
  },
  tutorialStep4Container: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 4,
    zIndex: 100,
  },
  heroAddButtonHighlighted: {
    transform: [{ scale: 1.08 }],
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.8,
    shadowRadius: 16,
    elevation: 14,
  },
  highlightedBoardTab: {
    borderWidth: 2,
    borderColor: '#38BDF8',
    borderRadius: 24,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
  },
  heroAddButtonWrapper: {
    marginBottom: 8,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 14,
    elevation: 10,
  },
  heroAddButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  heroAddButtonBoard: {
    borderColor: '#FFFFFF',
  },
  navStarBadge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: THEME.starYellow,
    minWidth: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  navStarBadgeText: {
    fontFamily: APP_FONT,
    color: '#78350F',
    fontSize: 9.5,
    fontWeight: '900',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    marginTop: 32,
    marginHorizontal: 16,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(209, 250, 229, 0.9)',
  },
  emptyTitle: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    color: THEME.text,
    marginTop: 12,
  },
  emptySub: {
    fontSize: 13,
    color: THEME.textMuted,
    marginTop: 4,
    textAlign: 'center',
  },
  cloudErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  cloudErrorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
  },
  cloudErrorRetryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F59E0B',
  },
  cloudErrorRetryText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  welcomeContainer: {
    flex: 1,
    backgroundColor: '#021e26', // Dopasowane tło grafiki powitalnej
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  welcomeImage: {
    width: '100%',
    height: '100%',
  },
  welcomeSafeArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  welcomeCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(2, 30, 38, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 4,
  },
  radarStatusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  radarStatusTitle: {
    fontFamily: APP_FONT,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#065F46',
  },
  radarStatusSub: {
    fontFamily: APP_FONT,
    fontSize: 11,
    color: '#047857',
    marginTop: 2,
  },
  radarConfigBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  radarConfigBtnText: {
    fontFamily: APP_FONT,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  notifCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  notifCardTitle: {
    fontFamily: APP_FONT,
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  notifCardBody: {
    fontFamily: APP_FONT,
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
  },
  notifActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  renewBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  renewBtnText: {
    fontFamily: APP_FONT,
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  notifLinkBtn: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  notifLinkBtnText: {
    fontFamily: APP_FONT,
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
});
