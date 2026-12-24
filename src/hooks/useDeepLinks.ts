import { useEffect } from 'react';
import { Linking } from 'react-native';

export function extractItemIdFromUrl(url: string | null): string | null {
  if (!url) return null;

  const path = url.match(/^(?:(?:smieciarka|wystawka):\/\/item\/|https?:\/\/[^/]+\/item\/)([^/?#]+)/i);
  const encoded = path?.[1] ?? url.match(/[?&#](?:item|itemId)=([^&#]+)/i)?.[1];
  if (!encoded) return null;
  try {
    return decodeURIComponent(encoded);
  } catch {
    return null;
  }
}

export function useDeepLinks(onOpenItemById: (itemId: string) => void): void {
  useEffect(() => {
    Linking.getInitialURL()
      .then((initialUrl) => {
        const itemId = extractItemIdFromUrl(initialUrl ?? null);
        if (itemId) onOpenItemById(itemId);
      })
      .catch(() => {});

    const subscription = Linking.addEventListener('url', ({ url }) => {
      const itemId = extractItemIdFromUrl(url);
      if (itemId) onOpenItemById(itemId);
    });

    return () => {
      subscription.remove();
    };
  }, [onOpenItemById]);
}
