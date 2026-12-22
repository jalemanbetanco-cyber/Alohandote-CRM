// Deterministic preference extraction. Inventory matching remains the CRM's responsibility.
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
const words=/\b(?:automatic[oa]s?|aut|sincronic[oa]s?|manual(?:es)?|mt|at)\b/;
const auto=/\b(?:automatic[oa]s?|aut|at)\b/;
const manual=/\b(?:sincronic[oa]s?|manual(?:es)?|mt)\b/;
export function transmissionPreference(input,prior=''){
 const n=norm(input);
 if(/\b(?:cualquiera|indiferente|me da igual|ambas transmisiones|ambos tipos|no importa la transmision)\b/.test(n))return {value:'any',explicit:true,ambiguous:false};
 if(!words.test(n))return {value:prior,explicit:false,ambiguous:false};
 const negativeAuto=/\b(?:no quiero|no necesito|no me sirve|no puede ser|que no sea|sin)\s+(?:un |una |carro |vehiculo )?automatic[oa]s?\b/.test(n);
 const negativeManual=/\b(?:no quiero|no necesito|no me sirve|no puede ser|que no sea|sin)\s+(?:un |una |carro |vehiculo )?(?:sincronic[oa]s?|manual(?:es)?)\b/.test(n);
 if(negativeAuto&&!negativeManual)return {value:'manual',explicit:true,ambiguous:false};
 if(negativeManual&&!negativeAuto)return {value:'automatic',explicit:true,ambiguous:false};
 if(auto.test(n)&&manual.test(n)){
  const fallback=n.match(/\b(?:si no (?:hay|tienes|tienen)|si no consigues)\s+(?:un |una |carro |vehiculo )?(automatic[oa]s?|sincronic[oa]s?|manual(?:es)?)\s+(?:me sirve|acepto|puede ser|tambien me sirve|me sirve un|me sirve uno)\s+(?:un |una |carro |vehiculo )?(automatic[oa]s?|sincronic[oa]s?|manual(?:es)?)\b/);
  if(fallback){const value=auto.test(fallback[1])?'automatic':'manual',fallbackValue=auto.test(fallback[2])?'automatic':'manual';if(value!==fallbackValue)return {value,fallbackValue,explicit:true,ambiguous:false};}
  if(/\b(?:o|u|cualquiera|ambos|ambas)\b/.test(n))return {value:'any',explicit:true,ambiguous:false};
  const change=n.match(/\b(?:mejor|prefiero|ahora quiero|en vez de)\s+(?:un |una |carro |vehiculo )?(automatic[oa]s?|sincronic[oa]s?|manual(?:es)?)\b/);
  if(change)return {value:auto.test(change[1])?'automatic':'manual',explicit:true,ambiguous:false};
  return {value:prior,explicit:false,ambiguous:true};
 }
 // Questions about meaning, operation or equipment are not a preference.
 if(/\b(?:que significa|que diferencia|como funciona|que es|como se maneja)\b/.test(n))return {value:prior,explicit:false,ambiguous:false};
 return {value:auto.test(n)?'automatic':'manual',explicit:true,ambiguous:false};
}
export function travelScope(input,prior='unknown'){
 const n=norm(input);
 if(/\b(?:solo local|solo en la ciudad|dentro de la ciudad|uso local|no voy a viajar|ya no voy a viajar|ya no es para viajar|no voy a salir|no saldre de la ciudad|lo usare en lecheria|lo usare en barcelona|lo usare en puerto la cruz|lo usare en guanta)\b/.test(n))return 'local';
 if(/\b(?:viajes?|viajar|viajare|viajo|viajando|viajaremos|larga distancia|fuera de la ciudad|fuera del estado|salir del estado|recorrido largo|ir a caracas|ir a maturin|ir a cumana)\b/.test(n))return 'travel';
 return prior;
}
export function pendingCarFields(data={}){
 return Object.fromEntries(['startDate','endDate','deliveryTime','returnTime'].filter(k=>typeof data[k]==='string'&&data[k]).map(k=>[k,data[k]]));
}
const dateLabel=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')?x.split('-').reverse().join('/'):'';
export function carMissingMessage(data={},preference=''){
 const d=pendingCarFields(data),missing=[];
 if(!d.startDate)missing.push('la fecha de recepción');if(!d.deliveryTime)missing.push('la hora de recepción');
 if(!d.endDate)missing.push('la fecha de devolución');if(!d.returnTime)missing.push('la hora de devolución');
 if(!missing.length)return '';
 const prefix=preference==='automatic'?'Con gusto reviso vehículos automáticos. ':preference==='manual'?'Con gusto reviso vehículos sincrónicos. ':'';
 if(d.startDate&&d.endDate&&!d.deliveryTime&&!d.returnTime)return (prefix||'Perfecto, ')+'consultaremos del '+dateLabel(d.startDate)+' al '+dateLabel(d.endDate)+'.\n\n📅 ¿A qué hora deseas recibir y devolver el vehículo?';
 if(!Object.keys(d).length)return prefix+'📅 ¿Podrías indicarme la fecha y hora de recepción y devolución del vehículo?';
 return prefix+'Para completar tu consulta, indícame '+(missing.length===1?missing[0]:missing.slice(0,-1).join(', ')+' y '+missing.at(-1))+'.';
}
export const preferenceText=norm;
const knownModels=/\b(?:dongfeng\s+(?:a\s*60|s\s*30)|saipa(?:\s+quick)?|chery\s+arauca|a\s*60|s\s*30|quick|arauca)\b/;
// A model name is a search preference, not evidence of stock or a selected asset.
export function vehicleModelEnquiry(event){
 if(!['text','button','interactive'].includes(event?.type||'text'))return '';
 const n=norm(event?.text||event?.body);
 if(!knownModels.test(n)||/\b(?:apartamento|alojamiento|airbnb|apto|mi reserva|mi contrato|mi carro|mi auto|mi vehiculo|ya reserve|(?:ya )?pague|transferi|pago|abono|deposito|comprobante|garantia|no sirve|no funciona|no arranca|averia|falla|accidente|emergencia|reclamo|reembolso|cancelar|grua|asesor|humano|descuento|no quiero|no necesito|no me interesa|ya no|como funciona|que significa)\b/.test(n))return '';
 if(/\b(?:hoy|manana|fin de semana|(?:para|desde|del|el) \d{1,2}(?: \d{1,2}| de [a-z]+| al \d{1,2}))\b/.test(n))return 'dated';
 if(/\b(?:disponibles?|disponibilidad|tienes|tienen|tendras|hay|puedo alquilar|puedo rentar|cotizar)\b/.test(n))return 'availability';
 if(/^(?:(?:y|o|mejor) )?(?:(?:el|la|un|una) )?(?:dongfeng )?(?:s\s*30|a\s*60|saipa(?: quick)?|quick|(?:chery )?arauca) (?:sirve|me sirve|puede ser|aplica)(?: por favor)?$/.test(n))return 'candidate';
 return '';
}
export function modelPreference(input,prior='',aiModel=null){
 if(/^(?:(?:hola|y|por favor|quiero|ver|quiero ver|muestrame|mandame|enviame|pasame|dame) )*(?:todos los (?:modelos|carros|vehiculos)|todas las opciones de (?:carros|vehiculos|renta car))(?: disponibles)?(?: por favor)?$/.test(norm(input)))return '';

 const n=norm(input);
 if(/\b(?:cualquier modelo|cualquier carro|cualquier vehiculo|no importa el modelo|me da igual el modelo)\b/.test(n))return '';
 if(/\b(?:que diferencia|que significa|como funciona)\b/.test(n))return prior;
 const model=n.match(knownModels)?.[0];
 if(model)return model.replace(/\b([as])\s+(\d+)/g,'$1$2');
 // Model text is only a constraint; it never identifies a particular asset by itself.
 if(typeof aiModel==='string'&&/^[\p{L}\p{N} .-]{2,60}$/u.test(aiModel)&&n.includes(norm(aiModel)))return norm(aiModel);
 return prior;
}
export function vehicleMatches(asset,q={}){
 const t=norm(asset.transmission||'');
 const auto= /\b(?:automatic[oa]s?|at|cvt|automated|automatic)\b/.test(t);
 const manual=/\b(?:sincronic[oa]s?|manual(?:es)?|mt|manual)\b/.test(t);
 if(q.transmission==='automatic'&&(!auto||manual))return false;
 if(q.transmission==='manual'&&(!manual||auto))return false;
 if(q.modelPreference){
  const model=norm(q.modelPreference).replace(/\b([as])\s+(\d+)/g,'$1$2');
  const name=norm([asset.brand,asset.model,asset.name].filter(Boolean).join(' ')).replace(/\b([as])\s+(\d+)/g,'$1$2');
  if(!model.split(' ').every(t=>name.split(' ').includes(t)))return false;
 }
 return true;
}
export function carPassengerCount(text,prior=null){
 const n=norm(text),m=n.match(/\b(\d{1,2}|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(?:pasajeros?|personas?)\b/);
 const nums={un:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
 const count=m?(Number(m[1])||nums[m[1]]):null;
 return Number.isInteger(count)&&count>0&&count<=100?count:prior;
}
export function safeBudget(text,currency,prior=null){
 const n=String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 if(/\b(?:sin limite de presupuesto|no importa el precio|cualquier precio)\b/.test(n))return null;
 // Accept natural statements as well as a bare amount in response to a budget question.
 // Require both currency and scope; an unrelated date or amount cannot become a budget.
 const pattern=/(?:^\s*|\b(?:hasta|maximo(?:\s+de)?|no\s+mas\s+de|(?:mi\s+)?presupuesto(?:\s+(?:es|seria|esta|ronda))?(?:\s+(?:de|en))?|menos\s+de|puedo\s+pagar(?:\s+hasta)?|dispongo\s+de|tengo\s+un\s+presupuesto(?:\s+de)?)\s*[:=]?)\s*(?:(€|usd|eur|us\$|\$)\s*)?(\d+(?:[.,]\d{1,2})?)\s*(€|euros?|eur|usd|dolares?|us\$|\$)?\s*(por\s+dia|al\s+dia|diarios?|por\s+noche|cada\s+noche|la\s+noche|en\s+total|total|por\s+toda\s+la\s+estadia|por\s+todo\s+el\s+alquiler)\b/g;
 const values=[];
 for(const m of n.matchAll(pattern)){
  const unit=m[1]||m[3]||'',value=Number(m[2].replace(',','.'));
  const curr=/€|eur|euro/.test(unit)?'EUR':/usd|dolar|\$/.test(unit)?'USD':'';
  const scope=/dia|noche|diario/.test(m[4])?'unit':'total';
  if(curr===currency&&Number.isFinite(value)&&value>0)values.push({amount:value,scope,currency:curr});
 }
 if(!values.length)return prior;
 if(values.some(v=>v.amount!==values[0].amount||v.scope!==values[0].scope))return prior;
 return values[0];
}
export function lodgingPreferences(text,prior={}){
 const n=norm(text),p={...prior};
 if(/\b(?:sin piscina|no necesito piscina|no importa la piscina|indiferente la piscina)\b/.test(n))delete p.pool;
 else if(/\b(?:con piscina|que tenga piscina|necesito piscina|busco piscina)\b/.test(n))p.pool=true;
 if(/\b(?:sin estacionamiento|no necesito estacionamiento|no importa el estacionamiento)\b/.test(n))delete p.parking;
 else if(/\b(?:con estacionamiento|con parking|con puesto de estacionamiento|que tenga estacionamiento)\b/.test(n))p.parking=true;
 const location=n.match(/\b(?:en|para|a)\s+(lecheria|barcelona|puerto la cruz|guanta)\b/)?.[1];
 if(location){
  p.location=location;
  p.allowNearby=location==='barcelona';
  p.onlyZone=false;
 }
 if(p.location==='barcelona'&&/\b(solo|solamente|exclusivamente|unicamente|nada mas|obligatoriamente|estrictamente|indispensable|debe ser|tiene que ser|sin alternativas|no en lecheria|no quiero lecheria|descarta lecheria|excepto lecheria)\b/.test(n)){
  p.onlyZone=true;p.allowNearby=false;
 }
 if(p.location==='barcelona'&&/\b(tambien puede ser lecheria|acepto lecheria|puede ser otra zona)\b/.test(n)){
  p.onlyZone=false;p.allowNearby=true;
 }
 if(/\b(?:cualquier zona|cualquier ubicacion|no importa la zona)\b/.test(n))delete p.location;
 return p;
}
export function lodgingMatches(asset,profile,q={}){
 const p=q.preferences||{};
 if(p.pool===true&&profile.pool!==true)return false;
 if(p.parking===true&&profile.parking!==true)return false;
 if(p.location&&!norm([asset.name,asset.residence,profile.location].filter(Boolean).join(' ')).includes(norm(p.location)))return false;
 const b=q.budget;if(b?.currency==='USD'&&b.amount>0){const value=b.scope==='unit'?Number(asset.nightlyRate):asset.totalPrice;if(!Number.isFinite(value)||value>b.amount)return false;}
 return true;
}
// Explicit relative changes are resolved only against the existing schedule.
export function relativeCarTime(input,previous={}){
 const n=norm(input),m=n.match(/\b(\d{1,2}|una|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+horas?\s+(mas tarde|despues|mas temprano|antes)\b/);
 if(!m)return null;
 const returnSlot=/\b(?:devolucion|devolver|devolveria|devolverlo|devuelvo|entregaria al final)\b/.test(n),startSlot=/\b(?:recepcion|recibir|recibiria|recoger|retiro|retirar|retiraria)\b/.test(n);
 if(returnSlot===startSlot)return {error:'¿Quieres cambiar la hora de recepción o la de devolución?'};
 const k=returnSlot?'returnTime':'deliveryTime',d=returnSlot?'endDate':'startDate';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(previous[d]||'')||!/^([01]\d|2[0-3]):[0-5]\d$/.test(previous[k]||''))return {error:'Indícame la fecha y hora exactas que deseas utilizar.'};
 const nums={una:1,un:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
 const hours=Number(m[1])||nums[m[1]];
 if(!Number.isInteger(hours)||hours<1||hours>24)return {error:'Indícame la nueva fecha y hora exactas.'};
 const delta=/mas temprano|antes/.test(m[2])?-hours:hours,stamp=Date.parse(previous[d]+'T'+previous[k]+':00Z')+delta*3600000;
 const iso=new Date(stamp).toISOString();
 return {data:{...previous,[d]:iso.slice(0,10),[k]:iso.slice(11,16)},error:'',recognized:true};
}
