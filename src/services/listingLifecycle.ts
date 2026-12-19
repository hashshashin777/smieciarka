import { renewalProblem } from '../utils/listingRules';
import { timeDefaults } from '../utils/timeSettings';
import type { PostItem } from '../types';
import { fail, ok, type AppResult } from '../types/result';
import { listingDeadline, listingExpiryMs } from '../utils/listingExpiry';
import { mapCloudRowToPostItem, supabase, type CloudItemRow } from './supabase';
import { StorageCache } from './storageCache';

type Timing = { autoExpireHours: number; autoExpireOddamDays: number; maxExtensions?:number;restoreDays?:number;extensionHours?: number };
export type Renewal = 'extend' | 'restore';

export function renewalFor(item: PostItem, now: number, settings: Timing): Renewal {
  return item.status === 'active' &&
    listingExpiryMs(item, settings.autoExpireHours, settings.autoExpireOddamDays) > now
    ? 'extend' : 'restore';
}

export async function renewListing(
  item: PostItem,
  action: Renewal,
  settings: Timing,
  now = Date.now(),
): Promise<AppResult<PostItem>> {
  if (!supabase) return fail('NOT_CONFIGURED', 'Brak połączenia z usługą ogłoszeń.');
  const { autoExpireHours, autoExpireOddamDays } = settings;
  const previous = listingExpiryMs(item, autoExpireHours, autoExpireOddamDays);
  if (!Number.isFinite(previous) || (item.expiresAt && !Number.isFinite(Date.parse(item.expiresAt))) ||
      renewalFor(item, now, settings) !== action) {
    return fail('VALIDATION', 'Sprawdź aktualny termin ogłoszenia.');
  }

  const issue=renewalProblem(action,item.extensionCount??0,previous,now,settings);
  if(issue)return fail('VALIDATION',issue);
  const end = action === 'extend'
    ? previous + (settings.extensionHours ?? timeDefaults.extensionHours) * 3_600_000
    : listingDeadline(item.type, now, autoExpireHours, autoExpireOddamDays);
  const expires_at = new Date(end).toISOString();
  // Match the exact snapshot the user saw. A duplicate request must not add another two hours.
  const change = action === 'extend' ? { expires_at } : { expires_at, status: 'active', taken_votes: 0 };
  const query = supabase.from('items').update(change)
    .eq('id', item.id).eq('type', item.type).eq('status', item.status)
    .eq('taken_votes', item.takenVotes).eq('still_there_votes', item.stillThereVotes);
  const guarded = item.expiresAt ? query.eq('expires_at', item.expiresAt) : query.is('expires_at', null);
  const { data, error } = await guarded.select('*').maybeSingle();
  if(error&&/extension_limit|restore_window|extension_duration/.test(error.message))return fail('VALIDATION','Limit przedłużeń lub czas na przywrócenie został przekroczony.');
  if (error) return fail('NETWORK', 'Nie udało się potwierdzić zapisu.', error);
  if (!data || data.id !== item.id || data.status !== 'active' || Date.parse(data.expires_at) !== end) {
    return fail('VALIDATION', 'Brak potwierdzenia zmiany. Odśwież ogłoszenie.');
  }
  return ok(mapCloudRowToPostItem(data as CloudItemRow));
}

export function mergeListingPage(server: PostItem[], pending: PostItem[]): PostItem[] {
  const local = new Map(pending.map(item => [item.id, item]));
  for (const item of server) local.delete(item.id);
  return [...local.values(), ...server];
}

// A moderator hiding an offer is not an owner confirming a pickup.
export async function archiveListing(item: PostItem, target: 'archived' | 'taken'): Promise<AppResult<PostItem>> {
  if (!supabase) return fail('NOT_CONFIGURED', 'Brak połączenia z usługą ogłoszeń.');
  if (item.status !== 'active') return fail('VALIDATION', 'Ogłoszenie nie jest aktywne.');
  if (target === 'taken' && !item.userId) {
    const token = await StorageCache.getGuestItemToken(item.id);
    if (!token) return fail('AUTH', 'Nie potwierdzono właściciela.');
    const { data, error } = await supabase.rpc('archive_guest_item', { p_item_id: item.id, p_token: token });
    if (error || data !== true) return fail('AUTH', 'Nie potwierdzono odbioru.', error);
    return ok({ ...item, status: 'taken' });
  }
  const query = supabase.from('items').update({ status: target })
    .eq('id', item.id).eq('status', item.status)
    .eq('taken_votes', item.takenVotes).eq('still_there_votes', item.stillThereVotes);
  const guarded = item.expiresAt ? query.eq('expires_at', item.expiresAt) : query.is('expires_at', null);
  const { data, error } = await guarded.select('*').maybeSingle();
  if (error || !data || data.id !== item.id || data.status !== target) {
    return fail('VALIDATION', 'Nie potwierdzono zmiany statusu. Odśwież ogłoszenie.', error);
  }
  return ok(mapCloudRowToPostItem(data as CloudItemRow));
}