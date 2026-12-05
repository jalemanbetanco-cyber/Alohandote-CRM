// Server-side alternative planning. Suggestions are not bookings or published catalogues.
const DAY=86400000, TTL=10*60*1000;
const dateLabel=v=>v.split('-').reverse().join('/');
const money=(v,c)=>new Intl.NumberFormat('es-VE',{style:'currency',currency:c,maximumFractionDigits:2}).format(v);
const shift=(v,n)=>new Date(Date.parse(v+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
export function alternativeVariants(service,data,now,settings){
 const axes=[], car=service==='car', budgetKey=car?'carBudget':'lodgingBudget';
 if(data.rememberedAssetId)axes.push({patch:{rememberedAssetId:''},label:'Consultar otros '+(car?'vehículos':'alojamientos')});
 if(car){
  if(data.modelPreference)axes.push({patch:{modelPreference:''},label:'Consultar otros modelos'});
  if(['automatic','manual'].includes(data.transmissionPreference))axes.push({patch:{transmissionPreference:data.transmissionPreference==='automatic'?'manual':'automatic',transmissionFallback:''},label:data.transmissionPreference==='automatic'?'Cambiar a vehículos sincrónicos':'Cambiar a vehículos automáticos'});
 }else{
  const p=data.lodgingPreferences||{};
  for(const [k,label] of [['location','Ampliar la zona de búsqueda'],['pool','Consultar opciones sin exigir piscina'],['parking','Consultar opciones sin exigir estacionamiento']]){
   if(p[k]){const rest={...p};delete rest[k];axes.push({patch:{lodgingPreferences:rest},label});}
  }
 }
 const b=data[budgetKey];const canBudget=b&&b.currency===(car?'EUR':'USD')&&['unit','total'].includes(b.scope)&&finite(b.amount)&&b.amount>0&&!(car&&data.travelRequest);
 const budget=canBudget?{patch:{[budgetKey]:null},label:'Ajustar el presupuesto',relaxBudget:true}:null;
 if(budget)axes.unshift(budget);
 const list=[...axes];
 // Only combine explicitly described relaxations. Do not remove capacity, active/availability,
 // operational restrictions, travel destination, delivery hours, or authorization.
 if(budget)for(const a of axes.filter(v=>v!==budget))list.push({patch:{...a.patch,...budget.patch},label:a.label+' y ajustar el presupuesto',relaxBudget:true});
 if(car&&data.rememberedAssetId&&data.modelPreference)list.push({patch:{rememberedAssetId:'',modelPreference:''},label:'Consultar otros vehículos y modelos'});
 if(!car&&data.rememberedAssetId&&data.lodgingPreferences?.location)list.push({patch:{rememberedAssetId:'',lodgingPreferences:{...data.lodgingPreferences,location:''}},label:'Consultar otros alojamientos y zonas'});
 for(const n of [1,-1,2,-2]){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(data.startDate||'')||!/^\d{4}-\d{2}-\d{2}$/.test(data.endDate||''))break;
  const startDate=shift(data.startDate,n),endDate=shift(data.endDate,n),today=new Date(now-4*3600000).toISOString().slice(0,10);
  if(startDate<today||startDate<settings.from||endDate>settings.to)continue;
  list.push({patch:{startDate,endDate},label:'Consultar del '+dateLabel(startDate)+(car?' a las '+data.deliveryTime:'')+' al '+dateLabel(endDate)+(car?' a las '+data.returnTime:'')});
 }
 return list;
}
export function findAlternatives({service,data,now,settings,eligible}){
 if(settings.mode!=='auto')return [];
 const car=service==='car',budgetKey=car?'carBudget':'lodgingBudget',out=[],seen=new Set();let checks=0;
 for(const v of alternativeVariants(service,data,now,settings)){
  if(out.length>=3||checks>=12)break;
  const candidate={...data,...v.patch};
  checks++;const rows=eligible(candidate);if(!Array.isArray(rows)||!rows.length)continue;
  let patch={...v.patch},label=v.label;
  if(v.relaxBudget){
   if(checks>=12)break;
   const b=data[budgetKey],values=rows.map(a=>b.scope==='total'?a.totalPrice:Number(car?a.dailyRentalRate:a.nightlyRate)).filter(finite);
   if(!values.length)continue;
   const amount=Math.ceil(Math.min(...values)*100)/100;
   if(amount<=b.amount)continue;
   patch[budgetKey]={...b,amount};
   label=v.label+' a '+money(amount,b.currency)+(b.scope==='unit'?(car?' por día (lavado y aspirado aparte)':' por noche (limpieza aparte)'):' en total');
  }
  const verified=v.relaxBudget?(++checks,eligible({...data,...patch})):rows;if(!verified.length)continue;
  const key=JSON.stringify(patch);if(seen.has(key))continue;seen.add(key);
  out.push({id:out.length+1,label,patch,count:verified.length});
 }
 return out;
}
export function alternativeMessage(service,alternatives){
 const noun=service==='car'?'vehículos':'alojamientos';
 if(!alternatives.length)return 'Por ahora no encontré '+noun+' verificados entre las variantes que revisé. ¿Qué prefieres cambiar: las fechas o algún requisito? Si prefieres hablar con el equipo, escribe *asesor*.';
 return 'No encontré una coincidencia exacta con tu solicitud. Revisé el CRM y encontré estas posibles alternativas:\n\n'+alternatives.map(a=>'*'+a.id+'.* '+a.label+' ('+a.count+' '+(a.count===1?'opción verificada':'opciones verificadas')+' al consultar).').join('\n')+'\n\nResponde '+alternatives.map(a=>'*'+a.id+'*').join(' o ')+' para elegir una alternativa. Volveré a consultar disponibilidad antes de enviarte el catálogo. También puedes indicar otro cambio.';
}
export function alternativeFingerprint(service,data={}){
 const keys=service==='car'?['startDate','endDate','deliveryTime','returnTime','carPassengers','people','transmissionPreference','transmissionFallback','modelPreference','carBudget','travelRequest','travelDestination','rememberedAssetId']:['startDate','endDate','passengers','lodgingPreferences','lodgingBudget','rememberedAssetId'];
 return JSON.stringify(keys.map(k=>data[k]??null));
}
export function alternativeChoice(session,event,now){
 if(session.mode!=='bot'||session.stage!=='options_empty'||!['text','button','interactive'].includes(event.type||'text'))return null;
 const p=session.data?.availabilityProposal,n=norm(event.text);
 if(p?.status!=='no-options'||!Array.isArray(p.alternatives)||!p.alternatives.length)return null;
 const number=n.match(/^(?:(?:ver|elijo|quiero|selecciono|prefiero)\s+(?:la\s+)?)?(?:(?:alternativa|opcion)\s*)?([1-3])[.!]?$/);
 const canonical=v=>norm(v).replace(/[.!?¿¡]+$/g,'').replace(/\s+/g,' ').trim();
 const exact=p.alternatives.filter(a=>canonical(a.label)===canonical(n));
 const budgetKey=session.serviceKey==='car'?'carBudget':'lodgingBudget';
 // A price-only acceptance must match a unique offered price-only change.
 // Never infer authorization to change transmission, dates, zone or amenities.
 const budget=n.match(/^(?:ajustar|ajusta|subir|sube|aumentar|aumenta|cambiar|cambia|acepto)\s+(?:(?:el|mi)\s+)?presupuesto\s+(?:a|de)\s+(?:(eur|usd|euros?|dolares?|€|\$)\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:(eur|usd|euros?|dolares?|€|\$)\s*)?(por dia|por noche|en total|total)?[.!]?$/);
 let budgetMatches=[];
 if(budget&&(budget[1]||budget[3])&&!(budget[1]&&budget[3])){
  const unit=budget[1]||budget[3],currency=/^(?:eur|euros?|€)$/.test(unit)?'EUR':'USD',amount=Number(budget[2].replace(',','.'));
  const scope=budget[4]?(budget[4].includes('total')?'total':'unit'):null;
  const correctUnit=budget[4]!=='por dia'||session.serviceKey==='car';
  const correctNight=budget[4]!=='por noche'||session.serviceKey==='lodging';
  if(correctUnit&&correctNight)budgetMatches=p.alternatives.filter(a=>Object.keys(a.patch||{}).length===1&&a.patch[budgetKey]?.currency===currency&&a.patch[budgetKey]?.amount===amount&&(!scope||a.patch[budgetKey]?.scope===scope));
 }
 const vague=/^(?:ajusta|ajustar|cambia|cambiar|modifica|modificar)\s+(?:las|mis)\s+preferencias[.!]?$/.test(n);
 if(!number&&!exact.length&&!budget&&!vague)return null;
 if(!Number.isFinite(p.alternativesExpiresAt)||p.alternativesExpiresAt<=now||p.alternativesFingerprint!==alternativeFingerprint(session.serviceKey,session.data))return {expired:true};
 const a=number?p.alternatives.find(a=>a.id===Number(number[1])):exact.length===1?exact[0]:budgetMatches.length===1?budgetMatches[0]:null;
 return a?{choice:a}:{invalid:true};
}
export const alternativeExpiry=now=>now+TTL;
export function applyAlternative(session,choice,content){
 const s=structuredClone(session),d=s.data,car=s.serviceKey==='car',patch=choice.patch||{};
 // Apply only the exact change previously proposed by the server; never arbitrary client data.
 const allowed=car?['rememberedAssetId','modelPreference','transmissionPreference','transmissionFallback','carBudget','startDate','endDate']:['rememberedAssetId','lodgingPreferences','lodgingBudget','startDate','endDate'];
 for(const k of allowed)if(Object.hasOwn(patch,k))d[k]=structuredClone(patch[k]);
 d.answers||={};
 if(car){
  if(!d.modelPreference)delete d.answers.model;
  if(d.transmissionPreference==='automatic'||d.transmissionPreference==='manual')d.answers.transmission={label:'Transmisión',value:d.transmissionPreference==='automatic'?'Automático':'Sincrónico'};
  else delete d.answers.transmission;
  d.answers.car_dates={label:'Retiro y devolución',value:dateLabel(d.startDate)+' '+d.deliveryTime+' al '+dateLabel(d.endDate)+' '+d.returnTime};
 }else{
  const q=content?.modules?.lodging?.questions?.find(q=>q.type==='dates');
  if(q)d.answers[q.id]={label:q.label,value:dateLabel(d.startDate)+' al '+dateLabel(d.endDate)};
 }
 d.answers.alternative={label:'Alternativa autorizada',value:choice.label};
 delete d.availabilityProposal;delete d.chosenOption;delete d.selectionMessage;delete d.awaitingBudget;delete d.pendingBudgetAmount;
 s.carPartial={};s.partial={};s.stage='availability_search';s.mode='bot';
 return s;
}
