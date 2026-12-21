import { RadarStats } from './RadarResults';
import { SettingLabel } from './SettingLabel';
import { PlatformControls, type Restore } from './PlatformControls';
import React, { useState } from 'react';
import { StyleSheet, TextInput, Text, TouchableOpacity, View } from 'react-native';
import { AdminSettingCards } from './AdminSettingCards';
import { settingCards, displayValue } from '../utils/settingCards';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { defaults, type Field } from '../utils/globalSettings';
import type { ConfigPanel } from '../hooks/useGlobalSettings';

import { SettingsHistory } from './SettingsHistory';
import { groups, differences, parseSettings, resetGroup } from '../utils/adminSettings';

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
  const [search, setSearch] = useState({ section, text: '' });
  const query = search.section === section ? search.text : '';
  const setQuery = (text: string) => setSearch({ section, text });
  const [transfer, setTransfer] = useState(false);
  const [raw, setRaw] = useState('');
  const [feedback, setFeedback] = useState('');
  const needle = query.trim().toLocaleLowerCase('pl');
  const numeric = !section || !!sections[section];
  const matches = groups
    .filter(g => !section || g.name === sections[section])
    .map(g => ({ ...g, cards: settingCards(g.items, g.name.toLocaleLowerCase('pl').includes(needle) ? '' : needle) }))
    .filter(g => g.cards.length > 0);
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
      {(!online || !editable || stale) && (
        <Text style={styles.warning}>
          {!online ? 'Brak połączenia z konfiguracją.' : !editable
            ? 'Tylko podgląd. Zaloguj się na konto uprawnione do edycji.'
            : 'Nowsza wersja na serwerze. Cofnij zmiany i sprawdź wartości.'}
        </Text>
      )}
      {online && editable && (!section || section==='alerts') && !needle && <RadarStats/>}
      {numeric && (
        <>
          <View style={styles.search}>
            <MaterialCommunityIcons name="magnify" size={21} color="#52726A" />
            <TextInput accessibilityLabel="Szukaj parametru" placeholder={section ? 'Szukaj w tej sekcji' : 'Szukaj w ustawieniach'}
              placeholderTextColor="#607971" style={styles.searchText} value={query} onChangeText={setQuery} />
            {!!query && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Wyczyść wyszukiwanie"
              style={styles.clear} onPress={() => setQuery('')}>
              <MaterialCommunityIcons name="close-circle" size={20} color="#5C756D" />
            </TouchableOpacity>}
          </View>
          {!!matches.length && (
            <Text style={styles.note}>
              Dotknij liczby, aby wpisać wartość lub wybrać ją z listy. „Zastosuj” zmienia podgląd. Aby wprowadzić zmiany, wybierz „Zapisz dla wszystkich”.
            </Text>
          )}
          {!matches.length && <Text style={styles.note}>Brak pasujących parametrów.</Text>}
          {matches.map(({ name, cards }) => (
            <View key={name} style={styles.section}>
              {!section && <Text style={styles.title}>{name}</Text>}
              <AdminSettingCards cards={cards} values={values} saved={settings} locked={locked} change={change} />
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
          {diff.map(field => (
            <Text key={field.key} style={styles.note}>
              {field.label} · {displayValue(field, settings[field.key])} → {displayValue(field, values[field.key])}
            </Text>
          ))}
          <Text style={styles.note}>
            Zmiany trafią na WWW, Androida i iOS w ciągu minuty od zapisu.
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
            <Text style={[styles.white,(locked || !changed) && {color:'#49645A'}]}>{busy ? 'Zapisywanie…' : changed ? 'Zapisz dla wszystkich' : 'Brak zmian do zapisania'}</Text>
          </TouchableOpacity>
          <View style={styles.row}>
            {(changed || stale) && <TouchableOpacity
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                setDraft(null);
                setFeedback('');
              }}
            >
              <Text style={styles.link}>Cofnij zmiany</Text>
            </TouchableOpacity>}
            <TouchableOpacity
              accessibilityRole="button"
              disabled={locked}
              onPress={() =>
                replace(
                  section && numeric
                    ? resetGroup(
                        values,
                        defaults,
                        groups.filter(g => g.name === sections[section]).flatMap(g => g.items),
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
  search: { flexDirection:'row',alignItems:'center',paddingHorizontal:13,gap:9,borderRadius:14,backgroundColor:'white',borderWidth:1,borderColor:'#DBE6E2',marginBottom:15 },
  searchText: { flex:1,color:'#173E32',fontSize:15,minHeight:46 },
  clear: { width:44,height:44,alignItems:'center',justifyContent:'center' },
  section: { marginBottom:14 },
  warning: { color:'#824312',backgroundColor:'#FFF2DD',padding:12,borderRadius:12,marginBottom:12 },
  box: { width: '100%', maxWidth: 1120, alignSelf: 'center' },
  title: { color: '#0F172A', fontSize: 17, fontWeight: '700', marginBottom: 6 },
  note: { color: '#475569', fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  label: { color: '#1E293B', fontWeight: '600', fontSize: 15 },
  save: { padding: 14, borderRadius: 12, backgroundColor: '#047857', marginTop: 18 },
  inactive: { backgroundColor: '#E4EDE9' },
  white: { color: '#FFF', fontWeight: '700', textAlign: 'center' },
  link: { fontSize: 14, color: '#047857', paddingVertical: 15, fontWeight: '600' },
});