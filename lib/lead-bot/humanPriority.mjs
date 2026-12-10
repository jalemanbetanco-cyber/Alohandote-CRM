// Inactivity is measured from the latest detected outgoing human action, not from
// the last incoming customer message. No timer sends unsolicited messages.
export const HUMAN_QUIET_MS=5*60*1000;
export const lastHumanAction=s=>Math.max(0,...[s?.lastHumanAt,s?.lastAgentAt,s?.humanPauseAt].map(v=>Number(v)||0));
export function humanPriority(s,event,now){
 const last=lastHumanAction(s),at=Number(event?.at);
 if(s?.humanPauseReason==='manual-lock')return {hold:true,reason:'manual-lock'};
 if(!last)return {hold:false,reason:''};
 if(!Number.isFinite(at)||at<last+HUMAN_QUIET_MS||now<last+HUMAN_QUIET_MS)return {hold:true,reason:'human-quiet-period'};
 return {hold:false,reason:''};
}
// A fresh, standalone greeting after human inactivity opens a new commercial menu.
export function greetingAfterHuman(s,event,now){
 if(s?.mode!=='human'||humanPriority(s,event,now).hold||!lastHumanAction(s)||s.lastError)return false;
 if(event?.type&&event.type!=='text')return false;
 const n=String(event?.text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[,.!¡¿?👋]/gu,' ').replace(/\s+/g,' ').trim();
 return /^(?:(?:hola|buenas)(?: (?:buenos dias|buenas tardes|buenas noches|buen dia))?|buenos dias|buen dia|buenas tardes|buenas noches|saludos)(?: saludos)?$/.test(n);
}
export function commercialAfterHuman(s,event,now,service){
 if(s?.mode!=='human'||humanPriority(s,event,now).hold||!lastHumanAction(s)||s.lastError||s.pendingQuestion)return false;
 if(!['text','button','interactive'].includes(event.type||'text'))return false;
 const n=String(event.text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 if(/\b(?:mi reserva|mi contrato|ya pague|ya reserve|pago|abono|comprobante|deposito|garantia|reembolso|cancelar|reclamo|emergencia|accidente|descuento|rebaja|mejor precio|confirmo|confirmar|reserva confirmada|ese es|esto es|es correcto|correcto|gracias|enviado|enviada)\b/.test(n))return false;
 if(!['car','lodging','both'].includes(service))return false;
 return /\b(?:disponibilidad|disponibles?|tienes|tienen|tendras|necesito|busco|quisiera|quiero consultar|cotizar|alquilar|rentar|para hoy|para manana)\b/.test(n);
}
export function humanEchoPatch(s,event,now){
 const at=Number(event.at);
 if(!Number.isFinite(at)||at<lastHumanAction(s))return null;
 return {...(['service_coordination','payment','quote'].includes(event.lifecycleSignal)?{lifecycleHint:{kind:event.lifecycleSignal,at}}:{}),...(s.supportContext?.status==='pending'?{supportContext:{...s.supportContext,status:'human-attending'}}:{}),lifecycleCommercial:false,phone:event.phone,mode:'human',stage:'human',lastHumanAt:at,humanPauseAt:at,humanPauseReason:s?.humanPauseReason==='manual-lock'?'manual-lock':event.point===true?'point':'manual',selectionFollowupAt:0,complementaryOffer:null,updatedAt:now};
}
export function newerHumanAction(s,prepared){
 return s?.humanPauseReason==='manual-lock'||lastHumanAction(s)>Number(prepared?.humanBaseline||0);
}
