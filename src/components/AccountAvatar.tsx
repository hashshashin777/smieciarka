import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

type Props = { name?: string; size?: number; uri?: string | null; desktop?: boolean; color: string };

export function AccountAvatar({ uri, desktop, color, name, size = 43.2 }: Props) {
  const [failedUri, setFailedUri] = useState<string>();
  const shape = { width: size, height: size, borderRadius: size / 2, flexShrink: 0 };
  if (!uri || failedUri === uri) {
    if (name) {
      const parts = (name.includes('@') ? 'Sąsiad' : name)
        .trim()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);
      const initials = (
        parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0]?.slice(0, 2) || 'S'
      ).toLocaleUpperCase('pl');
      return (
        <View style={[shape, styles.placeholder]} accessible={false}>
          <Text style={{ color: '#064E3B', fontWeight: '800', fontSize: size * 0.38 }}>{initials}</Text>
        </View>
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
  return (
    <Image
      accessible={false}
      source={{ uri }}
      resizeMode="cover"
      style={[shape, styles.avatar]}
      onError={() => setFailedUri(uri)}
    />
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: '#A7F3D0',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  avatar: { borderWidth: 2.4, borderColor: '#BEC3C7' },
});
