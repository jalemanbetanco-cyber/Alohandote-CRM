// Opt 7: explicit selection only. No availability calculation, payment or reservation writes.
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const safe=v=>String(v||'').replace(/[\r\n]/g,' ').trim().slice(0,160);
const TTL=30*60000;
const change=/\b(?:hoy|manana|fechas|mismo dia|otro dia|horario|horas?|del \d+|desde|hasta|a las|otro|otra|cambiar|cambio|ahora|viaje|viajar|personas|huespedes|pasajeros|presupuesto|no quiero|no me interesa|no necesito|no reserve|no reservar|cancelar|reclamo|accidente|emergencia|mi reserva|mi contrato|comprobante|ya pague|ya reserve|humano|asesor|olvida)\b/;
const intent=/^(?:me interesa|me gusta|me quedo con|elijo|quiero reservar|quisiera reservar|deseo reservar|quiero cotizar|quiero alquilar|solicito cotizacion|reserva(?:me)?|cotiza(?:me)?)\b/;
const book=/^(?:quiero reservar|quiero cotizar|solicito cotizacion|reservame|cotizame|reserva|cotiza)\b/;
const lodgingDeposit='Para reservar, se requiere un abono equivalente a una noche.';
const carDeposit='Para reservar, se requiere un abono equivalente a un día de alquiler.';
const carDocuments=carDeposit+' Antes de avanzar, envíanos una foto legible de tu cédula de identidad y de tu licencia de conducir vigente.';
const ambiguousCancel=/^(?:(?:cual|como) es el procedimiento para|como (?:hago|hacemos|puedo) para|como puedo) cancelar(?: por favor)?$/;
const cancelBooking=/^(?:quiero |necesito |deseo |puedo |como (?:puedo |hago para |hacemos para )?)?(?:cancelar|anular) (?:mi |la |una )reserva(?: .+)?$/;
const procedure=/^(?:(?:(?:cual|como) es el (?:procedimiento|proceso) para|como (?:hago|hacemos|puedo|podemos) para|como (?:puedo|podemos)|como se|como|con cuanto se|con cuanto puedo|con cuanto|cuanto (?:se paga|hay que pagar|tengo que pagar|debo pagar)) (?:reservar|reserva|pagar para reservar)|pagar para reservar)(?: (?:un |una |el |la )?(?:alojamiento|hospedaje|apartamento|vehiculo|carro|auto|renta car))?(?: por favor)?$/;
const directBooking=/^(?:quiero reservar|quisiera reservar|deseo reservar|reservame)(?: (?:este|esta|ese|esa)(?: (?:opcion|vehiculo|carro|apartamento|alojamiento))?)?(?: por favor)?$/;
const namedBooking=/^(?:quiero reservar|quisiera reservar|deseo reservar|reservame)\b/;
const textEvent=e=>['text','button','interactive'].includes(e?.type||'text');

export function bookingIntent(event,session={},now=Date.now()){
 if(!textEvent(event))return '';
 const n=norm(event.text);
 const recentlyAsked=ambiguousCancel.test(norm(session.lastMessage))&&
  Number.isFinite(session.lastInboundAt)&&now>=session.lastInboundAt&&now-session.lastInboundAt<TTL;
 if(cancelBooking.test(n)||/^(?:como cancelo|como anulo) (?:mi|la) reserva\b/.test(n)||recentlyAsked&&/^(?:anular|anular mi reserva|cancelar mi reserva)$/.test(n))return 'cancel';
 if(ambiguousCancel.test(n))return 'clarify-cancel';
 if(procedure.test(n)||/^(?:cual es|cuanto es|de cuanto es) el abono(?: para reservar)?$/.test(n)||recentlyAsked&&/^(?:pagar|como pagar|pagar el abono)$/.test(n))return 'procedure';
 if(directBooking.test(n))return 'select';
 return '';
}

export function bookingInformation(intent,service){
 if(intent==='clarify-cancel')return '¿Te refieres a cómo pagar para reservar o a anular una reserva existente?';
 if(intent!=='procedure'&&intent!=='select')return '';
 if(!['car','lodging'].includes(service))return '¿Quieres reservar un alojamiento o un vehículo?';
 const deposit=service==='car'?carDeposit:lodgingDeposit;
 return deposit+' Si ya tienes una opción en mente, dime cuál es o comparte el nombre que aparece en el catálogo.';
}

export function bookingCatalogMessage(service,url) {
 const text=service==='car'
  ? 'Para reservar, selecciona el vehículo que prefieras en el catálogo. El abono equivale a *un día de alquiler*.'
  : 'Para reservar, selecciona la opción que prefieras en el catálogo. El abono equivale a *una noche de estadía*.';
 return text+'\n\n🔗 '+url;
}

export function reservationCatalogDecision(s,event,now){
 const p=catalog(s,now);
 if(!p||bookingIntent(event,s,now)!=='procedure')return null;
 return bookingCatalogMessage(s.serviceKey,p.url);
}

const dateLabel=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value.split('-').reverse().join('/'):'';

export function isCatalogButtonMessage(event){
 return textEvent(event)&&/^hola,\s*me interesa\b/i.test(String(event.text||'').trim())&&
  /(?:precio final de la propuesta:|solicito cotizaci[oó]n de viaje\.)/i.test(event.text);
}

export function catalogButtonSelection(s,event,now){
 if(!isCatalogButtonMessage(event))return null;
 const p=catalog(s,now);
 if(!p)return null;
 const match=String(event.text||'').trim().match(/^Hola,\s*me interesa (.{1,160}) del (\d{2}\/\d{2}\/\d{4})(?: (\d{2}:\d{2}))? al (\d{2}\/\d{2}\/\d{4})(?: (\d{2}:\d{2}))?(?: para (\d+) huésped\(es\)|, (\d+) día\(s\))\.\s*Precio final de la propuesta: [^\r\n]{1,50}$/iu);
 if(!match&&p.quotePending&&s.serviceKey==='car'){
  const travel=String(event.text||'').trim().match(/^Hola,\s*me interesa (.{1,160}) para viajar a (.{1,100}), del (\d{2}\/\d{2}\/\d{4}) (\d{2}:\d{2}) al (\d{2}\/\d{2}\/\d{4}) (\d{2}:\d{2}), (\d+) día\(s\)\.\s*Solicito cotización de viaje\.$/iu);
  if(!travel)return null;
  const [,title,destination,start,delivery,end,returnTime,days]=travel;
  const q=p.query||{};
  if(norm(destination)!==norm(p.travelDestination||q.travelDestination)||start!==dateLabel(q.startDate)||
     end!==dateLabel(q.endDate)||delivery!==q.deliveryTime||returnTime!==q.returnTime||Number(days)!==Number(q.days??q.rentalDays))return null;
  const exact=p.items.filter(item=>norm(item.name)===norm(title));
  return exact.length===1?{kind:'booking-summary',item:exact[0]}:null;
 }
 if(!match)return null;
 const [,title,start,delivery,end,returnTime,people,days]=match;
 const q=p.query||{};
 if(start!==dateLabel(q.startDate)||end!==dateLabel(q.endDate))return null;
 if(s.serviceKey==='car'){
  if(people||!delivery||!returnTime||delivery!==q.deliveryTime||returnTime!==q.returnTime||Number(days)!==Number(q.days??q.rentalDays))return null;
 }else if(!people||delivery||returnTime||Number(people)!==Number(q.people))return null;
 const exact=p.items.filter(item=>norm(item.name)===norm(title));
 return exact.length===1?{kind:'booking-summary',item:exact[0]}:null;
}

export function verifiedBookingAmounts(proposal,item,settings,service){
 if(!item||proposal?.quotePending||item.quotePending||!validPrice(item.finalPrice)||!['USD','EUR','VES'].includes(proposal.currency))return {total:null,deposit:null};
 const approved=settings?.approved?.find(x=>x.id===item.id);
 const q=proposal.query||{};
 const units=service==='car'?q.days??q.rentalDays:q.nights;
 const {rate,cleaning}=approved||{};
 const verified=validPrice(rate)&&rate>0&&validPrice(cleaning)&&Number.isInteger(units)&&units>0&&
   Math.round((rate*units+cleaning)*100)===Math.round(item.finalPrice*100);
 return {total:item.finalPrice,deposit:verified?rate:null};
}

export function bookingSummary(item,p,service,settings){
 const q=p.query||{},car=service==='car';
 const {total,deposit}=verifiedBookingAmounts(p,item,settings,service);
 const money=value=>value===null?'Por confirmar con el asesor':p.currency+' '+value.toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2});
 const date=(value,hour)=>[dateLabel(value),hour].filter(Boolean).join(' ')||'Por confirmar';
 return [
  '¡Perfecto! 😊 Estos son los detalles de tu solicitud:',
  '',
  '*Opción elegida* · '+safe(item.name),
  '*Fechas* · '+(car?'Retiro ':'Entrada ')+date(q.startDate,car?q.deliveryTime:'')+' / '+(car?'Devolución ':'Salida ')+date(q.endDate,car?q.returnTime:''),
  ...(!car&&q.people?['*Huéspedes* · '+q.people]:[]),
  '*Total* · '+money(total),
  '*Abono para reservar* · '+money(deposit),
  '',
  'Enseguida, un asesor te ayudará a completar tu reserva.',
 ].join('\n');
}

const validPrice=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const sameUrl=(a,b)=>{try{return new URL(a).href===new URL(b).href;}catch{return false;}};
function catalog(s,now){
 const p=s.data?.availabilityProposal,r=s.serviceCatalogs?.[s.serviceKey];
 if(s.mode!=='bot'||s.stage!=='options_sent'||!['car','lodging'].includes(s.serviceKey)||p?.status!=='sent-options'||!r||!sameUrl(r.url,p.url)||!Number.isFinite(p.expiresAt)||p.expiresAt<=now||r.expiresAt<=now||!Array.isArray(p.items)||!p.items.length)return null;
 return p;
}
function nameOf(raw){
 const n=String(raw||'').trim().replace(/^(?:a nombre de|mi nombre es|me llamo|soy)\s+/i,'').trim().replace(/[.!]+$/,'').trim();
 if(!/^[\p{L}][\p{L}'’.-]*(?: +[\p{L}][\p{L}'’.-]*){0,5}$/u.test(n)||n.length>100||/\b(?:hola|buenos|buenas|gracias|muchas|saludos|bendiciones|excelente|adelante|confirmo|dale|de acuerdo|pendiente|enviar|envialo|requisitos|cedula|licencia|transferencia|zelle|binance|usdt|reserva|anular|anulacion|confirmado|adelanto|correcta|disponible|disponibilidad|envia|enviame|manda|mandame|informacion|fotos|video|videos|ubicacion|requisitos|garantia|deposito|delivery|aeropuerto|estacionamiento|piscina|wifi|precio|cuanto|cuando|como|donde|quiero|necesito|puedo|pago|abono|opcion|vehiculo|apartamento|carro|alojamiento|automatico|manual|sincronico|saipa|quick|dongfeng|vistamar|si|no|ok|listo|perfecto|correcto|vale|elijo|interesa|gusta|reservar|reservame|cotizar|cotizame|tambien|del|diciembre|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre)\b/.test(norm(n)))return '';
 return n;
}
const transmission=v=>{
 const n=norm(v);return /\b(?:automatic[oa]s?|automatic|at|a t)\b/.test(n)?'automatic':/\b(?:sincronic[oa]s?|manual(?:es)?|mt|m t)\b/.test(n)?'manual':'';
};
function named(items,n,metadata=[]){
 const stripped=n.replace(intent,'').replace(/^(?:el|la|un|una)\s+/,'').replace(/\b(?:por favor|para reservar|para cotizar)\b/g,'').trim();
 if(!stripped)return [];
 const exact=items.filter(a=>norm(a.name)===stripped);
 if(exact.length)return exact;
 const desired=transmission(stripped);
 const words=stripped.split(' ').filter(w=>!['el','la','de','un','una','vehiculo','carro','apartamento','apto','opcion','automatico','automatica','automatic','at','sincronico','sincronica','manual','mt'].includes(w));
 if(!words.length)return [];
 return items.filter(a=>{
  const m=metadata.find(x=>x.id===a.id)||{};
  const tokens=norm([a.name,m.brand,m.model,m.color].filter(Boolean).join(' ')).split(' ');
  const type=transmission(m.transmission)||transmission(a.name)||transmission(m.verifiedTransmission);
  return words.every(w=>tokens.includes(w))&&(!desired||type===desired);
 });
}
// Enrich only from the exact published catalogue already delivered to this chat.
// Never fetch a URL from customer text. A failed metadata read leaves the normal flow intact.
export async function readSelectionMetadata(db,s,event,now,policy){
 const p=catalog(s,now);
 if(!p||!intent.test(norm(event.text))||policy?.mode!=='auto')return [];
 try{
  const url=new URL(p.url),token=url.searchParams.get('catalogo');
  if(url.protocol!=='https:'||url.origin!==new URL(policy.origin).origin||! /^[a-f0-9]{36}$/.test(token||''))return [];
  const snap=(await db.collection('publicAvailabilityCatalogs').doc(token).get()).data();
  if(!snap?.published||!Number.isFinite(Date.parse(snap.expiresAt))||Date.parse(snap.expiresAt)<=now||(snap.assetType==='cars')!==(s.serviceKey==='car')||!Array.isArray(snap.items))return [];
  return snap.items.filter(a=>p.items.some(i=>i.id===a.id)).map(a=>({id:a.id,brand:a.brand||'',model:a.model||'',color:a.color||'',transmission:a.transmission||''}));
 }catch{return [];}
}
export function conversionDecision(s,event,now,known,explicitService,metadata=[]){
 if(!['text','button','interactive'].includes(event.type||'text')||s.mode!=='bot'||s.lastError||explicitService&&explicitService!==s.serviceKey)return null;
 const raw=String(event.text||''),n=norm(raw),p=catalog(s,now),pending=s.data?.conversion;
 if(!p||!n||change.test(n)||/\b(?:no|sin)\b/.test(n)||/\d{1,2}[/-]\d{1,2}/.test(raw))return null;
 if(pending?.status==='awaiting-name'&&pending.url===p.url&&pending.service===s.serviceKey&&pending.cycle===(s.cycle||1)&&now>=pending.at&&now-pending.at<TTL){
  const item=p.items.find(a=>a.id===pending.id);
  const name=nameOf(raw);
  if(item&&name&&!intent.test(n)&&!/[¿?]/.test(raw)&&!named(p.items,n).length)return {kind:'validate',item,name};
 }
 const booking=bookingIntent(event,s,now);
 if(booking==='procedure')return null;
 const numberedPick=/^(?:la |el |opcion )?[1-6]$/.test(n)&&s.commercialInfoContext?.conversionList===true;
 if(!intent.test(n)&&!booking&&!numberedPick)return null;
 // Questions about a feature, conditions, or a different booking should retain their existing routes.
 if(/[¿?]/.test(raw)&&booking!=='procedure'&&! /\b(?:como (?:hago|puedo) para reservar|cuanto (?:tengo|debo|hay) que pagar para reservar)\b/.test(n))return null;
 const selectionText=n.replace(/\b(?:como (?:hago|puedo) para reservar|cuanto (?:tengo|debo|hay) que pagar para reservar).*$/,'').trim();
 const queryTransmission=s.serviceKey==='car'&&['automatic','manual'].includes(p.query?.transmission)?p.query.transmission:'';
 const enriched=p.items.map(a=>({...metadata.find(m=>m.id===a.id),id:a.id,verifiedTransmission:queryTransmission==='automatic'?'Automático':queryTransmission==='manual'?'Manual':''}));
 let rows=named(p.items,selectionText,enriched);
 const ord=n.match(/(?:^|opcion |la |el )([1-6]|primera|primero|segunda|segundo|tercera|tercero|cuarta|cuarto|quinta|quinto|sexta|sexto)$/);
 const c=s.commercialInfoContext;
 if(ord&&c?.kind==='list'&&c.source==='catalog'&&c.catalogUrl===p.url&&c.service===s.serviceKey&&now>=c.at&&now-c.at<TTL){
  const nums={primera:1,primero:1,segunda:2,segundo:2,tercera:3,tercero:3,cuarta:4,cuarto:4,quinta:5,quinto:5,sexta:6,sexto:6};
  rows=p.items.filter(a=>a.id===c.ids[(Number(ord[1])||nums[ord[1]])-1]);
 }
 if(!rows.length&&!transmission(selectionText)&&known?.catalogSelection?.url===p.url&&known.catalogSelection.service===s.serviceKey)rows=p.items.filter(a=>a.id===known.catalogSelection.id);
 if(!rows.length&&/^(?:quiero reservar|quiero cotizar|me interesa|me quedo con) (?:ese|esa|este|esta)(?: opcion| vehiculo| apartamento)?$/.test(n)&&c?.kind==='asset'&&c.catalogUrl===p.url&&c.service===s.serviceKey&&now>=c.at&&now-c.at<TTL)rows=p.items.filter(a=>a.id===c.ids[0]);
 const isBooking=booking==='procedure'||booking==='select'||namedBooking.test(n)||numberedPick&&c?.booking===true;
 if(!rows.length&&isBooking&&(booking==='procedure'||booking==='select')){
  const current=c?.kind==='asset'&&c.catalogUrl===p.url&&c.service===s.serviceKey&&now>=c.at&&now-c.at<TTL;
  if(current)rows=p.items.filter(a=>a.id===c.ids[0]);
  if(!rows.length&&p.items.length===1)rows=p.items;
 }
 if(rows.length===1)return {kind:s.serviceKey==='car'&&isBooking?'booking-documents':'name',item:rows[0]};
 if(isBooking&&(booking==='procedure'||booking==='select'))return {kind:'clarify',items:(rows.length?rows:p.items).slice(0,6),booking:true};
 if(rows.length>1||book.test(n)&&/^(?:quiero reservar|quiero cotizar|solicito cotizacion)$/.test(n))return {kind:'clarify',items:(rows.length?rows:p.items).slice(0,6),booking:isBooking};
 return null;
}
export function applyConversion(s,decision,now){
 const d={...s.data},p=d.availabilityProposal;
 if(decision.kind==='clarify')return {session:{...s,data:{...d,conversion:null}},reply:(decision.booking?(s.serviceKey==='car'?carDeposit:lodgingDeposit)+'\n\n':'')+(decision.unverified?'El modelo que solicitaste no aparece entre las opciones disponibles para esas fechas. Te comparto estas alternativas:':'¿Cuál de estas opciones prefieres?')+'\n'+decision.items.map((a,i)=>(i+1)+'. '+safe(a.name)).join('\n')+'\n\nIndícame el número de la opción que prefieres.',messages:[],handoff:false,info:{service:s.serviceKey,ids:decision.items.map(a=>a.id),topics:['price'],kind:'list',source:'catalog',conversionList:true,booking:decision.booking===true,catalogUrl:p.url,at:now}};
 const item=decision.item;
 if(decision.kind==='name'){
  d.conversion={status:'awaiting-name',service:s.serviceKey,cycle:s.cycle||1,id:item.id,url:p.url,at:now};
  return {session:{...s,data:d},reply:s.serviceKey==='lodging'?lodgingDeposit+' ¿A nombre de quién preparamos la cotización?':'Perfecto, '+safe(item.name)+'. ¿A nombre de quién preparamos la cotización?',messages:[],handoff:false};
 }
 if(decision.name)d.customerName=decision.name;
 d.aiNeedsConfirmation=false;
 d.conversion={status:'validating',service:s.serviceKey,cycle:s.cycle||1,id:item.id,url:p.url,at:now,...(decision.name?{name:decision.name}:{}),...(decision.kind==='booking-documents'?{documents:true}:{}),...(decision.kind==='booking-summary'?{summary:true}:{})};
 // Use the unchanged standard search; never narrow or widen a customer query here.
 return {session:{...s,data:d,stage:'availability_search'},reply:'',messages:[],handoff:false,availability:true};
}
export function finishConversion(before,resolved,now,settings){
 const c=before.data?.conversion,p=resolved.proposal;
 if(c?.status!=='validating'||c.service!==before.serviceKey||c.cycle!==(before.cycle||1))return null;
 const item=resolved.mode==='bot'&&p?.status==='sent-options'&&p.expiresAt>now&&Number.isFinite(p.checkedAt)&&p.checkedAt>=c.at?p.items?.find(a=>a.id===c.id):null;
 if(!item)return {record:{...c,status:resolved.mode==='human'?'review':'refresh-required',at:now},selected:null,reply:resolved.mode==='bot'?'La opción seleccionada no aparece en la búsqueda actual. Te comparto el resultado actualizado para esas fechas.':'',handoff:false};
 const price=!p.quotePending&&!item.quotePending&&validPrice(item.finalPrice)&&['USD','EUR','VES'].includes(p.currency)?item.finalPrice:null;
 const record={...c,status:'quote-ready',at:now,url:p.url,assetName:safe(item.name),price,currency:price===null?'':p.currency,query:p.query||{},checkedAt:p.checkedAt};
 if(c.summary===true){
  const {deposit}=verifiedBookingAmounts(p,item,settings,before.serviceKey);
  return {record:{...record,deposit},selected:item,handoff:true,reply:bookingSummary(item,p,before.serviceKey,settings)};
 }
 if(c.documents===true&&before.serviceKey==='car')return {record,selected:item,handoff:true,reply:carDocuments};
 if(before.serviceKey==='lodging')return {record,selected:item,handoff:true,reply:'¡Gracias, '+safe(c.name).replace(/[.!]+$/,'')+'! 😊 En breve, un asesor te enviará la cotización.'};
 return {record,selected:item,handoff:true,reply:'¡Gracias, '+safe(c.name).replace(/[.!]+$/,'')+'!\n\n✅ '+safe(item.name)+' está disponible para las fechas solicitadas.'+(price===null?'\nLa tarifa se definirá en la cotización.':'\n'+(before.serviceKey==='car'?'💶 *Total del alquiler:* ':'🏠 *Total del alojamiento:* ')+price.toLocaleString('es-ES',{minimumFractionDigits:0,maximumFractionDigits:2})+' '+(p.currency==='EUR'?'€':p.currency)+'.')+'\n\nNuestro equipo te ayudará a formalizar la reserva.'};
}
export function conversionLeadFields(data){
 const c=data?.conversion;
 return c?.status==='quote-ready'?{botConversion:c,botChosenOption:data.chosenOption||null,botNeedsHuman:true}:{};
}

// Explicit selection that fell through to normal search. Never change search filters here.
export function isSelectionFollowThrough(event,service,explicitService){
 const raw=String(event?.text||''),n=norm(raw);
 return ['car','lodging'].includes(service)&&(!explicitService||explicitService===service)&&['text','button','interactive'].includes(event?.type||'text')&&intent.test(n)&&!change.test(n)&&!/\b(?:no|sin|tambien|ademas|disponibilidad|disponibles?|opciones|cualquiera|para el|para la)\b/.test(n)&&!/[¿?]/.test(raw)&&!/\d{1,2}[/-]\d{1,2}/.test(raw);
}
export async function followThroughSelection(db,{session,event,resolved,reference,policy,now,explicitService}){
 if(!isSelectionFollowThrough(event,session.serviceKey,explicitService)||resolved.mode!=='bot'||resolved.stage!=='options_sent'||!reference)return null;
 const p=resolved.proposal;
 // Reference is provisional: engine commits it only after WhatsApp accepts the catalogue.
 const candidate={...session,mode:'bot',stage:'options_sent',lastError:'',data:{...session.data,conversion:null,availabilityProposal:p},commercialInfoContext:null,serviceCatalogs:{...session.serviceCatalogs,[session.serviceKey]:reference}};
 const metadata=await readSelectionMetadata(db,candidate,event,now,policy);
 const verified=session.serviceKey==='car'&&['automatic','manual'].includes(p.query?.transmission)?p.query.transmission:'';
 const enriched=p.items.map(a=>({...metadata.find(m=>m.id===a.id),id:a.id,verifiedTransmission:verified==='automatic'?'Automático':verified==='manual'?'Manual':''}));
 const decision=conversionDecision(candidate,event,now,null,explicitService,enriched);
 if(decision?.kind==='booking-documents'&&Number.isFinite(p.checkedAt)&&p.checkedAt<=now){
  // Reuse this search as the verification. The catalogue was just produced for
  // these dates, so an extra user turn or a second search is unnecessary.
  const next=applyConversion(candidate,decision,p.checkedAt);
  const closing=finishConversion(next.session,resolved,now);
  if(closing?.handoff)return {...next,closing};
 }
 if(decision?.kind==='name'||decision?.kind==='clarify')return applyConversion(candidate,decision,now);
 // A model absent or not identifiable is not a confirmed selection. Ask for the exact
 // option from the updated catalogue rather than claiming it is available.
 return applyConversion(candidate,{kind:'clarify',items:p.items.slice(0,6),unverified:true},now);
}

// Keep every ordinary catalogue send. Only change the customer-facing presentation
// when a fresh search has produced an explicit selection/clarification or validated a chosen unit.
export function composeConversionMessages(resolved,{postSelection,closing,reference}={}){
 const original=resolved.messages||[];
 if(closing?.handoff&&closing.reply&&reference){
  return {messages:[...original.filter(m=>!(m.type==='text'&&String(m.text||'').includes(reference.url))),{type:'text',text:closing.reply}],internalRevalidation:true};
 }
 if(postSelection?.reply&&reference){
  const index=original.findIndex(m=>m.type==='text'&&String(m.text||'').includes(reference.url));
  if(index>=0){
   const text=postSelection.reply+'\n\n🔗 Fotos, características y precios: '+reference.url;
   return {messages:original.map((m,i)=>i===index?{...m,text}:m),internalRevalidation:false};
  }
 }
 return {messages:closing?.reply?[{type:'text',text:closing.reply},...original]:postSelection?.reply?[...original,{type:'text',text:postSelection.reply}]:original,internalRevalidation:false};
}


// A visual label is evidence of a possible selection, never proof of availability.
// Only a clear customer caption and a unique catalogue match qualify.
export function visualSelectionDecision(s,event,result,now){
 if(event.type!=='image'||result?.status!=='image'||s.lastError||!result.label)return null;
 const caption=norm(event.text);
 if(caption&&!/^(?:quiero|me interesa|me gusta|elijo|me quedo con|quiero reservar|quiero cotizar|reservame|cotizame) (?:este|esta|ese|esa)(?: vehiculo| carro| apartamento| alojamiento| opcion)?(?: por favor)?$/.test(caption))return null;
 if(/[¿?]/.test(event.text||''))return null;
 const p=catalog(s,now);
 if(!p||result.kind!==(s.serviceKey==='car'?'vehicle':'lodging'))return null;
 const label=norm(result.label);
 // Vision may omit descriptors in a printed card title (e.g. '#5 - Sincrónico, Negro').
 // Match complete tokens only, and only permit omitted descriptive suffixes.
 // Never infer a different unit number, transmission, colour or accommodation.
 const suffix=/^(?:(?:automatico|automatica|sincronico|sincronica|manual|at|mt|negro|negra|blanco|blanca|plateado|plateada|gris|oscuro|oscura|claro|clara|dorado|dorada|azul|rojo|roja|verde|beige|plata|marron)(?: |$))+$/;
 const rows=p.items.filter(a=>{
  const name=norm(a.name);
  if(name===label)return true;
  if(s.serviceKey!=='car'||label.split(' ').length<2)return false;
  if(name.startsWith(label+' ')&&suffix.test(name.slice(label.length+1)))return true;
  // Remove only an explicit fleet number (#N) from the catalogue title if
  // vision supplied no fleet number. A supplied number is never discarded.
  if(/(?:^| )\d+(?: |$)/.test(label))return false;
  const withoutUnit=norm(String(a.name||'').replace(/#\s*\d+\b/g,' '));
  if(withoutUnit===name)return false;
  return withoutUnit===label||withoutUnit.startsWith(label+' ')&&suffix.test(withoutUnit.slice(label.length+1));
 });
 const booking=namedBooking.test(caption);
 if(rows.length===1)return {kind:'booking-summary',item:rows[0]};
 if(rows.length>1)return {kind:'clarify',items:rows.slice(0,6),booking};
 return null;
}
