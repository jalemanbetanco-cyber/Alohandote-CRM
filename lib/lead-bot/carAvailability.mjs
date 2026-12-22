import {findAlternatives,alternativeMessage,alternativeExpiry,alternativeFingerprint} from './alternatives.mjs';
import {createHash} from 'node:crypto';
 // Use the CRM's existing maintenance policy rather than a duplicate approximation.
 import {isNonBlockingShortMaintenance} from '../../src/domain/maintenance.js';
import {readAvailabilitySettings,rows,fallback} from './availability.mjs';
import {storeImage,MAX_IMAGE_BYTES} from './media.mjs';
import {carRequest,carRows,carFee} from '../../src/modules/leadBot/carAvailabilityCore.mjs';
import {carCatalogItem} from '../../src/modules/catalog/vehicleCore.mjs';
import {catalogPhotoSources,catalogHttps,catalogSnapshot} from '../../src/modules/catalog/catalogCore.mjs';
import {explainCars} from './carSearchReview.mjs';
export async function resolveCarAvailability(db,{session,sid,eventId,now=Date.now()}){
 const settings=await readAvailabilitySettings(db,'car');if(settings.mode==='off')return fallback('Cotización automática Renta car desactivada.');
 let query;try{query=carRequest(session.data,new Date(now));}catch(e){return fallback(e.message);}
 const travel=query.travelRequest===true;
 if(travel&&!query.travelDestination)return fallback('Falta confirmar el destino del viaje.');
 const noOptions=(diagnostic,excluded=[],alternatives=[])=>({mode:'bot',stage:'options_empty',diagnostic,proposal:{status:'no-options',assetType:'cars',query,excluded,checkedAt:now,alternatives,alternativesExpiresAt:alternativeExpiry(now),alternativesFingerprint:alternativeFingerprint('car',session.data)},messages:[{type:'text',text:alternativeMessage('car',alternatives)}]});
 if(query.startDate<settings.from||query.endDate>settings.to)return fallback(`Renta car: solicitud fuera del período autorizado (${settings.from} al ${settings.to}).`);
 if(query.days>settings.maxNights)return fallback(`Renta car: supera el máximo autorizado de ${settings.maxNights} días.`);
 const load=()=>Promise.all([rows(db,'vehicles'),rows(db,'reservations'),rows(db,'transferBookings')]);
 const [assets,records,transfers]=await load(),excluded=[];
 const eligibleFor=q=>carRows(assets,records,transfers,q,{isNonBlockingShortMaintenance}).filter(a=>{if(session.data.rememberedAssetId&&a.id!==session.data.rememberedAssetId)return false;const approval=settings.approved.find(x=>x.id===a.id);let reason='';if(!approval)reason='Sin autorización';else if(approval.rate!==Number(a.dailyRentalRate)||approval.cleaning!==carFee(a))reason='La tarifa cambió: requiere autorización';else if(!a.available)reason='Reserva, mantenimiento, traslado o bloqueo sin datos suficientes';if(reason)excluded.push({id:a.id,name:a.name||a.id,reason});return !reason;});
 let eligible=eligibleFor(query);
 if(!eligible.length&&query.transmissionFallback){
  query={...query,preferredTransmission:query.transmission,transmission:query.transmissionFallback,transmissionFallback:''};
  eligible=eligibleFor(query);
 }
 if(!eligible.length){
  const candidates=carRows(assets,records,transfers,query,{isNonBlockingShortMaintenance}).filter(a=>!session.data.rememberedAssetId||a.id===session.data.rememberedAssetId);
  const uncertain=candidates.some(a=>a.availabilityUncertain);
  const pendingApproval=candidates.some(a=>a.available&&(!settings.approved.some(x=>x.id===a.id)||settings.approved.some(x=>x.id===a.id&&(x.rate!==Number(a.dailyRentalRate)||x.cleaning!==carFee(a)))));
  if(uncertain||pendingApproval){
   const diagnostic=uncertain?'Renta car: registro sin vehículo asignado; disponibilidad requiere revisión.':'Renta car: vehículo libre requiere autorización comercial o actualización de tarifa.';
   return {...fallback(diagnostic,{status:'review',query,excluded,checkedAt:now}),messages:[{type:'text',text:'Gracias por los datos. Necesito verificar algunas opciones con nuestro equipo antes de enviarte una propuesta. No quiero darte información incorrecta sobre la disponibilidad.'}]};
  }
  if(settings.mode==='review')return fallback('Renta car: sin coincidencias verificadas.',{status:'no-options',query,excluded,checkedAt:now});
  const alternatives=assets.length*(records.length+transfers.length+1)>150000?[]:findAlternatives({service:'car',data:session.data,now,settings,eligible:data=>{
   let q;try{q=carRequest(data,new Date(now));}catch{return [];}
   if(q.startDate<settings.from||q.endDate>settings.to||q.days>settings.maxNights)return [];
   // Same hourly engine, maintenance policy, authorizations and rates as the normal catalogue.
   return carRows(assets,records,transfers,q,{isNonBlockingShortMaintenance}).filter(a=>{
    const approval=settings.approved.find(x=>x.id===a.id);
    return (!data.rememberedAssetId||a.id===data.rememberedAssetId)&&a.available&&!a.availabilityUncertain&&approval&&approval.rate===Number(a.dailyRentalRate)&&approval.cleaning===carFee(a)&&catalogPhotoSources(a).some(x=>catalogHttps(x));
   });
  }});
  return noOptions('Renta car: sin coincidencias verificadas.',excluded,alternatives);
 }
 const items=[];
 for(const asset of eligible){
  if(items.length>=settings.maxOptions)break;
  const photos=[];
  for(const source of catalogPhotoSources(asset)){
   if(catalogHttps(source)){photos.push(catalogHttps(source));continue;}
   const match=source.match(/^data:image\/(?:jpeg|png);base64,([A-Za-z0-9+/=\r\n]+)$/i);
   if(match){const bytes=Buffer.from(match[1],'base64');if(bytes.length<=MAX_IMAGE_BYTES){try{const m=await storeImage(db,bytes,'bot189-car-sales');photos.push(new URL(m.path,settings.origin).href);}catch{}}}
  }
  if(!photos.length){excluded.push({id:asset.id,name:asset.name||asset.id,reason:'Sin fotos comerciales compatibles'});continue;}
  const item=carCatalogItem(asset,travel?null:asset.totalPrice,photos,{quotePending:travel});item.coverUrl=photos[0];items.push(item);
 }
 try{
  const review=explainCars({assets,records,transfers,query,settings,items,excluded,eligible,remembered:session.data.rememberedAssetId});
  excluded.splice(0,excluded.length,...review);
 }catch{console.warn('[car-review] diagnóstico incompleto');}
 if(!items.length)return fallback('Renta car: no hay vehículos verificados para cotización automática.',{status:'no-options',query,excluded,checkedAt:now});
 const [latestAssets,latestRecords,latestTransfers]=await load(),latestSettings=await readAvailabilitySettings(db,'car');
 if(latestSettings.revision!==settings.revision||latestSettings.mode!==settings.mode)return fallback('La autorización Renta car cambió durante la búsqueda.');
 const latest=carRows(latestAssets,latestRecords,latestTransfers,query,{isNonBlockingShortMaintenance});
 if(items.some(item=>{const a=latest.find(a=>a.id===item.id),approved=settings.approved.find(x=>x.id===item.id);return !a||!a.available||(!travel&&a.totalPrice!==item.finalPrice)||Number(a.dailyRentalRate)!==approved?.rate||carFee(a)!==approved?.cleaning;}))return fallback('La disponibilidad o tarifa Renta car cambió durante la búsqueda.');
 const timing={deliveryTime:query.deliveryTime,returnTime:query.returnTime};
 const snapshot=catalogSnapshot({query:{...query,rentalDays:query.days},currency:'EUR',contactPhone:settings.phone,items,assetType:'cars',quotePending:travel,travelDestination:query.travelDestination});
 const token=createHash('sha256').update('bot189-car|'+sid+'|'+eventId).digest('hex').slice(0,36),url=new URL(settings.origin);url.searchParams.set('catalogo',token);
 const expiresAt=now+2*3600000;
 const proposal={status:settings.mode==='auto'?'sent-options':'review',assetType:'cars',url:url.href,query,currency:'EUR',...(travel?{quotePending:true,travelDestination:query.travelDestination}:{}),items:items.map(a=>({id:a.id,name:a.name,finalPrice:a.finalPrice,...(travel?{quotePending:true}:{})})),excluded,checkedAt:now,expiresAt};
 if(Buffer.byteLength(JSON.stringify(snapshot))>750000)throw Error('catalog-too-large');
 await db.collection('publicAvailabilityCatalogs').doc(token).set({...snapshot,botTiming:timing,createdAt:new Date(now).toISOString(),expiresAt:new Date(expiresAt).toISOString(),requiresConfirmation:true,source:'bot189-car'});
 if(settings.mode==='review')return fallback('Propuesta Renta car generada para revisión interna.',proposal);
 const date=d=>d.split('-').reverse().join('/');
 const label=query.transmission==='automatic'?'automáticos':query.transmission==='manual'?'sincrónicos':'';
 const alternate=query.preferredTransmission?'No encontré opciones verificadas con tu transmisión preferida; te comparto la alternativa que autorizaste.\n\n':'';
 if(travel)return {mode:'bot',stage:'options_sent',proposal,diagnostic:'',messages:[{type:'text',text:`${alternate}🚘 Encontré *${items.length} ${items.length===1?'vehículo disponible':'vehículos disponibles'}* para tu viaje.\n\n📍 *Destino:* ${query.travelDestination}\n📅 *Recepción:* ${date(query.startDate)} a las ${query.deliveryTime}\n📅 *Devolución:* ${date(query.endDate)} a las ${query.returnTime}\n⏳ *Duración:* ${query.days} ${query.days===1?'día':'días'}.\n\nConsulta fotos y características${label?' de los vehículos '+label:''}. La tarifa especial del viaje se confirma por separado.\n\n🔗 ${url.href}\n\n*Elige el vehículo que prefieras y prepararemos la cotización para tu recorrido.*`}]};

 return {mode:'bot',stage:'options_sent',proposal,diagnostic:'',messages:[{type:'text',text:`🚘 Encontré *${items.length} ${items.length===1?'vehículo disponible':'vehículos disponibles'}*.\n\n📅 *Recepción:* ${date(query.startDate)} a las ${query.deliveryTime}\n📅 *Devolución:* ${date(query.endDate)} a las ${query.returnTime}\n\nConsulta las fotos, los detalles y el total del alquiler en euros, incluido el lavado y aspirado:\n🔗 ${url.href}\n\nEl total corresponde a ${query.days} ${query.days===1?'día':'días'} según el cómputo por fechas del CRM. El depósito en garantía y servicios adicionales se confirman por separado. Para viajes se requiere una tarifa especial.\n\nElige la opción que más te guste y nuestro equipo continuará contigo para confirmar disponibilidad y concretar la reserva.`}]};
}
