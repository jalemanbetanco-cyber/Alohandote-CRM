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
 let uncertain=false;const signals=[];
 // Exact phone lookup first. A limited date-indexed scan also recognizes formatted
 // telephone values. Never match a name, document number, or phone suffix.
 await Promise.all([['reservations','car'],['lodgingReservations','lodging']].map(async ([collection,service])=>{
  try{
   const ref=db.collection(collection),direct=await ref.where('phone','in',vals).limit(100).get();
   if(direct.docs.length>=100)uncertain=true;
   const matches=direct.docs.map(d=>reservationSignal(d.data(),key,service,now)).filter(Boolean);
   if(matches.length){signals.push(...matches);return;}
   const recent=await ref.where('endDate','>=',day(now-2*DAY)).limit(251).get();
   if(recent.docs.length>=251)uncertain=true;
   signals.push(...recent.docs.map(d=>reservationSignal(d.data(),key,service,now)).filter(Boolean));
  }catch{uncertain=true;}
 }));
 return {signals:[...new Map(signals.map(s=>[s.service+':'+s.state,s])).values()],uncertain};
}
export function lifecycleDecision(s,event,lookup,now,explicitService=''){
 const n=text(event?.text),signal=inboundServiceSignal(event),records=lookup?.signals||[];
 if(s.mode==='human'&&s.lastError)return {route:'support',reason:'context',reply:'',reservationStates:records.map(r=>r.service+':'+r.state),uncertain:lookup?.uncertain===true};
 const hint=s.lifecycleHint,hasHint=hint?.at<=now&&now-hint.at<HUMAN_CONTEXT;
 const afterHuman=s.mode==='human'||Number(s.lastHumanAt||0)>0||Number(s.lastAgentAt||0)>0;
 const hasSupport=s.supportContext?.at<=now&&now-s.supportContext.at<HUMAN_CONTEXT;
 const protectedContext=records.length>0||hasHint||hasSupport||afterHuman;
 const requested=explicitService|| (car.test(n)&&!lodging.test(n)?'car':lodging.test(n)&&!car.test(n)?'lodging':'');
 const activeServices=new Set(records.filter(r=>r.state!=='recent').map(r=>r.service));
 const sameActive=activeServices.has(requested);
 const hasActive=activeServices.size>0;
 const newSale=textType(event)&&['car','lodging','both'].includes(requested)&&purchase.test(n)&&!signal&&!changes.test(n)&&!thanks.test(n)&&
   (!hasActive||newSeparate.test(n)||(!sameActive&&requested!=='both'))&&(!hasHint||newSeparate.test(n)||(!hasActive&&(!hasSupport||lookup?.uncertain===false&&/\b(?:manana|fin de semana|del \d+|para el \d+|desde el \d+|nueva)\b/.test(n)))||(!sameActive&&requested!=='both'&&hasActive));
 if(newSale)return {route:'commercial',reason:'explicit-new-intent',service:requested};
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
 const reply=quiet?'':reason==='urgent'?'He recibido tu solicitud de asistencia urgente. Nuestro equipo debe revisarla lo antes posible.':reason==='payment'?'Nuestro equipo revisará tu consulta de pago y te confirmará los datos.':reason==='attachment'?'Recibimos tu archivo. Nuestro equipo lo revisará.':reason==='greeting'?'Hola 👋 ¿Cómo podemos ayudarte?':'Entendido. Nuestro equipo continuará contigo para ayudarte.';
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
