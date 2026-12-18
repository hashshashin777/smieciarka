# Konto i wiadomości

## Kolejność wdrożenia

1. Na kopii bazy sprawdź obecność sekcji „Private conversations” z `supabase_schema.sql`. Potrzebne są tabele `item_conversations` i `item_messages` z kolumnami `conversation_id` oraz `recipient_id`. Sekcja poprzedza migrację moderacji z 16 grudnia. Nie uruchamiaj ponownie całego schematu na istniejącej bazie.
2. Przed aktualizacją wykonaj kopię zapasową. Na jednorazowej bazie deweloperskiej ze starym czatem uruchom przez psql plik `tests/member_upgrade.sql`. Test tworzy fikcyjne konta, wykonuje migrację i kończy transakcję przez ROLLBACK.
3. Migrację `20261218000100_member_accounts.sql` wykonuj w jednej transakcji. Łączy rozmowy tej samej pary w najstarszym wątku. Zachowuje wiadomości. Stare powiadomienia z identyfikatorem scalonego wątku mogą wymagać wejścia przez skrzynkę. Zachowana funkcja send_private_item_message obsługuje starszych klientów. Ich skrzynka może nadal opisywać wspólną rozmowę tytułem pierwszego ogłoszenia i pomijać załączniki. Wycofując aplikację, pozostaw zgodny schemat i nową funkcję pośredniczącą. Nie cofaj migracji po pojawieniu się nowych danych. Zaplanuj wspólne przełączenie klienta i bazy.
4. Skonfiguruj Supabase Auth dla zmiany adresu e-mail i SMS, ustaw przekierowania aplikacji i sprawdź dostarczenie kodów. Sprawdź Realtime dla tabeli `item_messages`. Używaj w kliencie tylko publicznego klucza. Nie wystawiaj schematu `account_private` przez API.
5. Przygotuj nowy build aplikacji z zależnościami SDK 58. Przetestuj aparat, galerię, linki logowania, powiadomienia i przycisk Wstecz na Androidzie i iOS.

## Zakres danych

Wizytówka pokazuje publiczne pola profilu, miesiąc dołączenia, liczbę ogłoszeń Oddam ze statusem taken oraz treść opinii bez danych recenzenta. Ten licznik nie oznacza liczby niezależnie zweryfikowanych odbiorów. Odbiorcę potwierdza autor w rozmowie przy wiadomości z ogłoszeniem. Opinia jest możliwa po potwierdzeniu. Formularz pomocy zapisuje zgłoszenia w problem_reports. Administratorzy z admin_users mają uprawnienie odczytu. Motyw i preferencje powiadomień są lokalne dla urządzenia.

Usuwanie wymaga aktywnej sesji utworzonej w ciągu 10 minut. Operacja dotyczy tylko auth.uid(). Awatar znika razem z rekordem profilu. Usuwanie zdjęć z items-photos przez Storage API następuje po transakcji, więc przerwanie połączenia może pozostawić osierocone pliki. Starsze pliki bez owner_id nie są usuwane automatycznie. Sprawdź czyszczenie magazynu na izolowanym projekcie przed publikacją.
