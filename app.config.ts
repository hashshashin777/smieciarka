import { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const preview = process.env.EXPO_PUBLIC_APP_VARIANT === 'preview';
  const androidMapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY;

  return {
    ...config,
    name: preview ? 'Wystawka Test' : config.name ?? 'Śmieciarka',
    ...(preview && {
      scheme: 'wystawka-test',
      ios: { ...config.ios, bundleIdentifier: 'fun.wystawka.app.preview' },
    }),
    slug: config.slug ?? 'smieciarka',
    android: {
      ...config.android,
      ...(preview && { package: 'fun.wystawka.app.preview', intentFilters: [] }),
      config: {
        ...config.android?.config,
        ...(androidMapsApiKey
          ? {
              googleMaps: {
                apiKey: androidMapsApiKey,
              },
            }
          : {}),
      },
    },
  };
};
