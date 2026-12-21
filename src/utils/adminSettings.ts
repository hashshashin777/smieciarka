import { fields, isConfig, type Field, type GlobalSettings } from './globalSettings';

export const help: Record<Field, string> = {
adEvery: "Po tylu ogłoszeniach na liście pojawi się baner. Na przykład 10 oznacza reklamę po dziesiątej, dwudziestej i każdej kolejnej dziesiątce ofert.",
adFull: "Po zamknięciu szczegółów otwartych z listy może pojawić się reklama na cały ekran. Można ją od razu zamknąć.",
adDaily: "Tyle reklam na cały ekran może zobaczyć jedna osoba na tym urządzeniu w ciągu dnia. Licznik zaczyna się od nowa o północy.",
adGap: "Co najmniej tyle minut trzeba odczekać przed kolejną reklamą na cały ekran. Przerwa obowiązuje również po północy.",
adBoard: "Pokazuje baner nad wpisami na tablicy sąsiedzkiej. Wyłącz, aby zostawić więcej miejsca na wpisy.",
adMap: "Włącza osobną reklamę mapy. Na komputerze zastępuje ona główny baner WWW na czas emisji. Po wyłączeniu wraca główny baner WWW, jeśli jest aktywny. Na telefonie reklama nad mapą znika.",
adChat: "Pokazuje baner nad rozmowami. Reklama nie korzysta z treści wiadomości ani z danych rozmówców.",
radarDaily: "Tyle powiadomień radaru może dostać osoba na tym urządzeniu w ciągu lokalnego dnia. Zbiorczy alert liczy się raz. Czat i prywatne przypomnienia są osobne.",
radarProfiles: "Liczba profili na urządzeniu. Po obniżeniu limitu działają pierwsze profile.",
radarRange: "Ogranicza promień każdego profilu bez usuwania zapisanych preferencji.",
radarHistory: "Maksymalna liczba dopasowań na urządzeniu. Zero wyłącza historię.",
radarLive: "Pozwala śledzić nowe potwierdzenia na miejscu i filtrować oferty LIVE.",
radarKm: "Tak daleko szukamy nowych ogłoszeń wokół każdego miejsca. Osoba, która wybrała własny zasięg, zachowa go.",
radarPlaces: "Tyle miejscowości można obserwować jednocześnie. Po obniżeniu limitu działają pierwsze miejsca na liście. Bez listy obowiązuje bieżąca okolica.",
radarPhrases: "Użytkownik może wpisać tyle fraz. Wystarczy jedna w tytule lub opisie. Przy niższym limicie sprawdzamy pierwsze frazy z listy.",
radarGroup: "Łączy zdarzenia z 30 sekund w jeden alert. Po wyłączeniu pierwszy pasujący alert przychodzi od razu. Nadal obowiązują odstępy i cisza nocna.",
radarNew: "Pozwala wysyłać informacje o nowych Wystawkach i ofertach Oddam zgodnych z ustawieniami odbiorcy. Wyłączenie zatrzymuje te alerty dla wszystkich.",
radarChanges: "Osoby, które włączyły te alerty, dowiedzą się o zmianach dostępności zapisanych ofert. Nie muszą być w pobliżu przedmiotu.",
bookingOn: "Zalogowani mogą zarezerwować przedmiot od innego konta. Po wyłączeniu nadal można dokończyć lub anulować wcześniejsze rezerwacje.",
bookingHours: "Od chwili potwierdzenia przez oddającego tyle godzin pozostaje na odbiór. Termin nie przekroczy końca ogłoszenia.",
bookingLimit: "Tyle przedmiotów jedna osoba może jednocześnie rezerwować. Wliczamy także prośby czekające na odpowiedź.",
bookingReply: "Tyle godzin ma autor na przyjęcie nowej prośby. Po terminie może ona zostać automatycznie anulowana bez kary dla odbierającego.",
bookingAuto: "Po upływie czasu na odpowiedź lub odbiór przedmiot znów można zarezerwować. Po wyłączeniu uczestnicy sami zamykają rezerwację.",
missLimit: "Po tylu nieodebranych przedmiotach zgłoszonych przez oddających konto traci czasowo możliwość nowych rezerwacji. Sam upływ czasu nie nalicza kary.",
missDays: "Po przekroczeniu limitu nieodebranych przedmiotów tyle dni trzeba odczekać przed kolejną rezerwacją. Pozostałe funkcje konta działają.",
warnLimit: "Po tylu ostrzeżeniach od ostatniego ograniczenia konto traci czasowo możliwość publikowania, głosowania i pisania.",
hideReports: "Gdy tyle różnych zalogowanych kont zgłosi ofertę, znika ona do decyzji moderatora. Goście mogą zgłaszać, ale nie decydują o ukryciu.",
firstHours: "Po pierwszym przekroczeniu progu ostrzeżeń konto przez tyle godzin może tylko czytać i zgłaszać problemy.",
repeatDays: "Jeśli konto było już ograniczone, kolejny komplet ostrzeżeń wstrzyma publikowanie na tyle dni. Bezterminowo może to zrobić tylko moderator.",
firstReview: "Pierwsza oferta zalogowanego autora czeka w sekcji Moderacja treści. Opublikuj ją po sprawdzeniu. Nie dotyczy gości.",
spamFilter: "Odrzuca nowe teksty z długimi seriami takich samych znaków lub wielokrotnie powtórzonym słowem w ofertach, na tablicy i w czacie.",
listingLinks: "Nie pozwala dodawać adresów stron do ofert i wpisów na tablicy. Wyłączenie pozostawia aktywną listę zablokowanych domen.",
guestLinks: "Blokuje adresy stron w kontakcie gościa na tablicy i w wiadomościach bez pełnego konta. Nie otwiera gościom prywatnego czatu.",
wordFilter: "Odrzuca oferty, wpisy i wiadomości zawierające słowo lub frazę z listy poniżej. Wielkość liter nie ma znaczenia.",
searchKm: "Tak daleko od wybranego miejsca szukamy ofert na początku. Własny wybór użytkownika ma pierwszeństwo.",
duplicateMeters: "Blokujemy kolejny wpis tego samego rodzaju i o takim samym tytule w tej odległości od aktywnej oferty. Porównujemy publiczne pinezki.",
duplicateHours: "Tak długo po dodaniu oferty sprawdzamy, czy ktoś nie dodaje jej ponownie w tym samym miejscu.",
privacyMeters: "Przesuwa już przybliżony punkt na środek pola tej szerokości. Większe pola łączą więcej miejsc. Dokładne adresy udostępnione za zgodą pozostają bez zmian.",
publishKm: "Przy dodawaniu porównujemy wybrane miejsce z aktualną lokalizacją telefonu lub komputera. Dalej położone miejsca są odrzucane.",
clusterPins: "Na oddalonej mapie pobliskie oferty tworzą jeden znacznik z liczbą. Po przybliżeniu widać je osobno.",
showDistance: "Na kartach i w szczegółach widać odległość od wybranej pozycji. Wyłączenie ukrywa liczbę, zachowując filtry.",
confirmAfterHours: "Po tym czasie od publikacji lub ostatniego potwierdzenia karta Wystawki poprosi osobę w pobliżu o sprawdzenie, czy przedmiot wciąż tam jest.",
confirmMeters: "Jak blisko Wystawki trzeba być, aby wybrać „Jeszcze stoi”. Aplikacja sprawdzi bieżącą pozycję dopiero przy potwierdzaniu.",
confirmValidHours: "Jak długo od ostatniego głosu „Jeszcze stoi” uznajemy informację o dostępności za aktualną. Nie zmienia daty wygaśnięcia ogłoszenia.",
voteAgeHours: "Ile godzin od założenia konta trzeba odczekać przed głosowaniem. Zero pozwala głosować od razu.",
guestVotes: "Pozwala osobom bez konta zgłaszać zabranie i potwierdzać dostępność. Wyłączenie wymaga zalogowania.",
hideUnconfirmed: "Ukrywa Wystawkę na mapie i listach po czasie na potwierdzenie, jeśli brak świeżego głosu. Pozostaje dostępna przez bezpośredni link. Nie usuwa oferty.",
highlightConfirmed: "Pokazuje zielone oznaczenie przy Wystawkach z aktualnym potwierdzeniem. Nie zmienia ich terminu ani liczby głosów.",
maxExtensions: "Ile razy można wydłużyć jedną ofertę przed jej wygaśnięciem. Zero wyłącza przedłużanie. Po przywróceniu licznik zaczyna się od nowa.",
restoreDays: "Przez ile dni po terminie można ponownie pokazać wygasłe ogłoszenie. Później trzeba dodać nowe.",
photoCount: "Ile zdjęć można dołączyć do nowej oferty. Pierwsze będzie widoczne na liście. Istniejące zdjęcia pozostają bez zmian.",
photoMB: "Największy dozwolony rozmiar pojedynczego zdjęcia po przygotowaniu przez aplikację. Magazyn testowy przyjmuje do 5 MB.",
titleLimit: "Maksymalna liczba znaków w tytule dodawanego ogłoszenia, razem ze spacjami.",
descriptionLimit: "Ile znaków ze spacjami można wpisać w opisie nowego ogłoszenia. Nie skraca wcześniejszych opisów.",
postGapSeconds: "Ile sekund trzeba poczekać przed dodaniem następnej oferty. Dla gości liczymy odstęp na urządzeniu, dla zalogowanych na koncie. Zero wyłącza przerwę.",
streetPhoto: "Po włączeniu nie można dodać znaleziska bez zdjęcia. Po wyłączeniu nadal można je dołączyć.",
giveawayPhoto: "Po włączeniu osoba oddająca rzecz musi dołączyć zdjęcie. Nie wpływa na Wystawki.",
  autoExpireHours:
    'Jak długo nowa Wystawka będzie widoczna od publikacji. Po tym czasie wygasa. Nie zmienia terminów już dodanych ogłoszeń.',
  autoExpireOddamDays:
    'Po ilu dniach wygasa nowe ogłoszenie Oddam. Już opublikowane oferty zachowują swój termin.',
  extensionHours:
    'O tyle godzin przesunie się koniec ogłoszenia po jednym przedłużeniu. Jeśli wygasa o 16:00, dodatkowe 2 godziny przesuną termin na 18:00.',
  boardDays:
    'Po tylu dniach nowy wpis na tablicy przestanie być aktualny. To osobny termin od ofert Oddam i Wystawek.',
  reminderHours:
    'Ile godzin przed końcem oferty Oddam przypomnieć autorowi o wygaśnięciu. Na telefonie muszą być dozwolone powiadomienia.',
  expiringWindowHours:
    'Jak wcześnie pokazać ofertę Oddam na liście wygasających. Przy 48 godzinach pojawi się tam dwa dni przed końcem.',
  guestDaily:
    'Ile ogłoszeń gość może dodać w ciągu dnia. Liczymy dane zapisane na tym urządzeniu. Nowy dzień zaczyna się o północy czasu polskiego.',
  accountDaily:
    'Ile nowych ogłoszeń może dodać w ciągu dnia jedna zalogowana osoba. Limit dotyczy całego konta, również po zmianie urządzenia.',
  guestActive:
    'Ile niewygasłych ogłoszeń gość może mieć jednocześnie na tym urządzeniu. Zwolni miejsce, gdy któreś przestanie być aktywne.',
  accountActive:
    'Ile ogłoszeń może być aktywnych jednocześnie na jednym koncie. Obniżenie limitu nie usuwa już opublikowanych ofert.',
  voteThreshold:
    'Ile potwierdzeń „Już zabrane” potrzeba, aby ogłoszenie zniknęło z mapy. Niższa wartość przyspiesza usuwanie, ale zwiększa ryzyko pomyłki.',
  reportDaily:
    'Ile razy dziennie jedna osoba może zgłosić problem do moderacji. To osobny limit od głosów „Już zabrane”.',
  radiusKm:
    'Jak daleko od użytkownika szukać ogłoszeń na mapie. Bez dostępu do lokalizacji nie można odmierzyć tej odległości.',
  markers:
    'Ile ogłoszeń pokazać naraz na mapie. Gdy znamy położenie użytkownika, pierwszeństwo mają najbliższe przedmioty.',
  messageLength:
    'Ile znaków ze spacjami może mieć jedna wiadomość na czacie. Dłuższy tekst trzeba skrócić lub podzielić.',
  messagesMinute:
    'Ile wiadomości jedna osoba może wysłać w ciągu minuty. Po osiągnięciu limitu musi chwilę poczekać.',
  quietStart:
    'Od tej godziny radar nie wysyła alertów o nowych przedmiotach. Obowiązuje czas na urządzeniu. Ustaw obie godziny tak samo, aby wyłączyć ciszę.',
  quietEnd:
    'Od tej godziny radar znów może powiadamiać. Na przykład cisza od 22 do 8 trwa przez noc do ósmej rano.',
  alertMinutes:
    'Ile minut musi upłynąć od poprzedniego alertu radaru do następnego. Większa liczba oznacza mniej powiadomień.',
  bannerIntervalSeconds:
    'Ile sekund widać jeden baner przed pokazaniem następnego. Zmianę widać, gdy jest kilka banerów.',
  adPauseSeconds:
    'O ile sekund dłużej pokazać ostatni baner przed powrotem do pierwszego. Zero oznacza zwykłe tempo bez dodatkowego czekania.',
};
export function parseSettings(raw: string): GlobalSettings | null {
  try {
    const data = JSON.parse(raw);
    return isConfig(data) && Object.keys(data).length === fields.length ? data : null;
  } catch {
    return null;
  }
}
export const differences = (a: GlobalSettings, b: GlobalSettings) =>
  fields.filter(({ key }) => a[key] !== b[key]);
export const sections: Partial<Record<Field, string>> = {
maxExtensions: 'Ogłoszenia',
confirmAfterHours: 'Dostępność przedmiotów',
  autoExpireHours: 'Ważność i przypomnienia',
  guestDaily: 'Limity ogłoszeń',
  warnLimit: 'Moderacja',
  searchKm: 'Mapa',
  bookingOn: 'Rezerwacje',
  messageLength: 'Czat',
  radarDaily: 'Alerty radaru',
  adEvery: 'Banery',
};
export const groups = fields.reduce<{ name: string; items: typeof fields }[]>((list, f) => {
  const name = sections[f.key];
  if (name) list.push({ name, items: [] });
  list[list.length - 1].items.push(f);
  return list;
}, []);
export function resetGroup(values: GlobalSettings, source: GlobalSettings, items: typeof fields) {
  const next = { ...values };
  for (const { key } of items) next[key] = source[key];
  return next;
}