// Independent daily supervisor. No customer identifiers, text, audio, or URLs are sent to AI.
import {timingSafeEqual} from 'node:crypto';
import {learningEnabled} from './learningMemory.mjs';
const DAY=86400000, OFFSET=4*3600000, LIMIT=500;
const TOPICS=['dates','availability','pricing','delivery','equipment','conditions','support','audio','image','other','private-or-unknown'];
const SERVICES=['car','lodging','both','unknown'];
const FEATURES=['wifi','pool','parking','kitchen','ac','hotWater'];
const base=db=>db.collection('leadBotAudit').doc('learning-memory-v1');
const reports=db=>base(db).collection('supervisorReports');
const events=db=>base(db).collection('learningEvents');
const day=ms=>new Date(ms-OFFSET).toISOString().slice(0,10);
export function supervisorEnabled(env){return env.BOT_SUPERVISOR_ENABLED==='true'&&learningEnabled(env);}
export function cronAuthorized(header,env){const s=env.CRON_SECRET;if(typeof s!=='string'||s.length<32)return false;const a=Buffer.from(header||''),b=Buffer.from('Bearer '+s);return a.length===b.length&&timingSafeEqual(a,b);}
export function closedWindow(now){const end=Math.floor((now-OFFSET)/DAY)*DAY+OFFSET;return {date:day(end-1),start:end-DAY,end};}
const cleanTopic=v=>TOPICS.includes(v)?v:'other';
const cleanService=v=>SERVICES.includes(v)?v:'unknown';
const rules=[
 ['repeated','Revisar preguntas o temas repetidos','Verificar si falta información o el bot solicita datos ya proporcionados.','Enviar fechas y horas en mensajes separados y comprobar que solo pregunta lo faltante.'],
 ['human-after-bot','Revisar intervenciones humanas después del bot','Distinguir cierres normales de venta, correcciones y posibles derivaciones evitables.','Repetir una consulta seguida de intervención humana y verificar prioridad y reactivación.'],
 ['catalog-gap','Revisar posibles oportunidades de catálogo','Verificar si estaban completos los datos, si existía disponibilidad y si el envío fue aceptado.','Consultar fechas completas con activo disponible y comprobar catálogo; repetir sin disponibilidad.'],
 ['human-claim','Validar conocimiento aportado por el operador','Contrastar afirmaciones de equipamiento con las fichas del CRM; nunca generalizar sin verificar.','Consultar la característica en dos activos distintos y validar respuestas con inventario real.'],
 ['conflict','Revisar afirmaciones aparentemente contradictorias','Comprobar alcance por activo y contexto antes de preparar una respuesta; pueden ser activos diferentes.','Consultar la misma característica de dos activos con atributos diferentes.']
];
export function analyzeEvents(rows,{truncated=false}={}){
 const groups={customer:0,bot:0,human:0},topics={},claims=new Map(),conversations=new Map();
 let catalogAccepted=0,knownCatalogOutcome=0;
 for(const r of rows){
  if(r?.kind!=='learning-event'||!Object.hasOwn(groups,r.direction)||!Number.isFinite(r.at))continue;
  const topic=cleanTopic(r.topic),service=cleanService(r.service);
  groups[r.direction]++;topics[topic]=(topics[topic]||0)+1;
  if(r.direction==='bot'&&typeof r.catalogAccepted==='boolean'){knownCatalogOutcome++;if(r.catalogAccepted)catalogAccepted++;}
  if(typeof r.conversation==='string'&&/^[a-f0-9]{64}$/.test(r.conversation)){
   const list=conversations.get(r.conversation)||[];list.push({direction:r.direction,topic,at:r.at,catalogAccepted:r.catalogAccepted});conversations.set(r.conversation,list);
  }
  const c=r.candidate;
  if(r.direction==='human'&&c?.kind==='feature-claim'&&FEATURES.includes(c.feature)&&['yes','no'].includes(c.value)){
   const scope=cleanService(c.scope),key=scope+':'+c.feature;
   const v=claims.get(key)||{scope,feature:c.feature,yes:0,no:0};v[c.value]++;claims.set(key,v);
  }
 }
 let repeated=0,humanAfterBot=0,catalogGap=0;
 for(const list of conversations.values()){
  list.sort((a,b)=>a.at-b.at);let prev='',rep=false,bot=false,human=false,availability=false,catalog=false,known=false;
  for(const r of list){
   if(r.direction==='customer'){if(r.topic===prev&&['dates','availability','pricing','delivery','equipment','conditions'].includes(r.topic))rep=true;prev=r.topic;if(r.topic==='availability')availability=true;}
   if(r.direction==='bot'){bot=true;if(availability&&typeof r.catalogAccepted==='boolean')known=true;if(availability&&r.catalogAccepted===true)catalog=true;}
   if(r.direction==='human'&&bot)human=true;
  }
  if(rep)repeated++;if(human)humanAfterBot++;if(availability&&known&&!catalog)catalogGap++;
 }
 const examples=[...claims.values()].sort((a,b)=>b.yes+b.no-a.yes-a.no||a.feature.localeCompare(b.feature));
 const counts={repeated,'human-after-bot':humanAfterBot,'catalog-gap':catalogGap,'human-claim':examples.length,conflict:examples.filter(x=>x.yes&&x.no).length};
 const findings=rules.filter(([id])=>counts[id]>0).map(([id,title,action,qa])=>({id,title,action,qa,count:counts[id],priority:id==='catalog-gap'||id==='conflict'?1:2}));
 findings.sort((a,b)=>a.priority-b.priority||b.count-a.count||a.id.localeCompare(b.id));
 return {events:groups.customer+groups.bot+groups.human,groups,topics,conversationDays:conversations.size,catalogAccepted,knownCatalogOutcome,claims:examples,findings,truncated};
}
export async function rankFindings(result,{env=process.env,fetcher=fetch}={}){
 if(env.BOT_SUPERVISOR_AI_ENABLED!=='true'||!env.OPENAI_API_KEY||result.findings.length<2)return {...result,aiStatus:'not-requested'};
 // Data sent is exclusively fixed codes and counters, not even pseudonyms or timestamps.
 const input=result.findings.map(({id,count,priority})=>({id,count,priority}));
 try{
  const r=await fetcher('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(6000),body:JSON.stringify({model:env.BOT_SUPERVISOR_MODEL||'gpt-4o-mini',store:false,max_completion_tokens:300,messages:[{role:'system',content:'Ordena señales de QA de alquileres por impacto. Devuelve JSON orderedIds con todos los identificadores exactamente una vez. No inventes hechos. Menor priority es más crítica.'},{role:'user',content:JSON.stringify(input)}],response_format:{type:'json_object'}})});
  if(!r.ok)throw Error('provider');const data=await r.json(),ids=JSON.parse(data.choices?.[0]?.message?.content||'{}').orderedIds;
  if(!Array.isArray(ids)||ids.length!==input.length||new Set(ids).size!==ids.length||ids.some(id=>!input.some(x=>x.id===id)))throw Error('invalid');
  return {...result,findings:ids.map(id=>result.findings.find(x=>x.id===id)).sort((a,b)=>a.priority-b.priority),aiStatus:'ranked'};
 }catch{return {...result,aiStatus:'fallback'};}
}
async function readWindow(db,w){
 const snap=await events(db).where('at','>=',w.start).where('at','<',w.end).orderBy('at','asc').limit(LIMIT+1).get();
 return analyzeEvents(snap.docs.slice(0,LIMIT).map(d=>d.data()),{truncated:snap.docs.length>LIMIT});
}
export async function previewSupervisor(db,now=Date.now()){
 const w=closedWindow(now);return {date:day(now),...await readWindow(db,{start:w.end,end:now+1}),aiStatus:'preview'};
}
export async function runSupervisor(db,{env=process.env,now=Date.now(),fetcher=fetch}={}){
 if(!supervisorEnabled(env))return {status:'disabled'};
 const w=closedWindow(now),ref=reports(db).doc(w.date);
 // Prepare before claiming: if an ordinary read fails, the next invocation can try again.
 const existing=await ref.get();if(existing.exists)return {status:'already-registered',date:w.date};
 const result=await readWindow(db,w);
 const claimed=await db.runTransaction(async tx=>{const snap=await tx.get(ref);if(snap.exists)return false;tx.set(ref,{date:w.date,start:w.start,end:w.end,status:'processing',createdAt:now});return true;});
 if(!claimed)return {status:'already-registered',date:w.date};
 // Persist the claim before any paid call: a crash never automatically double-charges.
 const analyzed=await rankFindings(result,{env,fetcher});
 await ref.set({date:w.date,start:w.start,end:w.end,status:'complete',createdAt:now,completedAt:Date.now(),...analyzed});
 return {status:'complete',date:w.date,events:analyzed.events,aiStatus:analyzed.aiStatus};
}
export async function readSupervisorHistory(db){
 const snap=await reports(db).orderBy('date','desc').limit(14).get();
 return snap.docs.map(d=>{const r=d.data();return {date:r.date,status:r.status,events:r.events||0,groups:r.groups||{},topics:r.topics||{},claims:r.claims||[],findings:r.findings||[],catalogAccepted:r.catalogAccepted||0,knownCatalogOutcome:r.knownCatalogOutcome||0,truncated:r.truncated===true,aiStatus:r.aiStatus||''};});
}
