import { SettingLabel } from './SettingLabel';
import { PlatformControls, type Restore } from './PlatformControls';
import React, { useState } from 'react';
import { Switch, StyleSheet, TextInput, Text, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { defaults, type Field } from '../utils/globalSettings';
import type { ConfigPanel } from '../hooks/useGlobalSettings';

import { SettingsHistory } from './SettingsHistory';
import { help, groups, differences, parseSettings, resetGroup } from '../utils/adminSettings';

const sections: Record<string, string> = {
  listings: 'Ogłoszenia',
  times: 'Ważność i przypomnienia',
  availability: 'Dostępność przedmiotów',
  limits: 'Limity ogłoszeń',
  map: 'Mapa',
  safety: 'Moderacja',
  booking: 'Rezerwacje',
  chat: 'Czat',
  alerts: 'Alerty radaru',
  ads: 'Banery',
};
export function AdminTimeControls({ config, section }: { config: ConfigPanel; section?: string }) {
  const { settings, revision, editable, online } = config;
  const [draft, setDraft] = useState<{ values: typeof settings; version: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const values = draft?.values ?? settings;
  const stale = draft !== null && draft.version !== revision;
  const diff = differences(settings, values);
  const changed = diff.length > 0;
  const [restorePlatform, setRestorePlatform] = useState<Restore | null>(null);
  const [query, setQuery] = useState('');
  const [info, setInfo] = useState<Field | null>(null);
  const [transfer, setTransfer] = useState(false);
  const [raw, setRaw] = useState('');
  const [feedback, setFeedback] = useState('');
  const needle = query.trim().toLocaleLowerCase('pl');
  const numeric = !section || !!sections[section];
  const matches = groups
    .filter((g) => !section || g.name === sections[section])
    .map((group) => ({
      ...group,
      visible: group.items.filter((f) =>
        (group.name + ' ' + f.label).toLocaleLowerCase('pl').includes(needle),
      ),
    }))
    .filter((g) => g.visible.length);
  const locked = !editable || !online || busy || stale;
  const replace = (next: typeof settings) => {
    if (!locked) {
      setFeedback('');
      setDraft({ values: next, version: revision });
    }
  };
  const change = (key: Field, value: number) => {
    setFeedback('');
    if (!locked)
      setDraft((prev) => ({
        values: { ...(prev?.values ?? settings), [key]: Math.round(value) },
        version: revision,
      }));
  };
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Parametry globalne · v{revision}</Text>
      <Text style={styles.note}>
        {!online
          ? 'Brak połączenia z konfiguracją.'
          : !editable
            ? 'Tylko podgląd. Zaloguj się na konto uprawnione do edycji.'
            : stale
              ? 'Nowsza wersja na serwerze. Cofnij zmiany i sprawdź wartości.'
              : 'WWW, Android i iOS · aktualizacja w ciągu minuty przy aktywnym połączeniu. Zapisane terminy pozostają bez zmian.'}
      </Text>
      {numeric && (
        <>
          <TextInput
            accessibilityLabel="Szukaj parametru"
            placeholder="Szukaj parametru lub sekcji"
            placeholderTextColor="#64748B"
            style={styles.input}
            value={query}
            onChangeText={setQuery}
          />
          {!matches.length && <Text style={styles.note}>Brak pasujących parametrów.</Text>}
          {matches.map(({ name, items, visible }) => (
            <View key={name}>
              <View style={styles.row}>
                <Text style={styles.title}>{name}</Text>
                {!locked && !query.trim() && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={'Przywróć domyślne: ' + name}
                    onPress={() => replace(resetGroup(values, defaults, items))}
                  >
                    <Text style={styles.link}>Reset sekcji</Text>
                  </TouchableOpacity>
                )}
              </View>
              {visible.map(({ key, label, min, max, unit }) => {
                const value = values[key];
                const text = !unit
                  ? value
                    ? 'Tak'
                    : 'Nie'
                  : value + ' ' + (unit === 'dni' && value === 1 ? 'dzień' : unit);
                return (
                  <View key={key} style={styles.group}>
                    <View style={styles.row}>
                      <Text style={styles.label}>{label}</Text>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={'Informacja: ' + label}
                        accessibilityState={{ expanded: info === key }}
                        style={styles.info}
                        onPress={() => setInfo(info === key ? null : key)}
                      >
                        <Text style={styles.icon}>i</Text>
                      </TouchableOpacity>
                      <Text style={styles.value}>{text}</Text>
                    </View>
                    {info === key && (
                      <View style={styles.bubble}>
                        <Text accessibilityLiveRegion="polite" style={styles.explain}>
                          {help[key]}
                        </Text>
                      </View>
                    )}
                    {!unit ? (
                      <Switch
                        accessibilityLabel={label}
                        disabled={locked}
                        value={!!value}
                        onValueChange={(v) => change(key, Number(v))}
                      />
                    ) : (
                      <>
                        <View style={styles.row}>
                          <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={'Zmniejsz: ' + label}
                            style={styles.step}
                            disabled={locked || value <= min}
                            onPress={() => change(key, value - 1)}
                          >
                            <Text style={styles.symbol}>−</Text>
                          </TouchableOpacity>
                          <Slider
                            style={styles.track}
                            disabled={locked}
                            minimumValue={min}
                            maximumValue={max}
                            step={1}
                            value={value}
                            onValueChange={(n) => change(key, n)}
                            accessibilityLabel={label}
                            accessibilityValue={{ min, max, now: value, text }}
                            minimumTrackTintColor="#047857"
                            maximumTrackTintColor="#CBD5E1"
                            thumbTintColor="#047857"
                          />
                          <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={'Zwiększ: ' + label}
                            style={styles.step}
                            disabled={locked || value >= max}
                            onPress={() => change(key, value + 1)}
                          >
                            <Text style={styles.symbol}>+</Text>
                          </TouchableOpacity>
                        </View>
                        <Text style={styles.note}>
                          {value !== defaults[key] ? 'Inne niż domyślne · ' : ''}Zakres {min}–{max} {unit} ·
                          standard {defaults[key]} {unit}
                        </Text>
                      </>
                    )}
                  </View>
                );
              })}
            </View>
          ))}
        </>
      )}
      {(!section || section === 'history') && editable && online && (
        <SettingsHistory
          key={revision}
          calendar={config.calendar}
          calendarLocked={changed || !!restorePlatform}
          restoreSlot={async (source, slot) => {
            setBusy(true);
            const ok = await config.restoreCalendar(slot, source, revision);
            setFeedback(ok ? 'Przywrócono harmonogram.' : 'Nie potwierdzono zmiany. Odśwież historię i sprawdź wersję ustawień.');
            setBusy(false);
          }}
          platforms={config.platforms}
          restorePlatform={(x) => setRestorePlatform({ ...x, revision })}
          restore={replace}
          undo={change}
          locked={locked}
        />
      )}
      {(!section || !!restorePlatform || ['features', 'messages', 'versions'].includes(section)) && (
        <PlatformControls
          section={restorePlatform ? undefined : section}
          key={restorePlatform ? JSON.stringify(restorePlatform) : 'normal'}
          config={config}
          restore={restorePlatform}
          onClear={() => setRestorePlatform(null)}
          blocked={changed || busy}
        />
      )}
      {(!section || section === 'history') && editable && (
        <View>
          <TouchableOpacity accessibilityRole="button" onPress={() => setTransfer(!transfer)}>
            <Text style={styles.link}>
              {transfer ? 'Zamknij import i eksport' : 'Import i eksport ustawień'}
            </Text>
          </TouchableOpacity>
          {transfer && (
            <>
              <SettingLabel style={styles.label} label="Kopia ustawień" description="Kopia zawiera tylko parametry globalne. Nie obejmuje platform, filtrów treści, grafik ani harmonogramu. Wczytanie pozwoli sprawdzić różnice przed zapisem." />
              <Text style={styles.note}>
                Eksport tworzy kopię zapisanej wersji. Skopiuj tekst i zachowaj go. Aby wczytać kopię, wklej
                ją poniżej. Zastąpi niezapisane zmiany w podglądzie.
              </Text>
              <TextInput
                style={styles.input}
                accessibilityLabel="Kopia ustawień"
                multiline
                editable={!locked}
                autoCorrect={false}
                autoCapitalize="none"
                value={raw}
                onChangeText={setRaw}
              />
              <View style={styles.row}>
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={locked}
                  onPress={() => setRaw(JSON.stringify(settings))}
                >
                  <Text style={styles.link}>Eksportuj tekst</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={locked || !parseSettings(raw)}
                  onPress={() => {
                    const data = parseSettings(raw);
                    if (data) replace(data);
                  }}
                >
                  <Text style={styles.link}>Wczytaj do podglądu</Text>
                </TouchableOpacity>
              </View>
              {!!raw && !parseSettings(raw) && (
                <Text style={styles.note}>Nieprawidłowa kopia. Sprawdź kompletność i zakres wartości.</Text>
              )}
            </>
          )}
        </View>
      )}
      {changed && (
        <View style={styles.bubble}>
          <Text style={styles.title}>Zmiany dla wszystkich użytkowników ({diff.length})</Text>
          {diff.map(({ key, label, unit }) => (
            <Text key={key} style={styles.note}>
              {label} · {settings[key]} → {values[key]} {unit}
            </Text>
          ))}
          <Text style={styles.note}>
            Zapis zmieni zasady działania aplikacji również na innych urządzeniach.
          </Text>
        </View>
      )}
      {!!feedback && (
        <Text accessibilityLiveRegion="polite" style={styles.note}>
          {feedback}
        </Text>
      )}
      {(numeric || changed) && (
        <>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={locked || !changed}
            style={[styles.save, (locked || !changed) && styles.inactive]}
            onPress={async () => {
              setBusy(true);
              try {
                if (await config.save(values, revision)) {
                  setDraft(null);
                  setFeedback('Zapis potwierdzony przez serwer.');
                } else setFeedback('Nie potwierdzono zapisu. Sprawdź połączenie i wersję ustawień.');
              } finally {
                setBusy(false);
              }
            }}
          >
            <Text style={styles.white}>{changed ? 'Zapisz dla wszystkich' : 'Brak zmian do zapisania'}</Text>
          </TouchableOpacity>
          <View style={styles.row}>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                setDraft(null);
                setFeedback('');
              }}
            >
              <Text style={styles.link}>Cofnij zmiany</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={locked}
              onPress={() =>
                replace(
                  section && numeric
                    ? resetGroup(
                        values,
                        defaults,
                        matches.flatMap((g) => g.items),
                      )
                    : defaults,
                )
              }
            >
              <Text style={styles.link}>
                {section && numeric ? 'Przywróć domyślne w sekcji' : 'Przywróć domyślne'}
              </Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    padding: 12,
    borderWidth: 1,
    borderColor: '#94A3B8',
    borderRadius: 12,
    color: '#0F172A',
    marginVertical: 12,
    maxHeight: 170,
  },
  bubble: { padding: 14, backgroundColor: '#ECFDF5', borderRadius: 14, marginVertical: 6 },
  explain: { color: '#064E3B', fontSize: 15, lineHeight: 22 },
  info: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  icon: {
    color: '#047857',
    fontSize: 14,
    fontWeight: '700',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#047857',
    width: 20,
    height: 20,
    lineHeight: 18,
    textAlign: 'center',
  },
  box: { paddingTop: 16 },
  title: { color: '#0F172A', fontSize: 17, fontWeight: '700', marginBottom: 6 },
  note: { color: '#475569', fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  group: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderColor: '#E2E8F0' },
  label: { flex: 1, color: '#1E293B', fontWeight: '600', fontSize: 15 },
  value: { marginLeft: 8, color: '#065F46', fontWeight: '700', fontSize: 16 },
  track: { flex: 1, height: 48, marginHorizontal: 6 },
  step: {
    height: 48,
    width: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
  },
  symbol: { fontSize: 22, color: '#065F46' },
  save: { padding: 14, borderRadius: 12, backgroundColor: '#047857', marginTop: 18 },
  inactive: { backgroundColor: '#64748B' },
  white: { color: '#FFF', fontWeight: '700', textAlign: 'center' },
  link: { fontSize: 14, color: '#047857', paddingVertical: 15, fontWeight: '600' },
});