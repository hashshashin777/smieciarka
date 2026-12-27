import React, { useEffect, useRef, useState } from 'react';
import { Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { initialPhoto, maxZoom, photoGesture, zoomPhoto, type Size } from '../utils/photoZoom';

interface GalleryProps {
  photos: string[];
  initialIndex: number;
  onClose: () => void;
}

function Control({ icon, label, onPress, disabled }: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      style={({ pressed }) => [styles.control, disabled && styles.disabled, pressed && styles.pressed]}
      onPress={onPress}
    >
      <MaterialCommunityIcons name={icon} color="#fff" size={26} />
    </Pressable>
  );
}

export function ListingPhotoViewer({ photos, initialIndex, onClose }: GalleryProps) {
  const [index, setIndex] = useState(initialIndex);
  const position = Math.min(index, photos.length - 1);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    function navigate(event: KeyboardEvent) {
      if (event.key === 'ArrowLeft') setIndex(i => Math.max(0, i - 1));
      if (event.key === 'ArrowRight') setIndex(i => Math.min(photos.length - 1, i + 1));
    }
    window.addEventListener('keydown', navigate);
    return () => window.removeEventListener('keydown', navigate);
  }, [photos.length]);

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.title}>Zdjęcie {position + 1} z {photos.length}</Text>
          <Control icon="close" label="Zamknij podgląd zdjęcia" onPress={onClose} />
        </View>
        <ZoomablePhoto key={position} uri={photos[position]} position={position} total={photos.length} select={setIndex} />
      </SafeAreaView>
    </Modal>
  );
}

const emptySize = { width: 0, height: 0 };
type Gesture = ReturnType<typeof photoGesture>;

function ZoomablePhoto({ uri, position, total, select }: {
  uri: string;
  position: number;
  total: number;
  select: (position: number) => void;
}) {
  const viewport = useRef<Size>(emptySize);
  const image = useRef<Size>(emptySize);
  const [failed, setFailed] = useState(false);
  const [transform, setTransform] = useState(initialPhoto);
  const start = useRef<{ point: Gesture; transform: typeof initialPhoto; tap: boolean } | null>(null);
  const lastTap = useRef<{ time: number; point: Gesture } | null>(null);

  function zoom(scale: number) {
    setTransform(current => zoomPhoto(current, viewport.current, image.current, scale));
  }

  function begin({ nativeEvent }: GestureResponderEvent) {
    if (!nativeEvent.touches.length) return;
    const point = photoGesture(nativeEvent.touches, viewport.current);
    start.current = { point, transform, tap: nativeEvent.touches.length === 1 };
  }

  function move(event: GestureResponderEvent) {
    if (!event.nativeEvent.touches.length) return;
    const point = photoGesture(event.nativeEvent.touches, viewport.current);
    const origin = start.current;
    // Re-anchor when switching between pinching and dragging.
    if (!origin || Boolean(point.distance) !== Boolean(origin.point.distance)) {
      begin(event);
      if (start.current) start.current.tap = false;
      return;
    }
    const { point: from, transform: previous } = origin;
    if (Math.hypot(point.x - from.x, point.y - from.y) > 8) origin.tap = false;
    const ratio = from.distance ? point.distance / from.distance : 1;
    setTransform(zoomPhoto(previous, viewport.current, image.current, previous.scale * ratio, from, point));
  }

  function release() {
    const gesture = start.current;
    start.current = null;
    const last = lastTap.current;
    lastTap.current = null;
    if (!gesture?.tap) return;
    const time = Date.now();
    const { point } = gesture;
    if (last && time - last.time < 320 && Math.hypot(point.x - last.point.x, point.y - last.point.y) < 40) {
      setTransform(zoomPhoto(transform, viewport.current, image.current, transform.scale > 1 ? 1 : 2.5, point));
    } else {
      lastTap.current = { time, point };
    }
  }

  return (
    <>
      <View
        style={styles.stage}
        onLayout={({ nativeEvent }) => {
          viewport.current = nativeEvent.layout;
          start.current = null;
          setTransform(initialPhoto);
        }}
        onStartShouldSetResponder={() => !failed}
        onResponderGrant={begin}
        onResponderStart={begin}
        onResponderMove={move}
        onResponderRelease={release}
        onResponderTerminate={() => { start.current = null; }}
      >
        {failed ? <Text style={styles.title}>Nie udało się wczytać zdjęcia.</Text> : (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, {
            transform: [{ translateX: transform.x }, { translateY: transform.y }, { scale: transform.scale }],
          }]}>
            <Image
              source={{ uri }}
              style={StyleSheet.absoluteFill}
              resizeMode="contain"
              accessibilityLabel={`Zdjęcie ogłoszenia ${position + 1}`}
              onLoad={({ nativeEvent }) => {
                if (Platform.OS === 'web') {
                  // React Native Web doesn't include source dimensions in onLoad.
                  Image.getSize(uri, (width, height) => { image.current = { width, height }; },
                    () => { image.current = viewport.current; });
                } else {
                  image.current = nativeEvent.source;
                }
              }}
              onError={() => setFailed(true)}
            />
          </View>
        )}
      </View>
      <View style={styles.controls}>
        {total > 1 && <Control icon="chevron-left" label="Poprzednie zdjęcie" disabled={!position} onPress={() => select(position - 1)} />}
        <Control icon="minus" label="Pomniejsz" disabled={failed || transform.scale <= 1} onPress={() => zoom(transform.scale - 0.5)} />
        <Pressable style={styles.reset} accessibilityRole="button" accessibilityLabel="Przywróć całe zdjęcie" onPress={() => zoom(1)}>
          <Text style={styles.percent}>{Math.round(transform.scale * 100)}%</Text>
        </Pressable>
        <Control icon="plus" label="Powiększ" disabled={failed || transform.scale >= maxZoom} onPress={() => zoom(transform.scale + 0.5)} />
        {total > 1 && <Control icon="chevron-right" label="Następne zdjęcie" disabled={position === total - 1} onPress={() => select(position + 1)} />}
      </View>
    </>
  );
}

const webGesture = Platform.OS === 'web' ? { touchAction: 'none' } : {};
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#080D0E' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, paddingHorizontal: 16 },
  title: { color: '#fff', fontSize: 16, fontWeight: '600' },
  stage: { flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', ...webGesture },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 },
  control: { backgroundColor: '#233333', width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: '#047857' },
  disabled: { opacity: 0.35 },
  reset: { minWidth: 60, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  percent: { color: '#fff', fontWeight: '600', fontSize: 15, fontVariant: ['tabular-nums'] },
});
