import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Image, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { resolveBannerImages, type BannerSlotId, type CustomBannerImages } from '../constants/banners';
import { nextImpressions } from '../utils/adRules';
import type { GlobalSettings } from '../utils/globalSettings';
import { useSettings } from '../hooks/useGlobalSettings';
import { useWebModalEscape } from '../hooks/useWebModalEscape';

export const AdContext = createContext<{
  enabled: (slot: BannerSlotId) => boolean;
  images: CustomBannerImages;
}>({ enabled: () => false, images: {} });
export function AdStrip({ slot, full = false }: { slot: BannerSlotId; full?: boolean }) {
  const { enabled, images } = useContext(AdContext);
  const cfg = useSettings();
  const banners = React.useMemo(() => resolveBannerImages(slot, images), [slot, images]);
  const [index, show] = useState(0);
  const visible = enabled(slot);
  const current = index % banners.length;
  useEffect(() => {
    if (!visible || banners.length < 2) return;
    const delay = cfg.bannerIntervalSeconds + (current === banners.length - 1 ? cfg.adPauseSeconds : 0);
    const timer = setTimeout(() => show((current + 1) % banners.length), delay * 1000);
    return () => clearTimeout(timer);
  }, [visible, banners, current, cfg.bannerIntervalSeconds, cfg.adPauseSeconds]);
  if (!visible) return null;
  return (
    <View style={full ? styles.large : styles.slot} testID={'ad-' + slot}>
      <Text style={styles.label}>REKLAMA</Text>
      <Image
        accessible
        accessibilityLabel="Reklama"
        source={banners[current]}
        style={full ? styles.poster : styles.image}
        resizeMode="contain"
      />
    </View>
  );
}
export function useAdBreak(cfg: GlobalSettings, enabled: boolean, member?: string) {
  const [visible, show] = useState(false);
  const pending = useRef(false);
  const key = 'ad-break:' + process.env.EXPO_PUBLIC_SUPABASE_URL + ':' + (member ?? 'guest');
  const close = () => show(false);
  useWebModalEscape(visible, close);
  async function request() {
    if (!enabled || !cfg.adFull || pending.current || visible) return;
    pending.current = true;
    try {
      const raw = await AsyncStorage.getItem(key);
      const times = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(times) || !times.every(Number.isFinite)) return;
      const next = nextImpressions(times, cfg, Date.now());
      if (!next || AppState.currentState === 'background') return;
      await AsyncStorage.setItem(key, JSON.stringify(next));
      show(true);
    } catch {
      // Without a durable count the daily cap cannot be guaranteed.
    } finally {
      pending.current = false;
    }
  }
  return {
    request,
    modal:
      visible && enabled && !!cfg.adFull ? (
        <Modal visible animationType="fade" onRequestClose={close}>
          <SafeAreaView style={styles.screen}>
            <TouchableOpacity style={styles.close} accessibilityRole="button" onPress={close}>
              <Text style={styles.closeText}>Zamknij reklamę ✕</Text>
            </TouchableOpacity>
            <AdStrip slot="list" full />
          </SafeAreaView>
        </Modal>
      ) : null,
  };
}
const styles = StyleSheet.create({
  slot: {
    width: '100%',
    maxWidth: 820,
    alignSelf: 'center',
    paddingHorizontal: 10,
    paddingBottom: 8,
    flexShrink: 0,
  },
  label: {
    fontSize: 10,
    letterSpacing: 1.2,
    color: '#61756E',
    textAlign: 'center',
    paddingVertical: 4,
    backgroundColor: '#F3F7F5',
  },
  image: { alignSelf: 'center', width: '100%', aspectRatio: 4.32, maxHeight: 174 },
  screen: { flex: 1, padding: 16, backgroundColor: '#F3F7F5' },
  large: { flex: 1, justifyContent: 'center' },
  poster: { width: '100%', height: '65%' },
  close: { alignSelf: 'flex-end', backgroundColor: '#064E3B', borderRadius: 12, padding: 14 },
  closeText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
