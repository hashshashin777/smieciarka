import React from 'react';
import { Text } from 'react-native';
import type { PostItem } from '../types';
import { useSettings } from '../hooks/useGlobalSettings';
import { availability } from '../utils/availability';

export const AvailabilityTime = React.createContext(0);
export function AvailabilityBadge({ item }: { item: PostItem }) {
  const state = availability(item, useSettings(), React.useContext(AvailabilityTime));
  if (!state.highlight && !state.due) return null;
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
        backgroundColor: state.highlight ? '#D1FAE5' : '#FEF3C7',
        color: state.highlight ? '#065F46' : '#854D0E',
      }}
    >
      {state.highlight ? '✓ Potwierdzono na miejscu' : 'Czy nadal stoi? Sprawdź na miejscu'}
    </Text>
  );
}
