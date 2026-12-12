// Separate, opt-in learning memory. No free text, phone, name, media, link, identity, or access data persists.
import {createHmac} from 'node:crypto';
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const reject=/\b(?:cedula|pasaporte|identidad|comprobante|transferencia|transferi|pague|cuenta bancaria|clave|contrasena|codigo|pin|zelle|binance|pago movil|tarjeta|placa|autorizacion de ingreso|llaves?|direccion|ubicacion exacta)\b|https?:\/\/|@|\b\d{7,}\b/;
const topics={dates:/\b(?:fecha|fechas|hora|horas|devolucion|recepcion|retirar|recibir|entregar|fin de semana)\b/,availability:/\b(?:disponibilidad|disponibles?|catalogo|opciones)\b/,pricing:/\b(?:precio|precios|tarifa|tarifas|cotizacion|presupuesto|caro|economico)\b/,delivery:/\b(?:aeropuerto|delivery|traslado|domicilio)\b/,equipment:/\b(?:wifi|internet|piscina|estacionamiento|utensilios|cocina|aire acondicionado|agua caliente)\b/,conditions:/\b(?:requisitos|garantia|licencia|contrato|kilometraje|condiciones)\b/,support:/\b(?:no funciona|problema|averia|reclamo|urgente|accidente|no enfria)\b/};
const car=/\b(?:vehiculos?|carros?|autos?|renta car|rentacar|coche|alquiler de carro)\b/, lodging=/\b(?:apartamentos?|alojamientos?|aptos?|airbnb|hospedaje|huespedes)\b/;
const day=ms=>new Date(ms-4*3600000).toISOString().slice(0,10);
const topicKeys=Object.keys(topics);
const learningCollection=db=>db.collection('leadBotAudit').doc('learning-memory-v1').collection('learningEvents');
const knownFeatures={wifi:/\b(?:wifi|internet)\b/,pool:/\bpiscina\b/,parking:/\bestacionamiento\b/,kitchen:/\b(?:utensilios|cocina equipada)\b/,ac:/\baire acondicionado\b/,hotWater:/\bagua caliente\b/};
export function learningEnabled(env){return env.BOT_LEARNING_ENABLED==='true'&&typeof env.BOT_LEARNING_SECRET==='string'&&env.BOT_LEARNING_SECRET.length>=32;}
export function learningAllowed(item,env){const phones=String(env.BOT_LEARNING_TEST_PHONES||'').split(',').map(v=>v.replace(/\D/g,'')).filter(Boolean);return learningEnabled(env)&&(!phones.length||phones.includes(String(item?.phone||'').replace(/\D/g,'')));}
const key=(secret,value)=>createHmac('sha256',secret).update(String(value)).digest('hex');
export function learningSignal(raw,type,direction){
 const n=norm(raw);if(!['text','button','interactive'].includes(type))return {topic:type==='audio'?'audio':type==='image'?'image':'other',service:'unknown',candidate:null};
 if(!n||reject.test(n))return {topic:'private-or-unknown',service:'unknown',candidate:null};
 const c=car.test(n),l=lodging.test(n),service=c&&l?'both':c?'car':l?'lodging':'unknown';
 const topic=topics.support.test(n)?'support':topicKeys.find(k=>topics[k].test(n))||'other';
 let candidate=null;
 // Only extract a structured claim from a general human response. Never persist literal text.
 if(direction==='human'&&topic==='equipment'&&!/[?¿]/.test(raw)&&!topics.support.test(n)&&! /\b(?:pero|excepto|depende|quizas|creo|no se|revisar|confirmar|tal vez)\b/.test(n)){
  const features=Object.entries(knownFeatures).filter(([,re])=>re.test(n)).map(([k])=>k);
  const polarity=/^(?:si\b|claro\b)/.test(n)?'yes':/^no\b/.test(n)?'no':'';
  if(features.length===1&&polarity&&!(polarity==='yes'&&/\b(?:no|sin|ningun[oa]?)\b/.test(n)))candidate={kind:'feature-claim',feature:features[0],value:polarity,scope:service};
 }
 return {topic,service,candidate};
}
export function cleanKnowledgeRef(v){
 if(!v||!(/^[a-f0-9]{64}$/).test(v.id||'')||!Number.isInteger(v.revision)||v.revision<1||!Number.isFinite(v.publishedAt)||v.publishedAt<=0||!Number.isInteger(v.variant)||(v.match==='semantic'?v.variant!==-1:v.variant<0||v.variant>=12)||(v.match!==undefined&&!['exact','semantic'].includes(v.match))||!['car','lodging'].includes(v.service))return null;
 return {id:v.id,revision:v.revision,publishedAt:v.publishedAt,variant:v.variant,service:v.service,...(v.match==='semantic'?{match:'semantic'}:{})};
}
export function learningRecord(item,env,now){
 if(!learningAllowed(item,env)||!item?.id||!item?.phone||!Number.isFinite(item.at)||item.at>now+300000||now-item.at>86400000)return null;
 const direction=item.type==='human_echo'?'human':item.type==='bot_reply'?'bot':'customer';
 const type=direction==='human'?(item.learningType||'other'):direction==='bot'?'text':item.type;
 const signal=direction==='human'?(item.learningSignal||learningSignal('',type,direction)):direction==='bot'?{topic:item.catalogAccepted?'availability':learningSignal(item.text,type,direction).topic,service:'unknown',candidate:null}:learningSignal(item.text,type,direction);
 // No raw data or raw ID in document. Per-day pseudonym links turns in a day, not across days.
 const knowledge=direction==='bot'?cleanKnowledgeRef(item.knowledgeRef):null;
 const date=day(item.at);
 return {id:key(env.BOT_LEARNING_SECRET,'event:'+item.id),data:{kind:'learning-event',date,at:item.at,conversation:key(env.BOT_LEARNING_SECRET,'conversation:'+date+':'+item.phone),direction,type:['text','audio','image','button','interactive'].includes(type)?type:'other',...signal,...(knowledge?{knowledge,topic:[...topicKeys,'other'].includes(item.knowledgeTopic)?item.knowledgeTopic:signal.topic,service:knowledge.service}:{}),...(direction==='bot'?{catalogAccepted:item.catalogAccepted===true}:{}),expiresAt:new Date(now+30*86400000)}};
}
export async function recordLearning(db,item,env,now=Date.now()){
 const row=learningRecord(item,env,now);if(!row)return false;
 try{
  const ref=learningCollection(db).doc(row.id);
  await db.runTransaction(async tx=>{const seen=await tx.get(ref);if(!seen.exists)tx.set(ref,row.data);});
  return true;
 }catch{console.warn('[lead-bot-learning] capture-failed');return false;}
}
// Capture bot outcome only when the existing engine confirms acceptance. A partial send
// is not assumed to be a complete catalogue; no URL or raw response is retained.
export async function captureLearningExchange(db,item,env,hash,now=Date.now()){
 if(!learningAllowed(item,env))return;
 try{
  await recordLearning(db,item,env,now);
  if(item.type==='human_echo')return;
  const ev=(await db.collection('leadBotEvents').doc(hash(item.id)).get()).data();
  if(ev?.state!=='sent'||!ev.metaMessageId||ev.reason==='human-priority-before-send')return;
  const body=(Array.isArray(ev.messages)?ev.messages.filter(x=>x.type==='text').map(x=>x.text).join(' '):ev.reply||'').slice(0,1500);
  await recordLearning(db,{id:'bot:'+item.id,phone:item.phone,at:Number(ev.updatedAt)||now,type:'bot_reply',text:body,knowledgeRef:ev.knowledgeRef,knowledgeTopic:ev.knowledgeTopic,catalogAccepted:/[?&]catalogo=[a-z0-9_-]+/i.test(body)},env,now);
 }catch{console.warn('[lead-bot-learning] capture-exchange-failed');}
}
export async function readLearningMemory(db,now=Date.now()){
 // Only bounded recent samples, not total historical counts. No raw conversation key is returned.
 const rows=await learningCollection(db).orderBy('at','desc').limit(200).get();
 const from=now-7*86400000;
 const sample=rows.docs.map(d=>d.data()).filter(d=>d.kind==='learning-event'&&d.at>=from&&d.at<=now+300000);
 const groups={customer:0,human:0,bot:0},topics={},examples=[],conversations=new Map();
 for(const r of sample){
  if(Object.hasOwn(groups,r.direction))groups[r.direction]++;
  if(typeof r.conversation==='string'&&/^[a-f0-9]{64}$/.test(r.conversation)){const list=conversations.get(r.conversation)||[];list.push(r);conversations.set(r.conversation,list);}
  const topic=[...topicKeys,'audio','image','other','private-or-unknown'].includes(r.topic)?r.topic:'other';topics[topic]=(topics[topic]||0)+1;
  if(r.direction==='human'&&r.candidate?.kind==='feature-claim'&&Object.hasOwn(knownFeatures,r.candidate.feature)&&['yes','no'].includes(r.candidate.value)&&['car','lodging','both','unknown'].includes(r.candidate.scope))examples.push({feature:r.candidate.feature,value:r.candidate.value,scope:r.candidate.scope,at:r.at});
 }
 let repeatedTopic=0,humanAfterBot=0;
 for(const list of conversations.values()){
  list.sort((a,b)=>a.at-b.at);let priorCustomer='',seenBot=false,repeat=false,human=false;
  for(const r of list){if(r.direction==='customer'){if(r.topic===priorCustomer&&['dates','availability','pricing','delivery','equipment','conditions'].includes(r.topic))repeat=true;priorCustomer=r.topic;}
   if(r.direction==='bot')seenBot=true;
   if(r.direction==='human'&&seenBot)human=true;}
  if(repeat)repeatedTopic++;if(human)humanAfterBot++;
 }
 return {sampleSize:sample.length,limit:200,groups,topics,examples:examples.slice(0,20),patterns:{conversationDays:conversations.size,repeatedTopic,humanAfterBot},from:day(from),to:day(now)};
}
