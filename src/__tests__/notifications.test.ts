import { PostItem } from '../types';
import {
  NeighborhoodSettings,
  clampAlertRadiusKm,
  formatRadiusLabel,
} from '../services/storageCache';
import { formatRadarSummary, matchesRadarCriteria } from '../services/notifications';

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationCategoryAsync: jest.fn(async () => {}),
  setNotificationChannelAsync: jest.fn(async () => {}),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[test]' })),
  scheduleNotificationAsync: jest.fn(async () => 'notif-id-1'),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  AndroidImportance: { HIGH: 4, DEFAULT: 3 },
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
    multiRemove: jest.fn(async () => {}),
  },
}));

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => 'uuid-test'),
}));

const BASE_ITEM: PostItem = {
  id: 'item-1',
  type: 'wystawka',
  title: 'Fotel PRL',
  description: 'Ładny fotel pod blokiem',
  category: 'meble',
  photos: [],
  location: {
    latitude: 52.231,
    longitude: 21.008,
    address: 'Marszałkowska 10',
    isExact: true,
  },
  createdAt: '2026-12-01T12:00:00.000Z',
  status: 'active',
  stillThereVotes: 1,
  takenVotes: 0,
};

describe('Radar Skarbów notifications helpers', () => {
  it('supports 500 m (0.5 km) and 2 km alert radius formatting', () => {
    expect(clampAlertRadiusKm(0.5)).toBe(0.5);
    expect(clampAlertRadiusKm(2)).toBe(2);
    expect(clampAlertRadiusKm(999)).toBe(50);
    expect(formatRadiusLabel(0.5)).toBe('500 m');
    expect(formatRadiusLabel(2)).toBe('2 km');
  });

  it('matches items inside 500 m radius and favorite categories', () => {
    const settings: NeighborhoodSettings = {
      radiusKm: 5,
      scope: 'radius',
      alertsEnabled: true,
      alertRadiusKm: 0.5,
      alertCategories: ['meble', 'elektronika'],
    };

    // ~150 m od BASE_ITEM
    const closeMatch = matchesRadarCriteria(BASE_ITEM, settings, {
      latitude: 52.23,
      longitude: 21.007,
    });
    expect(closeMatch.matches).toBe(true);
    expect(closeMatch.distanceKm).not.toBeNull();

    // ~2.5 km od BASE_ITEM -> poza 500 m
    const farMatch = matchesRadarCriteria(BASE_ITEM, settings, {
      latitude: 52.25,
      longitude: 21.02,
    });
    expect(farMatch.matches).toBe(false);

    // Kategoria spoza ulubionych
    const otherCat = matchesRadarCriteria(
      { ...BASE_ITEM, category: 'ubrania' },
      settings,
      { latitude: 52.23, longitude: 21.007 }
    );
    expect(otherCat.matches).toBe(false);
  });

  it('formats Radar summary text cleanly', () => {
    expect(
      formatRadarSummary({
        radiusKm: 2,
        alertsEnabled: true,
        alertRadiusKm: 0.5,
        alertCategories: ['meble', 'elektronika'],
      })
    ).toBe('Promień 500 m • Meble, Elektronika');
  });
});
