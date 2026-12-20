import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { supabase } from '../services/supabase';

type Entry = { title: string; given: boolean; completed: string };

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
      {rows.map((entry, i) => (
        <View key={entry.completed + i}>
          <Text style={{ color: '#065F46', fontWeight: '700' }}>{entry.title}</Text>
          <Text style={{ color: '#40554B' }}>{entry.given ? 'Oddano' : 'Odebrano'} · {new Date(entry.completed).toLocaleString('pl-PL')}</Text>
        </View>
      ))}
    </View>
  );
}
