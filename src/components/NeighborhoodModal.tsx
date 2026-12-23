import { syncChatPush } from '../services/radarCloud';
import { RadarPush } from './RadarResults';
import { useSettings } from '../hooks/useGlobalSettings';
import { POLISH_CITIES, normalizePolishText } from '../constants/cities';
import { phrasesFrom } from '../utils/radar';
import { SettingLabel } from './SettingLabel';
import {useThemeStyles} from '../hooks/useThemeStyles';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Switch,
  Alert,
  ScrollView, TextInput,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Slider from '@react-native-community/slider';
import { APP_FONT, CATEGORIES } from '../constants/categories';
import { ItemCategory } from '../types';
import { useWebModalEscape } from '../hooks/useWebModalEscape';
import {
  NeighborhoodSettings, RadarProfile,
  NeighborhoodScope,
  MAX_NEIGHBORHOOD_RADIUS_KM,
  NEIGHBORHOOD_SCOPE_OPTIONS,
  clampNeighborhoodRadius,
  clampAlertRadiusKm,
  formatRadiusLabel,
  getNeighborhoodScope,
  getNeighborhoodDisplayValue,
  getNeighborhoodLabel,
} from '../services/storageCache';
import {
  getPushPermissionStatus,
  registerForPushNotificationsAsync,
} from '../services/notifications';

interface NeighborhoodModalProps {
  account?:string;
  publicKey:string;
  reminderHours: number;
  extensionHours: number;
  visible: boolean;
  onClose: () => void;
  settings: NeighborhoodSettings;
  onSaveSettings: (settings: NeighborhoodSettings) => Promise<void>;
  itemsInRadiusCount?: number;
}

const RADIUS_OPTIONS = [
  { value: 1, label: '1 km', sub: 'Spacer' },
  { value: 5, label: '5 km', sub: 'Dzielnica' },
  { value: 15, label: '15 km', sub: 'Okolica' },
  { value: 30, label: '30 km', sub: 'Aglomeracja' },
  { value: 50, label: '50 km', sub: 'Maks. km' },
];

const RADAR_ALERT_RADIUS_OPTIONS = [
  { value: 0.5, label: '500 m' },
  { value: 1, label: '1 km' },
  { value: 2, label: '2 km' },
  { value: 5, label: '5 km' },
  { value: 15, label: '15 km' },
];

export const NeighborhoodModal: React.FC<NeighborhoodModalProps> = ({
  account,publicKey,
  reminderHours,
  extensionHours,
  visible,
  onClose,
  settings,
  onSaveSettings,
  itemsInRadiusCount = 0,
}) => {
  const styles=useThemeStyles(baseStyles);
  const insets = useSafeAreaInsets();
  const [radius, setRadius] = React.useState(clampNeighborhoodRadius(settings.radiusKm));
  const [scope, setScope] = React.useState<NeighborhoodScope>(getNeighborhoodScope(settings));
  const cfg=useSettings();
  const [cities,setCities]=React.useState<string[]>([]);
  const [query,search]=React.useState('');
  const [terms,edit]=React.useState('');
  const [profiles, setProfiles] = React.useState<RadarProfile[]>([]);
  const [index, select] = React.useState(0);
  const [name, rename] = React.useState('Mój radar');
  const [enabled, enable] = React.useState(true);
  const [liveOnly, live] = React.useState(false);
  const [fresh,setFresh]=React.useState(true);
  const [changes,setChanges]=React.useState(true);
  const phrases=phrasesFrom(terms);
  const input={borderWidth:1,borderRadius:10,padding:12,borderColor:'#9CAFB2',backgroundColor:'white',color:'#113C32'};
  const [alerts, setAlerts] = React.useState(settings.alertsEnabled);
  const [alertRadiusKm, setAlertRadiusKm] = React.useState(
    clampAlertRadiusKm(settings.alertRadiusKm ?? settings.radiusKm)
  );
  const [alertCategories, setAlertCategories] = React.useState<ItemCategory[]>(
    settings.alertCategories ?? []
  );
  const [chatAlerts, setChatAlerts] = React.useState(settings.chatAlertsEnabled !== false);
  const [expiryAlerts, setExpiryAlerts] = React.useState(settings.expiryAlertsEnabled !== false);
  const [pushStatus, setPushStatus] = React.useState<'granted' | 'denied' | 'undetermined'>(
    'undetermined'
  );

  useWebModalEscape(visible, onClose);

  const loadProfile = React.useCallback((p: RadarProfile, i: number) => {
    select(i); rename(p.name); enable(p.enabled); live(p.liveOnly);
    setCities(p.radarCities); edit(p.radarTerms.join(', ')); search('');
    setAlertRadiusKm(p.alertRadiusKm); setAlertCategories(p.alertCategories);
  }, []);
  const draft: RadarProfile = {name:name.trim() || 'Profil '+(index+1),enabled,liveOnly,
    alertRadiusKm,alertCategories,radarCities:cities,radarTerms:phrases.slice(0,50)};
  const updated = profiles.length ? profiles.map((p,i)=>i===index?draft:p) : [draft];
  const switchProfile = (list: RadarProfile[], i: number) => {
    setProfiles(list); loadProfile(list[i],i);
  };
  const syncFromSettings = React.useCallback(() => {
    setRadius(clampNeighborhoodRadius(settings.radiusKm));
    setScope(getNeighborhoodScope(settings));
    setAlerts(settings.alertsEnabled);
    setCities(settings.radarCities??[]);
    edit(settings.radarTerms?.join(', ')??'');
    setFresh(settings.newAlerts!==false);
    setChanges(settings.changeAlerts!==false);
    setAlertRadiusKm(clampAlertRadiusKm(settings.alertRadiusKm ?? settings.radiusKm));
    setAlertCategories(settings.alertCategories ?? []);
    const list = settings.profiles?.length ? settings.profiles : [{
      name:'Mój radar', enabled:true, liveOnly:false, alertRadiusKm:clampAlertRadiusKm(settings.alertRadiusKm ?? settings.radiusKm),
      alertCategories:settings.alertCategories ?? [], radarCities:settings.radarCities ?? [], radarTerms:settings.radarTerms ?? [],
    }];
    setProfiles(list); loadProfile(list[0],0);
    setChatAlerts(settings.chatAlertsEnabled !== false);
    setExpiryAlerts(settings.expiryAlertsEnabled !== false);
    getPushPermissionStatus().then(setPushStatus).catch(() => {});
  }, [settings,loadProfile,setChatAlerts,setExpiryAlerts]);

  const toggleAlertCategory = (categoryId: ItemCategory) => {
    setAlertCategories((prev) =>
      prev.includes(categoryId) ? prev.filter((id) => id !== categoryId) : [...prev, categoryId]
    );
  };

  const handleEnablePush = async () => {
    await registerForPushNotificationsAsync();
    const status = await getPushPermissionStatus();
    setPushStatus(status);
    if (status === 'granted') {
      if(account && settings.chatAlertsEnabled!==false){
        try { await syncChatPush(account,publicKey,true); }
        catch { Alert.alert('Nie udało się włączyć powiadomień czatu', 'Sprawdź połączenie i spróbuj ponownie.'); return; }
      }
      Alert.alert('Zezwolono na powiadomienia', 'Zapisz ustawienia, aby zastosować wybrane alerty.');
    } else {
      Alert.alert(
        'Brak zgody na powiadomienia',
        'Włącz powiadomienia dla Wystawki w ustawieniach systemowych telefonu lub przeglądarki.'
      );
    }
  };

  const [saving,setSaving]=React.useState(false);
  const [syncError,setSyncError]=React.useState('');
  const handleSave = async () => {
    if(saving)return;
    setSaving(true);setSyncError('');
    if (alerts || chatAlerts || expiryAlerts) {
      await registerForPushNotificationsAsync();
    }
    const nextSettings: NeighborhoodSettings = {
      radiusKm: radius,
      scope,
      alertsEnabled: alerts,
      profiles:updated,alertRadiusKm:updated[0].alertRadiusKm,alertCategories:updated[0].alertCategories,
      radarCities:updated[0].radarCities,radarTerms:updated[0].radarTerms,newAlerts:fresh,changeAlerts:changes,
      chatAlertsEnabled: chatAlerts,
      expiryAlertsEnabled: expiryAlerts,
      label: getNeighborhoodLabel({
        radiusKm: radius,
        scope,
        alertsEnabled: alerts,
        label: '',
      }),
    };
    const displayValue = getNeighborhoodDisplayValue(nextSettings);

    search('');
    try {await onSaveSettings(nextSettings)}
    catch(e){
      setSyncError(e instanceof Error && e.message==='conflict'?'Profil zmieniono na innym urządzeniu. Zamknij i otwórz ustawienia ponownie.':'Nie zapisano profilu. Sprawdź połączenie i otwórz ustawienia ponownie.');
      return;
    }finally{setSaving(false)}
    onClose();
    Alert.alert(
      'Mój Rewir i Radar Skarbów zapisane! 📡',
      alerts
        ? `Zasięg mapy: ${displayValue}. Aktywne profile: ${updated.slice(0,cfg.radarProfiles).filter(p=>p.enabled).length}.`
        : `Ustawiono zasięg: ${displayValue}. Alerty Radaru Skarbów wyłączone.`
    );
  };

  const currentDisplayValue = getNeighborhoodDisplayValue({
    radiusKm: radius,
    scope,
    alertsEnabled: alerts,
    label: '',
  });

  return (
    <Modal visible={visible} transparent animationType="slide" onShow={syncFromSettings} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheetContainer, { paddingBottom: Math.max(24, insets.bottom + 12) }]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View style={styles.iconCircle}>
                <MaterialCommunityIcons name="map-marker-radius" size={24} color="#10B981" />
              </View>
              <View>
                <Text style={styles.title}>Mój Rewir & Alerty</Text>
                <Text style={styles.subtitle}>Zdefiniuj swój promień lub obszar poszukiwań</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
            {/* Opcje promienia ze zintegrowanym suwakiem (1 - 50 km) */}
            <Text style={styles.sectionLabel}>Wybierz odległość (1 – 50 km):</Text>

            <View style={styles.sliderContainer}>
              <View style={styles.sliderHeaderRow}>
                <Text style={styles.sliderValueText}>
                  Zasięg: <Text style={{ color: '#10B981', fontWeight: '900' }}>{currentDisplayValue}</Text>
                </Text>
                <Text style={styles.sliderHint}>Przesuń suwak</Text>
              </View>
              <Slider
                style={styles.modalSlider}
                minimumValue={1}
                maximumValue={MAX_NEIGHBORHOOD_RADIUS_KM}
                step={1}
                value={radius}
                onValueChange={(val) => {
                  setRadius(val);
                  setScope('radius');
                }}
                minimumTrackTintColor={scope === 'radius' ? '#10B981' : '#94A3B8'}
                maximumTrackTintColor="#E2E8F0"
                thumbTintColor={scope === 'radius' ? '#059669' : '#64748B'}
              />
              <View style={styles.sliderTicksRow}>
                <Text style={styles.sliderTickText}>1 km</Text>
                <Text style={styles.sliderTickText}>25 km</Text>
                <Text style={styles.sliderTickText}>50 km</Text>
              </View>
            </View>

            <View style={styles.optionsGrid}>
              {RADIUS_OPTIONS.map((opt) => {
                const isSelected = scope === 'radius' && radius === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[styles.radiusCard, isSelected && styles.radiusCardSelected]}
                    onPress={() => {
                      setRadius(opt.value);
                      setScope('radius');
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.radiusVal, isSelected && styles.radiusValSelected]}>
                      {opt.label}
                    </Text>
                    <Text style={[styles.radiusSub, isSelected && styles.radiusSubSelected]}>
                      {opt.sub}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Opcje obszaru: Całe miasto, Całe województwo, Cała Polska */}
            <Text style={styles.sectionLabel}>Lub wybierz szerszy obszar:</Text>
            <View style={styles.scopeGrid}>
              {NEIGHBORHOOD_SCOPE_OPTIONS.map((opt) => {
                const isSelected = scope === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.scopeCard, isSelected && styles.scopeCardSelected]}
                    onPress={() => setScope(opt.id)}
                    activeOpacity={0.8}
                  >
                    <MaterialCommunityIcons
                      name={opt.icon}
                      size={18}
                      color={isSelected ? '#059669' : '#64748B'}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.scopeCardTitle, isSelected && styles.radiusValSelected]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.scopeCardSub, isSelected && styles.radiusSubSelected]}>
                        {opt.subtitle}
                      </Text>
                    </View>
                    {isSelected && (
                      <MaterialCommunityIcons name="check-circle" size={18} color="#10B981" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Sekcja Radar Skarbów (Powiadomienia Push) */}
            <View style={styles.radarSection}>
              <View style={styles.radarHeaderRow}>
                <View style={styles.radarTitleRow}>
                  <MaterialCommunityIcons name="radar" size={20} color="#059669" />
                  <Text style={styles.radarTitle}>Radar Skarbów (Alerty Push)</Text>
                </View>
                {pushStatus !== 'granted' ? (
                  <TouchableOpacity style={styles.enablePushBtn} onPress={handleEnablePush}>
                    <Text style={styles.enablePushBtnText}>Włącz Push</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.pushActiveBadge}>
                    <MaterialCommunityIcons name="check-circle" size={14} color="#059669" />
                    <Text style={styles.pushActiveText}>Aktywne</Text>
                  </View>
                )}
              </View>

              <View style={styles.toggleRow}>
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={styles.toggleTitle}>Włącz radar</Text>
                  <Text style={styles.toggleSub}>
                    Powiadomienia z aktywnej aplikacji zgodnie z poniższymi ustawieniami
                  </Text>
                </View>
                <Switch
                  value={alerts}
                  onValueChange={setAlerts}
                  trackColor={{ false: '#CBD5E1', true: '#A7F3D0' }}
                  thumbColor={alerts ? '#10B981' : '#F1F5F9'}
                />
              </View>

              {alerts && (
                <>
                  <View style={styles.toggleRow}>
                    <SettingLabel label="Nowe ogłoszenia" description="Wiadomość po dodaniu oferty pasującej do wybranych miejsc, fraz i kategorii." style={styles.toggleTitle}/>
                    <Switch accessibilityLabel="Nowe ogłoszenia" value={fresh&&!!cfg.radarNew} disabled={!cfg.radarNew} onValueChange={setFresh}/>
                  </View>
                  <View style={styles.toggleRow}>
                    <SettingLabel label="Zmiana dostępności" description="Zmiany statusu zapisanych ofert niezależnie od odległości oraz potwierdzenia LIVE w zasięgu profili." style={styles.toggleTitle}/>
                    <Switch accessibilityLabel="Zmiana dostępności" value={changes&&!!cfg.radarChanges} disabled={!cfg.radarChanges} onValueChange={setChanges}/>
                  </View>
                  {(!cfg.radarNew||!cfg.radarChanges)&&<Text style={styles.toggleSub}>Wyszarzone alerty wstrzymał administrator.</Text>}
                  {account&&<RadarPush key={account} account={account} publicKey={publicKey}/>}
                  <Text style={styles.subLabel}>Radar okazji · {account?'profile na koncie':'profile na tym urządzeniu'}</Text>
                  {!account&&<Text style={styles.toggleSub}>Zaloguj się, aby synchronizować profile i włączyć powiadomienia w tle.</Text>}
                  <Text style={styles.toggleSub}>Wystarczy dopasowanie do jednego aktywnego profilu. Wstrzymaj szeroki profil, aby zawęzić wyniki. Zapis na dole obejmuje wszystkie profile.</Text>
                  <View style={styles.chipRow}>
                    {updated.map((p,i)=><TouchableOpacity key={i} accessibilityRole="button"
                      accessibilityState={{selected:i===index}} style={[styles.chip,i===index&&styles.chipActive]}
                      onPress={()=>switchProfile(updated,i)}>
                      <Text style={[styles.chipText,i===index&&styles.chipTextActive]}>{p.name} · {i>=cfg.radarProfiles?'poza limitem':p.enabled?formatRadiusLabel(Math.min(p.alertRadiusKm,cfg.radarRange)):'pauza'}</Text>
                    </TouchableOpacity>)}
                    {updated.length<cfg.radarProfiles&&<TouchableOpacity accessibilityRole="button" style={styles.chip}
                      onPress={()=>switchProfile([...updated,{name:'Profil '+(updated.length+1),enabled:true,liveOnly:false,
                        radarCities:[],radarTerms:[],alertCategories:[],alertRadiusKm:Math.min(cfg.radarKm,cfg.radarRange)}],updated.length)}>
                      <Text style={styles.chipText}>+ Dodaj profil</Text>
                    </TouchableOpacity>}
                  </View>
                  <TextInput accessibilityLabel="Nazwa profilu" placeholder="Nazwa profilu" style={input} value={name} onChangeText={rename} maxLength={36}/>
                  <View style={styles.toggleRow}><Text style={styles.toggleTitle}>Profil aktywny</Text>
                    <Switch accessibilityLabel="Profil aktywny" value={enabled} onValueChange={enable}/></View>
                  <View style={styles.toggleRow}><Text style={styles.toggleTitle}>Tylko potwierdzone Wystawki LIVE</Text>
                    <Switch accessibilityLabel="Tylko LIVE" value={liveOnly} disabled={!cfg.radarLive&&!liveOnly} onValueChange={live}/></View>
                  <Text style={styles.toggleSub}>{cfg.radarLive?'Włącz „Zmiana dostępności” dla nowych potwierdzeń na miejscu. Bez spornych zgłoszeń.':'Administrator wstrzymał LIVE. Profile tylko LIVE nie wysyłają alertów.'}</Text>
                  {updated.length>1&&<TouchableOpacity accessibilityRole="button" style={styles.chip} onPress={()=>switchProfile(updated.filter((_,i)=>i!==index),0)}>
                    <Text style={styles.chipText}>Usuń ten profil</Text></TouchableOpacity>}
                  <SettingLabel label={'Miejscowości · '+cities.length+'/'+cfg.radarPlaces} description="Bez listy obserwujesz bieżącą okolicę. Wybierz miejscowości z wyników, aby obserwować ich centra. Kliknij wybraną miejscowość, aby ją usunąć." style={styles.subLabel}/>
                  <View style={styles.chipRow}>{cities.map((id,i)=><TouchableOpacity key={id} accessibilityRole="button" style={styles.chip} onPress={()=>setCities(cities.filter(c=>c!==id))}><Text style={styles.chipText}>{POLISH_CITIES.find(c=>c.id===id)?.name??id}{i>=cfg.radarPlaces?' (poza limitem)':''} ×</Text></TouchableOpacity>)}</View>
                  {cities.length<cfg.radarPlaces&&<><TextInput accessibilityLabel="Szukaj miejscowości" placeholder="Wpisz nazwę miejscowości" style={input} value={query} onChangeText={search}/>
                  {query.trim().length>0&&<View style={styles.chipRow}>{POLISH_CITIES.filter(c=>!cities.includes(c.id)&&normalizePolishText(c.name).includes(normalizePolishText(query))).slice(0,6).map(c=><TouchableOpacity key={c.id} accessibilityRole="button" style={styles.chip} onPress={()=>{setCities([...cities,c.id]);search('')}}><Text style={styles.chipText}>+ {c.name}</Text></TouchableOpacity>)}</View>}</>}
                  <SettingLabel label={'Frazy · '+phrases.length+'/'+cfg.radarPhrases} description="Oddziel frazy przecinkami. Wystarczy jedna w tytule lub opisie. Minus przed frazą wyklucza ogłoszenie. Możesz podać same wykluczenia." style={styles.subLabel}/>
                  <TextInput accessibilityLabel="Obserwowane frazy" style={input} value={terms} onChangeText={edit} maxLength={1000} placeholder="np. rower, -dziecięcy"/>
                  {phrases.length>cfg.radarPhrases&&<Text style={styles.toggleSub}>Radar sprawdzi pierwsze {cfg.radarPhrases} fraz. Możesz zapisać maksymalnie 50.</Text>}
                  <Text style={styles.subLabel}>Promień profilu · do {cfg.radarRange} km</Text>
                  <View style={styles.chipRow}>
                    {[...RADAR_ALERT_RADIUS_OPTIONS,...[cfg.radarKm,cfg.radarRange,alertRadiusKm,30,50].filter((v,i,a)=>a.indexOf(v)===i&&!RADAR_ALERT_RADIUS_OPTIONS.some(o=>o.value===v)).map(value=>({value,label:formatRadiusLabel(value)}))].filter(o=>o.value<=cfg.radarRange).sort((a,b)=>a.value-b.value).map((opt) => {
                      const active = Math.min(alertRadiusKm,cfg.radarRange) === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.value}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => setAlertRadiusKm(opt.value)}
                          activeOpacity={0.8}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={styles.subLabel}>
                    Ulubione kategorie ({alertCategories.length === 0 ? 'Wszystkie' : `${alertCategories.length} wybr.`})
                  </Text>
                  <View style={styles.chipRow}>
                    <TouchableOpacity
                      style={[styles.chip, alertCategories.length === 0 && styles.chipActive]}
                      onPress={() => setAlertCategories([])}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          alertCategories.length === 0 && styles.chipTextActive,
                        ]}
                      >
                        Wszystkie
                      </Text>
                    </TouchableOpacity>
                    {CATEGORIES.map((cat) => {
                      const active = alertCategories.includes(cat.id);
                      return (
                        <TouchableOpacity
                          key={cat.id}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => toggleAlertCategory(cat.id)}
                          activeOpacity={0.8}
                        >
                          <MaterialCommunityIcons
                            name={cat.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                            size={14}
                            color={active ? '#047857' : '#64748B'}
                          />
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {cat.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              <View style={styles.toggleRow}>
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={styles.toggleTitle}>Nowe wiadomości na czacie</Text>
                  <Text style={styles.toggleSub}>
                    Powiadomienia o odpowiedziach sąsiadów w Twoich rozmowach
                  </Text>
                </View>
                <Switch
                  value={chatAlerts}
                  onValueChange={setChatAlerts}
                  trackColor={{ false: '#CBD5E1', true: '#A7F3D0' }}
                  thumbColor={chatAlerts ? '#10B981' : '#F1F5F9'}
                />
              </View>

              <View style={styles.toggleRow}>
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={styles.toggleTitle}>Przypomnienia o wygasających „Oddam”</Text>
                  <Text style={styles.toggleSub}>
                    Alert {reminderHours} godz. przed końcem ważności z opcją przedłużenia o {extensionHours} godz.
                  </Text>
                </View>
                <Switch
                  value={expiryAlerts}
                  onValueChange={setExpiryAlerts}
                  trackColor={{ false: '#CBD5E1', true: '#A7F3D0' }}
                  thumbColor={expiryAlerts ? '#10B981' : '#F1F5F9'}
                />
              </View>
            </View>

            {/* Info o znalezionych przedmiotach */}
            <View style={styles.infoBanner}>
              <MaterialCommunityIcons name="information-outline" size={18} color="#059669" />
              <Text style={styles.infoBannerText}>
                W wybranym rewirze jest obecnie aktywnych: <Text style={{ fontWeight: '800' }}>{itemsInRadiusCount}</Text> wystawek i ofert.
              </Text>
            </View>
          </ScrollView>

          {!!syncError&&<Text accessibilityRole="alert" style={{color:'#BE123C',padding:10}}>{syncError}</Text>}
          {/* Zapisz */}
          <TouchableOpacity style={styles.saveBtn} onPress={handleSave} activeOpacity={0.85}>
            <Text style={styles.saveBtnText}>{saving?'Zapisywanie…':'Zapisz ustawienia rewiru'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const baseStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 30, 38, 0.65)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 32,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  title: {
    fontFamily: APP_FONT,
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontFamily: APP_FONT,
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  sectionLabel: {
    fontFamily: APP_FONT,
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 10,
  },
  sliderContainer: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sliderHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  sliderValueText: {
    fontFamily: APP_FONT,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  sliderHint: {
    fontFamily: APP_FONT,
    fontSize: 11,
    color: '#94A3B8',
  },
  modalSlider: {
    width: '100%',
    height: 34,
  },
  sliderTicksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  sliderTickText: {
    fontFamily: APP_FONT,
    fontSize: 10.5,
    color: '#64748B',
    fontWeight: '600',
  },
  optionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  radiusCard: {
    flexGrow: 1,
    minWidth: '17%',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  radiusCardSelected: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
  },
  radiusVal: {
    fontFamily: APP_FONT,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#334155',
  },
  radiusValSelected: {
    color: '#059669',
  },
  radiusSub: {
    fontFamily: APP_FONT,
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  radiusSubSelected: {
    color: '#047857',
    fontWeight: '600',
  },
  scopeGrid: {
    gap: 8,
    marginBottom: 16,
  },
  scopeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  scopeCardSelected: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
  },
  scopeCardTitle: {
    fontFamily: APP_FONT,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#1E293B',
  },
  scopeCardSub: {
    fontFamily: APP_FONT,
    fontSize: 11,
    color: '#64748B',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    padding: 14,
    borderRadius: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  toggleTitle: {
    fontFamily: APP_FONT,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 2,
  },
  toggleSub: {
    fontFamily: APP_FONT,
    fontSize: 11.5,
    color: '#64748B',
    lineHeight: 16,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    padding: 10,
    borderRadius: 10,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  infoBannerText: {
    fontFamily: APP_FONT,
    fontSize: 12,
    color: '#166534',
    flex: 1,
  },
  saveBtn: {
    backgroundColor: '#000000',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 4,
  },
  saveBtnText: {
    fontFamily: APP_FONT,
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  radarSection: {
    backgroundColor: '#F0FDF4',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  radarHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  radarTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  radarTitle: {
    fontFamily: APP_FONT,
    fontSize: 14.5,
    fontWeight: '800',
    color: '#064E3B',
  },
  enablePushBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  enablePushBtnText: {
    fontFamily: APP_FONT,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pushActiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  pushActiveText: {
    fontFamily: APP_FONT,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#047857',
  },
  subLabel: {
    fontFamily: APP_FONT,
    fontSize: 12,
    fontWeight: '700',
    color: '#065F46',
    marginBottom: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipActive: {
    backgroundColor: '#D1FAE5',
    borderColor: '#10B981',
  },
  chipText: {
    fontFamily: APP_FONT,
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  chipTextActive: {
    color: '#047857',
    fontWeight: '800',
  },
});