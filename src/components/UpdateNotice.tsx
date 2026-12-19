import React, { useState } from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { Options } from '../utils/platformSettings';

export function UpdateNotice({
  options,
  required,
  refresh,
}: {
  options: Options;
  required: boolean;
  refresh: () => Promise<void>;
}) {
  const [failed, setFailed] = useState(false);
  const [skipped, skip] = useState('');
  if (!required && skipped === options.suggestedVersion) return null;
  return (
    <View style={styles.box}>
      <Text accessibilityRole="header" style={styles.title}>
        {required ? 'Wymagana aktualizacja' : 'Dostępna aktualizacja'}
      </Text>
      <Text style={styles.text}>
        {required
          ? 'Aby korzystać z Wystawki, zainstaluj wersję ' + options.minimumVersion + ' lub nowszą.'
          : 'Zalecamy wersję ' + options.suggestedVersion + ' lub nowszą.'}
      </Text>
      <View style={styles.actions}>
        <TouchableOpacity
          accessibilityRole="link"
          onPress={() => {
            setFailed(false);
            void Linking.openURL(options.storeUrl).catch(() => setFailed(true));
          }}
        >
          <Text style={styles.action}>Otwórz sklep</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => (required ? void refresh() : skip(options.suggestedVersion))}
        >
          <Text style={styles.action}>{required ? 'Sprawdź ponownie' : 'Później'}</Text>
        </TouchableOpacity>
      </View>
      {failed && (
        <Text selectable style={styles.text}>
          Nie udało się otworzyć sklepu. Skopiuj adres {options.storeUrl}
        </Text>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  box: { backgroundColor: '#F0FDF4', padding: 16 },
  title: { color: '#064E3B', fontWeight: '700', fontSize: 18 },
  text: { color: '#334155', marginTop: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  action: { color: '#047857', fontWeight: '700', paddingVertical: 12 },
});
