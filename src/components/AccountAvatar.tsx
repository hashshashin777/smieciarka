import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Image, StyleSheet } from 'react-native';

type Props = { uri?: string | null; desktop?: boolean; color: string };

export function AccountAvatar({ uri, desktop, color }: Props) {
  const [failedUri, setFailedUri] = useState<string>();
  if (!uri || failedUri === uri) {
    return (
      <MaterialCommunityIcons
        name={desktop ? 'account-edit-outline' : 'account-outline'}
        size={24}
        color={color}
      />
    );
  }
  return (
    <Image
      accessible={false}
      source={{ uri }}
      resizeMode="cover"
      style={styles.avatar}
      onError={() => setFailedUri(uri)}
    />
  );
}

const styles = StyleSheet.create({
  avatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 3, borderColor: '#FFFFFF' },
});
