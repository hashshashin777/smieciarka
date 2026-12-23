import { PickupHistory } from './PickupHistory';
import { AccountAvatar } from './AccountAvatar';
import React, { createContext, useContext, useEffect, useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  ActivityIndicator,
  TouchableOpacity,
  Dimensions, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { MaterialCommunityIcons as Icon } from "@expo/vector-icons";
import { StorageCache } from "../services/storageCache";
import {
  supabase,
  mapCloudRowToPostItem,
  fetchSingleItemFromCloud,
} from "../services/supabase";
import { PostItem, UserProfile } from "../types";
import { AvatarEditor } from "./AvatarEditor";

type Profile = {
  display_name?: string;
  town?: string;
  bio?: string;
  avatar?: string | null;
  contact?: boolean;
  visible?: boolean;
};
type Card = Profile & { since: string; given: number; reviews?: string[] };
type Block = { target: string; label: string };
type Context = {
  user: UserProfile | null;
  visibleItem: (item: PostItem) => boolean;
  source: PostItem | null;
  dark: boolean;
  enabled: boolean;
  blocks: Block[];
  changeBlock: (target: string, label: string, add: boolean) => Promise<void>;
  theme: (dark: boolean) => Promise<void>;
  signOut: (incomplete?: boolean) => Promise<void>;
  notifications: () => void;
  open: (item: PostItem) => void;
  chat: (item: PostItem) => void;
  rename: (name: string) => void;
  onAvatarSaved: (id: string, uri: string | null) => void;
};
export const AccountContext = createContext<Context | null>(null);
const sections = {
  home: "Moje konto",
  edit: "Edytuj profil",
  avatar: "Zdjęcie profilowe",
  security: "Prywatność i bezpieczeństwo",
  email: "Zmień e-mail",
  phone: "Zmień telefon",
  password: "Zmień hasło",
  blocks: "Zablokowane osoby",
  help: "Pomoc i zgłoszenia",
  remove: "Usuń konto",
  profile: "Profil publiczny",
  preview: "Podgląd profilu",
};
type Section = keyof typeof sections;
export function leaveAccount() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}
export function AccountScreen() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const ctx = useContext(AccountContext);
  if (!ctx) return null;
  const page = Object.hasOwn(sections, section) ? (section as Section) : "home";
  return (
    <Panel key={page + ctx.user?.id + ctx.source?.id} page={page} ctx={ctx} />
  );
}
export function AccountButton({ children, style, onLogin }: {
  children: React.ReactNode;
  style: React.ComponentProps<typeof TouchableOpacity>["style"];
  onLogin: () => void;
}) {
  const ctx = useContext(AccountContext);
  const trigger = React.useRef<React.ComponentRef<typeof TouchableOpacity>>(null);
  const { width, height } = useWindowDimensions();
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(null);
  const close = () => setAnchor(null);
  useEffect(() => {
    if (!anchor) return;
    const subscription = Dimensions.addEventListener("change", close);
    return () => subscription.remove();
  }, [anchor]);
  function open() {
    if (!ctx?.user) return onLogin();
    trigger.current?.measureInWindow((x, y, w, h) => {
      setAnchor({
        top: Math.max(8, Math.min(y + h + 8, height - 180)),
        right: Math.max(8, Math.min(width - x - w, width - 368)),
      });
    });
  }
  return (
    <>
      <TouchableOpacity ref={trigger} style={style} onPress={open}
        accessibilityRole="button" accessibilityLabel="Moje konto"
        accessibilityState={{ expanded: !!anchor }}>
        {children}
      </TouchableOpacity>
      {anchor && ctx?.user && (
        <Modal transparent visible onRequestClose={close}>
          <Pressable style={{flex: 1}} onPress={close} accessibilityLabel="Zamknij menu konta" />
          <View style={{
            position: "absolute", ...anchor, width: Math.min(360, width - 16),
            maxHeight: Math.min(760, height - anchor.top - 16),
            backgroundColor: ctx.dark ? "#0B211D" : "#F2F7F4",
            borderRadius: 18, borderWidth: 1, borderColor: "#839C934D",
            boxShadow: "0 8px 28px rgba(0,30,20,0.18)", overflow: "hidden",
          }}>
            <Panel page="home" ctx={ctx} dismiss={close} />
          </View>
        </Modal>
      )}
    </>
  );
}

function Panel({ page, ctx, dismiss }: { page: Section; ctx: Context; dismiss?: () => void }) {
  const { user, source, dark } = ctx;
  const publicView = page === "profile" || page === "preview";
  const peer = page === "profile" ? source?.userId : user?.id;
  const [ads, setAds] = useState<PostItem[]>([]);
  const [card, setCard] = useState<Card | null>(null);
  const [profile, setProfile] = useState<Profile>({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState("");
  const [phone, setPhone] = useState("");
  const [refresh, setRefresh] = useState(0);
  const ink = dark ? "#F0FDF4" : "#143B31",
    muted = dark ? "#B6CCC7" : "#52665F",
    surface = dark ? "#19362F" : "#FFFFFF";
  const go = (next: Section) => {
    dismiss?.();
    router.push({ pathname: "/konto/[section]", params: { section: next } });
  };
  const name =
    (publicView ? card?.display_name : profile.display_name) ||
    (publicView
      ? source?.authorName && page === "profile"
        ? source.authorName
        : undefined
      : user?.name) ||
    "Sąsiad";
  const safeName =
    name.includes("@") || name.startsWith("Ty (") ? "Sąsiad" : name;
  useEffect(() => {
    let alive = true;
    async function load() {
      if (!supabase || !peer) throw Error("Profil jest niedostępny.");
      if (publicView) {
        const res = await supabase.rpc("member_card", { peer });
        if (res.error) throw Error("Nie udało się pobrać wizytówki.");
        if (res.data) {
          const listings: PostItem[] = [];
          for (let offset = 0; alive; offset += 100) {
            const result = await supabase
              .from("items")
              .select(
                "id,user_id,title,type,status,category,author_name,photos,created_at,expires_at,latitude,longitude",
              )
              .eq("user_id", peer)
              .eq("status", "active")
              .order("created_at", { ascending: false })
              .order("id")
              .range(offset, offset + 99);
            if (result.error) throw Error("Nie udało się pobrać ogłoszeń.");
            listings.push(...result.data.map(mapCloudRowToPostItem));
            if (result.data.length < 100) break;
          }
          if (alive) setAds(listings);
        }
        if (alive) setCard(res.data);
      } else {
        const auth = await supabase.auth.getUser();
        if (auth.data.user?.id !== peer) throw Error("Zaloguj się ponownie.");
        if (alive) setPhone(auth.data.user.phone || "");
        const res = await supabase
          .from("member_profiles")
          .select("display_name,town,bio,avatar,visible,contact")
          .eq("id", peer)
          .maybeSingle();
        if (res.error) throw Error("Nie udało się pobrać ustawień konta.");
        if (alive) setProfile(res.data ?? {});
      }
    }
    load()
      .catch((e) => {
        if (alive) {
          setFailed(true);
          setError(e.message);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [peer, publicView, refresh]);
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await action();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Nie udało się wykonać operacji. Spróbuj ponownie.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function save(change: Profile) {
    if (!supabase || !user) throw Error("Zaloguj się ponownie.");
    const result = await supabase
      .from("member_profiles")
      .upsert({ id: user.id, ...change })
      .select("id")
      .single();
    if (result.error)
      throw Error("Nie udało się zapisać profilu. Sprawdź dane i połączenie.");
    setProfile((p) => ({ ...p, ...change }));
    if (change.display_name) ctx.rename(change.display_name);
    if (change.avatar !== undefined) ctx.onAvatarSaved(user.id, change.avatar);
    setInfo("Zapisano zmiany.");
  }
  async function submit() {
    if (!supabase || !user) throw Error("Zaloguj się ponownie.");
    const text = value.trim();
    if (page === "edit") {
      const display_name = (profile.display_name ?? safeName).trim();
      if (display_name.length < 2 || display_name.includes("@"))
        throw Error("Wpisz publiczną nazwę bez adresu e-mail.");
      await save({
        display_name,
        town: profile.town?.trim() || "",
        bio: profile.bio?.trim() || "",
      });
    } else if (page === "help") {
      if (text.length < 5)
        throw Error("Opisz problem w co najmniej 5 znakach.");
      const { error } = await supabase
        .from("problem_reports")
        .insert({ body: text });
      if (error) throw Error("Nie udało się wysłać zgłoszenia.");
      setInfo("Przyjęliśmy zgłoszenie.");
      setValue("");
    } else if (page === "remove") {
      if (value !== "USUŃ KONTO") throw Error("Wpisz dokładnie USUŃ KONTO.");
      const { data: paths, error } = await supabase.rpc("erase_self", {
        confirmation: value,
      });
      if (error)
        throw Error(
          error.code === "42501"
            ? "Zaloguj się ponownie i spróbuj w ciągu 10 minut."
            : "Nie udało się usunąć konta. Skontaktuj się z pomocą.",
        );
      // Only paths returned by the authenticated deletion RPC are eligible.
      let incomplete = false;
      try {
        for (let i = 0; i < paths.length; i += 100) {
          const batch = paths.slice(i, i + 100);
          const result = await supabase.storage
            .from("items-photos")
            .remove(batch);
          if (result.error || result.data?.length !== batch.length)
            incomplete = true;
        }
      } catch {
        incomplete = true;
      }
      if (incomplete)
        setInfo(
          "Konto usunięto. Nie udało się potwierdzić usunięcia wszystkich plików.",
        );
      await StorageCache.clearAllUserData();
      await ctx.signOut(incomplete);
      router.replace("/");
    } else if (page === "phone" && pending) {
      const { error } = await supabase.auth.verifyOtp({
        phone: pending,
        token: code.trim(),
        type: "phone_change",
      });
      if (error) throw Error("Kod jest nieprawidłowy lub wygasł.");
      setPhone(pending);
      setPending("");
      setCode("");
      setValue("");
      setInfo("Potwierdzono numer.");
    } else {
      if (page === "phone" && !/^\+[1-9]\d{7,14}$/.test(text))
        throw Error("Podaj numer z prefiksem, np. +48 i 9 cyfr.");
      if (page === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text))
        throw Error("Sprawdź adres e-mail.");
      if (page === "password" && value.length < 10)
        throw Error("Hasło musi mieć co najmniej 10 znaków.");
      const { error } = await supabase.auth.updateUser(
        page === "phone"
          ? { phone: text }
          : page === "email"
            ? { email: text }
            : { password: value },
      );
      if (error)
        throw Error(
          "Zmiana nie powiodła się. Sprawdź dane i zaloguj się ponownie. " +
            (page === "phone" ? "Wymagana jest obsługa SMS." : ""),
        );
      if (page === "phone") setPending(text);
      setValue("");
      setInfo(
        page === "phone"
          ? "Wpisz kod z SMS."
          : page === "email"
            ? "Sprawdź pocztę na obu adresach i potwierdź zmianę."
            : "Hasło zmienione.",
      );
    }
  }
  type Glyph = React.ComponentProps<typeof Icon>["name"];
  const button = (
    label: string,
    action: () => void,
    icon: Glyph = "chevron-right",
    primary = false,
    danger = false,
  ) => (
    <Pressable
      key={label}
      disabled={busy}
      accessibilityRole="button"
      onPress={action}
      style={({ pressed }) => ({
        opacity: pressed || busy ? 0.65 : 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 52,
        padding: 14,
        borderRadius: 16,
        backgroundColor: danger ? "#992C32" : primary ? "#066047" : surface,
      })}
    >
      <Icon name={icon} size={22} color={primary || danger ? "white" : ink} />
      <Text
        style={{
          flex: 1,
          fontSize: 16,
          fontWeight: "600",
          color: primary || danger ? "white" : ink,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
  const link = (key: Section, icon: Glyph) =>
    button(sections[key], () => go(key), icon);
  const note = (s: string) => (
    <Text style={{ color: muted, lineHeight: 21 }}>{s}</Text>
  );
  const heading = (s: string) => (
    <Text
      accessibilityRole="header"
      style={{ fontWeight: "700", fontSize: 19, color: ink, marginTop: 12 }}
    >
      {s}
    </Text>
  );
  const field = (
    label: string,
    v: string,
    change: (s: string) => void,
    max = 160,
    multi = false,
    secret = false,
  ) => (
    <View style={{ gap: 6 }}>
      {note(label)}
      <TextInput
        accessibilityLabel={label}
        editable={!busy}
        value={v}
        onChangeText={change}
        maxLength={max}
        secureTextEntry={secret}
        autoCapitalize="none"
        autoCorrect={false}
        multiline={multi}
        style={{
          padding: 14,
          backgroundColor: surface,
          color: ink,
          borderWidth: 1,
          borderColor: "#88A69C",
          borderRadius: 14,
          minHeight: multi ? 112 : 50,
          fontSize: 16,
        }}
      />
    </View>
  );
  const avatar = publicView ? card?.avatar : profile.avatar;
  const identity = (
    <View style={{ alignItems: "center", gap: 12 }}>
      <Pressable
        disabled={publicView || busy}
        accessibilityLabel="Zmień zdjęcie"
        onPress={() => go("avatar")}
      >
        <AccountAvatar uri={avatar} name={safeName} size={110} color={ink}/>
        {!publicView && (
          <View
            style={{
              position: "absolute",
              bottom: 0,
              right: 0,
              padding: 9,
              borderRadius: 24,
              backgroundColor: "#066047",
            }}
          >
            <Icon name="camera" size={21} color="white" />
          </View>
        )}
      </Pressable>
      <Text style={{ fontWeight: "800", fontSize: 25, color: ink }}>
        {safeName}
      </Text>
    </View>
  );
  const listings = ads.filter((i) => i.userId === peer && ctx.visibleItem(i));
  const back = () => {
    if (!busy) leaveAccount();
  };
  const content = (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            width: "100%",
            maxWidth: 620,
            alignSelf: "center",
            padding: 20,
            gap: 12,
            paddingBottom: dismiss ? 18 : 60,
          }}
        >
          {!dismiss && <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable accessibilityLabel="Wróć" onPress={back} hitSlop={10}>
              <Icon name="arrow-left" color={ink} size={28} />
            </Pressable>
            <Text
              accessibilityRole="header"
              style={{ fontSize: 22, fontWeight: "700", color: ink, flex: 1 }}
            >
              {sections[page]}
            </Text>
          </View>}
          {loading || busy ? <ActivityIndicator color={ink} /> : null}
          {!!error && (
            <Text
              accessibilityRole="alert"
              style={{ color: dark ? "#FCA5A5" : "#AA2831" }}
            >
              {error}
            </Text>
          )}
          {!!info && note(info)}
          {failed &&
            button(
              "Spróbuj ponownie",
              () => {
                setFailed(false);
                setLoading(true);
                setError("");
                setRefresh((n) => n + 1);
              },
              "reload",
            )}
          {!loading && !failed && (
            <>
              {publicView &&
                (card ? (
                  <>
                    {identity}
                    {page === "profile" &&
                      source &&
                      source.userId !== user?.id &&
                      ctx.enabled &&
                      (card.contact !== false
                        ? button(
                            "Napisz wiadomość",
                            () => ctx.chat(source),
                            "message-outline",
                            true,
                          )
                        : note("Autor wyłączył wiadomości."))}
                    {page === "preview" &&
                      card.visible === false &&
                      note("Profil ukryty")}
                    {note(card.town || "Nie podano miejscowości")}
                    {note(
                      "W Wystawce od " +
                        card.since.split("-").reverse().join(".") +
                        "  ·  Oddane rzeczy: " +
                        card.given,
                    )}
                    {heading("O mnie")}
                    {note(card.bio || "Brak opisu.")}
                    {heading("Opinie po odbiorach")}
                    {card.reviews?.length
                      ? card.reviews.map((s, i) => (
                          <View key={i}>{note(s)}</View>
                        ))
                      : note("Brak opublikowanych opinii.")}
                    {heading("Aktywne ogłoszenia")}
                    {!listings.length && note("Brak aktywnych ogłoszeń.")}
                    {listings.map((i) => (
                      <Pressable
                        accessibilityRole="button"
                        key={i.id}
                        onPress={() =>
                          run(async () => {
                            const result = await fetchSingleItemFromCloud(i.id);
                            if (
                              !result.ok ||
                              !result.data ||
                              result.data.userId !== peer ||
                              !ctx.visibleItem(result.data)
                            )
                              throw Error("Ogłoszenie jest już niedostępne.");
                            ctx.open(result.data);
                          })
                        }
                        style={{
                          backgroundColor: surface,
                          padding: 12,
                          borderRadius: 16,
                          flexDirection: "row",
                          gap: 12,
                          alignItems: "center",
                        }}
                      >
                        {i.photos[0] ? (
                          <Image
                            source={{ uri: i.photos[0] }}
                            style={{ width: 80, height: 70, borderRadius: 12 }}
                          />
                        ) : (
                          <Icon
                            name="image-off-outline"
                            color={muted}
                            size={44}
                          />
                        )}
                        <Text
                          style={{ flex: 1, color: ink, fontWeight: "600" }}
                        >
                          {i.title}
                        </Text>
                      </Pressable>
                    ))}
                    {user &&
                      peer &&
                      peer !== user.id &&
                      button(
                        "Zablokuj użytkownika",
                        () =>
                          run(async () => {
                            await ctx.changeBlock(peer, safeName, true);
                            router.replace("/");
                          }),
                        "account-cancel-outline",
                      )}
                  </>
                ) : (
                  note("Ta wizytówka jest niedostępna.")
                ))}
              {page === "home" && (
                <>
                  {identity}
                  {button(
                    "Zobacz profil publiczny",
                    () => go("preview"),
                    "eye-outline",
                  )}
                  {button(
                    "Edytuj profil",
                    () => go("edit"),
                    "pencil-outline",
                    true,
                  )}
                  {user && <PickupHistory key={user.id} />}
                  {heading("Ustawienia")}
                  {button("Powiadomienia", () => { dismiss?.(); ctx.notifications(); }, "bell-outline")}
                  {link("security", "shield-account-outline")}
                  {button(
                    dark ? "Włącz jasny motyw" : "Włącz ciemny motyw",
                    () => run(() => ctx.theme(!dark)),
                    "theme-light-dark",
                  )}
                  {link("help", "help-circle-outline")}
                </>
              )}
              {page === "edit" && (
                <>
                  {field(
                    "Nazwa wyświetlana",
                    profile.display_name ?? safeName,
                    (s) => setProfile({ ...profile, display_name: s }),
                    60,
                  )}
                  {field(
                    "Miejscowość",
                    profile.town || "",
                    (s) => setProfile({ ...profile, town: s }),
                    80,
                  )}
                  {field(
                    "O mnie",
                    profile.bio || "",
                    (s) => setProfile({ ...profile, bio: s }),
                    320,
                    true,
                  )}
                  {note("To dane publiczne. Pomiń adres, telefon i e-mail.")}
                </>
              )}
              {page === "avatar" && (
                <>
                  <AvatarEditor
                    ink={ink}
                    busy={busy}
                    save={(uri) => run(() => save({ avatar: uri }))}
                  />
                  {profile.avatar &&
                    button(
                      "Usuń zdjęcie",
                      () => run(() => save({ avatar: null })),
                      "delete-outline",
                    )}
                </>
              )}
              {page === "security" && (
                <>
                  {note(
                    "E-mail i numer telefonu są prywatne. Ukrycie wizytówki nie usuwa ogłoszeń ani podpisu autora.",
                  )}
                  {button(
                    profile.visible === false
                      ? "Pokaż wizytówkę"
                      : "Ukryj wizytówkę",
                    () =>
                      run(() => save({ visible: profile.visible === false })),
                    "eye-outline",
                  )}
                  {button(
                    profile.contact === false
                      ? "Włącz odbieranie wiadomości"
                      : "Wyłącz odbieranie wiadomości",
                    () =>
                      run(() => save({ contact: profile.contact === false })),
                    "message-outline",
                  )}
                  {link("blocks", "account-cancel-outline")}
                  {link("email", "email-outline")}
                  {link("phone", "phone-outline")}
                  {link("password", "lock-outline")}
                  {link("remove", "delete-outline")}
                </>
              )}
              {page === "blocks" && (
                <>
                  {note(
                    "Blokada ukrywa ogłoszenia i uniemożliwia rozmowę między kontami.",
                  )}
                  {!ctx.blocks.length && note("Nie blokujesz żadnych osób.")}
                  {ctx.blocks.map((b) => (
                    <View key={b.target}>
                      {button(
                        "Odblokuj • " + b.label,
                        () =>
                          run(() => ctx.changeBlock(b.target, b.label, false)),
                        "account-check-outline",
                      )}
                    </View>
                  ))}
                </>
              )}
              {page === "help" && (
                <>
                  {heading("Jak ustawić radar?")}
                  {note(
                    "Otwórz Powiadomienia i wybierz odległość oraz kategorie.",
                  )}
                  {heading("Jak zgłosić ogłoszenie?")}
                  {note(
                    "W szczegółach ogłoszenia wybierz zgłoszenie. Inny problem możesz opisać poniżej. Nie podawaj hasła ani kodów SMS.",
                  )}
                  {field("Opis problemu", value, setValue, 2000, true)}
                </>
              )}
              {page === "phone" &&
                (pending ? (
                  field("Kod SMS", code, setCode, 10)
                ) : (
                  <>
                    {note(phone || "Brak numeru")}
                    {field("Nowy numer z prefiksem kraju", value, setValue, 16)}
                  </>
                ))}
              {page === "email" && (
                <>
                  {note(user?.email || "Brak adresu")}
                  {field("Nowy e-mail", value, setValue, 254)}
                </>
              )}
              {page === "password" &&
                field(
                  "Nowe hasło (minimum 10 znaków)",
                  value,
                  setValue,
                  128,
                  false,
                  true,
                )}
              {page === "remove" && (
                <>
                  {note(
                    "Trwale usuniesz konto, swoje ogłoszenia, wpisy, profil i rozmowy. Tej operacji nie można cofnąć. Wymagane logowanie w ciągu ostatnich 10 minut.",
                  )}
                  {field(
                    "Aby potwierdzić, wpisz USUŃ KONTO",
                    value,
                    setValue,
                    20,
                  )}
                  {button(
                    "Usuń konto bezpowrotnie",
                    () => run(submit),
                    "delete-outline",
                    false,
                    true,
                  )}
                </>
              )}
              {["email", "phone", "password", "edit", "help"].includes(page) &&
                button(
                  page === "help"
                    ? "Wyślij zgłoszenie"
                    : page === "phone" && !pending
                      ? "Wyślij SMS"
                      : "Zapisz",
                  () => run(submit),
                  "check",
                  true,
                )}
            </>
          )}
          {page === "home" &&
            user &&
            button(
              "Wyloguj się",
              () =>
                run(async () => {
                  dismiss?.(); await ctx.signOut();
                  router.replace("/");
                }),
              "logout",
            )}
        </ScrollView>
  );
  if (dismiss) return content;
  return (
    <Modal visible animationType="none" onRequestClose={back}>
      <SafeAreaView style={{ flex: 1, backgroundColor: dark ? "#0B211D" : "#F2F7F4" }}>
        {content}
      </SafeAreaView>
    </Modal>
  );
}