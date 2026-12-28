import {transmissionPreference,travelScope,carMissingMessage,pendingCarFields,modelPreference,vehicleModelEnquiry,carPassengerCount,safeBudget,lodgingPreferences,relativeCarTime} from './commercialPreferences.mjs';
import {shortStayRange,familyStay,conversationalNight,lodgingDateLabel as stayLabel,parseLodgingDates,lodgingAvailabilityEnquiry,lodgingGuestCount,lodgingConfirmation,saveLodgingDates,saveLodgingGuests as saveGuestsBase} from './lodgingIntake.mjs';
import {parseNaturalRequest,missingCarQuestion,CAR_QUOTE_PROMPT} from './naturalDates.mjs';
import {carRequest} from './carAvailabilityCore.mjs';
import {normalize,aliasMatches} from './config.mjs';
import {stepSession as legacyStep,freshSession as legacyFresh,requestSummary as legacySummary,leadProjection as legacyLead,extractDates,extractTimes} from './legacyFlow.mjs';
export {extractDates,extractTimes,vehicleModelEnquiry};
export const BOT_VERSION=201;
export const freshSession=legacyFresh;
const clean=v=>String(v||'').trim().slice(0,1500);
const dateLabel=v=>v?.split('-').reverse().join('/')||'';
const dateLabelDash=v=>v?.split('-').reverse().join('-')||'';
const monthNumbers={enero:1,febrero:2,marzo:3,abril:4,mayo:5,junio:6,julio:7,agosto:8,septiembre:9,setiembre:9,octubre:10,noviembre:11,diciembre:12};
const validDate=(year,month,day)=>{const d=new Date(Date.UTC(year,month-1,day));return d.getUTCFullYear()===year&&d.getUTCMonth()===month-1&&d.getUTCDate()===day?`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`:'';};
function flexibleLodgingDates(text,now=new Date()){
 const n=normalize(text),yearNow=new Date(now).getUTCFullYear();let m;
 const month='enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre';
 const ranges=[
  new RegExp(`\\b(?:del\\s+)?(\\d{1,2})\\s+(?:al|a)\\s+(\\d{1,2})\\s+de\\s+(${month})(?:\\s+(?:de\\s+)?(\\d{4}))?\\b`),
  new RegExp(`\\b(?:del\\s+)?(\\d{1,2})\\s+de\\s+(${month})\\s+(?:al|a)\\s+(\\d{1,2})\\s+de\\s+(${month})(?:\\s+(?:de\\s+)?(\\d{4}))?\\b`)
 ];
 if((m=n.match(ranges[0]))){const monthNum=monthNumbers[m[3]],year=Number(m[4]||yearNow);let endYear=year;if(Number(m[2])<Number(m[1])&&!m[4])endYear++;return [validDate(year,monthNum,Number(m[1])),validDate(endYear,monthNum,Number(m[2]))].filter(Boolean);}
 if((m=n.match(ranges[1]))){const firstMonth=monthNumbers[m[2]],secondMonth=monthNumbers[m[4]],year=Number(m[5]||yearNow);let endYear=year;if((secondMonth<firstMonth||secondMonth===firstMonth&&Number(m[3])<Number(m[1]))&&!m[5])endYear++;return [validDate(year,firstMonth,Number(m[1])),validDate(endYear,secondMonth,Number(m[3]))].filter(Boolean);}
 // También acepta rangos numéricos sin año, como 13/12 al 15/12.
 const numeric=[...n.matchAll(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/g)];
 if(numeric.length>=2){const [,d1,mo1,y1]=numeric[0], [,d2,mo2,y2]=numeric[1];const year1=Number(y1||yearNow);let year2=Number(y2||year1);if(!y2&&!y1&&Number(mo2)<Number(mo1))year2++;return [validDate(year1,Number(mo1),Number(d1)),validDate(year2,Number(mo2),Number(d2))].filter(Boolean);}
 return [];
}
const spokenNumbers={cero:0,un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20};
// Family statements with an explicit first-person traveler and spouse.
function familyCount(text){
 const n=normalize(text);
 if(/\b(?:sin|excepto|o|quizas|tal vez|posiblemente)\b/.test(n))return null;
 const m=n.match(/\b(?:voy|viajo|ire|viajare|me voy|me quedo|me quedare)\b.*\bcon mi (?:esposa|esposo|pareja) y mis? (\d{1,2}|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez) (?:hijos?|hijas?|ninos?|ninas?)\b/)||
 n.match(/\bmi (?:esposa|esposo|pareja) y (?:mis? )?(\d{1,2}|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez) (?:hijos?|hijas?|ninos?|ninas?) y yo\b/);
 if(!m||/\b(?:abuelos?|amigos?|hermanos?|primos?|padres?|tios?|tambien|ademas)\b/.test(n))return null;
 const children=Number(m[1])||spokenNumbers[m[1]];return Number.isInteger(children)&&children>0?2+children:null;
}
function saveLodgingGuests(session,module,text,opts){
 const total=familyCount(text);
 return saveGuestsBase(session,module,total===null?text:total+' personas',opts);
}
export function lodgingPeopleNumber(text){return familyCount(text)??lodgingGuestCount(text).count;}
export function requestSummary(data={}){if(!data.answers)return legacySummary(data);return ['Solicitud de '+(data.service||'WhatsApp'),...Object.values(data.answers).map(a=>a.label+': '+a.value),...(data.guestDescription?['Composición del grupo: '+data.guestDescription]:[]),...(data.selectionMessage?['Consulta o selección: '+data.selectionMessage]:[])].join('\n');}
export function leadProjection(session,phone,profileName='',at=new Date().toISOString()){return {...legacyLead(session,phone,profileName,at),note:requestSummary(session.data),botVersion:BOT_VERSION,botNeedsHuman:session.mode==='human',botChosenOption:session.data?.chosenOption||null,botSelectionMessage:session.data?.selectionMessage||''};}
function opportunistic(text){const dates=extractDates(text),times=extractTimes(text),name=String(text).match(/(?:nombre(?: y apellido)?|me llamo|soy)\s*[:\-]?\s*([^\n,;\d]{2,100})/i),people=normalize(text).match(/(?:somos|para|personas\s*:)\s*(\d{1,3})/);const out={};if(dates.length>=2)Object.assign(out,{startDate:dates[0],endDate:dates[1]});if(times.length>=2)Object.assign(out,{deliveryTime:times[0],returnTime:times[1]});if(name)out.customerName=name[1].trim();if(people)out.passengers=Number(people[1]);return out;}
export function parseAnswer(q,text,previous={},now=new Date(),context={}){
 const n=normalize(text),out={...previous,...opportunistic(text)};let value=clean(text),error='';
 if(context.serviceKey==='lodging'&&q.type==='dates'&&!(!q.required&&/^(saltar|omitir|no se|no aplica)$/.test(n))){
  const result=parseLodgingDates(text,{now,previous});
  for(const key of ['startDate','endDate','dateChoice']){if(result.data[key]===undefined)delete out[key];else out[key]=result.data[key];}
  return {value:!result.error?`${dateLabelDash(out.startDate)} al ${dateLabelDash(out.endDate)}`:value,parsed:out,error:result.error};
 }
 if(context.serviceKey==='lodging'&&(q.type==='dates'||q.type==='group'&&q.fields.includes('dates'))){const natural=parseNaturalRequest(text,{now,previous:{startDate:previous.startDate,endDate:previous.endDate}});if(natural.data.startDate)out.startDate=natural.data.startDate;if(natural.data.endDate)out.endDate=natural.data.endDate;if(natural.error)return {value,parsed:out,error:natural.error};}

 if(!q.required&&/^(saltar|omitir|no se|no aplica)$/.test(n))return {value:'Sin indicar',parsed:{}};
 if(q.type==='name'){if(!/^[a-záéíóúüñ][a-záéíóúüñ .'-]{1,159}$/i.test(value))error='Por favor, indícame tu nombre para continuar.';else out.customerName=value;}
 if(q.type==='dates'||q.type==='group'&&q.fields.includes('dates')){if(!out.startDate||!out.endDate)error=context.serviceKey==='lodging'?'Indícame las fechas de entrada y salida. Por ejemplo: del 13 al 15 de diciembre.':'Indícame las fechas de recepción y devolución. Por ejemplo: del 10/12/2026 al 13/12/2026.';else{const today=new Date(new Date(now).getTime()-4*3600000).toISOString().slice(0,10);if(out.startDate<today||(context.serviceKey==='lodging'?out.endDate<=out.startDate:out.endDate<out.startDate)){delete out.startDate;delete out.endDate;error=context.serviceKey==='lodging'?'La fecha de entrada debe ser hoy o posterior, y la salida debe ser después de la entrada. ¿Qué fechas deseas consultar?':'La fecha de recepción no puede haber pasado y la devolución debe ser igual o posterior. ¿Qué fechas deseas consultar?';}else if(context.serviceKey==='lodging')value=`${dateLabelDash(out.startDate)} al ${dateLabelDash(out.endDate)}`;}}
 if((q.type==='times'||q.type==='group'&&q.fields.includes('times'))&&(!out.deliveryTime||!out.returnTime))error||='Indica las dos horas. Ejemplo: 10:00 am y 2:00 pm.';
 if((q.type==='group'||q.type==='times')&&out.startDate&&out.startDate===out.endDate&&out.deliveryTime&&out.returnTime&&out.returnTime<=out.deliveryTime){delete out.deliveryTime;delete out.returnTime;error='La hora de devolución debe ser posterior a la hora de recepción cuando el alquiler es por el mismo día. ¿Qué horario deseas indicar?';}
 if(q.type==='people'){const m=n.match(/^(?:(?:somos|para)\s+)?(\d{1,3})(?:\s+(?:personas|huespedes|pasajeros))?[.!]?$/);const number=context.serviceKey==='lodging'?lodgingPeopleNumber(n):m?Number(m[1]):NaN;if(!Number.isInteger(number)||number<q.min||number>q.max)error=`Para continuar, necesito saber cuántas personas se hospedarán. Indica un número entre ${q.min} y ${q.max}; por ejemplo: «somos 2».`;else{out.passengers=number;if(context.serviceKey==='lodging')out.guestDescription=clean(text);value=String(out.passengers);}}
 if(q.type==='choice'){const i=/^\d+$/.test(n)?Number(n)-1:q.options.findIndex(o=>normalize(o)===n);if(i<0||i>=q.options.length)error='Por favor, elige una de las opciones que te indiqué.';else value=q.options[i];}
 if(q.type==='group'){if(q.fields.includes('name')&&!out.customerName)error||='Indica tu nombre, por ejemplo: Nombre: José Alemán.';if(q.fields.includes('people')&&(!out.passengers||out.passengers<q.min||out.passengers>q.max))error||=`Indica entre ${q.min} y ${q.max} personas, por ejemplo: Somos 4 personas.`;value=[q.fields.includes('name')&&out.customerName?'Nombre: '+out.customerName:'',q.fields.includes('dates')&&out.startDate?'Fechas: '+dateLabel(out.startDate)+' al '+dateLabel(out.endDate):'',q.fields.includes('times')&&out.deliveryTime?'Horas: '+out.deliveryTime+' y '+out.returnTime:'',q.fields.includes('people')&&out.passengers?'Personas: '+out.passengers:''].filter(Boolean).join('\n');}
 if(!value)error||='Escribe tu respuesta.';
 return {value,parsed:out,error};
}
const questionText=(q,key)=>{let text=q.text;if(key==='lodging'&&q.type==='dates')text='📅 ¿Para qué fechas buscas alojamiento?';if(key==='lodging'&&q.type==='people')text='👥 ¿Cuántas personas se hospedarán?';return text+(q.type==='choice'?'\n'+q.options.map((v,i)=>(i+1)+'. '+v).join('\n'):'')+(!q.required?'\nSi prefieres, puedes escribir «saltar».':'');};
const rentalWords=/\b(?:vehiculos?|carros?|autos?|coches?|rent a car|renta car|rentacar|alquiler de vehiculos|alquiler de carros)\b/;
const lodgingWords=/\b(?:alojamientos?|apartamentos?|aptos?|airbnb|hospedaje|hospedarme|habitaciones?)\b/;
const distantCity=/\b(?:anaco|cumana|el tigre|maturin|carupano|guarico|caracas|puerto ordaz|maracay|valencia|barquisimeto|maracaibo|san cristobal|merida|ciudad bolivar|tucupita|coro|acarigua|san juan de los morros|calabozo|porlamar|margarita|la guaira|guatire|guarenas|punto fijo|barinas|valle de la pascua|zaraza|cantaura|clarines|piritu|soledad)\b/;
const travelWords=/\b(?:viajes?|viajar|viajaremos|viajo|viajando|viajaria|viajare|larga distancia|fuera de (?:la ciudad|anzoategui|el estado)|carretera|recorrido largo|salir del estado|salir de la ciudad)\b/;
const travelIntent=n=>{
 if(travelScope(n,'unknown')==='local')return false;
 const city=distantCity.test(n),origin=/\b(?:soy de|vivo en|vengo de|llego de|viajo desde|llego desde)\b/.test(n);
 if(city&&origin&&!/\b(?:para viajar|viajar a|ir a|hasta|destino)\b/.test(n))return false;
 return travelWords.test(n)||city;
};
export function commercialService(input,content){
 const n=normalize(input?.text||input?.body||'');
 if(!n||/\b(?:reclamo|emergencia|accidente|reembolso|reserva existente|mi reserva|mi contrato|cancelar|ya pague|devolver la garantia|asesor|humano|no necesito|no quiero|no me interesa|ya no)\b/.test(n))return '';
 const lodgingEnquiry=lodgingAvailabilityEnquiry(n);
 const explicitCar=rentalWords.test(n),explicitLodging=lodgingWords.test(n)||lodgingEnquiry;
 if(!explicitLodging&&vehicleModelEnquiry(input))return 'car';
 const car=explicitCar||!explicitLodging&&aliasMatches(n,(content?.modules?.car?.aliases||[]).filter(a=>!/^\d+$/.test(a)));
 const lodging=explicitLodging||!explicitCar&&aliasMatches(n,(content?.modules?.lodging?.aliases||[]).filter(a=>!/^\d+$/.test(a)));
 const signal=/\b(?:hola|buenas|buenos dias|necesito|quisiera|queria|quiero|busco|consulta|consultar|consultarte|informacion|informarme|disponibilidad|disponibles?|cotizar|cotizacion|alquilar|alquiler|rentar|renta|precios?|tarifas?|tienes|tienen|hay|me interesa|preguntar|preguntarte|preguntarle|olvide|tambien|aprovecho|por cierto|otra cosa|saber|ofrecen|ofreces|cuanto|cuesta|cuestan|que tal)\b/.test(n);
 const standalone=/^(?:vehiculos?|carros?|autos?|coches?|rent a car|renta car|rentacar|alojamientos?|apartamentos?|aptos?|airbnb|hospedaje)$/.test(n);
 if(!signal&&!standalone&&!lodgingEnquiry)return '';
 if(explicitCar&&explicitLodging){
  if(/\b(?:ya tengo|ya reserve|tengo reservado|ya consegui)\s+(?:el |la |un |una )?(?:alojamiento|apartamento|apto|hospedaje)\b/.test(n))return 'car';
  if(/\b(?:ya tengo|ya reserve|tengo reservado|ya consegui)\s+(?:el |la |un |una )?(?:carro|auto|vehiculo)\b/.test(n))return 'lodging';
  return 'both';
 }
 if(car===lodging)return '';
 return car?'car':'lodging';
}
export function newCommercialRequest(input,content){return !!commercialService(input,content);
}
export function commercialCourtesy(s,event){
 if(s?.mode!=='bot'||!['text','button','interactive'].includes(event?.type||'text')||event?.attachments?.length)return '';
 const n=normalize(event.text||event.body||'');
 if(!n||n.length>240)return '';
 const short=n.replace(/^(?:(?:hola|buenos dias|buenas tardes|buenas noches|ok|perfecto|muchas gracias|gracias) )+/,'').replace(/ (?:muchas gracias|gracias|por favor)$/,'');
 if(/^(?:(?:no tengo|no tenemos|aun no tengo|aun no tenemos|todavia no tengo|todavia no tenemos|no tengo aun|no tengo todavia|no he definido|no hemos definido|aun no se|todavia no se|no se aun|no se todavia) (?:la |las |una |mis )?fechas?(?: exactas?| definidas?| confirmadas?)?|(?:le |te |les )?(?:estare contactando|contactare|escribire|avisare|escribo|aviso|contacto) (?:al tener|cuando tenga|cuando tenga definida|apenas tenga|una vez que tenga) (?:la |las |una )?fechas?(?: exactas?| definidas?| confirmadas?)?|(?:por ahora |por el momento )?(?:solo estoy consultando|solo estoy averiguando|solo queria informacion|solo quiero informacion)|(?:aun|todavia) (?:no tengo|no tenemos) (?:la |las |una )?fechas?(?: exactas?| definidas?| confirmadas?)?)$/.test(short))
  return 'Perfecto 😊 Apenas tengas una fecha definida, con gusto te ayudaremos a consultar disponibilidad y precios.';
 if(/^(?:muchas gracias|mil gracias|gracias)(?: por (?:la informacion|su atencion|tu atencion|la ayuda|todo))?(?: ya (?:agende|guarde|registre) (?:su|tu|el) numero)?(?: muy amable)?$/.test(n)){
  if(['options_sent','options_empty'].includes(s.stage)&&/^(?:muchas gracias|mil gracias|gracias)$/.test(n))return '';
  return 'Gracias a usted 😊 Quedamos a su disposición.';
 }
 return '';
}

// Recover the latest commercial catalogue only from this customer's stored session.
export function catalogRecovery(s,event,{now=new Date(),content}={}){
 if(s?.mode==='human'||s?.humanPauseReason==='manual-lock'||s?.lastError||!['text','button','interactive'].includes(event?.type||'text')||event?.attachments?.length)return null;
 const n=normalize(event.text||event.body||'');
 if(!n||n.length>200)return null;
 const link='(?:el |la |ese |esa |este |esta |tu )?(?:link|enlace|catalogo|pagina|opciones)';
 const problem='(?:no (?:me )?(?:abre|abren|carga|cargan|funciona|funcionan|sirve|sirven|puedo abrir|puedo ver|deja abrir|deja ver)|(?:esta |ha )?(?:vencido|vencida|caducado|caducada|expirado|expirada|vencio|expiro|caduc[oó]))';
 const resend='(?:me (?:puedes |puede )?(?:reenvias|reenvia|reenviar|envias|envia|enviar|mandas|manda|mandar|pasas|pasa|pasar)|(?:puedes |puede |podrias |podria )?(?:reenviarme|enviarme|mandarme|pasarme)|(?:reenvia|envia|manda|pasa)me|(?:reenvia|envia|manda|pasa))';
 const q=n.replace(/^(?:(?:hola|buenos dias|buenas tardes|buenas noches|buenas|disculpa|disculpe|hermano|amigo|por favor|ok) )+/,'').replace(/ (?:por favor|porfa|gracias)$/,'');
 const suffix='(?: (?:que me (?:enviaste|mandaste|pasaste|compartiste)|que (?:carro|vehiculo|auto|apartamento|alojamiento) es|cuales son las opciones|que opciones tienes|de nuevo|otra vez|nuevamente))*';
 const expired=/^(?:(?:se |ya )?(?:vencio|expiro|caduco) (?:el )?(?:link|enlace|catalogo)|no (?:me )?(?:sale|aparece) nada (?:en|al abrir) (?:el )?(?:link|enlace|catalogo))$/;
 const pattern=new RegExp('^(?:'+problem+' '+link+'|'+link+' '+problem+'|'+resend+' '+link+'|(?:me dice|dice|sale) que '+link+' '+problem+'|'+link+' (?:ya )?(?:vencio|expiro|caduco))'+suffix+'$');
 if(!pattern.test(q)&&!expired.test(q))return null;
 const service=s.serviceKey;
 const d=s.data||{};
 const p=d.availabilityProposal;
 const hasCatalog=Boolean(p?.url||s.serviceCatalogs?.[service]?.url);
 if(!['car','lodging'].includes(service)||!hasCatalog||!['options_sent','options_empty'].includes(s.stage)){
  // Do not reuse an older search after the customer has started another request.
  return {session:s,availability:false,reply:'Con gusto te ayudo a actualizar el catálogo. ¿Te refieres a vehículos o alojamientos?'};
 }
 const next=structuredClone(s);
 next.data.answers||={};
 const data=next.data;
 const today=new Date(new Date(now).getTime()-4*3600000).toISOString().slice(0,10);
 const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
 const prior=p?.query||{};
 // Only fill missing fields from the latest same-service proposal.
 for(const k of ['startDate','endDate',...(service==='car'?['deliveryTime','returnTime']:[])])if(!data[k]&&prior[k])data[k]=prior[k];
 if(service==='car'){
  const mapping={modelPreference:'modelPreference',transmissionPreference:'transmission',transmissionFallback:'transmissionFallback',carPassengers:'people',carBudget:'budget',travelRequest:'travelRequest',travelDestination:'travelDestination'};
  for(const [k,source] of Object.entries(mapping))if(data[k]==null&&prior[source]!=null)data[k]=structuredClone(prior[source]);
 }
 if(service==='lodging'&&!data.passengers&&Number.isInteger(prior.people)&&prior.people>0)data.passengers=prior.people;
 const datesValid=validDate(data.startDate)&&validDate(data.endDate)&&data.startDate>=today&&(service==='car'?data.endDate>=data.startDate:data.endDate>data.startDate);
 let carValid=false;
 if(service==='car'&&datesValid){try{carRequest(data,new Date(now));carValid=true;}catch{}}
 const clear=()=>{delete data.availabilityProposal;delete data.chosenOption;delete data.selectionMessage;data.conversion=null;data.aiNeedsConfirmation=false;next.selectionFollowupAt=0;};
 clear();
 if(service==='car'&&datesValid&&!carValid){
  const timeOK=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  const past=timeOK(data.deliveryTime)&&Date.parse(data.startDate+'T'+data.deliveryTime+':00-04:00')<new Date(now).getTime();
  if(!past&&(!timeOK(data.deliveryTime)||!timeOK(data.returnTime))){
   if(!timeOK(data.deliveryTime))delete data.deliveryTime;
   if(!timeOK(data.returnTime))delete data.returnTime;
   next.carPartial=pendingCarFields(data);next.stage='car_quote';delete data.answers.car_dates;
   return {session:next,availability:false,reply:carMissingMessage(next.carPartial,data.transmissionPreference)};
  }
 }
 if(!datesValid||service==='car'&&!carValid){
  const past=validDate(data.startDate)&&data.startDate<today||service==='car'&&validDate(data.startDate)&&/^\d{2}:\d{2}$/.test(data.deliveryTime||'')&&Date.parse(data.startDate+'T'+data.deliveryTime+':00-04:00')<new Date(now).getTime();
  delete data.startDate;delete data.endDate;delete data.days;delete data.deliveryTime;delete data.returnTime;
  next.carPartial={};next.partial={};
  if(service==='car'){delete data.answers.car_dates;next.stage='car_quote';}
  else{
   const dateQuestion=content?.modules?.lodging?.questions?.find(a=>a.type==='dates'||a.type==='group'&&a.fields?.includes('dates'));
   if(dateQuestion){delete data.answers[dateQuestion.id];next.stage='q:'+dateQuestion.id;}else next.stage='module';
  }
  return {session:next,availability:false,reply:(past?'Las fechas de tu consulta anterior ya pasaron. ':'Necesito confirmar el período de tu consulta. ')+(service==='car'?'¿Qué nuevas fechas y horas de recepción y devolución necesitas?':'¿Qué nuevas fechas de entrada y salida necesitas?')};
 }
 if(service==='lodging'&&(!Number.isInteger(Number(data.passengers))||Number(data.passengers)<1||Number(data.passengers)>1000)){
  const people=content?.modules?.lodging?.questions?.find(a=>a.type==='people');
  if(people){delete data.answers[people.id];next.stage='q:'+people.id;}else next.stage='module';
  delete data.passengers;next.partial={};
  return {session:next,availability:false,reply:'Conservo las fechas de tu consulta. ¿Cuántas personas se hospedarán?'};
 }
 next.stage='availability_search';
 return {session:next,availability:true,reply:''};
}

export function stepSession(previous,input,options={}){
 const config=options.content;if(config?.schema!==3)return legacyStep(previous,input,options);
 const s=structuredClone(previous||freshSession());s.data||={};s.data.answers||={};s.turns=(s.turns||0)+1;let messages=[];
 const end=(reply='',handoff=false)=>({session:s,reply,messages,handoff,summary:requestSummary(s.data)});
 if(s.mode==='human')return end();
 const pass=reply=>{s.mode='human';s.stage='human';return end(reply,true);};
 const mediaTypes=['image','audio','voice','voice_note','voice-note','ptt','video','document','file','sticker'];
 const inputType=String(input.type||'').toLowerCase();
 const hasMedia=mediaTypes.includes(inputType)||Array.isArray(input.attachments)&&input.attachments.length>0;
 const transcript=input.transcription||input.transcript||input.voiceTranscript||input.caption||input.text||input.body||'';
 const original=clean(transcript),originalNorm=normalize(original);
 const explicitService=commercialService({text:original},config);
 const modelEnquiry=explicitService==='car'?vehicleModelEnquiry({...input,text:original}):'';
 const rawAI=input.ai?.certainty==='clear'?input.ai:null;
 // Explicit single-service requests win over an erroneous "both" prediction.
 const ai=rawAI?.intent==='new_request'&&explicitService&&rawAI.service!==explicitService?{...rawAI,service:explicitService}:rawAI;
 const usable=ai&&!ai.ambiguous&&['new_request','provide_details','change_request'].includes(ai.intent)&&['car','lodging','unknown'].includes(ai.service);
 const text=original,n=originalNorm;
 const returning=input.returningClient===true;
 const recurringGreeting='Hola 👋 Soy el asistente virtual de Alohandote. 🤖';
 const withRecurringGreeting=body=>{
  if(s.data.recurringGreetingShown===true)return body;
  s.data.recurringGreetingShown=true;
  return recurringGreeting+'\n\n'+body;
 };
 const recurringWelcome=()=>withRecurringGreeting('¿En qué puedo ayudarte?\n1. Renta Car\n2. Alojamientos');
 const recurringCarPrompt='¿Podrías indicarme los siguientes datos?\n\n📅 *Retiro:* Fecha y hora.\n📅 *Devolución:* Fecha y hora.';
 const recurringDates='📅 ¿Podrías indicarme la fecha de entrada y salida que necesitas?';
 const courtesy= !hasMedia&&commercialCourtesy(s,input);
 if(courtesy)return end(courtesy);
 if(!hasMedia&&s.serviceKey==='car'&&s.stage==='car_quote'){
  const p=s.carPartial||{};
  if(/\b(?:tengo rato explicandote|ya te (?:lo )?(?:explique|dije varias veces)|no me entiendes|no estas entendiendo|me sigues preguntando lo mismo)\b/.test(n)){
   const detail=[p.startDate&&'Retiro '+dateLabel(p.startDate)+' '+(p.deliveryTime||''),p.endDate&&'Devolución indicada '+dateLabel(p.endDate)+' '+(p.returnTime||'')].filter(Boolean).join(' · ');
   if(detail)s.data.answers.reviewCar={label:'Horario por revisar',value:detail};
   return pass('Disculpa por hacerte repetir la información. Te paso con un asesor para revisar el horario contigo.');
  }
  if(p.startDate&&/^(?:lo necesito|si lo necesito|me interesa|por favor|porfa)[.! ]*$/.test(n))return end();
  if(p.ambiguousTime&&/^(?:san|an|pn|amm|pmm)[.! ]*$/.test(n))return end();
 }
 const recovered= !hasMedia&&catalogRecovery(s,input,options);
 if(recovered)return {...end(recovered.reply),session:recovered.session,availability:recovered.availability};
 if(text==='.')return pass('');
 if(/^(no gracias|gracias no|no me interesa|no deseo continuar|cancelar consulta)[.!]?$/.test(n))return pass('');
 if(/\b(asesor|agente|humano|operador|reclamo|emergencia|negociar|rebaja|descuento)\b/.test(n)||ai?.intent==='human')return pass(config.handoff);
 if(s.flowSchema!==3&&s.stage!=='service'){s.serviceKey=/aloj/i.test(s.data.service||'')?'lodging':'car';s.stage='module';}
 if(s.stage==='service'){s.serviceKey='';s.flowSchema=3;}
 let key=s.serviceKey;
 if(!key&&(explicitService==='both'||ai?.intent==='new_request'&&ai.service==='both')){s.data.pendingBothServices=true;
 if(/\b(?:mismas fechas|mismos dias|mismo periodo|ambos servicios)\b/.test(n)){
  const shared=parseLodgingDates(text,{now:options.now||new Date()});if(shared.recognized&&!shared.error)s.sharedDates={startDate:shared.data.startDate,endDate:shared.data.endDate};
 }
 return end(returning?withRecurringGreeting('Con gusto te ayudo con ambos servicios. ¿Por cuál quieres empezar?\n1. Renta Car\n2. Alojamientos'):'Con gusto te ayudo con ambos servicios. ¿Por cuál quieres empezar?\n1. Renta Car\n2. Alojamientos');}
 const stayNow=options.now||new Date();
 const repeatingCheckout=key==='lodging'&&s.data.startDate&&s.data.endDate&&/^(?:el |(?:la )?salida (?:es )?(?:el )?)\d{1,2}(?:\s*\/\s*\d{1,2}(?:\s*\/\s*(?:\d{2}|\d{4}))?)?[.!]?$/.test(text.toLowerCase().trim());
 const briefStay=shortStayRange(text,stayNow,repeatingCheckout?{startDate:s.data.startDate}:s.partial?.data||{});
 if(!key&&!explicitService&&!hasMedia&&briefStay?.data?.endDate&&
    !rentalWords.test(n)&&!lodgingWords.test(n)&&!/\b(?:viaje|traslado|tarifa|pago|abono|cancelar|reserva existente)\b/.test(n)){
  s.menuStay={...briefStay.data,at:+new Date(stayNow)};
  s.stage='service';s.flowSchema=3;
  const d=s.menuStay;
  return end('📅 Del '+stayLabel(d.startDate)+' al '+stayLabel(d.endDate)+'. ¿Qué deseas alquilar?\n1. Vehículo\n2. Alojamiento');
 }
 let carried=false;
 if(!key&&s.menuStay){
  const d=s.menuStay,elapsed=+new Date(stayNow)-d.at;
  const choice=/^(?:2|alojamientos?|apartamento|apto|hospedaje)[.!]?$/.test(n)?'lodging':/^(?:1|carro|vehiculo|renta car)[.!]?$/.test(n)?'car':'';
  if(choice&&elapsed>=0&&elapsed<1800000&&d.startDate>=new Date(+new Date(stayNow)-14400000).toISOString().slice(0,10)){
   s.sharedDates={startDate:d.startDate,endDate:d.endDate};carried=true;
   s.serviceKey=key=choice;s.data.service=config.modules[key].label;s.data.answers={};s.stage='module';s.flowSchema=3;s.pendingQuestion='';
  }
  delete s.menuStay;
 }
 if(!key){key=(['car','lodging'].includes(explicitService)?explicitService:ai?.intent==='new_request'&&['car','lodging'].includes(ai.service)?ai.service: '')||((aliasMatches(text,config.modules.lodging.aliases)||/\b(airbnb|arb|apartamentos?|aptos?|hospedaje|alojamientos?)\b/.test(n))?'lodging':(aliasMatches(text,config.modules.car.aliases)||rentalWords.test(n)||travelIntent(n)&&/\b(?:tarifas?|precios?|alquiler|alquilar|rentar|cotizar|cotizacion)\b/.test(n))?'car':'');if(!key){if(returning&&!hasMedia&&text){s.lastMenuAt=new Date(options.now||new Date()).getTime();return end(recurringWelcome());}if(hasMedia&&!text){const audio=['audio','voice','voice_note','voice-note','ptt'].includes(inputType);return end(audio?`Por el momento, no puedo reproducir audios ni notas de voz.\nPara continuar con tu consulta, por favor ayúdame respondiendo por escrito e indícame qué servicio necesitas.\n\n${returning?recurringWelcome():config.welcome}`:`Gracias, recibí tu archivo. Para orientarte, escribe brevemente qué servicio necesitas.\n\n${returning?recurringWelcome():config.welcome}`);}const stamp=new Date(options.now||new Date()).getTime();if(/^(hola|buenas|buenos dias|buenas tardes|buenas noches)[.!]?$/.test(n)&&s.lastMenuAt&&stamp-s.lastMenuAt<120000)return end();if(s.lastMenuAt&&stamp-s.lastMenuAt<120000)return end('¿Qué servicio necesitas?\n1. Renta Car\n2. Alojamientos\n\nResponde con el nombre del servicio o con 1 o 2.');s.lastMenuAt=stamp;return end(config.welcome);}s.serviceKey=key;s.data.service=config.modules[key].label;s.flowSchema=3;s.data.answers={};s.stage='module';s.pendingQuestion='';}
 const m=config.modules[key];if(!m)return pass(config.handoff);
 if(hasMedia&&!text){
  s.mode='bot';
  const q=m.questions.find(q=>'q:'+q.id===s.stage);
  const prompt=['options_sent','options_empty'].includes(s.stage)?'Conservo los datos de tu consulta. Indícame por escrito si deseas elegir una opción, cambiar fechas o ajustar tus preferencias.':s.stage==='car_travel'&&!s.data.travelDestination?'📍 ¿A qué destino deseas viajar?':q?questionText(q,key):s.stage==='availability_confirm'?'Conservo los datos de tu consulta. Escribe *Sí* para confirmarlos o *No* para corregirlos.':key==='car'?(missingCarQuestion(s.carPartial||{})||options.carQuotePrompt||CAR_QUOTE_PROMPT):'📅 ¿Para qué fechas buscas alojamiento?\n👥 ¿Cuántas personas se hospedarán?';
  const label=['audio','voice','voice_note','voice-note','ptt'].includes(inputType)?'audio o mensaje de voz':inputType==='image'?'imagen':inputType==='video'?'video':['document','file'].includes(inputType)?'documento':'archivo';
  const mediaReply=['audio','voice','voice_note','voice-note','ptt'].includes(inputType)?`Por el momento, no puedo reproducir audios ni notas de voz.\nPara continuar con tu consulta, por favor ayúdame respondiendo por escrito:\n\n${prompt}`:`Gracias, recibí tu ${label}. Para continuar con tu consulta, por favor descríbeme por escrito qué necesitas.\n\n${prompt}`;
  return end(mediaReply);
 }
 if(key==='lodging'&&s.stage==='q:lodging_people'&&!s.familyCheck&&!s.pendingNights&&/^(?:de |para )?este mes[.!]?$/.test(n)&&s.data.startDate&&s.data.endDate){
  const month=new Date(new Date(options.now??Date.now()).getTime()-14400000).toISOString().slice(0,7);
  if(s.data.startDate.startsWith(month))return end('Sí, del '+stayLabel(s.data.startDate)+' al '+stayLabel(s.data.endDate)+'. 👥 ¿Cuántas personas se hospedarán en total?');
 }
 const nightInput=key==='lodging'&&conversationalNight(text,options.now,s.partial?.data||s.data);
 const familyInput=key==='lodging'&&familyStay(text);
 const aiMatches=!carried&&!(key==='lodging'&&(nightInput||s.pendingNights||briefStay||familyInput||s.familyCheck))&&usable&&(ai.service===key||ai.service==='unknown');
 const aiSlots=aiMatches?Object.fromEntries(['startDate','endDate','deliveryTime','returnTime'].filter(k=>ai[k]).map(k=>[k,ai[k]])):{};
 const hasAiDates=!!(aiSlots.startDate||aiSlots.endDate),hasAiTimes=!!(aiSlots.deliveryTime||aiSlots.returnTime);
 const aiGuest=aiMatches&&key==='lodging'?(familyCount(text)??(Number.isInteger(ai.guests)?ai.guests:null)):null;
 const aiIntake=key==='car'&&(hasAiDates||hasAiTimes);
 const carParsed=previous=>{
  const relative=relativeCarTime(text,previous);
  if(relative){if(relative.error)return {data:previous,error:relative.error,recognized:true};s.data.aiNeedsConfirmation=true;return relative;}
  const local=parseNaturalRequest(text,{now:options.now||new Date(),previous});
  if(local.carContext||previous.ambiguousTime&&local.recognized||previous.startDate&&!previous.deliveryTime&&local.data.startDate===previous.startDate&&local.data.deliveryTime&&local.carDateKeys?.length===1)return local;
  if(!aiIntake||local.error)return local;
  if(local.recognized){
   // A date just parsed from the customer takes priority over a conflicting inferred year.
   for(const key of local.carDateKeys||[]){
    if(aiSlots[key] && local.data[key]?.slice(5)===aiSlots[key].slice(5))delete aiSlots[key];
   }
   for(const key of ['deliveryTime','returnTime']){
    if(local.data[key] && (!previous[key]||previous[key]!==local.data[key]||!previous.ambiguousTime))delete aiSlots[key];
   }
  }
  // Never override explicit parser errors (e.g. ambiguous hour) unless the AI supplies the missing exact fields.
  if(local.error&&/distintas|mas de dos|más de dos/i.test(local.error))return local;
  if(local.error&&local.data.ambiguousTime&&!aiSlots[local.data.ambiguousTime])return local;
  const data={...local.data,...aiSlots};
  if(aiSlots.deliveryTime&&data.ambiguousTime==='deliveryTime'||aiSlots.returnTime&&data.ambiguousTime==='returnTime'){delete data.ambiguousTime;delete data.ambiguousHour;}
  if(local.error||Object.entries(aiSlots).some(([k,v])=>local.data[k]!==v))s.data.aiNeedsConfirmation=true;
  return {data,error:'',recognized:true};
 };
 const lodgeAI=()=>{
  if(!aiMatches||key!=='lodging')return '';
  if(aiGuest!==null&&saveLodgingGuests(s,m,aiGuest+' personas',{embedded:true})){
   const localCount=familyCount(text)??lodgingGuestCount(text,{embedded:true}).count;
   if(localCount!==aiGuest&&lodgingGuestCount(text).count!==aiGuest)s.data.aiNeedsConfirmation=true;
  }
  if(!hasAiDates)return '';
  const prev=s.partial?.data||s.lodgingCorrection||s.data;
  const source=[aiSlots.startDate?'entrada '+aiSlots.startDate:'',aiSlots.endDate?'salida '+aiSlots.endDate:''].filter(Boolean).join(' y ');
  const parsed=parseLodgingDates(source,{now:options.now||new Date(),previous:prev});
  const local=parseLodgingDates(text,{now:options.now||new Date(),previous:prev});
  if(local.error||['startDate','endDate'].some(k=>aiSlots[k]&&local.data[k]!==aiSlots[k]))s.data.aiNeedsConfirmation=true;
  if(!parsed.error){saveLodgingDates(s,m,parsed.data);delete s.partial;return '';}
  const q=m.questions.find(q=>q.type==='dates');if(q){
   delete s.data.answers[q.id];delete s.data.startDate;delete s.data.endDate;
   s.partial={id:q.id,signature:JSON.stringify([q.type,q.fields,q.min,q.max,q.options]),data:Object.fromEntries(Object.entries(parsed.data).filter(([,v])=>v!==undefined))};
  }
  return parsed.error;
 };
 const preferenceSignature=()=>JSON.stringify([s.data.transmissionPreference||'',s.data.transmissionFallback||'',s.data.modelPreference||'',s.data.carPassengers||null,s.data.carBudget||null,s.data.lodgingPreferences||{},s.data.lodgingBudget||null,s.data.travelRequest===true,s.data.travelDestination||'']);
 const priorPreference=preferenceSignature();
 let budgetText=text;
 if(s.data.awaitingBudget===true){
  const explicitEUR=/€|\b(?:eur|euros?)\b/i.test(text),explicitUSD=/\$|\b(?:usd|dolares?)\b/i.test(n);
  if(key==='car'&&explicitUSD||key==='lodging'&&explicitEUR)return end(key==='car'?'Para filtrar las tarifas del CRM, indícame el presupuesto en euros por día o en total.':'Para filtrar las tarifas del CRM, indícame el presupuesto en dólares por noche o en total.');
  const unit=key==='car'?' EUR ':' USD ';
  const direct=n.match(/^(\d+(?:[.,]\d{1,2})?)\s*(?:(?:euros?|eur|usd|dolares?)\s*)?(?:(por dia|al dia|por noche|en total|total))?$/);
  const rawAmount=text.trim().match(/^(?:€|\$)?\s*(\d+(?:[.,]\d{1,2})?)\s*(?:€|\$|eur|usd|euros?|dolares?)?$/i);
  if((direct||rawAmount)&&!(direct?.[2])){
   const amount=Number((direct?.[1]||rawAmount[1]).replace(',','.'));
   if(Number.isFinite(amount)&&amount>0){s.data.pendingBudgetAmount=amount;return end(key==='car'?'¿Ese presupuesto en euros es por día o por todo el alquiler?':'¿Ese presupuesto en dólares es por noche o por toda la estadía?');}
  }
  if(direct?.[2])budgetText=direct[1]+unit+direct[2];
  else if(s.data.pendingBudgetAmount&&/^(?:por dia|al dia|por noche|en total|total)$/.test(n))budgetText=String(s.data.pendingBudgetAmount)+unit+n;
  if(safeBudget(budgetText,key==='car'?'EUR':'USD',null)){delete s.data.pendingBudgetAmount;delete s.data.awaitingBudget;}
 }
 // Keep preferences only inside the current commercial request. No persistent customer memory yet.
 if(key==='car'){
  const tx=transmissionPreference(text,s.data.transmissionPreference||'');
  if(tx.ambiguous)return end('¿Prefieres un vehículo automático, sincrónico o cualquiera de los dos?');
  if(tx.explicit){s.data.transmissionPreference=tx.value;s.data.transmissionFallback=tx.fallbackValue||'';}
  else if(aiMatches&&ai.transmission){if(s.data.transmissionPreference!==ai.transmission)s.data.transmissionFallback='';s.data.transmissionPreference=ai.transmission;}
  s.data.modelPreference=modelPreference(text,s.data.modelPreference||'',aiMatches?ai.modelPreference:null);
  const passengers=carPassengerCount(text,aiMatches&&ai.passengers?ai.passengers:s.data.carPassengers||null);
  if(passengers!==null)s.data.carPassengers=passengers;
  s.data.carBudget=safeBudget(budgetText,'EUR',s.data.carBudget||null);
  const scope=travelScope(text,s.data.travelRequest?'travel':'unknown');
  if(scope==='local'){
   s.data.travelRequest=false;delete s.data.travelDestination;delete s.data.answers.travel;delete s.data.travelCatalogSent;s.travelAwaitingDestination=false;
   if(s.stage==='car_travel')s.stage='car_quote';
  }
  if(s.data.transmissionPreference&&s.data.transmissionPreference!=='any')s.data.answers.transmission={label:'Transmisión',value:s.data.transmissionPreference==='automatic'?'Automático':'Sincrónico'};
  else delete s.data.answers.transmission;
  if(s.data.modelPreference)s.data.answers.model={label:'Modelo de interés',value:s.data.modelPreference};else delete s.data.answers.model;
  if(s.data.carPassengers)s.data.answers.car_people={label:'Pasajeros',value:String(s.data.carPassengers)};
 }else{
  s.data.lodgingPreferences=lodgingPreferences(text,s.data.lodgingPreferences||{});
  if(/\b(?:una|1) (?:sola )?habitacion\b/.test(n))s.data.answers.roomRequest={label:'Preferencia',value:'Una habitación'};
  else if(/\b(?:dos|tres|cuatro|\d+) habitaciones\b/.test(n))delete s.data.answers.roomRequest;
  s.data.lodgingBudget=safeBudget(budgetText,'USD',s.data.lodgingBudget||null);
 }
 const preferenceChanged=priorPreference!==preferenceSignature();
 const chosenItems=s.data.availabilityProposal?.items||[];
 const selection=chosenItems.filter(item=>normalize(item.name)&&n.includes(normalize(item.name)));
 if(s.stage==='options_sent'&&(selection.length===1||/\b(?:precio final de la propuesta|solicito cotizacion de viaje)\b/.test(n))&&(/\b(?:me interesa|elijo|quiero reservar|solicito cotizacion)\b/.test(n)||ai?.intent==='selection')){
  if(selection.length===1)s.data.chosenOption=selection[0];s.data.selectionMessage=text;
  return pass(s.data.travelRequest?'Con gusto. Nuestro equipo confirmará la disponibilidad y la tarifa especial de tu viaje.':'Con gusto. Nuestro equipo continuará contigo para resolver tu consulta y confirmar disponibilidad antes de reservar.');
 }
 const carEnabled=key==='car'&&['review','auto'].includes(options.carAvailabilityMode);
 const carPrompt=returning?recurringCarPrompt:options.carQuotePrompt||CAR_QUOTE_PROMPT;
 const askCar=()=>{s.stage='car_quote';s.mode='bot';return end(s.data.transmissionPreference&&s.data.transmissionPreference!=='any'?carMissingMessage(s.carPartial||{},s.data.transmissionPreference):carPrompt);};
 const collectCar=()=>{s.stage='car_quote';s.mode='bot';
  let confirmed=false;
  if(s.proposedReturn&&s.carPartial){
   if(/^(?:si|si correcto|correcto|exacto|asi es|confirmo|si a la misma hora)[.! ]*$/.test(n)){
    s.carPartial.endDate=s.proposedReturn;confirmed=true;
   }else if(/^no[.! ]*$/.test(n)){
    delete s.proposedReturn;delete s.carPartial.endDate;delete s.carPartial.returnTime;
    return end('¿Qué día y a qué hora lo devolverías?');
   }
   delete s.proposedReturn;
  }
  const parsed=confirmed?{data:s.carPartial}:carParsed(s.carPartial||{});const partial=parsed.data;s.carPartial=partial;
  if(parsed.error&&!(partial.ambiguousTime==='returnTime'&&partial.ambiguousHour&&partial.startDate&&partial.deliveryTime&&partial.endDate&&parsed.error.includes('a. m. o p. m.')))return end(parsed.error);
  if(partial.startDate&&partial.deliveryTime&&partial.endDate&&partial.ambiguousTime==='returnTime'&&partial.ambiguousHour){
   const hour=Number(partial.ambiguousHour.slice(0,2))%12||12;
   const clock=hour+partial.ambiguousHour.slice(2);
   return end('Para devolverlo el '+dateLabel(partial.endDate).slice(0,5)+', ¿sería a las '+clock+' a. m. o a las '+clock+' p. m.?');
  }
  if(partial.startDate&&!partial.endDate&&!partial.returnTime&&!preferenceChanged){
   const day=dateLabel(partial.startDate).slice(0,5);
   if(partial.deliveryTime)return end('🚘 Retiro el '+day+' a las '+partial.deliveryTime+'. ¿Qué día y a qué hora lo devolverías?');
   return end('🚘 ¿A qué hora retirarías el vehículo el '+day+'?');
  }
  if(partial.startDate&&partial.deliveryTime&&partial.endDate&&!partial.returnTime&&!preferenceChanged)
   return end('¿A qué hora lo devolverías el '+dateLabel(partial.endDate).slice(0,5)+'?');
  const missing=carMissingMessage(partial,preferenceChanged?s.data.transmissionPreference:'');if(missing)return end(missing);
  let request;try{request=carRequest({...s.data,...partial},options.now||new Date());}catch(e){
   if(e.message==='La devolución debe ser posterior a la recepción.'){
    const mismatch=[partial.startDate,partial.deliveryTime,partial.endDate,partial.returnTime].join('|');
    if(s.lastCarMismatch===mismatch)return pass('Disculpa, sigo sin poder confirmar el horario. Te paso con un asesor para revisarlo contigo.');
    s.lastCarMismatch=mismatch;
    const start=dateLabel(partial.startDate).slice(0,5)+' a las '+partial.deliveryTime;
    if(partial.startDate===partial.endDate&&partial.returnTime===partial.deliveryTime){
     const nextDay=new Date(Date.parse(partial.startDate+'T00:00:00Z')+86400000).toISOString().slice(0,10);
     s.proposedReturn=nextDay;
     return end('Tengo el retiro y la devolución el '+start+'. ¿Lo devolverías al día siguiente, el '+dateLabel(nextDay).slice(0,5)+' a las '+partial.returnTime+'?');
    }
    delete s.carPartial.endDate;delete s.carPartial.returnTime;
    return end('Tengo el retiro el '+start+'. ¿Qué día y a qué hora lo devolverías después del retiro?');
   }
   s.carPartial={...partial};return end(e.message+'\n\nIndícame el dato que deseas corregir.');}
  delete s.lastCarMismatch;delete s.proposedReturn;
  Object.assign(s.data,request);s.data.answers.car_dates={label:'Retiro y devolución',value:`${dateLabel(request.startDate)} ${request.deliveryTime} al ${dateLabel(request.endDate)} ${request.returnTime}`};s.carPartial={};s.stage='availability_search';s.mode='bot';
  return {...end(),availability:true};
 };
 const unanswered=()=>m.questions.find(q=>!s.data.answers[q.id]);
 const listen=()=>{s.stage='listening';s.mode='bot';return end();};
 const next=()=>{const q=unanswered();if(!q&&key==='lodging'&&options.availabilityMode&&options.availabilityMode!=='off'){if(!s.data.startDate||!s.data.endDate){const dateQuestion=m.questions.find(item=>item.type==='dates');if(dateQuestion){s.stage='q:'+dateQuestion.id;return end(questionText(dateQuestion,key));}}if(!s.data.passengers){const peopleQuestion=m.questions.find(item=>item.type==='people');if(peopleQuestion){s.stage='q:'+peopleQuestion.id;return end(questionText(peopleQuestion,key));}}s.stage='availability_search';s.mode='bot';return {...end(),availability:true};}if(!q)return pass(key==='lodging'&&m.completion==='¡Gracias! 😊 En unos minutos te enviaremos las opciones disponibles para esas fechas y cantidad de personas.'?'Ok, enseguida te enviaremos las opciones disponibles.':m.completion);s.stage='q:'+q.id;
 if(key==='lodging'&&q.type==='people'&&(carried||briefStay?.data?.endDate)&&s.data.startDate&&s.data.endDate){
  const days=(Date.parse(s.data.endDate)-Date.parse(s.data.startDate))/86400000;
  return end('📅 Del '+stayLabel(s.data.startDate)+' al '+stayLabel(s.data.endDate)+' ('+days+(days===1?' noche':' noches')+').\n👥 ¿Cuántas personas se hospedarán en total, incluyendo niños y bebés?');
 }
 if(key==='lodging'&&q.type==='people'&&nightInput?.startDate&&s.data.startDate===nightInput.startDate&&s.data.endDate===nightInput.endDate)
  return end('📅 Del '+stayLabel(s.data.startDate).slice(0,5)+' al '+stayLabel(s.data.endDate).slice(0,5)+' (1 noche). '+questionText(q,key));
 return end(questionText(q,key));};
 const yes=/^(si|si correcto|si es correcto|si esta bien|si estan bien|si son correctos|si por favor|correcto|correctos|afirmativo|confirmo|ok|esta bien|estan bien|todo correcto)$/.test(n.replace(/[,.!]/g,' ').replace(/\s+/g,' ').trim());
 const correctLodging=()=>{
  if(/^(fechas|la fecha|las fechas|entrada|salida)$/.test(n)){for(const q of m.questions.filter(q=>q.type==='dates'))delete s.data.answers[q.id];delete s.data.startDate;delete s.data.endDate;s.partial={};return next();}
  if(/^(personas|huespedes|cantidad de personas|cantidad de huespedes)$/.test(n)){for(const q of m.questions.filter(q=>q.type==='people'))delete s.data.answers[q.id];delete s.data.passengers;delete s.data.guestDescription;return next();}
  const dates=parseLodgingDates(text,{now:options.now||new Date(),previous:s.lodgingCorrection||s.data});const guests=saveLodgingGuests(s,m,text,{embedded:true});
  if(dates.recognized){if(dates.error){s.stage='lodging_correct';s.lodgingCorrection=Object.fromEntries(Object.entries(dates.data).filter(([,v])=>v!==undefined));return end(dates.error);}saveLodgingDates(s,m,dates.data);delete s.lodgingCorrection;}
  if(dates.recognized||guests)return next();
  return end('¿Qué deseas actualizar: las *fechas* o la cantidad de *huéspedes*? Puedes enviarme directamente el dato corregido.');
 };
 if(key==='car'&&travelScope(text,'unknown')!=='local'&&(travelIntent(n)||aiMatches&&ai.travel===true||s.stage==='car_travel'||s.data.travelRequest===true&&(['options_sent','options_empty','car_quote'].includes(s.stage)&&preferenceChanged))){
  const first=!s.data.travelCatalogSent;
  s.mode='bot';s.stage='car_travel';
  const prior={...pendingCarFields(s.data),...(s.carPartial||{})};
  const parsed=carParsed(prior);
  s.carPartial=parsed.data;
  if(first){
   s.data.travelCatalogSent=true;
   const configured=m.faqs.find(f=>f.image&&f.aliases.some(a=>travelWords.test(normalize(a))));
   const url=configured?.image||options.travelCatalogUrl||'https://alohandote-guias.vercel.app/bot/tarifas-viajes.png';
   const travelIntro='🚘 Te comparto nuestro catálogo de tarifas para viajes. Los precios y la disponibilidad están sujetos a confirmación según el destino y la duración.';
   messages.push({type:'text',text:returning?withRecurringGreeting(travelIntro):travelIntro});
   messages.push({type:'image',url});
  }
  const city=n.match(distantCity)?.[0];
  if(aiMatches&&ai.travel&&ai.destination)s.data.travelDestination=ai.destination;else if(city)s.data.travelDestination=city;
  else if(s.travelAwaitingDestination&&text&&!parsed.recognized&&!travelWords.test(n)&&!/[?¿]/.test(text)&&n.length>2&&!/^(hola|gracias|ok|si|no|listo|buenas)$/.test(n))s.data.travelDestination=text;
  s.data.travelRequest=true;
  s.data.answers.travel={label:'Viaje',value:s.data.travelDestination||'Destino por confirmar'};
  const respond=reply=>{if(messages.length)messages.push({type:'text',text:reply});return end(reply);};
  if(!s.data.travelDestination){s.travelAwaitingDestination=true;return respond('📍 ¿A qué destino deseas viajar?');}
  s.travelAwaitingDestination=false;
  if(parsed.error)return respond(parsed.error);
  const missing=carMissingMessage(s.carPartial,preferenceChanged?s.data.transmissionPreference:'');
  if(missing)return respond(missing);
  try{Object.assign(s.data,carRequest({...s.data,...s.carPartial},options.now||new Date()));}catch(error){return respond(error.message+'\n\nIndícame el dato que deseas corregir.');}
  s.data.answers.car_dates={label:'Retiro y devolución',value:dateLabel(s.data.startDate)+' '+s.data.deliveryTime+' al '+dateLabel(s.data.endDate)+' '+s.data.returnTime};
  if(!carEnabled)return pass('Perfecto, ya tengo los datos del viaje. Nuestro equipo confirmará los vehículos disponibles y la tarifa correspondiente a tu recorrido.');
  s.carPartial={};s.stage='availability_search';s.mode='bot';
  return {...end(),availability:true};
 }
 if(key==='lodging'&&s.stage==='lodging_correct')return correctLodging();
 if(s.stage==='module'||!String(s.stage).startsWith('q:')&&s.flowSchema!==3){
  let initialLodgingPrompt='';
  if(s.sharedDates?.startDate&&s.sharedDates?.endDate){
   if(key==='car')s.carPartial={...s.sharedDates,...(s.carPartial||{})};
   else{const shared=parseLodgingDates('entrada '+s.sharedDates.startDate+' y salida '+s.sharedDates.endDate,{now:options.now||new Date()});if(!shared.error)saveLodgingDates(s,m,shared.data);}
   delete s.sharedDates;
  }
  if(carried){/* The menu response is a service, never a guest count. */}
  else if(key==='lodging'&&!briefStay&&ai?.ambiguous&&ai.intent==='new_request'&&!hasAiDates&&!explicitService){
   saveLodgingGuests(s,m,text,{embedded:true});
  }else if(key==='lodging'&&(hasAiDates||aiGuest!==null)){
   initialLodgingPrompt=lodgeAI();
   if(!hasAiDates){const dates=parseLodgingDates(text,{now:options.now||new Date()});if(dates.recognized&&!dates.error)saveLodgingDates(s,m,dates.data);}
   if(aiGuest===null)saveLodgingGuests(s,m,text,{embedded:true});
  }else if(key==='lodging'){
   saveLodgingGuests(s,m,text,{embedded:true});
   const dates=parseLodgingDates(text,{now:options.now||new Date()});
   if(dates.recognized&&!dates.error)saveLodgingDates(s,m,dates.data);
   else if(dates.recognized){initialLodgingPrompt=dates.error;const q=m.questions.find(q=>q.type==='dates');if(q)s.partial={id:q.id,signature:JSON.stringify([q.type,q.fields,q.min,q.max,q.options]),data:Object.fromEntries(Object.entries(dates.data).filter(([,v])=>v!==undefined))};}
  }
  s.flowSchema=3;
  const result=carEnabled?((aiIntake||Object.keys(s.carPartial||{}).length||parseNaturalRequest(text,{now:options.now||new Date()}).recognized)?collectCar():askCar()):m.mode==='stayActive'&&!returning?listen():m.mode==='afterIntro'&&!returning?pass(m.completion):next();
  if(initialLodgingPrompt&&result.session.stage===('q:'+m.questions.find(q=>q.type==='dates')?.id))result.reply=initialLodgingPrompt;
  if(returning){
   const intro='Con gusto te ayudo a consultar las opciones de '+(key==='lodging'?'alojamientos':'vehículos')+' disponibles.';
   if(key==='lodging'&&result.session.stage===('q:'+m.questions.find(q=>q.type==='dates')?.id)&&!initialLodgingPrompt)result.reply=recurringDates;
   if(!result.availability){result.reply=withRecurringGreeting([intro,result.reply].filter(Boolean).join('\n\n'));}
   return result;
  }
  if(m.intro)messages.push({type:'text',text:m.intro});if(m.image)messages.push({type:'image',url:m.image});if(m.conditions)messages.push({type:'text',text:m.conditions});if(result.reply)messages.push({type:'text',text:result.reply});return result;
 }
 if(s.stage==='availability_confirm'){
  if(key==='car'&&aiMatches&&ai.intent==='change_request'&&aiIntake){
   s.carPartial=Object.fromEntries(['startDate','endDate','deliveryTime','returnTime'].filter(k=>s.data[k]).map(k=>[k,s.data[k]]));
   return collectCar();
  }
  if(key==='lodging'&&aiMatches&&ai.intent==='change_request'&&(hasAiDates||aiGuest!==null)){
   const error=lodgeAI();if(error){const q=m.questions.find(q=>q.type==='dates');if(q)s.stage='q:'+q.id;return end(error);}return next();
  }
  if(key==='lodging'&&/^no[.!]?$/.test(n)){s.stage='lodging_correct';return end('¿Qué deseas actualizar: las *fechas* o la cantidad de *huéspedes*?');}
  if(key==='lodging'&&!yes&&n!=='no')return correctLodging();
  if(yes||n==='afirmativo'){s.stage='availability_search';return {...end(),availability:true};}
  if(/^(no|corregir|cambiar)[.!]?$/.test(n)){s.data={service:m.label,answers:{}};return carEnabled?askCar():next();}
  return end('Para consultar con los datos correctos, responde *Sí* para confirmarlos o *No* para corregirlos.');
 }
 if(['options_sent','options_empty'].includes(s.stage)){
  if(key==='lodging'&&/\b(?:somos|seremos|seriamos|al final somos|ahora somos|en total somos|para)\s+(?:\d{1,2}|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/.test(n)&&(/\b(?:personas|huespedes|adultos|ninos)\b/.test(n)||/^(?:al final |ahora )?(?:somos|seremos|seriamos)\s+(?:\d{1,2}|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)[.! ]*$/.test(n))){
   const groupText=/^(?:al final |ahora )?(?:somos|seremos|seriamos)\s+(?:\d{1,2}|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)[.! ]*$/.test(n)?n.replace(/[.! ]+$/,'')+' personas':text;
   if(saveLodgingGuests(s,m,groupText,{embedded:true})){
    delete s.data.availabilityProposal;delete s.data.chosenOption;delete s.data.selectionMessage;
    const dates=parseLodgingDates(text,{now:options.now||new Date(),previous:s.data});
    if(dates.recognized){if(dates.error){s.stage='lodging_correct';return end(dates.error);}saveLodgingDates(s,m,dates.data);}
    return next();
   }
  }

  if(/^(?:otras fechas|otra fecha|cambiar fechas|quiero cambiar las fechas)[.!]?$/.test(n)){
   delete s.data.availabilityProposal;delete s.data.chosenOption;delete s.data.selectionMessage;
   if(key==='car'&&carEnabled){
    s.carPartial=Object.fromEntries(['deliveryTime','returnTime'].filter(k=>s.data[k]).map(k=>[k,s.data[k]]));
    delete s.data.startDate;delete s.data.endDate;delete s.data.answers.car_dates;
    s.stage=s.data.travelRequest?'car_travel':'car_quote';
    return end('📅 ¿Qué nuevas fechas de recepción y devolución deseas consultar?');
   }
   if(key==='lodging'){for(const q of m.questions.filter(q=>q.type==='dates'))delete s.data.answers[q.id];delete s.data.startDate;delete s.data.endDate;s.partial={};return next();}
  }
  if(/^(?:otras opciones|otra opcion|alguna otra opcion|tienes mas opciones|quiero ver otras opciones)[.!]?$/.test(n)){
   return end(key==='car'?'Con gusto. ¿Quieres cambiar de modelo, transmisión, fechas o presupuesto?':'Con gusto. ¿Quieres cambiar las fechas, ubicación, presupuesto o características del alojamiento?');
  }

  if(/\b(?:mas economico|mas economica|mas baratos?|mas baratas?|algo economico|algo mas barato)\b/.test(n)&&!preferenceChanged){
   s.data.awaitingBudget=true;return end(key==='car'?'Con gusto reviso alternativas. ¿Cuál es tu presupuesto aproximado en euros, por día o por todo el alquiler?':'Con gusto reviso alternativas. ¿Cuál es tu presupuesto aproximado en dólares, por noche o por toda la estadía?');
  }

  const correction=/\b(?:mejor|cambiar|cambio|otras fechas|otra fecha|en vez de|mas economico|mas economica|mas barato|mas barata|mas tarde|mas temprano)\b/.test(n);
  const localCar=key==='car'&&(parseNaturalRequest(text,{now:options.now||new Date(),previous:pendingCarFields(s.data)}).recognized||!!relativeCarTime(text,pendingCarFields(s.data)));
  const localLodging=key==='lodging'&&parseLodgingDates(text,{now:options.now||new Date(),previous:s.data}).recognized;
  if(preferenceChanged||(key==='car'&&modelEnquiry&&carEnabled)||(correction||s.stage==='options_empty')&&(localCar||localLodging)){
   delete s.data.availabilityProposal;delete s.data.chosenOption;delete s.data.selectionMessage;
   if(key==='car'&&carEnabled){s.carPartial={...pendingCarFields(s.data),...(s.carPartial||{})};return collectCar();}
   if(key==='lodging'){if(localLodging){const d=parseLodgingDates(text,{now:options.now||new Date(),previous:s.data});if(d.error)return end(d.error);saveLodgingDates(s,m,d.data);}return next();}
  }
  if(aiMatches&&ai.intent==='change_request'&&(hasAiDates||hasAiTimes||aiGuest!==null)){
   delete s.data.availabilityProposal;delete s.data.chosenOption;delete s.data.selectionMessage;
   if(key==='car'&&carEnabled){s.carPartial=Object.fromEntries(['startDate','endDate','deliveryTime','returnTime'].filter(k=>s.data[k]).map(k=>[k,s.data[k]]));return collectCar();}
   if(key==='lodging'){const error=lodgeAI();if(error){const q=m.questions.find(q=>q.type==='dates');if(q)s.stage='q:'+q.id;return end(error);}return next();}
  }
  if(/^(gracias|ok|listo)[.!]?$/.test(n))return end();
  if(s.stage==='options_empty')return end('Puedo consultar otras fechas o ajustar tus preferencias. ¿Qué te gustaría cambiar?');
  s.data.selectionMessage=text;const matches=(s.data.availabilityProposal?.items||[]).filter(item=>n.includes(normalize(item.name)));if(matches.length===1)s.data.chosenOption=matches[0];
  const known=m.faqs.find(f=>aliasMatches(text,f.aliases));
  if(known&&!known.handoff){if(known.answer)messages.push({type:'text',text:known.answer});if(known.image)messages.push({type:'image',url:known.image});return end(known.answer||'');}
  return pass('Con gusto. Nuestro equipo continuará contigo para resolver tu consulta y confirmar disponibilidad antes de reservar.');
 }
 // Un chat de la versión anterior migra al primer paso del servicio sin interpretar un dato con otro tipo.
 if(!String(s.stage).startsWith('q:')&&s.stage!=='listening'&&s.stage!=='car_quote')return m.mode==='stayActive'&&!input.returningClient?listen():next();
 if(key==='lodging'&&/^(alojamiento|alojamientos|airbnb|arb)$/.test(n)){
  const q=m.questions.find(q=>'q:'+q.id===s.stage);if(q?.type==='dates'&&s.partial?.id===q.id)return end(parseLodgingDates('',{now:options.now||new Date(),previous:s.partial.data}).error||questionText(q,key));
  return q?end(questionText(q,key)):next();
 }
 const faq=modelEnquiry&&carEnabled?null:m.faqs.find(f=>aliasMatches(text,f.aliases));
 if(faq){if(faq.answer)messages.push({type:'text',text:faq.answer});if(faq.image)messages.push({type:'image',url:faq.image});const result=faq.handoff?pass(m.completion):carEnabled?end(carMissingMessage(s.carPartial||{},s.data.transmissionPreference)||carPrompt):m.mode==='stayActive'&&!input.returningClient?listen():next();if(result.reply)messages.push({type:'text',text:result.reply});return result;}
 if(/\b(catalogo|condiciones)\b/.test(n)){if(n.includes('catalogo')&&m.image)messages.push({type:'image',url:m.image});if(n.includes('condiciones')&&m.conditions)messages.push({type:'text',text:m.conditions});if(messages.length){const result=carEnabled?askCar():m.mode==='stayActive'&&!input.returningClient?listen():next();if(result.reply)messages.push({type:'text',text:result.reply});return result;}}
 if(carEnabled&&(s.stage==='car_quote'||s.stage==='listening')){
  return collectCar();
 }
 if(key==='lodging'&&!s.pendingNights){
  const current=m.questions.find(q=>'q:'+q.id===s.stage);
  const confused=/\b(?:no|ni) (?:entiendo|comprendo)(?: (?:su|tu|la) pregunta)?\b/.test(n);
  if(current?.type==='dates'&&confused&&!briefStay){
   const start=s.partial?.data?.startDate;
   return end(start?'Tengo tu entrada el '+stayLabel(start)+'. Solo me falta el día en que dejarías el apartamento. Puedes escribir el día y el mes.':'¿Qué día llegas y qué día dejas el apartamento? Puedes escribir, por ejemplo, «del 30 de diciembre al 2 de enero».');
  }
  if(current?.type==='people'&&s.data.startDate&&s.data.endDate){
   const dates='Del '+stayLabel(s.data.startDate)+' al '+stayLabel(s.data.endDate)+'. ';
   const commitGroup=(count,description)=>{
    if(!saveLodgingGuests(s,m,count+' personas',{embedded:true}))return end('¿Cuántas personas son en total, incluyendo bebés? Puedo consultar de '+current.min+' a '+current.max+' huéspedes.');
    s.data.guestDescription=description;
    delete s.familyCheck;delete s.partial;
    return next();
   };
   if(familyInput){
    if(!familyInput.clarify)return commitGroup(familyInput.count,text);
    s.familyCheck=familyInput;
    return end('👥 ¿Son '+familyInput.base+' en total, incluyendo '+(/beb/.test(n)?'al bebé':'a los menores')+', o son '+familyInput.count+'?');
   }
   if(s.familyCheck){
    const f=s.familyCheck;
    const answer=n.replace(/[.!?,]/g,'').trim();
    const count=lodgingPeopleNumber(answer.replace(/ (?:en total|incluyendo al bebe|con el bebe incluido|incluido el bebe)$/,''));
    if(Number.isInteger(count))return commitGroup(count,'Total confirmado: '+count+' · '+f.description);
    if(/^(?:ya )?(?:esta incluido|incluido|incluida|ya lo conte|incluye al bebe)$/.test(answer))return commitGroup(f.base,'Total confirmado: '+f.base+' · '+f.description);
    if(/^(?:aparte|es aparte|el bebe aparte|no esta incluido)$/.test(answer))return commitGroup(f.count,'Total confirmado: '+f.count+' · '+f.description);
    if(!confused&&parseLodgingDates(text,{now:stayNow}).data?.endDate)delete s.familyCheck;
    else return end(dates+'Contando a todos, también al menor, ¿cuántos se hospedarán? Escribe solo el total.');
   }
   if(confused&&!briefStay)return end(dates+'Ya tengo las fechas. Solo necesito el total de personas, incluyendo niños y bebés.');
   if(repeatingCheckout&&briefStay&&!briefStay.error&&briefStay.data.endDate!==s.data.endDate){
    saveLodgingDates(s,m,briefStay.data);return next();
   }
   if(briefStay?.data?.startDate===s.data.startDate&&briefStay.data.endDate===s.data.endDate)return end(dates+'¿Cuántas personas se hospedarán en total?');
  }
 }
 if(key==='lodging'&&(hasAiDates||aiGuest!==null)&&m.questions.some(q=>'q:'+q.id===s.stage&&['dates','people'].includes(q.type))){
  const error=lodgeAI();
  if(error){const q=m.questions.find(q=>q.type==='dates');if(q)s.stage='q:'+q.id;return end(error);}
  return next();
 }
 const lodgingQuestion=key==='lodging'?m.questions.find(q=>'q:'+q.id===s.stage):null;
 const lodgingInput=lodgingQuestion&&['dates','people'].includes(lodgingQuestion.type)?parseLodgingDates(text,{now:options.now||new Date(),previous:s.partial?.data||s.data}):null;
 if(lodgingQuestion?.type==='people'){
  const askNight=()=>end((s.data.passengers?'👥 '+s.data.passengers+(s.data.passengers===1?' huésped. ':' huéspedes. '):'')+'¿Qué noche prefieres consultar, del '+s.pendingNights.map(d=>stayLabel(d.startDate).slice(0,5)+' al '+stayLabel(d.endDate).slice(0,5)).join(' o del ')+'?');
  if(s.pendingNights){
   const todayVE=new Date(new Date(options.now||Date.now()).getTime()-14400000).toISOString().slice(0,10);
   const choice=n.replace(/[¿?¡!.,]/g,'').trim();
   const dayChoice=choice.replace(/ (?:para|somos) (?:[1-8]|uno|dos|tres|cuatro|cinco|seis|siete|ocho)(?: personas?)?$/,'');
   const selected=s.pendingNights.find((d,i)=>[stayLabel(d.startDate),stayLabel(d.startDate).slice(0,5),i?'la segunda':'la primera',d.startDate===todayVE?'hoy':(Date.parse(d.startDate)-Date.parse(todayVE)===86400000?'mañana':'')].filter(Boolean).some(x=>normalize(x)===dayChoice));
   if(selected){
    delete s.pendingNights;
    if(selected.startDate<todayVE){delete s.data.answers[m.questions.find(item=>item.type==='dates').id];delete s.data.startDate;delete s.data.endDate;return next();}
    saveLodgingDates(s,m,selected);saveLodgingGuests(s,m,text,{embedded:true});return next();
   }
   if(saveLodgingGuests(s,m,text,{embedded:false}))return askNight();
   if(!lodgingInput?.recognized||lodgingInput.error)return askNight();
   delete s.pendingNights;
  }
  if(nightInput?.startDate&&s.data.endDate===nightInput.startDate&&Date.parse(s.data.endDate)-Date.parse(s.data.startDate)===86400000&&/\b(?:puede ser|podria ser|tambien|otra opcion)\b/.test(n)&&!/\b(?:mejor|cambia|cambio|prefiero)\b/.test(n)){
   s.pendingNights=[{startDate:s.data.startDate,endDate:s.data.endDate},nightInput];
   saveLodgingGuests(s,m,text,{embedded:true});return askNight();
  }
  if(nightInput?.startDate){saveLodgingDates(s,m,nightInput);saveLodgingGuests(s,m,text,{embedded:true});return next();}
 }
 if(lodgingQuestion?.type==='people'&&lodgingInput?.recognized){if(lodgingInput.error)return end(lodgingInput.error);saveLodgingDates(s,m,lodgingInput.data);return saveLodgingGuests(s,m,text,{embedded:true})?next():end(questionText(lodgingQuestion,key));}
 const collectingLodging=lodgingQuestion?.type==='dates'&&(lodgingInput?.recognized||Number.isInteger(lodgingGuestCount(text,{embedded:true}).count));
 if(!collectingLodging&&(/[¿?]/.test(text)||/^(cuanto|cuantos|cual|cuales|como|puedo|pueden|tienen|tiene|hay|aceptan|que|donde|cuando|por que|es posible|se permite)\b/.test(n))){
  s.pendingQuestion=text;
  if(faq?.handoff)return pass(config.handoff);
  if(faq?.answer||faq?.image){if(faq.image)messages.push({type:'image',url:faq.image});const prompt=lodgingQuestion?questionText(lodgingQuestion,key):key==='car'?carPrompt:config.welcome;return end([faq.answer,prompt].filter(Boolean).join('\n\n'));}
  const prompt=lodgingQuestion?questionText(lodgingQuestion,key):key==='car'?carPrompt:config.welcome;
  return end(`Con gusto te ayudo a revisar las opciones disponibles. Para darte información correcta, primero completemos este dato:\n${prompt}`);
 }
 if(s.stage==='listening'&&/^(hola|buenas|gracias|ok|listo|si|no)$/.test(n))return listen();
 const q=m.questions.find(q=>'q:'+q.id===s.stage);if(!q)return m.mode==='stayActive'&&!input.returningClient?listen():next();
 const signature=JSON.stringify([q.type,q.fields,q.min,q.max,q.options]);
 const parsed=parseAnswer(q,text,s.partial?.id===q.id&&s.partial.signature===signature?s.partial.data:{},options.now||new Date(),{serviceKey:key});
 if(key==='lodging'&&q.type!=='people')saveLodgingGuests(s,m,text,{embedded:true});
 if(parsed.error){s.partial={id:q.id,signature,data:parsed.parsed};const reply=key==='lodging'&&['dates','people'].includes(q.type)?parsed.error:parsed.error+'\n\n'+questionText(q,key);return end(faq?.answer?`${faq.answer}\n\n${reply}`:reply);}
 s.partial={};s.data.answers[q.id]={label:q.label,value:parsed.value};Object.assign(s.data,parsed.parsed);if(key==='lodging'&&q.type!=='people')saveLodgingGuests(s,m,text,{embedded:true});
 if(q.handoffAfter)return pass(m.completion);
 if(faq?.handoff)return pass(m.completion);
 const result=next();
 if(faq?.answer&&result.reply)result.reply=`${faq.answer}\n\n${result.reply}`;
 if(key==='lodging'&&q.type==='dates'&&String(result.session.stage).startsWith('q:')&&result.reply&&!faq?.answer)result.reply=`Perfecto, ${result.reply}`;
 return result;
}
