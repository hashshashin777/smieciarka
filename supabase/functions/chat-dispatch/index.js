import webpush from 'npm:web-push@3.6.7';
const url = Deno.env.get('SUPABASE_URL');
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
async function send(dest,keys,dataPayload){
  const signal=AbortSignal.timeout(8000);
  if(dest.token){
    if(!/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/.test(dest.token))return 'gone';
    const res=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',signal,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({to:dest.token,title:'Nowa prywatna wiadomość',body:'Otwórz Wystawkę, aby przeczytać wiadomość.',channelId:'chat-messages',sound:'default',data:dataPayload,ttl:1800})});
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
  if(req.method!=='POST')return new Response(null,{status:405});
  const {ticket}=await req.json().catch(()=>null)??{};
  if(typeof ticket!=='string'||!/^[a-f0-9-]{36}$/.test(ticket))return new Response(null,{status:403});
  const res=await fetch(url+'/rest/v1/rpc/claim_chat_push',{
    method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({request_id:ticket})
  });
  if(!res.ok)return new Response(null,{status:502});
  const job=await res.json();
  if(!job)return new Response(null,{status:403});
  const {devices,keys,conversationId,recipientId}=job;
  const results=await Promise.allSettled((devices??[]).map(dest=>
    send(dest,keys,{kind:'chat_message',conversationId,recipientId})));
  const failed=results.filter(r=>r.status==='rejected'||r.value!=='sent').length;
  if(failed)console.warn('Chat push failures',failed);
  return new Response(null,{status:failed?502:204});
});
