import React, { useEffect, useState, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { bookingTime } from '../utils/availability';
import { AvailabilityTime } from './AvailabilityBadge';
import { supabase } from '../services/supabase';
import { useSettings } from '../hooks/useGlobalSettings';

type Booking = {
  phase: 'free' | 'waiting' | 'accepted' | 'done';
  queued?: number;
  position?: number;
  ticket?: string;
  deadline?: string;
  owner: boolean;
  mine: boolean;
  late?: string;
  lateAt?: string;
  limited?: string;
};
const messages: Record<string, string> = {
  booking_limit: 'Masz już maksymalną liczbę rezerwacji.',
  cooldown: 'Obowiązuje przerwa w rezerwowaniu.',
  stale_booking: 'Rezerwacja już się zmieniła. Odśwież stan.',
  restricted: 'Konto ma ograniczone uprawnienia.',
  unavailable: 'Oferta nie jest już dostępna do rezerwacji.',
};
const date = (v?: string) => (v ? new Date(v).toLocaleString('pl-PL') : '');

export function BookingPanel({ id, onDone }: { id: string; onDone: () => void }) {
  const cfg = useSettings();
  const now = React.useContext(AvailabilityTime);
  const [b, set] = useState<Booking>();
  const [busy, wait] = useState(false);
  const [error, tell] = useState('');
  const [confirm, ask] = useState('');
  const lock = useRef(false);
  const run = React.useCallback(
    async (op = 'read', ticket?: string, done?: () => void) => {
      if (lock.current) return;
      lock.current = true;
      wait(true);
      tell('');
      try {
        if (!supabase) throw Error();
        const { data, error } = await supabase.rpc('oddam_booking', {
          target: id,
          op,
          ticket: ticket ?? null,
        });
        if (error || !data?.phase) throw Error(error?.message);
        set(data);
        ask('');
        if (data.phase === 'done') done?.();
      } catch (e) {
        tell(
          messages[e instanceof Error ? e.message : ''] ??
            'Nie udało się potwierdzić rezerwacji. Odśwież stan.',
        );
      } finally {
        lock.current = false;
        wait(false);
      }
    },
    [id],
  );
  useEffect(() => {
    const timer = setTimeout(() => void run(), 0);
    const tick = setInterval(() => void run(), 60000);
    return () => {
      clearTimeout(timer);
      clearInterval(tick);
    };
  }, [run]);
  useEffect(() => {
    const delay = Date.parse(b?.deadline || '') - Date.now();
    if (!(delay > 0 && delay < 2147483000)) return;
    const timer = setTimeout(() => void run(), delay + 250);
    return () => clearTimeout(timer);
  }, [b?.deadline, run]);

  const button = (label: string, op: string, ticket = b?.ticket, check = false) => (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={busy}
      style={styles.button}
      onPress={() => (check && confirm !== op ? ask(op) : void run(op, ticket, onDone))}
    >
      <Text style={styles.white}>{check && confirm === op ? 'Potwierdź decyzję' : label}</Text>
    </TouchableOpacity>
  );
  if (!error && !b?.position && b?.phase === 'free' && !cfg.bookingOn && !b.late) return null;
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Rezerwacja „Oddam”</Text>
      {!error && b && typeof b.queued === 'number' && (
        <>
          {b.queued > 0 && <Text>W kolejce: {b.queued}</Text>}
          {!!b.position ? (
            <>
              <Text>Twoje miejsce w kolejce: {b.position}. Sprawdź tutaj, czy autor przyjął rezerwację.</Text>
              {button('Opuść kolejkę', 'leave')}
            </>
          ) : !b.owner && !b.mine && !!cfg.bookingOn && (b.phase === 'waiting' || b.phase === 'accepted') && (
            <>
              <Text>Po zwolnieniu miejsca prośba trafi do autora. Osoby z blokadą lub wykorzystanym limitem są pomijane.</Text>
              {button('Dołącz do kolejki', 'join')}
            </>
          )}
        </>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: '#9F1239' }}>
          {error}
        </Text>
      )}
      {!b && busy && <Text>Sprawdzam dostępność…</Text>}
      {!error && b?.phase === 'free' &&
        !!cfg.bookingOn &&
        (b.owner ? (
          <Text>Brak aktywnej rezerwacji.</Text>
        ) : b.limited ? (
          <Text>Kolejna rezerwacja możliwa od {date(b.limited)}.</Text>
        ) : (
          <>
            <Text>
              Autor ma {cfg.bookingReply} godz. na potwierdzenie. Na odbiór masz później do {cfg.bookingHours}{' '}
              godz., najpóźniej do końca oferty.
            </Text>
            {button('Poproś o rezerwację', 'reserve')}
          </>
        ))}
      {!error && b && (b.phase === 'waiting' || b.phase === 'accepted') && (
        <>
          <Text>
            {b.phase === 'waiting' ? 'Oczekuje na odpowiedź autora' : 'Zarezerwowano'} · termin{' '}
            {date(b.deadline)} · {bookingTime(b.deadline, now)}
          </Text>
          {!!b.ticket && (
            <Text>Numer {b.ticket.slice(0, 8)} · podaj go w rozmowie z drugą osobą, aby ustalić odbiór.</Text>
          )}
          {b.owner && b.phase === 'waiting' && button('Przyjmij rezerwację', 'accept')}
          {b.owner && b.phase === 'accepted' && button('Przedmiot przekazany', 'done', b.ticket, true)}
          {(b.owner || b.mine) && button('Anuluj rezerwację', 'cancel', b.ticket, true)}
        </>
      )}
      {!error && b?.owner && !!b.late && (
        <>
          <Text>
            Minął termin odbioru nr {b.late.slice(0, 8)} ({date(b.lateAt)}). Po {cfg.missLimit} zgłoszeniach
            odbierający straci możliwość rezerwowania na {cfg.missDays} dni.
          </Text>
          {button('Zgłoś nieodebranie', 'miss', b.late, true)}
          {b.late !== b.ticket && button('Zamknij bez zgłoszenia', 'dismiss', b.late)}
        </>
      )}
      <TouchableOpacity
        accessibilityRole="button"
        style={{ paddingVertical: 10 }}
        disabled={busy}
        onPress={() => void run()}
      >
        <Text style={styles.title}>Odśwież stan</Text>
      </TouchableOpacity>
    </View>
  );
}
const styles = StyleSheet.create({
  box: { backgroundColor: '#F1F8F5', padding: 16, borderRadius: 16, gap: 10, marginVertical: 12 },
  title: { color: '#064E3B', fontWeight: '700' },
  button: { alignItems: 'center', padding: 13, borderRadius: 12, backgroundColor: '#07664C' },
  white: { color: 'white', fontWeight: '700' },
});
