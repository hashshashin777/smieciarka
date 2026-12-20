import {useBannerLibrary} from './useBannerLibrary';
import type { Calendar, AdRange } from '../utils/adRules';
import type { BannerSlotId } from '../constants/banners';
import { type Device, type Options, type Platforms, validOptions } from '../utils/platformSettings';
import { createContext, useContext, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../services/supabase';
import { defaults, isConfig, type GlobalSettings } from '../utils/globalSettings';

export const GlobalSettingsContext = createContext<GlobalSettings>(defaults);
export const useSettings = () => useContext(GlobalSettingsContext);

type Snapshot = {
  calendar?: Calendar;
  platforms?: Platforms;
  settings: GlobalSettings;
  revision: number;
  editable: boolean;
};
const cacheKey = 'listing-config-v1:' + (process.env.EXPO_PUBLIC_SUPABASE_URL || 'local');

export function useGlobalSettings(userId?: string) {
  const library=useBannerLibrary();
  const [snapshot, setSnapshot] = useState<Snapshot>({ settings: defaults, revision: 0, editable: false });
  const [session, setSession] = useState<{ id?: string } | null>(null);
  const online = session !== null && session.id === userId;
  const epoch = useRef(0);
  const accept = useCallback(
    (data: Snapshot) => {
      if (!isConfig(data?.settings) || !Number.isInteger(data.revision)) return false;
      setSnapshot((old) =>
        data.revision > old.revision || (data.revision === old.revision && data.editable !== old.editable)
          ? data
          : old,
      );
      void AsyncStorage.setItem(
        cacheKey,
        JSON.stringify({ settings: data.settings, platforms: data.platforms, calendar: data.calendar }),
      ).catch(() => {});
      setSession({ id: userId });
      return true;
    },
    [userId],
  );
  const refresh = useCallback(async () => {
    const version = ++epoch.current;
    try {
      if (!supabase) return;
      const { data, error } = await supabase.rpc('listing_settings_read');
      if (version === epoch.current && (error || !accept(data))) setSession(null);
    } catch {
      if (version === epoch.current) setSession(null);
    }
  }, [accept]);
  useEffect(() => {
    void AsyncStorage.getItem(cacheKey)
      .then((raw) => {
        const cfg = raw && JSON.parse(raw);
        const settings = cfg?.settings ?? cfg;
        if (isConfig(settings))
          setSnapshot((old) =>
            old.revision ? old : { ...old, settings, platforms: cfg?.platforms, calendar: cfg?.calendar },
          );
      })
      .catch(() => {});
    const initial = setTimeout(refresh, 0);
    const timer = setInterval(() => {
      if (AppState.currentState !== 'background') void refresh();
    }, 60000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      sub.remove();
    };
  }, [refresh, userId]);

  async function save(settings: GlobalSettings, revision: number) {
    if (!supabase || !online || !snapshot.editable || !isConfig(settings)) return;
    try {
      const { data, error } = await supabase.rpc('listing_settings_save', {
        expected_revision: revision,
        proposed: settings,
      });
      if (error?.code === '40001') {
        await refresh();
        Alert.alert('Konflikt wersji', 'Wczytaj aktualne wartości i ponów edycję.');
        return;
      }
      if (error || !accept(data)) throw new Error();
      epoch.current++;
      Alert.alert('Zapisano ustawienia', 'Pozostałe urządzenia pobiorą zmiany przy odświeżeniu.');
      return true;
    } catch {
      Alert.alert('Nie potwierdzono zapisu', 'Sprawdź połączenie i uprawnienia.');
    }
  }
  async function savePlatform(device: Device, proposed: Options, revision: number) {
    if (!supabase || !online || !snapshot.editable || !validOptions(proposed)) return false;
    try {
      const { data, error } = await supabase.rpc('listing_platform_save', {
        device,
        proposed,
        expected_revision: revision,
      });
      if (error || !accept(data)) {
        await refresh();
        return false;
      }
      epoch.current++;
      return true;
    } catch {
      return false;
    }
  }
  async function saveCalendar(placement: BannerSlotId, proposed: AdRange) {
    if (!supabase || !online || !snapshot.editable) return false;
    try {
      const { data, error } = await supabase.rpc('ad_calendar_save', {
        placement,
        proposed,
        expected_revision: snapshot.revision,
      });
      if (error || !accept(data)) {
        await refresh();
        return false;
      }
      epoch.current++;
      return true;
    } catch {
      return false;
    }
  }
  async function restoreCalendar(placement: BannerSlotId, source_revision: number, expected_revision: number) {
    if (!supabase || !online || !snapshot.editable) return false;
    try {
      const { data, error } = await supabase.rpc('restore_ad_slot', { placement, source_revision, expected_revision });
      if (error || !accept(data)) {
        await refresh();
        return false;
      }
      epoch.current++;
      return true;
    } catch {
      return false;
    }
  }
  return {
    ...snapshot,
    restoreCalendar,
    library,
    saveCalendar,
    savePlatform,
    editable: snapshot.editable && online,
    online,
    save,
    refresh,
  };
}
export type ConfigPanel = ReturnType<typeof useGlobalSettings>;