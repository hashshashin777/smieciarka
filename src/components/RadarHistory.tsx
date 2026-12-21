import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PostItem } from '../types';
import { mergeHits, type RadarHit } from '../utils/radar';
import { AvailabilityBadge } from './AvailabilityBadge';

export function RadarHistory({ storageKey, version, limit, items, onOpen }: {
  storageKey:string; version:number; limit:number; items:PostItem[]; onOpen:(item:PostItem)=>void;
}) {
  const [hits,setHits]=useState<RadarHit[]>([]);
  const [expanded,toggle]=useState(false);
  useEffect(()=>{
    let active=true;
    AsyncStorage.getItem(storageKey).then(raw=>{
      const rows=JSON.parse(raw??'[]');
      if(active)setHits(mergeHits(Array.isArray(rows)?rows:[],[],limit));
    }).catch(()=>{if(active)setHits([])});
    return ()=>{active=false};
  },[storageKey,version,limit]);
  const listings=new Map(items.map(item=>[item.id,item]));
  return <View style={{backgroundColor:'#F0FDF4',padding:12,borderRadius:14,marginBottom:10,gap:8}}>
    <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded}} onPress={()=>toggle(!expanded)}>
      <Text style={{fontWeight:'700',color:'#065F46'}}>Historia dopasowań · {hits.length} {expanded?'−':'+'}</Text>
    </TouchableOpacity>
    {expanded&&<>
      <Text style={{color:'#334155'}}>Na tym urządzeniu, także podczas ciszy. Ostatnie dopasowanie każdej oferty.</Text>
      {!hits.length&&<Text style={{color:'#334155'}}>Tu pojawią się nowe dopasowania Radaru.</Text>}
      {hits.map(hit=>{
        const item=listings.get(hit.id);
        return <TouchableOpacity key={hit.id} accessibilityRole="button" disabled={!item}
          onPress={()=>item&&onOpen(item)} style={{backgroundColor:'white',padding:10,borderRadius:10}}>
          <Text style={{color:'#064E3B',fontWeight:'700'}}>{item?.title??'Oferta niedostępna'}</Text>
          <Text style={{color:'#475569'}}>{hit.live?'Potwierdzenie LIVE · ':''}{hit.names.join(' · ')} · {new Date(hit.at).toLocaleString('pl-PL')}</Text>
          {item&&<AvailabilityBadge item={item}/>}
        </TouchableOpacity>
      })}
    </>}
  </View>;
}
