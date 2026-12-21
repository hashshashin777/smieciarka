import { rankRadar } from '../utils/radarRanking';
import { defaults } from '../utils/globalSettings';
import { mergeHits, radarBudget, radarBatch, eventEnabled, phrasesFrom } from '../utils/radar';
import { PostItem } from '../types';
import { NeighborhoodSettings, clampAlertRadiusKm, formatRadiusLabel } from '../services/storageCache';
import { formatRadarSummary, matchesRadarCriteria } from '../services/notifications';

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationCategoryAsync: jest.fn(async () => {}),
  setNotificationChannelAsync: jest.fn(async () => {}),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[test]' })),
  scheduleNotificationAsync: jest.fn(async () => 'notif-id-1'),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  AndroidImportance: { HIGH: 4, DEFAULT: 3 },
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
    multiRemove: jest.fn(async () => {}),
  },
}));

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => 'uuid-test'),
}));

const BASE_ITEM: PostItem = {
  id: 'item-1',
  type: 'wystawka',
  title: 'Fotel PRL',
  description: 'Ładny fotel pod blokiem',
  category: 'meble',
  photos: [],
  location: {
    latitude: 52.231,
    longitude: 21.008,
    address: 'Marszałkowska 10',
    isExact: true,
  },
  createdAt: '2026-12-01T12:00:00.000Z',
  status: 'active',
  stillThereVotes: 1,
  takenVotes: 0,
};

describe('Radar Skarbów notifications helpers', () => {
  it('supports 500 m (0.5 km) and 2 km alert radius formatting', () => {
    expect(clampAlertRadiusKm(0.5)).toBe(0.5);
    expect(clampAlertRadiusKm(2)).toBe(2);
    expect(clampAlertRadiusKm(999)).toBe(50);
    expect(formatRadiusLabel(0.5)).toBe('500 m');
    expect(formatRadiusLabel(2)).toBe('2 km');
  });

  it('matches items inside 500 m radius and favorite categories', () => {
    const settings: NeighborhoodSettings = {
      radiusKm: 5,
      scope: 'radius',
      alertsEnabled: true,
      alertRadiusKm: 0.5,
      alertCategories: ['meble', 'elektronika'],
    };

    // ~150 m od BASE_ITEM
    const closeMatch = matchesRadarCriteria(BASE_ITEM, settings, {
      latitude: 52.23,
      longitude: 21.007,
    });
    expect(closeMatch.matches).toBe(true);
    expect(closeMatch.distanceKm).not.toBeNull();

    // ~2.5 km od BASE_ITEM -> poza 500 m
    const farMatch = matchesRadarCriteria(BASE_ITEM, settings, {
      latitude: 52.25,
      longitude: 21.02,
    });
    expect(farMatch.matches).toBe(false);

    // Kategoria spoza ulubionych
    const otherCat = matchesRadarCriteria({ ...BASE_ITEM, category: 'ubrania' }, settings, {
      latitude: 52.23,
      longitude: 21.007,
    });
    expect(otherCat.matches).toBe(false);
  });

  it('formats Radar summary text cleanly', () => {
    expect(
      formatRadarSummary({
        radiusKm: 2,
        alertsEnabled: true,
        alertRadiusKm: 0.5,
        alertCategories: ['meble', 'elektronika'],
      }),
    ).toBe('Promień 500 m • Meble, Elektronika');
  });
});

describe('Radar rules', () => {
  const prefs = {
    radiusKm: 1,
    alertsEnabled: true,
    radarCities: ['krakow', 'warszawa'],
    radarTerms: phrasesFrom('stół, Rower, rower'),
  };
  const item = {
    ...BASE_ITEM,
    title: 'Rower',
    location: { ...BASE_ITEM.location, latitude: 52.2297, longitude: 21.0122 },
  };
  it('checks saved places, normalized phrases and admin caps', () => {
    expect(prefs.radarTerms).toEqual(['stół', 'Rower']);
    expect(matchesRadarCriteria({ ...item, title: 'STOL' }, prefs, null, defaults).matches).toBe(true);
    expect(matchesRadarCriteria(item, prefs, null, defaults).matches).toBe(true);
    expect(matchesRadarCriteria(item, prefs, null, { ...defaults, radarPlaces: 1 }).matches).toBe(false);
    expect(matchesRadarCriteria(item, prefs, null, { ...defaults, radarPhrases: 1 }).matches).toBe(false);
  });
  it('prioritizes exclusions in the description over matching titles', () => {
    const radarTerms = phrasesFrom('rower, - dziecięcy, -DZIECIECY, -');
    expect(radarTerms).toEqual(['rower', '-dziecięcy']);
    const bike = { ...item, description: 'DZIECIECY' };
    expect(matchesRadarCriteria(bike, { ...prefs, radarTerms }, null, defaults).matches).toBe(false);
    expect(matchesRadarCriteria(bike, { ...prefs, radarTerms }, null, { ...defaults, radarPhrases: 1 }).matches).toBe(true);
  });
  it('allows negative-only searches within the selected area', () => {
    const filters = { ...prefs, radarTerms: phrasesFrom('-do naprawy') };
    expect(matchesRadarCriteria({ ...item, description: 'Do  naprawy' }, filters, null, defaults).matches).toBe(false);
    expect(matchesRadarCriteria({ ...item, description: 'Sprawny' }, filters, null, defaults).matches).toBe(true);
    expect(matchesRadarCriteria(item, { ...filters, radarCities: [] }, null, defaults).matches).toBe(false);
  });
  const profile = { name:'Rowery', enabled:true, liveOnly:false, alertRadiusKm:2, alertCategories:[], radarCities:['warszawa'], radarTerms:['rower'] };
  it('matches distinct locations without mixing terms and respects the profile cap',()=>{
    const profiles=[{...profile,radarCities:['krakow']},{...profile,name:'Lokalne'}];
    expect(matchesRadarCriteria(item,{...prefs,profiles},null,defaults).names).toEqual(['Lokalne']);
    expect(matchesRadarCriteria(item,{...prefs,profiles},null,{...defaults,radarProfiles:1}).matches).toBe(false);
    expect(matchesRadarCriteria(item,{...prefs,profiles:[{...profile,enabled:false}]},null,defaults).matches).toBe(false);
  });
  it('caps individual radii and lists all overlapping matches once',()=>{
    const profiles=[profile,{...profile,name:'Blisko',alertRadiusKm:0.5}];
    const distant={...item,location:{...item.location,latitude:52.243}};
    expect(matchesRadarCriteria(distant,{...prefs,profiles},null,defaults).names).toEqual(['Rowery']);
    expect(matchesRadarCriteria(distant,{...prefs,profiles},null,{...defaults,radarRange:1}).matches).toBe(false);
    expect(matchesRadarCriteria(item,{...prefs,profiles},null,defaults).names).toEqual(['Rowery','Blisko']);
  });
  it('requires current, undisputed LIVE confirmations',()=>{
    const now=Date.now();
    const settings={...prefs,profiles:[{...profile,liveOnly:true}]};
    const post={...item,type:'wystawka' as const,createdAt:new Date(now-60000).toISOString(),confirmedAt:new Date(now).toISOString(),takenVotes:0};
    expect(matchesRadarCriteria(post,settings,null,defaults,now).matches).toBe(true);
    expect(matchesRadarCriteria(post,settings,null,defaults,now+86400000).matches).toBe(false);
    expect(matchesRadarCriteria({...post,takenVotes:1},settings,null,defaults,now).matches).toBe(false);
    expect(matchesRadarCriteria(post,settings,null,{...defaults,radarLive:0},now).matches).toBe(false);
    expect(eventEnabled({item:post,changed:false,live:true},settings,{...defaults,radarLive:0},[])).toBe(false);
  });
  it('deduplicates history and honors zero and reduced retention',()=>{
    const a={id:'a',at:1,live:false,names:['A']};
    const b={...a,id:'b'};
    expect(mergeHits([a,b],[{...a,at:2}],2)).toEqual([{...a,at:2},b]);
    expect(mergeHits([a],[b],1)).toEqual([b]);
    expect(mergeHits([a],[b],0)).toEqual([]);
  });
  it('ranks existing listings by distance, freshness and trusted LIVE without repeats',()=>{
    const now=Date.now();
    const base={...item,id:'near',createdAt:new Date(now-60000).toISOString()};
    const live={...base,id:'live',confirmedAt:new Date(now-1000).toISOString()};
    const old={...base,id:'old',createdAt:new Date(now-36000000).toISOString()};
    const far={...base,id:'far',location:{...base.location,latitude:52.26}};
    const area={...prefs,profiles:[{...profile,alertRadiusKm:10},profile]};
    const rows=rankRadar([old,far,base,live,{...base,id:'mine',userId:'own'},
      {...base,id:'late',expiresAt:new Date(now).toISOString()}],area,null,defaults,now,'own');
    expect(rows.map(r=>r.item.id)).toEqual(['live','near','old','far']);
    expect(rows[0].live).toBe(true);
    expect(rankRadar([base],{...area,alertsEnabled:false},null,defaults,now)).toEqual([]);
  });
  it('respects disabled switches and saved items', () => {
    const e = { item, changed: true };
    expect(eventEnabled(e, prefs, defaults, [item.id])).toBe(true);
    expect(eventEnabled(e, prefs, defaults, [])).toBe(false);
    expect(eventEnabled(e, { ...prefs, changeAlerts: false }, defaults, [item.id])).toBe(false);
    expect(eventEnabled(e, prefs, { ...defaults, radarChanges: 0 }, [item.id])).toBe(false);
    expect(eventEnabled({ ...e, changed: false }, prefs, { ...defaults, radarNew: 0 }, [])).toBe(false);
  });
  it('counts by local day and respects quiet hours', () => {
    const cfg = { ...defaults, radarDaily: 1 };
    const noon = new Date(2026, 1, 1, 12);
    expect(radarBudget([], cfg, noon)).toEqual([+noon]);
    expect(radarBudget([+noon], cfg, new Date(2026, 1, 1, 15))).toBeNull();
    expect(radarBudget([+noon], cfg, new Date(2026, 1, 2, 12))).toHaveLength(1);
    expect(radarBudget([], cfg, new Date(2026, 1, 1, 23))).toBeNull();
  });
  it('groups events once per listing and supports immediate alerts', async () => {
    jest.useFakeTimers();
    try {
      const deliver = jest.fn(async () => {});
      const q = radarBatch(deliver);
      const event = { item, changed: false };
      q.push(event, true);
      q.push(event, true);
      q.push({ ...event, item: { ...item, id: 'next' } }, true);
      expect(deliver).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(30000);
      expect(deliver).toHaveBeenCalledWith([event, { ...event, item: { ...item, id: 'next' } }]);
      q.push(event, false);
      await jest.advanceTimersByTimeAsync(1);
      expect(deliver).toHaveBeenCalledTimes(2);
      q.stop();
    } finally {
      jest.useRealTimers();
    }
  });
});