import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import type { BannerSlotId } from '../constants/banners';
import { supabase } from '../services/supabase';
import {
  type Library,
  type Slides,
  isLibrary,
  bucket,
  bannerFormat,
  maxBytes,
  maxSlides,
  withSlot,
  publicImages,
} from '../utils/bannerLibrary';

const cacheKey = 'ad-library:v1:' + process.env.EXPO_PUBLIC_SUPABASE_URL;
export type BannerSource = File | string;
async function upload(slot: BannerSlotId, input: BannerSource) {
  if (!supabase) throw Error('Brak połączenia z serwerem.');
  let bytes: ArrayBuffer;
  if (typeof input === 'string') {
    if (!/^(https:\/\/|data:image\/|file:\/\/|content:\/\/|blob:)/i.test(input))
      throw Error('Użyj adresu HTTPS lub wybierz obraz z urządzenia.');
    try {
      const response = await fetch(
        input,
        /^https:/i.test(input) ? { credentials: 'omit', referrerPolicy: 'no-referrer' } : undefined,
      );
      if (!response.ok || Number(response.headers.get('content-length')) > maxBytes) throw Error();
      bytes = await response.arrayBuffer();
    } catch {
      throw Error('Nie można pobrać obrazu. Wybierz plik z urządzenia do 5 MB.');
    }
  } else {
    if (input.size > maxBytes) throw Error('Pojedynczy obraz może mieć maksymalnie 5 MB.');
    bytes = await input.arrayBuffer();
  }
  const [ext, contentType] = bannerFormat(bytes);
  const path = slot + '/' + randomUUID() + '.' + ext;
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, bytes, { contentType, cacheControl: '31536000', upsert: false });
  if (error) throw Error('Nie przesłano grafiki. Sprawdź uprawnienia i połączenie.');
  return path;
}
export function useBannerLibrary() {
  const [row, set] = useState<Library>();
  const latest = useRef(0);
  const [online, connect] = useState(false);
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const accept = useCallback((data: unknown, live = true) => {
    if (!isLibrary(data)) return false;
    if (data.revision >= latest.current) {
      if (data.revision > latest.current) {
        latest.current = data.revision;
        set(data);
        if (live) void AsyncStorage.setItem(cacheKey, JSON.stringify(data)).catch(() => {});
      }
      if (live) connect(true);
    }
    return true;
  }, []);
  const refresh = useCallback(async () => {
    if (!supabase) return;
    try {
      const { data, error } = await supabase
        .from('ad_creatives')
        .select('revision,slides,undo_count')
        .eq('singleton', true)
        .single();
      if (error || !accept(data)) connect(false);
    } catch {
      connect(false);
    }
  }, [accept]);
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;
    void AsyncStorage.getItem(cacheKey)
      .then((raw) => {
        if (active && raw) accept(JSON.parse(raw), false);
      })
      .catch(() => {});
    const initial = setTimeout(refresh, 0);
    const channel = client
      .channel('banner-library')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'ad_creatives' }, (payload) => {
        if (active) accept(payload.new);
      })
      .subscribe((status) => {
        if (active && status === 'SUBSCRIBED') void refresh();
      });
    const timer = setInterval(() => {
      if (AppState.currentState !== 'background') void refresh();
    }, 60000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      active = false;
      clearTimeout(initial);
      clearInterval(timer);
      sub.remove();
      void client.removeChannel(channel);
    };
  }, [refresh, accept]);
  const images = useMemo(
    () =>
      publicImages(
        row?.slides ?? {},
        (path) => supabase!.storage.from(bucket).getPublicUrl(path).data.publicUrl,
      ),
    [row],
  );
  async function publish(build: (slides: Slides) => Promise<Slides> | Slides, undo = false) {
    if (!supabase || !row || !online || lock.current)
      throw Error('Poczekaj na połączenie i zakończenie poprzedniego zapisu.');
    lock.current = true;
    wait(true);
    try {
      const proposed = await build(row.slides);
      const { data, error } = await supabase.rpc('publish_banners', {
        expected: row.revision,
        proposed,
        undo,
      });
      if (error || !accept(data)) {
        await refresh();
        throw Error(
          error?.code === '40001'
            ? 'Ktoś zmienił grafiki. Odświeżono listę. Sprawdź ją przed ponownym zapisem.'
            : 'Nie potwierdzono publikacji. Sprawdź połączenie i uprawnienia.',
        );
      }
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return {
    images,
    online,
    busy,
    refresh,
    revision: row?.revision,
    undoCount: row?.undo_count ?? 0,
    append: (slot: BannerSlotId, sources: BannerSource[]) =>
      publish(async (slides) => {
        const paths = [...(slides[slot] ?? [])];
        if (!sources.length || paths.length + sources.length > maxSlides)
          throw Error('Wybierz obrazy. Jedno miejsce może mieć do 20 slajdów.');
        for (const source of sources) paths.push(await upload(slot, source));
        return withSlot(slides, slot, paths);
      }),
    remove: (slot: BannerSlotId, index: number) =>
      publish((slides) =>
        withSlot(
          slides,
          slot,
          (slides[slot] ?? []).filter((_, i) => i !== index),
        ),
      ),
    reset: (slot?: BannerSlotId) => publish((slides) => (slot ? withSlot(slides, slot, []) : {})),
    undo: () => publish(() => ({}), true),
  };
}
