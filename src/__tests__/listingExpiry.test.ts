import { isListingActive, listingDeadline, listingExpiryMs } from '../utils/listingExpiry';

const createdAt = '2026-03-28T20:00:00.000Z';
const start = Date.parse(createdAt);

describe('listing lifetime', () => {
  it.each(['wystawka', 'oddam'] as const)('expires %s at the exact deadline', (type) => {
    const item = { type, createdAt, status: 'active' as const };
    const settings = { autoExpireEnabled: true, autoExpireHours: 12, autoExpireOddamDays: 30 };
    const end = listingDeadline(type, start);
    expect(isListingActive(item, end - 1, settings)).toBe(true);
    expect(isListingActive(item, end, settings)).toBe(false);
    expect(isListingActive(item, end + 1, settings)).toBe(false);
    expect(isListingActive(item, end, { ...settings, autoExpireEnabled: false })).toBe(true);
    expect(isListingActive({ ...item, status: 'taken' }, start, settings)).toBe(false);
  });

  it('uses 12 hours and 30 full days even across a daylight saving change', () => {
    expect(listingDeadline('wystawka', start)).toBe(Date.parse('2026-03-29T08:00:00Z'));
    expect(listingDeadline('oddam', start)).toBe(Date.parse('2026-04-27T20:00:00Z'));
  });

  it('keeps shorter and longer deadlines on previously published listings', () => {
    for (const days of [1, 14, 45]) {
      const end = start + days * 86_400_000;
      const expiresAt = new Date(end).toISOString();
      expect(listingExpiryMs({ type: 'oddam', createdAt, expiresAt })).toBe(end);
    }
  });

  it('uses individual durations before admin defaults when a deadline is missing', () => {
    expect(listingExpiryMs({ type: 'wystawka', createdAt, durationHours: 4 })).toBe(start + 4 * 3_600_000);
    expect(listingExpiryMs({ type: 'oddam', createdAt, durationDays: 3 })).toBe(start + 3 * 86_400_000);
    expect(listingExpiryMs({ type: 'oddam', createdAt }, 8, 21)).toBe(start + 21 * 86_400_000);
    expect(listingExpiryMs({ type: 'wystawka', createdAt, expiresAt: 'invalid' })).toBe(start + 12 * 3_600_000);
  });
});
