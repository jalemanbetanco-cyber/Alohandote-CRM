import {readPublished,publishKnowledge,disableKnowledge,dynamicEnabled} from '../lib/lead-bot/dynamicKnowledge.mjs';
import {syncTraining,readTraining,createTraining,reviewTraining} from '../lib/lead-bot/training.mjs';
import {supervisorEnabled,cronAuthorized,runSupervisor,readSupervisorHistory,previewSupervisor} from '../lib/lead-bot/supervisor.mjs';
import {readLearningMemory,learningEnabled} from '../lib/lead-bot/learningMemory.mjs';
import {buildImprovementPlan,prioritizeImprovement} from '../lib/lead-bot/improvement.mjs';
import {readCatalogQuality} from '../lib/lead-bot/catalogQuality.mjs';
import {availabilityAdmin} from '../lib/lead-bot/availability.mjs';
import {readAudience,audienceAction} from '../lib/lead-bot/audience.mjs';
import {readContent,writeContent} from '../lib/lead-bot/content.mjs';
import {humanReply} from '../lib/lead-bot/human.mjs';
import {adminServices,requireAdmin,botConfiguration} from '../lib/lead-bot/admin.mjs';
import {freshSession} from '../src/modules/leadBot/flow.mjs';
import {drain} from '../lib/lead-bot/engine.mjs';
const response=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const learningPilot=()=>Boolean(String(process.env.BOT_LEARNING_TEST_PHONES||'').trim());
async function generateOptimization(db){
 const {syncOptimization}=await import('../lib/lead-bot/optimization.mjs');
 return syncOptimization(db,{pilot:learningPilot()});
}

async function handler(request){
 try{
  // Vercel sends a separate server secret for the scheduled GET; never return CRM data to it.
  if(request.method==='GET'&&cronAuthorized(request.headers.get('authorization'),process.env)){
   if(!supervisorEnabled(process.env))return response({status:'disabled'});
   const db=adminServices().db,result=await runSupervisor(db);
   if(result.date&&['complete','already-registered'].includes(result.status))try{await syncTraining(db,{date:result.date});}catch{console.warn('[lead-bot-training] sync-failed');}
   if(result.date&&['complete','already-registered'].includes(result.status)&&learningEnabled(process.env)){
    try{await generateOptimization(db);}catch{console.warn('[lead-bot-optimization] sync-failed');}
   }
   return response(result);
  }
  const services=adminServices();const uid=await requireAdmin(request,services),db=services.db;
  if(request.method==='GET'){
   const rows=await db.collection('leadBotSessions').orderBy('updatedAt','desc').limit(20).get();
   const config=botConfiguration();
   const questions=await db.collection('leadBotAudit').where('status','==','pending').limit(100).get();
   const quality=await readCatalogQuality(db).catch(()=>null);
   const pending=questions.docs.filter(d=>/^question-[a-f0-9]{64}$/.test(d.id)&&d.data().status==='pending').map(d=>({id:d.id,question:d.data().question,module:d.data().module||'car'}));
   const learning=learningEnabled(process.env)?await readLearningMemory(db).catch(()=>null):null;
   const supervisor=supervisorEnabled(process.env)?await readSupervisorHistory(db).catch(()=>null):null;
   const training=await readTraining(db).catch(()=>null);
   const published=await readPublished(db).catch(()=>null);
   return response({quality,learning,supervisor,training,published,dynamicEnabled:dynamicEnabled(process.env),semanticEnabled:dynamicEnabled(process.env)&&process.env.BOT_SEMANTIC_KNOWLEDGE_ENABLED==='true',semanticPilot:!!String(process.env.BOT_SEMANTIC_TEST_PHONES||process.env.BOT_LEARNING_TEST_PHONES||'').trim(),supervisorEnabled:supervisorEnabled(process.env),learningEnabled:learningEnabled(process.env),improvement:buildImprovementPlan(quality,pending),audience:await readAudience(db),questions:pending,content:await readContent(db),config:{enabled:config.enabled,live:config.live,missing:config.missing},sessions:rows.docs.map(doc=>{const d=doc.data();return {id:doc.id,phone:d.phone||'',name:d.data?.customerName||d.profileName||'',mode:d.mode||'bot',stage:d.stage||'service',updatedAt:d.updatedAt||0,data:d.data||{},lastError:d.lastError||'',audienceReason:d.audienceReason||'',lastMessage:d.lastMessage||'',lastAgentReply:d.lastAgentReply||'',leadId:d.leadId||'',pendingQuestion:d.pendingQuestion||'',serviceCatalogs:d.serviceCatalogs||{},supportContext:d.supportContext||null};})});
  }
  if(request.method!=='POST')return response({error:'Método no permitido.'},405);
  if(Number(request.headers.get('content-length')||0)>200000)return response({error:'Contenido demasiado grande.'},413);
  const raw=await request.text();if(raw.length>200000)return response({error:'Contenido demasiado grande.'},413);const body=JSON.parse(raw);
  if(['opportunityList','opportunityImport','opportunityAvailability','opportunityContact','opportunityUpdate'].includes(body.action)){
   try{
    const {listOpportunities,importOpportunities,readOpportunity,opportunityContact,updateOpportunity}=await import('../lib/lead-bot/opportunities.mjs');
    if(body.action==='opportunityList')return response(await listOpportunities(db,body.status));
    if(body.action==='opportunityImport')return response({imported:await importOpportunities(db)});
    if(body.action==='opportunityContact')return response(await opportunityContact(db,body.id));
    if(body.action==='opportunityUpdate')return response({item:await updateOpportunity(db,body,uid)});
    const item=await readOpportunity(db,body.id);
    const {checkOpportunityAvailability}=await import('../lib/lead-bot/opportunityAvailability.mjs');
    return response({availability:await checkOpportunityAvailability(db,item)});
   }catch(error){
    const messages={
     'opportunity-invalid':'Revisa la solicitud y el estado seleccionado.',
     'opportunity-missing':'La oportunidad ya no está disponible.',
     'opportunity-conflict':'Otro operador actualizó el caso. Vuelve a cargar la bandeja.',
     'opportunity-contact':'El lead no tiene un número de contacto válido.',
     'opportunity-reservation':'Verifica el ID de la reserva en el CRM, su estado, las fechas y el teléfono del cliente.',
     'opportunity-reservation-used':'Esa reserva ya está vinculada a otra oportunidad.',
     'opportunity-reopen':'Vuelve el caso a pendiente antes de vincular otra reserva.',
     'opportunity-policy':'Revisa el período autorizado y la configuración de disponibilidad del servicio.',
     'opportunity-dates':'Ninguno de los períodos revisados está dentro del rango de búsqueda autorizado.',
     'opportunity-load':'La cantidad de registros requiere revisar el calendario directamente.',
    };
    const status=error.message==='opportunity-conflict'?409:error.message==='opportunity-missing'?404:messages[error.message]?400:503;
    return response({error:messages[error.message]||'No se pudo consultar o guardar la oportunidad.'},status);
   }
  }
  if(body.action==='commercialForecast'){
   const {commercialForecast}=await import('../lib/lead-bot/commercialForecast.mjs');
   const now=Date.now();
   const quality=await readCatalogQuality(db,now-86_400_000,28);
   return response({forecast:commercialForecast(quality,now)});
  }
  if(body.action==='optimizationGenerate'){
   if(!learningEnabled(process.env))return response({error:'Activa la memoria de aprendizaje para generar propuestas.'},409);
   const optimization=await generateOptimization(db);
   return response({optimization,training:await readTraining(db)});
  }
  if(body.action==='knowledgeEvaluate'){
   if(!learningEnabled(process.env))return response({error:'Memoria de aprendizaje desactivada.'},409);
   const {readKnowledgeEvaluation}=await import('../lib/lead-bot/knowledgeEvaluation.mjs');
   return response({evaluation:await readKnowledgeEvaluation(db,await readPublished(db)),pilot:!!String(process.env.BOT_LEARNING_TEST_PHONES||'').trim()});
  }
  if(['knowledgePublish','knowledgeDisable','knowledgeRead'].includes(body.action)){
   try{
    if(body.action==='knowledgePublish')await publishKnowledge(db,body,uid);
    if(body.action==='knowledgeDisable')await disableKnowledge(db,body,uid);
    return response({published:await readPublished(db),dynamicEnabled:dynamicEnabled(process.env)});
   }catch(e){const errors={'knowledge-invalid':'Solicitud inválida.','knowledge-alias-invalid':'Usa de 1 a 12 preguntas informativas completas, sin fechas, reservas, pagos ni datos privados.','knowledge-source-invalid':'La propuesta debe estar aprobada, vigente y ser de conocimiento.','knowledge-alias-conflict':'Una pregunta ya pertenece a otro conocimiento activo. Desactívalo o usa otra pregunta.','knowledge-asset-invalid':'El activo no coincide exactamente con un ID o nombre único activo del CRM.','knowledge-asset-alias':'Incluye el nombre exacto del activo en cada pregunta.','knowledge-limit':'Límite de 60 conocimientos alcanzado.'};return response({error:errors[e.message]||'No fue posible gestionar el conocimiento.'},errors[e.message]?400:503);}
  }
  if(['trainingSync','trainingCreate','trainingReview'].includes(body.action)){
   try{
    if(body.action==='trainingSync'){const sync=await syncTraining(db);return response({sync,training:await readTraining(db)});}
    if(body.action==='trainingCreate')await createTraining(db,body,uid);
    else await reviewTraining(db,body,uid);
    return response({training:await readTraining(db)});
   }catch(e){const errors={'training-conflict':'La propuesta cambió. Actualiza la bandeja antes de editar.','training-invalid-text':'Revisa los campos: no incluyas datos privados, enlaces ni textos demasiado largos.','training-invalid-scope':'Selecciona el servicio y alcance correctos.','training-verification-required':'Debes confirmar que verificaste la propuesta.','training-invalid-state':'La propuesta ya fue revisada.','training-not-found':'Propuesta no encontrada.','training-invalid-action':'Acción inválida.'};return response({error:errors[e.message]||'No fue posible guardar la propuesta.'},e.message==='training-conflict'?409:errors[e.message]?400:503);}
  }
  if(['supervisorPreview','supervisorRun'].includes(body.action)){
   if(!supervisorEnabled(process.env))return response({error:'Supervisor desactivado.'},409);
   if(body.action==='supervisorPreview')return response({preview:await previewSupervisor(db)});
   const run=await runSupervisor(db);if(run.date&&['complete','already-registered'].includes(run.status))try{await syncTraining(db,{date:run.date});}catch{console.warn('[lead-bot-training] sync-failed');}
   return response({run,history:await readSupervisorHistory(db)});
  }
  if(body.action==='improvementAnalyze'){
   const [quality,questions]=await Promise.all([readCatalogQuality(db).catch(()=>null),db.collection('leadBotAudit').where('status','==','pending').limit(100).get()]);
   const pending=questions.docs.filter(d=>/^question-[a-f0-9]{64}$/.test(d.id)).map(d=>({question:d.data().question,module:d.data().module||'car'}));
   return response({improvement:await prioritizeImprovement(buildImprovementPlan(quality,pending))});
  }
  if(['availabilityRead','availabilitySave'].includes(body.action)){try{return response(await availabilityAdmin(db,body,uid));}catch(e){return response({error:e.message},400);}}
  if(['audienceSync','audienceImport','audienceConfirm'].includes(body.action)){try{return response({audience:await audienceAction(db,body)});}catch(e){return response({error:e.message},400);}}
  if(body.action==='resolveQuestion'){if(!/^question-[a-f0-9]{64}$/.test(body.questionId||''))return response({error:'Pregunta inválida.'},400);await db.collection('leadBotAudit').doc(body.questionId).set({status:'reviewed',reviewedAt:Date.now(),reviewedBy:uid},{merge:true});return response({ok:true});}
  if(['saveContent','publishContent'].includes(body.action))return response(await writeContent(db,{action:body.action,content:body.content,revision:body.revision,uid}));
  if(!/^[a-f0-9]{64}$/.test(body.sessionId||'')||!['pause','restart','drain','reply'].includes(body.action))return response({error:'Solicitud inválida.'},400);
  const target=db.collection('leadBotSessions').doc(body.sessionId);
  if(body.action==='reply'){
   if(process.env.BOT_ENABLED!=='true')return response({error:'El bot está desactivado.'},409);
   const session=await target.get(),phones=String(process.env.BOT_TEST_PHONES||'').split(',').map(v=>v.replace(/\D/g,''));
   if(process.env.BOT_LIVE!=='true'&&!phones.includes(session.data()?.phone))return response({error:'Teléfono fuera de la lista de prueba.'},403);
   return response(await humanReply(db,{sessionId:body.sessionId,text:body.text,requestId:body.requestId,uid}));
  }
  if(body.action==='drain'){
   if(process.env.BOT_ENABLED!=='true')return response({error:'El bot está desactivado.'},409);
   const session=await target.get();const phones=String(process.env.BOT_TEST_PHONES||'').split(',').map(v=>v.replace(/\D/g,''));
   if(process.env.BOT_LIVE!=='true'&&!phones.includes(session.data()?.phone))return response({error:'Este teléfono no está autorizado en modo de prueba.'},403);
   await drain(db,body.sessionId,{faq:JSON.parse(process.env.BOT_FAQ_JSON||'{}')});return response({ok:true});
  }
  await db.runTransaction(async tx=>{const snap=await tx.get(target);if(!snap.exists)throw new Error('missing-session');const current=snap.data();if(body.action!=='pause'&&current.leaseUntil>Date.now())throw new Error('busy');
   const now=Date.now();
   const patch=body.action==='pause'?{mode:'human',stage:'human',automationOverride:false,lastHumanAt:now,humanPauseAt:now,humanPauseReason:'manual-lock',selectionFollowupAt:0,complementaryOffer:null,updatedAt:now}: {...freshSession(),automationOverride:true,audienceReason:'Bot activado manualmente',serviceKey:'',flowSchema:3,lastHumanAt:0,lastAgentAt:0,humanPauseAt:0,humanPauseReason:'',selectionFollowupAt:0,complementaryOffer:null,commercialInfoContext:null,commercialFactSubject:null,supportContext:null,lifecycleCommercial:false,leadId:'',cycle:Number(current.cycle||1)+1,updatedAt:now,lastError:'',pendingQuestion:''};
   // update evita que se fusionen datos de la solicitud anterior al reiniciar.
   tx.update(target,patch);
   tx.set(db.collection('leadBotAudit').doc(),{sessionId:body.sessionId,action:body.action,actorUid:uid,at:now,previousMode:current.mode||'bot'});
  });return response({ok:true});
 }catch(error){
  const code=error.message;const specific={'content-conflict':'Otro administrador guardó cambios. Vuelve a cargar el editor antes de guardar.','invalid-bot-content':'Revisa los textos, enlaces HTTPS, palabras repetidas y orden de preguntas. Comprueba las preguntas y respuestas del servicio seleccionado.','delivery-review':'No se confirmó el envío. Revisa el chat antes de volver a responder.','take-over-first':'Pulsa Tomar conversación antes de responder.','window-closed':'Pasaron 24 horas desde el último mensaje del cliente. Espera un mensaje nuevo; el piloto no envía plantillas fuera de esa ventana.','invalid-reply':'Escribe un mensaje de hasta 1500 caracteres.'};return response({...(code==='invalid-bot-content'?{issues:error.issues||[]}:{}),error:specific[code]|| (code==='unauthorized'?'Inicia sesión nuevamente.':code==='forbidden'?'Solo un administrador puede gestionar el bot.':code==='busy'?'El bot está procesando un mensaje. Reintenta en unos segundos.':'No se pudo consultar o actualizar el bot. Revisa su configuración del servidor.')},['unauthorized','forbidden'].includes(code)?403:code==='content-conflict'?409:code==='invalid-bot-content'?400:503);
 }
}
export const GET=handler;
export const POST=handler;
