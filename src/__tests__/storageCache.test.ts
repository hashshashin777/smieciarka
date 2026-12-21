import {
  StorageCache,
  clampNeighborhoodRadius,
  isDistanceInNeighborhood,
} from '../services/storageCache';

const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockStore.delete(key);
    }),
    multiRemove: jest.fn(async (keys: string[]) => {
      keys.forEach((k) => mockStore.delete(k));
    }),
  },
}));

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => 'uuid-test-voter-1'),
  digestStringAsync: jest.fn(async (_alg: string, input: string) => `hash-${input}`),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
}));

describe('StorageCache and neighborhood helpers', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('clamps neighborhood radius between 1 and 50 km', () => {
    expect(clampNeighborhoodRadius(0)).toBe(2);
    expect(clampNeighborhoodRadius(-5)).toBe(1);
    expect(clampNeighborhoodRadius(12.4)).toBe(12);
    expect(clampNeighborhoodRadius(99)).toBe(50);
  });

  it('evaluates neighborhood distance scopes accurately', () => {
    expect(isDistanceInNeighborhood(1.5, { radiusKm: 2, scope: 'radius', alertsEnabled: true })).toBe(true);
    expect(isDistanceInNeighborhood(3.0, { radiusKm: 2, scope: 'radius', alertsEnabled: true })).toBe(false);
    expect(isDistanceInNeighborhood(20, { radiusKm: 2, scope: 'city', alertsEnabled: true })).toBe(true);
    expect(isDistanceInNeighborhood(35, { radiusKm: 2, scope: 'city', alertsEnabled: true })).toBe(false);
    expect(isDistanceInNeighborhood(140, { radiusKm: 2, scope: 'voivodeship', alertsEnabled: true })).toBe(true);
    expect(isDistanceInNeighborhood(999, { radiusKm: 2, scope: 'country', alertsEnabled: true })).toBe(true);
  });

  it('generates and persists an anonymous voterKey', async () => {
    const first = await StorageCache.getVoterKey();
    const second = await StorageCache.getVoterKey();
    expect(first).toBe('uuid-test-voter-1');
    expect(second).toBe(first);
  });

  it('migrates schema version cleanly without losing cached items', async () => {
    mockStore.set('smieciarka_items_cache_v1', JSON.stringify([{ id: 'keep-me' }]));
    await StorageCache.ensureSchemaVersion();
    expect(mockStore.get('smieciarka_schema_version')).toBe('2');
    expect(mockStore.get('smieciarka_items_cache_v1')).toContain('keep-me');
  });

  it('serializes offline inserts and acknowledges only the exact action', async () => {
    const action = (id: string) => ({ id, itemId: 'item', kind: 'vote_taken' as const, createdAt: '2026-01-01' });
    await Promise.all(['a','b'].map(id => StorageCache.enqueueSyncAction(action(id))));
    await Promise.all([StorageCache.finishSyncAction('a', true), StorageCache.enqueueSyncAction(action('c'))]);
    await StorageCache.finishSyncAction('b', false);
    expect(await StorageCache.getPendingSyncQueue()).toEqual([{ ...action('b'), failed: true }, action('c')]);
  });

  it('keeps the oldest operation and rejects overflow', async () => {
    const actions = Array.from({ length: 101 }, (_, i) => ({
      id: String(i), itemId: 'test', kind: 'vote_taken' as const, createdAt: '2026-01-01',
    }));
    const saved = await Promise.all(actions.map(v => StorageCache.enqueueSyncAction(v)));
    expect(saved.filter(Boolean)).toHaveLength(100);
    expect(saved[100]).toBe(false);
    expect(await StorageCache.getPendingSyncQueue()).toEqual(actions.slice(0, 100));
  });

  it('persists saved board IDs, liked board IDs, and sync queue actions', async () => {
    await StorageCache.saveSavedBoardPostIds(['b-1', 'b-2']);
    await StorageCache.saveLikedBoardPostIds(['b-2']);
    await StorageCache.enqueueSyncAction({
      id: 'sync-1',
      kind: 'vote_taken',
      itemId: 'post-9',
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    expect(await StorageCache.getSavedBoardPostIds()).toEqual(['b-1', 'b-2']);
    expect(await StorageCache.getLikedBoardPostIds()).toEqual(['b-2']);
    const queue = await StorageCache.getPendingSyncQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].kind).toBe('vote_taken');

    await StorageCache.clearAllUserData();
    expect(await StorageCache.getPendingSyncQueue()).toEqual([]);
  });

  it('upgrades the old default pair without resetting other preferences or new explicit choices', async () => {
    const key = 'smieciarka_admin_settings_v1';
    const old = { autoExpireHours: 6, autoExpireOddamDays: 14, adsEnabled: false };
    mockStore.set(key, JSON.stringify(old));
    const settings = await StorageCache.getAdminSettings();
    expect(settings).toMatchObject({ autoExpireHours: 12, autoExpireOddamDays: 30, adsEnabled: false });
    mockStore.set(key, JSON.stringify({ ...old, autoExpireHours: 8 }));
    expect(await StorageCache.getAdminSettings()).toMatchObject({ autoExpireHours: 8, autoExpireOddamDays: 14 });
    await StorageCache.saveAdminSettings({ ...settings, ...old });
    expect(await StorageCache.getAdminSettings()).toMatchObject(old);
  });

  it('preserves all six time settings across a reload', async () => {
    const settings = { ...await StorageCache.getAdminSettings(), autoExpireHours: 9, autoExpireOddamDays: 26,
      extensionHours: 5, boardDays: 16, reminderHours: 7, expiringWindowHours: 36 };
    expect(await StorageCache.saveAdminSettings(settings)).toBe(true);
    expect(await StorageCache.getAdminSettings()).toMatchObject(settings);
  });

  it('handles AdminSettings with autoExpireOddamDays correctly', async () => {
    const defaultSettings = await StorageCache.getAdminSettings();
    expect(defaultSettings.autoExpireHours).toBe(12);
    expect(defaultSettings.autoExpireOddamDays).toBe(30);
    expect(defaultSettings.autoExpireEnabled).toBe(true);

    await StorageCache.saveAdminSettings({
      ...defaultSettings,
      autoExpireOddamDays: 30,
    });

    const updated = await StorageCache.getAdminSettings();
    expect(updated.autoExpireOddamDays).toBe(30);

    // Test out of range fallback (min 1, max 60)
    mockStore.set('smieciarka_admin_settings_v1', JSON.stringify({ autoExpireOddamDays: 999 }));
    const clamped = await StorageCache.getAdminSettings();
    expect(clamped.autoExpireOddamDays).toBe(30);
  });

  it('records and retrieves admin audit log entries (ADM-04)', async () => {
    const initialLog = await StorageCache.getAdminAuditLog();
    expect(initialLog).toEqual([]);

    await StorageCache.recordAdminAuditLog({
      actorName: 'Admin Jan',
      actorRole: 'admin',
      action: 'delete_item',
      targetType: 'item',
      targetId: 'item-123',
      reason: 'Spam / oferta komercyjna',
    });

    const logs = await StorageCache.getAdminAuditLog();
    expect(logs).toHaveLength(1);
    expect(logs[0].actorName).toBe('Admin Jan');
    expect(logs[0].targetId).toBe('item-123');
    expect(logs[0].reason).toBe('Spam / oferta komercyjna');
  });

  it('saves and retrieves admin blocks and moderation cases (ADM-02, ADM-05)', async () => {
    expect(await StorageCache.getAdminBlocks()).toEqual([]);
    expect(await StorageCache.getModerationCases()).toEqual([]);

    await StorageCache.saveAdminBlocks([
      {
        id: 'block-1',
        targetType: 'author_name',
        targetValue: 'Spammer123',
        reason: 'Wymóg opłaty za darmowe',
        scope: 'all',
        blockedByName: 'Moderator',
        createdAt: '2026-11-24T06:00:00Z',
      },
    ]);

    const blocks = await StorageCache.getAdminBlocks();
    expect(blocks).toHaveLength(1);
    expect(blocks[0].targetValue).toBe('Spammer123');

    await StorageCache.saveModerationCases([
      {
        caseId: 'case-1',
        targetType: 'item',
        targetId: 'item-99',
        reportsCount: 3,
        latestReason: 'Już zabrane',
        latestReportDate: '2026-11-24T06:00:00Z',
        reasonsList: ['Już zabrane', 'Zły adres'],
        caseStatus: 'pending',
      },
    ]);

    const cases = await StorageCache.getModerationCases();
    expect(cases).toHaveLength(1);
    expect(cases[0].caseId).toBe('case-1');
    expect(cases[0].reportsCount).toBe(3);
  });
});

test('legacy ECO examples and invalid counters cannot become confirmed impact', async () => {
  const key = 'smieciarka_eco_stats_v1';
  const empty = { itemsRescued: null, co2SavedKg: null, postsCreated: 0 };
  for (const raw of ['{', '{"itemsRescued":2,"co2SavedKg":28,"postsCreated":1}', '{"version":2,"postsCreated":-1}']) {
    mockStore.set(key, raw);
    expect(await StorageCache.getEcoStats()).toEqual(empty);
  }
  await StorageCache.recordPostCreated();
  expect(await StorageCache.getEcoStats()).toEqual({ ...empty, postsCreated: 1 });
});
