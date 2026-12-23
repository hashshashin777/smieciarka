import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../services/supabase';

export const ReadMessage = createContext<(id: string) => void>(() => {});
type Counts = { account: string; messages: number; radar: string[] };

export function useInboxCounts(account: string | undefined, radarOpen: boolean) {
  const [counts, setCounts] = useState<Counts>();
  const sequence = useRef(0);
  const refresh = useCallback(async (message?: string) => {
    if (!account || !supabase) return;
    const request = ++sequence.current;
    const { data, error } = await supabase.rpc('inbox_counts', {
      account, displayed_message: message ?? null, radar_open: radarOpen,
    });
    if (request === sequence.current && !error && data) setCounts({ ...data, account });
  }, [account, radarOpen]);

  useEffect(() => {
    if (!account) return;
    const update = () => { if (AppState.currentState === 'active') void refresh(); };
    void refresh();
    const listener = AppState.addEventListener('change', update);
    const timer = setInterval(update, 60000);
    return () => {
      listener.remove();
      clearInterval(timer);
    };
  }, [account, refresh]);

  return { counts: counts?.account === account ? counts : undefined, refresh };
}

