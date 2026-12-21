import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { supabase } from '../services/supabase';

import { transferSummary, type Transfer as Entry } from '../services/transferSummary';

export function PickupHistory() {
  const [open, toggle] = useState(false);
  return (
    <View>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open }}
        onPress={() => toggle(!open)} style={{ backgroundColor: '#E1F5EC', padding: 16, borderRadius: 12 }}>
        <Text style={{ color: '#065F46', fontWeight: '700' }}>Historia odbiorów Oddam {open ? '−' : '+'}</Text>
      </TouchableOpacity>
      {open && <Entries />}
    </View>
  );
}

function Entries() {
  const [rows, setRows] = useState<Entry[]>([]);
  const summary = transferSummary(rows);
  const [message, setMessage] = useState('Pobieram historię…');
  useEffect(() => {
    let active = true;
    async function read() {
      try {
        if (!supabase) throw Error();
        const { data, error } = await supabase.rpc('oddam_history');
        if (error || !Array.isArray(data)) throw Error();
        if (active) {
          setRows(data);
          setMessage(data.length ? 'Ostatnie przekazania potwierdzone przez autora (do 50)' : 'Brak potwierdzonych przekazań.');
        }
      } catch {
        if (active) setMessage('Nie udało się pobrać historii. Otwórz ją ponownie.');
      }
    }
    void read();
    return () => { active = false; };
  }, []);
  return (
    <View style={{ backgroundColor: '#F1F8F5', padding: 12, gap: 12 }}>
      <Text style={{ color: '#40554B' }}>{message}</Text>
      {rows.length > 0 && (
        <View style={{ gap: 4 }}>
          <Text style={{ color: "#065F46", fontWeight: "700" }}>Moja wiarygodność · tylko dla mnie</Text>
          <Text>Oddano {summary.given} · Odebrano {summary.received}</Text>
          <Text>ECO · {rows.length} potwierdzonych przekazań w tej historii</Text>
          <Text>Liczymy potwierdzenia autora. Archiwizacja i głosy nie zwiększają wyniku.</Text>
        </View>
      )}
      {rows.map((entry, i) => (
        <View key={entry.completed + i}>
          <Text style={{ color: '#065F46', fontWeight: '700' }}>{entry.title}</Text>
          <Text style={{ color: '#40554B' }}>{entry.given ? 'Oddano' : 'Odebrano'} · {new Date(entry.completed).toLocaleString('pl-PL')}</Text>
        </View>
      ))}
    </View>
  );
}
