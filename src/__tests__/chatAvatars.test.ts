import { chatPeer, getChatAvatars } from '../services/chatAvatars';
import { supabase } from '../services/supabase';

jest.mock('../services/supabase', () => ({ supabase: { rpc: jest.fn() } }));
const rpc = supabase!.rpc as jest.Mock;
const conversation = {
  id: 'thread', itemId: null, itemTitle: '', createdAt: '',
  ownerId: 'owner', ownerName: 'Ada', requesterId: 'guest', requesterName: 'Jan',
};

beforeEach(() => rpc.mockReset());

test('both sides see the other participant, never a third user', () => {
  expect(chatPeer(conversation, 'owner')).toEqual({ id: 'guest', name: 'Jan' });
  expect(chatPeer(conversation, 'guest')).toEqual({ id: 'owner', name: 'Ada' });
  expect(chatPeer(conversation, 'other')).toBeNull();
});

test('only requested pictures are used and batches respect the server limit', async () => {
  const peers = Array.from({ length: 13 }, (_, i) => String(i));
  rpc.mockResolvedValueOnce({ data: [{ peer_id: '0', avatar: 'first' }, { peer_id: 'other', avatar: 'ignored' }] })
    .mockResolvedValueOnce({ data: [{ peer_id: '12', avatar: 'last' }] });
  expect(await getChatAvatars('me', peers)).toEqual({ '0': 'first', '12': 'last' });
  expect(rpc.mock.calls).toEqual([
    ['chat_avatars', { viewer: 'me', peers: peers.slice(0, 12) }],
    ['chat_avatars', { viewer: 'me', peers: ['12'] }],
  ]);
});

test('hidden and failed pictures fall back to initials without a public lookup', async () => {
  rpc.mockResolvedValueOnce({ data: [] }).mockRejectedValueOnce(Error('offline'));
  expect(await getChatAvatars('me', ['peer'])).toEqual({});
  expect(await getChatAvatars('me', ['peer'])).toEqual({});
  expect(rpc.mock.calls.every(([method]) => method === 'chat_avatars')).toBe(true);
});

test('before sending a first message, use only a visible public listing profile', async () => {
  rpc.mockResolvedValueOnce({ data: { visible: true, avatar: 'picture' } })
    .mockResolvedValueOnce({ data: { visible: false, avatar: 'hidden' } });
  expect(await getChatAvatars('me', ['owner'], true)).toEqual({ owner: 'picture' });
  expect(rpc).toHaveBeenCalledWith('member_card', { peer: 'owner' });
  expect(await getChatAvatars('me', ['owner'], true)).toEqual({});
});
