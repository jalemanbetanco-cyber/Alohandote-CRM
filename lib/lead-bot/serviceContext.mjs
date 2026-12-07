// Short-lived commercial context. Never store old catalogues, reservations, prices or private chat text.
const TTL=2*3600000;
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const services=['car','lodging'];
const dateOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const timeOk=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const count=v=>Number.isInteger(v)&&v>=1&&v<=100;
const safeText=(v,max)=>typeof v==='string'&&v.length<=max&&/^[\p{L}\p{N} .'-]+$/u.test(v)&&!/\b(?:clave|codigo|contrasena|pin|token)\b/.test(norm(v));
function budget(v,currency){return v?.currency===currency&&['unit','total'].includes(v.scope)&&typeof v.amount==='number'&&Number.isFinite(v.amount)&&v.amount>0?{currency,scope:v.scope,amount:v.amount}:null;}
function cleanData(service,data,now){
 const out={},today=new Date(now-4*3600000).toISOString().slice(0,10);
 // No reuse of past dates or a start/end pair with reversed chronology.
 for(const k of ['startDate','endDate'])if(dateOk(data[k])&&data[k]>=today)out[k]=data[k];
 if(dateOk(data.startDate)&&data.startDate<today){delete out.startDate;delete out.endDate;}
 if(out.startDate&&out.endDate&&(out.endDate<out.startDate||service==='lodging'&&out.endDate===out.startDate)){delete out.startDate;delete out.endDate;}
 if(service==='car'){
  for(const k of ['deliveryTime','returnTime'])if(timeOk(data[k]))out[k]=data[k];
  if(out.startDate&&out.deliveryTime&&Date.parse(out.startDate+'T'+out.deliveryTime+':00-04:00')<=now){delete out.startDate;delete out.endDate;delete out.deliveryTime;delete out.returnTime;}
  if(count(data.carPassengers))out.carPassengers=data.carPassengers;
  if(['automatic','manual','any'].includes(data.transmissionPreference))out.transmissionPreference=data.transmissionPreference;
  if(['automatic','manual'].includes(data.transmissionFallback)&&data.transmissionFallback!==out.transmissionPreference)out.transmissionFallback=data.transmissionFallback;
  if(safeText(data.modelPreference,60))out.modelPreference=data.modelPreference;
  const b=budget(data.carBudget,'EUR');if(b)out.carBudget=b;
  if(data.travelRequest===true){out.travelRequest=true;if(safeText(data.travelDestination,80))out.travelDestination=data.travelDestination;}
 }else{
  if(count(data.passengers))out.passengers=data.passengers;
  const p=data.lodgingPreferences||{},preferences={};
  if(p.pool===true)preferences.pool=true;if(p.parking===true)preferences.parking=true;
  if(['lecheria','barcelona','puerto la cruz','guanta'].includes(p.location))preferences.location=p.location;
  if(Object.keys(preferences).length)out.lodgingPreferences=preferences;
  const b=budget(data.lodgingBudget,'USD');if(b)out.lodgingBudget=b;
 }
 if(data.aiNeedsConfirmation===true)out.aiNeedsConfirmation=true;
 return out;
}
export function contextOf(session,now){
 const out={};
 for(const service of services){const rec=session.serviceContexts?.[service];if(rec&&Number.isFinite(rec.at)&&rec.at<=now&&now-rec.at<TTL){const data=cleanData(service,rec.data||{},now);if(Object.keys(data).length)out[service]={at:rec.at,data};}}
 return out;
}
export function captureContext(session,now){
 const contexts=contextOf(session,now),key=session.serviceKey;
 const last=Number(session.lastInboundAt||session.updatedAt||0);
 if(session.mode==='bot'&&services.includes(key)&&last>0&&last<=now&&now-last<TTL){
  const d=session.data||{},partial=key==='car'?session.carPartial:session.partial?.data;
  const data={...d,...(partial||{})};
  // A partially corrected date or time supersedes previous values; do not restore ambiguous hours.
  if(partial?.ambiguousTime)delete data[partial.ambiguousTime];
  if(key==='lodging'&&session.stage==='lodging_correct'&&session.lodgingCorrection)Object.assign(data,session.lodgingCorrection);
  const clean=cleanData(key,data,now);if(Object.keys(clean).length)contexts[key]={at:last,data:clean};else delete contexts[key];
 }
 return contexts;
}
export function explicitResume(event,session){
 if(session.mode!=='bot'||!['text','button','interactive'].includes(event.type||'text'))return '';
 const n=norm(event.text);
 // A resume is explicit and separate from a new query or booking operation.
 const m=n.match(/^(?:hola[,.! ]+)?(?:retomemos|retomar|quiero retomar|sigamos con|continuemos con|continuar con|volvamos a|volvamos al|volver a|volviendo a|volviendo al)\s+(?:(?:la|el|los|las|al|a la)\s+)?(?:(?:consulta|cotizacion)\s+(?:de|del|sobre)\s+)?(?:el\s+|la\s+)?(renta\s*car|rentacar|alquiler de vehiculos?|vehiculos?|carros?|autos?|alojamientos?|apartamentos?|aptos?|hospedaje)[.!? ]*$/);
 if(!m)return '';
 return /car|vehiculo|auto|alquiler/.test(m[1])?'car':'lodging';
}
export function sharedDateReference(n){return /\b(?:mismas fechas|esas fechas|estos dias|esas mismas fechas|mismos dias|esos mismos dias|esos dias|para esos dias|mismo periodo|misma estadia)\b/.test(n);}
export function sharedDatesOf(session,now){
 const last=Number(session.lastInboundAt||session.updatedAt||0);if(!last||last>now||now-last>=TTL)return null;
 const d=cleanData(session.serviceKey,{...session.data,...(session.carPartial||{}),...(session.partial?.data||{})},now);
 return d.startDate&&d.endDate?{startDate:d.startDate,endDate:d.endDate}:null;
}
export function restoreContext(base,service,record,content,now){
 const d=record?cleanData(service,record.data,now):{},m=content.modules?.[service];
 const next={...base,serviceKey:service,flowSchema:3,stage:'module',mode:'bot',data:{...d,service:m?.label||service,answers:{},...(base.data?.recurringGreetingShown?{recurringGreetingShown:true}:{})}};
 if(service==='car'){
  next.carPartial=Object.fromEntries(['startDate','endDate','deliveryTime','returnTime'].filter(k=>d[k]).map(k=>[k,d[k]]));
  // Existing travel stage might otherwise be lost on resume.
  if(d.travelRequest===true)next.stage='car_travel';
 }else{
  const dates=m?.questions?.find(q=>q.type==='dates'),people=m?.questions?.find(q=>q.type==='people');
  if(dates&&d.startDate&&d.endDate)next.data.answers[dates.id]={label:dates.label,value:d.startDate.split('-').reverse().join('/')+' al '+d.endDate.split('-').reverse().join('/')};
  if(people&&count(d.passengers)&&d.passengers>=people.min&&d.passengers<=people.max)next.data.answers[people.id]={label:people.label,value:String(d.passengers)};
 }
 return next;
}
