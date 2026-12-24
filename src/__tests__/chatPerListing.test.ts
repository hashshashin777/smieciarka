import { ChatRepository } from '../services/chatRepository';
import { supabase } from '../services/supabase';

jest.mock('../services/supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'viewer' } } } }) },
    from: jest.fn(),
  },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({}));

const ownerId = '128417e2-f704-4b79-9f63-c7f21d881622';

function mockThreads() {
  const query = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn(async () => ({ data: null })),
    order: jest.fn(async () => ({ data: [] })),
  };
  (supabase!.from as jest.Mock).mockReturnValue(query);
  return query;
}

test('looking up a listing scopes the conversation to the listing and both participants', async () => {
  const query = mockThreads();
  const result = await ChatRepository.findConversation('viewer', { itemId: 'desk' }, ownerId);
  expect(result).toEqual({ ok: true, data: null });
  expect(query.eq.mock.calls).toEqual([
    ['item_id', 'desk'], ['owner_id', ownerId], ['requester_id', 'viewer'],
  ]);
});

test('the owner can filter the inbox by the subject even when replies have no attached listing', async () => {
  const query = mockThreads();
  await ChatRepository.listConversations('viewer', 'shelf');
  expect(query.eq.mock.calls).toEqual([['item_id', 'shelf']]);
});

test('opening a notification still looks up the exact conversation', async () => {
  const query = mockThreads();
  await ChatRepository.findConversation('viewer', { conversationId: 'thread-2' });
  expect(query.eq.mock.calls).toEqual([['id', 'thread-2']]);
});

test('inbox selects only the cover and keeps threads even when the offer is gone', async () => {
  const query = mockThreads();
  const thread = { id: 'thread', item_id: 'desk', item_title: 'Biurko' };
  (query.order as jest.Mock).mockResolvedValue({ data: [
    { ...thread, listing: { title: 'Biurko dębowe', photo: 'https://example.com/desk.jpg' } },
    { ...thread, id: 'older', item_id: null, listing: null },
  ] });
  const result = await ChatRepository.listConversations('viewer');
  expect(query.select).toHaveBeenCalledWith(expect.stringContaining('listing:items(title,photo:photos->>0)'));
  expect(result).toMatchObject({ ok: true, data: [
    { itemId: 'desk', itemTitle: 'Biurko dębowe', itemPhoto: 'https://example.com/desk.jpg' },
    { itemId: null, itemTitle: 'Biurko', itemPhoto: undefined },
  ] });
});
