import { durationOptions } from '../utils/timeSettings';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BoardPost, BoardTag } from '../types';
import { BOARD_TAGS } from '../constants/boardTags';
import { THEME } from '../constants/categories';

interface AddBoardPostModalProps {
  boardDays: number;
  visible: boolean;
  onClose: () => void;
  onAddPost: (newPost: BoardPost) => Promise<boolean|'queued'>;
}

export const AddBoardPostModal: React.FC<AddBoardPostModalProps> = ({
  boardDays,
  visible,
  onClose,
  onAddPost,
}) => {
  const [tag, setTag] = useState<BoardTag>('szukam');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [locationArea, setLocationArea] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [durationDays, setDurationDays] = useState<number>(boardDays);

  const resetForm = () => {
    setTag('szukam');
    setTitle('');
    setContent('');
    setAuthorName('');
    setLocationArea('');
    setContactInfo('');
    setDurationDays(boardDays);
  };

  const submitting=React.useRef(false);
  const handleSubmit = async () => {
    if(submitting.current)return;
    if (!title.trim()) {
      Alert.alert('Brak tytułu', 'Podaj krótki tytuł ogłoszenia.');
      return;
    }
    if (!content.trim()) {
      Alert.alert('Brak treści', 'Wpisz treść swojego ogłoszenia.');
      return;
    }

    const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
    const newPost: BoardPost = {
      id: `board-${Date.now()}`,
      title: title.trim(),
      content: content.trim(),
      tag,
      authorName: authorName.trim() || 'Sąsiad',
      locationArea: locationArea.trim() || 'Lokalnie',
      contactInfo: contactInfo.trim() || undefined,
      createdAt: new Date().toISOString(),
      expiresAt,
      durationDays,
      likesCount: 1,
    };

    submitting.current=true;
    let result;
    try{result=await onAddPost(newPost);if(!result)return;}finally{submitting.current=false;}
    resetForm();
    onClose();
    if(result==='queued'){Alert.alert('Zapisano na urządzeniu','Spróbujemy wysłać wpis po odzyskaniu połączenia.');return;}
    Alert.alert('Opublikowano! 📌', 'Twoje ogłoszenie pojawiło się na tablicy społeczności.');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          {/* Top Bar */}
          <View style={styles.topBar}>
            <TouchableOpacity onPress={handleClose} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Anuluj</Text>
            </TouchableOpacity>
            <Text style={styles.topBarTitle}>Nowy wpis na tablicy</Text>
            <TouchableOpacity onPress={handleSubmit} style={styles.publishBtn}>
              <Text style={styles.publishBtnText}>Dodaj</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            {/* Tag selector */}
            <Text style={styles.label}>Typ ogłoszenia *</Text>
            <View style={styles.tagsGrid}>
              {BOARD_TAGS.map((t) => {
                const isSelected = tag === t.id;
                return (
                  <TouchableOpacity
                    key={t.id}
                    style={[
                      styles.tagChip,
                      isSelected && { backgroundColor: t.bgColor, borderColor: t.color },
                    ]}
                    onPress={() => setTag(t.id)}
                  >
                    <MaterialCommunityIcons
                      name={t.icon as any}
                      size={15}
                      color={isSelected ? t.color : '#64748B'}
                    />
                    <Text
                      style={[
                        styles.tagChipText,
                        isSelected && { color: t.color, fontWeight: '700' },
                      ]}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Title */}
            <Text style={styles.label}>Tytuł ogłoszenia *</Text>
            <TextInput
              style={styles.input}
              placeholder="np. Szukam transportu pralki, Oddam 20 słoików..."
              placeholderTextColor="#94A3B8"
              value={title}
              onChangeText={setTitle}
              maxLength={80}
            />

            {/* Content */}
            <Text style={styles.label}>Treść ogłoszenia *</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Opisz dokładnie, czego potrzebujesz, co masz do oddania lub w czym możesz pomóc sąsiadom..."
              placeholderTextColor="#94A3B8"
              value={content}
              onChangeText={setContent}
              multiline
              numberOfLines={4}
            />

            {/* Author Name */}
            <Text style={styles.label}>Twoje imię / Nick</Text>
            <TextInput
              style={styles.input}
              placeholder="np. Kasia, Marek (Mokotów)"
              placeholderTextColor="#94A3B8"
              value={authorName}
              onChangeText={setAuthorName}
              maxLength={40}
            />

            {/* District / City Area */}
            <Text style={styles.label}>Dzielnica / Miasto</Text>
            <TextInput
              style={styles.input}
              placeholder="np. Warszawa, Mokotów (okolice Pola Mokotowskiego)"
              placeholderTextColor="#94A3B8"
              value={locationArea}
              onChangeText={setLocationArea}
            />

            {/* Contact Info */}
            <Text style={styles.label}>Kontakt (widoczny w ogłoszeniu)</Text>
            <TextInput
              style={styles.input}
              placeholder="np. Pisz na priv, SMS: 600-XXX-XXX"
              placeholderTextColor="#94A3B8"
              value={contactInfo}
              onChangeText={setContactInfo}
            />

            {/* Czas trwania ogłoszenia na tablicy */}
            <View style={styles.durationSection}>
              <View style={styles.durationHeaderRow}>
                <MaterialCommunityIcons name="timer-sand" size={18} color="#059669" />
                <Text style={styles.durationHeaderTitle}>Czas trwania ogłoszenia: {durationDays} dni</Text>
              </View>
              <Text style={styles.durationHint}>
                Wybierz, przez jaki czas wpis ma być widoczny na tablicy sąsiedzkiej:
              </Text>
              <View style={styles.durationChipsRow}>
                {durationOptions([3, 7, 14, 30, 60], boardDays, true).map((opt) => (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.durationChip,
                      durationDays === opt.value && styles.durationChipActive,
                    ]}
                    onPress={() => setDurationDays(opt.value)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.durationChipText,
                        durationDays === opt.value && styles.durationChipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  cancelBtn: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  cancelBtnText: {
    fontSize: 15,
    color: '#64748B',
    fontWeight: '600',
  },
  topBarTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: THEME.text,
  },
  publishBtn: {
    backgroundColor: THEME.primary,
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderRadius: 20,
    minWidth: 70,
    alignItems: 'center',
  },
  publishBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.text,
    marginBottom: 8,
    marginTop: 14,
  },
  tagsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  tagChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: THEME.text,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  durationSection: {
    marginTop: 18,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  durationHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  durationHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  durationHint: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 10,
    lineHeight: 16,
  },
  durationChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  durationChip: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  durationChipActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  durationChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  durationChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});