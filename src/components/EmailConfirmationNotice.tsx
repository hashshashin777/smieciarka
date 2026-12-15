import React, { useEffect, useState } from 'react';
import { Button, Modal, StyleSheet, Text, View } from 'react-native';
import { verifyIncomingEmailConfirmation } from '../services/supabase';

export function EmailConfirmationNotice() {
  const [confirmed, setConfirmed] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    void verifyIncomingEmailConfirmation()?.then(result => {
      if (mounted) setConfirmed(result);
    });
    return () => { mounted = false; };
  }, []);

  if (confirmed === null) return null;
  const dismiss = () => setConfirmed(null);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.title}>
            {confirmed ? 'Adres e-mail potwierdzony' : 'Link aktywacyjny jest nieprawidłowy lub wygasł'}
          </Text>
          <Text accessibilityRole="alert" style={styles.message}>
            {confirmed
              ? 'Twoje konto w Wystawce jest aktywne.'
              : 'Jeśli adres był już potwierdzony, zaloguj się. W pozostałych przypadkach ponów rejestrację, aby otrzymać nowy link.'}
          </Text>
          <Button title="Przejdź do Wystawki" color="#08674B" onPress={dismiss} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#0008' },
  card: { width: '100%', maxWidth: 440, backgroundColor: '#fff', borderRadius: 20, padding: 24, gap: 16 },
  title: { color: '#17382E', fontSize: 22, fontWeight: '700' },
  message: { color: '#4D645B', fontSize: 15, lineHeight: 22 },
});
