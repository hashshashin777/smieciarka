import React,{useEffect,useState} from 'react';
import {View,Text,TouchableOpacity} from 'react-native';
import type {rankRadar} from '../utils/radarRanking';
import { radarRpc, startPush, stopPush, deviceId } from '../services/radarCloud';
import {supabase} from '../services/supabase';

export function RadarResults({rows,account,open}:{rows:ReturnType<typeof rankRadar>;account?:string;open:(id:string)=>void}){
  const [limit,more]=useState(5);
  const ids=JSON.stringify(rows.slice(0,100).map(row=>row.item.id));
  useEffect(()=>{
    if(account&&ids!=='[]')void radarRpc(account,'matches',JSON.parse(ids)).catch(()=>{});
  },[ids,account]);
  return <View style={{gap:8,backgroundColor:'#F0FDF4',padding:12,borderRadius:14,marginBottom:10}}>
    <Text style={{color:'#064E3B',fontWeight:'700'}}>Najlepsze dopasowania · {rows.length}</Text>
    <Text style={{color:'#475569'}}>{rows.length?'Bliżej, nowsze i potwierdzone na miejscu są wyżej.':'Brak aktywnych ofert w zasięgu. Sprawdź filtry lub wybierz miejscowość.'}</Text>
    {rows.slice(0,limit).map(({item,distance,score,live,names})=><TouchableOpacity key={item.id} accessibilityRole="button"
      style={{backgroundColor:'white',padding:10,borderRadius:12}} onPress={()=>{
        if(account)void radarRpc(account,'open',{id:item.id}).catch(()=>{});
        open(item.id);
      }}>
      <Text style={{color:'#064E3B',fontWeight:'700'}}>{item.title}</Text>
      <Text style={{color:'#334155'}}>{live?'LIVE · ':''}{distance.toFixed(1)} km · {score}/100 · {names.join(', ')}</Text>
    </TouchableOpacity>)}
    {rows.length>limit&&<TouchableOpacity accessibilityRole="button" onPress={()=>more(limit+10)}><Text style={{color:'#065F46',padding:8}}>Pokaż więcej</Text></TouchableOpacity>}
  </View>;
}

export function RadarPush({account,publicKey}:{account:string;publicKey:string}){
  const [enabled,set]=useState(false);
  const [busy,wait]=useState(true);
  const [error,tell]=useState('');
  useEffect(()=>{let active=true;deviceId(account).then(v=>{if(active)set(!!v)}).catch(()=>{}).finally(()=>{if(active)wait(false)});return ()=>{active=false}},[account]);
  return <View style={{padding:12,gap:8,backgroundColor:'#ECFDF5',borderRadius:12}}>
    <Text style={{fontWeight:'700',color:'#064E3B'}}>Powiadomienia w tle</Text>
    <Text style={{color:'#334155'}}>Dla zapisanych profili z wybraną miejscowością. Bez śledzenia GPS. Cisza według czasu polskiego. Zapisz zmiany profilu, aby zaczęły działać.</Text>
    <TouchableOpacity accessibilityRole="button" disabled={busy} style={{padding:12,borderRadius:10,backgroundColor:'#065F46'}} onPress={async()=>{
      wait(true);tell('');
      try{if(enabled)await stopPush(account);else await startPush(account,publicKey);set(!enabled)}
      catch{tell('Nie udało się zmienić subskrypcji. Sprawdź obsługę push, połączenie i uprawnienia.')}
      finally{wait(false)}
    }}><Text style={{color:'white',fontWeight:'700'}}>{busy?'Sprawdzam…':enabled?'Wyłącz na tym urządzeniu':'Włącz na tym urządzeniu'}</Text></TouchableOpacity>
    {!!error&&<Text accessibilityRole="alert" style={{color:'#9F1239'}}>{error}</Text>}
  </View>
}

export function RadarStats(){
  const [data,set]=useState<{accounts:number;devices:number;matches:number;opens:number;sent:number}>();
  const [error,fail]=useState(false);
  useEffect(()=>{let active=true;async function read(){
    try{
      const id=(await supabase?.auth.getSession())?.data.session?.user.id;
      if(!id)throw Error();
      const next=await radarRpc(id,'stats');if(active)set(next);
    }catch{if(active)fail(true)}
  }void read();return ()=>{active=false}},[]);
  return <View style={{padding:12,borderRadius:12,backgroundColor:'#ECFDF5',gap:6}}>
    <Text style={{color:'#064E3B',fontWeight:'700'}}>Skuteczność Radaru · 7 dni</Text>
    {data?<><Text style={{color:'#334155'}}>Konta z profilami: {data.accounts} · Subskrypcje: {data.devices}</Text>
      <Text style={{color:'#334155'}}>Dopasowania: {data.matches} · Otwarcia: {data.opens} · Wskaźnik otwarć: {data.matches?Math.round(100*data.opens/data.matches)+'%':'—'}</Text>
      <Text style={{color:'#334155'}}>Push przyjęte przez usługę: {data.sent}. Liczymy jedną ofertę na konto dziennie wśród pierwszych 100 wyników i wysyłek push. Otwarcia dotyczą rankingu.</Text>
    </>:<Text style={{color:'#334155'}}>{error?'Nie udało się pobrać statystyk.':'Pobieram statystyki…'}</Text>}
  </View>
}
