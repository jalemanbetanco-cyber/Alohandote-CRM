import {infoContext,infoReference,makeInfoContext} from './informationContext.mjs';
import {readApprovedDirectory,matchingAssets,assetFacts,publicText} from './knowledgeDirectory.mjs';
// Commercial facts come only from the published, unexpired catalogue or approved FAQs.
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const safe=v=>typeof v==='string'&&!/\b(?:clave|contrase[nñ]a|password|pin|codigo|caja de seguridad|token)\b/i.test(norm(v))?v.trim().slice(0,400):'';
const topics={
 photos:/\b(?:fotos?|imagenes?|fotografias?)\b/,video:/\b(?:videos?|tour|recorrido virtual)\b/,
 location:/\b(?:ubicacion|ubicado|ubicada|direccion|donde queda|donde esta|mapa|sector)\b/,
 pool:/\b(?:piscina|pileta)\b/,parking:/\b(?:estacionamiento|parking|puesto de estacionamiento|garaje)\b/,
 capacity:/\b(?:capacidad|cuantas personas|cuantas plazas|cuantos pasajeros|cuantos caben|cuantas personas caben)\b/,
 transmission:/\b(?:automatico|automatica|sincronico|sincronica|transmision|manual)\b/,
 fuel:/\b(?:combustible|gasolina|diesel)\b/,generator:/\b(?:planta electrica|generador|respaldo electrico)\b/,
 wifi:/\b(?:wifi|wi-fi|wi fi|internet)\b/,ac:/\b(?:aire acondicionado|climatizacion)\b/,hotWater:/\b(?:agua caliente)\b/,washer:/\b(?:lavadora)\b/,dryer:/\b(?:secadora)\b/,equippedKitchen:/\b(?:cocina equipada|cocina)\b/,checkIn:/\b(?:check.in|hora de entrada|hora de ingreso)\b/,
 checkOut:/\b(?:check.out|hora de salida)\b/,equipment:/\b(?:equipamiento|equipado|equipada|amenidades|caracteristicas)\b/,
 price:/\b(?:precio|precios|tarifa|tarifas|cuanto cuesta|cuanto sale|costo|total)\b/,
 requirements:/\b(?:requisitos|licencia|edad minima|documentos|conductor)\b/,guarantee:/\b(?:garantia|deposito)\b/,mileage:/\b(?:kilometraje|kilometros|kms?|kilometro)\b/,payment:/\b(?:formas? de pago|metodos? de pago|abono|pagar|zelle|transferencia|pago movil|efectivo|usdt)\b/,delivery:/\b(?:aeropuerto|domicilio|entrega a domicilio|punto de entrega|donde entregan|recoger en)\b/,pets:/\b(?:mascotas|perros?|gatos?)\b/,conditions:/\b(?:condiciones|normas|politicas)\b/
};
export const operational=/\b(?:mi reserva|mi contrato|ya pague|ya reserve|cancelar|reembolso|reclamo|accidente|emergencia|asesor|humano|comprobante|clave|codigo|contrasena|caja de seguridad)\b/;
const question=/[¿?]|\b(?:quiero saber|quisiera saber|me gustaria saber|puedes decirme|podrias decirme)\b|^(?:y\s+)?(?:tiene[n]?|cuenta[n]? con|entregan|hacen|hay|es|son|cuanto|cuanta|cuantos|cuantas|cual|cuales|donde|como|a que hora|que|me (?:envias|mandas|puedes|podrias)|puedo|pueden|aceptan|envia|mandame|pasame|muestrame|fotos|video|ubicacion|precio|condiciones|requisitos|garantia)\b/;
function topicOf(text,ai){
 const n=norm(text);if(ai&&[ai.startDate,ai.endDate,ai.deliveryTime,ai.returnTime,ai.guests,ai.passengers].some(v=>v!=null))return [];const q=n.replace(/\b(?:quiero saber|quisiera saber|me gustaria saber|que necesito para|que requisitos necesito|que documentos necesito)\b/g,'');
 if(!(question.test(n)||ai?.intent==='question')||operational.test(n)||/\b(?:me interesa|elijo|quiero reservar|solicito cotizacion|otras fechas|cambiar|presupuesto|mas barato|mas economico|necesito|busco|quisiera|quiero|del \d|desde el|para el \d|hoy|manana|fin de semana)\b/.test(q)||/\b(?:somos|seremos)\s+\w+|\b\d+\s+(?:personas|huespedes|pasajeros)\b/.test(q)||/\b\d{1,2}[/-]\d{1,2}\b|\b\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b|\ba las?\s+\d{1,2}\b/.test(q))return [];
 let found=Object.keys(topics).filter(k=>topics[k].test(n));
 // The cost of extra kilometres belongs to mileage, not the rental quote.
 if(found.includes('mileage')&&found.includes('price')&&!/\b(?:precios?|costos?|tarifas?)\s+(?:total|totales|diari[oa]s?|por dia|del alquiler|de alquiler|del vehiculo)|\bcuanto (?:cuesta|sale) (?:el alquiler|alquilar|rentar)\b/.test(n))found=found.filter(k=>k!=='price');
 return found.length?found:ai?.intent==='question'&&Object.hasOwn(topics,ai.topic)?[ai.topic]:[];
}
const validLink=(url,origin)=>{try{const u=new URL(url);return u.protocol==='https:'&&u.origin===new URL(origin).origin&&/^[a-f0-9]{36}$/.test(u.searchParams.get('catalogo')||'')?u:null;}catch{return null;}};
const approved=(settings,id)=>settings?.mode==='auto'&&settings.approved?.some(x=>x.id===id);
const alias=(n,a)=>{const x=norm(a);return x.length>=3&&(' '+n.replace(/[^\p{L}\p{N}]+/gu,' ')+' ').includes(' '+x.replace(/[^\p{L}\p{N}]+/gu,' ')+' ');};
export function selectionFollowup(session,now){
 const p=session.data?.availabilityProposal,chosen=session.data?.chosenOption;
 return session.mode==='human'&&session.stage==='human'&&session.selectionFollowupAt>0&&session.selectionFollowupAt<=now&&
  !session.lastError&&!session.lastHumanAt&&!session.lastAgentAt&&p?.status==='sent-options'&&Number(p.expiresAt)>now&&p.items?.some(i=>i.id===chosen?.id);
}
async function catalogueAnswer(db,{session,event,content,settings,ai,now}){
 if(content?.schema!==3||(session.mode==='human'&&!selectionFollowup(session,now))||!['car','lodging'].includes(session.serviceKey)||!['text','button','interactive'].includes(event.type||'text'))return null;
 const n=norm(event.text),requested=topicOf(event.text,ai).filter(k=>['photos','video','location','pool','parking','capacity','transmission','fuel','checkIn','checkOut','equipment','price','conditions'].includes(k));if(!requested.length)return null;const topic=requested[0];
 const m=content.modules?.[session.serviceKey];if(!m)return null;
 const faq=m.faqs?.find(f=>f.aliases?.some(a=>alias(n,a)));
 if(faq?.handoff)return null;
 if(requested.length===1&&(faq?.answer||faq?.image))return {reply:faq.answer||'',messages:[...(faq.answer?[{type:'text',text:faq.answer}]:[]),...(faq.image?[{type:'image',url:faq.image}]:[])]};
 if(topic==='conditions'){
  // Only return complete configured conditions, not inferred individual policies.
  if(!m.conditions)return null;
  return {reply:m.conditions};
 }
 const proposal=session.data?.availabilityProposal;
 const url=validLink(proposal?.url,settings?.origin);
 if(!url||proposal?.status!=='sent-options'||Number(proposal.expiresAt)<=now||!Number.isFinite(Number(proposal.expiresAt))){
  if(['options_sent','options_empty'].includes(session.stage))return {reply:'Para darte información comercial vigente, necesito consultar las opciones nuevamente. Escribe *cambiar fechas* y te ayudaré a generar un catálogo actualizado.'};
  return null;
 }
 const snap=(await db.collection('publicAvailabilityCatalogs').doc(url.searchParams.get('catalogo')).get()).data();
 if(!snap?.published||!Number.isFinite(Date.parse(snap.expiresAt))||Date.parse(snap.expiresAt)<=now||!Array.isArray(snap.items))return null;
 if((snap.assetType==='cars')!==(session.serviceKey==='car'))return null;
 const items=snap.items.filter(i=>proposal.items?.some(x=>x.id===i.id)&&approved(settings,i.id));
 if(!items.length)return null;
 const matches=matchingAssets(items,n,session.data?.chosenOption?.id,true);
 const item=matches.length===1?matches[0]:null;
 if(!item){
  if(requested.every(k=>['photos','price','equipment'].includes(k)))return {reply:(requested.includes('price')&&/\bincluy/.test(n)&&!proposal.quotePending?(session.serviceKey==='car'?'El total de las opciones locales incluye lavado y aspirado.\n\n':'El total de las opciones incluye la limpieza.\n\n'):'')+'Puedes comparar las opciones y sus detalles en tu catálogo vigente:\n🔗 '+url.href+'\n\n¿Cuál te interesa? La disponibilidad se confirma antes de reservar.'};
  const listed=(matches.length?matches:items).filter(i=>safe(i.name)).slice(0,6);
  return {reply:'¿De cuál opción deseas conocer ese detalle?\n'+listed.map((i,j)=>(j+1)+'. '+safe(i.name)).join('\n'),service:session.serviceKey,closed:true,info:makeInfoContext(session.serviceKey,listed,requested,now,'list')};
 }
 const name=safe(item.name)||'Esta opción';const facts=[];
 for(const topic of requested){let fact='';
 switch(topic){
 case 'price':fact=proposal.quotePending||item.quotePending||/\b(?:viajar|viaje|recorrido)\b/.test(n)?'La tarifa del viaje requiere cotización según el recorrido.':typeof item.finalPrice==='number'&&Number.isFinite(item.finalPrice)&&item.finalPrice>=0?'El total publicado en tu propuesta es '+item.finalPrice.toFixed(2)+' '+(['EUR','USD','VES'].includes(snap.currency)?snap.currency:'')+'. Está sujeto a confirmación.':'';break;
 case 'photos':fact='Puedes ver las fotos comerciales en el catálogo.';break;
 case 'video':fact=item.videoUrl?'El video comercial está en la ficha del catálogo.':'Podemos consultar si hay un video disponible.';break;
 case 'location':fact=safe(item.location)?'Ubicación comercial: '+safe(item.location)+'.':'';break;
 case 'pool':case 'parking':if(item[topic]===true)fact='Cuenta con '+(topic==='pool'?'piscina':'estacionamiento')+'.';break;
 case 'capacity':if(Number.isInteger(item.capacity)&&item.capacity>0)fact='Capacidad para '+item.capacity+' personas.';break;
 case 'transmission':case 'fuel':fact=safe(item[topic==='fuel'?'fuelType':'transmission']);break;
 case 'checkIn':case 'checkOut':fact=safe(item[topic])?'Horario publicado: '+safe(item[topic])+'.':'';break;
 case 'equipment':fact='Puedes consultar las características publicadas en la ficha comercial.';break;
 case 'conditions':fact=m.conditions||'';break;
 }
 if(topic==='price'&&fact&&/\bincluy/.test(n)&&!proposal.quotePending&&!item.quotePending&&!/\b(?:viajar|viaje|recorrido)\b/.test(n))fact+=' El total incluye '+(session.serviceKey==='car'?'lavado y aspirado':'la limpieza')+'.';
 facts.push(fact||({pool:'Podemos verificar la piscina antes de reservar.',parking:'Podemos verificar el estacionamiento antes de reservar.',location:'Podemos verificar la ubicación antes de reservar.'}[topic]||'Podemos verificar ese detalle antes de reservar.'));
 }
 return {reply:name+'\n\n'+facts.join('\n')+'\n\n🔗 '+url.href,service:session.serviceKey,closed:true,info:makeInfoContext(session.serviceKey,[item],requested,now,'asset')};
}

const policyTopics=['requirements','guarantee','mileage','payment','delivery','pets','conditions'];
const serviceFrom=(n,explicit,session)=>{
 if(explicit==='both')return '';
 if(['car','lodging'].includes(explicit))return explicit;
 const car=/\b(?:vehiculos?|carros?|autos?|rent a car|rentacar|renta car|licencia|conductor|kilometraje|kilometros|kms?|transmision)\b/.test(n);
 const lodging=/\b(?:apartamentos?|aptos?|alojamientos?|hospedaje|airbnb|piscina|check.in|check.out|huespedes)\b/.test(n);
 if(car&&lodging)return '';
 return car?'car':lodging?'lodging':['car','lodging'].includes(session.serviceKey)?session.serviceKey:'';
};
const promptFor=service=>service==='car'?'Para consultar disponibilidad, indícame la fecha y hora de recepción y devolución.':'Para consultar disponibilidad, indícame las fechas de entrada y salida y cuántas personas se hospedarán.';
const policyPattern={
 requirements:/\b(?:requisitos|licencia|conductor|edad minima|tener \d+ anos|presentar cedula)\b/,
 guarantee:/\b(?:garantia|deposito|reembolsable)\b/,
 mileage:/\b(?:kilometraje|kilometros?|kms?|km)\b/,
 payment:/\b(?:formas? de pago|metodos? de pago|pagar|abono|zelle|transferencia)\b/,
 delivery:/\b(?:entrega|devolucion|domicilio|aeropuerto|recogida)\b/,
 pets:/\b(?:mascotas|perros?|gatos?)\b/
};
function relevantConditions(text,requested){
 if(requested.includes('conditions'))return text;
 const lines=text.split('\n'),selected=new Set();
 for(const k of requested){
  const re=policyPattern[k];if(!re)continue;
  for(let i=0;i<lines.length;i++){
   const line=lines[i];if(!re.test(norm(line)))continue;
   selected.add(i);
   // Published heading with a following bullet list: include the complete section.
   if(!/^\s*[•*-]/.test(line)&&(k!=='mileage')){
    for(let j=i+1;j<lines.length&&lines[j].trim()&&/^\s*[•*-]/.test(lines[j]);j++)selected.add(j);
   }
  }
 }
 return [...selected].sort((a,b)=>a-b).map(i=>lines[i]).join('\n');
}
const configuredText=v=>typeof v==='string'&&!/\b(?:password|contrasena|clave wifi|codigo de seguridad|caja de seguridad|token)\b/.test(norm(v))?v.trim().slice(0,3500):'';
// Explicit business rules confirmed by Alohandote on 2026-12-07.
const CLOSED_FACT_TTL=30*60000;
function closedBusinessAnswer(n,requested,session,explicitService,now){
 if(explicitService==='both'||operational.test(n)||/\b(?:disponibilidad|disponibles?|cotizar|cotizacion|reservar|reserva|viajar|viaje|traslado al aeropuerto|traslado desde el aeropuerto)\b/.test(n))return null;
 const ref=session.commercialFactSubject;
 const recent=ref?.asset==='vistamar'&&Number.isFinite(ref.at)&&ref.at<=now&&now-ref.at<CLOSED_FACT_TTL;
 const namedVista=/\bvistamar\b/.test(n);
 const otherSubject=/\b(?:otro|otra|otros|otras|arabella|girasol|villamar|saipa|dongfeng|chery|vehiculos?|carros?|autos?)\b/.test(n);
 const vista=namedVista||recent&&!otherSubject&&/^(?:y\s+|me gustaria saber\s+|quisiera saber\s+|quiero saber\s+|del apto\s+|del apartamento\s+|tiene\b|si tiene\b|piscina\b|wifi\b|estacionamiento\b|planta\b|cuenta con\b)/.test(n.replace(/^[¿¡]+/,''));
 const clarification=namedVista&&recent&&!requested.length&&/\b(?:te pregunte|te consulte|me referia|del apto|del apartamento)\b/.test(n);
 const keys=clarification&&['pool','parking','wifi','generator'].includes(ref.topic)?[ref.topic]:requested;
 if(!keys.length)return null;
 const result=(reply,service,subject=null)=>({reply,service,initialize:!['car','lodging'].includes(session.serviceKey),closed:true,subject});
 const labels={parking:'Estacionamiento: Sí.',wifi:'Wifi: Sí.',pool:'Piscina: No.'};
 if(vista&&keys.every(k=>Object.hasOwn(labels,k)||k==='generator')){
  const facts=['parking','wifi','pool'].filter(k=>keys.includes(k)).map(k=>labels[k]);
  if(keys.includes('generator'))facts.push('No tiene planta eléctrica. Ninguno de nuestros alojamientos tiene.');
  return result(facts.join('\n'),'lodging',{asset:'vistamar',topic:keys.length===1?keys[0]:'',at:now});
 }
 const service=serviceFrom(n,explicitService,{})||(/\b(?:saipa|quick|dongfeng|a60|s30|chery|arauca)\b/.test(n)?'car':session.serviceKey);
 if(service==='lodging'&&keys.every(k=>k==='generator'))return result('No tiene planta eléctrica. Ninguno de nuestros alojamientos tiene.','lodging');
 if(service==='car'&&keys.every(k=>k==='ac'))return result('Sí, todos nuestros vehículos tienen aire acondicionado.','car');
 if(service==='car'&&keys.includes('delivery')&&keys.every(k=>['delivery','price'].includes(k))&&/\baeropuerto\b/.test(n)&&!/\b(?:combustible|gasolina|retrasos?|devolucion|devolver|recogida|recoger)\b/.test(n))return result('Sí, nuestras tarifas para deliverys van desde 10$ a 20$ por traslado.','car');
 return null;
}
export async function commercialAnswer(db,{session,event,content,settings,carSettings,lodgingSettings,explicitService,ai,now}){
 if(content?.schema!==3||!['text','button','interactive'].includes(event.type||'text')||(session.mode==='human'&&!selectionFollowup(session,now)))return null;
 let n=norm(event.text),literal=topicOf(event.text,null);
 const context=infoContext(session,now);
 const reference=infoReference(event.text,context);
 let forcedId='',forcedTopics=null;
 // References apply only to informational lists, never to booking alternatives.
 if(reference&&session.mode==='bot'&&!operational.test(n)&&(!explicitService||explicitService===context.service)){
  const policy=context.service==='car'?carSettings:lodgingSettings;
  const directory=await readApprovedDirectory(db,context.service,policy||settings);
  const candidates=context.ids.map(id=>directory.find(x=>x.id===id)).filter(Boolean);
  const refResult=(reply,info=null)=>({reply,service:context.service,closed:true,info,infoReference:true});
  if(['pick','any','booking'].includes(reference.kind)){
   if(!candidates.length)return refResult('Las opciones anteriores ya no están publicadas. ¿Qué activo te interesa consultar?');
   if(reference.kind!=='any'&&!reference.id)return refResult('Indícame un número del 1 al '+context.ids.length+'.',context);
   if(reference.kind==='any'){
    const details=context.topics.filter(k=>!policyTopics.includes(k)&&k!=='price');
    const lines=candidates.map(a=>a.name+(details.length?': '+assetFacts(a,details,context.service,n).join(' '):''));
    return refResult(lines.join('\n\n'),context);
   }
   const item=candidates.find(a=>a.id===reference.id);
   if(!item)return refResult('Esa opción ya no está publicada. Indícame otra opción.');
   if(reference.kind==='booking')return {...refResult('Perfecto, consultemos la disponibilidad de '+item.name+'.\n\n'+promptFor(context.service)),booking:{id:item.id,service:context.service}};
   forcedId=item.id;forcedTopics=context.topics;explicitService=context.service;n=norm(item.name);
  }else if(reference.kind==='follow'&&literal.length&&!/\b(?:disponibles?|disponibilidad|reservar|cotizar|cotizacion)\b/.test(n)){
   // Never override an explicitly named different asset.
   const other=await readApprovedDirectory(db,context.service==='car'?'lodging':'car',context.service==='car'?lodgingSettings:carSettings);
   const named=matchingAssets([...directory,...other],n);
   if(!named.length&&candidates.length===1&&!/\b(?:otro|otra|otros|otras|en cambio)\b/.test(n)&&!/^¿?y\s+(?:el|la|los|las)\s+/.test(n)){forcedId=candidates[0].id;forcedTopics=literal;explicitService=context.service;n=norm(candidates[0].name)+' '+n;}
  }
 }

 const fixed=closedBusinessAnswer(n,forcedTopics||literal,session,explicitService,now);
 if(fixed&&(session.mode!=='human'||fixed.service===session.serviceKey))return {...fixed,infoReference:!!forcedId,info:forcedId?makeInfoContext(fixed.service,[{id:forcedId}],forcedTopics||literal,now):null};
 const ranking=/^(?:y )?(?:cual (?:es )?(?:la|el) (?:mas barato|mas barata|mas economico|mas economica)|(?:la|el) mas (?:barato|barata|economico|economica)|que opcion es mas (?:barata|economica))[?!. ]*$/.test(n.replace(/^[¿¡]+/,''));
 if(ranking&&session.mode==='bot'){
  const p=session.data?.availabilityProposal,service=session.serviceKey,policy=service==='car'?carSettings:lodgingSettings;
  const url=validLink(p?.url,policy?.origin);
  if(url&&p.status==='sent-options'&&Number(p.expiresAt)>now&&!p.quotePending&&!session.data?.travelRequest){
   const snapshot=(await db.collection('publicAvailabilityCatalogs').doc(url.searchParams.get('catalogo')).get()).data();
   if(snapshot?.published&&Date.parse(snapshot.expiresAt)>now&&(snapshot.assetType==='cars')===(service==='car')&&['EUR','USD','VES'].includes(snapshot.currency)){
    const eligible=(snapshot.items||[]).filter(i=>approved(policy,i.id)&&p.items?.some(x=>x.id===i.id));
    const rows=eligible.filter(i=>!i.quotePending&&typeof i.finalPrice==='number'&&Number.isFinite(i.finalPrice)&&i.finalPrice>=0&&safe(i.name)).sort((a,b)=>a.finalPrice-b.finalPrice);
    if(rows.length&&rows.length===eligible.length){const first=rows[0],ties=rows.filter(x=>x.finalPrice===first.finalPrice);return {reply:(ties.length===1?'La opción más económica de tu catálogo es ':'Las opciones más económicas de tu catálogo son ')+ties.map(x=>safe(x.name)).join(' / ')+': '+first.finalPrice.toFixed(2)+' '+snapshot.currency+' en total.\n\n🔗 '+url.href+'\n\nDisponibilidad sujeta a confirmación.',service,closed:true,info:makeInfoContext(service,ties,['price'],now)};}
   }
  }
 }
 const requested=forcedTopics||topicOf(event.text,ai);
 if(!requested.length)return null;
 let service=serviceFrom(n,explicitService,{}),prefetched=null;
 // A named asset can resolve a commercial question independently of the active booking.
 if(!service&&explicitService!=='both'&&requested.some(k=>!policyTopics.includes(k))){
  const directories=await Promise.all([readApprovedDirectory(db,'car',carSettings),readApprovedDirectory(db,'lodging',lodgingSettings)]);
  const matches=directories.map(d=>matchingAssets(d,n));
  if(matches[0].length&&!matches[1].length){service='car';prefetched=directories[0];}
  if(matches[1].length&&!matches[0].length){service='lodging';prefetched=directories[1];}
  if(matches[0].length&&matches[1].length)return {reply:'¿Te refieres a un vehículo o a un alojamiento?'};
 }
 if(!service&&explicitService!=='both')service=serviceFrom(n,explicitService,session);
 if(!service)return {reply:'¿Tu consulta es sobre alojamientos o Renta Car?'};
 if(session.mode==='human'&&service!==session.serviceKey)return null;
 const policy=service==='car'?(carSettings||settings):(lodgingSettings||settings);
 const m=content.modules?.[service];if(!m)return null;
 const same=service===session.serviceKey,initial=!['car','lodging'].includes(session.serviceKey);
 const proposal=same?session.data?.availabilityProposal:null;
 const url=validLink(proposal?.url,policy?.origin);
 let hasCatalog=!!url&&proposal?.status==='sent-options'&&Number(proposal.expiresAt)>now;
 const finish=(reply,messages=[])=>{
  const extra='';
  const full=[reply,extra].filter(Boolean).join('\n\n');
  return {reply:full,service,initialize:initial,closed:true,messages:messages.length?[...(reply?[{type:'text',text:reply}]:[]),...messages,...(extra?[{type:'text',text:extra}]:[])]:[]};
 };
 const faqs=(m.faqs||[]).filter(f=>f.aliases?.some(a=>alias(n,a)));
 if(faqs.some(f=>f.handoff))return null;
 if(faqs.length&&requested.length===1){const answers=[...new Set(faqs.map(f=>configuredText(f.answer)).filter(Boolean))],images=faqs.map(f=>f.image).filter(v=>typeof v==='string'&&/^https:\/\//.test(v)).slice(0,2).map(url=>({type:'image',url}));if(answers.length||images.length)return finish(answers.join('\n\n'),images);}
 const rules=requested.filter(k=>policyTopics.includes(k)),details=requested.filter(k=>!policyTopics.includes(k));
 const responses=[];
 if(rules.length){
  const conditions=relevantConditions(configuredText(m.conditions),rules);
  if(conditions)responses.push(conditions.replace(/^\s*[•*-]\s*/gm,''));
  else responses.push('Podemos verificar ese detalle con nuestro equipo antes de reservar.');
 }
 if(rules.includes('delivery')&&/\baeropuerto\b/.test(n)&&!/\baeropuerto\b/.test(norm(responses.join(' '))))responses.push('Podemos verificar la entrega en el aeropuerto según tu itinerario.');
 if(!details.length)return finish(responses.join('\n\n'));
 // Travel prices must retain the existing travel flow, rather than applying local rates.
 if(service==='car'&&details.includes('price')&&/\b(?:viaje|viajar|recorrido)\b/.test(n)&&!hasCatalog)return null;
 // A question about an authorized asset outside the last catalogue is informational only.
 if(hasCatalog&&details.length){
  prefetched=prefetched||await readApprovedDirectory(db,service,policy);
  const named=matchingAssets(prefetched,n);
  if(named.length&&named.some(a=>!proposal.items?.some(x=>x.id===a.id)))hasCatalog=false;
 }
 if(hasCatalog&&!forcedId&&details.every(k=>['price','photos'].includes(k))&&!/\b(?:comparar|comparacion|mejor equipamiento|mas equipado|mas equipada)\b/.test(n)&&details.every(k=>['photos','video','location','pool','parking','capacity','transmission','fuel','checkIn','checkOut','equipment','price'].includes(k))&&!rules.length){
  const legacy=await catalogueAnswer(db,{session,event,content,settings:policy,ai,now});if(legacy)return legacy;
 }
 // No catalog or a specific new feature: read only directly authorized active assets.
 // Never read guest guides, reservations, security details or document collections.
 if(hasCatalog){
  const snapshot=(await db.collection('publicAvailabilityCatalogs').doc(url.searchParams.get('catalogo')).get()).data();
  hasCatalog=!!snapshot?.published&&Number.isFinite(Date.parse(snapshot.expiresAt))&&Date.parse(snapshot.expiresAt)>now&&(snapshot.assetType==='cars')===(service==='car');
 }
 const directory=prefetched||await readApprovedDirectory(db,service,policy);
 if(forcedId&&!proposal?.items?.some(x=>x.id===forcedId))hasCatalog=false;
 const members=hasCatalog?directory.filter(a=>proposal.items?.some(x=>x.id===a.id)):directory;
 const selected=same&&hasCatalog?session.data?.chosenOption?.id:'';
 const matches=forcedId?members.filter(a=>a.id===forcedId):matchingAssets(members,n,selected,hasCatalog);
 if(details.includes('equipment')&&/\b(?:comparar|comparacion|mejor equipamiento|mas equipado|mas equipada)\b/.test(n)&&members.length>1){
  const compared=(matches.length>1?matches:members).slice(0,4);
  const compare=compared.map(a=>a.name+': '+(a.features.map(f=>f.label).join(', ')||'consultar equipamiento con nuestro equipo')).join('\n');
  return {...finish([...responses,'Estas son las características de las opciones:',compare,'Consulta la disponibilidad para tus fechas.'].join('\n\n')),info:makeInfoContext(service,compared,details,now,'list')};
 }
 if(matches.length!==1){
  if(details.every(k=>k==='price')&&!hasCatalog)return finish([...responses,'El precio depende de las fechas y de la opción que elijas.'+' '+promptFor(service)].join('\n\n'));
  const listed=(matches.length?matches:members).slice(0,6);
  const names=listed.map((a,i)=>(i+1)+'. '+a.name).join('\n');
  return {...finish([...responses,names?'¿De cuál opción quieres conocer ese detalle?\n'+names:'Podemos verificar ese detalle con nuestro equipo.'].join('\n\n')),info:makeInfoContext(service,listed,details,now,'list')};
 }
 const item=matches[0];
 const facts=assetFacts(item,details.filter(k=>k!=='price'||!hasCatalog),service,n+(same&&session.data?.travelRequest?' viaje':''));
 if(hasCatalog&&details.includes('price')){
  const row=proposal.items?.find(x=>x.id===item.id);
  if(proposal.quotePending||row?.quotePending)facts.push('La tarifa del viaje requiere cotización según el recorrido.');
  else if(typeof row?.finalPrice==='number'&&Number.isFinite(row.finalPrice)&&['EUR','USD','VES'].includes(proposal.currency))facts.push('Total de la propuesta vigente: '+row.finalPrice.toFixed(2)+' '+proposal.currency+', sujeto a confirmación.');
 }
 const messages=details.includes('photos')&&item.photo?[{type:'image',url:item.photo}]:[];
 const body=[...responses,item.name,facts.join('\n'),hasCatalog?'🔗 '+url.href:''].filter(Boolean).join('\n\n');
 return {...finish(body,messages),info:makeInfoContext(service,[item],details,now,'asset'),infoReference:!!forcedId};
}
