const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const TTL=365*86400000;
export function memoryOf(session,now){
 const out={};for(const k of ['car','lodging']){const r=session.commercialMemory?.[k];if(r&&typeof r.id==='string'&&r.id.length<=160&&typeof r.name==='string'&&r.name.length<=160&&Number.isFinite(r.at)&&r.at<=now&&now-r.at<TTL)out[k]=r;}return out;
}
export function rememberChoice(before,next,now,text,ai){
 const memory=memoryOf(before,now),k=next.serviceKey,p=before.data?.availabilityProposal,c=next.data?.chosenOption;
 if((/\b(?:me interesa|elijo|quiero reservar|solicito cotizacion|me quedo con|prefiero)\b/.test(norm(text))||ai?.intent==='selection')&&['car','lodging'].includes(k)&&p?.status==='sent-options'&&Number(p.expiresAt)>now&&c?.id&&next.mode==='human'&&(!before.data?.chosenOption||before.data.chosenOption.id!==c.id)){
  const item=p.items?.find(i=>i.id===c.id);if(item&&typeof item.name==='string'&&!/\b(?:clave|codigo|contrasena|pin)\b/.test(norm(item.name)))memory[k]={id:String(item.id).slice(0,160),name:item.name.slice(0,160),at:now};
 }
 return memory;
}
export function recallRequest(text,service,session,now){
 const n=norm(text);
 if(/\b(?:olvida|borra|elimina)\s+(?:mis |las )?(?:preferencias|memoria|selecciones)\b/.test(n))return {forget:true};
 if(session.memoryPromptAt&&now-session.memoryPromptAt<600000&&/^(?:1|2|carro|vehiculo|auto|renta car|rentacar|alojamiento|apartamento|apto)[.!]?$/.test(n)){const key=/^(?:1|carro|vehiculo|auto|renta car|rentacar)/.test(n)?'car':'lodging';return {service:key,record:memoryOf(session,now)[key]||null};}
 if(!/\b(?:mism[oa]|igual|como)\b/.test(n)||! /\b(?:ultima vez|vez pasada|vez anterior|otra vez|anterior|que elegi|que seleccione|que escogi)\b/.test(n)||/\b(?:mi reserva|mi contrato|ya pague|reembolso|reclamo|cancelar|no quiero|no necesito|asesor|humano)\b/.test(n))return null;
 const memory=memoryOf(session,now);
 let key=['car','lodging'].includes(service)?service:/\b(?:carro|auto|vehiculo)\b/.test(n)?'car':/\b(?:apartamento|apto|alojamiento)\b/.test(n)?'lodging':Object.keys(memory).length===1?Object.keys(memory)[0]:'';
 return {service:key,record:memory[key]||null};
}
