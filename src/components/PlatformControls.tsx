import React, { useState } from 'react';
import { Platform, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { ConfigPanel } from '../hooks/useGlobalSettings';
import {
  devices,
  tones,
  colors,
  toggles,
  keys,
  labels,
  describe,
  validOptions,
  getOptions,
  formatTime,
  parseTime,
  type Device,
  type Options,
} from '../utils/platformSettings';
import { SettingLabel } from './SettingLabel';

export type Restore = { device: Device; value: Options; revision: number };
export function PlatformControls({
  config,
  restore,
  onClear,
  blocked,
}: {
  config: ConfigPanel;
  restore: Restore | null;
  onClear: () => void;
  blocked: boolean;
}) {
  const [device, select] = useState<Device>(
    restore?.device ?? (Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web'),
  );
  const original = getOptions(config.platforms, device);
  const [draft, set] = useState(restore);
  const current = draft?.value ?? original;
  const [start, from] = useState<string | null>(null);
  const [end, to] = useState<string | null>(null);
  const [busy, wait] = useState(false);
  const [note, feedback] = useState('');
  const stale = draft && draft.revision !== config.revision;
  const locked = !!stale || busy || blocked || !config.editable;
  const update = (patch: Partial<Options>) => {
    feedback('');
    set({ device, revision: config.revision, value: { ...current, ...patch } });
  };
  const clear = () => {
    set(null);
    from(null);
    to(null);
    onClear();
  };
  const changes = keys.filter((k) => current[k] !== original[k]);
  const label = (title: string, description: string) => (
    <SettingLabel style={s.label} label={title} description={description} />
  );
  if (!config.platforms)
    return <Text style={s.text}>Ustawienia platform wymagają aktualizacji serwera.</Text>;
  return (
    <View style={s.box}>
      <Text style={s.title}>Funkcje i komunikaty</Text>
      {label(
        'Platforma',
        'Zapis dotyczy wszystkich użytkowników wybranej wersji aplikacji. WWW obejmuje również przeglądarkę w telefonie.',
      )}
      <View style={s.row}>
        {(Object.keys(devices) as Device[]).map((d) => (
          <TouchableOpacity
            key={d}
            accessibilityRole="button"
            accessibilityState={{ selected: device === d }}
            disabled={!!draft || busy}
            style={[s.chip, d === device && s.selected]}
            onPress={() => {
              select(d);
              feedback('');
            }}
          >
            <Text style={s.label}>{devices[d]}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {(Object.keys(toggles) as (keyof typeof toggles)[]).map((k) => (
        <View key={k} style={s.row}>
          <View style={{ flex: 1 }}>{label(toggles[k][0], toggles[k][1])}</View>
          <Switch
            accessibilityLabel={toggles[k][0]}
            value={current[k]}
            disabled={locked}
            onValueChange={(v) => update({ [k]: v })}
          />
        </View>
      ))}
      {label(
        labels.welcomeText,
        'Krótka wiadomość wyświetlana przy otwarciu aplikacji. Po zamknięciu znika do kolejnego uruchomienia. Zostaw puste pole, aby ją wyłączyć.',
      )}
      <TextInput
        accessibilityLabel={labels.welcomeText}
        multiline
        style={s.input}
        maxLength={180}
        value={current.welcomeText}
        editable={!locked}
        onChangeText={(welcomeText) => update({ welcomeText })}
      />
      {label(labels.bannerText, 'Wpisz do 240 znaków. Tekst będzie publiczny. Nie wpisuj danych prywatnych.')}
      <TextInput
        accessibilityLabel={labels.bannerText}
        multiline
        style={s.input}
        maxLength={240}
        value={current.bannerText}
        editable={!locked}
        onChangeText={(bannerText) => update({ bannerText })}
      />
      {label(
        labels.tone,
        'Informacja ma niebieskie tło, uwaga pomarańczowe, a pilna wiadomość czerwone. Poniżej zobaczysz podgląd.',
      )}
      <View style={s.row}>
        {(Object.keys(tones) as Options['tone'][]).map((tone) => (
          <TouchableOpacity
            key={tone}
            accessibilityRole="button"
            accessibilityState={{ selected: current.tone === tone }}
            disabled={locked}
            style={[s.chip, current.tone === tone && s.selected]}
            onPress={() => update({ tone })}
          >
            <Text style={s.label}>{tones[tone]}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={[s.preview, { backgroundColor: colors[current.tone] }]}>
        {tones[current.tone]} · {current.bannerText}
      </Text>
      {(['start', 'end'] as const).map((k) => (
        <View key={k}>
          {label(
            labels[k],
            (k === 'start'
              ? 'Od kiedy pokazywać pasek. Puste pole oznacza od razu.'
              : 'Kiedy ukryć pasek. Puste pole oznacza bez daty końcowej.') +
              ' Użyj czasu lokalnego na tym urządzeniu, np. 2027-01-15 09:30.',
          )}
          <TextInput
            accessibilityLabel={labels[k]}
            placeholder="RRRR-MM-DD GG:MM"
            placeholderTextColor="#64748B"
            style={s.input}
            editable={!locked}
            value={(k === 'start' ? start : end) ?? formatTime(current[k])}
            onChangeText={(t) => {
              (k === 'start' ? from : to)(t);
              update({ [k]: parseTime(t) });
            }}
          />
        </View>
      ))}
      {blocked && <Text style={s.text}>Najpierw zapisz lub cofnij zmiany suwaków.</Text>}
      {stale && (
        <Text style={s.text}>Na serwerze jest nowsza wersja. Cofnij szkic i sprawdź ustawienia.</Text>
      )}
      {!validOptions(current) ? (
        <Text style={s.text}>
          {!current.guests && (!current.login || !current.accountsEnabled)
            ? 'Aby wyłączyć tryb gościa, włącz opcje konta i logowanie.'
            : 'Uzupełnij treść i sprawdź daty. Koniec musi być później niż początek.'}
        </Text>
      ) : (
        changes.map((k) => (
          <Text key={k} style={s.text}>
            {labels[k]} · {describe(k, original)} → {describe(k, current)}
          </Text>
        ))
      )}
      {draft && (
        <>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={locked || !changes.length || !validOptions(current)}
            onPress={async () => {
              wait(true);
              try {
                const ok = await config.savePlatform(device, current, config.revision);
                if (ok) clear();
                feedback(
                  ok ? 'Serwer potwierdził zapis.' : 'Nie potwierdzono zapisu. Sprawdź połączenie i wersję.',
                );
              } finally {
                wait(false);
              }
            }}
          >
            <Text style={s.action}>Zapisz dla wszystkich · {devices[device]}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={busy}
            onPress={() => {
              clear();
              feedback('');
            }}
          >
            <Text style={s.action}>Cofnij zmiany platformy</Text>
          </TouchableOpacity>
        </>
      )}
      {!!note && (
        <Text accessibilityLiveRegion="polite" style={s.text}>
          {note}
        </Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  box: { marginVertical: 16, padding: 12, backgroundColor: '#F8FAFC', borderRadius: 16 },
  title: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  chip: { padding: 10, minHeight: 44, borderRadius: 10, backgroundColor: '#E2E8F0' },
  selected: { backgroundColor: '#A7F3D0' },
  input: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#94A3B8',
    color: '#0F172A',
    backgroundColor: 'white',
  },
  label: { fontWeight: '600', color: '#1E293B' },
  text: { color: '#334155', marginTop: 6 },
  action: { color: '#047857', fontWeight: '700', paddingVertical: 14 },
  preview: { color: 'white', padding: 10, borderRadius: 10, marginTop: 10 },
});
