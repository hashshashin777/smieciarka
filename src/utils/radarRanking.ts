import { matchesRadarCriteria } from '../services/notifications';
import type { NeighborhoodSettings } from '../services/storageCache';
import type { PostItem } from '../types';
import { availability } from './availability';
import type { GlobalSettings } from './globalSettings';

export function rankRadar(items:PostItem[],prefs:NeighborhoodSettings,point:{latitude:number;longitude:number}|null|undefined,cfg:GlobalSettings,now:number,account?:string){
  if(!prefs.alertsEnabled)return [];
  return items.flatMap(item=>{
    if((account&&account===item.userId)||item.status!=='active'||(item.expiresAt&&Date.parse(item.expiresAt)<=now))return [];
    const state=availability(item,cfg,now);
    if(state.hidden)return [];
    const match=matchesRadarCriteria(item,prefs,point,cfg,now);
    if(!match.matches||match.distanceKm===null)return [];
    const distance=match.distanceKm;
    const live=!!cfg.radarLive&&state.confirmed&&!item.takenVotes;
    const hours=Math.max(0,(now-Date.parse(item.createdAt))/3600000);
    const score=Math.round(40/(1+distance/3)+35/(1+hours/12)+(live?25:0));
    return [{item,distance,score,live,names:match.names??['Mój radar']}];
  }).sort((a,b)=>b.score-a.score||a.distance-b.distance||a.item.id.localeCompare(b.item.id));
}
