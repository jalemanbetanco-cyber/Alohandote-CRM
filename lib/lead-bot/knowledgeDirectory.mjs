// Only customer-facing fields already used by the catalogue. No guides, bookings or documents.
import {catalogProfile,catalogPhotoSources,catalogHttps,catalogMaps} from '../../src/modules/catalog/catalogCore.mjs';
import {VEHICLE_FEATURES} from '../../src/modules/catalog/vehicleCore.mjs';
import {rentable,carFee} from '../../src/modules/leadBot/carAvailabilityCore.mjs';
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export const publicText=v=>typeof v==='string'&&!/\b(?:clave|contrasena|password|pin|codigo|caja de seguridad|token|cedula de identidad\s*[:=]\s*\d)\b/i.test(norm(v))?v.trim().slice(0,240):'';
const words=v=>norm(v).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const alias=(n,a)=>{const x=words(a);return x.length>=3&&(' '+words(n)+' ').includes(' '+x+' ');};
const positiveFields=[['wifi','Wi-Fi'],['ac','Aire acondicionado'],['equippedKitchen','Cocina equipada'],['hotWater','Agua caliente'],['coffeeMaker','Cafetera'],['microwave','Microondas'],['airFryer','Air fryer'],['iron','Plancha'],['sofaBed','Sofá cama'],['bedding','Ropa de cama'],['elevator','Ascensor'],['washer','Lavadora'],['dryer','Secadora']];
const amount=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
function project(a,service,approval){
 const car=service==='car',profile=car?{}:catalogProfile(a);
 const base=Number(car?a.dailyRentalRate:a.nightlyRate),fee=car?carFee(a):Number(a.cleaningFee??0);
 const priceVerified=amount(base)&&base>0&&amount(fee)&&approval.rate===base&&approval.cleaning===fee;
 const explicitlyRecorded=Number(car?(a.passengerCapacity||a.maxPassengers||a.passengers||a.seats||a.capacity):profile.capacity);
 const fields=car?VEHICLE_FEATURES:positiveFields;
 return {id:a.id,name:publicText(a.name),model:car?publicText(a.model):'',brand:car?publicText(a.brand):'',residence:car?'':publicText(a.residence),location:publicText(car?a.commercialLocation:profile.location),mapsUrl:catalogMaps(car?a.mapsUrl:profile.mapsUrl),
  capacity:Number.isInteger(explicitlyRecorded)&&explicitlyRecorded>0?explicitlyRecorded:null,
  transmission:car?publicText(a.transmission):'',fuel:car?publicText(a.fuelType):'',
  pool:!car&&profile.pool===true,parking:!car&&profile.parking===true,
  checkIn:car?'':publicText(profile.checkIn),checkOut:car?'':publicText(profile.checkOut),
  features:fields.filter(([key])=>a[key]===true).map(([key,label])=>({key,label})),
  rooms:!car&&Number.isInteger(Number(a.rooms))&&Number(a.rooms)>0?Number(a.rooms):null,
  bathrooms:!car&&Number.isInteger(Number(a.bathrooms))&&Number(a.bathrooms)>0?Number(a.bathrooms):null,
  video:catalogHttps(car?a.tourVideoUrl:profile.videoUrl),photo:catalogPhotoSources(a).map(catalogHttps).find(Boolean)||'',
  price:priceVerified?{base,fee,currency:car?'EUR':'USD'}:null};
}
export async function readApprovedDirectory(db,service,settings){
 if(settings?.mode!=='auto'||!Array.isArray(settings.approved)||!settings.approved.length||settings.approved.length>50)return [];
 const approved=settings.approved.filter(a=>typeof a.id==='string'&&a.id&&!a.id.includes('/')).slice(0,50);
 const collection=db.collection(service==='car'?'vehicles':'accommodations');
 const docs=await Promise.all(approved.map(async a=>({approval:a,doc:await collection.doc(a.id).get()})));
 return docs.flatMap(({approval,doc})=>{
  const a=doc.data();if(!a||a.active===false||(service==='car'&&!rentable(a)))return [];
  const item=project({...a,id:approval.id},service,approval);return item.name?[item]:[];
 });
}
const genericNameWords=new Set('res residencia residencial edificio conjunto torre apartamento apartamentos apto aptos alojamiento alojamientos suite suites lecheria barcelona puerto cruz guanta nueva vehiculo vehiculos auto autos carro carros automatico automatica sincronico sincronica manual plateado negro gris oscuro dorado blanco azul rojo tiene piscina estacionamiento wifi internet aire acondicionado planta electrica precio alquiler modelo marca'.split(' '));
const distinctive=v=>words(v).split(' ').filter(x=>!genericNameWords.has(x)&&(/^[a-z]{4,}$/.test(x)||/^[a-z]+\d+[a-z0-9]*$/.test(x)));
export function matchingAssets(items,n,selectedId='',allowSingleton=false){
 const query=new Set(words(n).split(' '));
 const scored=items.map(i=>{
  if(alias(n,i.name))return [i,1000+words(i.name).length];
  const full=[i.model,i.residence].filter(a=>alias(n,a));
  if(full.length)return [i,500+Math.max(...full.map(a=>words(a).length))];
  const tokens=new Set([i.name,i.model,i.residence,i.brand].flatMap(distinctive));
  const count=[...tokens].filter(x=>query.has(x)).length;
  return [i,count];
 });
 const best=Math.max(0,...scored.map(x=>x[1]));
 if(best)return scored.filter(x=>x[1]===best).map(x=>x[0]);
 if(selectedId){const selected=items.find(x=>x.id===selectedId);if(selected)return [selected];}
 return allowSingleton&&items.length===1?items:[];
}
export function assetFacts(item,topics,service,n){
 const car=service==='car',facts=[],pending=[];
 for(const topic of topics){let fact='';
  switch(topic){
   case 'location':fact=item.location?'📍 Ubicación: '+item.location+'.':'';if(item.mapsUrl)fact+=(fact?'\n':'')+'🗺️ '+item.mapsUrl;break;
   case 'pool':case 'parking':if(!car&&item[topic])fact='Cuenta con '+(topic==='pool'?'piscina':'estacionamiento')+'.';break;
   case 'capacity':if(item.capacity)fact='Capacidad: '+item.capacity+' personas.';break;
   case 'transmission':case 'fuel':if(item[topic])fact=(topic==='transmission'?'Transmisión: ':'Combustible: ')+item[topic]+'.';break;
   case 'checkIn':case 'checkOut':if(item[topic])fact=(topic==='checkIn'?'Entrada: ':'Salida: ')+item[topic]+' (hora de Venezuela).';break;
   case 'photos':fact=item.photo?'Te comparto una foto comercial.':'Puedo compartir las fotos al generar una propuesta, si están publicadas.';break;
   case 'video':fact=item.video?'🎥 Video comercial: '+item.video:'';break;
   case 'equipment':{const list=item.features.map(x=>x.label);if(car&&item.fuel)list.unshift('Combustible: '+item.fuel);if(car&&item.transmission)list.unshift('Transmisión: '+item.transmission);if(item.rooms)list.unshift(item.rooms+' habitación(es)');if(item.bathrooms)list.unshift(item.bathrooms+' baño(s)');if(list.length)fact='Equipamiento: '+list.join(', ')+'.';break;}
   case 'wifi':case 'ac':case 'hotWater':case 'washer':case 'dryer':case 'equippedKitchen':{const f=item.features.find(x=>x.key===topic);if(f)fact='Cuenta con '+f.label+'.';break;}
   case 'price':if(car&&/\b(?:viaje|viajar|recorrido)\b/.test(n))fact='Para viajes se requiere cotización especial según destino y duración.';else if(item.price&&/\b(?:por dia|diari[oa]|por noche|noche|tarifa|al dia)\b/.test(n)){const p=item.price;fact='Tarifa base: '+p.base.toFixed(2)+' '+p.currency+(car?' por día':' por noche')+'. '+(car?'Lavado y aspirado':'Limpieza')+': '+p.fee.toFixed(2)+' '+p.currency+' por servicio. El total y la disponibilidad dependen de las fechas solicitadas.';}break;
  }
  const names={pool:'la piscina',parking:'el estacionamiento',generator:'la planta eléctrica',pets:'la política de mascotas',wifi:'el Wi-Fi',ac:'el aire acondicionado',hotWater:'el agua caliente',washer:'la lavadora',dryer:'la secadora',equippedKitchen:'la cocina equipada',price:'el precio total sin las fechas',video:'el video comercial',location:'la ubicación'};
  if(fact)facts.push(fact);else pending.push(names[topic]||'ese detalle');
 }
 if(pending.length)facts.push('Podemos verificar '+[...new Set(pending)].join(' y ')+' antes de reservar.');
 return facts;
}
