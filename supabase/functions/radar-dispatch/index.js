import webpush from 'npm:web-push@3.6.7';
import { POLISH_CITIES, normalizePolishText } from '../../../src/constants/cities.ts';

const url = Deno.env.get('SUPABASE_URL');
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const clean = v => normalizePolishText(String(v)).replace(/\s+/g,' ');
const when = t => new Date(t).toLocaleDateString('sv-SE',{timeZone:'Europe/Warsaw'});
function eligible({item:i,live,prefs:p,last,sent}, c){
  if (!p.alertsEnabled || (live ? !c.radarChanges || !c.radarLive || p.changeAlerts===false : !c.radarNew || p.newAlerts===false)) return false;
  const now=Date.now();
  const h=Number(new Date(now).toLocaleString('en-GB',{timeZone:'Europe/Warsaw',hour:'2-digit',hourCycle:'h23'}));
  const {quietStart:a,quietEnd:b}=c;
  if (a<b?h>=a&&h<b:a>b&&(h>=a||h<b)) return false;
  if(last && ((when(last)===when(now)&&sent>=c.radarDaily)||now-Date.parse(last)<c.alertMinutes*60000))return false;
  const confirmed=i.type==='wystawka' && !i.votes && Date.parse(i.confirmed)<=now && Date.parse(i.confirmed)>=Date.parse(i.created) && now-Date.parse(i.confirmed)<c.confirmValidHours*3600000;
  if(live&&!confirmed)return false;
  if(i.type==='wystawka'&&c.hideUnconfirmed&&!confirmed&&now-Date.parse(i.confirmed||i.created)>=c.confirmAfterHours*3600000)return false;
  const text=clean(i.title+' '+(i.description||''));
  return p.profiles.slice(0,c.radarProfiles).some(r=>{
    if(!r.enabled||(r.liveOnly&&(!c.radarLive||!confirmed))||(r.alertCategories.length&&!r.alertCategories.includes(i.category)))return false;
    const terms=r.radarTerms.slice(0,c.radarPhrases).map(clean).filter(t=>t&&t!=='-');
    if(terms.some(t=>t.startsWith('-')&&text.includes(t.slice(1).trim())))return false;
    const any=terms.filter(t=>!t.startsWith('-'));
    if(any.length&&!any.some(t=>text.includes(t)))return false;
    return r.radarCities.slice(0,c.radarPlaces).some(id=>{
      const city=POLISH_CITIES.find(x=>x.id===id);
      if(!city)return false;
      const rad=Math.PI/180;
      const z=Math.sin((city.latitude-i.latitude)*rad/2)**2+Math.cos(city.latitude*rad)*Math.cos(i.latitude*rad)*Math.sin((city.longitude-i.longitude)*rad/2)**2;
      return 12742*Math.asin(Math.sqrt(Math.min(1,z)))<=Math.min(c.radarRange,r.alertRadiusKm);
    });
  });
}
async function send(dest,keys){
  const signal=AbortSignal.timeout(8000);
  if(dest.token){
    if(!/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/.test(dest.token))return 'gone';
    const res=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',signal,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({to:dest.token,title:'Radar okazji',body:'Nowe dopasowanie w Twojej okolicy',channelId:'radar-skarbow',ttl:1800})});
    const {data}=await res.json();
    return data?.status==='ok'?'sent':data?.details?.error==='DeviceNotRegistered'?'gone':null;
  }
  const endpoint=new URL(dest.endpoint);
  if(endpoint.protocol!=='https:'||endpoint.port||endpoint.username||endpoint.password||
     !/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(endpoint.hostname))return 'gone';
  const req=webpush.generateRequestDetails(dest,null,{TTL:1800,vapidDetails:{subject:'https://wystawka-app.vercel.app',...keys}});
  const headers=new Headers(req.headers);
  headers.delete('content-length');
  const res=await fetch(endpoint,{method:'POST',redirect:'error',headers,signal});
  await res.body?.cancel();
  return res.ok?'sent':[404,410].includes(res.status)?'gone':null;
}
Deno.serve(async req=>{
  const secret=req.headers.get('x-radar');
  if(req.method!=='POST'||!secret||!/^[a-f0-9-]{36}$/.test(secret))return new Response(null,{status:403});
  async function rpc(task,args={}){
    const res=await fetch(url+'/rest/v1/rpc/radar_worker',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({secret,task,args})});
    if(!res.ok)throw Error('worker');
    return res.json();
  }
  try{
    const {keys,cfg,jobs}=await rpc('claim');
    if(!keys)await rpc('keys',webpush.generateVAPIDKeys());
    await Promise.allSettled((jobs||[]).map(async job=>{
      const outcome=eligible(job,cfg)?await send(job.dest,keys):'filtered';
      if(outcome)await rpc('finish',{id:job.id,outcome});
    }));
    return new Response(null,{status:204});
  }catch{return new Response(null,{status:403})}
});
