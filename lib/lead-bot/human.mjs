import {sendMeta} from './engine.mjs';
export async function humanReply(db,{sessionId,text,requestId,uid},{send=sendMeta,now=()=>Date.now()}={}){
 if(!/^[a-f0-9-]{36}$/.test(requestId||'')||typeof text!=='string'||!text.trim()||text.length>1500)throw new Error('invalid-reply');
 const sref=db.collection('leadBotSessions').doc(sessionId),eref=db.collection('leadBotEvents').doc(`human-${sessionId}-${requestId}`);
 const prepared=await db.runTransaction(async tx=>{
  const [ss,es]=await Promise.all([tx.get(sref),tx.get(eref)]),s=ss.data();
  if(es.exists){if(es.data().state==='sent')return null;throw new Error('delivery-review');}
  if(!s||s.mode!=='human')throw new Error('take-over-first');
  if(s.leaseUntil>now())throw new Error('busy');
  if(!s.lastInboundAt||now()-s.lastInboundAt>=24*3600000)throw new Error('window-closed');
  tx.set(eref,{sessionId,phone:s.phone,reply:text.trim(),kind:'human',actorUid:uid,state:'sending',updatedAt:now()});
  return {phone:s.phone,text:text.trim()};
 });
 if(!prepared)return {ok:true,duplicate:true};
 try{const id=await send(prepared);await db.runTransaction(async tx=>{tx.set(eref,{state:'sent',metaMessageId:id,updatedAt:now()},{merge:true});tx.set(sref,{lastAgentReply:text.trim(),lastAgentAt:now()},{merge:true});});return {ok:true};}
 catch{await db.runTransaction(async tx=>{tx.set(eref,{state:'uncertain',updatedAt:now()},{merge:true});});throw new Error('delivery-review');}
}
