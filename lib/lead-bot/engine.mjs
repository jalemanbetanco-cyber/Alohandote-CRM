import {captureLearningExchange,learningAllowed,learningSignal} from './learningMemory.mjs';
import {readDynamicAnswer,dynamicQuestionAllowed,dynamicEnabled,isCheckoutNotice,checkoutFeedbackAlias} from './dynamicKnowledge.mjs';
import {canonicalCarReturn,parseNaturalRequest} from '../../src/modules/leadBot/naturalDates.mjs';
import {interpretInboundMedia,mediaEnabled,guestAudioAllowed} from './inboundMedia.mjs';
import {paymentAnswer,guideGuestContext,guestAdvisorIntent,readGuestAdvice,activeGuestContext,needsLifecycleLookup,readLifecycle,standaloneLodgingRequest,standaloneLodgingRoute,lifecycleDecision,inboundServiceSignal,passiveInbound} from './lifecycle.mjs';
import {bookingIntent,bookingInformation,bookingCatalogMessage,reservationCatalogDecision,isCatalogButtonMessage,catalogButtonSelection,visualSelectionDecision,composeConversionMessages,followThroughSelection,isSelectionFollowThrough,readSelectionMetadata,conversionDecision,applyConversion,finishConversion,conversionLeadFields} from './conversion.mjs';
import {coalesceInbox,mustSearchFlow as baseMustSearchFlow,catalogReference} from './orchestration.mjs';

import {recordCatalogQuality,classifySearch} from './catalogQuality.mjs';
import {humanPriority,commercialAfterHuman,greetingAfterHuman,humanEchoPatch,lastHumanAction,newerHumanAction} from './humanPriority.mjs';
import {complementaryRequest,offeredComplement} from './complementaryService.mjs';
import {advisorAnswer,normalizeCommercialFragment} from './commercialAdvisor.mjs';
import {resolveWithCatalogContinuity,explainBroadenedCatalog,exclusiveAssetRequest} from './catalogContinuity.mjs';
import {captureContext,contextOf,explicitResume,sharedDateReference,sharedDatesOf,restoreContext} from './serviceContext.mjs';
import {alternativeChoice,applyAlternative} from './alternatives.mjs';
import {preserveTravelScope,releaseRememberedAsset} from './continuity.mjs';
import {commercialAnswer,selectionFollowup} from './commercialKnowledge.mjs';
import {memoryOf,rememberChoice,recallRequest} from './commercialMemory.mjs';
import {interpretMessage} from './aiIntake.mjs';
import {resolveCarAvailability} from './carAvailability.mjs';
import {readAvailabilitySettings,resolveAvailability} from './availability.mjs';
import {audienceRef,contactRef} from './audience.mjs';
import {readContent} from './content.mjs';
import {randomUUID} from 'node:crypto';
import {hash} from './security.mjs';
import {freshSession,stepSession,leadProjection,newCommercialRequest,commercialService,vehicleModelEnquiry,commercialCourtesy,catalogRecovery} from '../../src/modules/leadBot/flow.mjs';
const mustSearchFlow=(event,session,content)=>Boolean(vehicleModelEnquiry(event))||baseMustSearchFlow(event,session,content);
const defaultCheckoutFeedbackReply='Gracias por compartir sus sugerencias🙏 Las revisaremos de inmediato para atender los puntos que nos señala y seguir mejorando nuestro servicio.';

function familyReviewMessage(session){
 const d=session?.data;
 if(session?.serviceKey!=='lodging'||!d?.startDate||!d.endDate||!d.passengers||!/\b(?:beb[eé]s?|ni[nñ][oa]s?)\b/i.test(d.guestDescription||''))return '';
 const label=value=>value.split('-').reverse().join('/');
 return 'Para '+d.passengers+' huéspedes del '+label(d.startDate)+' al '+label(d.endDate)+' no encontré opciones disponibles. Un asesor revisará si hay alguna alternativa para tu grupo.';
}
const noOptionsReply='Por ahora no encontré opciones para tus fechas. En unos minutos, un asesor verificará la disponibilidad y te confirmará si hay alguna opción.';

function completeSameHourRequest(session,event,now){
 if(session.mode!=='bot'||session.serviceKey!=='car'||!['car_quote','car_travel'].includes(session.stage)||
    !['text','button','interactive'].includes(event.type||'text')||
    !/\bmisma hora\b/i.test(event.text||'')||/\b(?:no|excepto|reclamo|cancelar)\b/i.test(event.text||''))return false;
 const previous=session.carPartial||{};
 if(!previous.startDate||!previous.endDate)return false;
 const parsed=parseNaturalRequest(event.text,{now:new Date(now),previous});
 return parsed.recognized&&!parsed.error&&parsed.data.startDate===previous.startDate&&
   parsed.data.endDate===previous.endDate&&Boolean(parsed.data.deliveryTime)&&parsed.data.deliveryTime===parsed.data.returnTime;
}

export async function enqueue(db,message){
 const sid=hash(message.phone),eid=hash(message.id),event=db.collection('leadBotEvents').doc(eid),inbox=db.collection('leadBotSessions').doc(sid).collection('inbox').doc(eid);
 await db.runTransaction(async tx=>{const snap=await tx.get(event);if(snap.exists)return;const data={...message,sessionId:sid,state:'queued',receivedAt:Date.now()};tx.set(event,data);tx.set(inbox,{eventId:eid,at:message.at});});return sid;
}
export function deliveryDiagnostic(error){
 if(error?.message==='meta-settings-invalid')return 'La configuración de WhatsApp no es válida. Revisa la versión de Graph API, el ID numérico del teléfono y la credencial configurada.';
 if(error?.metaHttp){
  const code=Number.isInteger(error.metaCode)?error.metaCode:null,sub=Number.isInteger(error.metaSubcode)?error.metaSubcode:null;
  const detail=String(error.metaDetails||error.metaMessage||'').trim().slice(0,280);
  let hint='';
  if(code===0)hint=' Si el código 0 proviene de la respuesta original de Graph API, revisa el token y los permisos de la aplicación.';
  else if(code===131042)hint=' Meta reporta un problema de elegibilidad de pago de WhatsApp Business; revisa la facturación de la cuenta de WhatsApp, separada de la cuenta publicitaria.';
  return `Meta rechazó el envío: HTTP ${error.metaHttp}, ${code===null?'sin código Graph':'código '+code}${sub===null?'':', subcódigo '+sub}.${hint}${detail?' Detalle: '+detail:''}${error.fbtraceId?' Referencia Meta: '+error.fbtraceId:''} La conversación conserva el flujo del bot.`;
 }
 return 'No se confirmó la entrega por un problema de red o tiempo de espera. Se requiere revisar el envío antes de reintentarlo para evitar duplicados; la sesión queda pausada por seguridad.';
}
export async function sendMeta({phone,text,type='text',url,caption,env=process.env,fetcher=fetch}){
 const version=String(env.META_GRAPH_VERSION||'').trim(),numberId=String(env.META_WA_PHONE_NUMBER_ID||'').trim(),token=String((env.WHATSAPP_PROVIDER==='kapso'?env.KAPSO_API_KEY:env.META_WA_ACCESS_TOKEN)||'').trim();
 if(env.WHATSAPP_PROVIDER&&!['meta','kapso'].includes(env.WHATSAPP_PROVIDER))throw new Error('meta-settings-invalid');
 if(!/^v\d+\.\d+$/.test(version)||!/^\d+$/.test(numberId)||!token)throw new Error('meta-settings-invalid');
 const response=await fetcher(`${env.WHATSAPP_PROVIDER==='kapso'?'https://api.kapso.ai/meta/whatsapp':'https://graph.facebook.com'}/${version}/${numberId}/messages`,{method:'POST',signal:AbortSignal.timeout(8000),headers:{...(env.WHATSAPP_PROVIDER==='kapso'?{'X-API-Key':token}:{Authorization:`Bearer ${token}`}), 'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:phone,...(type==='image'?{type:'image',image:{link:url}}:{type:'text',text:{preview_url:false,body:text}})})});
 let body={};
 try{body=await response.json();}catch{}
 if(!response.ok||!body.messages?.[0]?.id){
  const error=new Error('meta-delivery-not-confirmed');
  error.metaHttp=Number(response.status)||502;
  const rawCode=body.error?.code;
  error.metaCode=rawCode!==undefined&&rawCode!==null&&Number.isFinite(Number(rawCode))?Number(rawCode):null;
  const rawSubcode=body.error?.error_subcode;
  error.metaSubcode=rawSubcode!==undefined&&rawSubcode!==null&&Number.isFinite(Number(rawSubcode))?Number(rawSubcode):null;
  error.metaMessage=String(body.error?.message||'').slice(0,280);
  error.metaDetails=String(body.error?.error_data?.details||'').slice(0,280);
  error.fbtraceId=String(body.error?.fbtrace_id||'').slice(0,100);
  error.definitiveRejection=!response.ok&&response.status>=400&&response.status<500&&response.status!==408;
  throw error;
 }
 return body.messages[0].id;
}
function durationLabel(q,days){
 const start=Date.parse(q.startDate+'T'+q.deliveryTime+':00-04:00');
 const end=Date.parse(q.endDate+'T'+q.returnTime+':00-04:00');
 const billed=days+(days===1?' día':' días');
 if(!(end>start))return billed;
 const minutes=(end-start)/60000;
 if(minutes===days*1440)return billed;
 const hours=Math.floor(minutes/60);
 return [hours?hours+' h':'',minutes%60?minutes%60+' min':''].filter(Boolean).join(' ')+' · Tarifa de '+billed;
}


function formatCarCatalog(resolved,session){
 if(resolved?.proposal?.quotePending===true||resolved?.mode!=='bot'||!Array.isArray(resolved.proposal?.items)||!resolved.proposal.items.length||!Array.isArray(resolved.messages))return resolved;
 const d={...session.data,...resolved.proposal.query},date=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?v.split('-').reverse().join('/'):'';
 const time=v=>{if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(v||''))return '';const [h,m]=v.split(':').map(Number);return (h%12||12)+':'+String(m).padStart(2,'0')+' '+(h<12?'a. m.':'p. m.');};
 const start=date(d.startDate),end=date(d.endDate),delivery=time(d.deliveryTime),returned=time(d.returnTime),days=Number(d.days);
 if(!start||!end||!delivery||!returned||!Number.isInteger(days)||days<1)return resolved;
 const index=resolved.messages.findIndex(m=>m.type==='text'&&/https:\/\/[^\s<>()*]+[?&]catalogo=[a-z0-9_-]+/i.test(m.text||''));
 if(index<0)return resolved;
 const link=resolved.messages[index].text.match(/https:\/\/[^\s<>()*]+[?&]catalogo=[a-z0-9_-]+/i)?.[0];
 if(!link)return resolved;
 const count=resolved.proposal.items.length,q=resolved.proposal.query||{};
 const transmission=q.transmission==='automatic'?(count===1?' automático':' automáticos'):q.transmission==='manual'?(count===1?' sincrónico':' sincrónicos'):'';
 const label=count===1?'vehículo'+transmission+' disponible':'vehículos'+transmission+' disponibles';
 const alternate=q.preferredTransmission?'No encontré opciones verificadas con tu transmisión preferida; te comparto la alternativa que autorizaste.\n\n':'';
 const text=`${alternate}Encontré *${count} ${label}* para las fechas solicitadas.\n\n📅 *Recepción:* ${start} a las ${delivery}\n📅 *Devolución:* ${end} a las ${returned}\n⏳ *Duración:* ${durationLabel(d,days)}.\n\nConsulta las fotos, características y precios, incluyen lavado y aspirado.\n\n🔗 ${link}\n\n*Elige la opción que más te guste y prepararemos tu cotización.*`;
 return {...resolved,messages:resolved.messages.map((m,i)=>i===index?{...m,text}:m)};
}
export async function drain(db,sid,{send=sendMeta,now=()=>Date.now(),faq={},content,env=process.env}={}){
 if(content===undefined)content=(await readContent(db)).active;
 const [availabilitySettings,carSettings]=await Promise.all([readAvailabilitySettings(db),readAvailabilitySettings(db,'car')]);
 const sessionRef=db.collection('leadBotSessions').doc(sid),owner=randomUUID();
 const locked=await db.runTransaction(async tx=>{const snap=await tx.get(sessionRef),s=snap.data()||{};if(s.leaseUntil>now())return false;tx.set(sessionRef,{leaseOwner:owner,leaseUntil:now()+45000},{merge:true});return true;});
 if(!locked)throw new Error('busy');
 try{
 // Brief, bounded intake window. Existing lease prevents competing drains.
 if(content?.schema===3){await new Promise(r=>setTimeout(r,1200));await coalesceInbox(db,sessionRef,owner,content,now());}
 const pending=await sessionRef.collection('inbox').limit(10).get();
 const rows=pending.docs.sort((a,b)=>a.data().at-b.data().at);
 for(const row of rows){
  const eventRef=db.collection('leadBotEvents').doc(row.data().eventId);
  // Network calls are deliberately outside Firestore transactions (which may retry).
  let canonicalReturn='',ai=null,aiSession={},knowledge=null,selectionMetadata=[],lifecycleLookup=null,mediaResult=null,originalMediaEvent=null,guestAdvice=null,learnedFaq=null;
  const [aiEventSnap,aiSessionSnap]=await Promise.all([eventRef.get(),sessionRef.get()]);
  let aiEvent=aiEventSnap.data();aiSession=aiSessionSnap.data()||{};
  if(aiEvent?.state==='queued'&&now()-aiEvent.at<=24*3600000&&aiSession.leaseOwner===owner&&content?.schema===3&&!passiveInbound(aiSession,aiEvent)&&!humanPriority(aiSession,aiEvent,now()).hold){
   const guide=guideGuestContext(aiEvent,now());
   const guestIntent=guestAdvisorIntent(aiSession,aiEvent,now());
   if(!guide&&standaloneLodgingRequest(aiEvent,now()))lifecycleLookup=await readLifecycle(db,aiEvent.phone,now());
   const feedback=checkoutFeedbackAlias(aiEvent.text);
   if(!guide&&(feedback||dynamicEnabled(env)&&isCheckoutNotice(aiEvent.text))){
    const guest=activeGuestContext(aiSession,now());
    const today=new Date(now()-4*3600000).toISOString().slice(0,10);
    const fromGuide=typeof guest?.startDate==='string'&&guest.startDate<=today;
    if(!fromGuide)lifecycleLookup=await readLifecycle(db,aiEvent.phone,now());
    const checkoutContext=fromGuide||lifecycleLookup?.signals.some(x=>x.service==='lodging'&&['active','recent'].includes(x.state));
    const explicitService=commercialService(aiEvent,content);
    learnedFaq=await readDynamicAnswer(db,{session:aiSession,event:aiEvent,explicitService,checkoutContext,env,now:now()});
    const urgentInProgress=aiSession.supportContext?.reason==='urgent'&&
      ['pending','human-attending'].includes(aiSession.supportContext.status);
    if(!learnedFaq&&feedback&&dynamicEnabled(env)&&checkoutContext&&['text','button','interactive'].includes(aiEvent.type||'text')&&
       (!explicitService||explicitService==='lodging')&&!urgentInProgress&&dynamicQuestionAllowed(aiSession,aiEvent,now())){
     learnedFaq={reply:defaultCheckoutFeedbackReply,checkout:true,feedback:true};
    }
   }else if(!guide&&!guestIntent?.incident&&!guestIntent?.topics.length&&!mustSearchFlow(aiEvent,aiSession,content)){
    learnedFaq=await readDynamicAnswer(db,{session:aiSession,event:aiEvent,explicitService:commercialService(aiEvent,content),env,now:now()});
   }
   if(!guide&&!feedback&&guestIntent?.topics.length)guestAdvice=await readGuestAdvice(db,guestIntent);
   if(!guide&&!guestIntent&&!learnedFaq){
   const rawAttachment=!['text','button','interactive'].includes(aiEvent.type||'text');
   if(!rawAttachment||mediaEnabled(aiEvent,env)){
   if(!lifecycleLookup&&needsLifecycleLookup(aiSession,aiEvent))lifecycleLookup=await readLifecycle(db,aiEvent.phone,now());
   if(mediaEnabled(aiEvent,env)){
    originalMediaEvent=aiEvent;
    // Audience protection also applies before any paid media call.
    let allowed=true;
    if(env.WHATSAPP_PROVIDER==='kapso'&&env.BOT_LIVE==='true'&&!aiSession.automationOverride){try{allowed=(await audienceRef(db).get()).data()?.ready===true;}catch{allowed=false;}}
    if(allowed){
     await db.runTransaction(async tx=>{const current=(await tx.get(sessionRef)).data()||{};if(current.leaseOwner===owner&&!humanPriority(current,aiEvent,now()).hold)tx.set(sessionRef,{leaseUntil:now()+45000},{merge:true});else allowed=false;});
     if(allowed)mediaResult=await interpretInboundMedia(aiEvent,aiSession,{env,now:now(),lookup:lifecycleLookup});
    }
    if(mediaResult?.status==='text'){
     aiEvent={...aiEvent,type:'text',text:mediaResult.text};
     const spokenGuestIntent=guestAdvisorIntent(aiSession,aiEvent,now());
     if(spokenGuestIntent?.topics.length)guestAdvice=await readGuestAdvice(db,spokenGuestIntent);
   }
   }
   canonicalReturn=canonicalCarReturn(aiEvent,aiSession,now());
   if(canonicalReturn)aiEvent={...aiEvent,text:canonicalReturn};
   const explicit=commercialService(aiEvent,content);
   const earlyLifecycle=lifecycleDecision(aiSession,aiEvent,lifecycleLookup,now(),explicit);
   if(earlyLifecycle?.route!=='support'&&(!rawAttachment||mediaResult?.status==='text')){
   if(!canonicalReturn&&!vehicleModelEnquiry(aiEvent)&&env.BOT_AI_ENABLED==='true'&&env.OPENAI_API_KEY)ai=await interpretMessage(aiEvent,aiSession,{env,now:now()});
   selectionMetadata=await readSelectionMetadata(db,aiSession,aiEvent,now(),aiSession.serviceKey==='car'?carSettings:availabilitySettings);
   if(!canonicalReturn&&explicit!=='both'&&!mustSearchFlow(aiEvent,aiSession,content)){
    try{
     const params={session:aiSession,event:aiEvent,content,carSettings,lodgingSettings:availabilitySettings,explicitService:explicit,ai,now:now()};
     const approved=rawAttachment?await readDynamicAnswer(db,{session:aiSession,event:aiEvent,explicitService:explicit,env,now:now()}):null;
     if(approved)knowledge=approved;
     else {const advised=await advisorAnswer(db,params);knowledge=advised?.delegateFlow?null:advised||await commercialAnswer(db,params);}
    }
    catch{console.warn('[lead-bot-knowledge] lookup unavailable; continuing normal flow');}
   }
   }
  }
  }
  }
  const prepared=await db.runTransaction(async tx=>{
   const [eventSnap,sessionSnap]=await Promise.all([tx.get(eventRef),tx.get(sessionRef)]);let event=eventSnap.data();const session=sessionSnap.data()||{};
   if(session.leaseOwner!==owner)throw new Error('busy');
   if(!event||['sent','ignored','failed','uncertain'].includes(event.state)){tx.delete(row.ref);return null;}
   if(event.type==='human_echo'){const patch=humanEchoPatch(session,event,now());if(patch)tx.set(sessionRef,patch,{merge:true});tx.set(eventRef,{state:'ignored',reason:'app-human-takeover'},{merge:true});tx.delete(row.ref);return null;}
   if(event.state==='sending'){
    const leadRef=db.collection('leads').doc(session.leadId||`lead-bot-${sid}-${session.cycle||1}`),leadSnap=await tx.get(leadRef);
    if(!leadSnap.exists)tx.set(leadRef,{...leadProjection(session,event.phone,event.profileName,new Date(now()).toISOString()),createdAt:new Date(now()).toISOString(),botSessionId:sid});
    tx.set(eventRef,{state:'uncertain',updatedAt:now()},{merge:true});tx.set(sessionRef,{mode:'human',lastError:'Envío sin confirmación. Revisa WhatsApp antes de responder.',updatedAt:now()},{merge:true});tx.delete(row.ref);return null;
   }
   if(passiveInbound(session,event)){tx.set(eventRef,{state:'ignored',reason:'passive-acknowledgment'},{merge:true});tx.delete(row.ref);return null;}
   const priority=humanPriority(session,event,now());
   const guestGuide=event.state==='queued'&&now()-event.at<=24*3600000?guideGuestContext(event,now()):null;
   if(priority.hold){if(guestGuide)tx.set(sessionRef,{guestContext:guestGuide},{merge:true});const signal=inboundServiceSignal(event),meaningful=['payment','operations','urgent'].includes(signal);tx.set(sessionRef,{...(meaningful&&Number(event.at)>=Number(session.lifecycleHint?.at||0)?{lifecycleHint:{kind:signal,at:event.at}}:{}),lastInboundAt:event.at,lastMessage:guestGuide?'[datos de ingreso recibidos]':originalMediaEvent?'[archivo recibido]':event.text||'['+event.type+']',updatedAt:now()},{merge:true});tx.set(eventRef,{state:'ignored',reason:priority.reason},{merge:true});tx.delete(row.ref);return null;}
   const mediaCurrent=mediaResult&&originalMediaEvent?.id===event.id&&event.state==='queued'&&session.updatedAt===aiSession.updatedAt&&session.mode===aiSession.mode&&session.stage===aiSession.stage&&session.cycle===aiSession.cycle&&session.lastHumanAt===aiSession.lastHumanAt&&session.lastAgentAt===aiSession.lastAgentAt;
   const rawAttachment=!['text','button','interactive'].includes(event.type||'text');
   // Raw attachments never fall through to lifecycle or a commercial restart.
   // Keep pending catalog/selection and human ownership untouched.
   if(event.state==='queued'&&rawAttachment&&(!mediaCurrent||['disabled','protected','unreadable'].includes(mediaResult.status)||(session.mode==='human'&&!(mediaResult.status==='text'&&guestAudioAllowed(session,event,lifecycleLookup,now())))||(mediaResult.status==='failed'&&event.type!=='audio'))){
    tx.set(sessionRef,{lastInboundAt:event.at,lastMessage:'[archivo recibido]',updatedAt:now()},{merge:true});
    tx.set(eventRef,{state:'ignored',reason:mediaCurrent?'media-'+mediaResult.status:'media-outside-pilot-or-stale',updatedAt:now()},{merge:true});
    tx.delete(row.ref);return null;
   }
   const protectedAudience=env.WHATSAPP_PROVIDER==='kapso'&&env.BOT_LIVE==='true';
   let returningClient=false,resumeProtectedSession=false;
   if(protectedAudience){
    const [policy,known]=await Promise.all([tx.get(audienceRef(db)),tx.get(contactRef(db,event.phone))]);
    const audienceReady=policy.data()?.ready===true;
    returningClient=known.exists&&(audienceReady||session.automationOverride===true);
    // Las sesiones que la versión anterior pausó solo por ser clientes anteriores
    // pueden retomarse con su nuevo mensaje. Una toma humana real conserva el control.
    resumeProtectedSession=audienceReady&&session.mode==='human'&&!session.lastHumanAt&&!session.lastAgentAt&&!session.lastError&&
     ['Cliente anterior · atención manual','Preparación de clientes anteriores pendiente'].includes(session.audienceReason||'');
    if(!audienceReady&&!session.automationOverride){
     tx.set(sessionRef,{phone:event.phone,profileName:event.profileName||session.profileName||'',mode:'human',stage:'human',audience:known.exists?'existing':'unclassified',audienceReason:known.exists?'Cliente anterior · atención manual':'Preparación de clientes anteriores pendiente',lastInboundAt:event.at,lastMessage:originalMediaEvent?'[archivo recibido]':event.text||'['+event.type+']',updatedAt:now()},{merge:true});
     tx.set(eventRef,{state:'ignored',reason:known.exists?'existing-client':'audience-not-ready'},{merge:true});tx.delete(row.ref);return null;
    }
   }
   if(mediaCurrent&&mediaResult.status==='text')event={...event,type:'text',text:mediaResult.text};
   // Responder sin cambiar el paso comercial ni levantar una pausa humana.
   const lodgingText=String(event.text||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[¡!¿?.,]/g,' ').replace(/\s+/g,' ').trim();
   const lodgingActive=session.serviceKey==='lodging'&&session.mode==='bot'&&event.state==='queued'&&event.type==='text'&&now()-event.at<=24*3600000;
   const elapsed=event.at-session.lastInboundAt;
   if(lodgingActive&&lodgingText==='2'&&elapsed>=0&&elapsed<45000&&
      content?.modules?.lodging?.questions?.some(q=>q.type==='dates'&&session.stage==='q:'+q.id)&&
      !session.partial?.data?.startDate&&!session.partial?.data?.endDate&&!session.partial?.data?.dateChoice&&!session.data?.startDate&&
      /\b(?:hospedaje|alojamiento|apartamento)\b/i.test(session.lastMessage||'')){
    tx.set(eventRef,{state:'ignored',reason:'lodging-menu-already-selected',updatedAt:now()},{merge:true});tx.delete(row.ref);return null;
   }
   const recovery=event.state==='queued'&&content?.schema===3&&now()-event.at<=24*3600000&&!guestGuide?catalogRecovery(session,event,{now:now(),content}):null;
   if(recovery){
    const attemptedSession={...recovery.session,phone:event.phone,lastInboundAt:event.at,lastMessage:event.text,updatedAt:now(),leaseUntil:now()+45000};
    const messages=recovery.reply?[{type:'text',text:recovery.reply}]:[];
    tx.set(sessionRef,attemptedSession);
    tx.set(eventRef,{state:'sending',reply:recovery.reply,messages,updatedAt:now()},{merge:true});
    return {phone:event.phone,text:recovery.reply,messages,at:event.at,availability:recovery.availability,catalogRecovery:recovery.availability,previousSession:session,attemptedSession,handoff:false,humanBaseline:lastHumanAction(session)};
   }
   const proposal=session.data?.availabilityProposal;
   const sameNight=lodgingActive&&session.stage==='options_empty'&&proposal?.status==='no-options'&&
     session.data.startDate===new Date(now()-4*3600000).toISOString().slice(0,10)&&
     proposal.alternatives?.some(a=>a.patch?.startDate&&a.patch.startDate!==session.data.startDate)&&
     /^(?:(?:lo |la )?(?:necesito|quiero|busco|es|seria|tiene que ser) )?(?:(?:un )?(?:hospedaje|alojamiento|apartamento) )?(?:(?:solo|unicamente) )?(?:para )?(?:hoy(?: mismo| en la noche)?|esta noche)(?: por favor| porfa| sin falta)?$/.test(lodgingText);
   const booking=event.state==='queued'&&content?.schema===3&&now()-event.at<=24*3600000&&
     !guestGuide&&!session.lastError?bookingIntent(event,session,now()):'';
   const bookingService=booking||session.data?.conversion?.status==='awaiting-name'?commercialService(event,content):'';
   const newBookingTurn=event.state==='queued'&&content?.schema===3&&now()-event.at<=24*3600000&&!guestGuide&&!session.lastError;
   const sameHourRequest=newBookingTurn&&completeSameHourRequest(session,event,now());
   const cardSelection=newBookingTurn?catalogButtonSelection(session,event,now()):null;
   const unmatchedCard=newBookingTurn&&session.mode==='bot'&&!cardSelection&&isCatalogButtonMessage(event);
   const catalogueQuestion=newBookingTurn&&(!bookingService||bookingService===session.serviceKey)?reservationCatalogDecision(session,event,now()):null;
   const refreshBookingCatalog=newBookingTurn&&booking==='procedure'&&session.mode==='bot'&&
     ['options_sent','options_empty'].includes(session.stage)&&['car','lodging'].includes(session.serviceKey)&&
     (!bookingService||bookingService===session.serviceKey)&&!catalogueQuestion&&
     Boolean(session.data?.startDate&&session.data?.endDate&&
       (session.serviceKey==='car'?session.data.deliveryTime&&session.data.returnTime:session.data.passengers>0));
   const proposedBookingConversion=session.mode==='bot'&&booking!=='cancel'&&booking!=='clarify-cancel'&&
     (booking||session.data?.conversion?.status==='awaiting-name')&&event.state==='queued'&&content?.schema===3&&
     now()-event.at<=24*3600000&&!guestGuide?
     conversionDecision(session,event,now(),session.updatedAt===aiSession.updatedAt&&session.cycle===aiSession.cycle?knowledge:null,bookingService,selectionMetadata):null;
   const bookingConversion=(booking||proposedBookingConversion?.kind==='validate')?proposedBookingConversion:null;
   if(unmatchedCard||booking==='cancel'||booking==='clarify-cancel'||session.mode!=='human'&&booking&&!bookingConversion&&!refreshBookingCatalog){
    const cancel=booking==='cancel';
    const repeatedCancel=cancel&&session.supportContext?.reason==='booking-cancellation'&&now()-Number(session.supportContext.at)<15*60000;
    const reply=unmatchedCard?'No pude identificar esa opción en el catálogo vigente de esta conversación. Envíame el nombre de la opción y las fechas para volver a consultarla.':catalogueQuestion|| (cancel?(repeatedCancel?'':'Un asesor revisará tu solicitud para anular la reserva y te indicará cómo proceder.'):
      bookingInformation(booking,bookingService||session.serviceKey));
    const patch={phone:event.phone,lastInboundAt:event.at,lastMessage:event.text,updatedAt:now(),leaseUntil:now()+45000};
    if(cancel)Object.assign(patch,{mode:'human',stage:'human',lifecycleCommercial:false,
     supportContext:{status:'pending',reason:'booking-cancellation',at:now(),ackAt:repeatedCancel?session.supportContext.ackAt:now(),reservationStates:[],uncertain:true}});
    tx.set(sessionRef,patch,{merge:true});
    if(!reply){tx.set(eventRef,{state:'ignored',reason:'booking-cancellation-already-acknowledged',updatedAt:now()},{merge:true});tx.delete(row.ref);return null;}
    const messages=[{type:'text',text:reply}];
    tx.set(eventRef,{state:'sending',reply,messages,updatedAt:now()},{merge:true});
    return {phone:event.phone,text:reply,messages,at:event.at,availability:false,previousSession:session,attemptedSession:{...session,...patch},handoff:cancel||session.mode==='human',humanBaseline:lastHumanAction(session),commercialQuality:null};
   }
   const paymentText=event.state==='queued'&&content?.schema===3&&now()-event.at<=24*3600000&&
     !guestGuide&&!session.lastError&&(paymentAnswer(event)||commercialCourtesy(session,event));
   if(paymentText){
    const messages=[{type:'text',text:paymentText}];
    const patch={phone:event.phone,lastInboundAt:event.at,lastMessage:event.text,updatedAt:now(),leaseUntil:now()+45000};
    tx.set(sessionRef,patch,{merge:true});
    tx.set(eventRef,{state:'sending',reply:paymentText,messages,updatedAt:now()},{merge:true});
    return {phone:event.phone,text:paymentText,messages,at:event.at,availability:false,previousSession:session,attemptedSession:{...session,...patch},handoff:session.mode==='human',humanBaseline:lastHumanAction(session),commercialQuality:null};
   }
   const canonicalNow=canonicalReturn&&event.state==='queued'&&session.updatedAt===aiSession.updatedAt&&session.cycle===aiSession.cycle?canonicalCarReturn(event,session,now()):'';
   if(canonicalNow)event={...event,text:canonicalNow};
   const guestIntent=event.state==='queued'&&now()-event.at<=24*3600000?guestAdvisorIntent(session,event,now()):null;
   // An exact published informational FAQ can be answered without changing human ownership or sales state.
   if(!sameHourRequest&&!cardSelection&&!refreshBookingCatalog&&learnedFaq&&event.state==='queued'&&now()-event.at<=24*3600000&&!guestGuide&&(learnedFaq.feedback||!guestIntent?.incident&&!guestIntent?.topics.length)&&!canonicalNow&&
      (learnedFaq.checkout||!mustSearchFlow(event,session,content))&&dynamicQuestionAllowed(session,event,now())&&event.id===aiEvent.id&&event.text===aiEvent.text&&
      session.updatedAt===aiSession.updatedAt&&session.mode===aiSession.mode&&session.stage===aiSession.stage&&session.cycle===aiSession.cycle&&session.lastHumanAt===aiSession.lastHumanAt&&session.lastAgentAt===aiSession.lastAgentAt){
    const lastFeedback=Number(session.checkoutFeedbackAt)||0;
    if(learnedFaq.feedback&&lastFeedback&&now()-lastFeedback<10*60000){
     tx.set(eventRef,{state:'ignored',reason:'checkout-feedback-acknowledged',updatedAt:now()},{merge:true});
     tx.delete(row.ref);return null;
    }
    const reply=learnedFaq.reply,messages=[{type:'text',text:reply}];
    const patch={lastInboundAt:event.at,lastMessage:event.text,updatedAt:now(),leaseUntil:now()+45000};
    tx.set(sessionRef,patch,{merge:true});
    tx.set(eventRef,{state:'sending',reply,messages,updatedAt:now()},{merge:true});
    return {phone:event.phone,text:reply,messages,at:event.at,availability:false,previousSession:session,attemptedSession:{...session,...patch},handoff:session.mode==='human',humanBaseline:lastHumanAction(session),commercialQuality:'information-answer',checkoutFeedback:learnedFaq.feedback===true,knowledgeRef:learnedFaq.knowledgeRef,knowledgeTopic:learningSignal(event.text,'text','customer').topic};
   }
   const freshStay=event.state==='queued'&&content?.schema===3&&now()-event.at<=24*3600000&&!guestGuide?
     standaloneLodgingRoute(session,standaloneLodgingRequest(event,now()),lifecycleLookup):null;
   if(!freshStay&&!sameHourRequest&&!cardSelection&&!refreshBookingCatalog&&!bookingConversion&&(guestGuide||guestIntent)){
    const sameGuestSnapshot=session.updatedAt===aiSession.updatedAt&&session.mode===aiSession.mode&&session.lastHumanAt===aiSession.lastHumanAt&&session.lastAgentAt===aiSession.lastAgentAt;
    const incident=guestIntent?.incident;
    const previousIncident=session.guestIncident;
    const repeatIncident=incident&&previousIncident?.category===incident&&previousIncident?.property===guestIntent.g.property&&previousIncident?.endDate===guestIntent.g.endDate&&now()-Number(previousIncident.at||0)<15*60000;
    const isGuestFeedback=Boolean(checkoutFeedbackAlias(event.text));
    const reply=guestGuide?'Gracias 😊 Hemos recibido tus datos para gestionar tu ingreso.':incident?(repeatIncident?'':'Lamentamos el inconveniente. Nuestro equipo revisará '+(incident==='alojamiento'?'lo ocurrido':('el problema con el '+incident))+'.'):!isGuestFeedback&&guestIntent.topics.length?(sameGuestSnapshot&&guestAdvice||'Nuestro equipo podrá confirmarte ese detalle del apartamento antes de tu llegada.'):'';
    const patch={...(guestGuide?{guestContext:guestGuide}:{}),...(incident&&!repeatIncident?{guestIncident:{category:incident,property:guestIntent.g.property,endDate:guestIntent.g.endDate,at:now(),status:'pending'},supportContext:{status:'pending',reason:'guest-incident',at:now(),ackAt:now(),reservationStates:[],uncertain:false}}:{}),phone:event.phone,mode:'human',stage:'human',lifecycleCommercial:false,lastInboundAt:event.at,lastMessage:guestGuide?'[datos de ingreso recibidos]':'[consulta de huésped]',updatedAt:now(),leaseOwner:owner,leaseUntil:now()+45000};
    tx.set(sessionRef,patch,{merge:true});
    if(!reply){tx.set(eventRef,{state:'ignored',reason:'guest-context-human-review',updatedAt:now()},{merge:true});tx.delete(row.ref);return null;}
    const messages=[{type:'text',text:reply}];
    tx.set(eventRef,{state:'sending',reply,messages,updatedAt:now()},{merge:true});
    return {phone:event.phone,text:reply,messages,at:event.at,availability:false,previousSession:session,attemptedSession:{...session,...patch},handoff:true,humanBaseline:lastHumanAction(session),commercialQuality:null};
   }
   let visualConversion=null;
   if(mediaCurrent){
    visualConversion=visualSelectionDecision(session,event,mediaResult,now());
    if(visualConversion)event={...event,type:"text",text:"Me interesa "+mediaResult.label};
    if(mediaResult.status!=='text'&&!visualConversion&&['image','failed','unreadable'].includes(mediaResult.status)&&session.mode!=='human'){
     const reply=mediaResult.status==='image'?(mediaResult.label?'¿Te interesa '+mediaResult.label+'? Confírmame qué necesitas y te ayudo.':mediaResult.kind==='vehicle'?'¿Buscas alquilar un vehículo como el de la imagen? Indícame el modelo o las fechas que necesitas.':'¿Buscas un alojamiento como el de la imagen? Indícame las fechas y cuántas personas se hospedarán.'):'No logré interpretar el archivo. ¿Podrías indicarme por escrito qué necesitas?';
     const messages=[{type:'text',text:reply}];
     tx.set(sessionRef,{...session,phone:event.phone,lastInboundAt:event.at,lastMessage:'[archivo recibido]',updatedAt:now(),leaseUntil:now()+45000},{merge:true});
     tx.set(eventRef,{state:'sending',reply,messages,...(mediaCurrent?{mediaOutcome:mediaResult.status}:{}),updatedAt:now()},{merge:true});
     return {phone:event.phone,text:reply,messages,at:event.at,availability:false,previousSession:session,attemptedSession:session,handoff:false,humanBaseline:lastHumanAction(session),commercialQuality:null};
    }
   }
   const lifecycle=freshStay||(sameNight?{route:'support',reason:'lodging-today',reply:'Entiendo, necesitas alojamiento para hoy. No pude confirmar una opción para esta noche. Dejo tu solicitud al equipo para que revise la disponibilidad.',reservationStates:[],uncertain:true}:visualConversion||bookingConversion||sameHourRequest||cardSelection||refreshBookingCatalog?null:mediaCurrent&&mediaResult.status==='support'?{route:'support',reason:mediaResult.kind==='document'?'attachment':'payment',reply:session.supportContext?.ackAt&&now()-session.supportContext.ackAt<15*60000?'':mediaResult.kind==='document'?'Nuestro equipo revisará tu documento.':mediaResult.kind==='payment'?'Nuestro equipo verificará el comprobante de pago.':'Nuestro equipo revisará tu consulta.',reservationStates:[],uncertain:false}:content?.schema===3&&event.state==='queued'&&now()-event.at<=24*3600000?lifecycleDecision(session,event,lifecycleLookup,now(),commercialService(event,content)):null);
   if(lifecycle?.route==='support'){
    const repeatedReview=lifecycle.reason==='lodging-booking-review'&&session.supportContext?.reason===lifecycle.reason&&
      session.supportContext.request?.startDate===lifecycle.request?.startDate&&
      session.supportContext.request?.endDate===lifecycle.request?.endDate&&
      session.supportContext.request?.people===lifecycle.request?.people&&now()-Number(session.supportContext.ackAt)<10*60000;
    if(repeatedReview){
     tx.set(eventRef,{state:'ignored',reason:'lodging-booking-already-in-review',updatedAt:now()},{merge:true});
     tx.delete(row.ref);return null;
    }
    const ackAt=lifecycle.reply?now():Number(session.supportContext?.ackAt||0);
    const supportContext={status:'pending',reason:!lifecycle.reply&&session.supportContext?.reason==='urgent'?'urgent':lifecycle.reason,reservationStates:lifecycle.reservationStates,uncertain:lifecycle.uncertain,at:now(),ackAt,...(lifecycle.request?{request:lifecycle.request}:{})};
    tx.set(sessionRef,{phone:event.phone,profileName:event.profileName||session.profileName||'',mode:'human',stage:'human',lifecycleCommercial:false,supportContext,lastInboundAt:event.at,lastMessage:'Solicitud de asistencia · '+lifecycle.reason,updatedAt:now(),leaseOwner:owner,leaseUntil:now()+45000},{merge:true});
    if(!lifecycle.reply){tx.set(eventRef,{state:'ignored',reason:'contextual-support-no-repeat',updatedAt:now()},{merge:true});tx.delete(row.ref);return null;}
    const messages=[{type:'text',text:lifecycle.reply}];
    tx.set(eventRef,{state:'sending',reply:lifecycle.reply,messages,...(mediaCurrent?{mediaOutcome:mediaResult.status}:{}),updatedAt:now()},{merge:true});
    return {phone:event.phone,text:lifecycle.reply,messages,at:event.at,availability:false,previousSession:session,attemptedSession:{...session,mode:'human',stage:'human',supportContext},handoff:true,humanBaseline:lastHumanAction(session),commercialQuality:null};
   }
   // Una nueva solicitud comercial expresa inicia otro ciclo incluso después de una respuesta manual.
   // Los mensajes que pertenecen a una reserva o gestión previa se mantienen con el equipo.
   const sameSnapshot=session.updatedAt===aiSession.updatedAt&&session.mode===aiSession.mode&&session.stage===aiSession.stage&&session.lastHumanAt===aiSession.lastHumanAt&&session.lastAgentAt===aiSession.lastAgentAt&&session.cycle===aiSession.cycle;
   const ruleService=commercialService(event,content);
   const interpretation=!freshStay&&!sameHourRequest&&ai&&sameSnapshot?(ai.intent==='new_request'&&ruleService&&ai.service!==ruleService?{...ai,service:ruleService}:ai):null;
   const aiNew=!/\b(?:reclamo|emergencia|accidente|reembolso|mi reserva|mi contrato|cancelar|no necesito|no quiero|no me interesa|ya no|asesor|humano)\b/i.test(String(event.text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,''))&&interpretation?.intent==='new_request'&&['car','lodging','both'].includes(interpretation.service);
   const recall=!freshStay&&content?.schema===3&&event.state==='queued'&&now()-event.at<=24*3600000&&['text','button','interactive'].includes(event.type||'text')?recallRequest(event.text,ruleService,session,now()):null;
   const complement=!freshStay&&content?.schema===3&&event.state==='queued'&&!recall?complementaryRequest(session,event,now()):null;
   const numberedInfo=knowledge?.infoReference===true&&sameSnapshot;
   const alternative=!freshStay&&content?.schema===3&&event.state==='queued'&&!numberedInfo?alternativeChoice(session,event,now()):null;
   const known=!freshStay&&!(lifecycle?.route==='commercial'&&session.mode==='human')&&!complement&&!alternative&&sameSnapshot&&!recall&&(session.mode!=='human'||!lastHumanAction(session)&&selectionFollowup(session,now()))?knowledge:null;
   const conversion=cardSelection||visualConversion||bookingConversion||(!sameHourRequest&&!refreshBookingCatalog&&content?.schema===3&&event.state==='queued'&&sameSnapshot&&!recall&&!complement&&!alternative&&!known?.learned&&!mustSearchFlow(event,session,content)?conversionDecision(session,event,now(),known,ruleService,selectionMetadata):null);
   if(content?.schema===3&&isSelectionFollowThrough(event,session.serviceKey,ruleService)&&session.stage==='options_sent'){
    console.info('[lead-bot-conversion-cp110-v2]',JSON.stringify({route:conversion?.kind||'normal-flow',sameSnapshot,hasProposal:!!session.data?.availabilityProposal,hasReference:!!session.serviceCatalogs?.[session.serviceKey],metadataCount:selectionMetadata.length,proposalCount:session.data?.availabilityProposal?.items?.length||0,complement:!!complement,alternative:!!alternative,recall:!!recall,mustSearch:mustSearchFlow(event,session,content)}));
   }
   const resumeService=!freshStay&&content?.schema===3&&!alternative&&!recall?explicitResume(event,session):'';
   const requestedService=complement?.service||resumeService||recall?.service||lifecycle?.service||(aiNew?interpretation.service:ruleService);
   const n=String(event.text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
   const catalogSelection=/\b(?:precio final de la propuesta|solicito cotizacion de viaje)\b/.test(n)&&/\bme interesa\b/.test(n);
   const newIntent=!resumeService&&!alternative&&!known&&!catalogSelection&&!['human','selection'].includes(interpretation?.intent)&&!!requestedService&&(aiNew||newCommercialRequest(event,content)||!!recall?.service);
   // WhatsApp uses seconds, whereas manual replies can be recorded in milliseconds.
   const afterHuman=Math.floor(Number(event.at)/1000)>=Math.floor(Math.max(Number(session.lastHumanAt||0),Number(session.lastAgentAt||0))/1000);
   const switching=!!session.serviceKey&&!!requestedService&&requestedService!==session.serviceKey;
   const correction=interpretation?.intent==='change_request'||/\b(?:mejor|cambiar|cambio|otras fechas|otro modelo|en vez de|mas economico|mas economica|mas barato|mas barata|ya no voy a viajar|solo local|cualquiera)\b/.test(n);
   const preferenceOnly=!(vehicleModelEnquiry(event)==='dated'&&['options_sent','options_empty'].includes(session.stage))&&/\b(?:automatic[oa]s?|sincronic[oa]s?|manual(?:es)?|modelo|a60|s30|quick|arauca|piscina|estacionamiento|presupuesto)\b/.test(n)&&! /\b(?:nueva consulta|otra reserva|nuevo alquiler|para otra fecha|hola|buenos dias|buenas tardes)\b/.test(n);
   const preserve=!!session.serviceKey&&!switching&&(correction||preferenceOnly||preserveTravelScope(session,n,requestedService,interpretation))&&session.mode!=='human';
   const greetingReturn=greetingAfterHuman(session,event,now());
   const humanReturnAllowed=lifecycle?.route==='commercial'||session.mode!=='human'||!lastHumanAction(session)||greetingReturn||commercialAfterHuman(session,event,now(),ruleService);
   const restartRequest=!sameHourRequest&&!refreshBookingCatalog&&!conversion&&event.state==='queued'&&afterHuman&&!known&&humanReturnAllowed&&(freshStay?.route==='commercial'||lifecycle?.route==='commercial'&&session.mode==='human'||greetingReturn||!!complement||!!resumeService||(recall&&!recall.forget)||newIntent&&!preserve&&
    (session.mode==='human'||['options_sent','options_empty'].includes(session.stage)||switching));
   if(recall?.forget&&session.mode==='human'){tx.set(sessionRef,{commercialMemory:{},serviceContexts:{},updatedAt:now()},{mergeFields:['commercialMemory','serviceContexts','updatedAt']});tx.set(eventRef,{state:'ignored',reason:'memory-cleared-human'},{merge:true});tx.delete(row.ref);return null;}
   if(session.mode==='human'&&!resumeProtectedSession&&!restartRequest&&!known){tx.set(sessionRef,{lastInboundAt:event.at,lastMessage:originalMediaEvent?'[archivo recibido]':event.text||'['+event.type+']',updatedAt:now()},{merge:true});tx.set(eventRef,{state:'ignored'},{merge:true});tx.delete(row.ref);return null;}
   if(now()-event.at>24*3600000){tx.set(eventRef,{state:'ignored',reason:'expired'},{merge:true});tx.delete(row.ref);return null;}
   let availability=false,reply=event.reply,messages=event.messages||[],previousSession=structuredClone(session),attemptedSession=null,handoff=false,learnedUsed=null;
   if(event.state==='queued'){
    const restarting=resumeProtectedSession||restartRequest;
    let baseSession=restarting?{...freshSession(),cycle:(session.cycle||0)+1,phone:event.phone,profileName:event.profileName||session.profileName||''}:{...(session.stage?session:freshSession())};
    if(restarting){Object.assign(baseSession,{automationOverride:session.automationOverride===true,leadId:'',serviceKey:'',flowSchema:3,lastError:'',pendingQuestion:'',carPartial:{},partial:{},lastHumanAt:0,lastAgentAt:0,humanPauseReason:'',humanPauseAt:0});}
    const contexts=session.mode==='human'&&restarting?{}:restarting?captureContext(session,now()):contextOf(session,now());
    baseSession.serviceContexts=contexts;
    // Same-service fresh enquiries deliberately do not resurrect a previous request.
    if(restarting&&!resumeService&&requestedService===session.serviceKey)delete contexts[requestedService];
    if(restarting&&complement?.shared){baseSession.sharedDates=complement.shared;if(requestedService==='car')baseSession.carPartial={...complement.shared};}
    else if(restarting&&switching&&['car','lodging'].includes(requestedService)&&sharedDateReference(n)){
     const shared=sharedDatesOf(session,now());
     if(shared){baseSession.sharedDates=shared;if(requestedService==='car')baseSession.carPartial={...shared};}
    }
    // Keep the greeting once within the same active commercial exchange, not across manual takeover.
    if(restarting&&session.mode==='bot'&&session.data?.recurringGreetingShown===true&&now()-Number(session.lastInboundAt||0)<30*60000)baseSession.data={...(baseSession.data||{}),recurringGreetingShown:true};
    if(resumeService){
     baseSession=restoreContext(baseSession,resumeService,contexts[resumeService],content,now());
     baseSession.serviceContexts=contexts;
    }
    baseSession.serviceCatalogs=session.serviceCatalogs||{};
    if(activeGuestContext(session,now())){baseSession.guestContext=session.guestContext;if(session.guestIncident)baseSession.guestIncident=session.guestIncident;}
    if(lifecycle?.route==='commercial'){baseSession.lifecycleCommercial=true;baseSession.supportContext=null;}
    baseSession.commercialMemory=memoryOf(session,now());
    if(restarting)baseSession.selectionFollowupAt=0;
    if(returningClient){baseSession.audience='existing';baseSession.returningClient=true;baseSession.audienceReason='Cliente anterior · flujo automático';}
    previousSession=structuredClone(baseSession);
    let flowEvent=vehicleModelEnquiry(event)?{...event,returningClient,ai:null}:normalizeCommercialFragment({...event,returningClient,ai:interpretation},baseSession);
    if(complement)flowEvent={...flowEvent,text:complement.text,ai:null};
    if(resumeService&&!complement)flowEvent={...flowEvent,text:resumeService==='car'?'Renta Car':'Alojamientos',ai:null};
    if(recall?.service){
     baseSession.memoryPromptAt=0;
     const label=recall.service==='car'?'alquiler de vehículo':'alojamiento';
     flowEvent={...flowEvent,text:'Necesito '+label+'. '+(event.text||'')};
     if(recall.record)baseSession.data={...(baseSession.data||{}),rememberedAssetId:recall.record.id};
    }
    let next;
    if(refreshBookingCatalog){
     next={session:{...baseSession,stage:'availability_search',data:{...baseSession.data,aiNeedsConfirmation:false,conversion:null}},reply:'',messages:[],handoff:false,availability:true};
    }
    else if(sameHourRequest){
     next=stepSession(baseSession,{...event,returningClient,ai:null},{now:new Date(now()),faq,content,availabilityMode:availabilitySettings.mode,carAvailabilityMode:carSettings.mode,carQuotePrompt:carSettings.quotePrompt,travelCatalogUrl:env.BOT_TRAVEL_CATALOG_URL});
    }
    else if(conversion){next=applyConversion(baseSession,conversion,now());}
    else if(recall?.forget){baseSession.commercialMemory={};baseSession.serviceContexts={};if(baseSession.data)delete baseSession.data.rememberedAssetId;next={session:baseSession,reply:'He olvidado las selecciones anteriores que guardaba el asistente. Podemos continuar con tu consulta.',messages:[],handoff:false};}
    else if(recall&&!recall.service){baseSession.memoryPromptAt=now();next={session:baseSession,reply:'Con gusto te ayudo. ¿Te refieres a un vehículo o a un alojamiento?',messages:[],handoff:false};}
    else if(alternative?.choice){next={session:applyAlternative(baseSession,alternative.choice,content),availability:true,reply:'',messages:[],handoff:false};}
    else if(alternative?.expired){delete baseSession.data.availabilityProposal;next={session:{...baseSession,stage:'availability_search'},availability:true,reply:'',messages:[],handoff:false};}
    else if(alternative?.invalid){next={session:baseSession,reply:'Indícame el número de una alternativa que te compartí o el cambio que prefieres.',messages:[],handoff:false};}
    else if(known){
     if(known.learned)learnedUsed=known.knowledgeRef;
     if(known.catalogSelection&&baseSession.mode==='bot'&&baseSession.serviceKey===known.catalogSelection.service&&baseSession.data?.availabilityProposal?.url===known.catalogSelection.url){
      const chosen=baseSession.data.availabilityProposal.items?.find(a=>a.id===known.catalogSelection.id);
      if(chosen){baseSession.data.chosenOption=chosen;baseSession.data.selectionMessage=event.text;next={session:{...baseSession,mode:'human',stage:'human'},reply:known.reply,messages:[],handoff:true};}
      else next={session:baseSession,reply:'Actualicemos las opciones para confirmar tu solicitud.',messages:[],handoff:false};
     }else if(known.booking&&baseSession.mode==='bot'){
      const saved=captureContext(session,now());
      baseSession=restoreContext(baseSession,known.booking.service,null,content,now());
      baseSession.serviceContexts=saved;
      baseSession.data.rememberedAssetId=known.booking.id;
      baseSession.data.exclusiveAsset=exclusiveAssetRequest(event.text);
      baseSession.data.recurringGreetingShown=true;
      next={session:baseSession,reply:known.reply,messages:[],handoff:false};
     }else if(known.initialize&&['car','lodging'].includes(known.service)&&!baseSession.serviceKey&&baseSession.mode!=='human'){
      baseSession.serviceKey=known.service;baseSession.stage='module';baseSession.flowSchema=3;baseSession.mode='bot';
      baseSession.data={...(baseSession.data||{}),service:content.modules[known.service].label,answers:{},recurringGreetingShown:true};
      const greeting=known.closed?'':'Hola 👋 Soy el asistente virtual de Alohandote. 🤖';
      const messages=known.messages?.length?[...(greeting?[{type:'text',text:greeting}]:[]),...known.messages]:[];
      next={session:baseSession,reply:[greeting,known.reply].filter(Boolean).join('\n\n'),messages,handoff:false};
     }else next={session:baseSession,reply:known.reply,messages:known.messages||[],handoff:false};
    }
    else next=stepSession(baseSession,flowEvent,{now:new Date(now()),faq,content,availabilityMode:availabilitySettings.mode,carAvailabilityMode:carSettings.mode,carQuotePrompt:carSettings.quotePrompt,travelCatalogUrl:env.BOT_TRAVEL_CATALOG_URL});
    if(recall?.service){
     const intro=recall.record?'La última opción que seleccionaste en el asistente fue '+recall.record.name+'. Consultaré ese mismo activo con los datos nuevos.':'No tengo registrada una selección anterior de ese servicio. Si recuerdas el nombre o modelo, indícamelo.';
     if(recall.record)next.session.data.rememberedAssetId=recall.record.id;
     next.reply=[intro,next.reply].filter(Boolean).join('\n\n');
     next.messages=[{type:'text',text:intro},...(next.messages?.length?next.messages:[{type:'text',text:next.reply.slice(intro.length).trim()}].filter(m=>m.text))];
    }
    // Explicit changes release the remembered exact asset constraint.
    if(!recall&&!known?.booking&&!exclusiveAssetRequest(event.text)&&releaseRememberedAsset(n)&&next.session.mode==='bot'){delete next.session.data?.rememberedAssetId;delete next.session.data?.exclusiveAsset;}
    if(next.session.mode==='bot'&&next.session.data?.rememberedAssetId&&exclusiveAssetRequest(event.text))next.session.data.exclusiveAsset=true;
    if(known?.awaitBudget&&next.session.mode==='bot'){next.session.data||={};next.session.data.awaitingBudget=true;}
    next.session.commercialFactSubject=known?.subject||null;
    next.session.commercialInfoContext=next.info||known?.info||null;
    if(!conversion&&next.session.data?.conversion&&next.session.data.conversion.status!=='quote-ready'&&(next.availability||!known?.info&&!known?.closed))delete next.session.data.conversion;
    if(complement||restarting||next.handoff)next.session.complementaryOffer=null;
    next.session.commercialMemory=recall?.forget?{}:rememberChoice(session,next.session,now(),event.text,interpretation);
    if(next.availability&&next.session.data?.aiNeedsConfirmation){
     if(baseSession.stage==='availability_confirm'&&/^(si|si correcto|si es correcto|si esta bien|si estan bien|si son correctos|si por favor|correcto|correctos|afirmativo|confirmo|ok|esta bien|estan bien|todo correcto)$/.test(String(event.text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[,.!]/g,' ').replace(/\s+/g,' ').trim()))next.session.data.aiNeedsConfirmation=false;
     else{
      const d=next.session.data,fmt=x=>String(x||'').split('-').reverse().join('/');
      next.session.stage='availability_confirm';next.session.mode='bot';next.availability=false;next.handoff=false;
      next.reply=next.session.serviceKey==='car'?
       `${d.travelRequest&&d.travelDestination?'📍 *Destino:* '+d.travelDestination+'\n':''}📅 *Recepción:* ${fmt(d.startDate)} a las ${d.deliveryTime}\n📅 *Devolución:* ${fmt(d.endDate)} a las ${d.returnTime}\n\n¿Los datos son correctos? Responde *Sí* o *No*.`:
       `📅 *Entrada:* ${fmt(d.startDate)}\n📅 *Salida:* ${fmt(d.endDate)}\n👥 *Huéspedes:* ${d.passengers}\n\n¿Los datos son correctos? Responde *Sí* o *No*.`;
      next.messages=[...(next.messages||[]).filter(m=>m.type!=='text'||m.text),{type:'text',text:next.reply}];
     }
    }
    reply=next.reply;messages=next.messages||[];availability=!!next.availability;handoff=!!next.handoff;
    const selected=next.session.data?.chosenOption;
    const explicitSelection=!!known?.catalogSelection||/\b(?:me interesa|elijo|quiero reservar|solicito cotizacion)\b/.test(n)||interpretation?.intent==='selection';
    if(next.handoff&&baseSession.stage==='options_sent'&&explicitSelection&&baseSession.data?.availabilityProposal?.items?.some(i=>i.id===selected?.id)&&Number(baseSession.data.availabilityProposal.expiresAt)>now()&&!baseSession.lastHumanAt&&!baseSession.lastAgentAt)next.session.selectionFollowupAt=now();
    else if(next.handoff)next.session.selectionFollowupAt=0;
    const updated={...next.session,...(returningClient?{audience:'existing',returningClient:true,audienceReason:'Cliente anterior · flujo automático'}:{}),phone:event.phone,profileName:event.profileName,updatedAt:now(),lastInboundAt:event.at,lastMessage:originalMediaEvent?'[archivo recibido]':event.text||'['+event.type+']',leaseOwner:owner,leaseUntil:now()+45000};attemptedSession=structuredClone(updated);
    const leadId=`lead-bot-${sid}-${next.session.cycle||1}`;
    if(next.handoff){const leadRef=db.collection('leads').doc(leadId),leadSnap=await tx.get(leadRef);tx.set(leadRef,{...leadProjection(next.session,event.phone,event.profileName,new Date(now()).toISOString()),...(!leadSnap.exists?{createdAt:new Date(now()).toISOString(),firstContactAt:new Date(now()).toISOString()}:{}),botSessionId:sid},{merge:true});updated.leadId=leadId;}
    if(next.handoff&&next.session.pendingQuestion)tx.set(db.collection('leadBotAudit').doc('question-'+hash((next.session.serviceKey||'car')+':'+next.session.pendingQuestion.toLowerCase().trim())),{kind:'question',question:next.session.pendingQuestion,status:'pending',module:next.session.serviceKey||'car',at:now()},{merge:true});
    tx.set(sessionRef,updated);
   }
   if(!availability&&!reply&&!messages.length){tx.set(eventRef,{state:'ignored'},{merge:true});tx.delete(row.ref);return null;}
   messages=(messages.length?messages:[{type:'text',text:reply}]).flatMap(m=>{if(m.type!=='text')return [m];const parts=[];let remaining=m.text||'';while(remaining.length){let end=Math.min(3500,remaining.length);if(/[\uD800-\uDBFF]/.test(remaining[end-1]))end--;parts.push({type:'text',text:remaining.slice(0,end)});remaining=remaining.slice(end);}return parts;});
   // Marcar antes de enviar: si el proceso se interrumpe, nunca reenviar a ciegas.
   tx.set(eventRef,{state:'sending',reply,messages,...(mediaCurrent?{mediaOutcome:mediaResult.status}:{}),updatedAt:now()},{merge:true});return {phone:event.phone,text:reply,messages,at:event.at,availability,refreshBookingCatalog,previousSession,attemptedSession,handoff,selectionFollowThrough:content?.schema===3&&event.state==='queued'&&!conversion&&!recall&&!complement&&!alternative&&!resumeService&&!switching&&session.stage==='options_sent'&&isSelectionFollowThrough(event,session.serviceKey,ruleService)?{text:event.text,type:event.type||'text',service:session.serviceKey}:null,conversionValidation:event.state==='queued'&&attemptedSession?.data?.conversion?.status==='validating'&&availability,humanBaseline:lastHumanAction(session),knowledgeRef:learnedUsed,knowledgeTopic:learnedUsed?learningSignal(event.text,'text','customer').topic:null,commercialQuality:known?.booking?'intent-booking':known?.infoReference?'reference-resolved':known?.info?.kind==='list'?'clarification-list':known?.closed?'information-answer':null};
  });
  if(!prepared)continue;
  let sentIds=[],suppressed=false,searchService='',searchOutcome='',searchReference=null,catalogDelivered=false,internalRevalidation=false,opportunity=null;
  try{
   if(prepared.availability){
    const before=(await sessionRef.get()).data()||{};searchService=before.serviceKey||'';
    if(before.mode==='human'||before.leaseOwner!==owner){if(before.leaseOwner===owner){const batch=db.batch();batch.set(eventRef,{state:'ignored',reason:'human-before-search'},{merge:true});batch.delete(row.ref);await batch.commit();await recordCatalogQuality(db,eventRef,searchService,'humanPriority',now());}continue;}
    let resolved,broadened=false;
    try{
     const resolver=before.serviceKey==='car'?resolveCarAvailability:resolveAvailability;
     const args={session:before,sid,eventId:eventRef.id,settings:before.serviceKey==='car'?carSettings:availabilitySettings,now:now(),env};
     const result=prepared.catalogRecovery?{resolved:await resolver(db,args),broadened:false}:await resolveWithCatalogContinuity(resolver,db,args,{mayRetry:async()=>{
      return db.runTransaction(async tx=>{
       const current=(await tx.get(sessionRef)).data()||{};
       if(current.mode==='human'||current.leaseOwner!==owner||current.updatedAt!==before.updatedAt)return false;
       tx.set(sessionRef,{leaseUntil:now()+45000},{merge:true});return true;
      });
     }});
     resolved=result.resolved;broadened=result.broadened;
    }
    catch(error){resolved={mode:'human',stage:'human',messages:[{type:'text',text:'Recibimos tus datos. Nuestro equipo revisará las opciones y continuará contigo.'}],diagnostic:'No se pudo completar la búsqueda automática. Revisa el CRM.'};}
    searchOutcome=classifySearch(resolved);
    const needsAvailabilityReview=resolved.proposal?.status==='no-options';
    searchReference=needsAvailabilityReview?null:catalogReference(resolved.proposal,searchService,now());
    if(needsAvailabilityReview)resolved={...resolved,mode:'human',stage:'human'};
    if(before.serviceKey==='car')resolved=formatCarCatalog(resolved,before);
    if(broadened)resolved=explainBroadenedCatalog(resolved);
    if(before.data?.pendingBothServices===true&&resolved.mode==='bot'&&resolved.stage==='options_sent'){
     resolved={...resolved,messages:[...(resolved.messages||[]),{type:'text',text:before.serviceKey==='car'?'También puedo ayudarte con alojamiento. Cuando quieras, indícame si necesitas las mismas fechas y cuántas personas se hospedarán.':'También puedo ayudarte con Renta Car. Cuando quieras, indícame si necesitas las mismas fechas y los horarios de recepción y devolución.'}]};
    }
    if((before.data?.travelRequest===true&&prepared.messages?.some(m=>m.type==='image'))||prepared.messages?.some(m=>m.type==='text'&&/^(?:La última opción que seleccionaste|No tengo registrada una selección anterior)/.test(m.text||''))){
     resolved={...resolved,messages:[...prepared.messages,...(resolved.messages||[])]};
    }
    if(before.returningClient===true&&!before.data?.recurringGreetingShown&&Array.isArray(resolved.messages)){
     const first=resolved.messages.findIndex(m=>m.type==='text'&&m.text);
     if(first>=0)resolved={...resolved,messages:resolved.messages.map((m,i)=>i===first?{...m,text:'Hola 👋 Soy el asistente virtual de Alohandote. 🤖\n\n'+m.text}:m)};
    }
    if(prepared.refreshBookingCatalog&&searchReference){
     resolved={...resolved,messages:resolved.messages.map(m=>m.type==='text'&&m.text?.includes(searchReference.url)?{...m,text:bookingCatalogMessage(before.serviceKey,searchReference.url)}:m)};
    }
    let bookingSettings;
    if(prepared.conversionValidation&&before.data?.conversion?.summary===true&&searchReference){
     try{bookingSettings=await readAvailabilitySettings(db,before.serviceKey);}catch{/* The advisor confirms an unavailable rate. */}
    }
    let closing=prepared.conversionValidation?finishConversion(before,resolved,now(),bookingSettings):null;
    let postSelection=null;
    if(!closing&&prepared.selectionFollowThrough?.service===before.serviceKey){
     try{postSelection=await followThroughSelection(db,{session:before,event:prepared.selectionFollowThrough,resolved,reference:searchReference,policy:before.serviceKey==='car'?carSettings:availabilitySettings,now:now(),explicitService:before.serviceKey});}catch{console.warn('[lead-bot-conversion-cp110-v2] follow-through unavailable');}
     if(postSelection?.closing){closing=postSelection.closing;postSelection=null;}
     if(postSelection?.reply){console.info('[lead-bot-conversion-cp110-v2] recovered-after-search');}
    }
    const composed=composeConversionMessages(resolved,{postSelection,closing,reference:searchReference});
    resolved={...resolved,messages:needsAvailabilityReview?[{type:'text',text:familyReviewMessage(before)||noOptionsReply}]:composed.messages};
    if(prepared.catalogRecovery){
     if(needsAvailabilityReview)resolved.messages=[{type:'text',text:'Volví a consultar la disponibilidad para tus fechas. Por el momento no encontré opciones disponibles. Nuestro equipo revisará si existe alguna alternativa.'}];
     else if(searchReference&&resolved.mode==='bot'&&Array.isArray(resolved.proposal?.items)&&resolved.proposal.items.length){
      const names=resolved.proposal.items.map(i=>String(i.name||'').trim()).filter(Boolean);
      const prefix='Claro 😊 Revisé nuevamente la disponibilidad para tus fechas. Te comparto un enlace actualizado.'+(names.length?'\n\nOpciones disponibles:\n'+names.map(name=>'• '+name).join('\n'):'');
      resolved.messages=resolved.messages.map(m=>m.type==='text'&&String(m.text||'').includes(searchReference.url)?{...m,text:prefix+'\n\n'+m.text}:m);
     }
    }

    internalRevalidation=composed.internalRevalidation;
    const proceed=await db.runTransaction(async tx=>{
     const snap=await tx.get(sessionRef),s=snap.data()||{};
     if(s.mode==='human'||s.leaseOwner!==owner){tx.set(eventRef,{state:'ignored',reason:'human-during-search'},{merge:true});tx.delete(row.ref);return false;}
     const leadId=`lead-bot-${sid}-${s.cycle||1}`,leadRef=db.collection('leads').doc(leadId),lead=await tx.get(leadRef);
     const data={...s.data,availabilityProposal:resolved.proposal||null,...(before.returningClient===true?{recurringGreetingShown:true}:{}),...(before.data?.pendingBothServices===true&&resolved.mode==='bot'&&resolved.stage==='options_sent'?{pendingBothServices:false}:{})};
     if(postSelection){data.conversion=postSelection.session.data.conversion;delete data.chosenOption;}
     if(closing){data.conversion=closing.record;if(closing.selected)data.chosenOption=closing.selected;else delete data.chosenOption;}
     if(broadened){data.rememberedAssetId='';data.exclusiveAsset=false;}
     const complementaryOffer=before.data?.pendingBothServices===true&&resolved.mode==='bot'&&resolved.stage==='options_sent'?offeredComplement(before,now()):null;
     tx.set(sessionRef,{...(closing?.selected?{commercialMemory:{...memoryOf(s,now()),[s.serviceKey]:{id:closing.selected.id,name:closing.record.assetName,at:now()}}}:{}),mode:closing?.handoff?'human':resolved.mode,stage:closing?.handoff?'human':resolved.stage,data,...(postSelection?{commercialInfoContext:postSelection.info||null}:{}),complementaryOffer,leadId,...(needsAvailabilityReview?{supportContext:{status:'pending',reason:'availability-no-options',at:now(),ackAt:now(),reservationStates:[],uncertain:false}}:{}),lastError:resolved.diagnostic||'',updatedAt:now(),leaseUntil:now()+45000},{merge:true});
     tx.set(leadRef,{...leadProjection({...s,data,mode:closing?.handoff?'human':resolved.mode},prepared.phone,s.profileName,new Date(now()).toISOString()),...conversionLeadFields(data),...(needsAvailabilityReview?{botNeedsHuman:true}:{}),availabilityProposal:resolved.proposal||null,...(!lead.exists?{createdAt:new Date(now()).toISOString(),firstContactAt:new Date(now()).toISOString()}:{}),botSessionId:sid},{merge:true});
     tx.set(eventRef,{messages:resolved.messages,availabilityResult:resolved.diagnostic||'ok',updatedAt:now()},{merge:true});return leadId;
    });
    if(!proceed){await recordCatalogQuality(db,eventRef,searchService,'humanPriority',now());continue;}
    if(searchOutcome==='noOptions'&&!internalRevalidation) opportunity={leadId:proceed,service:searchService,proposal:resolved.proposal,data:before.data};
    prepared.messages=resolved.messages;prepared.automationHandoff=resolved.mode==='human'||closing?.handoff===true;prepared.attemptedSession={...before,mode:resolved.mode,stage:resolved.stage,complementaryOffer:before.data?.pendingBothServices===true&&resolved.mode==='bot'&&resolved.stage==='options_sent'?offeredComplement(before,now()):null,data:{...before.data,availabilityProposal:resolved.proposal||null,...(broadened?{rememberedAssetId:'',exclusiveAsset:false}:{})}};
   }
   for(const message of (prepared.messages.length?prepared.messages:[{type:'text',text:prepared.text}])){const latest=(await sessionRef.get()).data();if(newerHumanAction(latest,prepared)){suppressed=true;break;}sentIds.push(await send({phone:prepared.phone,...message}));
    if(searchReference&&message.type==='text'&&String(message.text||'').includes(searchReference.url))catalogDelivered=true;}const metaMessageId=sentIds.at(-1)||'';
   if(suppressed){const batch=db.batch();batch.set(eventRef,{state:sentIds.length?'sent':'ignored',reason:'human-priority-before-send',metaMessageId,updatedAt:now()},{merge:true});batch.delete(row.ref);if(catalogDelivered)batch.set(sessionRef,{serviceCatalogs:{[searchService]:searchReference}},{merge:true});await batch.commit();if(searchService&&!internalRevalidation)await recordCatalogQuality(db,eventRef,searchService,catalogDelivered?'catalogSent':'humanPriority',now());continue;}
   const measured=prepared.knowledgeRef&&metaMessageId&&learningAllowed({phone:prepared.phone},env);
   const batch=db.batch();batch.set(eventRef,{state:'sent',metaMessageId,updatedAt:now(),...(measured?{knowledgeRef:prepared.knowledgeRef,knowledgeTopic:prepared.knowledgeTopic}:{})},{merge:true});batch.set(sessionRef,{lastError:'',deliveryStatus:'sent',updatedAt:now(),...(prepared.checkoutFeedback&&metaMessageId?{checkoutFeedbackAt:now()}: {})},{merge:true});if(catalogDelivered)batch.set(sessionRef,{serviceCatalogs:{[searchService]:searchReference}},{merge:true});
   batch.delete(row.ref);await batch.commit();
   if(opportunity&&metaMessageId)try{
    const {captureOpportunity}=await import('./opportunities.mjs');
    await captureOpportunity(db,opportunity,now());
   }catch{console.warn('[lead-bot-opportunity] capture-failed');}
   if(measured)try{await captureLearningExchange(db,aiEventSnap.data(),env,hash,now());}catch{console.warn('[lead-bot-learning] faq capture failed');}
   if(searchService&&!internalRevalidation)await recordCatalogQuality(db,eventRef,searchService,catalogDelivered?'catalogSent':searchOutcome==='catalogSent'?'deliveryFailed':searchOutcome||'technicalError',now());
   if(prepared.commercialQuality)console.info('[lead-bot-quality]',prepared.commercialQuality);
  }catch(error){
   if(catalogDelivered)try{await sessionRef.set({serviceCatalogs:{[searchService]:searchReference}},{merge:true});}catch{}
   if(searchService&&!internalRevalidation)await recordCatalogQuality(db,eventRef,searchService,catalogDelivered?'catalogSent':'deliveryFailed',now());
   await db.runTransaction(async tx=>{
    const current=await tx.get(sessionRef),s=current.data()||{},
     definitive=error?.definitiveRejection===true&&sentIds.length===0,
     noExplicitHandoff=!prepared.handoff&&!prepared.automationHandoff&&prepared.attemptedSession?.mode!=='human',
     humanTookOver=newerHumanAction(s,prepared),
     restoreBot=definitive&&noExplicitHandoff&&!humanTookOver;
    const attempted=prepared.attemptedSession||s,leadId=s.leadId||`lead-bot-${sid}-${attempted.cycle||s.cycle||1}`,leadRef=db.collection('leads').doc(leadId),leadSnap=await tx.get(leadRef),diagnostic=restoreBot?deliveryDiagnostic(error):sentIds.length?`Se entregó parte de la respuesta antes del rechazo. ${deliveryDiagnostic(error)}`:deliveryDiagnostic(error);
    if(!leadSnap.exists)tx.set(leadRef,{...leadProjection(attempted,prepared.phone,attempted.profileName||s.profileName,new Date(now()).toISOString()),createdAt:new Date(now()).toISOString(),botSessionId:sid,lastDeliveryError:diagnostic});
    if(restoreBot){
     // Conserva los datos y la etapa que calculó el flujo para el mensaje entrante.
     // Así, el siguiente mensaje del lead continúa desde el contexto más reciente.
     const base=prepared.attemptedSession||prepared.previousSession||freshSession(),restored={...base,phone:prepared.phone,profileName:attempted.profileName||s.profileName||'',leadId,mode:'bot',lastError:diagnostic,deliveryStatus:'rejected',updatedAt:now(),leaseOwner:owner,leaseUntil:now()+45000};
     tx.set(eventRef,{state:'failed',deliveryError:{http:error.metaHttp,code:error.metaCode,subcode:error.metaSubcode,details:error.metaDetails||error.metaMessage||'',fbtraceId:error.fbtraceId||''},lastError:diagnostic,updatedAt:now()},{merge:true});
     tx.set(sessionRef,restored);tx.set(leadRef,{lastDeliveryError:diagnostic,deliveryStatus:'rejected',updatedAt:new Date(now()).toISOString()},{merge:true});tx.delete(row.ref);return;
    }
    tx.set(eventRef,{state:'uncertain',lastError:diagnostic,updatedAt:now()},{merge:true});tx.set(sessionRef,{mode:'human',lastError:diagnostic,deliveryStatus:sentIds.length?'partial':'uncertain',updatedAt:now()},{merge:true});tx.delete(row.ref);
   });
  }
 }
 const remaining=await sessionRef.collection('inbox').limit(1).get();if(!remaining.empty)throw new Error('more-pending');
 }finally{await db.runTransaction(async tx=>{const snap=await tx.get(sessionRef);if(snap.data()?.leaseOwner===owner)tx.set(sessionRef,{leaseUntil:0,leaseOwner:''},{merge:true});});}
}
