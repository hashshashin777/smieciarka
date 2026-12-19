import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { defaults, fields, type Field } from '../utils/globalSettings';
import type { ConfigPanel } from '../hooks/useGlobalSettings';

const headings: Record<string,string> = {
  autoExpireHours: 'Ważność i przypomnienia', guestDaily: 'Limity ogłoszeń', voteThreshold: 'Moderacja',
  radiusKm: 'Mapa', messageLength: 'Czat', quietStart: 'Alerty radaru', bannerIntervalSeconds: 'Banery',
};

export function AdminTimeControls({ config }: { config: ConfigPanel }) {
  const { settings, revision, editable, online } = config;
  const [draft, setDraft] = useState<{values: typeof settings; version: number} | null>(null);
  const [busy, setBusy] = useState(false);
  const values = draft?.values ?? settings;
  const stale = draft !== null && draft.version !== revision;
  const changed = fields.some(({key}) => settings[key] !== values[key]);
  const locked = !editable || !online || busy || stale;
  const change = (key: Field, value: number) => {
    if (!locked) setDraft(prev => ({values: {...(prev?.values ?? settings), [key]: Math.round(value)}, version:revision}));
  };
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Parametry globalne · v{revision}</Text>
      <Text style={styles.note}>{!online ? 'Brak połączenia z konfiguracją.' : !editable ? 'Tylko podgląd. Zaloguj się na konto uprawnione do edycji.' : stale ? 'Nowsza wersja na serwerze. Cofnij zmiany i sprawdź wartości.' : 'WWW, Android i iOS · aktualizacja w ciągu minuty przy aktywnym połączeniu. Zapisane terminy pozostają bez zmian.'}</Text>
      {fields.map(({ key, label, min, max, unit }) => {
        const value = values[key];
        const text = value + ' ' + (unit === 'dni' && value === 1 ? 'dzień' : unit);
        return (
          <View key={key} style={styles.group}>
            {headings[key] && <Text style={styles.title}>{headings[key]}</Text>}
            <View style={styles.row}>
              <Text style={styles.label}>{label}</Text>
              <Text style={styles.value}>{text}</Text>
            </View>
            <View style={styles.row}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Zmniejsz: ' + label}
                style={styles.step} disabled={locked || value <= min} onPress={() => change(key, value - 1)}>
                <Text style={styles.symbol}>−</Text>
              </TouchableOpacity>
              <Slider style={styles.track} disabled={locked} minimumValue={min} maximumValue={max} step={1}
                value={value} onValueChange={n => change(key, n)}
                accessibilityLabel={label} accessibilityValue={{ min, max, now: value, text }}
                minimumTrackTintColor="#047857" maximumTrackTintColor="#CBD5E1" thumbTintColor="#047857" />
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Zwiększ: ' + label}
                style={styles.step} disabled={locked || value >= max} onPress={() => change(key, value + 1)}>
                <Text style={styles.symbol}>+</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.note}>Zakres {min}–{max} {unit} · standard {defaults[key]} {unit}</Text>
          </View>
        );
      })}
      <TouchableOpacity accessibilityRole="button" disabled={locked || !changed}
        style={[styles.save, (locked || !changed) && styles.inactive]} onPress={async () => { setBusy(true); try { if (await config.save(values, revision)) setDraft(null); } finally { setBusy(false); } }}>
        <Text style={styles.white}>{changed ? 'Zapisz dla wszystkich' : 'Brak zmian do zapisania'}</Text>
      </TouchableOpacity>
      <View style={styles.row}>
        <TouchableOpacity accessibilityRole="button" onPress={() => setDraft(null)}>
          <Text style={styles.link}>Cofnij zmiany</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" disabled={locked} onPress={() => setDraft({ values: defaults, version: revision })}>
          <Text style={styles.link}>Przywróć domyślne</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingTop: 16 },
  title: { color: '#0F172A', fontSize: 17, fontWeight: '700', marginBottom: 6 },
  note: { color: '#475569', fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  group: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderColor: '#E2E8F0' },
  label: { flex: 1, color: '#1E293B', fontWeight: '600', fontSize: 15 },
  value: { marginLeft: 8, color: '#065F46', fontWeight: '700', fontSize: 16 },
  track: { flex: 1, height: 48, marginHorizontal: 6 },
  step: { height: 48, width: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 12, backgroundColor: '#ECFDF5' },
  symbol: { fontSize: 22, color: '#065F46' },
  save: { padding: 14, borderRadius: 12, backgroundColor: '#047857', marginTop: 18 },
  inactive: { backgroundColor: '#64748B' },
  white: { color: '#FFF', fontWeight: '700', textAlign: 'center' },
  link: { fontSize: 14, color: '#047857', paddingVertical: 15, fontWeight: '600' },
});
