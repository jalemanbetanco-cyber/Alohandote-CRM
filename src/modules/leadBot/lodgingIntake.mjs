import {parseNaturalRequest} from './naturalDates.mjs';
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const numbers={cero:0,un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20};
const numeric=t=>norm(t).replace(new RegExp('\\b('+Object.keys(numbers).join('|')+')\\b','g'),w=>String(numbers[w]));
export const lodgingDateLabel=v=>v?.split('-').reverse().join('/')||'';
const addDays=(v,n)=>new Date(Date.parse(v+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export function lodgingAvailabilityEnquiry(input){
 const n=norm(input).replace(/\s+/g,' ');
 if(/\b(?:vendo|venden|vender|venta|compro|comprar|compra|largo plazo|contrato anual|estadia fija|mi (?:reserva|contrato|alojamiento|apartamento|apto|inmueble)|no (?:busco|quiero|necesito|hay)|ya no|problema|reclamo|cancelar|extender|prorrogar)\b/.test(n))return false;
 return /\b(?:tiene[ns]?|tendra[ns]?|tendria[ns]?|hay|habra|busco|necesito|quisiera) (?:disponibles? )?(?:(?:algun(?:[oa]s?)?|un(?:as?|os)?|otr[oa]s?) )?(?:inmuebles?|apartamentos?|aptos?|alojamientos?|hospedaje|habitaciones?)\b/.test(n);
}
export function lodgingGuestCount(input,{embedded=false}={}){
 const raw=norm(input),text=numeric(input);
 if(/\b\d+\s*(?:personas?|huesped(?:es)?)?\s*(?:o|u)\s*\d+\b/.test(text)||/\b\d{1,2}\s*[-–]\s*\d{1,2}\s*(?:personas?|huesped(?:es)?)\b/.test(text))return {count:NaN};
 if(/^(?:(?:somos|para|seria|soy)\s+)?1\s+sol[oa]\s+(?:persona|huesped)[.!]?$/.test(text))return {count:1,description:String(input)};
 if(/^(yo solo|solo yo|para mi|soy yo solo|yo sola|solo yo sola)[.!]?$/.test(raw))return {count:1,description:String(input)};
 if(/^(?:somos |para )?(?:una |1 )?pareja[.!]?$/.test(text))return {count:2,description:String(input)};
 const groups=[...text.matchAll(/\b(\d{1,3})\s*(adultos?|mayores?|ninos?|ninas?|menores?|bebes?)\b/g)];
 if(groups.length){
  if(!embedded&&/\d/.test(text.replace(/\b\d{1,3}\s*(?:adultos?|mayores?|ninos?|ninas?|menores?|bebes?|anos?|personas?|huesped(?:es)?)\b/g,'')))return {count:NaN};
  const rest=text.replace(/\b\d{1,3}\s*(?:adultos?|mayores?|ninos?|ninas?|menores?|bebes?|anos?)\b/g,'');if(/\b(adultos?|ninos?|ninas?|menores?|bebes?)\b/.test(rest))return {count:NaN};
  const total=groups.reduce((sum,m)=>sum+Number(m[1]),0);
  const declared=text.match(/\b(\d{1,3})\s*(personas?|huesped(?:es)?)\b/);
  if(declared&&Number(declared[1])!==total)return {count:NaN};
  return {count:total,description:embedded?groups.map(m=>m[0]).join(' y '):String(input)};
 }
 const direct=text.match(/^(?:(?:somos|seremos|para|seriamos|serian|vamos|iremos)\s+)?(\d{1,3})(?:\s+(?:personas?|huesped(?:es)?|pasajeros?))?[.!]?$/);
 if(direct&&(!embedded||/personas?|huesped|somos|seremos|seriamos|serian|vamos|iremos/.test(text)))return {count:Number(direct[1]),description:String(input)};
 if(embedded&&/\b(?:hoy|manana|esta noche)\b/.test(text)&&!/\b(?:somos|seremos|seriamos|personas?|huespedes|o|hasta|al)\b/.test(text)){
  const tail=text.match(/\bpara ([1-8])(?: por favor)?[.!?]*$/);
  if(tail)return {count:Number(tail[1]),description:tail[0]};
 }
 if(embedded){const explicit=text.match(/\b(\d{1,3})\s+(?:personas?|huesped(?:es)?)\b/)||text.match(/\b(?:somos|seremos|seriamos)\s+(\d{1,3})\b/);if(explicit)return {count:Number(explicit[1]),description:explicit[0]};}
 return {count:NaN};
}
export function lodgingConfirmation(data){
 const nights=Math.round((Date.parse(data.endDate+'T00:00:00Z')-Date.parse(data.startDate+'T00:00:00Z'))/86400000);
 return `📅 *Entrada:* ${lodgingDateLabel(data.startDate)}\n📅 *Salida:* ${lodgingDateLabel(data.endDate)} (${nights} ${nights===1?'noche':'noches'})\n👥 *Huéspedes:* ${data.passengers}\n\n¿Confirmas estos datos? Responde *Sí* o *No*.`;
}
// Relative lodging dates in Venezuela. Morning is a time qualifier.
export function conversationalNight(input,now=new Date(),previous={}){
 const t=norm(input).replace(/[¿?¡!.,]+/g,' ').replace(/\s+/g,' ').trim();
 if(!/\b(hoy|manana|esta noche)\b/.test(t))return null;
 if(/\b(no|ayer|lunes|martes|miercoles|jueves|viernes|sabado|domingo|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|dias|noches|semana|madrugada)\b/.test(t)||/\d/.test(t.replace(/\b\d+ (?:personas?|huespedes|adultos?|ninos?|habitaciones?|noche)\b/g,'').replace(/\bsomos \d+\b/g,'').replace(/\bpara [1-8]$/,'')))return null;
 const today=new Date(new Date(now).getTime()-14400000).toISOString().slice(0,10);
 const tomorrow=addDays(today,1);
 const clean=t.replace(/\b(?:en|por|de|a) la manana\b/g,' ').replace(/\s+/g,' ').trim();
 if(/\b(?:hoy|esta noche) o (?:para )?manana\b/.test(clean))return {error:'¿Prefieres entrar hoy o mañana? ¿Por cuántas noches?'};
 if(/^(?:y |tambien |puede ser |seria |mejor |para |de |desde |un apto |un apartamento |alojamiento |necesito |quiero |busco )*manana (?:para|hasta|al) (?:el )?(?:otro dia|dia siguiente|pasado manana)(?: para .+)?$/.test(clean)&&!/\bhoy\b/.test(t))
  return {startDate:tomorrow,endDate:addDays(today,2)};
 if(/\bpasado manana\b/.test(clean))return null;
 const dates=clean.match(/\b(?:manana|hoy)\b/g)||[];
 if(dates.join(' ')==='hoy manana'&&/\bhoy (?:para |pa |hasta |a |al |con salida |con salida el |salgo |y salgo |y salimos |y me voy |y salida |salida |es la entrada y |y saldre |entrego |y entrego |con salida para |y me retiro |y salir )manana\b/.test(clean))
  return {startDate:today,endDate:tomorrow};
 if(!dates.includes('manana')&&/\b(?:esta noche|(?:por |para )?la noche de hoy|solo por hoy|hoy (?:por |para )?(?:una sola|una|1) noche)\b/.test(clean)&&!/\b(?:salgo|salida|hasta|entrego|llego|ingreso|entro)\b/.test(clean))
  return {startDate:today,endDate:tomorrow};
 if(previous.startDate===today&&dates.length&&dates.every(d=>d==='manana')&&/\b(?:salgo|saldre|salida|me retiro|nos vamos|salimos|me voy|entrego)\b/.test(clean)&&!/\b(?:entrada|llego|entro|ingreso)\b/.test(clean))
  return {startDate:today,endDate:tomorrow};
 return null;
}
// Use the checkout month for "del 30 al 2 de enero". Reject impossible days.
export function shortStayRange(input,now=new Date(),previous={}){
 const n=norm(input).replace(/\s*\/\s*/g,'/').replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 const today=new Date(new Date(now).getTime()-14400000).toISOString().slice(0,10);
 const months='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
 const make=(y,m,d)=>{
  const value=new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10);
  return Number(value.slice(8))===d&&d>0?value:null;
 };
 const fail=()=>({recognized:true,error:'¿Me indicas la entrada y la salida con día y mes? Por ejemplo, del 30/12 al 02/01.',data:{}});
 const finish=(startDate,endDate)=>{
  if(!startDate||!endDate||startDate<today||endDate<=startDate)return fail();
  return {data:{startDate,endDate},error:'',recognized:true};
 };
 const pair=n.match(/\b(?:del?|desde el) (\d{1,2}) (?:al|hasta el) (\d{1,2})(?: (?:de )?([a-z]+)(?: (?:de )?(\d{4}))?)?$/);
 if(pair&&!/\d|\b(?:no|o|ayer|hoy|manana)\b/.test(n.slice(0,pair.index))){
  const first=+pair[1],last=+pair[2],month=months.indexOf(pair[3])+1;
  if(pair[3]&&!month)return null;
  if(first===last)return fail();
  const cross=first>last;
  if(cross&&(first<20||last>10))return fail();
  const m=month||Number(today.slice(5,7))+Number(cross);
  const y=Number(pair[4]||today.slice(0,4));
  let start=make(y,m-Number(cross),first),end=make(y,m,last);
  if(!pair[4]&&month&&start&&start<today&&month<Number(today.slice(5,7))){
   start=make(y+1,m-Number(cross),first);end=make(y+1,m,last);
  }
  return finish(start,end);
 }
 if(previous.startDate&&!previous.endDate&&!previous.dateChoice){
  const single=n.match(/^(?:(?:la )?salida (?:es )?|salgo )?(?:el )?(\d{1,2})(?:\/(\d{1,2})(?:\/(\d{2}|\d{4}))?)?$/);
  if(single){
   const [y,m,d]=previous.startDate.split('-').map(Number),day=+single[1],month=+single[2];
   if(single[2]&&(!month||month>12))return fail();
   const rollover=d>=20&&day<=10;
   const year=single[3]?Number(single[3].length===2?'20'+single[3]:single[3]):y+Number(m===12&&month===1);
   return finish(previous.startDate,make(year,month||m+Number(rollover),day));
  }
 }
 return null;
}
export function familyStay(input){
 const text=numeric(input).replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 const baby='(?:bebes?|ninos?|ninas?)';
 const age='(?: de (?:\\d{1,2}(?:[.,]\\d+| ?1\\s*/\\s*2| ?½)?(?: anos?| meses?)?(?: y medio)?))?';
 const m=text.match(new RegExp('^(?:somos |para |seremos )?(\\d{1,2})(?: (adultos?|personas?|huespedes?))? (y|mas|\\+|incluyendo|incluido|incluida|contando) (\\d{1,2}) ('+baby+')'+age+'$'));
 if(!m)return null;
 const total=+m[1],children=+m[4],included=/^(inclu|contando)/.test(m[3]);
 if(!total||!children||included&&total<children)return null;
 return {count:included?total:total+children,base:total,clarify:!included&&!m[2]?.startsWith('adult')&&m[3]==='y',description:String(input).trim()};
}
export function parseLodgingDates(input,{now=new Date(),previous={}}={}){
 const n=norm(input),base={startDate:previous.startDate,endDate:previous.endDate},today=new Date(new Date(now).getTime()-4*3600000).toISOString().slice(0,10);
 const brief=shortStayRange(input,now,previous);
 if(brief)return brief;
 if(familyStay(input)||/^(?:un |el |mi )?(?:bebe|nino|nina) de \d/.test(n))return {data:base,recognized:false,error:''};
 const night=conversationalNight(input,now,base);
 if(night)return night.error?{data:{},recognized:true,error:night.error}:finish(night);
 // Resolve an earlier distinction between date boundaries and nights stayed.
 if(previous.dateChoice&&/^(1|2)$/.test(n)){
  const {startDate,endDate}=previous.dateChoice;
  return finish({startDate,endDate:n==='2'?addDays(endDate,1):endDate});
 }
 if(previous.dateChoice&&/^(?:(?:son|serian|las)\s+)?2\s+noches?[.!]?$/.test(numeric(n)))return finish({startDate:previous.dateChoice.startDate,endDate:addDays(previous.dateChoice.endDate,1)});
 if(previous.dateChoice&&/^(?:(?:es|seria|la)\s+)?1\s+noche[.!]?$/.test(numeric(n)))return finish({...previous.dateChoice});
 if(previous.dateChoice&&/^(fechas|entrada y salida)$/.test(n))return finish({...previous.dateChoice});
 if(previous.dateChoice&&/^(noches|las noches)$/.test(n))return finish({startDate:previous.dateChoice.startDate,endDate:addDays(previous.dateChoice.endDate,1)});
 // Fechas de alojamiento en hora venezolana, incluso si el servidor ya cambió de día.
 const pair=n.match(/^(?:(?:entrada|ingreso|desde|para) )?hoy(?: (?:dia |el )?(\d{1,2}))?[, ]+(?:y |con )?(?:salida|salgo|hasta|al)(?: el)?[: ]+(\d{1,2})[.! ]*$/);
 if(pair){
  const day=Number(pair[2]);
  if(pair[1]&&Number(pair[1])!==Number(today.slice(-2)))return {recognized:true,data:{},error:'¿Me confirmas las fechas de entrada y salida con día y mes?'};
  const end=day>0&&day<=31&&Array.from({length:31},(_,i)=>addDays(today,i+1)).find(d=>Number(d.slice(-2))===day);
  if(!end||day===Number(today.slice(-2))||(day<Number(today.slice(-2))&&Number(today.slice(-2))<28))return {recognized:true,data:{startDate:today},error:'¿Qué día y mes deseas salir?'};
  return finish({startDate:today,endDate:end});
 }
 let source=typeof input==='string'?input.replace(/\b(\d{1,2})\\(\d{1,2})(?:\\(\d{4}))?\b/g,(_,d,m,y)=>d+'/'+m+(y?'/'+y:'')):input;
 if(/\b\d{1,2}\s*[-–]\s*\d{1,2}\s*(?:personas?|huesped(?:es)?)\b/.test(n))return {data:base,error:'Para mostrarte alojamientos con la capacidad adecuada, necesito un total exacto. ¿Cuántas personas se hospedarán?',recognized:true};
 if(/^\d{1,2}$/.test(n)&&!!base.startDate!==!!base.endDate){const reference=base.startDate||base.endDate;source=`${base.startDate?'salida':'entrada'} ${n}/${reference.slice(5,7)}/${reference.slice(0,4)}`;}
 const parsed=parseNaturalRequest(source,{now,previous:base,service:'lodging'});
 const data={startDate:parsed.data.startDate,endDate:parsed.data.endDate};
 if(parsed.error)return {data,error:parsed.error.replace('recepción','entrada').replace('devolución','salida'),recognized:parsed.recognized};
 const conjunction=/\b\d{1,2}\s+y\s+\d{1,2}\s+(?:de\s+)?(?:ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)/.test(n);
 const boundaries=/\b(entrada|salida|ingreso|llegada|salgo|checkin|checkout)\b/.test(n);
 const nightsOnly=/\bnoches?\b/.test(n)&&!/\b(?:\d+|una|un|dos|tres|cuatro|cinco|seis|siete)\s+noches?\b/.test(n);
 if(conjunction&&!boundaries&&data.startDate&&data.endDate&&data.endDate!==addDays(data.startDate,1))return {data:{},error:'Para consultar disponibilidad, necesito la fecha de entrada y la fecha de salida. ¿Cuáles serían? Si buscas noches no consecutivas, indícame cada fecha por separado.'};
 if(data.startDate&&data.endDate&&!boundaries&&nightsOnly){data.endDate=addDays(data.endDate,1);}
 else if(conjunction&&!boundaries&&data.startDate&&data.endDate){
  if(data.endDate!==addDays(data.startDate,1))return {data:{},error:'Para consultar disponibilidad, necesito la fecha de entrada y la fecha de salida. ¿Cuáles serían? Si buscas noches no consecutivas, indícame cada fecha por separado.'};
  return {data:{dateChoice:data},error:`Para confirmar qué necesitas:\n1. Entrar el ${lodgingDateLabel(data.startDate)} y salir el ${lodgingDateLabel(data.endDate)} (1 noche).\n2. Alojarte las dos noches y salir el ${lodgingDateLabel(addDays(data.endDate,1))}.\n\nResponde *1* o *2*.`,recognized:true};
 }
 const duration=numeric(n).match(/\b(\d{1,2})\s+noches?\b/);
 if(duration&&data.startDate){const nights=Number(duration[1]);if(nights<1||nights>90)return {data,error:'¿Cuántas noches deseas hospedarte? Indícame un número entre 1 y 90.'};const exit=addDays(data.startDate,nights);if(data.endDate&&data.endDate!==exit)return {data:{startDate:data.startDate},error:'Las noches indicadas no coinciden con la fecha de salida. ¿Qué fecha de salida deseas consultar?'};data.endDate=exit;}
 return finish(data,parsed.recognized||!!duration);
 function finish(data,recognized=true){
  if(data.startDate&&data.startDate<today){delete data.startDate;return {data,error:'La fecha de entrada que indicaste ya pasó. ¿Qué nueva fecha deseas consultar?',recognized};}
  if(data.startDate&&data.endDate&&data.endDate<=data.startDate){delete data.endDate;return {data,error:'La salida debe ser posterior a la entrada. ¿Qué fecha de salida deseas indicar?',recognized};}
  if(!data.startDate)return {data,error:data.endDate?`Tengo como fecha de salida el ${lodgingDateLabel(data.endDate)}. ¿Qué día deseas ingresar?`:'¿Qué fechas deseas consultar? Indícame la entrada y la salida.',recognized};
  if(!data.endDate)return {data,error:`Tengo como fecha de entrada el ${lodgingDateLabel(data.startDate)}. ¿Qué día deseas salir?`,recognized};
  return {data,error:'',recognized};
 }
}
export function saveLodgingDates(session,module,dates){
 Object.assign(session.data,{startDate:dates.startDate,endDate:dates.endDate});
 const q=module.questions.find(q=>q.type==='dates');if(q)session.data.answers[q.id]={label:q.label,value:`${lodgingDateLabel(dates.startDate)} al ${lodgingDateLabel(dates.endDate)}`};
}
export function saveLodgingGuests(session,module,text,{embedded=false}={}){
 const q=module.questions.find(q=>q.type==='people');if(!q)return false;const guest=lodgingGuestCount(text,{embedded});
 if(!Number.isInteger(guest.count)||guest.count<q.min||guest.count>q.max)return false;
 session.data.passengers=guest.count;session.data.guestDescription=guest.description;session.data.answers[q.id]={label:q.label,value:String(guest.count)};return true;
}
