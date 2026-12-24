import React, { act } from 'react';
import { createRoot, type TestNode } from 'test-renderer';
import { ChatInbox } from '../components/ChatInbox';
import { ItemChatModal } from '../components/ItemChatModal';
import { ChatRepository } from '../services/chatRepository';

jest.mock('../services/chatRepository', () => ({
  ChatRepository: {
    subscribe: jest.fn(() => () => {}),
    listConversations: jest.fn(), findConversation: jest.fn(),
    fetchMessages: jest.fn(async () => ({ ok: true, data: [] })),
  },
}));
jest.mock('../services/supabase', () => ({
  supabase: { rpc: jest.fn(async () => ({ data: [{peer_id: 'peer', avatar: 'portrait.jpg'}] })) },
}));
jest.mock('../components/AdStrip', () => ({ AdStrip: () => null }));
jest.mock('../components/PickupAction', () => ({ PickupAction: () => null }));
jest.mock('../hooks/useGlobalSettings', () => ({ useSettings: () => ({ messageLength: 300 }) }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'Gradient' }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('../utils/helpers', () => ({ formatRelativeTime: () => '1 min' }));

const conversation = {
  id: 'thread', ownerId: 'owner', ownerName: 'Ja', requesterId: 'peer', requesterName: 'Jan Kowalski',
};
const user = { id: 'owner', name: 'Ja', email: '', provider: 'email' as const, createdAt: '' };

function visibleContent(node: TestNode): string[] {
  if (typeof node === 'string') return [node];
  if (JSON.stringify(node.props.source)?.includes('portrait.jpg')) return ['avatar'];
  return node.children.flatMap(visibleContent);
}

test('avatar comes before the name in the list and after the name in the thread', async () => {
  (ChatRepository.listConversations as jest.Mock).mockResolvedValue({ ok: true, data: [conversation] });
  (ChatRepository.findConversation as jest.Mock).mockResolvedValue({ ok: true, data: conversation });
  const root = createRoot();
  const order = () => visibleContent(root.container).filter(t => t === 'Jan Kowalski' || t === 'avatar');
  try {
    await act(async () => root.render(<ChatInbox userId="owner" onSelect={jest.fn()} />));
    expect(order()).toEqual(['avatar', 'Jan Kowalski']);
    await act(async () => root.render(
      <ItemChatModal visible onClose={jest.fn()} currentUser={user} item={null} conversationId="thread" />
    ));
    expect(order()).toEqual(['Jan Kowalski', 'avatar']);
  } finally {
    await act(async () => root.unmount());
  }
}, 30000);
