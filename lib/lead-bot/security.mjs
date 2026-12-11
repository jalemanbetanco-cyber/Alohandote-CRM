import {learningSignal} from './learningMemory.mjs';
import {extractInboundMedia} from './inboundMedia.mjs';
import {outgoingServiceSignal} from './lifecycle.mjs';
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
export const hash=value=>createHash('sha256').update(String(value)).digest('hex');
export function signatureValid(raw,signature,secret){
 if(!secret||!/^sha256=[a-f0-9]{64}$/.test(signature||''))return false;
 const expected=createHmac('sha256',secret).update(raw).digest();
 return timingSafeEqual(expected,Buffer.from(signature.slice(7),'hex'));
}
export function incomingMessages(payload,phoneId,now=Date.now()){
 if(payload?.object!=='whatsapp_business_account')return [];
 const items=[];
 for(const e of payload.entry||[])for(const c of e.changes||[]){const v=c.value;if(c.field!=='messages'||String(v?.metadata?.phone_number_id)!==String(phoneId))continue;
 for(const m of v.messages||[]){const ts=Number(m.timestamp)*1000;
 if(!m.id||!/^\d{8,15}$/.test(m.from||'')||!Number.isFinite(ts)||ts>now+300000||now-ts>24*3600000)continue;
 const profileName=(v.contacts||[]).find(x=>x.wa_id===m.from)?.profile?.name||'';
 const media=extractInboundMedia(m);
 items.push({...(media?{media}:{}),id:String(m.id),phone:m.from,at:ts,type:String(m.type||''),text:String(m.text?.body||m.interactive?.button_reply?.title||m.interactive?.list_reply?.title||m.button?.text||m.image?.caption||'').slice(0,1500),profileName:String(profileName).slice(0,160)});
 }}return items;
}
export async function readRawBody(request,max=262144){
 const reader=request.body?.getReader();if(!reader)return Buffer.alloc(0);
 const chunks=[];let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw new Error('body-too-large');}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
 return Buffer.concat(chunks);
}

export function kapsoSignatureValid(raw,signature,secret){
 if(!secret||! /^[a-f0-9]{64}$/.test(signature||''))return false;
 return timingSafeEqual(createHmac('sha256',secret).update(raw).digest(),Buffer.from(signature,'hex'));
}
export function appEchoes(payload,phoneId,now=Date.now(),learning=false){
 const items=[];if(payload?.object!=='whatsapp_business_account')return items;
 for(const e of payload.entry||[])for(const c of e.changes||[]){
 const v=c.value;if(c.field!=='smb_message_echoes'||String(v?.metadata?.phone_number_id)!==String(phoneId))continue;
 for(const m of v.message_echoes||[]){const at=Number(m.timestamp)*1000;
 if(!m.id||!/^\+?\d{8,15}$/.test(m.to||'')||!Number.isFinite(at)||at>now+300000||now-at>86400000)continue;
 items.push({id:'app-echo:'+m.id,phone:String(m.to).replace(/^\+/,''),at,type:'human_echo',point:String(m.text?.body||'').trim()==='.',lifecycleSignal:outgoingServiceSignal(m.text?.body,m.document?.filename),text:'',profileName:'',...(learning?{learningType:m.type||(m.text?.body?'text':'other'),learningSignal:learningSignal(String(m.text?.body||'').slice(0,1500),m.type||(m.text?.body?'text':'other'),'human')}: {})});
 }}return items;
}
