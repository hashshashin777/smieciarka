import { Platform } from 'react-native';

interface AddressResult {
  city?: string;
  number?: string;
  accuracy?: string | number;
  x?: string | number;
  y?: string | number;
}

export function exactPickupCoordinates(data: { type?: string; results?: Record<string, AddressResult> }) {
  if (data.type !== 'address') return null;
  const matches = Object.values(data.results ?? {}).filter(
    (result) => result?.city && result.number?.trim() && Number(result.accuracy) === 1
  );
  if (matches.length !== 1) return null;

  const longitude = Number(matches[0].x);
  const latitude = Number(matches[0].y);
  if (!(longitude >= 14 && longitude <= 25 && latitude >= 48 && latitude <= 56)) return null;
  return { latitude, longitude };
}

export async function geocodePickupAddress(address: string) {
  const endpoint = Platform.OS === 'web' && !__DEV__
    ? '/api/pickup-address'
    : 'https://services.gugik.gov.pl/uug/';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const query = new URLSearchParams({
      request: 'GetAddress',
      address,
      srid: '4326',
      accuracy: '1',
      exact_number: '1',
    });
    const response = await fetch(`${endpoint}?${query}`, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Pickup geocoding failed');
    return exactPickupCoordinates(await response.json());
  } finally {
    clearTimeout(timeout);
  }
}
