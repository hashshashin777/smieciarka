import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useThemeStyles } from '../hooks/useThemeStyles';

export function ListingThumbnail({ uri, size }: { uri?: string; size: number }) {
  const styles = useThemeStyles(baseStyles);
  const [failed, setFailed] = useState<string>();
  const frame = [styles.frame, { width: size, height: size }];
  if (!uri?.startsWith('https://') || failed === uri) {
    return (
      <View style={frame}>
        <MaterialCommunityIcons name="image-outline" size={size * 0.6} color="#64748B" />
      </View>
    );
  }
  return (
    <Image source={{ uri }} style={frame} resizeMode="cover" accessible={false} onError={() => setFailed(uri)} />
  );
}

const baseStyles = StyleSheet.create({
  frame: { borderRadius: 8, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
});
