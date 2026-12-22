import {parseNaturalRequest} from '../../src/modules/leadBot/naturalDates.mjs';
import {vehicleModelEnquiry} from '../../src/modules/leadBot/commercialPreferences.mjs';
import {parseLodgingDates,lodgingAvailabilityEnquiry,lodgingGuestCount} from '../../src/modules/leadBot/lodgingIntake.mjs';
// Operational routing, read-only CRM lookup. No reservation/payment mutations.
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const DAY=86400000, HUMAN_CONTEXT=7*DAY, ACK_WINDOW=15*60000;
const textType=e=>['text','button','interactive'].includes(e?.type||'text');
const greeting=/^(?:hola(?: jose)?(?: buenos dias| buenas tardes| buenas noches)?|buenas|buenos dias|buen dia|buenas tardes|buenas noches|saludos)[.!¡¿? 👋]*$/;
const thanks=/^(?:muchas gracias|gracias|chevere|ok|listo|perfecto|vale|entendido|👍|🙏)[.! ]*$/;
const payment=/\b(?:comprobante|transferencia|transferi|pague|pagado|abono|deposito|saldo|mismos datos|datos bancarios|cuenta bancaria|pago movil|zelle|binance|cancelar el restante|cancelar el saldo)\b/;
const urgent=/\b(?:accidente|emergencia|no puedo entrar|no abre|no arranca|me quede afuera|averia|urgente|auxilio|varado|robo)\b/;
const operations=/\b(?:ya (?:llegue|llegamos|estoy|estamos|por aca|por aqui|voy por)|estoy llegando|estamos llegando|llegaria|llegaremos|en camino|en vigilancia|autorizacion de ingreso|acceso|llaves?|check[ -]?in|check[ -]?out|entregar las llaves|mi reserva|mi contrato|mi alojamiento|mi vehiculo|el apartamento que reserve|la reserva|reclamo|reembolso|cambiar mi reserva|extender|prorrogar|renovar|alargar|otra noche|un dia mas|no funciona|limpieza del apartamento)\b/;
// A new sale requires an explicit search request, not just a service word or greeting.
const purchase=/\b(?:necesito|busco|quisiera|quiero|me gustaria|tienes|tienen|tendras|hay|consultar|cotizar|alquilar|rentar|reservar|disponibilidad|disponible)\b/;
const newSeparate=/\b(?:otra reserva|nueva reserva|nuevo alquiler|ademas|tambien|adicional|aparte|para otra persona|para un amigo|para un familiar|para otro viaje)\b/;
const changes=/\b(?:cambiar|cambio|extender|prorrogar|renovar|alargar|sustituir|reemplazar|otro dia|una noche mas|un dia mas)\b/;
const car=/\b(?:vehiculos?|carros?|autos?|renta car|rentacar|coche|alquiler de carro)\b/, lodging=/\b(?:apartamentos?|alojamientos?|aptos?|airbnb|hospedaje|hospedarme)\b/;
const dateOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const day=ms=>new Date(ms-4*3600000).toISOString().slice(0,10);
const normalizedPhone=v=>{const d=String(v||'').replace(/\D/g,'');if(/^04\d{9}$/.test(d))return '58'+d.slice(1);if(/^4\d{9}$/.test(d))return '58'+d;return /^\d{8,15}$/.test(d)?d:'';};
const activeStatuses=new Set(['reserved','reservado','reservada','reserva','confirmed','confirmada','confirmado','active','activo','activa']);
const pendingStatuses=new Set(['pending','pre-reserva','prereserva','pre reserva']);
const endedStatuses=new Set(['returned','devuelto','devuelta','completado','completada','finalizado','finalizada','cerrado','cerrada']);
export function reservationSignal(row,phone,service,now){
 if(!normalizedPhone(phone)||normalizedPhone(row?.phone)!==normalizedPhone(phone)||!dateOk(row.startDate)||!dateOk(row.endDate)||row.endDate<row.startDate)return null;
 if(!(service==='car'?row.vehicleId:row.accommodationId))return null;
 const status=norm(row.status),today=day(now),recent=day(now-2*DAY);
 if(row.endDate<recent)return null;
 if(endedStatuses.has(status))return row.endDate<=today?{service,state:'recent'}:null;
 if(pendingStatuses.has(status))return {service,state:'pending'};
 if(!activeStatuses.has(status))return null;
 return {service,state:row.startDate>today?'upcoming':row.endDate>=today?'active':'recent'};
}
const text=s=>norm(s).replace(/[¡¿]/g,'').replace(/[,;]+/g,' ').replace(/\s+/g,' ').trim();
export function outgoingServiceSignal(body,filename=''){
 const n=text(body),f=norm(filename);
 if(/\b(?:guia de acceso|guia digital|autorizacion de ingreso|recibo|reserva confirmada|check[ -]?in)\b/.test(n)||/^(?:recibo|guia)[ _-]/.test(f))return 'service_coordination';
 if(payment.test(n))return 'payment';
 if(/\b(?:cotizacion|presupuesto)\b/.test(n)||/^(?:cotizacion|presupuesto)[ _-]/.test(f))return 'quote';
 return '';
}
export function inboundServiceSignal(event){
 const n=text(event?.text);
 return urgent.test(n)?'urgent':payment.test(n)?'payment':operations.test(n)?'operations':!textType(event)?'attachment':'';
}
export function needsLifecycleLookup(s,event){
 const n=text(event?.text);
 return s.mode==='human'||!s.serviceKey||!!s.supportContext||!!s.lifecycleHint||greeting.test(n)||!!inboundServiceSignal(event);
}
export async function readLifecycle(db,phone,now){
 const key=normalizedPhone(phone);if(!key)return {signals:[],uncertain:true};
 const vals=[key,'+'+key];if(/^584\d{9}$/.test(key)){vals.push('0'+key.slice(2),key.slice(2));}
 let uncertain=false;
 const signals=[],lodgingRanges=[];
 function collect(docs,service){
  const matches=[];
  for(const doc of docs){
   const row=doc.data(),signal=reservationSignal(row,key,service,now);
   if(!signal)continue;
   matches.push(signal);
   if(service==='lodging'&&signal.state!=='recent')lodgingRanges.push({startDate:row.startDate,endDate:row.endDate});
  }
  return matches;
 }
 // Exact phone lookup first. A limited date-indexed scan also recognizes formatted
 // telephone values. Never match a name, document number, or phone suffix.
 await Promise.all([['reservations','car'],['lodgingReservations','lodging']].map(async ([collection,service])=>{
  try{
   const ref=db.collection(collection),direct=await ref.where('phone','in',vals).limit(100).get();
   if(direct.docs.length>=100)uncertain=true;
   const matches=collect(direct.docs,service);
   if(matches.length){signals.push(...matches);return;}
   const recent=await ref.where('endDate','>=',day(now-2*DAY)).limit(251).get();
   if(recent.docs.length>=251)uncertain=true;
   signals.push(...collect(recent.docs,service));
  }catch{uncertain=true;}
 }));
 return {signals:[...new Map(signals.map(s=>[s.service+':'+s.state,s])).values()],uncertain,lodgingRanges};
}
function datedVehicleEnquiry(event,now){
 if(!textType(event))return false;
 const n=text(event.text);
 if(!/^me interesa (?:(?:alquilar|rentar) )?(?:un |una )?(?:carro|auto|vehiculo|coche) (?:para |del |desde |el )/.test(n))return false;
 if(/\b(?:no|confirmo|descuento|rebaja|ya reserve|reprogramar|mi alquiler|mi carro|mi auto|mi vehiculo)\b/.test(n))return false;
 const {data,error}=parseNaturalRequest(event.text,{now:new Date(now)});
 return !error&&dateOk(data.startDate)&&dateOk(data.endDate)&&data.startDate>=day(now)&&data.endDate>=data.startDate;
}
export function standaloneLodgingRequest(event,now){
 if(!textType(event))return null;
 const n=text(event.text);
 const direct=/^(?:hola[.!\s]+)?(?:quiero|quisiera|necesito|busco|me gustaria)(?: (?:reservar|cotizar|alquilar))? (?:un |una )?(?:alojamiento|apartamento|apto|hospedaje)\b/.test(n);
 if(!(direct||lodgingAvailabilityEnquiry(n)&&!car.test(n))||
    /\b(?:no|extender|otra noche|quedarme|mi reserva)\b/.test(n)||inboundServiceSignal(event)||changes.test(n))return null;
 const parsed=parseLodgingDates(event.text,{now:new Date(now)});
 const {count}=lodgingGuestCount(event.text,{embedded:true});
 if(parsed.error||!parsed.data.startDate||!parsed.data.endDate||!Number.isInteger(count)||count<1)return null;
 return {startDate:parsed.data.startDate,endDate:parsed.data.endDate,people:count};
}

export function standaloneLodgingRoute(session,request,lookup){
 if(!request||session.lastError||session.humanPauseReason==='manual-lock'||
    session.supportContext?.reason==='urgent'&&['pending','human-attending'].includes(session.supportContext.status))return null;
 const records=lookup?.signals||[];
 const ranges=lookup?.lodgingRanges||[];
 const hasCurrent=records.some(x=>x.service==='lodging'&&x.state!=='recent');
 const overlaps=hasCurrent&&(!ranges.length||ranges.some(r=>r.startDate<request.endDate&&r.endDate>request.startDate));
 if(overlaps||lookup?.uncertain!==false){
  return {route:'support',reason:'lodging-booking-review',request,
   reply:'Recibí tu solicitud de alojamiento. Un asesor revisará las fechas y te ayudará a continuar.',
   reservationStates:records.map(r=>r.service+':'+r.state),uncertain:lookup?.uncertain!==false};
 }
 return {route:'commercial',reason:'standalone-lodging-request',service:'lodging'};
}

export function lifecycleDecision(s,event,lookup,now,explicitService=''){
 const n=text(event?.text),signal=inboundServiceSignal(event),records=lookup?.signals||[];
 if(s.mode==='human'&&s.lastError)return {route:'support',reason:'context',reply:'',reservationStates:records.map(r=>r.service+':'+r.state),uncertain:lookup?.uncertain===true};
 // Direct payment instructions must reach a human even during commercial intake.
 if(signal==='payment'&&/\b(?:pago movil|datos bancarios|cuenta bancaria|zelle|transferencia)\b/.test(n)&&/\b(?:envia(?:s|me|n|r|rme)?|manda(?:s|me|n|r|rme)?|pasa(?:s|me|n|r|rme)?|comparte(?:s|me|n)?|datos|numero|a donde|a quien)\b/.test(n))
   return {route:'support',reason:'payment',reply:'',reservationStates:records.map(r=>r.service+':'+r.state),uncertain:lookup?.uncertain===true};
 const hint=s.lifecycleHint,hasHint=hint?.at<=now&&now-hint.at<HUMAN_CONTEXT;
 const afterHuman=s.mode==='human'||Number(s.lastHumanAt||0)>0||Number(s.lastAgentAt||0)>0;
 const hasSupport=s.supportContext?.at<=now&&now-s.supportContext.at<HUMAN_CONTEXT;
 const protectedContext=records.length>0||hasHint||hasSupport||afterHuman;
 const requested=explicitService|| (car.test(n)&&!lodging.test(n)?'car':lodging.test(n)&&!car.test(n)?'lodging':'');
 const activeServices=new Set(records.filter(r=>r.state!=='recent').map(r=>r.service));
 const sameActive=activeServices.has(requested);
 const hasActive=activeServices.size>0;
 const datedCar=requested==='car'&&datedVehicleEnquiry(event,now);
 const urgentPending=s.supportContext?.reason==='urgent'&&['pending','human-attending'].includes(s.supportContext.status);
 const lodgingEnquiry=requested==='lodging'&&textType(event)&&lodgingAvailabilityEnquiry(n);
 if(lodgingEnquiry&&s.mode==='human'&&!s.lastError&&s.humanPauseReason!=='manual-lock'&&
    !urgentPending&&!signal&&!changes.test(n)&&!sameActive&&lookup?.uncertain===false){
  return {route:'commercial',reason:'lodging-availability-enquiry',service:'lodging'};
 }
 // A verified booking or a pending support case retains operational priority.
 const modelEnquiry=requested==='car'&&vehicleModelEnquiry(event);
 if(modelEnquiry&&!signal&&!s.lastError&&s.humanPauseReason!=='manual-lock'&&!urgentPending&&
    (!sameActive||newSeparate.test(n))&&lookup?.uncertain!==true&&
    (!hasHint||hint.kind==='quote')&&
    (!hasSupport||['greeting','context','acknowledgment'].includes(s.supportContext.reason)&&s.supportContext.status!=='human-attending')){
  return {route:'commercial',reason:'vehicle-model-availability',service:'car'};
 }
 const verifiedDatedQuote=datedCar&&!sameActive&&lookup?.uncertain===false&&hint?.kind==='quote'&&
  (!hasSupport||['context','acknowledgment','greeting'].includes(s.supportContext.reason));
 const newSale=!(urgentPending&&(datedCar||lodgingEnquiry))&&textType(event)&&['car','lodging','both'].includes(requested)&&(purchase.test(n)||datedCar)&&!signal&&!changes.test(n)&&!thanks.test(n)&&
   (!hasActive||newSeparate.test(n)||(!sameActive&&requested!=='both'))&&(!hasHint||verifiedDatedQuote||newSeparate.test(n)||(!hasActive&&(!hasSupport||lookup?.uncertain===false&&/\b(?:manana|fin de semana|del \d+|para el \d+|desde el \d+|nueva)\b/.test(n)))||(!sameActive&&requested!=='both'&&hasActive));
 const guestService=datedCar&&urgentPending?'':guestCommercialService(s,event,now);
 if((newSale||guestService&&(!activeServices.has(guestService)||newSeparate.test(n)))&&lookup?.uncertain!==true)
  return {route:'commercial',reason:'explicit-new-intent',service:guestService||requested};
 // During an active bot intake, ordinary media or generic acknowledgments retain the
 // established flow unless a verified reservation or human/operational context exists.
 if(!protectedContext&&s.mode==='bot'&&s.serviceKey&&signal!=='urgent'&&!/\b(?:ya pague|transferi|comprobante|mismos datos|ya llegue|ya llegamos|estoy llegando|no puedo entrar|mi reserva|mi contrato|autorizacion de ingreso)\b/.test(n))return null;
 if(!protectedContext&&!['urgent','payment','operations'].includes(signal))return null;
 if(!protectedContext&&signal==='operations'&&purchase.test(n)&&requested&&!/\b(?:mi reserva|mi contrato|ya llegue|estoy llegando|autorizacion de ingreso)\b/.test(n))return null;
 if(!protectedContext&&!signal)return null;
 if(!protectedContext&&signal==='attachment')return null;
 if(!protectedContext&&thanks.test(n))return null;
 // A newly started, explicit sale retains its normal questions and catalog selection,
 // even when a customer has another booking; operational messages still take priority.
 if(s.mode==='bot'&&s.lifecycleCommercial===true&&s.serviceKey&&!greeting.test(n)&&(!signal||signal==='attachment'||signal==='payment'&&!/\b(?:ya pague|transferi|comprobante|mismos datos|saldo|restante)\b/.test(n)))return null;
 if(!signal&&s.mode==='bot'&&!records.length&&!afterHuman&&!hasSupport&&!hasHint&&!greeting.test(n))return null;
 const reason=signal|| (greeting.test(n)?'greeting':thanks.test(n)?'acknowledgment':'context');
 const sameAck=s.supportContext?.ackAt>0&&now-s.supportContext.ackAt<ACK_WINDOW;
 const escalate=reason==='urgent'&&s.supportContext?.reason!=='urgent';
 const quiet=thanks.test(n)||sameAck&&!escalate;
 const reply=quiet?'':reason==='urgent'?'He recibido tu solicitud de asistencia urgente. Nuestro equipo debe revisarla lo antes posible.':reason==='attachment'?'Recibimos tu archivo. Nuestro equipo lo revisará.':reason==='greeting'?'Hola 👋 ¿Cómo podemos ayudarte?':'';
 return {route:'support',reason,reply,reservationStates:records.map(r=>r.service+':'+r.state),uncertain:lookup?.uncertain===true};
}
// Merge only a greeting followed by operational context in the same short burst.
export function canJoinSupport(first,second,s,now){
 if(!first||!second||first.state!=='queued'||second.state!=='queued'||first.type!=='text'||second.type!=='text'||first.phone!==second.phone||!Number.isFinite(first.at)||!Number.isFinite(second.at)||second.at<first.at||second.at-first.at>4000||now-first.at>30000)return false;
 return greeting.test(text(first.text))&&['operations','payment','urgent'].includes(inboundServiceSignal(second))&&String(first.text||'').length+String(second.text||'').length<=1200;
}
// Reactions are acknowledgements, never a new service request. A bare thank-you
// after a catalogue or handoff does not justify restarting sales.
export function passiveInbound(s,e){
 if(e?.type==='reaction')return true;
 return ['options_sent','human'].includes(s?.stage)&&textType(e)&&/^(?:gracias(?: jose)?|muchas gracias|mil gracias|gracias por la informacion|muy amable|👍|🙏)[.! ]*$/.test(text(e.text));
}

// A guide submission is self-reported stay context, not a verified booking or access authorization.
// Persist only the property and stay dates, never identity, plate, document or access secrets.
export function guideGuestContext(event,now){
 if(!textType(event))return null;
 const raw=String(event?.text||'');
 if(!/datos para autorizaci[oó]n de ingreso/i.test(raw))return null;
 const field=k=>raw.match(new RegExp('(?:^|\\n)\\s*'+k+'\\s*:\\s*([^\\r\\n]+)','i'))?.[1]?.trim()||'';
 const date=v=>{const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);return m&&dateOk(m[3]+'-'+m[2]+'-'+m[1])?m[3]+'-'+m[2]+'-'+m[1]:'';};
 const property=field('Alojamiento'),startDate=date(field('Desde')),endDate=date(field('Hasta'));
 if(!property||property.length>160||!/^[\p{L}\p{N} ,.#()/-]+$/u.test(property)||!startDate||!endDate||endDate<startDate||endDate<day(now))return null;
 return {property,startDate,endDate,source:'guide-self-reported',at:now};
}
export function activeGuestContext(s,now){
 const g=s?.guestContext;
 return g?.source==='guide-self-reported'&&dateOk(g.endDate)&&g.endDate>=day(now-2*DAY)?g:null;
}
// Explicit new vehicle enquiry from a lodging guest, not a request about the current stay.
export function guestCommercialService(s,event,now){
 const guest=activeGuestContext(s,now);
 if(!guest||!textType(event))return '';
 const n=text(event.text);
 if(lodging.test(n)&&!car.test(n)&&purchase.test(n)&&!inboundServiceSignal(event)&&!changes.test(n)&&
    !/\b(?:no (?:necesito|quiero|busco)|mi (?:apartamento|alojamiento)|problema|otra noche|quedarme)\b/.test(n)){
  const dates=parseLodgingDates(event.text,{now});
  if(!dates.error&&(newSeparate.test(n)||dates.data.startDate>=guest.endDate))return 'lodging';
 }
 if((!car.test(n)&&!vehicleModelEnquiry(event))||lodging.test(n)||!(purchase.test(n)||datedVehicleEnquiry(event,now)||vehicleModelEnquiry(event))||urgent.test(n)||payment.test(n)||operations.test(n)||changes.test(n)||/\b(?:no necesito|no quiero|no busco|no me interesa|ya no|no alquilar|no reservar|me falla|no funciona|mi carro|mi auto|mi vehiculo)\b/.test(n))return '';
 return 'car';
}
const guestTopics={
 kitchen:/\b(?:utensilios?|ollas?|sarten(?:es)?|cubiertos?|vajilla|platos?|cocinar|cocina)\b/,
 wifi:/\b(?:wifi|wi-fi|internet)\b/,ac:/\b(?:aire acondicionado|climatizacion)\b/,
 pool:/\b(?:piscina)\b/,parking:/\b(?:estacionamiento|puesto de estacionamiento)\b/,
 hotWater:/\b(?:agua caliente)\b/,washer:/\b(?:lavadora)\b/,dryer:/\b(?:secadora)\b/,
 coffeeMaker:/\b(?:cafetera)\b/,microwave:/\b(?:microondas)\b/,bedding:/\b(?:ropa de cama|sabanas)\b/,
 towels:/\b(?:toallas?)\b/,checkIn:/\b(?:check.in|hora de entrada|hora de ingreso|a que hora (?:puedo |podemos |se puede )?(?:ingresar|entrar|llegar)|desde que hora (?:puedo |podemos )?(?:ingresar|entrar))\b/,checkOut:/\b(?:check.out|hora de salida|a que hora (?:debo |debemos |puedo |podemos )?(?:salir|entregar|desocupar)|hasta que hora (?:puedo |podemos )?(?:salir|quedarme))\b/
};
export function guestAdvisorIntent(s,event,now){
 const g=activeGuestContext(s,now);if(!g||!textType(event))return null;
 const n=text(event.text);
 if(guestCommercialService(s,event,now))return null;
 const incident= /\b(?:no funciona|no enfria|no calienta|no enciende|no prende|no sirve|roto|danado|averia|fuga|problema con|no hay agua|no hay luz)\b/.test(n);
 if(incident&&!payment.test(n)){
  const category=guestTopics.ac.test(n)?'aire acondicionado':guestTopics.hotWater.test(n)?'agua caliente':guestTopics.wifi.test(n)?'wifi':'alojamiento';
  return {g,topics:[],followup:true,incident:category};
 }
 if(urgent.test(n)||payment.test(n)||/\b(?:no funciona|no hay|falta|roto|danado|averia|reclamo|cancelar|reembolso|extender|prorrogar|cambiar|clave|contrasena|codigo|llaves?)\b/.test(n))return {g,topics:[],followup:true};
 if(/\b(?:otra reserva|nueva reserva|nuevo alquiler|otra fecha|para otra persona|para un amigo|para un familiar)\b/.test(n)&&/\b(?:alquilar|reservar|cotizar|busco|necesito|quiero|disponibilidad)\b/.test(n))return null;
 const topics=Object.entries(guestTopics).filter(([,re])=>re.test(n)).map(([k])=>k);
 if(topics.length)return {g,topics};
 if(s.lifecycleCommercial===true&&s.mode==='bot')return null;
 // An existing guest is not a new sale simply because they mention availability.
 return {g,topics:[],followup:true};
}
const propertyKey=v=>norm(v).replace(/\b(?:residencia|residencial|res|apartamento|apto|alojamiento|lecheria|barcelona|puerto la cruz|guanta)\b/g,' ').replace(/[^a-z0-9]/g,'');
export async function readGuestAdvice(db,intent){
 if(!intent?.topics?.length)return '';
 try{
  const snap=await db.collection('accommodations').limit(201).get();
  if(snap.docs.length>200)return '';
  const key=propertyKey(intent.g.property);
  const matches=snap.docs.map(d=>d.data()).filter(a=>a&&a.active!==false&&key.length>=5&&[a.name,[a.residence,a.name].filter(Boolean).join(' ')].some(v=>propertyKey(v)===key));
  if(matches.length!==1)return '';
  const a=matches[0],facts=[],unknown=[],positive=[];
  const labels={wifi:'wifi',ac:'aire acondicionado',pool:'piscina',parking:'estacionamiento',hotWater:'agua caliente',washer:'lavadora',dryer:'secadora',coffeeMaker:'cafetera',microwave:'microondas',bedding:'ropa de cama',towels:'toallas'};
  for(const topic of intent.topics){
   if(topic==='kitchen'){
    const extra=norm([a.equipmentExtra,a.catalogDetails?.equipment].filter(x=>typeof x==='string').join(' '));
    const denied=/\b(?:sin utensilios|no (?:hay|tiene|incluye|dispone de) utensilios|faltan utensilios)\b/.test(extra);
    // Business convention: an equipped kitchen includes basic utensils unless explicitly excluded.
    const ownerConfirmed=a.equippedKitchen===true;
    if(!denied&&(ownerConfirmed||/\b(?:utensilios(?: de cocina)?|ollas|sartenes|cubiertos|vajilla)\b/.test(extra)&&!/\b(?:no|sin|excepto|faltan?)\b/.test(extra)))facts.push('Sí, cuentas con los utensilios necesarios para cocinar cómodamente.');
    else{if(a.equippedKitchen===true)facts.push('El apartamento cuenta con cocina equipada.');unknown.push('los utensilios específicos de cocina');}
   }else if(topic==='checkIn'||topic==='checkOut'){
    const v=topic==='checkIn'?a.checkInTime||a.catalogDetails?.checkIn:a.checkOutTime||a.catalogDetails?.checkOut;
    if(/^([01]?\d|2[0-3]):[0-5]\d$/.test(v||''))facts.push((topic==='checkIn'?'La hora de entrada es ':'La hora de salida es ')+v+'.');else unknown.push(topic==='checkIn'?'el horario de entrada':'el horario de salida');
   }else if(a[topic]===true)positive.push(labels[topic]);
   else unknown.push(labels[topic]);
  }
  if(positive.length)facts.push('Sí, tiene '+(positive.length===1?positive[0]:positive.slice(0,-1).join(', ')+' y '+positive.at(-1))+'.');
  if(unknown.length)facts.push('Nuestro equipo puede confirmarte '+unknown.join(', ')+' antes de tu llegada.');
  return facts.join(' ');
 }catch{return '';}
}

// Respuestas fijas del servidor. Nunca interpretar un comprobante como pago confirmado.
const methodsReply='Aceptamos $ efectivo, Zelle, Usdt o Bs tasa euro.';
const detailsReply=`Ok, Métodos de pago disponibles:

Pago móvil / Transferencia Banesco
José Alemán · C.I. V-20634357
Cta. Cte. 01340062880621045613
Pago móvil: 0424-8639102

Binance
jgalemanbetanco24@gmail.com

Zelle
xiozambrano@gmail.com
Titular: Xiomara Zambrano`;

export function paymentAnswer(event){
 if(!textType(event))return '';
 const n=norm(event.text).replace(/[^a-z0-9$]+/g,' ').trim();
 if(!n||urgent.test(n)||/\b(?:ya (?:te |les |le )?(?:pague|pago|transferi|envie|mande|deposite|hice|realice|abone|cancele)|pagado|comprobante|capture|captura|referencia|recibiste|recibieron|confirmar el pago|devolucion|reembolso|reintegro|devuelvan|rechazado|error|fallo|no (?:puedo|quiero|necesito|me|lo|se)|mis datos|mi cuenta|mi pago realizado|hice el pago|pague por|te envie|les envie|te mande|les mande|envie el pago ayer|pago realizado|te hice|les hice|realice el pago|le envie|te mando|te voy a enviar|les voy a enviar|me llego|recibi el pago|que datos necesitan|cambiar los datos|te (?:paso|envio|mando)|les (?:paso|envio|mando))\b/.test(n))return '';
 // Consultas generales sobre descuentos por método de pago.
 if(n.length<=180 && /\b(?:descuentos?|rebaja)\b/.test(n)){
  const query=n.replace(/^(?:(?:hola|buenos dias|buenas tardes|buenas noches|buenas|corazon|amor|amigo|amiga|una pregunta|disculpa|disculpe|y) )+/,'').replace(/ (?:por favor|gracias|corazon)$/,'');
  const method='(?:divisas?|dolar(?:es)?|efectivo|euros?|usd|zelle|usdt|binance|pago ?movil|bolivares|bs|transferencia)';
  const payment='(?:(?:si (?:te |les |le )?pago|pagando|por pagar|por pago) )?(?:en |por |con |via )?'+method;
  const discount='(?:no )?(?:hay|tienen|tienes|hacen|ofrecen|aplica|dan|me hacen|me dan|tengo) (?:(?:algun|un) )?(?:descuentos?|rebaja)';
  if(new RegExp('^(?:'+discount+' '+payment+'|'+payment+' '+discount+')$').test(query)){
   return 'No, mantenemos el mismo precio para cualquier método de pago. 😊';
  }
 }
 // Short, unqualified requests for our details mean payment instructions.
 const short=n.replace(/^(?:(?:hola|buenos dias|buenas tardes|buenas noches|buenas|hermano|hermana|amigo|amiga|corazon|por favor|ok|si|perfecto|listo) )+/,'').replace(/ (?:por favor|gracias|hermano|hermana|amigo|amiga)$/,'').trim();
 if(/^(?:me (?:pasas|envias|mandas|das|facilitas|compartes|puedes enviar|puede enviar|puedes pasar|puede pasar|puedes mandar)|(?:pasa|envia|manda|da|facilita|comparte|reenvia)me|(?:pas|envi|mand|facilit|compart)(?:e|a)me|pasar|enviar|mandar|(?:puedes|puede|podrias|podria) (?:pasarme|enviarme|mandarme|darme|compartirme)) (?:los |tus |sus )?datos$/.test(short))return detailsReply;
 const channel=/\b(?:pago ?movil|zelle|zele|usdt|binance|banesco|transferencias?|cuenta bancaria)\b/.test(n);
 const data=/\b(?:datos|detalles|coordenadas|correo|email|numero|nro|cuenta(?! con)|cta|cedula|titular|instrucciones|direccion|id)\b/.test(n);
 const pay=/\b(?:pagos?|pagar(?:les?|te)?|abonar|transferir|depositar|bancarios|cancelar el saldo)\b/.test(n);
 const destination=/\b(?:a donde|adonde|donde|a quien|a que (?:numero|correo|cuenta)) (?:les |te |le |puedo |debo |tengo que )*(?:pago|pagar|hacer el pago|transferir|transfiero|deposito|depositar|abono|abonar|envio el pago|mando el pago)\b/.test(n);
 if(/\b(?:que datos (?:te |les |le )?(?:envio|mando|paso|necesitan)|datos (?:de mi|del cliente))\b/.test(n))return '';
 if(destination||(data&&(channel||pay)&&!/^que datos (?:necesitan|requieren)/.test(n)))return detailsReply;
 const methods=/\b(?:metodos?|metidos?|metdos?|metodoos?|formas?|medios?|modalidades|opciones|tipos?) (?:de |para )?(?:pago|pagar|pagos)\b/.test(n);
 if(methods||((channel||pay||/\b(?:efectivo|bs|bolivares|dolares)\b/.test(n))&&/\b(?:cuenta con|cuentan con|aceptan|aceptas|reciben|recibes|admiten|manejan|trabajan con|se puede pagar|puedo pagar|puedo hacer|puedo enviar|puedo transferir|puedo usar|se puede por|como (?:les |te |le )?(?:pago|puedo pagar|se paga|hago para pagar|seria el pago|es el pago)|tienen)\b/.test(n)))return methodsReply;
 if(channel&&(/\b(?:envia|envie|mandar|mande|manda|pasa|pase|comparta|comparte|comparti|facilita|indica|reenvi|darme|dame|suministra)[a-z]*\b/.test(n)||/\b(?:cual es|me das|me da|me das el|necesito el|quiero el|me podrias dar|me puedes dar|me indica|para pagar)\b/.test(n)||/^(?:el )?(?:pago ?movil|zelle|usdt|binance)(?: por favor| porfa)$/.test(n)))return detailsReply;
 return '';
}
