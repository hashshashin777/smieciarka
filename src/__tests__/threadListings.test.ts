import { threadListing } from '../utils/threadListings';

const thread = { itemId: 'chair', itemTitle: 'Krzesło' };
const chair = { itemId: 'chair', listingTitle: 'Krzesło', senderId: 'a' };
const table = { itemId: 'table', listingTitle: 'Stół', senderId: 'b' };

test('only the matching listing can supply the header and pickup action', () => {
  const reply = { itemId: null, senderId: 'b' };
  const newer = { ...chair, listingTitle: 'Krzesło po renowacji' };
  expect(threadListing(thread, null, [chair, newer, table, reply], null)).toEqual({
    itemId: 'chair', title: 'Krzesło po renowacji', senderId: 'a',
  });
  expect(threadListing(thread, null, [table], table)).toEqual({ itemId: 'chair', title: 'Krzesło' });
});

test('a new question previews its own item, then keeps its pickup action', () => {
  const item = { id: 'chair', title: 'Krzesło', photos: ['photo'] };
  expect(threadListing(null, item, [], null)?.photo).toBe('photo');
  expect(threadListing(null, item, [chair], null)?.senderId).toBe('a');
  expect(threadListing(thread, null, [], chair)?.senderId).toBe('a');
});

test('removed items retain a title without an actionable item ID', () => {
  expect(threadListing({ ...thread, itemId: null }, null, [], null))
    .toEqual({ itemId: null, title: 'Krzesło' });
  expect(threadListing(null, null, [], null)).toBeNull();
});
