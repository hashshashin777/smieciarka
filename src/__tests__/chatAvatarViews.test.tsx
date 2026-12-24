import React, { act } from 'react';
import { createRoot, type TestNode } from 'test-renderer';
import { ChatInbox } from '../components/ChatInbox';
import { ItemChatModal } from '../components/ItemChatModal';
import { fetchSingleItemFromCloud } from '../services/supabase';
import { ChatRepository } from '../services/chatRepository';

jest.mock('../services/chatRepository', () => ({
  CHAT_PAGE_SIZE: 100,
  ChatRepository: {
    subscribe: jest.fn(() => () => {}),
    listConversations: jest.fn(), findConversation: jest.fn(),
    fetchMessages: jest.fn(async () => ({ ok: true, data: [] })),
    fetchListingSnapshot: jest.fn(),
  },
}));
jest.mock('../services/supabase', () => ({
  fetchSingleItemFromCloud: jest.fn(),
  supabase: { rpc: jest.fn(async () => ({ data: [{peer_id: 'peer', avatar: 'portrait.jpg'}] })) },
}));
jest.mock('../components/AdStrip', () => ({ AdStrip: () => null }));
jest.mock('../hooks/useGlobalSettings', () => ({ useSettings: () => ({ messageLength: 300 }) }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'Gradient' }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('../utils/helpers', () => ({ formatRelativeTime: () => '1 min' }));

const conversation = {
  id: 'thread', itemId: 'item', itemTitle: 'Słuchawki Marshall', ownerId: 'owner', ownerName: 'Ja', requesterId: 'peer', requesterName: 'Jan Kowalski',
};
const user = { id: 'owner', name: 'Ja', email: '', provider: 'email' as const, createdAt: '' };

function visibleContent(node: TestNode): string[] {
  if (typeof node === 'string') return [node];
  if (JSON.stringify(node.props.source)?.includes('listing.jpg')) return ['thumbnail'];
  if (JSON.stringify(node.props.source)?.includes('portrait.jpg')) return ['avatar'];
  return node.children.flatMap(visibleContent);
}

test('avatar comes before the name in the list and after the name in the thread', async () => {
  (ChatRepository.listConversations as jest.Mock).mockResolvedValue({ ok: true, data: [
    { ...conversation, itemPhoto: 'https://example.com/listing.jpg' }, { ...conversation, id: 'thread-2', itemId: 'other', itemTitle: 'Fotel' },
  ] });
  (ChatRepository.findConversation as jest.Mock).mockResolvedValue({ ok: true, data: conversation });
  const root = createRoot();
  const order = () => visibleContent(root.container).filter(t => t === 'Jan Kowalski' || t === 'avatar');
  try {
    await act(async () => root.render(<ChatInbox userId="owner" onSelect={jest.fn()} />));
    expect(order()).toEqual(['avatar', 'Jan Kowalski', 'avatar', 'Jan Kowalski']);
    expect(visibleContent(root.container)).toEqual(expect.arrayContaining(['Słuchawki Marshall', 'Fotel']));
    expect(visibleContent(root.container).filter(t => t === 'thumbnail')).toHaveLength(1);
    await act(async () => root.render(
      <ItemChatModal visible onOpenListing={jest.fn()} onClose={jest.fn()} currentUser={user} item={null} conversationId="thread" />
    ));
    expect(order()).toEqual(['Jan Kowalski', 'avatar']);
  } finally {
    await act(async () => root.unmount());
  }
}, 30000);

test.each([
  ['owner', 'Opinia po odbiorze'],
  ['peer', 'Potwierdź odbiorcę'],
])('one listing with the right action is above every message from %s', async (senderId, action) => {
  (ChatRepository.findConversation as jest.Mock).mockResolvedValue({ ok: true, data: conversation });
  const attachment = { itemId: 'item', senderId, senderName: 'Autor', listingTitle: 'Słuchawki Marshall',
    listingPhoto: 'https://example.com/listing.jpg' };
  (ChatRepository.fetchMessages as jest.Mock).mockResolvedValueOnce({ ok: true, data: [
    { ...attachment, id: 'm1', text: 'Czy są dostępne?' },
    { ...attachment, id: 'm2', text: 'Kiedy można odebrać?' },
    { id: 'm3', senderId: 'peer', text: 'Jutro' },
  ] });
  const root = createRoot();
  try {
    await act(async () => root.render(
      <ItemChatModal visible onOpenListing={jest.fn()} onClose={jest.fn()} currentUser={user} item={null} conversationId="thread" />
    ));
    const labels = visibleContent(root.container);
    const expected = ['Jan Kowalski', 'avatar', 'thumbnail', 'Słuchawki Marshall', action,
      'Czy są dostępne?', 'Kiedy można odebrać?', 'Jutro'];
    expect(labels.filter(label => expected.includes(label))).toEqual(expected);
  } finally {
    await act(async () => root.unmount());
  }
}, 30000);

test('keeps the previous listing above a full page of plain replies', async () => {
  (ChatRepository.findConversation as jest.Mock).mockResolvedValue({ ok: true, data: conversation });
  (ChatRepository.fetchMessages as jest.Mock).mockResolvedValueOnce({ ok: true, data:
    Array.from({ length: 100 }, (_, i) => ({ id: String(i), senderId: 'owner', text: 'Wiadomość ' + i })),
  });
  (ChatRepository.fetchListingSnapshot as jest.Mock).mockResolvedValueOnce({
    itemId: 'item', senderId: 'peer', listingTitle: 'Stół',
  });
  const root = createRoot();
  try {
    await act(async () => root.render(
      <ItemChatModal visible onOpenListing={jest.fn()} onClose={jest.fn()} currentUser={user} item={null} conversationId="thread" />
    ));
    const labels = visibleContent(root.container);
    expect(labels).toContain('Stół');
    expect(labels).toContain('Potwierdź odbiorcę');
    expect(ChatRepository.fetchListingSnapshot).toHaveBeenCalledWith('owner', 'thread');
  } finally {
    await act(async () => root.unmount());
  }
}, 30000);

test('opens the current offer by ID and keeps the conversation usable for unavailable items', async () => {
  (ChatRepository.findConversation as jest.Mock).mockResolvedValue({ ok: true, data: conversation });
  const fresh = { id: 'item', title: 'Nowa nazwa', status: 'active' };
  (fetchSingleItemFromCloud as jest.Mock)
    .mockResolvedValueOnce({ ok: true, data: null })
    .mockResolvedValueOnce({ ok: true, data: fresh });
  const open = jest.fn(() => true);
  const root = createRoot();
  try {
    await act(async () => root.render(
      <ItemChatModal visible onOpenListing={open} onClose={jest.fn()} currentUser={user} item={null} conversationId="thread" />
    ));
    const click = () => {
      const [button] = root.container.queryAll(node => node.props.accessibilityLabel === 'Zobacz ofertę Słuchawki Marshall');
      button.props.onClick({ nativeEvent: {}, currentTarget: 1, target: 1 });
    };
    await act(async () => click());
    expect(fetchSingleItemFromCloud).toHaveBeenCalledWith('item');
    expect(open).not.toHaveBeenCalled();
    expect(visibleContent(root.container)).toContain('Ta oferta nie jest już dostępna.');
    await act(async () => click());
    expect(open).toHaveBeenCalledWith(fresh);
    expect(visibleContent(root.container)).not.toContain('Ta oferta nie jest już dostępna.');
  } finally {
    await act(async () => root.unmount());
  }
}, 30000);
