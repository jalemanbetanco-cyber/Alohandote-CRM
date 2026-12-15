// Read-only recommendations. Never modify active content or send WhatsApp messages.
const services=['car','lodging'];
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const safeCount=v=>Number.isFinite(Number(v))?Math.max(0,Math.min(1e9,Math.trunc(Number(v)))):0;
const topics={
 dates:/\b(?:fecha|fechas|devolucion|recepcion|horario|horarios|hora|horas|audio|voice|voz)\b/,
 price:/\b(?:precio|precios|tarifa|tarifas|caro|economico|descuento|presupuesto)\b/,
 equipment:/\b(?:wifi|internet|piscina|estacionamiento|utensilios|cocina|aire acondicionado|agua caliente|equipamiento)\b/,
 conditions:/\b(?:requisitos|condiciones|garantia|deposito|contrato|licencia|kilometraje|entrega|delivery|aeropuerto)\b/
};
const topicLabels={dates:'Fechas, horarios y voz',price:'Precios y objeciones',equipment:'Características y equipamiento',conditions:'Condiciones del servicio',other:'Otras dudas'};
function category(question){const q=norm(question);return Object.keys(topics).find(k=>topics[k].test(q))||'other';}
const details={
 technical:{title:'Investigar búsquedas fallidas',action:'Revisar registros de Vercel y errores del proveedor de WhatsApp; repetir una consulta controlada y comparar con el CRM.',qa:'Con fechas completas y activos disponibles, verificar consulta CRM y aceptación del enlace por WhatsApp.'},
 review:{title:'Reducir búsquedas derivadas a revisión',action:'Revisar las causas de las derivaciones y validar reglas de negocio antes de ajustar el flujo.',qa:'Simular una solicitud que requiere revisión y verificar que el bot no promete disponibilidad ni reserva.'},
 slow:{title:'Reducir tiempos de respuesta',action:'Revisar duración de consultas CRM, IA y envío; medir antes de modificar.',qa:'Medir desde mensaje hasta resultado en una consulta completa, y comparar con el histórico.'},
 noOptions:{title:'Analizar demanda sin opciones',action:'Contrastar fechas y horas con el CRM; comprobar alternativas reales sin inventar disponibilidad.',qa:'Consultar un período sin activos y verificar que el bot ofrece alternativas solo si existen.'},
 dates:{title:'Reforzar fechas, horas y voz',action:'Revisar ejemplos pendientes, añadir regresiones de datos parciales y confirmar que no se reinicia la consulta.',qa:'Enviar fechas y horarios en mensajes separados, escritos y voz; comprobar que solo pide lo faltante.'},
 price:{title:'Revisar preguntas de tarifas y objeciones',action:'Confirmar tarifas y condiciones vigentes en el CRM; preparar respuestas en el editor sin publicar.',qa:'Preguntar por la opción más económica y solicitar una cotización, sin inventar precios ni descuentos.'},
 equipment:{title:'Completar conocimiento de activos',action:'Validar características en las fichas de activos; preparar una respuesta breve únicamente con hechos confirmados.',qa:'Preguntar dos características de un activo y comprobar una respuesta precisa, sin iniciar una venta.'},
 conditions:{title:'Refinar condiciones comerciales',action:'Validar condiciones del servicio y preparar respuestas frecuentes en el editor.',qa:'Preguntar requisitos y entrega; comprobar respuesta cerrada y que no inicia una disponibilidad innecesaria.'},
 other:{title:'Revisar otras consultas pendientes',action:'Leer las consultas en el editor y determinar si requieren información, ajuste de flujo o atención humana.',qa:'Repetir una consulta pendiente después de preparar y probar la respuesta en borrador.'}
};
export function buildImprovementPlan(quality,questions=[]){
 const pending=Object.fromEntries(services.map(s=>[s,Object.fromEntries(Object.keys(topicLabels).map(k=>[k,0]))]));
 let pendingCount=0;
 for(const q of Array.isArray(questions)?questions.slice(0,100):[]){
  if(!services.includes(q?.module)||typeof q.question!=='string'||!q.question.trim())continue;
  pending[q.module][category(q.question)]++;pendingCount++;
 }
 const items=[];
 const add=(service,kind,count,priority)=>{if(count>0)items.push({id:service+'-'+kind,service,kind,count,priority,...details[kind]});};
 for(const service of services){
  const c=quality?.services?.[service]||{},d=quality?.diagnostics?.[service]||{};
  add(service,'technical',safeCount(c.technicalError)+safeCount(c.deliveryFailed),1);
  add(service,'review',safeCount(c.review),2);
  add(service,'slow',safeCount(d.slow),2);
  for(const k of Object.keys(topicLabels))add(service,k,pending[service][k],k==='dates'?2:3);
  add(service,'noOptions',safeCount(c.noOptions),4);
 }
 items.sort((a,b)=>a.priority-b.priority||b.count-a.count||a.id.localeCompare(b.id));
 return {from:quality?.from||null,to:quality?.to||null,metricsAvailable:!!quality,pendingCount,pendingLimit:100,items,source:'rules'};
}
export async function prioritizeImprovement(plan,{env=process.env,fetcher=fetch}={}){
 if(!env.OPENAI_API_KEY||!plan.items.length)return {...plan,aiStatus:!env.OPENAI_API_KEY?'unavailable':'no-evidence'};
 // Only controlled IDs, numeric counts and severity leave the server. No client text or identity.
 const input=plan.items.map(({id,count,priority})=>({id,count,priority}));
 try{
  const r=await fetcher('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),body:JSON.stringify({model:env.BOT_AI_MODEL||'gpt-4o-mini',store:false,max_completion_tokens:800,messages:[{role:'system',content:'Prioriza tareas de mejora de un CRM de alquiler. Devuelve JSON con orderedIds: todos los IDs recibidos exactamente una vez. Menor priority es más urgente. Dentro de cada prioridad, valora el impacto comercial y cantidad. No inventes tareas ni propongas reservas o cambios automáticos.'},{role:'user',content:JSON.stringify(input)}],response_format:{type:'json_object'}})});
  if(!r.ok)throw Error('provider');
  const data=await r.json(),ids=JSON.parse(data.choices?.[0]?.message?.content||'{}').orderedIds;
  if(!Array.isArray(ids)||ids.length!==input.length||new Set(ids).size!==ids.length||ids.some(id=>!input.some(x=>x.id===id)))throw Error('invalid-order');
  const ordered=ids.map(id=>plan.items.find(x=>x.id===id));
  // Mandatory priority groups cannot be overridden by the model.
  ordered.sort((a,b)=>a.priority-b.priority);
  return {...plan,items:ordered,source:'ai-ranked',aiStatus:'ok'};
 }catch{return {...plan,aiStatus:'fallback'};}
}
