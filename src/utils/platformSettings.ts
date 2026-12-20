export const devices = { web: 'WWW', android: 'Android', ios: 'iOS' };
export type Device = keyof typeof devices;
export const tones = { info: 'Informacja', warning: 'Uwaga', urgent: 'Pilne' };
export const colors = { info: '#075985', warning: '#9A3412', urgent: '#991B1B' };
export const toggles = {
  beta: [
    'Oznaczenie Beta',
    'Dodaje słowo Beta przed treścią paska. Wyłączenie usuwa oznaczenie, ale nie zmienia ręcznie wpisanego tekstu.',
  ],
  persistent: [
    'Wysoki priorytet',
    'Pasek pozostanie widoczny bez przycisku zamknięcia aż do końca ustawionego czasu lub wyłączenia go przez administratora.',
  ],
  registration: [
    'Rejestracja e-mail',
    'Pozwala założyć konto w formularzu tej wersji aplikacji. Po wyłączeniu dotychczasowe konta nadal istnieją.',
  ],
  login: [
    'Logowanie w aplikacji',
    'Pozwala rozpocząć nową sesję. Wyłączenie ukrywa też rejestrację, ale nie wylogowuje użytkowników. Przed zmianą zachowaj dostęp administratora na innej platformie.',
  ],
  guests: [
    'Przeglądanie bez konta',
    'Po wyłączeniu przed wejściem trzeba się zalogować. Opcje konta i logowanie muszą być wtedy włączone.',
  ],
  map: [
    'Mapa znalezisk',
    'Udostępnia widok z pinezkami. Po wyłączeniu pozostaje lista. Wybór miejsca podczas dodawania ogłoszenia nadal działa.',
  ],
  board: [
    'Tablica społeczności',
    'Pokazuje wpisy, także zapisane, i pozwala korzystać z tablicy. Wyłączenie nie usuwa wpisów.',
  ],
  chat: [
    'Czat sąsiedzki',
    'Udostępnia skrzynkę i rozmowy. Wyłączenie zatrzymuje też wysyłanie, ale zachowuje wiadomości.',
  ],
  maintenance: [
    'Przerwa techniczna',
    'Zamiast aplikacji użytkownicy zobaczą komunikat o przerwie. Edytorzy mogą otworzyć panel i zakończyć przerwę.',
  ],
  readOnly: [
    'Tylko do odczytu',
    'Wstrzymuje dodawanie i zmiany ogłoszeń, wpisów, głosów oraz wiadomości. Czytanie, prywatne ustawienia i zgłaszanie problemów pozostają dostępne.',
  ],
  guestPosts: [
    'Publikacje gości',
    'Pozwala osobom bez konta dodawać ogłoszenia i wpisy na tablicy. Wyłączenie pozostawia możliwość przeglądania.',
  ],
  giveaways: [
    'Dodawanie Oddam',
    'Pozwala publikować nowe oferty Oddam. Wcześniejsze oferty pozostają widoczne.',
  ],
  streetPosts: [
    'Dodawanie Wystawek',
    'Pozwala dodawać znaleziska z ulicy. Wyłączenie nie usuwa już dodanych Wystawek.',
  ],
  boardPosts: [
    'Dodawanie wpisów na tablicy',
    'Pozwala dodawać wpisy na tablicy. Dotychczasowe wpisy można nadal czytać.',
  ],
  chatSend: [
    'Wysyłanie wiadomości',
    'Pozwala wysyłać nowe wiadomości na czacie. Po wyłączeniu nadal można czytać wcześniejsze rozmowy.',
  ],
  accountsEnabled: [
    'Opcje konta',
    'Pokazuje opcje konta i logowania na tej platformie. Ukrycie nie usuwa kont, nie wylogowuje i nie blokuje logowania na serwerze. Edytor zachowuje dostęp.',
  ],
  adsEnabled: [
    'Banery reklamowe',
    'Pokazuje grafiki reklamowe. Po wyłączeniu grafiki pozostają zapisane, ale znikają z widoku użytkowników.',
  ],
  autoExpireEnabled: [
    'Ukrywaj po terminie',
    'Wyłączenie może ponownie pokazać aktywne oferty po terminie na tej platformie. Nie zmienia dat ani nie przywraca zabranych rzeczy.',
  ],
  bannerEnabled: [
    'Pasek informacyjny',
    'Pokazuje wiadomość na górze ekranu w wybranym okresie. Wyłączenie ukrywa ją bez usuwania tekstu.',
  ],
};
export type Options = Record<keyof typeof toggles, boolean> & {
  bannerColor: keyof typeof palette;
  maintenanceText: string;
  minimumVersion: string;
  suggestedVersion: string;
  storeUrl: string;
  welcomeText: string;
  bannerText: string;
  tone: keyof typeof tones;
  start: number;
  end: number;
};
export type Platforms = Partial<Record<Device, Options>>;
export const standard: Options = {
  beta: true,
  persistent: false,
  bannerColor: 'auto',
  maintenanceText: 'Wróć za chwilę. Sprawdzamy dostępność co minutę.',
  minimumVersion: '',
  suggestedVersion: '',
  storeUrl: '',
  registration: true,
  login: true,
  guests: true,
  map: true,
  board: true,
  chat: true,
  maintenance: false,
  readOnly: false,
  welcomeText: '',
  guestPosts: true,
  giveaways: true,
  streetPosts: true,
  boardPosts: true,
  chatSend: true,
  accountsEnabled: true,
  adsEnabled: true,
  autoExpireEnabled: true,
  bannerEnabled: true,
  bannerText: 'Wersja Beta 0.1 • Aplikacja jest w trakcie rozwoju.',
  tone: 'warning',
  start: 0,
  end: 0,
};
export const keys = Object.keys(standard) as (keyof Options)[];
export function validOptions(x: Options) {
  return (
    !!x &&
    extraValid(x) &&
    (x.guests || (x.accountsEnabled && x.login)) &&
    typeof x.welcomeText === 'string' &&
    x.welcomeText.length <= 180 &&
    Object.keys(x).length === keys.length &&
    Object.keys(toggles).every((k) => typeof x[k as keyof Options] === 'boolean') &&
    typeof x.bannerText === 'string' &&
    !!x.bannerText.trim() &&
    x.bannerText.length <= 240 &&
    Object.hasOwn(tones, x.tone) &&
    [x.start, x.end].every((v) => Number.isSafeInteger(v) && v >= 0 && v <= 9999999999999) &&
    (!x.end || x.start < x.end)
  );
}
export function activeNotice(x: Options, time: number) {
  return x.bannerEnabled && time >= x.start && (!x.end || time < x.end);
}
const pad = (n: number) => String(n).padStart(2, '0');
export function formatTime(ms: number) {
  if (!ms) return '';
  const d = new Date(ms);
  return (
    [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-') +
    ' ' +
    pad(d.getHours()) +
    ':' +
    pad(d.getMinutes())
  );
}
export function parseTime(text: string) {
  if (!text.trim()) return 0;
  const t = Date.parse(text.trim().replace(' ', 'T') + ':00');
  return Number.isFinite(t) && formatTime(t) === text.trim() ? t : NaN;
}
export function describe(k: keyof Options, v: Options) {
  const val = v[k];
  if (typeof val === 'boolean') return val ? 'Włączone' : 'Wyłączone';
  if (typeof val === 'number') return formatTime(val) || 'Bez ograniczeń';
  if (k === 'bannerColor') return palette[v.bannerColor];
  return k === 'tone' ? tones[v.tone] : val || 'Brak';
}
export function getOptions(p: Platforms | undefined, d: Device) {
  const source = p?.[d];
  const x = source ? { ...standard, ...source } : undefined;
  return x && validOptions(x) ? x : standard;
}
export const labels = {
  beta: toggles.beta[0],
  persistent: toggles.persistent[0],
  bannerColor: 'Kolor paska',
  maintenanceText: 'Komunikat o przerwie',
  minimumVersion: 'Minimalna wersja',
  suggestedVersion: 'Zalecana wersja',
  storeUrl: 'Adres aplikacji w sklepie',
  registration: toggles.registration[0],
  login: toggles.login[0],
  guests: toggles.guests[0],
  map: toggles.map[0],
  board: toggles.board[0],
  chat: toggles.chat[0],
  maintenance: toggles.maintenance[0],
  readOnly: toggles.readOnly[0],
  welcomeText: 'Powitanie',
  guestPosts: toggles.guestPosts[0],
  giveaways: toggles.giveaways[0],
  streetPosts: toggles.streetPosts[0],
  boardPosts: toggles.boardPosts[0],
  chatSend: toggles.chatSend[0],
  accountsEnabled: toggles.accountsEnabled[0],
  adsEnabled: toggles.adsEnabled[0],
  autoExpireEnabled: toggles.autoExpireEnabled[0],
  bannerEnabled: toggles.bannerEnabled[0],
  bannerText: 'Treść paska',
  tone: 'Rodzaj komunikatu',
  start: 'Początek',
  end: 'Koniec',
};

export function publicationError(o: Options, kind: string, guest: boolean) {
  if (o.readOnly || o.maintenance) return 'Publikowanie jest wstrzymane na czas przerwy.';
  if (kind === 'board' && !o.board) return 'Tablica jest chwilowo niedostępna.';
  if (guest && (!o.guests || !o.guestPosts))
    return 'Publikowanie bez konta jest wstrzymane. Zaloguj się, aby dodać wpis.';
  if (kind === 'board') return o.boardPosts ? '' : 'Dodawanie wpisów na tablicy jest wstrzymane.';
  if (kind === 'oddam') return o.giveaways ? '' : 'Dodawanie ofert Oddam jest wstrzymane.';
  return o.streetPosts ? '' : 'Dodawanie Wystawek jest wstrzymane.';
}

export function allowedView<T extends string>(view: T, options: Options, fallback: T): T {
  return (view === 'map' && !options.map) ||
    (view === 'board' && !options.board) ||
    (view === 'chat' && !options.chat)
    ? fallback
    : view;
}
export function entryMode(o: Options, member: boolean, editor: boolean) {
  if (editor) return 'normal';
  if (o.maintenance) return 'maintenance';
  if (!member && !o.guests) return 'login';
  return 'normal';
}

export const palette = {
  auto: 'Według rodzaju',
  blue: 'Niebieski',
  navy: 'Granatowy',
  teal: 'Turkusowy',
  green: 'Zielony',
  olive: 'Oliwkowy',
  gold: 'Złoty',
  orange: 'Pomarańczowy',
  red: 'Czerwony',
  berry: 'Malinowy',
  purple: 'Fioletowy',
  graphite: 'Grafitowy',
  black: 'Czarny',
};
const fixedColors = {
  blue: '#1D4ED8',
  navy: '#1E3A5F',
  teal: '#00756F',
  green: '#065F46',
  olive: '#526719',
  gold: '#926400',
  orange: '#C34800',
  red: '#CC192B',
  berry: '#AD1457',
  purple: '#7534AC',
  graphite: '#475569',
  black: '#151515',
};
export function noticeColor(o: Pick<Options, 'bannerColor' | 'tone'>) {
  return o.bannerColor === 'auto' ? colors[o.tone] : fixedColors[o.bannerColor];
}
export function noticeText(o: Options) {
  const text = o.bannerText === standard.bannerText ? 'Aplikacja jest w trakcie rozwoju.' : o.bannerText;
  return tones[o.tone] + ' · ' + (o.beta ? 'Beta · ' : '') + text;
}
export function compareVersions(a: string, b: string) {
  const other = b.split('.').map(Number);
  return (
    a
      .split('.')
      .map((v, i) => Number(v) - other[i])
      .find((v) => v !== 0) ?? 0
  );
}
const versionPattern = /^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/;
export function validStore(device: Device, url: string) {
  if (!url) return true;
  if (device === 'android') return url === 'https://play.google.com/store/apps/details?id=fun.wystawka.app';
  return (
    device === 'ios' &&
    /^https:\/\/apps\.apple\.com\/(?:[a-z]{2}\/)?app\/(?:[a-zA-Z0-9_-]+\/)?id[0-9]{6,15}$/.test(url)
  );
}
function extraValid(o: Options) {
  return (
    typeof o.maintenanceText === 'string' &&
    !!o.maintenanceText.trim() &&
    o.maintenanceText.length <= 240 &&
    typeof o.bannerColor === 'string' &&
    Object.hasOwn(palette, o.bannerColor) &&
    [o.minimumVersion, o.suggestedVersion].every(
      (v) => typeof v === 'string' && (!v || versionPattern.test(v)),
    ) &&
    typeof o.storeUrl === 'string' &&
    (!o.storeUrl || validStore('ios', o.storeUrl) || validStore('android', o.storeUrl)) &&
    (!(o.minimumVersion || o.suggestedVersion) || !!o.storeUrl) &&
    (!o.minimumVersion || !o.suggestedVersion || compareVersions(o.minimumVersion, o.suggestedVersion) <= 0)
  );
}
export function updateStatus(o: Options, device: Device, version: string | null) {
  if (
    device === 'web' ||
    !version ||
    !versionPattern.test(version) ||
    !o.storeUrl ||
    !validStore(device, o.storeUrl)
  )
    return 'none';
  if (o.minimumVersion && compareVersions(version, o.minimumVersion) < 0) return 'required';
  if (o.suggestedVersion && compareVersions(version, o.suggestedVersion) < 0) return 'suggested';
  return 'none';
}
