import { FontAwesome6, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useThemeStyles } from '../hooks/useThemeStyles';
import type { PostItem } from '../types';
import { listingUrl, shareDestinations } from '../utils/listingShare';
import { ListingThumbnail } from './ListingThumbnail';

type Destination = ReturnType<typeof shareDestinations>[number];

export function ListingShareDialog({ item, onClose }: { item: PostItem; onClose: () => void }) {
  const styles = useThemeStyles(baseStyles);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [destination, setDestination] = useState<Destination>();
  const url = listingUrl(item.id);

  async function copy(target?: Destination) {
    setDestination(target);
    try {
      await navigator.clipboard.writeText(url);
      setCopyState('copied');
    } catch {
      setCopyState('manual');
    }
  }

  function open(target: Destination) {
    window.open(target.href, '_blank', 'noopener,noreferrer');
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
        <View style={styles.panel} accessibilityViewIsModal>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.heading}>Udostępnij ogłoszenie</Text>
            <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Zamknij udostępnianie">
              <MaterialCommunityIcons name="close" size={22} color={styles.heading.color} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.preview}>
              <ListingThumbnail uri={item.photos[0]} size={48} />
              <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
            </View>
            <View style={styles.grid}>
              {shareDestinations(item).map(target => (
                <Pressable
                  key={target.name}
                  accessibilityRole="button"
                  accessibilityLabel={target.name + (target.copyFirst ? ' – skopiuj link do wiadomości' : '')}
                  onPress={() => target.copyFirst ? void copy(target) : open(target)}
                  style={state => [
                    styles.tile,
                    (state.pressed || ('hovered' in state && !!state.hovered) || destination?.name === target.name) && styles.selected,
                  ]}
                >
                  <View style={[styles.icon, { backgroundColor: target.color }]}>
                    <FontAwesome6 name={target.icon} iconStyle="brand" size={22} color="#FFFFFF" />
                  </View>
                  <Text style={styles.name}>{target.name}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              style={styles.link}
              accessibilityLabel="Link do ogłoszenia"
              value={url}
              readOnly
              selectTextOnFocus
            />
            <Pressable
              style={styles.copy}
              accessibilityRole="button"
              accessibilityLabel={copyState === 'copied' ? 'Skopiowano link' : 'Skopiuj link'}
              onPress={() => void copy()}
            >
              <MaterialCommunityIcons name={copyState === 'copied' ? 'check' : 'content-copy'} size={18} color="#FFFFFF" />
              <Text style={styles.copyText}>{copyState === 'copied' ? 'Skopiowano link' : 'Skopiuj link'}</Text>
            </Pressable>
            {copyState === 'manual' && (
              <Text style={styles.hint} accessibilityRole="alert">Zaznacz adres w polu powyżej i skopiuj go ręcznie.</Text>
            )}
            {destination && (
              <View style={styles.instructions}>
                <Text accessibilityLiveRegion="polite" style={styles.hint}>
                  Otwórz {destination.name}, wybierz rozmowę i wklej link do ogłoszenia.
                </Text>
                <Pressable style={styles.open} accessibilityRole="link" onPress={() => open(destination)}>
                  <Text style={styles.openText}>Otwórz {destination.name}</Text>
                  <MaterialCommunityIcons name="open-in-new" size={16} color={styles.openText.color} />
                </Pressable>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 14, backgroundColor: 'rgba(4,26,25,0.54)' },
  panel: { backgroundColor: '#FFFFFF', borderRadius: 20, width: '100%', maxWidth: 454, maxHeight: '100%', overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 22, paddingRight: 12, paddingVertical: 12 },
  heading: { flex: 1, fontSize: 20, fontWeight: '700', color: '#0F172A' },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingBottom: 22, gap: 12 },
  preview: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F5F9', gap: 12, borderRadius: 12, padding: 10 },
  title: { flex: 1, color: '#0F172A', fontSize: 15, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 4, paddingVertical: 2 },
  tile: { alignItems: 'center', width: '33.333%', paddingVertical: 10, gap: 7, borderRadius: 12 },
  selected: { backgroundColor: '#ECFDF5' },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  name: { color: '#334155', fontWeight: '600', fontSize: 13 },
  link: { fontSize: 14, color: '#475569', borderColor: '#E2E8F0', borderWidth: 1, paddingHorizontal: 12, height: 44, borderRadius: 10 },
  copy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#047857', minHeight: 46, borderRadius: 10 },
  copyText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  instructions: { gap: 4 },
  hint: { color: '#475569', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  open: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', minHeight: 40 },
  openText: { color: '#047857', fontWeight: '700' },
});
