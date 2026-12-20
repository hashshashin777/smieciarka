import React, { useState } from 'react';
import { Platform, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { ConfigPanel } from '../hooks/useGlobalSettings';
import {
  devices,
  tones,
  palette,
  noticeColor,
  noticeText,
  validStore,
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
  section,
  restore,
  onClear,
  blocked,
}: {
  config: ConfigPanel;
  section?: string;
  restore: Restore | null;
  onClear: () => void;
  blocked: boolean;
}) {
  const [device, select] = useState<Device>(
    restore?.device ??
      (section === 'versions'
        ? 'android'
        : Platform.OS === 'ios' || Platform.OS === 'android'
          ? Platform.OS
          : 'web'),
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
  const valid = validOptions(current) && validStore(device, current.storeUrl);
  const changes = keys.filter((k) => current[k] !== original[k]);
  const label = (title: string, description: string) => (
    <SettingLabel style={s.label} label={title} description={description} />
  );
  if (!config.platforms)
    return <Text style={s.text}>Ustawienia platform wymagają aktualizacji serwera.</Text>;
  return (
    <View style={s.box}>
      <Text style={s.title}>
        {section === 'versions'
          ? 'Wersje aplikacji'
          : section === 'messages'
            ? 'Komunikaty systemowe'
            : section === 'features'
              ? 'Przełączniki funkcji'
              : 'Funkcje i komunikaty'}
      </Text>
      {label(
        'Platforma',
        'Zapis dotyczy wszystkich użytkowników wybranej wersji aplikacji. WWW obejmuje również przeglądarkę w telefonie.',
      )}
      <View style={s.row}>
        {(Object.keys(devices) as Device[])
          .filter((d) => section !== 'versions' || d !== 'web')
          .map((d) => (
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
      <View style={{height:12}} />
      {(Object.keys(toggles) as (keyof typeof toggles)[])
        .filter(
          (k) =>
            !section ||
            (section !== 'versions' &&
              ['bannerEnabled', 'beta', 'persistent'].includes(k) === (section === 'messages')),
        )
        .map((k) => (
          <View key={k} style={[s.row,s.toggle]}>
            <View style={{ flex: 1 }}>{label(toggles[k][0], toggles[k][1])}</View>
            <Switch
              accessibilityLabel={toggles[k][0]}
              trackColor={{false:'#CEDBD7', true:'#078061'}}
              value={current[k]}
              disabled={locked}
              onValueChange={(v) => update({ [k]: v })}
            />
          </View>
        ))}
      {(!section || section === 'messages') && (
        <>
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
          {label(
            labels.bannerText,
            'Wpisz do 240 znaków. Tekst będzie publiczny. Nie wpisuj danych prywatnych.',
          )}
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
            'Wybierz słowo przed treścią. Rodzaj podpowiada też kolor, który możesz zmienić poniżej.',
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
          {label(
            labels.bannerColor,
            'Zmień tło paska. Wybierz „Według rodzaju”, aby kolor zależał od rodzaju komunikatu.',
          )}
          <View style={s.row}>
            {(Object.keys(palette) as Options['bannerColor'][]).map((color) => {
              const selected = current.bannerColor === color;
              return (
                <TouchableOpacity
                  key={color}
                  accessibilityRole="button"
                  accessibilityLabel={palette[color]}
                  accessibilityState={{ selected }}
                  disabled={locked}
                  style={[s.swatch, selected && s.chosen]}
                  onPress={() => update({ bannerColor: color })}
                >
                  <View style={[s.dot, { backgroundColor: noticeColor({ tone: current.tone, bannerColor: color }) }]}>
                    {selected && <Text style={s.check}>✓</Text>}
                  </View>
                  <Text style={s.label}>{palette[color]}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={s.text}>
            Podgląd · {devices[device]}{current.bannerColor === 'auto' ? ' · Kolor zależy od rodzaju komunikatu' : ' · Stały kolor'}
          </Text>
          <Text style={[s.preview, { backgroundColor: noticeColor(current) }]}>{noticeText(current)}</Text>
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
          {label(
            labels.maintenanceText,
            'Wiadomość widoczna zamiast aplikacji po włączeniu przerwy technicznej. Napisz, kiedy planujesz powrót.',
          )}
          <TextInput
            accessibilityLabel={labels.maintenanceText}
            multiline
            style={s.input}
            maxLength={240}
            value={current.maintenanceText}
            editable={!locked}
            onChangeText={(maintenanceText) => update({ maintenanceText })}
          />
        </>
      )}
      {(!section || section === 'versions') && device !== 'web' && (
        <>
          <Text style={s.title}>Aktualizacje · {devices[device]}</Text>
          {(['minimumVersion', 'suggestedVersion', 'storeUrl'] as const).map((k) => (
            <View key={k}>
              {label(
                labels[k],
                k === 'minimumVersion'
                  ? 'Starsza wersja nie otworzy aplikacji bez aktualizacji. Wpisz np. 1.2.0 dopiero po udostępnieniu wydania w sklepie. Puste pole wyłącza wymóg.'
                  : k === 'suggestedVersion'
                    ? 'Osoby ze starszą wersją zobaczą propozycję aktualizacji i mogą ją odłożyć. Wpisz np. 1.3.0 lub pozostaw puste.'
                    : 'Wklej oficjalny link do wydanej Wystawki w sklepie wybranej platformy. Bez linku nie można włączyć aktualizacji.',
              )}
              <TextInput
                accessibilityLabel={labels[k]}
                style={s.input}
                value={current[k]}
                editable={!locked}
                onChangeText={(v) => update({ [k]: v.trim() })}
                autoCorrect={false}
                autoCapitalize="none"
                placeholderTextColor="#64748B"
                placeholder={
                  k === 'storeUrl'
                    ? device === 'ios'
                      ? 'https://apps.apple.com/…'
                      : 'https://play.google.com/…'
                    : '1.0.0'
                }
              />
            </View>
          ))}
        </>
      )}
      {blocked && <Text style={s.text}>Najpierw zapisz lub cofnij zmiany suwaków.</Text>}
      {stale && (
        <Text style={s.text}>Na serwerze jest nowsza wersja. Cofnij szkic i sprawdź ustawienia.</Text>
      )}
      {!valid ? (
        <Text style={s.text}>
          {!current.guests && (!current.login || !current.accountsEnabled)
            ? 'Aby wyłączyć tryb gościa, włącz opcje konta i logowanie.'
            : !current.maintenanceText.trim() || !current.bannerText.trim()
              ? 'Treść paska i komunikatu o przerwie nie może być pusta.'
              : !Number.isFinite(current.start) ||
                  !Number.isFinite(current.end) ||
                  (current.end !== 0 && current.end <= current.start)
                ? 'Sprawdź daty. Koniec musi być później niż początek.'
                : 'Sprawdź adres sklepu i numery wersji (np. 1.2.0). Zalecana wersja nie może być niższa od minimalnej.'}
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
            disabled={locked || !changes.length || !valid}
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
  box: { marginBottom: 16, padding: 16, backgroundColor: '#FFFFFF', borderWidth:1,borderColor:'#DBE6E2',borderRadius:18 },
  title: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  toggle: { borderTopWidth:1,borderColor:'#EAF1EE',paddingVertical:6 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  swatch: {
    minHeight: 44, paddingHorizontal: 10, borderRadius: 12, flexDirection: 'row',
    alignItems: 'center', gap: 7, borderWidth: 1, borderColor: '#D6E2DF', backgroundColor: 'white',
  },
  dot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  check: { color: 'white', fontSize: 15, fontWeight: '700' },
  chosen: { borderColor: '#047857', backgroundColor: '#ECFDF5' },
  chip: { padding: 10, minHeight: 44, borderRadius: 10, backgroundColor: '#F1F6F4' },
  selected: { backgroundColor: '#CBF3E2' },
  input: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C8D9D3',
    color: '#0F172A',
    backgroundColor: 'white',
  },
  label: { fontWeight: '600', color: '#1E293B' },
  text: { color: '#334155', marginTop: 6 },
  action: { color: '#047857', fontWeight: '700', paddingVertical: 14 },
  preview: { color: 'white', padding: 10, borderRadius: 10, marginTop: 10 },
});
