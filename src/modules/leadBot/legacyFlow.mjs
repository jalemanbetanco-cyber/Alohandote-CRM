import {normalize,aliasMatches} from "./legacyConfig.mjs";
export const BOT_VERSION=178;
const trim=v=>String(v??'').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim().slice(0,1500);
const norm=v=>trim(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const dateOk=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const timeOk=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const freshSession=()=>({stage:'service',mode:'bot',data:{},turns:0,cycle:1});
export function extractDates(text){return [...String(text).matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b|\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g)].map(m=>m[1]?`${m[1]}-${m[2]}-${m[3]}`:`${m[6]}-${m[5].padStart(2,'0')}-${m[4].padStart(2,'0')}`).filter(dateOk);}
export function extractTimes(text){return [...String(text).matchAll(/\b(\d{1,2}):(\d{2})\s*(am|pm|a\.\s*m\.|p\.\s*m\.)?/gi)].map(m=>{let h=Number(m[1]);const suffix=(m[3]||'').replace(/[.\s]/g,'').toLowerCase();if(suffix&&(!h||h>12))return '';if(suffix)h=h%12+(suffix==='pm'?12:0);const t=`${String(h).padStart(2,'0')}:${m[2]}`;return timeOk(t)?t:'';}).filter(Boolean);}
const labelDate=v=>v?.split('-').reverse().join('/')||'';
export function requestSummary(data={}){
 const fields=data.flowFields||['name','dates','times','transmission','passengers','delivery','return'];const included=k=>fields.includes(k);
 const lines=[data.service?'Solicitud de '+data.service:'🚘 Solicitud de renta car'];
 if(included('name'))lines.push('Nombre: '+(data.customerName||'Por indicar'));
 if(included('dates')||included('times')){lines.push('Entrega: '+(included('dates')?labelDate(data.startDate):'')+' '+(included('times')?(data.deliveryTime||'Por indicar'):''));lines.push('Devolución: '+(included('dates')?labelDate(data.endDate):'')+' '+(included('times')?(data.returnTime||'Por indicar'):''));}
 if(included('passengers'))lines.push('Personas: '+(data.passengers||'Por indicar'));
 if(included('transmission'))lines.push('Transmisión: '+(data.transmission||'Por indicar'));
 if(included('delivery'))lines.push('Entregar en: '+(data.deliveryLocation||'Por indicar'));
 if(included('return'))lines.push('Recibir en: '+(data.returnLocation||'Por indicar'));
 for(const [k,v]of Object.entries(data.customAnswers||{}))if(!data.flowFields||included(k))lines.push((data.customLabels?.[k]||k)+': '+v);
 return lines.join('\n');
}
function nextQuestion(s){
 const c=s.flowConfig;if(!c)return baseQuestion(s);
 const fields={dates:['startDate','endDate'],times:['deliveryTime','returnTime'],transmission:['transmission'],passengers:['passengers'],delivery:['deliveryLocation'],return:['returnLocation'],name:['customerName']};
 for(const key of c.order){if(key.startsWith('custom_')?!s.data.customAnswers?.[key]:fields[key].some(f=>!s.data[f])){s.stage=key;return c.questions[key];}}
 s.stage='confirm';return requestSummary(s.data)+'\n\n'+c.questions.confirm;
}
function baseQuestion(s){const d=s.data;if(!d.startDate||!d.endDate){s.stage='dates';return '¿Qué fechas necesitas? Indica entrada y devolución con día, mes y año. Ejemplo: 10/12/2026 al 13/12/2026.';}if(!d.deliveryTime||!d.returnTime){s.stage='times';return '¿A qué hora recibirías el vehículo y a qué hora lo devolverías? Ejemplo: entrega 10:30 am y devolución 2:00 pm.';}if(!d.transmission){s.stage='transmission';return '¿Qué transmisión prefieres?\n1. Automático\n2. Sincrónico\n3. Me sirve cualquiera';}if(!d.passengers){s.stage='passengers';return '¿Cuántas personas viajarán en el vehículo?';}if(!d.deliveryLocation){s.stage='delivery';return '📍 ¿Dónde necesitas recibir el vehículo? Escribe el lugar o la dirección.';}if(!d.returnLocation){s.stage='return';return '📍 ¿Dónde lo devolverías? Puedes escribir «mismo lugar».';}if(!d.customerName){s.stage='name';return '¿Cuál es tu nombre y apellido?';}s.stage='confirm';return requestSummary(d)+'\n\n¿Está correcto? Responde «Sí» para pasar la solicitud al equipo o «Corregir» para cambiar los datos.';}
function coreStep(previous,input,{now=new Date(),faq={}}={}){
 const s=structuredClone(previous||freshSession());s.data||={};s.turns=(s.turns||0)+1;
 const text=trim(input.text),n=norm(text);let handoff=false,reply='';
 const end=()=>({session:s,reply,handoff,summary:requestSummary(s.data)});
 if(s.mode==='human')return end();
 const human=message=>{s.mode='human';s.stage='human';handoff=true;reply=message;return end();};
 if(/\b(asesor|persona|humano|agente|operador|descuento|negociar|rebaja|reducir|menor deposito|bajar.*garantia|bajar.*deposito|reclamo|emergencia)\b/.test(n)||(/deposito|garantia/.test(n)&&/menor|menos|reduc|rebaj|negoci/.test(n))||s.turns>35)return human('Voy a pasar tu consulta al equipo de Alohandote para que te ayude 😊');
 if(['image','audio','video','document','sticker'].includes(input.type))return human('Recibimos tu archivo. Una persona del equipo lo revisará y continuará contigo. 😊');
 if(s.stage==='confirm'&&/^(si|sí|correcto|confirmar|confirmado|1|ok)[.!\s]*$/i.test(n))return human('¡Gracias! 😊 Tu solicitud quedó registrada. Nuestro equipo revisará disponibilidad y precio final para enviarte las opciones.');
 if(s.stage==='confirm'&&/correg|cambiar|no/.test(n)){s.stage='correction';reply='¿Qué dato quieres corregir? Escribe: fechas, horas, transmisión, personas, entrega, devolución o nombre.'+(s.flowConfig?.customQuestions?.length?' También puedes escribir: '+s.flowConfig.customQuestions.map(q=>q.label).join(', ')+'.':'');return end();}
 if(s.stage==='correction'){
  const groups={fechas:['startDate','endDate'],horas:['deliveryTime','returnTime'],transmision:['transmission'],personas:['passengers'],entrega:['deliveryLocation'],devolucion:['returnLocation'],nombre:['customerName']};
  const key=Object.keys(groups).find(k=>n.includes(k));if(key){for(const field of groups[key])delete s.data[field];reply=nextQuestion(s);return end();}reply='Elige el dato: fechas, horas, transmisión, personas, entrega, devolución o nombre.';return end();
 }
 if(/\b(garantia|deposito|requisito|kilometraje|kilometros|condiciones)\b/.test(n)){
  const key=/garantia|deposito/.test(n)?'deposit':/requisito/.test(n)?'requirements':/kilomet/.test(n)?'kilometres':'conditions';
  if(!faq[key])return human('Nuestro equipo te confirmará las condiciones vigentes y resolverá tu consulta. 😊');
  reply=String(faq[key]).slice(0,900)+'\n\n'+nextQuestion(s);return end();
 }
 if(s.stage==='service'){
  if(/aloj|apart|hosped/.test(n)||n==='2'){s.data.service='Alojamientos';return human('Te pondremos en contacto con el equipo de alojamientos para atender tu consulta 😊');}
  if(/traslad|transfer/.test(n)||n==='3'){s.data.service='Traslados';return human('Te pondremos en contacto con el equipo de traslados para atender tu consulta 😊');}
  if(!/carro|vehiculo|renta|auto|alquil.*car/.test(n)&&n!=='1'){reply='Hola 👋 Soy el asistente de Alohandote. ¿Qué servicio necesitas?\n1. Renta car\n2. Alojamientos\n3. Traslados\nTambién puedes escribir «asesor».';return end();}
  s.stage='dates';
 }
 // Conservar fechas/horas ya indicadas en cualquier etapa; no interpretar números sueltos como fechas.
 const dates=extractDates(text),times=extractTimes(text);
 if(/automatic/.test(n))s.data.transmission='Automático';else if(/sincron|manual/.test(n))s.data.transmission='Sincrónico';
 const people=n.match(/(?:somos|para)\s+(\d{1,2})\s*(?:personas|pasajeros)?/);if(people&&Number(people[1])>0&&Number(people[1])<=20)s.data.passengers=Number(people[1]);
 if(dates.length>=2){s.data.startDate=dates[0];s.data.endDate=dates[1];}
 const today=new Date(new Date(now).getTime()-4*3600000).toISOString().slice(0,10);
 if(dates.length>=2&&dates[0]<today){delete s.data.startDate;delete s.data.endDate;reply='La fecha de entrega ya pasó. Confirma las fechas con día, mes y año.';return end();}
 if(times.length>=2){s.data.deliveryTime=times[0];s.data.returnTime=times[1];}
 if(dates.length>=2&&s.data.endDate<s.data.startDate){delete s.data.startDate;delete s.data.endDate;reply='La devolución no puede ser anterior a la entrega. Indica nuevamente ambas fechas con año.';return end();}
 if(s.data.startDate&&s.data.endDate&&s.data.deliveryTime&&s.data.returnTime&&s.data.startDate===s.data.endDate&&s.data.returnTime<=s.data.deliveryTime){delete s.data.deliveryTime;delete s.data.returnTime;reply='En un alquiler del mismo día, la devolución debe ser posterior a la entrega. Indica ambas horas.';return end();}
 if(s.stage==='transmission'){if(n==='1'||/automatic/.test(n))s.data.transmission='Automático';else if(n==='2'||/sincron|manual/.test(n))s.data.transmission='Sincrónico';else if(n==='3'||/cualquiera|indiferente/.test(n))s.data.transmission='Indiferente';}
 else if(s.stage==='passengers'){const m=n.match(/^([1-9]|1\d|20)(?:\s*(?:persona|personas|pasajeros))?[.!]?$/);if(m)s.data.passengers=Number(m[1]);}
 else if(s.stage==='delivery'&&text.length>=3&&!dates.length&&!times.length)s.data.deliveryLocation=text.slice(0,300);
 else if(s.stage==='return'&&text.length>=3&&!dates.length&&!times.length)s.data.returnLocation=/mismo|igual/.test(n)?(s.data.deliveryLocation||''):text.slice(0,300);
 else if(s.stage==='name'&&text.split(' ').length>=2&&/[a-záéíóúñ]/i.test(text))s.data.customerName=text.slice(0,160);
 reply=nextQuestion(s);return end();
}
export function leadProjection(session,phone,profileName='',at=new Date().toISOString()){
 const d=session.data||{};
 return {module:d.service||'Renta Car',serviceType:d.service||'Renta Car',status:'lead',pipelineStatus:'Lead recibido',customerName:d.customerName||profileName||'Lead de WhatsApp',phone,customerId:'',vehicleId:'',accommodationId:'',startDate:d.startDate||'',endDate:d.endDate||'',deliveryTime:d.deliveryTime||'',returnTime:d.returnTime||'',deliveryLocation:d.deliveryLocation||'',returnLocation:d.returnLocation||'',channel:'WhatsApp',totalAmount:'',amount:'',note:requestSummary(d),botTransmission:d.transmission||'',botPassengers:d.passengers||0,botSource:true,botVersion:BOT_VERSION,botNeedsHuman:true,updatedAt:at,lastContactAt:at,createdByUid:'',createdByEmail:'',createdByName:'Asistente Alohandote'};
}

// El contenido se aplica en cada turno; no se guarda una copia dentro de la conversación.
export function stepSession(previous,input,options={}){
 const config=options.content;
 if(!config)return coreStep(previous,input,options);
 const s=structuredClone(previous||freshSession());s.data||={};
 const finish=(session,reply,messages=[],extra={})=>{delete session.flowConfig;return {session,reply,messages,handoff:false,summary:requestSummary(session.data),...extra};};
 if(s.mode==='human')return finish(s,'');
 const n=normalize(input.text),faq=config.faqs.find(f=>aliasMatches(input.text,f.aliases));
 s.flowConfig=config;s.data.flowFields=[...config.order];
 const removable=['dates','times','transmission','passengers','delivery','return','name'];
 const resume=()=>s.stage==='service'?config.welcome:nextQuestion(s);
 // Las solicitudes explícitas de una persona siempre prevalecen sobre una FAQ.
 const wantsHuman=/\b(asesor|humano|persona|agente|operador|reclamo|emergencia|negociar|rebaja|descuento)\b/.test(n);
 const media=['image','audio','video','document','sticker'].includes(input.type);
 if(!wantsHuman&&!media&&(removable.includes(s.stage)||s.stage.startsWith('custom_'))&&!config.order.includes(s.stage))return finish(s,nextQuestion(s));
 if(!wantsHuman&&!media){
  if(faq){s.turns=(s.turns||0)+1;const reply=resume();return finish(s,reply,[{type:'text',text:faq.answer},{type:'text',text:reply}]);}
  const catalog=/\b(catalogo|precios|tarifas)\b/.test(n),conditions=/\b(condiciones|requisitos|deposito|garantia|kilometros|kilometraje)\b/.test(n);
  if(catalog||conditions){s.turns=(s.turns||0)+1;const messages=[];if(catalog&&config.catalogUrl)messages.push({type:'image',url:config.catalogUrl,caption:config.catalogCaption});if(conditions&&config.conditions)messages.push({type:'text',text:config.conditions});const reply=resume();messages.push({type:'text',text:reply});return finish(s,reply,messages);}
  if(s.stage==='service'&&aliasMatches(input.text,config.lodgingAliases)){s.data.service='Alojamientos';s.data.flowFields=[];s.mode='human';s.stage='human';return finish(s,config.lodgingHandoff,[],{handoff:true});}
  if(s.stage==='service'&&aliasMatches(input.text,config.carAliases)){
   s.data.service='Renta Car';s.stage='dates';const next=coreStep(s,{...input,text:input.text+' renta car'},options);const reply=next.reply;
   const messages=[];if(config.intro)messages.push({type:'text',text:config.intro});if(config.catalogUrl)messages.push({type:'image',url:config.catalogUrl,caption:config.catalogCaption});if(config.conditions)messages.push({type:'text',text:config.conditions});if(reply)messages.push({type:'text',text:reply});return finish(next.session,reply,messages,{handoff:next.handoff});
  }
  // Una consulta nueva nunca se convierte accidentalmente en nombre o dirección.
  if(/[¿?]/.test(input.text||'')||/^(cuanto|cuantos|cual|cuales|como|puedo|pueden|tienen|tiene|hay|incluye|aceptan|se puede|que|donde|cuando|por que|es posible|se permite|me puedes|me podrias)\b/.test(n)){
   s.pendingQuestion=String(input.text).slice(0,1500);s.mode='human';s.stage='human';return finish(s,config.handoff,[],{handoff:true});
  }
 }
 if(s.stage==='service'&&!wantsHuman&&!media)return finish(s,config.welcome);
 if(!wantsHuman&&!media&&s.stage.startsWith('custom_')){s.data.customAnswers||={};s.data.customLabels||={};s.data.customAnswers[s.stage]=trim(input.text).slice(0,500);s.data.customLabels[s.stage]=config.customQuestions.find(q=>q.id===s.stage)?.label||s.stage;return finish(s,nextQuestion(s));}
 if(!wantsHuman&&!media&&s.stage==='correction'){const q=config.customQuestions.find(q=>normalize(q.label)===n);if(q){delete s.data.customAnswers?.[q.id];return finish(s,nextQuestion(s));}}
 const next=coreStep(s,input,options);
 if(!next.handoff&&next.session.stage==='return'&&/mismo|igual/.test(n)&&!next.session.data.deliveryLocation)next.reply='Indica la dirección de devolución. No tenemos un lugar de entrega guardado para usar «mismo lugar».';
 if(next.handoff){next.reply=s.stage==='confirm'&&/^(si|correcto|confirmar|confirmado|1|ok)$/.test(n)?config.confirmation:config.handoff;}
 return finish(next.session,next.reply,[],{handoff:next.handoff});
}
