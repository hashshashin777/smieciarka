import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getChatAvatars } from '../services/chatAvatars';

type Pictures = { viewer: string; byId: Record<string, string> };

export function useChatAvatars(viewer: string, peers: string[], beforeFirstMessage = false) {
  const [pictures, setPictures] = useState<Pictures>();
  // The inbox refreshes every 15 seconds. Only reload pictures when membership changes.
  const key = [...new Set(peers)].sort().join(',');
  useEffect(() => {
    if (!key) return;
    let request = 0;
    const refresh = async () => {
      const current = ++request;
      const byId = await getChatAvatars(viewer, key.split(','), beforeFirstMessage);
      if (request === current) setPictures({ viewer, byId });
    };
    void refresh();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
    });
    return () => {
      request++;
      listener.remove();
    };
  }, [viewer, key, beforeFirstMessage]);
  return pictures?.viewer === viewer ? pictures.byId : {};
}
