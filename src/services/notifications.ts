import { timeDefaults } from '../utils/timeSettings';
import { Platform } from 'react-native';
import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationCategoryAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { PostItem } from '../types';
import { CATEGORIES } from '../constants/categories';
import { availability } from '../utils/availability';
import { radarDistance } from '../utils/radar';
import { defaults } from '../utils/globalSettings';
import {
  NeighborhoodSettings,
  StorageCache,
  clampAlertRadiusKm,
  formatRadiusLabel,
} from './storageCache';

export const ODDAM_EXPIRY_CATEGORY_ID = 'oddam-expiring';
export const ACTION_EXTEND_LISTING = 'EXTEND_LISTING';

const EAS_PROJECT_ID = '738e24c1-7ede-4796-bdd8-8797d7b3d047';

const CHANNEL_RADAR = 'radar-skarbow';
const CHANNEL_CHAT = 'chat-messages';
const CHANNEL_EXPIRY = 'oddam-expiry';

if (Platform.OS !== 'web') {
  setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

let categoriesInitialized = false;

export async function ensureNotificationSetup(): Promise<void> {
  if (Platform.OS === 'web') return;

  if (Platform.OS === 'android') {
    await Promise.all([
      setNotificationChannelAsync(CHANNEL_RADAR, {
        name: 'Radar Skarbów (Nowe wystawki)',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 150, 200],
        lightColor: '#10B981',
      }),
      setNotificationChannelAsync(CHANNEL_CHAT, {
        name: 'Wiadomości na czacie',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 150, 100, 150],
        lightColor: '#3B82F6',
      }),
      setNotificationChannelAsync(CHANNEL_EXPIRY, {
        name: 'Przypomnienia o ogłoszeniach Oddam',
        importance: AndroidImportance.DEFAULT,
        lightColor: '#F59E0B',
      }),
    ]).catch(() => {});
  }

  if (!categoriesInitialized) {
    categoriesInitialized = true;
    await setNotificationCategoryAsync(ODDAM_EXPIRY_CATEGORY_ID, [
      {
        identifier: ACTION_EXTEND_LISTING,
        buttonTitle: 'Przedłuż ogłoszenie',
        options: {
          opensAppToForeground: true,
        },
      },
    ]).catch(() => {});
  }
}

export async function getPushPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (window.Notification.permission === 'granted') return 'granted';
      if (window.Notification.permission === 'denied') return 'denied';
    }
    return 'undetermined';
  }

  try {
    const { status } = await getPermissionsAsync();
    if (status === 'granted') return 'granted';
    if (status === 'denied') return 'denied';
    return 'undetermined';
  } catch {
    return 'undetermined';
  }
}

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        if (window.Notification.permission === 'default') {
          await window.Notification.requestPermission();
        }
      } catch {
        // Ignore browser notification errors
      }
    }
    return null;
  }

  try {
    await ensureNotificationSetup();

    const { status: existingStatus } = await getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const tokenResult = await getExpoPushTokenAsync({
      projectId: EAS_PROJECT_ID,
    });
    const token = tokenResult?.data;
    if (token) {
      await StorageCache.savePushToken(token);
      return token;
    }
    return null;
  } catch {
    return null;
  }
}

function showWebBrowserNotification(title: string, body: string): void {
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    window.Notification.permission === 'granted'
  ) {
    try {
      new window.Notification(title, { body });
    } catch {
      // Ignore Web Notification errors
    }
  }
}

export interface RadarMatchResult {
  names?: string[];
  matches: boolean;
  distanceKm: number | null;
}

/**
 * Sprawdza, czy nowe ogłoszenie pasuje do ustawień „Radaru Skarbów” użytkownika
 * (promień w m/km oraz ulubione kategorie).
 */
export function matchesRadarCriteria(
  item: PostItem,
  settings: NeighborhoodSettings,
  userCoords?: { latitude: number; longitude: number } | null,
  cfg=defaults, now=Date.now()
): RadarMatchResult {
  if (!settings.alertsEnabled) {
    return { matches: false, distanceKm: null };
  }
  if (item.status !== 'active') {
    return { matches: false, distanceKm: null };
  }

  if (settings.profiles?.length) {
    const confirmed = !!cfg.radarLive && !item.takenVotes && availability(item, cfg, now).confirmed;
    const hits = settings.profiles.slice(0, cfg.radarProfiles).flatMap(p => {
      if (!p.enabled || (p.liveOnly && !confirmed)) return [];
      const match = matchesRadarCriteria(item, { ...settings, ...p, profiles: undefined }, userCoords, cfg, now);
      return match.matches && match.distanceKm !== null ? [{ name:p.name, distance:match.distanceKm }] : [];
    });
    return { matches: !!hits.length, distanceKm: hits.length ? Math.min(...hits.map(h => h.distance)) : null,
      names: hits.map(h => h.name) };
  }
  const favoriteCategories = settings.alertCategories ?? [];
  if (favoriteCategories.length > 0 && !favoriteCategories.includes(item.category)) {
    return { matches: false, distanceKm: null };
  }

  const distanceKm = radarDistance(item, settings, userCoords, cfg);
  if(distanceKm===null)return {matches:false,distanceKm:null};
  const maxRadiusKm = clampAlertRadiusKm(settings.alertRadiusKm ?? cfg.radarKm);
  return {
    matches: distanceKm <= Math.min(cfg.radarRange, maxRadiusKm),
    distanceKm,
  };
}

export async function notifyNewRadarItem(
  item: PostItem,
  distanceKm: number,
  changed=false, count=1, live=false, recipientId?: string
): Promise<void> {
  const categoryLabel =
    CATEGORIES.find((c) => c.id === item.category)?.label ?? 'Skarb';
  const distanceLabel =
    distanceKm < 1
      ? `${Math.max(50, Math.round(distanceKm * 1000))} m`
      : `${distanceKm.toFixed(1)} km`;
  const typeLabel = item.type === 'wystawka' ? 'Nowa wystawka' : 'Nowe Oddam';
  const title = live && count===1 ? 'Radar LIVE · potwierdzono na miejscu' : count>1?`Radar Skarbów · ${count} zmian`:changed?`Zmiana dostępności · ${item.status==="active"?"Ponownie dostępne":item.status==="taken"?"Odebrane":"Niedostępne"}`:`📡 Radar Skarbów: ${typeLabel} (${distanceLabel})`;
  const body = count>1?`Najnowsze: ${item.title} i jeszcze ${count-1}.`:changed?item.title:`${categoryLabel}: ${item.title}${item.location.address ? ` • ${item.location.address}` : ''}`;

  await StorageCache.addNotification({
    kind: 'radar_item',
    recipientId,
    title,
    body,
    itemId: item.id,
  });

  if (Platform.OS === 'web') {
    showWebBrowserNotification(title, body);
    return;
  }

  try {
    await ensureNotificationSetup();
    await scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        data: { kind: 'radar_item', itemId: item.id },
        ...(Platform.OS === 'android' ? { channelId: CHANNEL_RADAR } : {}),
      },
      trigger: null,
    });
  } catch {
    // Ignore local notification scheduling error
  }
}

export async function notifyNewChatMessage(conversationId: string, recipientId: string, logOnly = false): Promise<void> {
  const title = 'Nowa prywatna wiadomość';
  const body = 'Otwórz Wystawkę, aby przeczytać wiadomość.';

  await StorageCache.addNotification({
    kind: 'chat_message',
    title,
    body,
    conversationId,
    recipientId,
  });
  if (logOnly) return;

  if (Platform.OS === 'web') {
    showWebBrowserNotification(title, body);
    return;
  }

  try {
    await ensureNotificationSetup();
    await scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        data: { kind: 'chat_message', conversationId, recipientId },
        ...(Platform.OS === 'android' ? { channelId: CHANNEL_CHAT } : {}),
      },
      trigger: null,
    });
  } catch {
    // Ignore local notification scheduling error
  }
}

export async function cancelOddamExpiryReminder(itemId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const map = await StorageCache.getScheduledExpiryNotifMap();
    const existingNotifId = map[itemId];
    if (existingNotifId) {
      await cancelScheduledNotificationAsync(existingNotifId).catch(() => {});
      delete map[itemId];
      await StorageCache.saveScheduledExpiryNotifMap(map);
    }
  } catch {
    // Ignore cancel error
  }
}

export async function scheduleOddamExpiryReminder(
  item: PostItem,
  expiryAlertsEnabled = true,
  { reminderHours, extensionHours } = timeDefaults,
): Promise<void> {
  if (!expiryAlertsEnabled) return;
  if (item.type !== 'oddam' || item.status !== 'active' || !item.expiresAt) return;

  const expiresMs = new Date(item.expiresAt).getTime();
  if (!Number.isFinite(expiresMs)) return;

  const nowMs = Date.now();
  if (expiresMs <= nowMs) return;

  const triggerMs = expiresMs - reminderHours * 60 * 60 * 1000;
  const secondsUntilTrigger = Math.max(10, Math.round((triggerMs - nowMs) / 1000));

  if (Platform.OS === 'web') return;

  try {
    await ensureNotificationSetup();
    const map = await StorageCache.getScheduledExpiryNotifMap();
    const signature = `${reminderHours}:${extensionHours}:${item.expiresAt}`;
    if (map[`sig_${item.id}`] === signature) {
      return;
    }

    if (map[item.id]) {
      await cancelScheduledNotificationAsync(map[item.id]).catch(() => {});
    }

    const notifId = await scheduleNotificationAsync({
      content: {
        title: `⏳ Ogłoszenie „${item.title}” wkrótce wygaśnie`,
        body: `Nadal aktualne? Możesz przedłużyć ogłoszenie o ${extensionHours} godz.`,
        sound: true,
        categoryIdentifier: ODDAM_EXPIRY_CATEGORY_ID,
        data: { kind: 'oddam_expiring', extensionHours, itemId: item.id, expiresAt: item.expiresAt },
        ...(Platform.OS === 'android' ? { channelId: CHANNEL_EXPIRY } : {}),
      },
      trigger: {
        type: SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: secondsUntilTrigger,
      },
    });

    map[item.id] = notifId;
    map[`sig_${item.id}`] = signature;
    await StorageCache.saveScheduledExpiryNotifMap(map);
  } catch {
    // Ignore scheduling error
  }
}

export function formatRadarSummary(settings: NeighborhoodSettings, limit=defaults.radarProfiles): string {
  if (settings.profiles?.length) return 'Aktywne profile: ' + settings.profiles.slice(0,limit).filter(p=>p.enabled).length + ' z ' + settings.profiles.length;
  const radiusLabel = formatRadiusLabel(
    clampAlertRadiusKm(settings.alertRadiusKm ?? settings.radiusKm)
  );
  const cats = settings.alertCategories ?? [];
  if (cats.length === 0) {
    return `Promień ${radiusLabel} • Wszystkie kategorie`;
  }
  const catNames = cats
    .map((id) => CATEGORIES.find((c) => c.id === id)?.label ?? id)
    .slice(0, 2)
    .join(', ');
  const suffix = cats.length > 2 ? ` +${cats.length - 2}` : '';
  return `Promień ${radiusLabel} • ${catNames}${suffix}`;
}