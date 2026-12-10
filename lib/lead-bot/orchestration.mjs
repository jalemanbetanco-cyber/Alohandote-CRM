import {canJoinSupport} from './lifecycle.mjs';
import {humanPriority} from './humanPriority.mjs';
import {commercialService} from '../../src/modules/leadBot/flow.mjs';
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const sensitive=/\b(?:pago|abono|comprobante|deposito|clave|codigo|contrasena|mi reserva|mi contrato|cancelar|reclamo|emergencia|asesor|humano|no quiero|no necesito|no me interesa|descuento|rebaja|confirmo|quiero reservar)\b/;
const greeting=/^(?:hola|buenas|buenos dias|buenas tardes|buenas noches)(?:\s+saludos)?[.! ]*$/;
const dates=/\b(?:hoy|manana|pasado manana|fin de semana|mismas fechas|misma fecha|del \d|desde el|hasta el|entrada|salida|retiro|recepcion|devolucion|\d{1,2} de (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre))\b|\b\d{1,2}[/-]\d{1,2}\b/;
const details=/\b(?:\d{1,2}|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(?:personas|huespedes|pasajeros|adultos|ninos)\b|\b\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.\s*m\.|p\.\s*m\.)\b/;
const availability=/\b(?:disponibilidad|disponibles?|necesito|busco|quiero|alquilar|rentar|cotizar|tendras|tienes)\b/;
const informational=/\b(?:cuanto cuesta|precio|tarifa|que diferencia|recomiendas|caracteristicas|tiene piscina|tiene wifi|planta electrica|aire acondicionado|garantia|requisitos)\b/;
export function mustSearchFlow(event,session,content){
 const n=norm(event?.text);if(!n||sensitive.test(n)||informational.test(n)||!['text','button','interactive'].includes(event?.type||'text'))return false;
 const service=commercialService(event,content);
 return !!(dates.test(n)&&(availability.test(n)||['car','lodging','both'].includes(service)||['car','lodging'].includes(session?.serviceKey))||details.test(n)&&/^(?:somos|seremos|seriamos|al final somos|ahora somos)/.test(n)&&['car','lodging'].includes(session?.serviceKey));
}
export function canJoin(first,second,session,content,now){
 if(!first||!second||first.state!=='queued'||second.state!=='queued'||first.type!=='text'||second.type!=='text'||first.phone!==second.phone||session?.mode==='human'||humanPriority(session,first,now).hold||humanPriority(session,second,now).hold)return false;
 if(!Number.isFinite(first.at)||!Number.isFinite(second.at)||second.at<first.at||second.at-first.at>4000||now-first.at>30000)return false;
 const a=norm(first.text),b=norm(second.text);
 if(!a||!b||a.length+b.length>1200||sensitive.test(a)||sensitive.test(b)||informational.test(a)||informational.test(b)||/^[\d]+$/.test(a)||/^[\d]+$/.test(b)||/^(?:si|no|ok|gracias|listo)[.! ]*$/.test(b))return false;
 const s1=commercialService(first,content),s2=commercialService(second,content);
 if(s1&&s2&&s1!==s2)return false;
 if(greeting.test(a))return availability.test(b)||!!s2;
 // Join only complementary slots or an explicit request followed by its missing details.
 const aDate=dates.test(a),bDate=dates.test(b),aDetail=details.test(a),bDetail=details.test(b);
 if(aDate&&bDate)return /\b(?:retiro|recepcion|entrada)\b/.test(a)&&/\b(?:devolucion|salida)\b/.test(b);
 return aDate&&bDetail&&!aDetail||aDetail&&bDate&&!bDetail||(availability.test(a)||!!s1)&&!aDate&&(bDate||bDetail);
}
export async function coalesceInbox(db,sessionRef,owner,content,now){
 const inbox=await sessionRef.collection('inbox').limit(10).get();
 const rows=inbox.docs.sort((a,b)=>a.data().at-b.data().at);
 if(rows.length<2)return 0;
 const refs=rows.map(r=>db.collection('leadBotEvents').doc(r.data().eventId));
 return db.runTransaction(async tx=>{
  const [ss,...snaps]=await Promise.all([tx.get(sessionRef),...refs.map(r=>tx.get(r))]),s=ss.data()||{};
  if(s.leaseOwner!==owner)return 0;
  const events=snaps.map(x=>x.data());let merged=0;
  for(let i=0;i<events.length-1;i++){
   const a=events[i],b=events[i+1];if(!canJoin(a,b,s,content,now)&&!(canJoinSupport(a,b,s,now)&&!humanPriority(s,a,now).hold&&!humanPriority(s,b,now).hold))continue;
   const text=a.text+'\n'+b.text;
   tx.set(refs[i],{state:'ignored',reason:'coalesced',updatedAt:now},{merge:true});tx.delete(rows[i].ref);
   tx.set(refs[i+1],{text,groupedCount:(a.groupedCount||1)+(b.groupedCount||1),updatedAt:now},{merge:true});
   events[i+1]={...b,text,groupedCount:(a.groupedCount||1)+(b.groupedCount||1)};merged++;
  }
  return merged;
 });
}
export function catalogReference(proposal,service,now){
 if(!['car','lodging'].includes(service)||proposal?.status!=='sent-options'||!Array.isArray(proposal.items)||!proposal.items.length||!Number.isFinite(Number(proposal.expiresAt))||Number(proposal.expiresAt)<=now)return null;
 let u;try{u=new URL(proposal.url);if(u.protocol!=='https:'||!(/^[a-f0-9]{36}$/).test(u.searchParams.get('catalogo')||''))return null;}catch{return null;}
 return {service,url:u.href,expiresAt:Number(proposal.expiresAt),sentAt:now,count:proposal.items.length};
}
