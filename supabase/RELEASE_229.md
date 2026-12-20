# Wystawka • wydanie WWW 248

Produkcja ma wpis 20261220072124 admin_platform_settings_through_scoped_moderation_calendar_history_229. Poniższe pliki zastosowano w tej kolejności w jednym wpisie, z dodatkowymi kontrolami przed i po. Nie uruchamiać ich ponownie na produkcji. Test ma osobne wpisy.

- 20261219030000_platform_settings.sql
- 20261219040000_publication_switches.sql
- 20261219050000_service_modes.sql
- 20261219060000_release_notices.sql
- 20261219070000_listing_rules.sql
- 20261219080000_availability_rules.sql
- 20261219090000_location_rules.sql
- 20261219100000_moderation_rules.sql
- 20261219220000_oddam_bookings.sql
- 20261219223000_radar_controls.sql
- 20261219233000_ad_placements.sql
- 20261220000100_shared_ad_creatives.sql
- 20261220010000_scoped_moderation_calendar_history.sql

notice_palette zastosowano osobno na obu środowiskach. Identyfikatory czasowe różnią się od lokalnych. Przed db push porównać historię docelową, w tym wcześniejsze bootstrapy, member_accounts i central_listing_settings. Ta mapa nie zmienia historii migracji.
