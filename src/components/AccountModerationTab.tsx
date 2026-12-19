import { SettingLabel } from './SettingLabel';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { supabase } from '../services/supabase';

const filters = { all: 'Wszystkie', active: 'Aktywne', pending: 'Niepotwierdzone', warned: 'Ostrzegane', restricted: 'Ograniczone' };
const actions = { warn: 'Ostrzeżenie', restrict: 'Ograniczenie publikowania', restore: 'Przywrócenie dostępu', note: 'Notatka wewnętrzna' };
type Action = keyof typeof actions;
type Event = {
  id: number; action: Action; reason: string; created: string; until_at: string | null;
  operator: string | null; seen_at: string | null;
};
type Account = { id: string; email: string | null; verified: boolean; created: string };
type Row = Account & { name: string; warnings: number; until_at: string | null };
type Results = { total: number; rows: Row[] };
type Details = Account & {
  last: string | null; protected: boolean; until: string | null; items: number; posts: number; reports: number;
  history: Event[]; flags: { title: string; reason: string; source: string; created: string; status: string }[];
};

const date = (value: string | null) => value === 'infinity' ? 'odwołania' : value ? new Date(value).toLocaleString('pl-PL') : '—';

function Button({ label, press, selected, danger, disabled }: {
  label: string; press: () => void; selected?: boolean; danger?: boolean; disabled?: boolean;
}) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected, disabled }}
      disabled={disabled} onPress={press}
      style={[s.button, selected && s.selected, danger && s.danger, disabled && s.disabled]}>
      <Text style={[s.buttonText, (selected || danger) && s.white]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function AccountModerationTab({ scrollTop }: { scrollTop: () => void }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [list, setList] = useState<Results | null>(null);
  const [detail, setDetail] = useState<Details | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState('');
  const [days, setDays] = useState(7);
  const [confirm, setConfirm] = useState(false);
  const serial = useRef(0);
  const submitting = useRef(false);

  const request = React.useCallback(async (params: Record<string, unknown>, mode: 'list' | 'detail' | 'save') => {
    const id = ++serial.current;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      if (!supabase) throw new Error();
      const { data, error: failure } = await supabase.rpc('account_console', params);
      if (id !== serial.current) return;
      if (failure || !data) {
        if (failure?.code === '42501') {
          setList(null);
          setDetail(null);
          setError('Zaloguj się na konto z uprawnieniami do moderacji kont. Sam PIN nie wystarcza.');
        } else if (failure?.message === 'Stale decision') {
          setError('W międzyczasie zmieniono konto. Odśwież szczegóły przed kolejną decyzją.');
        } else throw new Error();
        return;
      }
      scrollTop();
      if (mode === 'list') setList(data);
      else {
        setDetail(data);
        setAction(null);
        setReason('');
        setConfirm(false);
        if (mode === 'save') setSuccess('Decyzja została zapisana w historii konta.');
      }
    } catch {
      if (id === serial.current) setError(mode === 'save'
        ? 'Nie udało się potwierdzić zapisu. Sprawdź historię przed ponowieniem.'
        : 'Nie udało się pobrać danych. Sprawdź połączenie i spróbuj ponownie.');
    } finally {
      if (id === serial.current) setBusy(false);
    }
  }, [scrollTop]);

  const search = React.useCallback((nextPage: number, nextFilter: string, text: string) => {
    setPage(nextPage);
    setFilter(nextFilter);
    setList(null);
    setDetail(null);
    void request({ search_term: text.trim(), filter_by: nextFilter, page_no: nextPage }, 'list');
  }, [request]);

  useEffect(() => {
    const timer = setTimeout(() => search(0, 'all', ''), 0);
    const listener = supabase?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') {
        serial.current++;
        setDetail(null);
        setList(null);
        setQuery('');
        setReason('');
        setBusy(false);
        setSuccess('');
        setError('Sesja zmieniła się. Pobierz listę ponownie.');
      }
    });
    return () => {
      clearTimeout(timer);
      listener?.data.subscription.unsubscribe();
    };
  }, [search]);

  async function save() {
    if (!detail || !action || !confirm || submitting.current || reason.trim().length < 5) return;
    submitting.current = true;
    try {
      await request({ subject: detail.id, decision: action, explanation: reason.trim(),
        days: action === 'restrict' ? days : null, revision: detail.history[0]?.id ?? 0 }, 'save');
    } finally {
      submitting.current = false;
      setConfirm(false);
    }
  }

  return (
    <View style={s.stack}>
      <Text style={s.title}>Moderacja kont</Text>
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {!!success && <Text style={s.good}>{success}</Text>}
      {busy && <ActivityIndicator color="#047857" />}
      {!detail ? <>
        <TextInput style={s.input} placeholder="E-mail, nazwa lub ID konta" accessibilityLabel="Szukaj konta"
          autoCapitalize="none" autoCorrect={false} maxLength={120} value={query} returnKeyType="search"
          onChangeText={value => { serial.current++; setBusy(false); setQuery(value); setList(null); }}
          onSubmitEditing={() => search(0, filter, query)} />
        <View style={s.row}>
          <Button selected label="Szukaj" press={() => search(0, filter, query)} />
          <Button label="Wyczyść" press={() => { setQuery(''); search(0, 'all', ''); }} />
          <Button label="Odśwież" press={() => search(page, filter, query)} />
        </View>
        <View style={s.row}>
          {Object.entries(filters).map(([key, label]) => <Button key={key} label={label}
            selected={filter === key} press={() => search(0, key, query)} />)}
        </View>
        {list && <>
          <Text style={s.muted}>{list.total ? 'Liczba wyników ' + list.total : 'Nie znaleziono kont.'}</Text>
          {list.rows.map(user => (
            <TouchableOpacity key={user.id} accessibilityRole="button" style={s.card} disabled={busy}
              onPress={() => void request({ subject: user.id }, 'detail')}>
              <Text style={s.bold} selectable={false}>{user.email || user.id}</Text>
              {!!user.name && <Text style={s.muted}>{user.name}</Text>}
              <Text style={user.until_at ? s.error : s.good}>{user.until_at ? 'Ograniczenie do ' + date(user.until_at)
                : user.verified ? 'Aktywne' : 'E-mail niepotwierdzony'}</Text>
              <Text style={s.muted}>Rejestracja {date(user.created)} · Ostrzeżenia {user.warnings}</Text>
              <Text style={s.buttonText}>Szczegóły i działania →</Text>
            </TouchableOpacity>
          ))}
          {list.total > 15 && <View style={s.row}>
            <Button label="Wstecz" disabled={!page} press={() => search(page - 1, filter, query)} />
            <Text style={s.muted}>{page + 1} / {Math.ceil(list.total / 15)}</Text>
            <Button label="Dalej" disabled={(page + 1) * 15 >= list.total} press={() => search(page + 1, filter, query)} />
          </View>}
        </>}
      </> : <>
        <View style={s.row}>
          <Button label="← Lista kont" disabled={busy} press={() => search(page, filter, query)} />
          <Button label="Odśwież" disabled={busy} press={() => void request({ subject: detail.id }, 'detail')} />
        </View>
        <View style={s.card}>
          <Text selectable style={s.bold}>{detail.email || 'Brak adresu e-mail'}</Text>
          <Text selectable style={s.muted}>{detail.id}</Text>
          <Text style={s.muted}>{detail.verified ? 'E-mail potwierdzony' : 'E-mail niepotwierdzony'}</Text>
          <Text style={s.muted}>Rejestracja {date(detail.created)}</Text>
          <Text style={s.muted}>Ostatnie logowanie {date(detail.last)}</Text>
          <Text style={s.bold}>Ogłoszenia {detail.items} · Wpisy {detail.posts} · Zgłoszenia {detail.reports}</Text>
          {detail.until && <Text style={s.error}>Ograniczenie do {date(detail.until)}</Text>}
        </View>
        {detail.protected ? <Text style={s.good}>Konto chronione. Dostępny tylko podgląd.</Text> :
          <View style={s.card}>
            <Text style={s.bold}>Działania</Text>
            <View style={s.row}>
              {(['warn', detail.until ? 'restore' : 'restrict', 'note'] as Action[]).map(key =>
                <Button key={key} label={actions[key]} selected={key === action} disabled={busy}
                  press={() => { setAction(key); setReason(''); setConfirm(false); setSuccess(''); }} />)}
            </View>
            {action && <>
              {action === 'restrict' && <>
                <Text style={s.muted}>Blokuje zmiany ogłoszeń, wpisów, głosy i wysyłanie wiadomości. Użytkownik zachowuje dostęp do odczytu i zgłoszeń.</Text>
                <SettingLabel label="Okres ograniczenia" style={s.bold} description="Po wybranym czasie konto odzyska możliwość publikacji. Opcję bezterminową może cofnąć tylko moderator." />
                <View style={s.row}>{[1, 7, 30, 90, 0].map(n =>
                  <Button key={n} label={n === 0 ? 'Bezterminowo' : n === 1 ? '24 godz.' : n + ' dni'} selected={days === n}
                    disabled={confirm || busy} press={() => setDays(n)} />)}</View>
              </>}
              <Text style={s.muted}>{action === 'note' ? 'Widoczne wyłącznie dla moderatorów kont.' : 'Użytkownik zobaczy ten powód w aplikacji.'}</Text>
              <SettingLabel label="Uzasadnienie" style={s.bold} description="Wpisz powód decyzji. Notatka zostaje w panelu, a pozostałe uzasadnienia są widoczne też dla właściciela konta."/>
              <TextInput multiline editable={!confirm && !busy} style={[s.input, s.reason]} maxLength={500}
                value={reason} onChangeText={setReason} placeholder="Wpisz uzasadnienie (5–500 znaków)" accessibilityLabel="Uzasadnienie" />
              {confirm && <Text style={s.bold}>{actions[action]}{action === 'restrict' ? days ? ' na ' + days + ' dni' : ' bezterminowo' : ''} · {detail.email || detail.id}</Text>}
              <View style={s.row}>
                <Button label={confirm ? 'Potwierdź i zapisz' : 'Sprawdź decyzję'} disabled={busy || reason.trim().length < 5}
                  selected danger={confirm && action === 'restrict'} press={() => confirm ? void save() : setConfirm(true)} />
                <Button label={confirm ? 'Edytuj' : 'Anuluj'} disabled={busy}
                  press={() => confirm ? setConfirm(false) : setAction(null)} />
              </View>
            </>}
          </View>}
        {!!detail.flags.length && <Text style={s.bold}>Ostatnie zgłoszenia dotyczące treści (do 10)</Text>}
        {detail.flags.map((flag, i) => <View key={i} style={s.card}>
          <Text style={s.bold}>{flag.source} · {flag.title}</Text>
          <Text>{flag.reason}</Text>
          <Text style={s.muted}>{date(flag.created)} · {flag.status}</Text>
        </View>)}
        <Text style={s.bold}>Historia decyzji (ostatnie 50)</Text>
        {!detail.history.length && <Text style={s.muted}>Brak wcześniejszych decyzji.</Text>}
        {detail.history.map(event => <View style={s.card} key={event.id}>
          <Text style={s.bold}>{actions[event.action]}{event.until_at ? ' do ' + date(event.until_at) : ''}</Text>
          <Text>{event.reason}</Text>
          <Text style={s.muted}>{event.operator || 'Usunięte konto'} · {date(event.created)}</Text>
          {event.action !== 'note' && <Text style={s.muted}>{event.seen_at ? 'Odczytano ' + date(event.seen_at) : 'Nieodczytane'}</Text>}
        </View>)}
      </>}
    </View>
  );
}

export function AccountNotice() {
  const [notice, setNotice] = useState<Event | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);

  const read = React.useCallback(async (ack?: number) => {
    if (!supabase) return;
    const id = ++request.current;
    try {
      const { data, error: failure } = await supabase.rpc('my_account_notice', { ack: ack ?? null });
      if (id !== request.current) return;
      if (failure) throw new Error();
      setNotice(data);
      setError(false);
    } catch {
      if (id === request.current && ack) setError(true);
    } finally {
      if (id === request.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void read(), 0);
    const interval = setInterval(() => void read(), 120000);
    return () => { clearTimeout(timer); clearInterval(interval); };
  }, [read]);

  if (!notice) return null;
  return <Modal transparent visible animationType="fade" onRequestClose={() => setNotice(null)}>
    <View style={s.overlay}>
      <View style={[s.card, s.dialog]}>
        <ScrollView contentContainerStyle={s.stack}>
          <Text style={s.title}>{actions[notice.action]}</Text>
          <Text style={s.muted}>Moderacja Wystawki · {date(notice.created)}</Text>
          {!!notice.until_at && <Text style={s.error}>Ograniczenie do {date(notice.until_at)}</Text>}
          <Text selectable style={s.bold}>{notice.reason}</Text>
          {error && <Text style={s.error}>Nie udało się potwierdzić odczytu.</Text>}
          <Button selected label="Potwierdzam odczyt" disabled={busy}
            press={() => { setBusy(true); void read(notice.id); }} />
          <Button label="Później" disabled={busy} press={() => setNotice(null)} />
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const s = StyleSheet.create({
  stack: { gap: 12, paddingBottom: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, alignItems: 'center' },
  card: { backgroundColor: '#FFF', borderRadius: 16, padding: 14, gap: 8, borderWidth: 1, borderColor: '#DDE6EB' },
  title: { fontSize: 20, fontWeight: '800', color: '#0F2535' },
  bold: { color: '#163142', fontSize: 15, lineHeight: 21, fontWeight: '700' },
  muted: { color: '#475569', fontSize: 13, lineHeight: 19 },
  good: { color: '#047857', fontWeight: '600' },
  error: { color: '#B42318', fontWeight: '600' },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 12, backgroundColor: '#E8F4F1' },
  selected: { backgroundColor: '#047857' },
  danger: { backgroundColor: '#B42318' },
  disabled: { opacity: 0.5 },
  buttonText: { fontSize: 13, color: '#065F46', fontWeight: '700', textAlign: 'center' },
  white: { color: '#FFF' },
  input: { padding: 12, minHeight: 46, borderColor: '#ABC1C9', borderWidth: 1,
    borderRadius: 12, backgroundColor: '#FFF', color: '#0F2535', fontSize: 16 },
  reason: { minHeight: 96, textAlignVertical: 'top' },
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 440, maxHeight: '85%' },
});