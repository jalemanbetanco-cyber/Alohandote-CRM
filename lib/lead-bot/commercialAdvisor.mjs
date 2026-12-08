import {readApprovedDirectory,matchingAssets,publicText} from './knowledgeDirectory.mjs';
import {infoContext,makeInfoContext,normalize} from './informationContext.mjs';
const MONEY=['EUR','USD','VES'];
const norm=normalize;
const priceOk=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const safeName=x=>publicText(x?.name);
const ordinal=n=>{const m=n.match(/\b(?:opcion\s+)?([1-6]|primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|sext[oa])\b/);const v={primer:1,primero:1,primera:1,segundo:2,segunda:2,tercer:3,tercero:3,tercera:3,cuarto:4,cuarta:4,quinto:5,quinta:5,sexto:6,sexta:6};return m?(Number(m[1])||v[m[1]]):0;};
const stop=/\b(?:mi reserva|mi contrato|accidente|reclamo|cancelar|reembolso|asesor|humano|comprobante|clave|codigo|contrasena|caja de seguridad|ya pague|ya reserve)\b/;
const dateChange=/\b(?:hoy|manana|fin de semana|otras fechas|cambiar fechas|del \d|desde el|para el \d|a las? \d|\d{1,2} de (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre))\b|\b\d{1,2}[/-]\d{1,2}\b/;
const recommendation=/\b(?:recomiendas?|recomendarias|recomendacion|cual (?:es )?mejor|cual me conviene|cual elegir|cual escoger|que opcion me conviene)\b/;
const compare=/\b(?:diferencias?|comparar|comparacion|compara)\b/;
const objection=/^(?:esta|es|me parece|me resulta|sale|estan|son)\s+(?:muy\s+|demasiado\s+)?(?:car[oa]s?|costos[oa]s?)\b|\b(?:se sale de mi presupuesto|muy caro|muy cara|algo mas barato|algo mas economico|tienes algo mas economico|tienes algo mas barato)\b/;
const family=/\b(?:familia|adultos?|ninos?|bebes?|pasajeros?|personas|huespedes)\b/;
const travel=/\b(?:viajar|viaje|viajes|larga distancia|recorrido largo|caracas|maturin|cumana|anaco|guarico)\b/;
const booking=/\b(?:quiero reservar|quiero alquilar|quiero confirmar|solicito cotizacion|quiero cotizar)\b/;
const bookingQuestion=/\b(?:como (?:hago|puedo|podemos) para reservar|como reservar|como se reserva|que debo hacer para reservar)\b/;
const selection=/^(?:me gusta|me interesa|prefiero|elijo|me quedo con)\b/;
export function familySize(text){
 const n=norm(text),nums={un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
 const found=[...n.matchAll(/\b(\d{1,2}|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(adultos?|ninos?|ninas?|bebes?)\b/g)];
 if(found.length<2||!found.some(m=>/^adult/.test(m[2]))||!found.some(m=>/^(?:nin|bebe)/.test(m[2])))return null;
 const sum=found.reduce((a,m)=>a+(Number(m[1])||nums[m[1]]||0),0);return sum>0&&sum<=100?sum:null;
}
export function normalizeCommercialFragment(event,session){
 const n=norm(event.text);
 if(session.mode!=='bot'||!['car','lodging'].includes(session.serviceKey)||!['text','button','interactive'].includes(event.type||'text')||stop.test(n))return event;
 // Only normalize an explicit group update, never an informational comparison.
 const people=familySize(n);
 if(people&&/^(?:somos|seremos|seriamos|viajamos|vamos|al final somos|ahora somos)\b/.test(n)&&!/[¿?]/.test(n)&&!dateChange.test(n))return {...event,text:'Somos '+people+' personas.',ai:null};
 // Existing engine supports a preferred transmission plus an explicitly authorized fallback.
 if(session.serviceKey==='car'&&/\b(?:prefiero|idealmente|me gustaria)\s+(?:un |uno |vehiculo )?automatico\b/.test(n)&&/\b(?:si no|de lo contrario)\b/.test(n)&&/\b(?:cualquiera me sirve|cualquiera esta bien|acepto cualquiera|me da igual|puede ser cualquiera)\b/.test(n)&&!dateChange.test(n)&&!/[¿?]/.test(n))return {...event,text:'Prefiero automático; si no hay automático me sirve manual.',ai:null};
 return event;
}
async function liveCatalog(db,session,policy,now){
 const p=session.data?.availabilityProposal;
 if(policy?.mode!=='auto'||p?.status!=='sent-options'||!Array.isArray(p.items)||!Number.isFinite(Number(p.expiresAt))||Number(p.expiresAt)<=now)return null;
 let url;try{url=new URL(p.url);if(url.protocol!=='https:'||url.origin!==new URL(policy.origin).origin||!(/^[a-f0-9]{36}$/).test(url.searchParams.get('catalogo')||''))return null;}catch{return null;}
 const snap=(await db.collection('publicAvailabilityCatalogs').doc(url.searchParams.get('catalogo')).get()).data();
 if(!snap?.published||!Array.isArray(snap.items)||Date.parse(snap.expiresAt)<=now||!Number.isFinite(Date.parse(snap.expiresAt))||(snap.assetType==='cars')!==(session.serviceKey==='car'))return null;
 const directory=await readApprovedDirectory(db,session.serviceKey,policy);
 const rows=snap.items.flatMap(i=>{const a=directory.find(d=>d.id===i.id),q=p.items.find(x=>x.id===i.id);if(!a||!q||!safeName(a))return [];return [{...a,finalPrice:a.price&&priceOk(i.finalPrice)&&i.finalPrice===q.finalPrice&&!i.quotePending&&!p.quotePending&&!snap.quotePending&&MONEY.includes(snap.currency)?i.finalPrice:null}];});
 return rows.length?{rows,url:url.href,currency:snap.currency,travel:!!(p.quotePending||snap.quotePending),proposal:p}:null;
}
const money=(x,c)=>priceOk(x)&&MONEY.includes(c)?x.toFixed(2)+' '+c+' en total':'';
function summary(a,c){return [a.name,a.transmission?'Transmisión: '+a.transmission:'',a.capacity?'Capacidad: '+a.capacity+' personas':'',a.pool?'Piscina: Sí':'',a.parking?'Estacionamiento: Sí':'',a.features?.length?'Equipamiento: '+a.features.map(f=>f.label).join(', '):'',money(a.finalPrice,c)].filter(Boolean).join(' · ');}
const concise=(a,c)=>[a.name,a.transmission?'Transmisión: '+a.transmission:'',a.capacity?'Hasta '+a.capacity+' personas':'',a.pool?'Piscina: Sí':'',a.parking?'Estacionamiento: Sí':'',money(a.finalPrice,c)].filter(Boolean).join(' · ');
const priceSort=(a,b)=>a.finalPrice-b.finalPrice||a.name.localeCompare(b.name);
export async function advisorAnswer(db,{session,event,content,carSettings,lodgingSettings,explicitService,now}){
 if(content?.schema!==3||session.mode!=='bot'||!['car','lodging'].includes(session.serviceKey)||!['text','button','interactive'].includes(event.type||'text'))return null;
 const n=norm(event.text);if(stop.test(n)||/\b(?:no quiero|no me interesa|no necesito|no voy a reservar|no acepto)\b/.test(n)||dateChange.test(n)||explicitService==='both'||explicitService&&explicitService!==session.serviceKey)return null;
 const service=session.serviceKey,policy=service==='car'?carSettings:lodgingSettings;
 const rec=recommendation.test(n),comp=compare.test(n),obj=objection.test(n),how=bookingQuestion.test(n),pick=selection.test(n)||/^(?:(?:la|el)\s+)?(?:opcion\s+)?(?:[1-6]|primer[oa]?|segund[oa]?|tercer[oa]?|cuart[oa]|quint[oa]|sext[oa])[.!? ]*$/.test(n),book=booking.test(n);
 if(!rec&&!comp&&!obj&&!how&&!pick&&!book)return null;
 if(!rec&&!comp&&!how&&/\b(?:automatic[oa]s?|sincronic[oa]s?|manual(?:es)?|cualquiera|presupuesto|personas|pasajeros|huespedes)\b/.test(n)&&!booking.test(n))return {delegateFlow:true};
 if(service==='car'&&travel.test(n)&&!session.data?.travelRequest)return {delegateFlow:true};
 // Closed business questions and explicit input changes keep their existing deterministic routes.
 if(/\b(?:presupuesto de|hasta \d|por dia|por noche|cambiar|quiero otro|necesito otro|con piscina|con estacionamiento)\b/.test(n)&&!rec&&!comp&&!how)return null;
 const out=(reply,info=null,extra={})=>({reply,service,closed:true,info:info?{...info,source:'catalog',catalogUrl:session.data?.availabilityProposal?.url||''}:null,...extra});
 const cat=await liveCatalog(db,session,policy,now);
 if(!cat){
  if(rec||comp||obj||how){
   // Consult only after the user supplies the required slots; do not invent today's availability.
   if(session.stage==='options_sent')return out('Para recomendarte opciones vigentes, escribe *cambiar fechas* y revisaremos la disponibilidad nuevamente.');
   if(how)return out('Selecciona el alojamiento o vehículo de tu interés. Nuestro equipo confirmará la disponibilidad y los pasos para reservar.');
   return null;
  }
  return null;
 }
 if(service==='car'&&travel.test(n)&&!cat.travel){
  if(rec)return {delegateFlow:true};
  return null;
 }
 const context=infoContext(session,now);
 if((pick||book||how)&&context?.service===service){
  if(context.kind==='list'&&(context.source!=='catalog'||context.catalogUrl!==cat.url))return null;
  if(context.ids.some(id=>!cat.rows.some(a=>a.id===id)))return null;
 }
 let named=matchingAssets(cat.rows,n);
 if(comp){const parts=n.split(/\b(?:y|versus|vs|frente a|con respecto a)\b/);const union=new Map();for(const part of parts)for(const a of matchingAssets(cat.rows,part))union.set(a.id,a);if(union.size>1)named=[...union.values()];}
 let candidates=named;
 const number=ordinal(n);
 // Numeric positions only exist when this assistant actually displayed a numbered list.
 if(!named.length&&number&&context?.service===service&&context.kind==='list'&&context.catalogUrl===cat.url){
  const id=context.ids[number-1];candidates=cat.rows.filter(x=>x.id===id);
 }
 const referential=/^(?:(?:me gusta|me interesa|prefiero|elijo|me quedo con|quiero reservar|quiero alquilar|quiero confirmar|quiero cotizar)\s+)?(?:ese|esa|este|esta|esa opcion|ese vehiculo|ese apartamento|esa unidad)(?:[.!? ]|$)/.test(n)||/^(?:¿)?como (?:hago |puedo |podemos )?para reservar[?!. ]*$/.test(n);
 if(!named.length&&!number&&referential&&context?.service===service&&context.kind==='asset')candidates=cat.rows.filter(x=>x.id===context.ids[0]);
 if((pick||book||how)&&!rec&&!comp&&!obj){
  if(candidates.length===1){
   const a=candidates[0];const info=makeInfoContext(service,[a],['equipment','price'],now,'asset');
   if(book&&!how)return out('Perfecto. Nuestro equipo confirmará la disponibilidad y te ayudará a completar la reserva de '+a.name+'.',info,{catalogSelection:{id:a.id,service,url:cat.url}});
   return out(a.name+(money(a.finalPrice,cat.currency)?'\nTotal: '+money(a.finalPrice,cat.currency)+'.':'')+'\n\nPara avanzar, escribe *Quiero reservar '+a.name+'*.',info);
  }
  if((book||pick)&&!how&&!named.length&&!number&&!referential)return null;
  if(book||how||pick){
   const listed=(candidates.length?candidates:cat.rows).slice(0,6);
   return out('¿Cuál de estas opciones te interesa?\n'+listed.map((a,i)=>(i+1)+'. '+a.name).join('\n'),makeInfoContext(service,listed,['equipment','price'],now,'list'));
  }
 }
 let rows=cat.rows;
 if(named.length)rows=named;
 const people=familySize(n)||Number(n.match(/\b(\d{1,2})\s+(?:personas|pasajeros|huespedes)\b/)?.[1]||0);
 if(people){rows=rows.filter(a=>a.capacity&&a.capacity>=people);if(!rows.length)return out('Para '+people+' personas necesito consultar opciones con capacidad suficiente. Indícame si deseas mantener las mismas fechas.');}
 if(/\bautomatic[oa]s?\b/.test(n)&&!/\b(?:sincronic[oa]s?|manual)\b/.test(n))rows=rows.filter(a=>/\bautomatic[oa]\b/.test(norm(a.transmission)));
 if(/\bpiscina\b/.test(n)&&service==='lodging')rows=rows.filter(a=>a.pool===true);
 if(/\b(?:estacionamiento|parking|garaje)\b/.test(n)&&service==='lodging')rows=rows.filter(a=>a.parking===true);
 if(/\b(?:wifi|wi-fi|internet)\b/.test(n)&&service==='lodging')rows=rows.filter(a=>a.features.some(f=>f.key==='wifi'));
 if(!rows.length)return out('No hay una coincidencia con esa preferencia en el catálogo actual. Podemos consultar otras opciones para las mismas fechas.');
 if(comp){const listed=rows.slice(0,6);return out('Estas son las diferencias que podemos comprobar:\n\n'+listed.map((a,i)=>(i+1)+'. '+summary(a,cat.currency)).join('\n\n')+'\n\n🔗 '+cat.url,makeInfoContext(service,listed,['equipment','price'],now,'list'));}
 if(obj){
  if(cat.travel)return out('Para el viaje, la tarifa depende del destino y recorrido. Nuestro equipo preparará la cotización especial.');
  const priced=rows.filter(a=>priceOk(a.finalPrice)).sort(priceSort);
  if(priced.length===rows.length&&priced.length){const min=priced[0].finalPrice,listed=priced.filter(a=>a.finalPrice===min).slice(0,6);
   return out('La alternativa más económica de tu catálogo es '+listed.map(a=>a.name).join(' / ')+': '+money(min,cat.currency)+'.\n\n¿Cuál es tu presupuesto máximo '+(service==='car'?'en euros':'en dólares')+' para todo el servicio?',makeInfoContext(service,listed,['price'],now),{awaitBudget:true});}
  return out('La tarifa depende de la propuesta. ¿Cuál es tu presupuesto máximo '+(service==='car'?'en euros':'en dólares')+' para todo el servicio?',null,{awaitBudget:true});
 }
 if(rec){
  // Rank only verified attributes. Family recommendations require stated or already known group size.
  const group=people||Number(service==='car'?session.data?.carPassengers||0:session.data?.passengers||0);
  if(family.test(n)&&!group)return out('¿Cuántas personas viajarán o se hospedarán? Así puedo recomendarte una opción con la capacidad adecuada.');
  if(group)rows=rows.filter(a=>a.capacity&&a.capacity>=group);
  if(!rows.length)return out('Para ese grupo debemos consultar otras opciones con capacidad suficiente.');
  const priced=!cat.travel&&rows.every(a=>priceOk(a.finalPrice));
  if(priced)rows=[...rows].sort(priceSort);
  const listed=rows.slice(0,3);
  return out((priced?'Te recomiendo comparar estas opciones, ordenadas por precio:':'Estas opciones coinciden con las características indicadas:')+'\n\n'+listed.map((a,i)=>(i+1)+'. '+concise(a,cat.currency)).join('\n\n')+'\n\n🔗 '+cat.url+'\n\nLa disponibilidad se confirma antes de reservar.',makeInfoContext(service,listed,['equipment','price'],now,'list'));
 }
 return null;
}
