import {AdStrip} from './AdStrip';
import { useSettings } from '../hooks/useGlobalSettings';
import {useThemeStyles} from '../hooks/useThemeStyles';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, AppState,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import { ItemConversation, ItemMessage, PostItem, UserProfile } from '../types';
import { CHAT_PAGE_SIZE, ChatRepository, ChatTarget } from '../services/chatRepository';
import { threadListing, type ListingMessage, type ThreadListing } from '../utils/threadListings';
import { PickupAction } from './PickupAction';
import { ReadMessage } from '../hooks/useInboxCounts';
import { AccountAvatar } from './AccountAvatar';
import { chatPeer } from '../services/chatAvatars';
import { useChatAvatars } from '../hooks/useChatAvatars';
import { fetchSingleItemFromCloud } from '../services/supabase';
import { ListingThumbnail } from './ListingThumbnail';
import { ChatInbox } from './ChatInbox';

const ChatEnabled=React.createContext(true);
interface ItemChatModalProps {
  sendEnabled?: boolean;
  fromProfile?: boolean;
  visible: boolean;
  onClose: () => void;
  item: PostItem | null;
  conversationId: string | null;
  currentUser: UserProfile | null;
  onOpenListing: (item: PostItem) => boolean;
}

interface ChatHeaderProps {
  title: string;
  subtitle?: string;
  avatar?: React.ReactNode;
  listing?: React.ReactNode;
  onBack: () => void;
}

function ChatHeader({ title, subtitle, avatar, listing, onBack }: ChatHeaderProps) {
  const styles=useThemeStyles(baseStyles);
  const { width, fontScale } = useWindowDimensions();
  const compact = Math.min(width, 760) < 630 * fontScale;
  return (
    <View style={[styles.header, compact && styles.headerWrap]}>
      <Pressable onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="Wróć">
        <MaterialCommunityIcons name="arrow-left" size={24} color="#0F172A" />
      </Pressable>
      <View style={listing && !compact ? styles.headerPeer : styles.headerText}>
        <View style={styles.titleRow}>
          <Text style={styles.heading} numberOfLines={1}>{title}</Text>
          {avatar}
        </View>
        {subtitle ? <Text style={styles.subheading} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {listing && (
        <View style={compact ? styles.listingBelow : styles.listingBeside}>
          {listing}
        </View>
      )}
    </View>
  );
}

function ListingSummary({ listing, userId, onOpenListing }: {
  listing: ThreadListing;
  userId: string;
  onOpenListing: ItemChatModalProps['onOpenListing'];
}) {
  const styles = useThemeStyles(baseStyles);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, [listing.itemId]);

  async function openListing() {
    const id = listing.itemId;
    if (!id || opening) return;
    const current = ++request.current;
    setError('');
    setOpening(true);
    try {
      const result = await fetchSingleItemFromCloud(id);
      if (current !== request.current) return;
      if (!result.ok) {
        setError('Nie udało się pobrać oferty. Spróbuj ponownie.');
      } else if (result.data?.id !== id || !onOpenListing(result.data)) {
        setError('Ta oferta nie jest już dostępna.');
      }
    } catch {
      if (current === request.current) setError('Sprawdź połączenie i spróbuj ponownie.');
    } finally {
      if (current === request.current) setOpening(false);
    }
  }

  return (
    <View style={styles.summary}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={listing.itemId ? 'Zobacz ofertę ' + listing.title : listing.title}
        disabled={!listing.itemId || opening}
        onPress={openListing}
        style={styles.listingInfo}
      >
        <ListingThumbnail uri={listing.photo} size={40} />
        <Text style={styles.listingTitle} numberOfLines={2}>{listing.title}</Text>
        {opening ? <ActivityIndicator color="#059669" /> : listing.itemId && (
          <MaterialCommunityIcons name="chevron-right" size={20} color="#059669" />
        )}
      </Pressable>
      {listing.itemId && listing.senderId && (
        <PickupAction
          id={listing.itemId}
          sender={listing.senderId}
          mine={listing.senderId === userId}
        />
      )}
      {!!error && <Text style={styles.listingError} accessibilityRole="alert">{error}</Text>}
    </View>
  );
}

interface ThreadProps {
  onOpenListing: ItemChatModalProps['onOpenListing'];
  fromProfile?: boolean;
  userId: string;
  item: PostItem | null;
  initialId: string | null;
  onBack: () => void;
}

function PrivateThread({ onOpenListing, fromProfile, userId, item, initialId, onBack }: ThreadProps) {
  const styles=useThemeStyles(baseStyles);
  const globalConfig = useSettings();
  const enabled=React.useContext(ChatEnabled);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [conversation, setConversation] = useState<ItemConversation | null>(null);
  const [messages, setMessages] = useState<ItemMessage[]>([]);
  const [olderListing, setOlderListing] = useState<ListingMessage | null>(null);
  const [attach, setAttach] = useState(Boolean(item && !fromProfile));
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const pendingRef = useRef<{ id: string; text: string } | null>(null);
  const scrollRef = useRef<FlatList<ItemMessage>>(null);
  const markRead = React.useContext(ReadMessage);
  const latest = messages[messages.length - 1]?.id;
  useEffect(() => {
    if (!latest || loadError) return;
    const markVisible = () => {
      if (AppState.currentState === 'active') markRead(latest);
    };
    markVisible();
    const listener = AppState.addEventListener('change', markVisible);
    return () => listener.remove();
  }, [latest, loadError, markRead]);

  const itemId = item?.id;
  const ownerId = item?.userId;

  useEffect(() => {
    let active = true;
    const target = initialId ? { conversationId: initialId } : itemId ? { itemId } : null;
    if (!target) return;
    void ChatRepository.findConversation(userId, target, ownerId).then((result) => {
      if (!active) return;
      setLoading(false);
      if (!result.ok || (initialId && !result.data)) {
        setLoadError(result.ok ? 'Nie masz dostępu do tej rozmowy.' : result.error.message);
        return;
      }
      setConversation(result.data);
      setActiveId(result.data?.id ?? null);
    });
    return () => { active = false; };
  }, [initialId, itemId, ownerId, userId]);

  useEffect(() => {
    if (!activeId) return;
    let active = true;
    let request = 0;
    const conversationId = activeId;
    async function refresh() {
      const currentRequest = ++request;
      const result = await ChatRepository.fetchMessages(userId, conversationId);
      if (!active || currentRequest !== request) return;
      if (result.ok) {
        setMessages(result.data);
        setLoadError(null);
      } else {
        setLoadError(result.error.message);
        if (result.error.code === 'AUTH') setMessages([]);
      }
    }
    void refresh();
    const unsubscribe = ChatRepository.subscribe({ conversationId }, () => void refresh());
    const timer = setInterval(() => void refresh(), 15000);
    return () => {
      active = false;
      clearInterval(timer);
      unsubscribe();
    };
  }, [activeId, userId]);

  const needSnapshot = messages.length >= CHAT_PAGE_SIZE && !messages.some(message => message.listingTitle);
  useEffect(() => {
    if (!activeId || !needSnapshot) return;
    let active = true;
    void ChatRepository.fetchListingSnapshot(userId, activeId).then(snapshot => {
      if (active) setOlderListing(snapshot);
    });
    return () => { active = false; };
  }, [activeId, needSnapshot, userId]);

  async function send() {
    if(!enabled)return;
    const text = draft.trim();
    const target: ChatTarget | null = itemId && (attach || !activeId) ? { itemId } : activeId ? { conversationId: activeId } : null;
    if (!text || loading || loadError || sendingRef.current || !target) return;
    if (text.length > globalConfig.messageLength) {
      setSendError(`Limit wiadomości: ${globalConfig.messageLength} znaków.`);
      return;
    }
    sendingRef.current = true;
    setSending(true);
    setSendError(null);
    try {
      const pending = pendingRef.current;
      const id = pending?.text === text ? pending.id : Crypto.randomUUID();
      pendingRef.current = { id, text };
      const result = await ChatRepository.sendMessage(userId, target, id, text, ownerId, attach);
      if (!result.ok) {
        setSendError(result.error.message);
        return;
      }
      pendingRef.current = null;
      setAttach(false);
      setActiveId(result.data.conversationId);
      setMessages((previous) =>
        previous.some((message) => message.id === result.data.id) ? previous : [...previous, result.data]
      );
      setDraft('');
    } catch {
      setSendError('Nie udało się wysłać wiadomości. Spróbuj ponownie.');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  const peer = conversation ? chatPeer(conversation, userId)
    : ownerId && !loading && !loadError ? { id: ownerId, name: item?.authorName } : null;
  const avatars = useChatAvatars(userId, peer ? [peer.id] : [], !conversation && !activeId);
  const listing = React.useMemo(
    () => threadListing(conversation, fromProfile ? null : item, messages, olderListing),
    [conversation, fromProfile, item, messages, olderListing],
  );
  const canSend = enabled && !loading && !loadError && !sending;

  return (
    <>
      <ChatHeader
        title={peer?.name ?? item?.authorName ?? 'Prywatna rozmowa'}
        avatar={peer && (
          <AccountAvatar uri={avatars[peer.id]} name={peer.name ?? 'Sąsiad'} size={36} color="#059669" />
        )}
        listing={listing && <ListingSummary onOpenListing={onOpenListing} listing={listing} userId={userId} />}
        onBack={onBack}
      />
      <FlatList
        ref={scrollRef}
        data={messages}
        keyExtractor={(message) => message.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.messages}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={loading ? (
          <ActivityIndicator color="#059669" />
        ) : (
          <Text style={styles.notice}>{loadError ?? 'Napisz pierwszą wiadomość.'}</Text>
        )}
        renderItem={({ item: message }) => {
          const mine = message.senderId === userId;
          return (
            <View style={[styles.bubble, mine && styles.ownBubble]}>
              <Text style={styles.sender}>{mine ? 'Ty' : message.senderName}</Text>
              <Text style={styles.message}>{message.text}</Text>
            </View>
          );
        }}
      />
      {!enabled&&<Text style={styles.error}>Wysyłanie wiadomości jest wstrzymane. Możesz czytać wcześniejsze rozmowy.</Text>}
      {sendError || (loadError && messages.length > 0) ? (
        <Text style={styles.error} accessibilityRole="alert">{sendError ?? loadError}</Text>
      ) : null}
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="Napisz prywatną wiadomość…"
          placeholderTextColor="#64748B"
          maxLength={globalConfig.messageLength}
          editable={canSend}
          returnKeyType="send"
          onSubmitEditing={() => void send()}
          accessibilityLabel="Treść prywatnej wiadomości"
        />
        <Pressable
          style={[styles.send, (!canSend || !draft.trim()) && styles.disabled]}
          disabled={!canSend || !draft.trim()}
          onPress={() => void send()}
          accessibilityRole="button"
          accessibilityLabel="Wyślij prywatną wiadomość"
        >
          {sending ? <ActivityIndicator color="#FFFFFF" /> : <MaterialCommunityIcons name="send" size={20} color="#FFFFFF" />}
        </Pressable>
      </View>
    </>
  );
}

function ChatPanel({ onOpenListing, fromProfile, item, conversationId, userId, onClose }: Omit<ItemChatModalProps, 'visible' | 'currentUser'> & { userId: string }) {
  const styles=useThemeStyles(baseStyles);
  const [selection, setSelection] = useState(conversationId);
  const canStart = Boolean(item?.userId && item.userId !== userId);
  if (selection || canStart) {
    return (
      <PrivateThread
        onOpenListing={onOpenListing}
        fromProfile={fromProfile}
        key={selection ?? item?.id}
        userId={userId}
        item={selection ? null : item}
        initialId={selection}
        onBack={selection && !conversationId ? () => setSelection(null) : onClose}
      />
    );
  }
  return (
    <>
      <ChatHeader title="Prywatne rozmowy" subtitle={item?.title} onBack={onClose} />
      {item && !item.userId ? (
        <Text style={styles.notice}>Prywatna rozmowa jest dostępna przy ogłoszeniach dodanych z konta.</Text>
      ) : (
        <ChatInbox userId={userId} itemId={item?.id} onSelect={(thread) => setSelection(thread.id)} />
      )}
    </>
  );
}

export function ItemChatModal({ onOpenListing, sendEnabled=true,fromProfile, visible, onClose, item, conversationId, currentUser }: ItemChatModalProps) {
  const styles=useThemeStyles(baseStyles);
  if (!visible || !currentUser) return null;
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView style={styles.panel} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ChatEnabled.Provider value={sendEnabled}><ChatPanel
            onOpenListing={onOpenListing}
            fromProfile={fromProfile}
            key={currentUser.id + ':' + (conversationId ?? item?.id ?? 'inbox')}
            item={item}
            conversationId={conversationId}
            userId={currentUser.id}
            onClose={onClose}
          /></ChatEnabled.Provider>
          <AdStrip slot="chat"/>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  panel: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center', backgroundColor: '#FFFFFF' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  headerWrap: { flexWrap: 'wrap' },
  headerText: { flex: 1 },
  headerPeer: { maxWidth: '36%', flexShrink: 1 },
  listingBelow: { width: '100%' },
  listingBeside: { flex: 1, minWidth: 0, marginLeft: 10, paddingLeft: 14, borderLeftWidth: 1, borderColor: '#E2E8F0' },
  summary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  listingInfo: { flexDirection: 'row', flexBasis: 148, flexGrow: 1, flexShrink: 1, alignItems: 'center', gap: 8 },
  listingError: { width: '100%', color: '#B91C1C', fontSize: 13 },
  listingTitle: { flex: 1, color: '#0F172A', fontSize: 14, fontWeight: '700' },
  back: { padding: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heading: { flexShrink: 1, color: '#0F172A', fontSize: 18, fontWeight: '700' },
  subheading: { color: '#475569', marginTop: 3 },
  messages: { padding: 16, gap: 10, flexGrow: 1 },
  notice: { color: '#475569', textAlign: 'center', padding: 18 },
  bubble: { alignSelf: 'flex-start', maxWidth: '84%', borderRadius: 14, padding: 12, backgroundColor: '#F1F5F9' },
  ownBubble: { alignSelf: 'flex-end', backgroundColor: '#D1FAE5' },
  sender: { color: '#334155', fontWeight: '700', fontSize: 12, marginBottom: 4 },
  message: { color: '#0F172A', fontSize: 15 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  input: { flex: 1, minHeight: 44, paddingHorizontal: 12, color: '#0F172A', borderRadius: 10, backgroundColor: '#F1F5F9' },
  send: { padding: 12, borderRadius: 10, backgroundColor: '#047857' },
  disabled: { opacity: 0.45 },
  error: { paddingHorizontal: 14, paddingVertical: 8, color: '#B91C1C' },
});