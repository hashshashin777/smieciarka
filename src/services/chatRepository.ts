import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider, ItemConversation, ItemMessage } from '../types';
import { AppResult, fail, ok } from '../types/result';
import { supabase } from './supabase';
import type { ListingMessage } from '../utils/threadListings';

export const CHAT_PAGE_SIZE = 100;

const LEGACY_CHAT_PREFIX = 'smieciarka_chat_v2_';
const CONVERSATION_COLUMNS = 'id,item_id,item_title,owner_id,owner_name,requester_id,requester_name,created_at,listing:items(title,photo:photos->>0)';
const MESSAGE_COLUMNS = 'id,item_id,listing_title,listing_photo,conversation_id,sender_id,sender_name,sender_provider,text,created_at';
let subscriptionId = 0;

interface ConversationListing {
  title: string;
  photo: string | null;
}

interface CloudConversation {
  id: string;
  item_id: string | null;
  item_title: string;
  listing?: ConversationListing | ConversationListing[] | null;
  owner_id: string;
  owner_name: string;
  requester_id: string;
  requester_name: string;
  created_at: string;
}

interface CloudMessage {
  listing_title?: string;
  listing_photo?: string;
  id: string;
  item_id: string | null;
  conversation_id: string;
  sender_id: string;
  sender_name: string;
  sender_provider: AuthProvider;
  text: string;
  created_at: string;
}

export type ChatTarget = { itemId: string } | { conversationId: string };

function mapConversation(row: CloudConversation): ItemConversation {
  // PostgREST returns one object for this FK. The untyped client infers an array.
  const listing = Array.isArray(row.listing) ? row.listing[0] : row.listing;
  return {
    id: row.id,
    itemId: row.item_id,
    itemTitle: listing?.title || row.item_title,
    itemPhoto: listing?.photo ?? undefined,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    requesterId: row.requester_id,
    requesterName: row.requester_name,
    createdAt: row.created_at,
  };
}

function mapMessage(row: CloudMessage): ItemMessage {
  return {
    id: row.id,
    itemId: row.item_id,
    conversationId: row.conversation_id,
    listingTitle: row.listing_title,
    listingPhoto: row.listing_photo,
    senderId: row.sender_id,
    senderName: row.sender_name,
    senderProvider: row.sender_provider,
    text: row.text,
    createdAt: row.created_at,
  };
}

async function chatClient(userId: string) {
  if (!supabase) return fail('NOT_CONFIGURED', 'Prywatny czat wymaga połączenia z Supabase.');
  const { data, error } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (error || !user || user.id !== userId || user.is_anonymous) {
    return fail('AUTH', 'Zaloguj się, aby otworzyć prywatne rozmowy.');
  }
  return ok(supabase);
}

export const ChatRepository = {
  async listConversations(userId: string, itemId?: string): Promise<AppResult<ItemConversation[]>> {
    const client = await chatClient(userId);
    if (!client.ok) return client;
    const query = client.data.from('item_conversations').select(CONVERSATION_COLUMNS);
    if (itemId) query.eq('item_id', itemId);
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) return fail('NETWORK', 'Nie udało się wczytać rozmów.', error);
    return ok((data ?? []).map(mapConversation));
  },

  async findConversation(
    userId: string,
    target: ChatTarget,
    ownerId?: string
  ): Promise<AppResult<ItemConversation | null>> {
    const client = await chatClient(userId);
    if (!client.ok) return client;
    const query = client.data.from('item_conversations').select(CONVERSATION_COLUMNS);
    if ('conversationId' in target) {
      query.eq('id', target.conversationId);
    } else {
      if (!ownerId) return fail('VALIDATION', 'To ogłoszenie nie obsługuje prywatnego czatu.');
      if (!/^[a-f0-9-]{36}$/i.test(ownerId)) return fail('VALIDATION', 'Brak konta autora.');
      query.eq('item_id', target.itemId).eq('owner_id', ownerId).eq('requester_id', userId);
    }
    const { data, error } = await query.maybeSingle();
    if (error) return fail('NETWORK', 'Nie udało się wczytać rozmowy.', error);
    return ok(data ? mapConversation(data) : null);
  },

  async fetchMessages(userId: string, conversationId: string): Promise<AppResult<ItemMessage[]>> {
    const client = await chatClient(userId);
    if (!client.ok) return client;
    const { data, error } = await client.data
      .from('item_messages')
      .select(MESSAGE_COLUMNS)
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(CHAT_PAGE_SIZE);
    if (error) return fail('NETWORK', 'Nie udało się wczytać wiadomości.', error);
    return ok((data ?? []).reverse().map(mapMessage));
  },

  // A listing may have been attached long before the most recent page of text.
  async fetchListingSnapshot(userId: string, conversationId: string): Promise<ListingMessage | null> {
    const client = await chatClient(userId);
    if (!client.ok) return null;
    const { data: row, error } = await client.data
      .from('item_messages')
      .select('item_id,sender_id,listing_title,listing_photo')
      .eq('conversation_id', conversationId)
      .not('listing_title', 'is', null)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !row) return null;
    return {
      itemId: row.item_id, senderId: row.sender_id,
      listingTitle: row.listing_title, listingPhoto: row.listing_photo,
    };
  },

  async sendMessage(
    userId: string,
    target: ChatTarget,
    messageId: string,
    text: string,
    peer?: string,
    attach = false
  ): Promise<AppResult<ItemMessage>> {
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 1000) {
      return fail('VALIDATION', 'Wpisz wiadomość o długości od 1 do 1000 znaków.');
    }
    const client = await chatClient(userId);
    if (!client.ok) return client;
    const { data, error } = await client.data.rpc('send_member_message', {
      p_peer: peer ?? null,
      p_attach: attach,
      p_message_id: messageId,
      p_text: trimmed,
      ...('conversationId' in target
        ? { p_conversation_id: target.conversationId }
        : { p_item_id: target.itemId }),
    });
    if (error?.message === 'publication_paused') return fail('VALIDATION','Wysyłanie wiadomości jest wstrzymane.');
    if (error?.message === 'message_minute_limit') return fail('VALIDATION', 'Limit wiadomości na minutę. Spróbuj ponownie później.');
    if (error?.message === 'message_length_limit') return fail('VALIDATION', 'Wiadomość przekracza bieżący limit znaków.');
    if (error?.code === '42501') {
      return fail('AUTH', 'Nie masz dostępu do tej rozmowy.', error);
    }
    if (error || !data?.id || !data?.conversation_id) {
      return fail('NETWORK', 'Nie udało się wysłać wiadomości. Spróbuj ponownie.', error);
    }
    return ok(mapMessage(data as CloudMessage));
  },

  subscribe(
    filter: { conversationId: string } | { recipientId: string },
    onMessage: (conversationId: string) => void
  ): () => void {
    const client = supabase;
    if (!client) return () => {};
    const target = 'conversationId' in filter
      ? 'conversation_id=eq.' + filter.conversationId
      : 'recipient_id=eq.' + filter.recipientId;
    const channel = client.channel('private-chat-' + ++subscriptionId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'item_messages', filter: target },
        ({ new: row }) => {
          if ('recipientId' in filter && row.recipient_id !== filter.recipientId) return;
          if (typeof row.conversation_id === 'string') onMessage(row.conversation_id);
        })
      .subscribe();
    return () => { void client.removeChannel(channel); };
  },

  async clearAllLocalChats(): Promise<void> {
    const keys = await AsyncStorage.getAllKeys();
    const chatKeys = keys.filter((key) => key.startsWith(LEGACY_CHAT_PREFIX));
    if (chatKeys.length > 0) await AsyncStorage.multiRemove(chatKeys);
  },
};