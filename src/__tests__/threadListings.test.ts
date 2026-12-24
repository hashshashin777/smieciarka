import { threadListings } from '../utils/threadListings';

const first = { id: '1', itemId: 'chair', listingTitle: 'Krzesło', senderId: 'a' };
const second = { id: '2', itemId: 'table', listingTitle: 'Stół', senderId: 'b' };

test('the latest distinct listing leads and retains the sender for the pickup action', () => {
  const newer = { ...first, id: '3', listingTitle: 'Krzesło po renowacji' };
  const reply = { id: '4', itemId: null, senderId: 'b' };
  const listings = threadListings([first, second, newer, reply], null);
  expect(listings.map(l => [l.itemId, l.title, l.senderId])).toEqual([
    ['chair', 'Krzesło po renowacji', 'a'],
    ['table', 'Stół', 'b'],
  ]);
  expect(threadListings([reply], null)).toEqual([]);
});

test('removed listings keep a title and no actionable item ID', () => {
  const [listing] = threadListings([{ ...first, itemId: null }], null);
  expect(listing.title).toBe('Krzesło');
  expect(listing.itemId).toBeNull();
});
