import { useEffect, useState } from 'react';
import { StorageCache, type NeighborhoodSettings } from '../services/storageCache';
import { cloudFilters, radarRpc } from '../services/radarCloud';

type State={id:string;area:NeighborhoodSettings;rev:number;key:string};
export function useRadarAccount(id:string|undefined,editing:boolean){
  const [state,set]=useState<State>();
  const current=state?.id===id?state:undefined;
  useEffect(()=>{
    if(!id||editing)return;
    let active=true;
    async function refresh(account:string){
      try {
        const area=await StorageCache.getNeighborhoodSettings(id);
        const remote=await radarRpc(account);
        if(!active)return;
        const next=remote.prefs?{...area,...cloudFilters(remote.prefs)}:area;
        set(old=>old?.id===account&&old.rev>=remote.rev&&old.key===remote.publicKey?old:{id:account,area:next,rev:remote.rev,key:remote.publicKey});
        if(remote.prefs)await StorageCache.saveNeighborhoodSettings(next,id);
      } catch {
        const area=await StorageCache.getNeighborhoodSettings(id);
        if(active)set(old=>old?.id===id?old:{id:account,area,rev:-1,key:''});
      }
    }
    void refresh(id);
    const timer=setInterval(()=>void refresh(id),45000);
    return ()=>{active=false;clearInterval(timer)};
  },[id,editing]);
  async function save(area:NeighborhoodSettings){
    if(!id)return;
    if(!current||current.rev<0)throw Error('offline');
    const result=await radarRpc(id,'save',cloudFilters(area),current.rev);
    set({id,area,rev:result.rev,key:result.publicKey});
    await StorageCache.saveNeighborhoodSettings(area,id);
  }
  function local(area:NeighborhoodSettings){
    if(current&&id){
      set({...current,area});
      void StorageCache.saveNeighborhoodSettings(area,id);
    }
  }
  return {current,save,local};
}
