// Commercial facts come only from the published, unexpired catalogue or approved FAQs.
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const safe=v=>typeof v==='string'&&!/\b(?:clave|contrase[nñ]a|password|pin|codigo|caja de seguridad|token)\b/i.test(norm(v))?v.trim().slice(0,400):'';
const topics={
 photos:/\b(?:fotos?|imagenes?|fotografias?)\b/,video:/\b(?:videos?|tour|recorrido virtual)\b/,
 location:/\b(?:ubicacion|ubicado|ubicada|direccion|donde queda|donde esta|mapa|sector)\b/,
 pool:/\b(?:piscina|pileta)\b/,parking:/\b(?:estacionamiento|parking|puesto de estacionamiento|garaje)\b/,
 capacity:/\b(?:capacidad|cuantas personas|cuantas plazas|cuantos pasajeros|cuantos caben|cuantas personas caben)\b/,
 transmission:/\b(?:automatico|automatica|sincronico|sincronica|transmision|manual)\b/,
 fuel:/\b(?:combustible|gasolina|diesel)\b/,checkIn:/\b(?:check.in|hora de entrada|hora de ingreso)\b/,
 checkOut:/\b(?:check.out|hora de salida)\b/,equipment:/\b(?:equipamiento|equipado|equipada|amenidades|caracteristicas|wifi|internet|aire acondicionado|agua caliente|lavadora|cocina)\b/,
 price:/\b(?:precio|precios|tarifa|tarifas|cuanto cuesta|cuanto sale|costo|total)\b/,
 conditions:/\b(?:condiciones|requisitos|garantia|kilometraje|deposito|forma de pago|metodos de pago|mascotas)\b/
};
export const operational=/\b(?:mi reserva|mi contrato|ya pague|ya reserve|cancelar|reembolso|reclamo|accidente|emergencia|asesor|humano|comprobante|clave|codigo|contrasena|caja de seguridad)\b/;
const question=/[¿?]|^(?:y\s+)?(?:tiene[n]?|hay|es|son|cuanto|cuanta|cuantos|cuantas|cual|cuales|donde|como|a que hora|que|me (?:envias|mandas|puedes|podrias)|puedo|pueden|aceptan|envia|mandame|pasame|muestrame|fotos|video|ubicacion|precio|condiciones|requisitos|garantia)\b/;
function topicOf(text,ai){
 const n=norm(text);if(ai&&[ai.startDate,ai.endDate,ai.deliveryTime,ai.returnTime,ai.guests,ai.passengers].some(v=>v!=null))return '';if(!question.test(n)||operational.test(n)||/\b(?:me interesa|elijo|quiero reservar|solicito cotizacion|otras fechas|cambiar|mejor|presupuesto|mas barato|mas economico|necesito|busco|quisiera|quiero|del \d|desde el|para el \d)\b/.test(n))return '';
 return Object.keys(topics).find(k=>topics[k].test(n))||(ai?.intent==='question'&&Object.hasOwn(topics,ai.topic)?ai.topic:'');
}
const validLink=(url,origin)=>{try{const u=new URL(url);return u.protocol==='https:'&&u.origin===new URL(origin).origin&&/^[a-f0-9]{36}$/.test(u.searchParams.get('catalogo')||'')?u:null;}catch{return null;}};
const approved=(settings,id)=>settings?.mode==='auto'&&settings.approved?.some(x=>x.id===id);
const alias=(n,a)=>{const x=norm(a);return x.length>=3&&(' '+n.replace(/[^\p{L}\p{N}]+/gu,' ')+' ').includes(' '+x.replace(/[^\p{L}\p{N}]+/gu,' ')+' ');};
export async function commercialAnswer(db,{session,event,content,settings,ai,now}){
 if(content?.schema!==3||session.mode==='human'||!['car','lodging'].includes(session.serviceKey)||!['text','button','interactive'].includes(event.type||'text'))return null;
 const n=norm(event.text),topic=topicOf(event.text,ai);if(!topic)return null;
 const m=content.modules?.[session.serviceKey];if(!m)return null;
 const faq=m.faqs?.find(f=>f.aliases?.some(a=>alias(n,a)));
 if(faq?.handoff)return null;
 if(faq?.answer||faq?.image)return {reply:faq.answer||'',messages:[...(faq.answer?[{type:'text',text:faq.answer}]:[]),...(faq.image?[{type:'image',url:faq.image}]:[])]};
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
 const matches=items.filter(i=>alias(n,i.name)||alias(n,i.model));
 const item=matches.length===1?matches[0]:matches.length===0&&items.length===1?items[0]:null;
 if(!item){
  if(topic==='photos'||topic==='price'||topic==='equipment')return {reply:'Puedes comparar las opciones y sus detalles en tu catálogo vigente:\n🔗 '+url.href+'\n\n¿Cuál te interesa? La disponibilidad se confirma antes de reservar.'};
  return {reply:'¿De cuál opción deseas conocer ese detalle?\n'+items.map(i=>'• '+safe(i.name)).filter(x=>x!=='• ').join('\n')};
 }
 const name=safe(item.name)||'Esta opción';let fact='';
 switch(topic){
 case 'price':fact=proposal.quotePending||item.quotePending?'La tarifa del viaje requiere cotización según el recorrido.':typeof item.finalPrice==='number'&&Number.isFinite(item.finalPrice)&&item.finalPrice>=0?'El total publicado en tu propuesta es '+item.finalPrice.toFixed(2)+' '+(['EUR','USD','VES'].includes(snap.currency)?snap.currency:'')+'. Está sujeto a confirmación.':'';break;
 case 'photos':fact='Puedes ver las fotos comerciales en el catálogo.';break;
 case 'video':fact='Puedes revisar si hay un video comercial en la ficha del catálogo.';break;
 case 'location':fact=safe(item.location)?'Ubicación comercial: '+safe(item.location)+'.':'';break;
 case 'pool':case 'parking':if(item[topic]===true)fact='La ficha comercial indica que cuenta con '+(topic==='pool'?'piscina':'estacionamiento')+'.';break;
 case 'capacity':if(Number.isInteger(item.capacity)&&item.capacity>0)fact='La ficha comercial indica capacidad para '+item.capacity+' personas.';break;
 case 'transmission':case 'fuel':fact=safe(item[topic==='fuel'?'fuelType':'transmission']);break;
 case 'checkIn':case 'checkOut':fact=safe(item[topic])?'Horario publicado: '+safe(item[topic])+'.':'';break;
 case 'equipment':fact='Puedes consultar las características publicadas en la ficha comercial.';break;
 }
 return {reply:name+'\n\n'+(fact||'No tengo ese detalle confirmado en la ficha comercial. Nuestro equipo podrá verificarlo.')+'\n\n🔗 '+url.href+'\n\n¿Quieres consultar otra opción o continuar con esta?'};
}
