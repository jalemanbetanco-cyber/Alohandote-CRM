import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
// Execute the actual production drain with simulated dependencies, Firestore and send.
test('voice to text and conversion through actual drain plus operational reactivation',async()=>{
 const savedFetch=globalThis.fetch;
 const dir=await mkdtemp(join(tmpdir(),'alo-cp110-'));
 try{
 const source=await readFile(new URL('../lib/lead-bot/engine.mjs',import.meta.url),'utf8');
 const realConversion=new URL('../lib/lead-bot/conversion.mjs',import.meta.url).href;
 const now=Date.UTC(2026,11,8,12),url='https://alohandote-guias.vercel.app/?catalogo='+'a'.repeat(36),ref={url,expiresAt:now+7200000};
 const p={status:'sent-options',url,expiresAt:ref.expiresAt,checkedAt:now,currency:'EUR',query:{transmission:'automatic'},items:[{id:'saipa',name:'Saipa Quick gris oscuro',finalPrice:190},{id:'dongfeng',name:'Dongfeng S30',finalPrice:190}]};
 const resolved={mode:'bot',stage:'options_sent',proposal:p,messages:[{type:'text',text:'Catálogo '+url}],diagnostic:''};
 const stubs={
 'orchestration':"export const coalesceInbox=async()=>0,mustSearchFlow=()=>false,catalogReference=p=>({url:p.url,expiresAt:p.expiresAt});",
 'catalogQuality':"export const recordCatalogQuality=async()=>{},classifySearch=r=>r.proposal?.status==='no-options'?'noOptions':'catalogSent';",
 'humanPriority':"export const humanPriority=()=>({hold:false}),commercialAfterHuman=()=>false,greetingAfterHuman=()=>false,humanEchoPatch=()=>null,lastHumanAction=()=>0,newerHumanAction=()=>false;",
 'complementaryService':"export const complementaryRequest=()=>null,offeredComplement=()=>null;",
 'commercialAdvisor':"export const advisorAnswer=async()=>({delegateFlow:true}),normalizeCommercialFragment=e=>e;",
 'catalogContinuity':"export const resolveWithCatalogContinuity=async(fn,db,args)=>({resolved:await fn(db,args),broadened:false}),explainBroadenedCatalog=r=>r,exclusiveAssetRequest=()=>false;",
 'serviceContext':"export const captureContext=()=>({}),contextOf=()=>({}),explicitResume=()=>'',sharedDateReference=()=>false,sharedDatesOf=()=>null,restoreContext=s=>s;",
 'alternatives':"export const alternativeChoice=()=>null,applyAlternative=s=>s;",
 'continuity':"export const preserveTravelScope=()=>false,releaseRememberedAsset=()=>false;",
 'commercialKnowledge':"export const commercialAnswer=async()=>null,selectionFollowup=()=>false;",
 'commercialMemory':"export const memoryOf=()=>({}),rememberChoice=()=>({}),recallRequest=()=>null;",
 'aiIntake':"export const interpretMessage=async()=>null;",
 'carAvailability':"export const resolveCarAvailability=async db=>db.result;",
 'availability':"export const readAvailabilitySettings=async()=>({mode:'auto',origin:'https://alohandote-guias.vercel.app/'}),resolveAvailability=async db=>db.result;",
 'audience':"export const audienceRef=()=>null,contactRef=()=>null;",
 'content':"export const readContent=async()=>({active:{schema:3}});",
 'security':"export const hash=s=>s;",
 'flow':"export const freshSession=()=>({mode:'bot',stage:'service',data:{}}),stepSession=(s,e)=>({session:{...s,serviceKey:s.serviceKey||'car',stage:'availability_search',data:{...s.data,testInput:e.text}},availability:true,reply:'',messages:[],handoff:false}),leadProjection=s=>({botNeedsHuman:s.mode==='human'}),newCommercialRequest=()=>false,commercialService=()=>'';"
 };
 for(const [name,body] of Object.entries(stubs))await writeFile(join(dir,name+'.mjs'),body);
 const transformed=source.replace("import('./opportunities.mjs')","import('"+new URL('../lib/lead-bot/opportunities.mjs',import.meta.url).href+"')").replace("from './learningMemory.mjs'","from '"+new URL('../lib/lead-bot/learningMemory.mjs',import.meta.url).href+"'").replace("from './dynamicKnowledge.mjs'","from '"+new URL('../lib/lead-bot/dynamicKnowledge.mjs',import.meta.url).href+"'").replace("from '../../src/modules/leadBot/naturalDates.mjs'","from '"+new URL('../src/modules/leadBot/naturalDates.mjs',import.meta.url).href+"'").replace("from './inboundMedia.mjs'","from '"+new URL('../lib/lead-bot/inboundMedia.mjs',import.meta.url).href+"'").replace("from './lifecycle.mjs'","from '"+new URL('../lib/lead-bot/lifecycle.mjs',import.meta.url).href+"'").replace("from './conversion.mjs'","from '"+realConversion+"'").replace("from '../../src/modules/leadBot/flow.mjs'","from './flow.mjs'");
 await writeFile(join(dir,'engine.mjs'),transformed);
 const {drain}=await import(pathToFileURL(join(dir,'engine.mjs')));
 const map=new Map();const clone=x=>structuredClone(x);
 const merge=(a,b)=>{const out={...a};for(const [k,v] of Object.entries(b)){out[k]=v&&typeof v==='object'&&!Array.isArray(v)&&out[k]&&typeof out[k]==='object'&&!Array.isArray(out[k])?merge(out[k],v):clone(v);}return out;};
 const doc=path=>({id:path.split('/').at(-1),path,collection:n=>col(path+'/'+n),get:async()=>({exists:map.has(path),data:()=>clone(map.get(path)),id:path.split('/').at(-1)}),set:async(v,o)=>{map.set(path,o?.merge?merge(map.get(path)||{},v):clone(v));}});
 const col=path=>({where:()=>({limit:()=>({get:async()=>({docs:[]})})}),doc:id=>doc(path+'/'+id),limit:n=>({get:async()=>{const docs=[...map.keys()].filter(k=>k.startsWith(path+'/')&&k.split('/').length===path.split('/').length+1).slice(0,n).map(k=>({ref:doc(k),data:()=>clone(map.get(k))}));return {docs,empty:!docs.length};}})});
 const writer=()=>({get:r=>r.get(),set:(r,v,o)=>r.set(v,o),delete:r=>map.delete(r.path),commit:async()=>{}});
 const db={collection:col,runTransaction:async fn=>fn(writer()),batch:writer,result:resolved};
 const state='leadBotSessions/s';
 map.set(state,{mode:'bot',stage:'options_sent',serviceKey:'car',cycle:1,data:{availabilityProposal:p,startDate:'2026-12-15',endDate:'2026-12-18',deliveryTime:'10:00',returnTime:'10:00',days:3},serviceCatalogs:{},lastError:''});
 const inbound=(id,text)=>{map.set('leadBotEvents/'+id,{id,text,type:'text',state:'queued',phone:'56912345678',profileName:'Test',at:now});map.set(state+'/inbox/'+id,{eventId:id,at:now});};
 const sent=[];const opts={content:{schema:3},now:()=>now,env:{BOT_MEDIA_ENABLED:'true',BOT_MEDIA_TEST_PHONES:'56912345678',OPENAI_API_KEY:'fake',WHATSAPP_PROVIDER:'kapso',KAPSO_API_KEY:'fake',META_GRAPH_VERSION:'v23.0',META_WA_PHONE_NUMBER_ID:'1234'},send:async m=>{sent.push(m.text);return 'ok';}};
 inbound('one','');
 map.set('leadBotEvents/one',{...map.get('leadBotEvents/one'),type:'audio',media:{id:'123456789',kind:'audio',mime:'audio/ogg'}});
 let calls=0;globalThis.fetch=async()=>{calls++;if(calls===1)return Response.json({id:'123456789',url:'https://media.kapso.ai/audio',mime_type:'audio/ogg',file_size:3});if(calls===2)return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'audio/ogg'}});return Response.json({text:'Me interesa el Saipa automático.'});};
 await drain(db,'s',opts);
 assert.equal(calls,3);assert.equal(map.get(state).data.conversion.id,'saipa');
 assert.equal(map.get(state).data.conversion.status,'awaiting-name');
 assert.equal(map.get(state).serviceCatalogs.car.url,url);
 assert.match(sent.at(-1),/nombre/);
 assert.equal(sent.length,1);assert.match(sent[0],/catalogo=/);
 inbound('two','A nombre de Carlos Rodríguez.');
 await drain(db,'s',opts);
 assert.equal(map.get(state).data.conversion.status,'quote-ready');
 assert.equal(map.get(state).mode,'human');
 assert.match(sent.at(-1),/Carlos Rodríguez/);
 assert.equal(sent.length,2);assert.doesNotMatch(sent.at(-1),/catalogo=/);assert.match(sent.at(-1),/190 €/);
 const st=map.get(state);map.set(state,{...st,lastHumanAt:now-6*3600000,lifecycleHint:{kind:'service_coordination',at:now-6*3600000}});
 inbound('three','Hola');await drain(db,'s',opts);
 assert.match(sent.at(-1),/ayudarte/);assert.equal(map.get(state).mode,'human');
 inbound('four','Ya por acá');await drain(db,'s',opts);
 assert.equal(sent.length,3);assert.equal(map.get(state).supportContext.reason,'operations');
 inbound('five','Mismos datos correcto?');await drain(db,'s',opts);
 assert.equal(sent.length,3);assert.equal(map.get(state).supportContext.reason,'payment');
 assert.equal(map.get(state).mode,'human');

 // Real production drain: non-pilot audio/image must not send or mutate commercial state.
 const attachment=(id,type,phone='56912345678')=>{inbound(id,'');map.set('leadBotEvents/'+id,{...map.get('leadBotEvents/'+id),phone,type,media:{id:'123456789',kind:type,mime:type==='audio'?'audio/ogg':'image/jpeg'}});};
 const snapshot=()=>({mode:map.get(state).mode,stage:map.get(state).stage,data:map.get(state).data,supportContext:map.get(state).supportContext});
 const before=snapshot(),sentBefore=sent.length,callsBefore=calls;
 attachment('outside-audio','audio','584141234567');await drain(db,'s',opts);
 attachment('outside-image','image','584141234567');await drain(db,'s',opts);
 assert.deepEqual(snapshot(),before);assert.equal(sent.length,sentBefore);assert.equal(calls,callsBefore);
 attachment('protected-image','image');await drain(db,'s',{...opts,env:{...opts.env,BOT_MEDIA_IMAGES_ENABLED:'true'}});
 assert.deepEqual(snapshot(),before);assert.equal(sent.length,sentBefore);assert.equal(calls,callsBefore);
 // Image plus explicit caption goes directly to the existing conversion path.
 map.set(state,{mode:'bot',stage:'options_sent',serviceKey:'car',cycle:2,data:{availabilityProposal:{...p,query:{transmission:'automatic'},items:[{id:'a3',name:'Dongfeng A60 #3 - Automático',finalPrice:150},{id:'s30',name:'Dongfeng S30 Automático',finalPrice:130}]},startDate:'2026-12-15',endDate:'2026-12-18'},serviceCatalogs:{car:ref},lastError:''});
 attachment('visual-choice','image');map.set('leadBotEvents/visual-choice',{...map.get('leadBotEvents/visual-choice'),text:'Quiero este'});
 let visualCalls=0;globalThis.fetch=async()=>{visualCalls++;if(visualCalls===1)return Response.json({id:'123456789',download_url:'https://api.kapso.ai/meta/whatsapp/media_download?token=temp',mime_type:'image/jpeg'});if(visualCalls===2)return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'image/jpeg'}});return Response.json({choices:[{message:{content:'{"kind":"vehicle","label":"Dongfeng A60"}'}}]});};
 await drain(db,'s',{...opts,env:{...opts.env,BOT_MEDIA_IMAGES_ENABLED:'true'}});
 assert.equal(visualCalls,3);assert.equal(map.get(state).data.conversion.id,'a3');assert.equal(map.get(state).data.conversion.status,'awaiting-name');assert.match(sent.at(-1),/nombre/);assert.equal(map.get(state).data.startDate,'2026-12-15');
 sent.pop();
 // A fresh bot-mode image may reach vision; a confirmed receipt is not a confirmed payment.
 map.set(state,{mode:'bot',stage:'options_sent',serviceKey:'car',cycle:2,data:{availabilityProposal:p},serviceCatalogs:{},lastError:''});
 attachment('receipt','image');
 let imageCalls=0;globalThis.fetch=async()=>{imageCalls++;if(imageCalls===1)return Response.json({id:'123456789',download_url:'https://api.kapso.ai/meta/whatsapp/media_download?token=temp',mime_type:'image/jpeg'});if(imageCalls===2)return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'image/jpeg'}});return Response.json({choices:[{message:{content:'{"kind":"payment","label":""}'}}]});};
 await drain(db,'s',{...opts,env:{...opts.env,BOT_MEDIA_IMAGES_ENABLED:'true'}});
 assert.equal(imageCalls,3);assert.equal(sent.length,sentBefore+1);assert.match(sent.at(-1),/verificará el comprobante/);assert.equal(map.get(state).mode,'human');
 attachment('receipt-repeat','image');await drain(db,'s',{...opts,env:{...opts.env,BOT_MEDIA_IMAGES_ENABLED:'true'}});
 assert.equal(sent.length,sentBefore+1);assert.equal(imageCalls,3);
 // An unrecognized image during a commercial flow is silent and keeps the proposal.
 map.set(state,{mode:'bot',stage:'options_sent',serviceKey:'car',cycle:3,data:{availabilityProposal:p},serviceCatalogs:{},lastError:''});
 attachment('unknown-image','image');const unknownBefore=snapshot();imageCalls=0;
 globalThis.fetch=async()=>{imageCalls++;if(imageCalls===1)return Response.json({id:'123456789',download_url:'https://api.kapso.ai/meta/whatsapp/media_download?token=temp',mime_type:'image/jpeg'});if(imageCalls===2)return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'image/jpeg'}});return Response.json({choices:[{message:{content:'{"kind":"other","label":""}'}}]});};
 await drain(db,'s',{...opts,env:{...opts.env,BOT_MEDIA_IMAGES_ENABLED:'true'}});
 assert.equal(imageCalls,3);assert.equal(sent.length,sentBefore+1);assert.deepEqual(snapshot(),unknownBefore);

 // Guest form and follow-up must bypass commercial intake.
 map.set(state,{mode:'bot',stage:'options_sent',serviceKey:'car',cycle:4,data:{},lastError:''});
 map.set('accommodations/k22',{name:'Puerto Banús K22',equippedKitchen:true,wifi:true,hotWater:true,pool:true,checkInTime:'14:00'});
 inbound('guest-guide','Datos para autorización de ingreso\nAlojamiento: Puerto Banus, K-22, Lecheria\nDesde: 18/01/2027\nHasta: 22/01/2027\nCanal de reserva: Airbnb\nCédula: V-12345678');
 await drain(db,'s',opts);
 assert.equal(map.get(state).guestContext.endDate,'2027-01-22');assert.doesNotMatch(JSON.stringify(map.get(state).guestContext),/12345678/);assert.match(sent.at(-1),/gestionar tu ingreso/);
 inbound('guest-kitchen','Ok gracias, una pregunta utensilios para cocinar tiene disponible el apartamento??');
 await drain(db,'s',opts);
 assert.match(sent.at(-1),/Sí, cuentas con los utensilios necesarios/);assert.doesNotMatch(sent.at(-1),/catalogo=|fechas buscas/);assert.equal(map.get(state).mode,'human');

 inbound('guest-wifi','¿Tiene Wi-Fi y agua caliente?');await drain(db,'s',opts);assert.equal(sent.at(-1),'Sí, tiene wifi y agua caliente.');
 inbound('guest-checkin','¿A qué hora puedo ingresar?');await drain(db,'s',opts);assert.match(sent.at(-1),/14:00/);
 inbound('guest-pool','¿Tiene piscina?');await drain(db,'s',opts);assert.equal(sent.at(-1),'Sí, tiene piscina.');
 inbound('guest-incident','No funciona el aire acondicionado');await drain(db,'s',opts);assert.match(sent.at(-1),/Lamentamos el inconveniente/);assert.equal(map.get(state).guestIncident.status,'pending');assert.equal(map.get(state).mode,'human');
 const afterIncident=sent.length;inbound('guest-incident-repeat','El aire acondicionado no enfría');await drain(db,'s',opts);assert.equal(sent.length,afterIncident);
 // Regressions: a self-reported lodging guest can explicitly request a vehicle by text or voice.
 const guestState=clone(map.get(state));
 inbound('guest-new-car','Necesito un vehículo del 15 de diciembre a las 10 am al 18 de diciembre a las 10 am');
 await drain(db,'s',opts);assert.equal(map.get(state).mode,'bot');assert.match(sent.at(-1),/catalogo=/);assert.equal(map.get(state).guestIncident.status,'pending');
 map.set(state,guestState);
 attachment('guest-new-car-audio','audio');let guestCalls=0;
 globalThis.fetch=async()=>{guestCalls++;if(guestCalls===1)return Response.json({id:'123456789',download_url:'https://api.kapso.ai/meta/whatsapp/media_download?token=temp',mime_type:'audio/ogg'});if(guestCalls===2)return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'audio/ogg'}});return Response.json({text:'Necesito un vehículo del 15 de diciembre a las 10 am al 18 de diciembre a las 10 am'});};
 await drain(db,'s',opts);assert.equal(guestCalls,3);assert.equal(map.get(state).mode,'bot');assert.match(sent.at(-1),/catalogo=/);
 map.set(state,{...guestState,mode:'bot',stage:'car_quote',serviceKey:'car',lifecycleCommercial:true,supportContext:null,carPartial:{startDate:'2026-12-16',deliveryTime:'10:00',returnTime:'10:00'},data:{}});
 attachment('guest-return-day','audio');guestCalls=0;
 globalThis.fetch=async()=>{guestCalls++;if(guestCalls===1)return Response.json({id:'123456789',download_url:'https://api.kapso.ai/meta/whatsapp/media_download?token=temp',mime_type:'audio/ogg'});if(guestCalls===2)return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'audio/ogg'}});return Response.json({text:'Diecinueve.'});};
 await drain(db,'s',opts);assert.equal(guestCalls,3);assert.equal(map.get(state).data.testInput,'Devolución 2026-12-19');assert.match(sent.at(-1),/catalogo=/);
 // Published knowledge is served through actual drain, without restarting or searching.
 const kid='a'.repeat(64),answer='Sí, nuestras tarifas para deliverys van desde 10$ a 20$ por traslado.';
 const base='leadBotAudit/learning-memory-v1';
 map.set(base+'/trainingConfig/published-v1',{entries:[{id:kid,revision:2,publishedAt:now-1000,active:true,service:'car',scope:'service',aliases:['entregan los vehiculos en el aeropuerto','pueden llevarme el carro al aeropuerto','cuanto cuesta el delivery al aeropuerto'],answer}]});
 map.set(base+'/trainingProposals/'+kid,{id:kid,status:'approved',revision:2,type:'knowledge',service:'car',scope:'service',draft:answer});
 map.set(state,{mode:'bot',stage:'car_quote',serviceKey:'car',cycle:10,carPartial:{startDate:'2026-12-16'},data:{},lastError:''});
 inbound('learned-faq','¿Entregan los vehículos en el aeropuerto?');
 await drain(db,'s',{...opts,env:{...opts.env,BOT_DYNAMIC_KNOWLEDGE_ENABLED:'true'}});
 assert.equal(sent.at(-1),answer);assert.equal(map.get(state).stage,'car_quote');assert.deepEqual(map.get(state).carPartial,{startDate:'2026-12-16'});
 const faqOpts={...opts,env:{...opts.env,BOT_DYNAMIC_KNOWLEDGE_ENABLED:'true',BOT_LEARNING_ENABLED:'true',BOT_LEARNING_SECRET:'a'.repeat(40)}};
 const paused={mode:'human',stage:'human',serviceKey:'lodging',cycle:11,data:{},lastError:'',supportContext:{status:'pending',reason:'context',at:now-3*3600000}};
 map.set(state,paused);
 for(const [i,q] of ['¿Entregan los vehículos en el aeropuerto?','¿Pueden llevarme el carro al aeropuerto?','¿Cuánto cuesta el delivery al aeropuerto?'].entries()){
  const count=sent.length;inbound('faq-human-'+i,q);await drain(db,'s',faqOpts);assert.equal(sent.length,count+1);assert.equal(sent.at(-1),answer);assert.equal(map.get(state).mode,'human');assert.deepEqual(map.get(state).supportContext,paused.supportContext);assert.equal(map.get(state).serviceKey,'lodging');assert.equal(map.get('leadBotEvents/faq-human-'+i).knowledgeRef.variant,i);
 }
 assert.equal([...map.values()].filter(x=>x.kind==='learning-event'&&x.knowledge?.id===kid).length,3);
 const semOpts={...faqOpts,env:{...faqOpts.env,BOT_SEMANTIC_KNOWLEDGE_ENABLED:'true',BOT_LEARNING_TEST_PHONES:'56912345678'}};
 const countBefore=sent.length;inbound('semantic-faq','¿Me pueden dejar el auto cuando aterrice?');await drain(db,'s',semOpts);
 assert.equal(sent.length,countBefore+1);assert.equal(sent.at(-1),answer);assert.equal(map.get(state).mode,'human');assert.deepEqual(map.get(state).supportContext,paused.supportContext);
 assert.equal(map.get('leadBotEvents/semantic-faq').knowledgeRef.match,'semantic');assert.equal(map.get('leadBotEvents/semantic-faq').knowledgeRef.variant,-1);
 assert.equal([...map.values()].filter(x=>x.kind==='learning-event'&&x.knowledge?.match==='semantic').length,1);

 for(const [id,guard] of [['lock',{humanPauseReason:'manual-lock'}],['quiet',{lastHumanAt:now-60000}],['error',{lastError:'uncertain'}]]){
  map.set(state,{...paused,...guard});const count=sent.length;inbound('faq-'+id,'¿Entregan los vehículos en el aeropuerto?');await drain(db,'s',faqOpts);assert.equal(sent.length,count);
 }



 const opportunitySession='a'.repeat(64), opportunityPath='leadBotSessions/'+opportunitySession;
 map.set(opportunityPath,{mode:'bot',stage:'car_quote',serviceKey:'car',cycle:12,data:{startDate:'2026-12-15',endDate:'2026-12-18',deliveryTime:'10:00',returnTime:'10:00'}});
 inbound('opportunity-inbound','Necesito un vehículo del 15 al 18');
 map.set(opportunityPath+'/inbox/opportunity-inbound',map.get(state+'/inbox/opportunity-inbound'));
 map.delete(state+'/inbox/opportunity-inbound');
 db.result={mode:'bot',stage:'options_empty',proposal:{status:'no-options',checkedAt:now,query:{startDate:'2026-12-15',endDate:'2026-12-18',deliveryTime:'10:00',returnTime:'10:00',people:2}},messages:[{type:'text',text:'Por ahora no hay opciones.'}]};
 await drain(db,opportunitySession,opts);
 const opportunity=[...map.entries()].find(([path])=>path.includes('/commercialOpportunities/'));
 assert.equal(opportunity?.[1].status,'pending');
 assert.equal(opportunity?.[1].request.people,2);
 assert.equal(opportunity?.[1].leadId,'lead-bot-'+opportunitySession+'-12');
 assert.equal(sent.at(-1),'Por ahora no hay opciones.');
 }finally{globalThis.fetch=savedFetch;await rm(dir,{recursive:true,force:true});}
});
