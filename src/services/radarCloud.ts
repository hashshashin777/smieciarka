import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { registerForPushNotificationsAsync } from './notifications';
import { readProfiles, type NeighborhoodSettings } from './storageCache';

export async function radarRpc(id:string, action='read', payload:object={}, expected=0) {
  if(!supabase) throw Error('Brak połączenia z serwerem');
  const {data,error}=await supabase.rpc('radar_account',{account_id:id,action,payload,expected});
  if(error || !data) throw Error(error?.code==='40001'?'conflict':'offline');
  return data;
}

export function cloudFilters(s:NeighborhoodSettings) {
  return {profiles:readProfiles(s.profiles),alertsEnabled:s.alertsEnabled,
    changeAlerts:s.changeAlerts!==false,newAlerts:s.newAlerts!==false};
}

const deviceKey=(id:string)=>'radar-device:'+process.env.EXPO_PUBLIC_SUPABASE_URL+':'+id;
export const deviceId=(id:string)=>AsyncStorage.getItem(deviceKey(id));
export async function stopPush(id:string) {
  const device=await deviceId(id);
  if(!device)return;
  if(Platform.OS==='web' && 'serviceWorker' in navigator) {
    const reg=await navigator.serviceWorker.getRegistration('/radar-background/');
    const subscription=await reg?.pushManager.getSubscription();
    await subscription?.unsubscribe();
  }
  await radarRpc(id,'unsubscribe',{id:device});
  await AsyncStorage.removeItem(deviceKey(id));
}

export async function startPush(id:string,key:string) {
  let payload:object;
  if(Platform.OS==='web'){
    if(!('serviceWorker' in navigator)||!('PushManager' in window)||!key)throw Error('unsupported');
    if(await Notification.requestPermission()!=='granted') throw Error('denied');
    const reg=await navigator.serviceWorker.register('/radar-sw.js',{scope:'/radar-background/'});
    if(!reg.active) await new Promise<void>((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('timeout')),12000);
      const worker=reg.installing??reg.waiting;
      const check=()=>{if(reg.active||worker?.state==='activated'){clearTimeout(timer);resolve()}};
      worker?.addEventListener('statechange',check);
      check();
    });
    const sub=await reg.pushManager.getSubscription()??await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    payload=sub.toJSON();
  } else {
    const token=await registerForPushNotificationsAsync();
    if(!token)throw Error('denied');
    payload={token};
  }
  const result=await radarRpc(id,'subscribe',payload);
  await AsyncStorage.setItem(deviceKey(id),result.device);
}
