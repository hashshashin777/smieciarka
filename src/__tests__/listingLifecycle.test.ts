import type { PostItem } from '../types';
import { archiveListing, mergeListingPage, renewListing, renewalFor } from '../services/listingLifecycle';
import { supabase } from '../services/supabase';

jest.mock('../services/storageCache', () => ({ StorageCache: {} }));

jest.mock('../services/supabase', () => ({
  supabase: { from: jest.fn() },
  mapCloudRowToPostItem: (row: { expires_at: string; id: string }) => ({ id: row.id, expiresAt: row.expires_at }),
}));

const now = Date.parse('2026-03-28T15:00:00Z');
const settings = { autoExpireHours: 12, autoExpireOddamDays: 30 };
const item: PostItem = {
  id: 'a', type: 'oddam', status: 'active', createdAt: new Date(now - 1000).toISOString(),
  expiresAt: new Date(now + 86400000).toISOString(), title: 'Test', description: '', category: 'inne',
  photos: [], location: { latitude: 0, longitude: 0, isExact: false }, stillThereVotes: 0, takenVotes: 0,
};

function server(data: unknown, error: unknown = null) {
  const query = {
    update: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    is: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue({ data, error }),
  };
  (supabase!.from as jest.Mock).mockReturnValue(query);
  return query;
}

describe('confirmed listing changes', () => {
  it('archives without reporting pickup and rejects a concurrent change', async () => {
    const q = server({ id: item.id, status: 'archived' });
    expect((await archiveListing(item, 'archived')).ok).toBe(true);
    expect(q.update).toHaveBeenCalledWith({ status: 'archived' });
    expect(q.eq).toHaveBeenCalledWith('taken_votes', 0);
    expect(q.eq).toHaveBeenCalledWith('expires_at', item.expiresAt);
    server(null);
    expect((await archiveListing(item, 'archived')).ok).toBe(false);
    server({ id: item.id, status: 'taken' });
    expect((await archiveListing(item, 'archived')).ok).toBe(false);
  });

  it('uses the administrator extension without replacing the original deadline', async () => {
    const expires_at = new Date(now + 31 * 3_600_000).toISOString();
    const q = server({ id: item.id, status: 'active', expires_at });
    const result = await renewListing(item, 'extend', { ...settings, extensionHours: 7 }, now);
    expect(result.ok).toBe(true);
    expect(q.update).toHaveBeenCalledWith({ expires_at });
  });

  it('adds two hours to the previous deadline, without resetting votes', async () => {
    const expires_at = new Date(now + 26 * 3600000).toISOString();
    const q = server({ id: item.id, status: 'active', expires_at });
    const result = await renewListing(item, 'extend', settings, now);
    expect(q.eq).toHaveBeenCalledWith('expires_at', item.expiresAt);
    expect(q.eq).toHaveBeenCalledWith('status', 'active');
    expect(q.eq).toHaveBeenCalledWith('id', item.id);
    expect(q.update).toHaveBeenCalledWith({ expires_at });
    expect(result).toMatchObject({ ok: true, data: { expiresAt: expires_at } });
  });

  it.each(['oddam', 'wystawka'] as const)('starts a new %s lifetime only on restore', async type => {
    const expires_at = new Date(now + (type === 'oddam' ? 720 : 12) * 3600000).toISOString();
    const q = server({ id: item.id, status: 'active', expires_at, taken_votes: 0 });
    const result = await renewListing({ ...item, type, status: 'taken' }, 'restore', settings, now);
    expect(result.ok).toBe(true);
    expect(q.update).toHaveBeenCalledWith({ expires_at, status: 'active', taken_votes: 0 });
    expect(q.eq).toHaveBeenCalledWith('status', 'taken');
  });

  it('does not silently switch from renewal to restoration at expiry', async () => {
    const expired = { ...item, expiresAt: new Date(now).toISOString() };
    expect(renewalFor(expired, now, settings)).toBe('restore');
    const q = server(null);
    expect((await renewListing(expired, 'extend', settings, now)).ok).toBe(false);
    expect(q.update).not.toHaveBeenCalled();
  });

  it('rejects a stale second write, a missing row, a refusal and a different deadline', async () => {
    const expires_at = new Date(now + 26 * 3600000).toISOString();
    const q = server(null);
    q.maybeSingle.mockResolvedValueOnce({ data: { id: 'a', status: 'active', expires_at }, error: null });
    expect((await renewListing(item, 'extend', settings, now)).ok).toBe(true);
    expect((await renewListing(item, 'extend', settings, now)).ok).toBe(false);
    server(null, { code: 'denied' });
    expect((await renewListing(item, 'extend', settings, now)).ok).toBe(false);
    server({ id: 'a', status: 'active', expires_at: item.expiresAt });
    expect((await renewListing(item, 'extend', settings, now)).ok).toBe(false);
  });

  it('preserves pending inserts on empty refresh and gives the server precedence by ID', () => {
    expect(mergeListingPage([], [item])).toEqual([item]);
    const updated = { ...item, status: 'taken' as const };
    expect(mergeListingPage([updated], [item, item])).toEqual([updated]);
    expect(mergeListingPage([], [])).toEqual([]);
  });
});
