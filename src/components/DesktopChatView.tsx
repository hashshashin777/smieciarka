import {useThemeStyles} from '../hooks/useThemeStyles';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ItemConversation, UserProfile } from '../types';
import { ChatInbox } from './ChatInbox';

interface DesktopChatViewProps {
  currentUser: UserProfile | null;
  accountsEnabled: boolean;
  onOpenAuth: () => void;
  onOpenConversation: (conversation: ItemConversation) => void;
}

export function DesktopChatView({
  currentUser,
  accountsEnabled,
  onOpenAuth,
  onOpenConversation,
}: DesktopChatViewProps) {
  const styles=useThemeStyles(baseStyles);
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <MaterialCommunityIcons name="chat-processing-outline" size={26} color="#059669" />
        <Text style={styles.title}>Prywatne rozmowy</Text>
      </View>
      {currentUser ? (
        <ChatInbox key={currentUser.id} userId={currentUser.id} onSelect={onOpenConversation} />
      ) : accountsEnabled ? (
        <Pressable style={styles.login} onPress={onOpenAuth} accessibilityRole="button">
          <Text style={styles.loginText}>Zaloguj się, aby otworzyć wiadomości</Text>
        </Pressable>
      ) : (
        <Text style={styles.state}>Prywatny czat jest dostępny przy włączonych kontach.</Text>
      )}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    minHeight: 420,
    maxHeight: 660,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  title: { fontSize: 20, fontWeight: '700', color: '#0F172A' },
  login: { alignSelf: 'flex-start', margin: 18, padding: 12, borderRadius: 10, backgroundColor: '#D1FAE5' },
  loginText: { color: '#065F46', fontWeight: '700' },
  state: { padding: 18, color: '#475569' },
});
