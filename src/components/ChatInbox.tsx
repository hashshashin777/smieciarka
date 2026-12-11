import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ItemConversation } from '../types';
import { ChatRepository } from '../services/chatRepository';
import { formatRelativeTime } from '../utils/helpers';

interface ChatInboxProps {
  userId: string;
  itemId?: string;
  onSelect: (conversation: ItemConversation) => void;
}

export function ChatInbox({ userId, itemId, onSelect }: ChatInboxProps) {
  const [conversations, setConversations] = useState<ItemConversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let request = 0;
    async function refresh() {
      const currentRequest = ++request;
      const result = await ChatRepository.listConversations(userId, itemId);
      if (!active || currentRequest !== request) return;
      setError(result.ok ? null : result.error.message);
      setConversations(result.ok ? result.data : []);
    }
    void refresh();
    const unsubscribe = ChatRepository.subscribe({ recipientId: userId }, () => void refresh());
    const timer = setInterval(() => void refresh(), 15000);
    return () => {
      active = false;
      clearInterval(timer);
      unsubscribe();
    };
  }, [userId, itemId]);

  if (!conversations) return <ActivityIndicator style={styles.state} color="#059669" />;

  return (
    <FlatList
      data={conversations}
      keyExtractor={(conversation) => conversation.id}
      contentContainerStyle={styles.list}
      ListEmptyComponent={
        <Text style={styles.state} accessibilityRole={error ? 'alert' : undefined}>
          {error ?? 'Brak prywatnych rozmów. Możesz napisać do autora z poziomu ogłoszenia.'}
        </Text>
      }
      renderItem={({ item: conversation }) => {
        const name = userId === conversation.ownerId ? conversation.requesterName : conversation.ownerName;
        return (
          <Pressable
            onPress={() => onSelect(conversation)}
            accessibilityRole="button"
            accessibilityLabel={`Rozmowa z ${name} o ogłoszeniu ${conversation.itemTitle}`}
            style={styles.row}
          >
            <MaterialCommunityIcons name="account-outline" size={23} color="#059669" />
            <View style={styles.description}>
              <Text style={styles.title} numberOfLines={1}>{conversation.itemTitle}</Text>
              <Text style={styles.name} numberOfLines={1}>{name}</Text>
            </View>
            <Text style={styles.time}>{formatRelativeTime(conversation.createdAt)}</Text>
            <MaterialCommunityIcons name="chevron-right" size={20} color="#64748B" />
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 8 },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  description: { flex: 1 },
  title: { color: '#0F172A', fontSize: 15, fontWeight: '700' },
  name: { color: '#475569', marginTop: 3 },
  time: { color: '#64748B', fontSize: 12 },
  state: { padding: 20, color: '#475569', textAlign: 'center' },
});
