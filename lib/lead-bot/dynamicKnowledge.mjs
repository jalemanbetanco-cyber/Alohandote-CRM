import {humanPriority} from './humanPriority.mjs';
// Explicit, reversible publication of reviewed FAQ. Never executes instructions or mutates inventory.
const base=db=>db.collection('leadBotAudit').doc('learning-memory-v1');
const registry=db=>base(db).collection('trainingConfig').doc('published-v1');
const proposal=(db,id)=>base(db).collection('trainingProposals').doc(id);
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
const services=['car','lodging'];
const privateText=/https?:\/\/|@|\b\d{7,}\b|\b(?:cedula|pasaporte|contrasena|clave de acceso|cuenta bancaria|pin|codigo de acceso|comprobante)\b/i;
// Dynamic answers are a narrow closed FAQ, not an intake or instruction channel.
const blocked=/\b(?:reservar|reserva|reservacion|cotizar|cotizacion|disponibles?|disponibilidad|catalogo|fechas?|hoy|manana|pasado manana|fin de semana|lunes|martes|miercoles|jueves|viernes|sabado|domingo|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|alquilar|rentar|pago|pagos|pague|transferencia|abono|cancelar|reembolso|reclamo|emergencia|accidente|no funciona|no enfria|no puedo|averia|urgente|extender|prorrogar|cambiar|seleccion|elijo|me interesa|asesor|humano|mi contrato|mi vehiculo|mi alojamiento|mi apartamento|ya llegue|ya llegamos)\b|\b\d{1,2}[/-]\d{1,2}\b|\b\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b|\b(?:a las|a la)\s+\d/;
const allowedQuestion=/^(?:como|cuanto|cual|cuales|donde|que|tiene[n]?|cuenta[n]?|entrega[n]?|puede[n]?|ofrece[n]?|incluye[n]?|hay|es|son|acepta[n]?|permiten|dispone[n]?|llevan|hacen)\b/;
const delivery=/\b(?:delivery|aeropuerto|traslado|domicilio|entrega)\b/;
const money=/\b(?:precio|precios|costo|costos|cuanto|tarifa|tarifas|euros|dolares|usd|eur)\b/;
const validAlias=v=>typeof v==='string'&&v.length<=180&&norm(v).length>=9&&!privateText.test(v)&&!/\b\d{1,2}[/-]\d{1,2}\b/.test(v)&&allowedQuestion.test(norm(v))&&!blocked.test(norm(v))&&(!money.test(norm(v))||delivery.test(norm(v)));
// Exact, declarative checkout notices. A generic thank-you is not a checkout.
export function isCheckoutNotice(value){
 if(typeof value!=='string'||value.length>180||privateText.test(value)||/[¿?]/.test(value))return false;
 const clause='(?:ya )?(?:dej(?:e|amos) las llaves|nos retiramos|sal(?:i|imos)(?: del (?:apartamento|alojamiento|apto))?|hicimos el check ?out|hice el check ?out)';
 const gratitude='(?:muchas gracias|gracias(?: por todo)?)';
 const n=norm(value);
 return new RegExp('^(?:'+gratitude+' )?'+clause+'(?: y '+clause+')?(?: '+gratitude+')?$').test(n);
}
const feedbackOpeners=['una sugerencia','como sugerencia','es solo una sugerencia','tengo una sugerencia','les dejo una sugerencia','quiero dejar una sugerencia'];
const unsafeFeedback=/\b(?:urgente|emergencia|accidente|incendio|robo|auxilio|no puedo entrar|puerta no abrio|no abre la puerta|no puedo salir|cancelar|reembolso|comprobante|pago movil|cuenta bancaria|ya pague|reserva nueva|quiero reservar|necesito reservar|quiero cotizar|disponibilidad|asesor|humano)\b/;
const feedbackAlias=value=>typeof value==='string'&&value.length<=180&&!/[¿?]/.test(value)&&feedbackOpeners.includes(norm(value));
export function checkoutFeedbackAlias(value){
 if(typeof value!=='string'||value.length>1500||/[¿?]/.test(value)||privateText.test(value))return '';
 const raw=value.trim(),n=norm(raw);
 if(unsafeFeedback.test(n))return '';
 return feedbackOpeners.find(a=>n===a||n.startsWith(a+' '))||'';
}

const validAnswer=v=>typeof v==='string'&&v.trim().length>0&&v.length<=1000&&!privateText.test(v)&&!/\b(?:reserva confirmada|pago confirmado|disponibilidad garantizada|vehiculo disponible|apartamento disponible|garantizamos disponibilidad)\b/.test(norm(v));
export function dynamicEnabled(env){return env.BOT_DYNAMIC_KNOWLEDGE_ENABLED==='true';}
function entriesOf(doc){return Array.isArray(doc?.entries)&&doc.entries.length<=60?doc.entries:[];}
async function resolveAsset(db,service,value){
 const name=String(value||'').trim();if(!name||name.includes('/')||name.length>150)throw Error('knowledge-asset-invalid');
 const col=db.collection(service==='car'?'vehicles':'accommodations');
 const byId=await col.doc(name).get(),byName=await col.where('name','==',name).limit(3).get();
 const matches=new Map();
 for(const d of [byId,...byName.docs])if(d.exists!==false&&d.data()?.active!==false&&typeof d.data()?.name==='string')matches.set(d.id,d.data());
 if(matches.size!==1)throw Error('knowledge-asset-invalid');
 const [id,a]=[...matches][0];return {id,name:a.name};
}
export async function readPublished(db){
 const snap=await registry(db).get();return {entries:entriesOf(snap.data()),limit:60};
}
export async function publishKnowledge(db,body,uid,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(body.id||'')||!Number.isInteger(body.revision)||body.confirmed!==true)throw Error('knowledge-invalid');
 if(!Array.isArray(body.aliases)||body.aliases.length<1||body.aliases.length>12||body.aliases.some(a=>!validAlias(a)&&!isCheckoutNotice(a)&&!feedbackAlias(a)))throw Error('knowledge-alias-invalid');
 const aliases=[...new Set(body.aliases.map(norm))],ref=proposal(db,body.id),snap=await ref.get(),p=snap.data();
 if(!p||p.status!=='approved'||p.type!=='knowledge'||p.revision!==body.revision||!services.includes(p.service)||!['service','asset'].includes(p.scope)||!validAnswer(p.draft))throw Error('knowledge-source-invalid');
 if(body.aliases.some(isCheckoutNotice)&&(p.service!=='lodging'||p.scope!=='service'||body.aliases.some(a=>!isCheckoutNotice(a))))
  throw Error('knowledge-alias-invalid');
 if(body.aliases.some(feedbackAlias)&&(p.service!=='lodging'||p.scope!=='service'||body.aliases.some(a=>!feedbackAlias(a))))
  throw Error('knowledge-alias-invalid');
 const asset=p.scope==='asset'?await resolveAsset(db,p.service,p.asset):null;
 if(asset&&aliases.some(a=>!(' '+a+' ').includes(' '+norm(asset.name)+' ')))throw Error('knowledge-asset-alias');
 return db.runTransaction(async tx=>{
  const [current,config]=await Promise.all([tx.get(ref),tx.get(registry(db))]),latest=current.data();
  if(!latest||latest.status!=='approved'||latest.revision!==p.revision)throw Error('knowledge-source-invalid');
  const list=entriesOf(config.data()),old=list.find(x=>x.id===p.id),other=list.filter(x=>x.id!==p.id);
  if(other.some(x=>x.active&&x.aliases?.some(a=>aliases.includes(a))))throw Error('knowledge-alias-conflict');
  if(!old&&list.length>=60)throw Error('knowledge-limit');
  const item={id:p.id,revision:p.revision,title:p.title,service:p.service,scope:p.scope,assetId:asset?.id||'',assetName:asset?.name||'',aliases,answer:p.draft,active:true,publishedAt:now,publishedBy:uid,updatedAt:now,history:[...(old?.history||[]),{action:'publish',at:now,by:uid}].slice(-20)};
  tx.set(registry(db),{entries:[...other,item],updatedAt:now});return item;
 });
}
export async function disableKnowledge(db,body,uid,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(body.id||''))throw Error('knowledge-invalid');
 return db.runTransaction(async tx=>{const ref=registry(db),snap=await tx.get(ref),list=entriesOf(snap.data()),item=list.find(x=>x.id===body.id);if(!item)throw Error('knowledge-invalid');
 const next={...item,active:false,updatedAt:now,history:[...(item.history||[]),{action:'disable',at:now,by:uid}].slice(-20)};
 tx.set(ref,{entries:list.map(x=>x.id===item.id?next:x),updatedAt:now});return next;});
}
export function dynamicQuestionAllowed(session,event,now){
 return !session?.lastError&&!humanPriority(session,event,now).hold&&!(session?.supportContext?.reason==='urgent'&&session.supportContext.status==='pending');
}
// Local, interpretable meaning frames. No free-form inference or external model.
// Scope is intentionally conservative: a complete supported grammar must match.
export function semanticEnabled(env){return dynamicEnabled(env)&&env.BOT_SEMANTIC_KNOWLEDGE_ENABLED==='true';}
function semanticAllowed(event,env){
 const phones=String(env.BOT_SEMANTIC_TEST_PHONES||env.BOT_LEARNING_TEST_PHONES||'').split(',').map(v=>v.replace(/\D/g,'')).filter(Boolean);
 return semanticEnabled(env)&&phones.length>0&&phones.includes(String(event?.phone||'').replace(/\D/g,''));
}
const vehicle='(?:el |un |los |unos )?(?:carro|carros|auto|autos|vehiculo|vehiculos|coche|coches)';
const airport='(?:el |al |en el |en |a el |a la |la )?(?:aeropuerto|terminal aereo|terminal aerea)';
const destination='(?:'+airport+'|cuando (?:aterrice|aterricemos))';
const action='(?:entregan|entregar|entregarme|entregarnos|llevan|llevar|llevarme|llevarnos|dejan|dejar|dejarme|dejarnos)';
const cost='(?:cuanto (?:cuesta|cuestan|cobran|cobranme)|que (?:cobran|precio tiene|costo tiene)|cual es (?:el precio|el costo|la tarifa))';
const airportAsk=new RegExp('^(?:(?:me |nos )?(?:pueden |podrian |podrian ustedes )?)?'+action+' '+vehicle+' '+destination+'$');
const airportService=new RegExp('^(?:ofrecen|hacen|realizan|tienen) (?:servicio de )?(?:delivery(?: de '+vehicle+')?|(?:entrega|entregas) de '+vehicle+') '+airport+'$');
const airportCost=new RegExp('^'+cost+' (?:por )?(?:(?:el |la )?(?:delivery(?: de '+vehicle+')?|entrega de '+vehicle+')|'+action+' '+vehicle+') '+airport+'$');
const amenityFeatures={'wifi':'(?:wifi|wi fi)','internet':'internet','hot-water':'agua caliente','pool':'piscina','utensils':'(?:utensilios para cocinar|utensilios de cocina)','kitchen':'cocina equipada'};
export function semanticProfile(raw){
 if(typeof raw!=='string'||raw.length>180||privateText.test(raw)||/[\d\n\r;:]|\?.+\S|!|https?:/i.test(raw))return null;
 const q=norm(raw);
 if(blocked.test(q)||/\b(?:no|sin|excepto|pero|tambien|ademas|otro|otra|mi|nuestro|nuestra|gratis|gratuito|ida|vuelta|recoger|recogida|devolver|devolucion|recibir|recepcion|confirmar|seguro|garantizado|vuelo|maletas|pasajeros|personas|desde|hasta)\b/.test(q))return null;
 if(airportCost.test(q))return 'car:airport:price';
 if(airportAsk.test(q)||airportService.test(q))return 'car:airport:delivery';
 for(const [kind,re] of Object.entries(amenityFeatures)){
  const apt='(?:el |los |un )?(?:apartamento|apartamentos|alojamiento|alojamientos)';
  if(new RegExp('^(?:(?:tiene[n]?|cuenta[n]? con|dispone[n]? de|incluye[n]?) '+apt+' '+re+'|'+apt+' (?:tiene[n]?|cuenta[n]? con|dispone[n]? de|incluye[n]?) '+re+'|hay '+re+' en '+apt+')$').test(q))return 'lodging:amenity:'+kind;
 }
 return null;
}
export async function readDynamicAnswer(db,{session,event,explicitService,checkoutContext=false,env=process.env,now=Date.now()}){
 if(!dynamicEnabled(env)||!dynamicQuestionAllowed(session,event,now)||!['text','button','interactive'].includes(event?.type||'text')||explicitService==='both'||typeof event?.text!=='string')return null;
 try{
  const feedback=checkoutFeedbackAlias(event.text);
  const checkout=isCheckoutNotice(event.text)||Boolean(feedback);
  if(checkout&&(!checkoutContext||explicitService==='car'||
    session?.supportContext?.reason==='urgent'&&session.supportContext.status==='human-attending'))return null;
  const exactEligible=checkout||validAlias(event.text),profile=semanticAllowed(event,env)?semanticProfile(event.text):null;
  if(!exactEligible&&!profile)return null;
  const query=feedback||norm(event.text),{entries}=await readPublished(db);
  const exact=entries.filter(x=>x.active&&(!checkout||x.service==='lodging'&&x.scope==='service')&&services.includes(x.service)&&(!explicitService||x.service===explicitService)&&x.aliases?.includes(query));
  let matches=exact,semantic=false;
  if(exact.length){if(!exactEligible)return null;}
  else{
   if(!profile)return null;
   const service=profile.split(':')[0];if(explicitService&&explicitService!==service)return null;
   // A different active exact alias must never be bypassed by semantic inference.
   if(entries.some(x=>x.active&&x.aliases?.includes(query)))return null;
   matches=entries.filter(x=>x.active&&x.service===service&&x.scope==='service'&&Array.isArray(x.aliases)&&x.aliases.some(a=>validAlias(a)&&semanticProfile(a)===profile));
   semantic=true;
  }
  if(matches.length!==1)return null;
  const x=matches[0],source=(await proposal(db,x.id).get()).data();
  if(!source||source.status!=='approved'||source.revision!==x.revision||source.type!=='knowledge'||source.service!==x.service||source.scope!==x.scope||source.draft!==x.answer||!validAnswer(x.answer))return null;
  if(x.scope==='asset'){
   const a=(await db.collection(x.service==='car'?'vehicles':'accommodations').doc(x.assetId).get()).data();
   if(!a||a.active===false||a.name!==x.assetName||!(' '+query+' ').includes(' '+norm(a.name)+' '))return null;
   const facts=[['pool',/\bpiscina\b/],['wifi',/\b(?:wifi|internet)\b/],['parking',/\bestacionamiento\b/],['ac',/\baire acondicionado\b/],['hotWater',/\bagua caliente\b/],['equippedKitchen',/\b(?:cocina|utensilios)\b/]];
   const answer=norm(x.answer),polarity=/^si\b/.test(answer)?true:/^no\b/.test(answer)?false:null;
   for(const [field,re] of facts)if(re.test(query)&&typeof a[field]==='boolean'&&(polarity===null||a[field]!==polarity))return null;
  }else if(x.scope!=='service')return null;
  return {reply:x.answer,...(checkout?{checkout:true}:{}),...(feedback?{feedback:true}:{}),closed:true,service:x.service,learned:true,knowledgeRef:{id:x.id,revision:x.revision,publishedAt:x.publishedAt||0,variant:semantic?-1:x.aliases.indexOf(query),service:x.service,...(semantic?{match:'semantic'}:{})}};
 }catch{return null;}
}
