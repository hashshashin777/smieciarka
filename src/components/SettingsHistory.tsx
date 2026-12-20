import { BANNER_SLOTS, type BannerSlotId } from '../constants/banners';
import type { Calendar, AdRange } from '../utils/adRules';
import { SettingLabel } from './SettingLabel';
import {
  devices,
  keys,
  getOptions,
  labels,
  describe,
  type Device,
  type Platforms,
} from '../utils/platformSettings';
import type { Restore } from './PlatformControls';
import React, { useState } from 'react';
import { Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { supabase } from '../services/supabase';
import { defaults, isConfig, type GlobalSettings, type Field } from '../utils/globalSettings';
import { differences } from '../utils/adminSettings';

type Entry = {
  revision: number;
  editor: string;
  changed_at: string;
  previous: GlobalSettings & { platforms?: Platforms; calendar?: Calendar };
  current_values: GlobalSettings & { platforms?: Platforms; calendar?: Calendar };
};
function schedule(range?: AdRange) {
  if (!range) return 'domyślnie, bez dat';
  return [range.status === 'draft' ? 'szkic' : 'opublikowany',
    range.startDate && 'od ' + range.startDate, range.endDate && 'do ' + range.endDate].filter(Boolean).join(' ');
}
export function SettingsHistory({
  calendar, restoreSlot, calendarLocked,
  restore,
  platforms,
  restorePlatform,
  undo,
  locked,
}: {
  calendar?: Calendar;
  calendarLocked: boolean;
  restoreSlot: (revision: number, slot: BannerSlotId) => Promise<void>;
  platforms?: Platforms;
  restorePlatform: (x: Restore) => void;
  restore: (s: GlobalSettings) => void;
  undo: (key: Field, n: number) => void;
  locked: boolean;
}) {
  const [pending, setPending] = useState<string>();
  const [rows, setRows] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  async function load(before: number | null) {
    setBusy(true);
    setOpen(true);
    setNote('');
    try {
      if (!supabase) throw Error();
      const { data:rowsFromServer, error } = await supabase.rpc('listing_settings_history', { before_revision: before });
      const data=Array.isArray(rowsFromServer)?rowsFromServer.map(e=>({...e,previous:{...defaults,...e.previous},current_values:{...defaults,...e.current_values}})):null;
      if (
        error ||
        !Array.isArray(data) ||
        !data.every((e) => isConfig(e.previous) && isConfig(e.current_values))
      )
        throw Error();
      setRows((old) => (before === null ? data : [...old, ...data]));
      setMore(data.length === 10);
      if (!data.length) setNote(before ? 'To wszystkie wpisy.' : 'Nie zapisano jeszcze żadnej zmiany.');
    } catch {
      setNote('Nie udało się odczytać historii. Sprawdź dostęp do historii na serwerze.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <View>
      <TouchableOpacity
        accessibilityRole="button"
        disabled={busy}
        onPress={() => (open ? setOpen(false) : void load(null))}
      >
        <Text style={s.link}>{busy ? 'Pobieranie…' : open ? 'Zamknij historię' : 'Historia zmian'}</Text>
      </TouchableOpacity>
      {open && (
        <>
          <Text style={s.text}>
            Suwaki i ustawienia platform trafią do podglądu. Harmonogram zmienisz po osobnym potwierdzeniu.
          </Text>
          {rows.map((e) => (
            <View key={e.revision} style={s.card}>
              <Text selectable style={s.text}>
                v{e.revision} · {new Date(e.changed_at).toLocaleString('pl-PL')}
                {'\n'}Konto {e.editor}
              </Text>
              {BANNER_SLOTS.map(({ id, label }) => {
                const before = e.previous.calendar?.[id];
                const after = e.current_values.calendar?.[id];
                if (!e.previous.calendar || !e.current_values.calendar || schedule(before) === schedule(after)) return null;
                const tag = e.revision + '-' + id;
                return <View key={tag}>
                  <SettingLabel label={label} style={s.text} description="Cofnięcie zmieni tylko daty i status tego miejsca reklamowego. Pozostałe reklamy i same obrazy zostaną bez zmian." />
                  <Text style={s.text}>{schedule(before)} → {schedule(after)}</Text>
                  {pending === tag ? <>
                    <Text style={s.text}>Aktualnie {schedule(calendar?.[id])}. Przywrócić {schedule(before)} na wszystkich urządzeniach?</Text>
                    <TouchableOpacity accessibilityRole="button" disabled={locked || calendarLocked}
                      onPress={() => { setPending(undefined); void restoreSlot(e.revision,id); }}>
                      <Text style={s.link}>Potwierdź przywrócenie</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" onPress={() => setPending(undefined)}>
                      <Text style={s.link}>Anuluj</Text>
                    </TouchableOpacity>
                  </> : <TouchableOpacity accessibilityRole="button" disabled={locked || calendarLocked}
                    onPress={() => setPending(tag)}>
                    <Text style={s.link}>Cofnij harmonogram</Text>
                  </TouchableOpacity>}
                  {calendarLocked && <Text style={s.text}>Najpierw zapisz lub cofnij zmiany w podglądzie.</Text>}
                </View>;
              })}
              {platforms &&
                (Object.keys(devices) as Device[]).map((device) => {
                  const old = getOptions(e.previous.platforms, device),
                    next = getOptions(e.current_values.platforms, device);
                  return keys
                    .filter((k) => old[k] !== next[k])
                    .map((k) => (
                      <TouchableOpacity
                        key={device + k}
                        accessibilityRole="button"
                        disabled={locked}
                        onPress={() =>
                          restorePlatform({
                            device,
                            value: { ...getOptions(platforms, device), [k]: old[k] },
                            revision: 0,
                          })
                        }
                      >
                        <Text style={s.link}>
                          {devices[device]} · {labels[k]} · {describe(k, old)} → {describe(k, next)} · Cofnij
                        </Text>
                      </TouchableOpacity>
                    ));
                })}
              {differences(e.previous, e.current_values).map(({ key, label, unit }) => (
                <TouchableOpacity
                  key={key}
                  accessibilityRole="button"
                  disabled={locked}
                  onPress={() => undo(key, e.previous[key])}
                >
                  <Text style={s.link}>
                    {label} · {e.previous[key]} → {e.current_values[key]} {unit} · Cofnij
                  </Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                accessibilityRole="button"
                disabled={locked}
                onPress={() => {
                  const { platforms: ignored, calendar: omitted, ...numbers } = e.previous;
                  void ignored;
                  void omitted;
                  restore(numbers);
                }}
              >
                <Text style={s.link}>Przywróć suwaki z wersji {e.revision - 1}</Text>
              </TouchableOpacity>
            </View>
          ))}
          {!!note && <Text style={s.text}>{note}</Text>}
          {more && (
            <TouchableOpacity
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void load(rows[rows.length - 1].revision)}
            >
              <Text style={s.link}>Starsze zmiany</Text>
            </TouchableOpacity>
          )}
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  link: { color: '#047857', fontWeight: '700', paddingVertical: 12 },
  text: { color: '#334155' },
  card: { padding: 12, borderRadius: 12, backgroundColor: '#F1F5F9', marginVertical: 6 },
});