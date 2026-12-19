import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { supabase } from '../services/supabase';
import { SettingLabel } from './SettingLabel';

type Review = { id: string; title: string; description: string; why: string; photos: string[] };
type State = { words: string; domains: string; version: number; queue: Review[] };
const fields = [
  [
    'words',
    'Zakazane słowa i frazy',
    'Wpisz jedno słowo lub frazę w każdym wierszu. Po włączeniu filtra takie treści zostaną odrzucone. Pusta lista niczego nie blokuje.',
  ],
  [
    'domains',
    'Zablokowane domeny',
    'Podaj jeden adres w wierszu, np. przyklad.pl, bez https:// i ścieżki. Blokada obejmuje też podstrony i subdomeny w ofertach, na tablicy i w czacie. Działa również po zezwoleniu na inne linki.',
  ],
] as const;
export function ReviewControls({ queue = false, onChange }: { queue?: boolean; onChange?: () => void }) {
  const [data, set] = useState<State>();
  const [busy, wait] = useState(false);
  const [message, tell] = useState('');
  const [confirm, ask] = useState('');
  async function run(args: Record<string, unknown> = {}, after?: () => void) {
    wait(true);
    tell('');
    try {
      if (!supabase) throw Error();
      const { data: result, error } = await supabase.rpc('review_console', args);
      if (error || !Array.isArray(result?.queue)) throw Error(error?.message);
      set(result);
      ask('');
      if (args.decision) after?.();
      if (Object.keys(args).length) tell('Zapis potwierdzony przez serwer.');
    } catch (e) {
      tell(
        e instanceof Error && e.message.includes('invalid_list')
          ? 'Sprawdź domeny. Podaj same nazwy, po jednej w wierszu.'
          : 'Nie udało się potwierdzić danych. Odśwież i spróbuj ponownie.',
      );
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => void run(), 0);
    return () => clearTimeout(timer);
  }, []);
  const button = (name: string, press: () => void, danger = false) => (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={busy}
      onPress={press}
      style={[s.button, danger && { backgroundColor: '#992222' }]}
    >
      <Text style={{ color: 'white', fontWeight: '600' }}>{name}</Text>
    </TouchableOpacity>
  );
  return (
    <View style={s.box}>
      <Text style={s.title}>{queue ? 'Oferty wstrzymane do sprawdzenia' : 'Listy filtrów treści'}</Text>
      {busy && <Text>Łączenie…</Text>}
      {!!message && <Text accessibilityLiveRegion="polite">{message}</Text>}
      {data &&
        (!queue ? (
          <>
            {fields.map(([key, label, description]) => (
              <View key={key}>
                <SettingLabel label={label} description={description} style={s.label} />
                <TextInput
                  autoCapitalize="none"
                  autoCorrect={false}
                  accessibilityLabel={label}
                  style={s.input}
                  multiline
                  maxLength={4000}
                  editable={!busy}
                  value={data[key]}
                  onChangeText={(value) => set({ ...data, [key]: value })}
                />
              </View>
            ))}
            {button(
              'Zapisz listy',
              () => void run({ expected: data.version, new_words: data.words, new_domains: data.domains }),
            )}
          </>
        ) : (
          <>
            {!data.queue.length && <Text>Brak oczekujących ofert.</Text>}
            {data.queue.map((item) => (
              <View key={item.id} style={s.case}>
                <Text>{item.why}</Text>
                <Text style={s.label}>{item.title}</Text>
                <Text>{item.description}</Text>
                <View style={s.row}>
                  {item.photos?.map((uri, i) => (
                    <Image key={i} style={{ width: 100, height: 100 }} source={{ uri }} />
                  ))}
                </View>
                <View style={s.row}>
                  {button('Zezwól', () => void run({ listing: item.id, decision: 'allow' }, onChange))}
                  {button(
                    confirm === item.id ? 'Potwierdź odrzucenie' : 'Odrzuć',
                    () =>
                      confirm === item.id ? void run({ listing: item.id, decision: 'reject' }, onChange) : ask(item.id),
                    true,
                  )}
                </View>
              </View>
            ))}
          </>
        ))}
      {(queue || !!message) && button('Odśwież dane', () => void run())}
    </View>
  );
}
const s = StyleSheet.create({
  box: { backgroundColor: 'white', padding: 16, borderRadius: 18, gap: 12, marginVertical: 12 },
  title: { fontSize: 18, fontWeight: '700', color: '#123E32' },
  label: { fontWeight: '600', color: '#124636' },
  input: {
    padding: 12,
    borderColor: '#9BB9AC',
    borderRadius: 10,
    borderWidth: 1,
    minHeight: 90,
    textAlignVertical: 'top',
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { backgroundColor: '#04634D', borderRadius: 10, padding: 12, alignItems: 'center' },
  case: { gap: 8, borderTopColor: '#BBD3C8', borderTopWidth: 1, paddingTop: 12 },
});