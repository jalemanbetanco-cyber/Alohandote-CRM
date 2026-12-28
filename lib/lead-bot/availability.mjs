import {findAlternatives,alternativeMessage,alternativeExpiry,alternativeFingerprint} from './alternatives.mjs';
import {CAR_QUOTE_PROMPT,OLD_CAR_PROMPTS} from '../../src/modules/leadBot/naturalDates.mjs';
import {storeImage,MAX_IMAGE_BYTES} from './media.mjs';
import {createHash} from 'node:crypto';
import {lodgingMatches} from '../../src/modules/leadBot/commercialPreferences.mjs';
import {catalogProfile,catalogQuery,catalogItem,catalogPhotoSources,catalogSnapshot,catalogHttps,catalogPrice} from '../../src/modules/catalog/catalogCore.mjs';
import {lodgingRows} from '../../src/modules/leadBot/availabilityCore.mjs';
export const settingsRef=(db,service='lodging')=>db.collection('leadBotAudit').doc(service==='car'?'car-availability-settings-v1':'availability-settings-v1');
const defaults={mode:'off',from:'',to:'',maxNights:30,maxOptions:6,icalMaxHours:4,origin:'https://alohandote-guias.vercel.app',phone:'584248639102',approved:[],revision:0};
export async function readAvailabilitySettings(db,service='lodging'){const d=(await settingsRef(db,service).get()).data();const prompt=String(d?.quotePrompt||'');return {...defaults,...d,quotePrompt:!prompt||OLD_CAR_PROMPTS.some(old=>old.replace(/\s+/g,' ').trim()===prompt.replace(/\s+/g,' ').trim())?CAR_QUOTE_PROMPT:prompt};}
export const rows=async(db,name)=>{const s=await db.collection(name).limit(2001).get();if(s.docs.length>2000)throw Error('collection-too-large');return s.docs.map(d=>({id:d.id||d.ref?.id,...d.data()}));};
// En fichas antiguas puede faltar uno de los dos límites. Un cero explícito nunca se omite.
function lodgingLimit(asset){
 const limits=[asset.maxCapacity];
 if(asset.commercialProfileVersion!==1)limits.push(asset.catalogDetails?.capacity);
 const values=limits.filter(v=>v!=null&&String(v).trim()!=='').map(v=>{
  if(typeof v==='number')return v;
  if(typeof v!=='string')return 0;
  const m=v.trim().match(/^(\d+)(?:\s*(?:a|[-–])\s*(\d+))?(?:\s*(?:personas?|hu[eé]spedes?|plazas?|pax))?$/i);
  if(!m||!Number(m[1])||(m[2]&&Number(m[2])<Number(m[1])))return 0;
  return Number(m[2]||m[1]);
 });
 return values.length&&values.every(v=>Number.isSafeInteger(v)&&v>0)?Math.min(...values):0;
}
function withLimit(asset){
 const maxCapacity=lodgingLimit(asset);
 return {...asset,maxCapacity,catalogDetails:{...asset.catalogDetails,capacity:maxCapacity}};
}
export async function availabilityAdmin(db,body,uid){
 const service=body.service||'lodging';if(!['lodging','car'].includes(service))throw Error('Servicio inválido.');const cars=service==='car',collection=cars?'vehicles':'accommodations';
 const rateOf=a=>cars?a.dailyRentalRate:a.nightlyRate,feeOf=a=>cars?(a.washVacuumFee??a.vehicleWashVacuumFee??a.lavadoAspirado??0):(a.cleaningFee??0),capacityOf=a=>cars?(a.passengerCapacity||a.maxPassengers||a.passengers||a.seats||a.capacity||5):lodgingLimit(a);
 if(body.action==='availabilityRead'){const [settings,assets]=await Promise.all([readAvailabilitySettings(db,service),rows(db,collection)]);return {settings,assets:assets.filter(a=>a.active!==false&&(!cars||((a.operationalRole||'rental')==='rental'&&a.rentable!==false&&a.commercialCalendarVisible!==false))).map(a=>({id:a.id,name:a.name||a.id,capacity:Number(capacityOf(a))||0,rate:Number(rateOf(a))||0,cleaning:Number(feeOf(a))||0,external:!cars&&!!(a.icalUrl||a.icalUrls?.some(Boolean))}))};}
 const value=body.settings||{},assets=await rows(db,collection);
 if(!['off','review','auto'].includes(value.mode))throw Error('Modo inválido.');
 if(value.mode!=='off'){
  const active=(await db.collection('leadBotAudit').doc('content-settings-v1').get()).data()?.active;
  const module=active?.modules?.[service];
  if(cars&&(active?.schema!==3||!module))throw Error('Publica el editor de servicios antes de activar Renta car.');
  if(!cars&&(active?.schema!==3||module?.mode!=='afterQuestions'||!module.questions.some(q=>q.type==='dates'&&q.required)||!module.questions.some(q=>q.type==='people'&&q.required)||module.questions.some(q=>q.handoffAfter)))throw Error('Publica Alojamientos con preguntas obligatorias separadas de Fechas y Personas, intervención después de preguntas y sin intervención anticipada por paso.');
 }
 const range=value.mode!=='off'?catalogQuery({startDate:value.from,endDate:value.to,people:1}):null;
 if(range&&range.nights>370)throw Error('El período supera un año. Usa los botones 6 meses o 1 año y vuelve a guardar.');
 for(const [key,min,max]of [['maxNights',1,90],['maxOptions',1,12],['icalMaxHours',1,6]])if(!Number.isInteger(Number(value[key]))||Number(value[key])<min||Number(value[key])>max)throw Error('Revisa los límites de búsqueda.');
 const origin=catalogHttps(value.origin);if(!origin||new URL(origin).pathname!=='/'||new URL(origin).search||new URL(origin).hash)throw Error('Indica el dominio HTTPS del CRM, sin rutas.');
 const phone=String(value.phone||'').replace(/\D/g,'');if(!/^\d{8,15}$/.test(phone))throw Error('Indica el WhatsApp comercial con código de país.');
 const ids=[...new Set(value.approved||[])];if(ids.length>100||ids.some(id=>!assets.some(a=>a.id===id)))throw Error('Selección de alojamientos inválida.');
 const approved=ids.map(id=>{const a=assets.find(a=>a.id===id),rate=catalogPrice(rateOf(a)),cleaning=catalogPrice(feeOf(a));if(!rate||cleaning===null||!Number(capacityOf(a)))throw Error('Completa tarifa, limpieza y capacidad de '+(a.name||id));return {id,rate,cleaning};});
 if(value.mode!=='off'&&!approved.length)throw Error('Autoriza al menos un alojamiento.');
 return db.runTransaction(async tx=>{const ref=settingsRef(db,service),snap=await tx.get(ref),old=snap.data()||{};if(Number(value.revision)!==Number(old.revision||0))throw Error('Otra persona guardó cambios. Vuelve a cargar.');const settings={...(cars?{quotePrompt:String(value.quotePrompt||'').trim().slice(0,1000)}:{}),mode:value.mode,from:value.from||'',to:value.to||'',maxNights:Number(value.maxNights),maxOptions:Number(value.maxOptions),icalMaxHours:Number(value.icalMaxHours),origin:new URL(origin).origin,phone,approved,revision:(old.revision||0)+1,editedAt:Date.now(),editedBy:uid};tx.set(ref,settings);return {settings};});
}
export function externalFresh(asset,settings,now){
 const urls=[...new Set([asset.icalUrl,...(Array.isArray(asset.icalUrls)?asset.icalUrls:[])].map(x=>String(x||'').trim()).filter(Boolean))];
 if(!urls.length)return true;
 if(asset.lastIcalSyncError)return false;
 return urls.every(url=>{const row=asset.icalSyncStatus?.find(x=>x.url===url);const at=Date.parse(row?.lastSyncAt||'');return row?.status==='correcto'&&Number.isFinite(at)&&at<=now+60000&&now-at<=settings.icalMaxHours*3600000;});
}
export const fallback=(diagnostic,proposal=null)=>({mode:'human',stage:'human',diagnostic,proposal,messages:[{type:'text',text:'Recibimos tus datos. Nuestro equipo revisará las opciones para esas fechas y continuará contigo.'}]});
// Las ciudades alternativas se identifican por el nombre o ubicación publicados.
const zoneText=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function destination(asset){
 const p=catalogProfile(asset);
 const text=zoneText([asset.name,asset.residence,p.location].join(' '));
 if(/\blecheria\b/.test(text))return 'lecheria';
 if(/\bbarcelona\b|\bnueva bna\b/.test(text))return 'barcelona';
 return '';
}
function zoneRank(asset,request){
 const prefs=request.preferences||{},zone=zoneText(prefs.location);
 if(!zone)return 0;
 if(zone==='barcelona'){
  const place=destination(asset);
  if(place===zone)return 0;
  if(place==='lecheria'&&prefs.allowNearby===true&&!prefs.onlyZone)return 1;
  return -1;
 }
 return lodgingMatches(asset,catalogProfile(asset),{preferences:{location:zone}})?0:-1;
}
function respectsRequest(asset,query,constraints,session){
 if(session.data.rememberedAssetId&&asset.id!==session.data.rememberedAssetId)return false;
 const profile=catalogProfile(asset);
 if(profile.capacity<query.people||zoneRank(asset,constraints)<0)return false;
 return lodgingMatches(asset,profile,{...constraints,preferences:{...constraints.preferences,location:''}});
}
function explainZones(items,rows,constraints){
 if(zoneText(constraints.preferences?.location)!=='barcelona')return '';
 const other=items.filter(i=>rows.some(a=>a.id===i.id&&zoneRank(a,constraints)===1)).length;
 if(!other)return '';
 const local=items.length-other;
 return local?'📍 Primero verás '+local+(local===1?' opción en Barcelona':' opciones en Barcelona')+' y luego '+other+(other===1?' alternativa en Lechería.':' alternativas en Lechería.')+'\n\n':'📍 Para esas fechas, las opciones que pude verificar están en Lechería, cerca de Barcelona.\n\n';
}
function logZoneExclusions(excluded){
 if(!excluded.length)return;
 const totals={};
 for(const row of excluded)totals[row.reason]=(totals[row.reason]||0)+1;
 console.info('[alohandote-zonas]',JSON.stringify(totals));
}
export async function resolveAvailability(db,{session,sid,eventId,settings,now=Date.now(),env=process.env}){
 // Read policy again: an administrator can disable automation during a queued search.
 settings=await readAvailabilitySettings(db);
 if(settings.mode==='off')return fallback('Búsqueda automática desactivada.');
 const query=catalogQuery({startDate:session.data.startDate,endDate:session.data.endDate,people:session.data.passengers});
 const today=new Date(now-4*3600000).toISOString().slice(0,10);
 if(query.startDate<today)return fallback('La fecha de entrada ya pasó.');
 if(query.startDate<settings.from||query.endDate>settings.to)return fallback(`Fechas fuera del período de tarifas autorizado (${settings.from} al ${settings.to}).`);
 if(query.nights>settings.maxNights)return fallback(`La estadía supera el máximo autorizado de ${settings.maxNights} noches.`);
 const [rawAssets,records]=await Promise.all([rows(db,'accommodations'),rows(db,'lodgingReservations')]);
 const constraints={preferences:session.data.lodgingPreferences||{},budget:session.data.lodgingBudget||null};
 const assets=rawAssets.map(withLimit);
 const excluded=[];
 for(const a of assets){
  const reason=a.active===false?'Inactivo':!a.maxCapacity?'Capacidad sin validar':a.maxCapacity<query.people?'Capacidad insuficiente':'';
  if(reason)excluded.push({id:a.id,name:a.name||a.id,reason});
 }
 const candidates=lodgingRows(assets,records,query).filter(a=>{
  if(respectsRequest(a,query,constraints,session))return true;
  excluded.push({id:a.id,name:a.name||a.id,reason:zoneRank(a,constraints)<0?'Fuera de zona':catalogProfile(a).capacity<query.people?'Capacidad comercial insuficiente':'Preferencias o alojamiento solicitado'});
  return false;
 }).sort((x,y)=>zoneRank(x,constraints)-zoneRank(y,constraints));
 const eligible=candidates.filter(a=>{const approval=settings.approved.find(x=>x.id===a.id);let reason='';if(!approval)reason='Sin autorización';else if(approval.rate!==Number(a.nightlyRate)||approval.cleaning!==Number(a.cleaningFee??0))reason='La tarifa cambió: requiere nueva autorización';else if(!externalFresh(a,settings,now))reason='Calendario externo desactualizado o con error';else if(!a.available)reason='Ocupado o bloqueo sin fechas válidas';if(reason)excluded.push({id:a.id,name:a.name||a.id,reason});return !reason;}); logZoneExclusions(excluded); // El límite se aplica después de validar las fotos.
 if(!eligible.length&&settings.mode==='review')return fallback('No hay opciones verificadas.',{status:'no-options',query,excluded,checkedAt:now});
 if(!eligible.length){
  const alternatives=assets.length*(records.length+1)>150000?[]:findAlternatives({service:'lodging',data:session.data,now,settings,eligible:data=>{
   let q;try{q=catalogQuery({startDate:data.startDate,endDate:data.endDate,people:data.passengers});}catch{return [];}
   if(q.startDate<today||q.startDate<settings.from||q.endDate>settings.to||q.nights>settings.maxNights)return [];
   return lodgingRows(assets,records,q).filter(a=>{
    const approval=settings.approved.find(x=>x.id===a.id);
    return (!data.rememberedAssetId||a.id===data.rememberedAssetId)&&lodgingMatches(a,catalogProfile(a),{preferences:data.lodgingPreferences||{},budget:data.lodgingBudget||null})&&a.available&&approval&&approval.rate===Number(a.nightlyRate)&&approval.cleaning===Number(a.cleaningFee??0)&&externalFresh(a,settings,now)&&catalogPhotoSources(a).some(x=>catalogHttps(x));
   });
  }});
  return {mode:'bot',stage:'options_empty',diagnostic:'No hay opciones verificadas para envío automático.',proposal:{status:'no-options',query,excluded,checkedAt:now,alternatives,alternativesExpiresAt:alternativeExpiry(now),alternativesFingerprint:alternativeFingerprint('lodging',session.data)},messages:[{type:'text',text:alternativeMessage('lodging',alternatives)}]};
 }
 const items=[];
 for(const asset of eligible){
  if(items.length>=settings.maxOptions)break;
  // Explicit sales projection. Never publish guests, locks, Wi-Fi or guest guides.
  const photos=[];
  for(const source of catalogPhotoSources(asset)){
   if(catalogHttps(source)){photos.push(catalogHttps(source));continue;}
   const match=source.match(/^data:image\/(?:jpeg|png);base64,([A-Za-z0-9+/=\r\n]+)$/i);
   if(match){const bytes=Buffer.from(match[1],'base64');if(bytes.length<=MAX_IMAGE_BYTES){try{const media=await storeImage(db,bytes,'bot188-sales');photos.push(new URL(media.path,settings.origin).href);}catch{/* Unsupported photos require manual preparation. */}}}
  }
  if(!photos.length){excluded.push({id:asset.id,name:asset.name,reason:'Sin fotos públicas HTTPS: publicar fotos desde el catálogo manual primero'});continue;}
  const item=catalogItem(asset,asset.totalPrice,photos);item.coverUrl=photos[0];items.push(item);
 }
 if(!items.length)return fallback('Las opciones no tienen fotos comerciales publicadas.',{status:'missing-photos',query,excluded,checkedAt:now});
 // Recheck after preparing photos, before creating the offer.
 const [latestAssets,latestRecords,latestSettings]=await Promise.all([rows(db,'accommodations'),rows(db,'lodgingReservations'),readAvailabilitySettings(db)]);
 if(latestSettings.revision!==settings.revision||latestSettings.mode!==settings.mode)return fallback('La autorización cambió durante la búsqueda.');
 const latest=lodgingRows(latestAssets.map(withLimit),latestRecords,query).filter(a=>respectsRequest(a,query,constraints,session));
 if(items.some(i=>{
   const row=latest.find(r=>r.id===i.id),approval=latestSettings.approved.find(r=>r.id===i.id),initial=eligible.find(r=>r.id===i.id);
   return !row||!approval||!initial||approval.rate!==row.nightlyRate||approval.cleaning!==row.cleaningFee||row.maxCapacity!==i.capacity||row.name!==initial.name||zoneRank(row,constraints)!==zoneRank(initial,constraints);
 }))return fallback('Cambió la autorización, tarifa o zona del alojamiento.');
 if(items.some(item=>{const a=latest.find(a=>a.id===item.id);return !a||!a.available||a.totalPrice!==item.finalPrice||!externalFresh(a,settings,now);}))return fallback('La disponibilidad o tarifa cambió al preparar la propuesta.');
 const snapshot=catalogSnapshot({query,currency:'USD',contactPhone:settings.phone,items});
 const token=createHash('sha256').update('bot188|'+sid+'|'+eventId).digest('hex').slice(0,36);
 const url=new URL(settings.origin);url.searchParams.set('catalogo',token);
 const expiresAt=now+2*3600000;
 const proposal={status:settings.mode==='auto'?'sent-options':'review',url:url.href,query,currency:'USD',items:items.map(a=>({id:a.id,name:a.name,finalPrice:a.finalPrice})),checkedAt:now,expiresAt,excluded};
 if(Buffer.byteLength(JSON.stringify(snapshot))>750000)throw Error('catalog-too-large');
 await db.collection('publicAvailabilityCatalogs').doc(token).set({...snapshot,createdAt:new Date(now).toISOString(),expiresAt:new Date(expiresAt).toISOString(),requiresConfirmation:true,source:'bot188'});
 if(settings.mode==='review')return fallback('Propuesta generada solo para revisión interna.',proposal);
 return {mode:'bot',stage:'options_sent',proposal,diagnostic:'',messages:[{type:'text',text:`${explainZones(items,latest,constraints)}🏠 Encontré *${items.length} ${items.length===1?'opción':'opciones'}* para *${query.people} ${query.people===1?'huésped':'huéspedes'}*, del *${query.startDate.split('-').reverse().join('/')} al ${query.endDate.split('-').reverse().join('/')}* (${query.nights} ${query.nights===1?'noche':'noches'}).\n\nConsulta las fotos, los detalles y el precio total, incluida la limpieza:\n🔗 ${url.href}\n\nElige la opción que más te guste y con gusto nuestro equipo continuará contigo, resolverá tus dudas y confirmará la disponibilidad antes de avanzar con la reserva.`}]};
}
