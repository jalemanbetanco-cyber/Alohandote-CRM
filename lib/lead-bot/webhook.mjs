import {captureLearningExchange,learningEnabled} from './learningMemory.mjs';
import {humanEchoPatch} from './humanPriority.mjs';
import {signatureValid,kapsoSignatureValid,appEchoes,incomingMessages,readRawBody} from './security.mjs';
export function createWebhook({env,getDb,enqueue,drain}){
 return async request=>{
  const headers={'Cache-Control':'no-store'};
  if(request.method==='GET'){
   const q=new URL(request.url).searchParams;
   return env.META_VERIFY_TOKEN&&q.get('hub.mode')==='subscribe'&&q.get('hub.verify_token')===env.META_VERIFY_TOKEN?new Response(q.get('hub.challenge')||'',{headers}):new Response('Forbidden',{status:403,headers});
  }
  if(request.method!=='POST')return new Response('Method not allowed',{status:405,headers});
  if(env.BOT_ENABLED!=='true')return new Response('Bot disabled',{status:503,headers});
  const kapso=env.WHATSAPP_PROVIDER==='kapso';
  if(env.WHATSAPP_PROVIDER&&!['meta','kapso'].includes(env.WHATSAPP_PROVIDER))return new Response('Invalid provider',{status:503,headers});
  if(!(kapso?env.KAPSO_WEBHOOK_SECRET:env.META_APP_SECRET)||!env.META_WA_PHONE_NUMBER_ID)return new Response('Not configured',{status:503,headers});
  let raw;try{raw=await readRawBody(request);}catch{return new Response('Payload too large',{status:413,headers});}
  if(!(kapso?kapsoSignatureValid(raw,request.headers.get('x-webhook-signature'),env.KAPSO_WEBHOOK_SECRET):signatureValid(raw,request.headers.get('x-hub-signature-256'),env.META_APP_SECRET)))return new Response('Forbidden',{status:403,headers});
  let payload;try{payload=JSON.parse(raw.toString('utf8'));}catch{return new Response('Invalid JSON',{status:400,headers});}
  const echoes=appEchoes(payload,env.META_WA_PHONE_NUMBER_ID,Date.now(),learningEnabled(env)),items=incomingMessages(payload,env.META_WA_PHONE_NUMBER_ID),allowed=String(env.BOT_TEST_PHONES||'').split(',').map(v=>v.replace(/\D/g,''));
  const selected=[...echoes,...items].filter(item=>env.BOT_LIVE==='true'||allowed.includes(item.phone));
  if(selected.length>20)return new Response('Batch too large',{status:413,headers});
  try{
   if(!selected.length)return new Response('OK',{headers});
   const db=getDb(),sessions=new Set();for(const item of selected){if(item.type==='human_echo'){const {hash}=await import('./security.mjs');await db.runTransaction(async tx=>{const event=db.collection('leadBotEvents').doc(hash(item.id)),ref=db.collection('leadBotSessions').doc(hash(item.phone));const [seen,snap]=await Promise.all([tx.get(event),tx.get(ref)]);if(seen.exists)return;const patch=humanEchoPatch(snap.data()||{},item,Date.now());if(patch)tx.set(ref,patch,{merge:true});tx.set(event,{state:'ignored',reason:'app-human-takeover',at:item.at});});console.info('[lead-bot-human] echo-received');}else sessions.add(await enqueue(db,item));}
   const faq=JSON.parse(env.BOT_FAQ_JSON||'{}');
   for(const sid of sessions)await drain(db,sid,{faq});
   if(learningEnabled(env)){
    // Best-effort bounded capture after commercial processing. A capture failure never changes response status.
    const {hash}=await import('./security.mjs');
    await Promise.allSettled(selected.map(item=>captureLearningExchange(db,item,env,hash)));
   }
   return new Response('OK',{headers});
  }catch{return new Response('Processing pending; retry',{status:503,headers});}
 };
}
