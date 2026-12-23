import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { badgeText } from '../utils/inboxCounts';

export function CountBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <View pointerEvents="none" style={styles.badge}>
      <Text maxFontSizeMultiplier={1.1} style={styles.number}>{badgeText(count)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute', top: -8, right: -9, minWidth: 18, minHeight: 18,
    paddingHorizontal: 3, borderRadius: 12, borderWidth: 1, borderColor: '#FFF',
    backgroundColor: '#BE123C', alignItems: 'center', justifyContent: 'center',
  },
  number: { color: '#FFF', fontSize: 11, lineHeight: 15, fontWeight: '800' },
});

