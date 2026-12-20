import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

type Props = { name?: string; size?: number; uri?: string | null; desktop?: boolean; color: string };

export function AccountAvatar({ uri, desktop, color, name, size = 43.2 }: Props) {
  const [failedUri, setFailedUri] = useState<string>();
  const inset = size > 60 ? 4 : 2.5;
  const inner = { width: size - 2 * inset, height: size - 2 * inset, borderRadius: size / 2 - inset };
  const shape = { width: size, height: size, borderRadius: size / 2, flexShrink: 0 };
  const frame = (content: React.ReactNode) => (
    <LinearGradient
      colors={['#147A80', '#002F34', '#001D21']}
      start={{ x: 0, y: 0 }}
      end={{ x: 0.85, y: 1 }}
      style={[shape, { padding: inset }]}
    >
      {content}
    </LinearGradient>
  );
  if (!uri || failedUri === uri) {
    if (name) {
      const parts = (name.includes('@') ? 'Sąsiad' : name)
        .trim()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);
      const initials = (
        parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0]?.slice(0, 2) || 'S'
      ).toLocaleUpperCase('pl');
      return frame(
        <View style={[inner, styles.placeholder]} accessible={false}>
          <Text style={{ color: '#064E3B', fontWeight: '800', fontSize: size * 0.38 }}>{initials}</Text>
        </View>,
      );
    }
    return (
      <MaterialCommunityIcons
        name={desktop ? 'account-edit-outline' : 'account-outline'}
        size={28.8}
        color={color}
      />
    );
  }
  return frame(
    <Image
      accessible={false}
      source={{ uri }}
      resizeMode="cover"
      style={inner}
      onError={() => setFailedUri(uri)}
    />,
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: '#A7F3D0',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
