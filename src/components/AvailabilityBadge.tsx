import React from 'react';
import { Text } from 'react-native';
import type { PostItem } from '../types';
import { useSettings } from '../hooks/useGlobalSettings';
import { liveLabel } from '../utils/availability';

export const AvailabilityTime = React.createContext(0);
export function AvailabilityBadge({ item }: { item: PostItem }) {
  const label = liveLabel(item, useSettings(), React.useContext(AvailabilityTime));
  if (!label) return null;
  const positive = label.startsWith('LIVE');
  return (
    <Text
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 4,
        marginVertical: 3,
        borderRadius: 8,
        fontSize: 12,
        fontWeight: '700',
        backgroundColor: positive ? '#D1FAE5' : '#FEF3C7',
        color: positive ? '#065F46' : '#854D0E',
      }}
    >
      {label}
    </Text>
  );
}
