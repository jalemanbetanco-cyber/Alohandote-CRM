import {DEFAULT_CONFIG} from '../src/modules/leadBot/config.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
// Execute the actual production drain with simulated dependencies, Firestore and send.
test('nueva solicitud de alojamiento después de una salida',async()=>{
 const savedFetch=globalThis.fetch;
 const dir=await mkdtemp(join(tmpdir(),'alo-cp110-'));
 try{
 const source=await readFile(new URL('../lib/lead-bot/engine.mjs',import.meta.url),'utf8');
 const realConversion=new URL('../lib/lead-bot/conversion.mjs',import.meta.url).href;
 const now=Date.UTC(2026,11,13,16,38),url='https://alohandote-guias.vercel.app/?catalogo='+'a'.repeat(36),ref={url,expiresAt:now+7200000};
 const p={status:'sent-options',url,expiresAt:ref.expiresAt,checkedAt:now,currency:'EUR',query:{transmission:'automatic'},items:[{id:'saipa',name:'Saipa Quick gris oscuro',finalPrice:190},{id:'dongfeng',name:'Dongfeng S30',finalPrice:190}]};
 const resolved={mode:'bot',stage:'options_sent',proposal:p,messages:[{type:'text',text:'Catálogo '+url}],diagnostic:''};
 const stubs={
 'orchestration':"export const coalesceInbox=async()=>0,mustSearchFlow=()=>true,catalogReference=p=>({url:p.url,expiresAt:p.expiresAt});",
 'catalogQuality':"export const recordCatalogQuality=async()=>{},classifySearch=r=>r.proposal?.status==='no-options'?'noOptions':'catalogSent';",
 'humanPriority':"export * from '"+new URL('../lib/lead-bot/humanPriority.mjs',import.meta.url).href+"';",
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
 'availability':"export const readAvailabilitySettings=async()=>({mode:'auto',origin:'https://alohandote-guias.vercel.app/',approved:[{id:'a',rate:45,cleaning:5},{id:'saipa',rate:90,cleaning:10}]}),resolveAvailability=async db=>db.result;",
 'audience':"export const audienceRef=db=>db.collection('a').doc('policy'),contactRef=db=>db.collection('a').doc('known');",
 'content':"export const readContent=async()=>({active:{schema:3}});",
 'security':"export const hash=s=>s;",
 'flow':"export * from '"+new URL('../src/modules/leadBot/flow.mjs',import.meta.url).href+"';"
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
 const sent=[];const opts={content:DEFAULT_CONFIG,now:()=>now,env:{BOT_MEDIA_ENABLED:'true',BOT_MEDIA_TEST_PHONES:'56912345678',OPENAI_API_KEY:'fake',WHATSAPP_PROVIDER:'kapso',KAPSO_API_KEY:'fake',META_GRAPH_VERSION:'v23.0',META_WA_PHONE_NUMBER_ID:'1234'},send:async m=>{sent.push(m.text);return 'ok';}};
 opts.env.BOT_LIVE='true';
 opts.env.BOT_DYNAMIC_KNOWLEDGE_ENABLED='true';
 map.set('a/policy',{ready:true});
 let overlapping=false;
 const collection=db.collection;
 db.collection=path=>path==='lodgingReservations'?{...collection(path),where:field=>({limit:()=>({get:async()=>({docs:field==='phone'?[{data:()=>({phone:'56912345678',accommodationId:'a',startDate:'2026-12-11',endDate:overlapping?'2026-12-14':'2026-12-13',status:'reserved'})}]:[]})})})}:collection(path);
 const id='b'.repeat(64),root='leadBotAudit/learning-memory-v1',draft='¡Gracias por avisarnos! Que tengan un excelente regreso.';
 const proposal={id,type:'knowledge',status:'approved',revision:1,service:'lodging',scope:'service',draft};
 map.set(root+'/trainingProposals/'+id,proposal);
 map.set(root+'/trainingConfig/published-v1',{entries:[{...proposal,answer:draft,active:true,aliases:['ya dejamos las llaves'],publishedAt:now-3600000}]});
 const guest={lastMessage:'Ya salimos del apartamento',mode:'human',stage:'human',cycle:3,serviceKey:'lodging',data:{customerName:'QA'},lastHumanAt:now-17*60000,
  guestContext:{property:'Prueba',source:'guide-self-reported',startDate:'2026-12-11',endDate:'2026-12-14'}};
 const lodg={...p,currency:'USD',query:{startDate:'2026-12-13',endDate:'2026-12-14',people:2,nights:1},items:[{id:'b',name:'Girasol 3G',finalPrice:45}]};
 db.result={...resolved,proposal:lodg};
 const text='Hola quiero reservar un alojamiento desde hoy a mañana para 2 personas';
 map.set(state,guest);
 inbound('new',text);await drain(db,'s',opts);
 const next=map.get(state);
 assert.equal(next.mode,'bot');
 assert.equal(next.cycle,4);
 assert.equal(next.data.startDate,'2026-12-13');
 assert.equal(next.data.endDate,'2026-12-14');
 assert.equal(next.data.passengers,2);
 assert.ok(sent.at(-1).includes(url));

 overlapping=true;
 map.set(state,guest);
 inbound('overlap',text);await drain(db,'s',opts);
 assert.match(sent.at(-1),/Un asesor revisará las fechas/);
 assert.equal(map.get(state).supportContext.reason,'lodging-booking-review');
 const count=sent.length;
 inbound('duplicate',text);await drain(db,'s',opts);
 assert.equal(sent.length,count);
 map.set(state,{...guest,humanPauseReason:'manual-lock'});
 inbound('locked',text);await drain(db,'s',opts);
 assert.equal(sent.length,count);
 }finally{globalThis.fetch=savedFetch;await rm(dir,{recursive:true,force:true});}
});
