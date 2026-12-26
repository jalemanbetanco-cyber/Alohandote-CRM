// Spanish date/time intake. Deterministic extraction; confirmation remains mandatory.
export const CAR_QUOTE_PROMPT='Para cotizaciones y consultar disponibilidad, indícanos la fecha y hora en que deseas recibir y devolver el vehículo.\n\n*Ejemplo:* Recibirlo el 12/12/2026 a las 10:00 a. m. y devolverlo el 14/12/2026 a las 10:00 a. m.';
export const OLD_CAR_PROMPTS=[
 'Si necesitas una cotización, indícanos la fecha y hora en que deseas recibir el vehículo y la fecha y hora de devolución.\nEjemplo: retiro 12/12/2026 a las 10:00 am y devolución 14/12/2026 a las 10:00 am.',
 'Si necesitas una cotización, indícanos la fecha y hora de recepción del vehículo y la fecha y hora de devolución. Ejemplo: 12/12/2026 10:00 am al 14/12/2026 10:00 am.'
];
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const months={enero:1,ene:1,febrero:2,feb:2,marzo:3,mar:3,abril:4,abr:4,mayo:5,may:5,junio:6,jun:6,julio:7,jul:7,agosto:8,ago:8,septiembre:9,setiembre:9,sept:9,sep:9,octubre:10,oct:10,noviembre:11,nov:11,diciembre:12,dic:12};
const monthPattern=Object.keys(months).sort((a,b)=>b.length-a.length).join('|');
const weekdays={domingo:0,lunes:1,martes:2,miercoles:3,jueves:4,viernes:5,sabado:6};
const pad=v=>String(v).padStart(2,'0');
function iso(year,month,day){const d=new Date(Date.UTC(year,month-1,day));return d.getUTCFullYear()===year&&d.getUTCMonth()===month-1&&d.getUTCDate()===day?`${year}-${pad(month)}-${pad(day)}`:'';}
const addDays=(value,n)=>new Date(Date.parse(value+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const toParts=value=>value.split('-').map(Number);
function dateTokens(text,today,previous,service='car'){
 const year=Number(today.slice(0,4)),tokens=[];
 const put=(match,value,extra={})=>tokens.push({index:match.index,end:match.index+match[0].length,value,...extra});
 // ISO and day/month with optional year, including two-digit years.
 const numeric=/\b(\d{4})-(\d{2})-(\d{2})\b|\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b/g;
 for(const m of text.matchAll(numeric)){const rawYear=m[1]||m[6];const y=rawYear?(rawYear.length===2?2000+Number(rawYear):Number(rawYear)):year;put(m,m[1]?iso(y,Number(m[2]),Number(m[3])):iso(y,Number(m[5]),Number(m[4])),{explicitYear:!!rawYear,month:m[1]?Number(m[2]):Number(m[5]),day:m[1]?Number(m[3]):Number(m[4])});}
 const occupied=m=>tokens.some(t=>m.index<t.end&&m.index+m[0].length>t.index);
 const named=new RegExp(`\\b(\\d{1,2})\\s*(?:de\\s+)?(${monthPattern})\\.?(?:\\s+(?:de\\s+)?(\\d{4}))?\\b`,'g');
 for(const m of text.matchAll(named))if(!occupied(m))put(m,iso(Number(m[3]||year),months[m[2]],Number(m[1])),{explicitYear:!!m[3],month:months[m[2]],day:Number(m[1])});
 // "del 12 al 14 de diciembre", "desde el 3 hasta el 7/12".
 const shared=new RegExp(`(?<![:\\d/.-])\\b(?:del?\\s+|desde\\s+(?:el\\s+)?)?(\\d{1,2})\\s+(?:al|a|y(?:\\s+(?:salida|salgo|checkout))?(?:\\s+el)?|hasta(?:\\s+el)?)\\s+(\\d{1,2})\\s*(?:de\\s+)?(${monthPattern})(?:\\s+(?:de\\s+)?(\\d{4}))?\\b`,'g');
 for(const m of text.matchAll(shared)){
  const index=m.index+m[0].indexOf(m[1]);if(/\b(?:a\s+las?|alas?|las?)\s*$/.test(text.slice(Math.max(0,index-12),index)))continue;if(tokens.some(t=>index>=t.index&&index<t.end))continue;
  tokens.push({index,end:index+m[1].length,value:iso(Number(m[4]||year),months[m[3]],Number(m[1])),explicitYear:!!m[4],month:months[m[3]],day:Number(m[1])});
 }
 const sharedNumeric=/(?<![:\d/.-])\b(?:del?\s+|desde\s+(?:el\s+)?)?(\d{1,2})\s+(?:al|a|hasta(?:\s+el)?)\s+(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/g;
 for(const m of text.matchAll(sharedNumeric)){const index=m.index+m[0].indexOf(m[1]);if(/\b(?:a\s+las?|alas?|las?)\s*$/.test(text.slice(Math.max(0,index-12),index)))continue;if(!tokens.some(t=>index>=t.index&&index<t.end))tokens.push({index,end:index+m[1].length,value:iso(Number(m[4]||year),Number(m[3]),Number(m[1])),explicitYear:!!m[4],month:Number(m[3]),day:Number(m[1])});}
 // Infer only a stated month. Preserve explicit years, same-month past dates and relative dates.
 if(service==='car'){
  const currentMonth=Number(today.slice(5,7));
  for(const token of tokens){
   if(!token.explicitYear && token.month>=1 && token.month<currentMonth){
    token.value=iso(year+1,token.month,token.day);
   }
  }
 }
 const explicit=tokens.find(t=>t.month&&t.value);const context=explicit?.value||previous.startDate||today;const contextualMonth=Number(context.slice(5,7)),contextualYear=Number(context.slice(0,4));
 for(const m of text.matchAll(/\bel\s+(\d{1,2})\b/g))if(!occupied(m))put(m,iso(contextualYear,contextualMonth,Number(m[1])),{month:contextualMonth,day:Number(m[1]),explicitYear:false});
 for(const m of text.matchAll(/(?<![:\d/.-])\b(?:del?\s+)?(\d{1,2})\s+(?:al|hasta(?:\s+el)?)\s+(\d{1,2})\b/g)){
  const startIndex=m.index+m[0].indexOf(m[1]),endIndex=m.index+m[0].lastIndexOf(m[2]);
  for(const [index,day]of [[startIndex,m[1]],[endIndex,m[2]]])if(!/\b(?:a\s+las?|alas?|las?)\s*$/.test(text.slice(Math.max(0,index-12),index))&&!tokens.some(t=>index>=t.index&&index<t.end))tokens.push({index,end:index+day.length,value:iso(contextualYear,contextualMonth,Number(day)),month:contextualMonth,day:Number(day),explicitYear:false});
 }
 const relative=/\b(pasado\s+manana|hoy|manana|domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/g;
 for(const m of text.matchAll(relative)){
  if(occupied(m))continue;
  // In "10 de la mañana", mañana is a time period, not tomorrow.
  if(m[1]==='manana'&&/(?:de|por)\s+la\s*$/.test(text.slice(Math.max(0,m.index-10),m.index)))continue;
  const token=m[1];let value;
  if(token==='hoy')value=today;else if(token==='manana')value=addDays(today,1);else if(token.startsWith('pasado'))value=addDays(today,2);
  else{let delta=(weekdays[token]-new Date(today+'T00:00:00Z').getUTCDay()+7)%7;if(/proximo\s*$/.test(text.slice(Math.max(0,m.index-10),m.index))&&delta===0)delta=7;value=addDays(today,delta);}
  put(m,value,{weekday:Object.hasOwn(weekdays,token),relative:!Object.hasOwn(weekdays,token)});
 }
 tokens.sort((a,b)=>a.index-b.index);
 const unique=[];
 for(const token of tokens){const prior=unique.at(-1);const between=prior?text.slice(prior.end,token.index):'';
  if(prior&&(prior.relative||prior.weekday||token.relative||token.weekday)&&/^[\s,]*(?:(?:dia|el|es|de)[\s,]*)*$/.test(between)){
   if(prior.value&&token.value&&prior.value!==token.value){unique.conflict={first:prior.value,second:token.value};}
   if(prior.value===token.value){unique[unique.length-1]={...prior,...token,index:prior.index,end:token.end};continue;}
  }
  unique.push(token);
 }
 return unique;
}
function timeTokens(text){
 const tokens=[];
 const put=(m,h,min,suffix,ambiguous=false)=>{
  suffix=norm(suffix||'').replace(/[.\s]/g,'');
  if(suffix&&(!h||h>12)){tokens.push({index:m.index,end:m.index+m[0].length,error:'Indícame una hora válida, incluyendo si es a. m. o p. m.'});return;}
  if(suffix)h=h%12+(['pm','tarde','noche'].includes(suffix)?12:0);
  if(suffix==='medianoche')h=0;
  tokens.push({index:m.index,end:m.index+m[0].length,value:h>=0&&h<24&&min>=0&&min<60?`${pad(h)}:${pad(min)}`:'',ambiguous});
 };
 // Consume the complete noon/midnight expression before numeric and standalone tokens.
 // "12 del mediodía" is one time, not a bare 12 plus a second time "mediodía".
 const occupied=m=>tokens.some(t=>m.index<t.end&&m.index+m[0].length>t.index);
 for(const m of text.matchAll(/\b(?:12(?::00)?|doce)\s+(?:(?:del|de(?:\s+la|\s+el)?|al)\s+)?(medio\s*dia|media\s*noche)\b/g)){
  put(m,m[1].replace(/\s/g,'')==='mediodia'?12:0,0,'');
 }
 const explicit=/\b(\d{1,2})(?::(\d{2}))\s*(a\s*\.?\s*m\.?|p\s*\.?\s*m\.?|(?:de|por)\s+la\s+(?:manana|tarde|noche))?|\b(\d{1,2})\s*(a\s*\.?\s*m\.?|p\s*\.?\s*m\.?|(?:de|por)\s+la\s+(?:manana|tarde|noche))\b/g;
 for(const m of text.matchAll(explicit)){if(occupied(m))continue;let suffix=m[3]||m[5]||'';if(suffix.includes('manana'))suffix='am';else if(suffix.includes('noche')&&Number(m[1]||m[4])===12)suffix='medianoche';else if(suffix.includes('tarde')||suffix.includes('noche'))suffix='pm';put(m,Number(m[1]||m[4]),Number(m[2]||0),suffix);}
 for(const m of text.matchAll(/\b(mediodia|medianoche)\b/g))if(!tokens.some(t=>m.index<t.end&&m.index+m[0].length>t.index))put(m,m[1]==='mediodia'?12:0,0,'');
 for(const m of text.matchAll(/\b(?:a\s+las?|alas?)\s+(\d{1,2})(?:\s+(y\s+media|y\s+cuarto))?\b/g))if(!tokens.some(t=>m.index<t.end&&m.index+m[0].length>t.index))put(m,Number(m[1]),m[2]?.includes('media')?30:m[2]?15:0,'',Number(m[1])<=12);
 return tokens.sort((a,b)=>a.index-b.index);
}
function targetAt(text,index,service){
 const anchors=[...text.slice(0,index).matchAll(/\b(entrada|ingreso|llegada|checkin|salida|salgo|checkout|recepcion|recibirlo|recibir|recibo|retiro|retirarlo|retirar|recogerlo|recoger|recogida|inicio|desde|devolucion|devolverlo|devolver|devolveria|devuelvo|regreso|regresarlo|regresaria|lo entrego|lo entregaria|entregarlo|hasta|fin)\b/g)];
 const last=anchors.at(-1)?.[1];if(!last)return '';if(service!=='lodging'&&['salida','salgo'].includes(last))return 'start';
 return /^(salida|salgo|checkout|devol|devuel|regres|lo entreg|entregarlo|hasta|fin)/.test(last)?'end':'start';
}
// Speech recognition often returns written-out day numbers or a bare day in a follow-up.
const dayWords={uno:1,una:1,un:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20,veintiuno:21,veintiun:21,veintidos:22,veintitres:23,veinticuatro:24,veinticinco:25,veintiseis:26,veintisiete:27,veintiocho:28,veintinueve:29,treinta:30,'treinta y uno':31,'treinta y un':31};
const dayWordPattern=Object.keys(dayWords).sort((a,b)=>b.length-a.length).join('|');
function spokenDateText(input,previous,service){
 let t=norm(input);
 // Only normalize date-shaped phrases, never passenger counts or prices.
 t=t.replace(new RegExp('\\b('+dayWordPattern+')(?=\\s+(?:de\\s+)?(?:'+monthPattern+')\\b)','g'),w=>String(dayWords[w]));
 t=t.replace(new RegExp('\\b(el|del|dia|al|hasta(?: el)?|desde(?: el)?)\\s+('+dayWordPattern+')\\b','g'),(_,label,w)=>label+' '+dayWords[w]);
 t=t.replace(/\b(?:el\s+)?dia\s+(\d{1,2})\b/g,'el $1');
 t=t.replace(new RegExp('\\b(devolucion(?: seria| es)?|(?:lo )?(?:devuelvo|devolveria|regresaria|entregaria)|(?:lo )?regreso)\\s+(?:el\\s+)?('+dayWordPattern+'|\\d{1,2})(?![\\d:/])\\b','g'),(_,label,w)=>label+' el '+(Number(w)||dayWords[w]));
 // A bare day is safe only when the sole missing booking field is the return date.
 if(service==='car'&&previous.startDate&&!previous.endDate&&previous.deliveryTime&&previous.returnTime){
  const bare=t.match(new RegExp('^(?:(?:el|dia|para el|seria el)\\s+)?(\\d{1,2}|'+dayWordPattern+')[.!?, ]*$'));
  if(bare)t='devolucion el '+(Number(bare[1])||dayWords[bare[1]]);
 }
 return t;
}
export function parseNaturalRequest(input,{now=new Date(),previous={},service='car'}={}){
 const words={una:1,un:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12};
 if(service==='car'){
  const plain=norm(input).replace(/\s+/g,' ').trim();
  // Preserve the pending hour across WhatsApp corrections such as "Am*".
  if(previous.ambiguousTime&&/^\**\s*(?:[ap]\s*\.?\s*m\.?|(?:de|por) la (?:manana|tarde|noche))\s*\**[.! ]*$/.test(plain))
   input=plain.replace(/\*/g,'').trim();
  // Two clocks followed by their labels, rather than prefixed by them.
  const pair=plain.match(/^(.+?)\s+(?:recibir|recepcion|retiro|recoger)[, ]+(.+?)\s+(?:entrega|entega|devolucion|devolver|entregar)[.! ]*$/);
  if(pair)input='retiro '+pair[1]+' devolucion '+pair[2];
  const rel=plain.match(/\b(?:al (?:dia siguiente|siguiente dia|otro dia)|el (?:dia siguiente|siguiente dia|otro dia)|un dia despues|24 horas despues)\b/);
  if(rel&&!/\b(?:no|excepto|quizas|o)\b/.test(plain)){
   const before=plain.slice(0,rel.index).replace(/\b(?:y |para )?(?:lo )?(?:devuelvo|devolver|entrego|entregar|devolucion|regreso|hasta)\s*$/,'').trim();
   const after=plain.slice(rel.index+rel[0].length).replace(/^[, ]+|[.! ]+$/g,'');
   if(!before||/^(?:y|seria|para|la|lo|se lo)$/.test(before)||/\b(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo|hoy|manana|retiro|recibir|recoger)\b|\d/.test(before)){
    const pickup=before?parseNaturalRequest(before,{now,previous,service}):{data:previous};
    if(pickup.error)return pickup;
    const base={...pickup.data};
    if(!base.startDate)return {data:base,error:'¿Qué día y a qué hora retirarías el vehículo?',recognized:true};
    if(!Number.isFinite(Date.parse(base.startDate+'T00:00:00Z')))return {data:base,error:'¿Qué fecha de retiro deseas consultar?',recognized:true};
    base.endDate=addDays(base.startDate,1);
    if(after||rel[0]==='24 horas despues')delete base.returnTime;
    if(base.ambiguousTime==='returnTime'){delete base.ambiguousTime;delete base.ambiguousHour;}
    const same=/^(?:a )?(?:la )?misma hora$/.test(after)||(!after&&rel[0]==='24 horas despues');
    if(same&&base.deliveryTime)base.returnTime=base.deliveryTime;
    if(after&&!same){
     const clock=parseNaturalRequest('devolucion '+after,{now,previous:base,service});
     if(clock.carDateKeys?.length||clock.data.startDate!==base.startDate||clock.data.endDate!==base.endDate)
      return {data:{...previous},error:'¿Qué fecha y hora exactas prefieres para devolver el vehículo?',recognized:true};
     if(clock.error)return {...clock,carContext:true};
     if(clock.data.returnTime)base.returnTime=clock.data.returnTime;
    }
    return {data:base,recognized:true,error:'',carContext:true,carDateKeys:['endDate']};
   }
  }
 }
 const clockInput=service==='car'?norm(input).replace(/\b(devuelvo|devolver|devolucion|regreso)\s+(?=\d{1,2}\s*(?:[ap]\s*\.?\s*m\b|de la (?:tarde|manana|noche)))/g,'$1 a las '):input;
 let text=spokenDateText(clockInput,previous,service).replace(/\b(una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(?=\s+(?:de|por)\s+la\s+(?:manana|tarde|noche))/g,w=>String(words[w])).replace(/\b(a las?|las?)\s+(una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/g,(_,prefix,w)=>prefix+' '+words[w]).replace(/\b(\d{1,2})\s+y\s+(media|cuarto)(?=\s+(?:de|por)\s+la)/g,(_,hour,part)=>hour+':'+(part==='media'?'30':'15'));
 if(service==='car'){
  text=text.trim().replace(/\b([ap])\s*\.?\s*m\b\.?/g,'$1m')
   .replace(/(\d)\s*([ap])\s*\.?\s*m\b\.?/g,'$1$2m')
   .replace(/\b(una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(?=\s+(?:[ap]m|y (?:media|cuarto))\b)/g,w=>String(words[w]))
   .replace(/\b(\d{1,2})\s+y\s+(media|cuarto)\b/g,(_,h,m)=>h+':'+(m==='media'?'30':'15'))
   .replace(/\b(\d{1,2})[.](\d{2})(?=\s*[ap]m\b)/g,'$1:$2')
   .replace(/(\d)\s+(?:de la |en la |por la )?madrugada\b/g,'$1 am')
   .replace(/(\d)\s+en la (tarde|noche|manana)\b/g,'$1 de la $2');
  if(previous.deliveryTime&&/^(?:(?:lo )?(?:devuelvo|devolver|devolucion) )?(?:a )?(?:la )?misma hora[.!]?$/.test(text)){const data={...previous,returnTime:previous.deliveryTime};delete data.ambiguousTime;delete data.ambiguousHour;return {data,error:'',recognized:true};}
  if(previous.startDate&&previous.endDate&&/^(?:[1-9]|1[0-2])$/.test(text))text='a las '+text;
 }
 const today=new Date(new Date(now).getTime()-4*3600000).toISOString().slice(0,10),data={...previous};
 if(previous.ambiguousTime&&previous.ambiguousHour&&/^(?:(?:de|por)\s+la\s+)?(manana|tarde|noche|am|pm)[.!]?$/.test(text)){const period=text.match(/manana|tarde|noche|am|pm/)[0];let [hour,minute]=previous.ambiguousHour.split(':').map(Number);hour=hour%12+(['tarde','noche','pm'].includes(period)?12:0);data[previous.ambiguousTime]=pad(hour)+':'+pad(minute);delete data.ambiguousTime;delete data.ambiguousHour;return {data,error:'',recognized:true};}
 const dates=dateTokens(text,today,previous,service),times=timeTokens(text);let error='';
 if(service==='car'){
  for(const t of times){
   const raw=text.slice(t.index,t.end).trim();
   if(t.value&&/^(?:[1-9]|1[01]):[0-5]\d$/.test(raw))t.ambiguous=true;
  }
 }
 // In an accommodation request, a month/day without a year means the next upcoming occurrence.
 // This avoids assigning January or February in the past when the client means the coming year.
 if(service==='lodging'){
  for(const token of dates){
   if(!token.value||token.explicitYear||!token.month)continue;
   const previousValue=token.key==='endDate'?previous.endDate:previous.startDate;
   if(previousValue)continue;
   if(token.value<today){const [y]=toParts(token.value);token.value=iso(y+1,token.month,token.day);}
  }
 }
 if(dates.conflict)return {data,error:`Veo dos fechas distintas: ${dates.conflict.first.split('-').reverse().join('/')} y ${dates.conflict.second.split('-').reverse().join('/')}. ¿Cuál deseas consultar?`,recognized:true};
 function assign(tokens,kind){
  const first=kind==='Date'?'startDate':'deliveryTime',second=kind==='Date'?'endDate':'returnTime';
  if(tokens.length>2){error=kind==='Date'?'Recibí más de dos fechas. ¿Cuál corresponde a la entrada y cuál a la salida?':'Recibí más de dos horas. ¿Cuál corresponde a la recepción y cuál a la devolución?';return;}
  tokens.forEach((t,i)=>{
   let target=targetAt(text,t.index,service);
   // Without a new label, a second date/time in the same message is the return.
   if(tokens.length===2&&i===1&&target===targetAt(text,tokens[0].index,service))target='end';
   if(service==='car'&&!target&&kind==='Date'&&tokens.length===1&&t.value===previous.startDate&&!previous.deliveryTime&&times.length===1&&!/\b(?:devolucion|devuelvo|entrego|regreso|hasta|mismo dia)\b/.test(text))target='start';
   if(!target&&kind==='Time'&&tokens.length===1&&previous.ambiguousTime)target=previous.ambiguousTime==='returnTime'?'end':'start';
   if(!target)target=tokens.length===2?(i?'end':'start'):!data[first]?'start':!data[second]?'end':'start';
   const key=target==='end'?second:first;
   if(t.ambiguous&&t.value){delete data[key];data.ambiguousTime=key;data.ambiguousHour=t.value;error=`¿La hora de ${target==='end'?'devolución':'recepción'} es ${Number(t.value.slice(0,2))}:${t.value.slice(3)} a. m. o p. m.?`;return;}
   if(!t.value||t.error){delete data[key];error=t.error||(kind==='Date'?'No pude reconocer esa fecha. Indícame el día y el mes para revisarla.':'No pude reconocer esa hora. Indícame nuevamente el horario, por favor.');return;}
   data[key]=t.value;t.key=key;
  });
 }
 assign(dates,'Date');
 const endToken=dates.find(t=>t.key==='endDate');
 if(endToken&&data.startDate&&data.endDate){
  if(endToken.weekday)while(data.endDate<data.startDate)data.endDate=addDays(data.endDate,7);
  if(endToken.month&&!endToken.explicitYear){const [y,month]=toParts(data.startDate);data.endDate=iso(y+(endToken.month<month?1:0),endToken.month,endToken.day);}
 }
 assign(times,'Time');
 if(service==='car'&&times.length===2&&times.every(t=>t.ambiguous)){
  delete data.ambiguousTime;delete data.ambiguousHour;
  error='¿Me confirmas ambas horas con a. m. o p. m.? Por ejemplo, recepción a las 4 p. m. y devolución a las 5 p. m.';
 }
 // A direct AM/PM clarification only fills the specific ambiguous slot.
 if(!times.length&&previous.ambiguousTime){const period=/\b(manana|tarde|noche|am|pm)\b/.exec(text);if(period){error='Indícame también la hora; por ejemplo: 10 de la mañana.';}}
 if(!times.some(t=>t.ambiguous)&&times.some(t=>t.value&&!t.ambiguous)){delete data.ambiguousTime;delete data.ambiguousHour;}
 if(times.length===1&&times[0].value&&!times[0].ambiguous&&/\b(misma hora|ambos dias|ambas fechas|ambos a|ambas a)\b/.test(text)){data.deliveryTime=times[0].value;data.returnTime=times[0].value;}
 if(service==='car'&&dates.length&&!error)return {data,error,recognized:true,carDateKeys:dates.map(t=>t.key).filter(Boolean)};
 return {data,error,recognized:dates.length+times.length>0};
}
export function missingCarQuestion(data){
 const missing=[];
 if(!data.startDate)missing.push('la fecha de recepción');if(!data.deliveryTime)missing.push('la hora de recepción');if(!data.endDate)missing.push('la fecha de devolución');if(!data.returnTime)missing.push('la hora de devolución');
 return missing.length?'Para completar tu consulta, indícame '+(missing.length===1?missing[0]:missing.slice(0,-1).join(', ')+' y '+missing.at(-1))+'.':'';
}

// A narrowly scoped deterministic follow-up. Only when the sole missing field is
// the return date. It bypasses competing FAQ/AI interpretations for this turn.
export function canonicalCarReturn(event,session,now){
 if(!['text','button','interactive'].includes(event?.type||'text')||session?.mode!=='bot'||session.serviceKey!=='car'||!['car_quote','car_travel'].includes(session.stage)||session.travelAwaitingDestination===true)return '';
 const p=session.carPartial||{};
 if(!p.startDate||p.endDate||!p.deliveryTime||!p.returnTime||p.ambiguousTime)return '';
 const t=spokenDateText(event.text,p,'car').trim().replace(/[.!?,]+$/,'');
 const day='(?:\\d{1,2})',named='(?:'+monthPattern+')';
 const prefix='(?:(?:la devolucion(?: seria| es)?|devolucion(?: seria| es)?|(?:lo )?(?:devuelvo|devolveria|regreso|regresaria|entrego|entregaria)|para|seria)\\s+)?(?:el\\s+)?';
 const shape=new RegExp('^'+prefix+'(?:'+day+'(?:\\s+(?:de\\s+)?'+named+'(?:\\s+(?:de\\s+)?\\d{4})?)?|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?|\\d{4}-\\d{2}-\\d{2}|(?:pasado\\s+manana|hoy|manana|domingo|lunes|martes|miercoles|jueves|viernes|sabado))$');
 if(!shape.test(t))return '';
 const local=parseNaturalRequest(t,{now:new Date(now),previous:p});
 if(local.error||!local.data.endDate||local.data.startDate!==p.startDate||local.data.endDate<p.startDate)return '';
 return 'Devolución '+local.data.endDate;
}
