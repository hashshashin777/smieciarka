import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { readTimes, timeControls, timeDefaults, type TimeKey, type TimeSettings } from '../utils/timeSettings';

type Props = { settings: TimeSettings; save: (values: TimeSettings) => void };

export function AdminTimeControls({ settings, save }: Props) {
  const [values, setValues] = useState(() => readTimes(settings));
  const changed = timeControls.some(({ key }) => values[key] !== settings[key]);
  const change = (key: TimeKey, value: number) =>
    setValues(prev => ({ ...prev, [key]: Math.round(value) }));

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Czas ogłoszeń i przypomnienia</Text>
      <Text style={styles.note}>Na tym urządzeniu. Nowe czasy dotyczą kolejnych publikacji, przywróceń i przedłużeń. Zapisane terminy pozostają bez zmian.</Text>
      {timeControls.map(({ key, label, max, unit }) => {
        const value = values[key];
        const text = value + ' ' + (unit === 'dni' && value === 1 ? 'dzień' : unit);
        return (
          <View key={key} style={styles.group}>
            <View style={styles.row}>
              <Text style={styles.label}>{label}</Text>
              <Text style={styles.value}>{text}</Text>
            </View>
            <View style={styles.row}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Zmniejsz: ' + label}
                style={styles.step} disabled={value <= 1} onPress={() => change(key, value - 1)}>
                <Text style={styles.symbol}>−</Text>
              </TouchableOpacity>
              <Slider style={styles.track} minimumValue={1} maximumValue={max} step={1}
                value={value} onValueChange={n => change(key, n)}
                accessibilityLabel={label} accessibilityValue={{ min: 1, max, now: value, text }}
                minimumTrackTintColor="#047857" maximumTrackTintColor="#CBD5E1" thumbTintColor="#047857" />
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Zwiększ: ' + label}
                style={styles.step} disabled={value >= max} onPress={() => change(key, value + 1)}>
                <Text style={styles.symbol}>+</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.note}>Zakres 1–{max} {unit} · standard {timeDefaults[key]} {unit}</Text>
          </View>
        );
      })}
      <TouchableOpacity accessibilityRole="button" disabled={!changed}
        style={[styles.save, !changed && styles.inactive]} onPress={() => save(values)}>
        <Text style={styles.white}>{changed ? 'Zapisz ustawienia czasu' : 'Brak zmian do zapisania'}</Text>
      </TouchableOpacity>
      <View style={styles.row}>
        <TouchableOpacity accessibilityRole="button" onPress={() => setValues(readTimes(settings))}>
          <Text style={styles.link}>Cofnij zmiany</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={() => setValues({ ...timeDefaults })}>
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
