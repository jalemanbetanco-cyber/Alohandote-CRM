import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLodgingDates as parse} from '../src/modules/leadBot/lodgingIntake.mjs';
import {stepSession} from '../src/modules/leadBot/flow.mjs';
import {DEFAULT_CONFIG as content} from '../src/modules/leadBot/config.mjs';
const now=new Date('2026-12-12T22:46Z');
test('Ingreso y salida del video con tres huéspedes',()=>{
 let s,r;
 for(const text of ['Hola necesito info','Necesito un hospedaje para noche','Hoy 12 y salida 13','2adultos un niño de 11 años']){
 r=stepSession(s,{type:'text',text},{content,now,availabilityMode:'auto'});s=r.session;
 }
 assert.equal(r.availability,true);assert.equal(s.data.passengers,3);assert.equal(s.data.startDate,'2026-12-12');assert.equal(s.data.endDate,'2026-12-13');
});
for(const text of ['13/12','13\\12','13/12/2026','13\\12\\2026'])test(text,()=>assert.equal(parse(text,{now,previous:{startDate:'2026-12-12'}}).data.endDate,'2026-12-13'));
test('medianoche UTC y cambio de año',()=>assert.equal(parse('Hoy 31 y salida 1',{now:new Date('2027-01-01T02:00Z')}).data.endDate,'2027-01-01'));
for(const text of ['Hoy 13 y salida 14','Hoy 12 y salida 12','Hoy 12 y salida 32'])test(text,()=>assert.ok(parse(text,{now}).error));
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
test('menú repetido y urgencia de hoy con CRM simulado',async()=>{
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
 'availability':"export const readAvailabilitySettings=async()=>({mode:'auto',origin:'https://alohandote-guias.vercel.app/'}),resolveAvailability=async db=>db.result;",
 'audience':"export const audienceRef=db=>db.collection('a').doc('policy'),contactRef=db=>db.collection('a').doc('known');",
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
 opts.content.modules=content.modules;
 map.set(state,{mode:'bot',stage:'q:lodging_dates',serviceKey:'lodging',data:{},lastInboundAt:now-3000,lastMessage:'Necesito un hospedaje para noche'});
 inbound('menu','2');await drain(db,'s',opts);
 assert.equal(map.get('leadBotEvents/menu').reason,'lodging-menu-already-selected');
 map.set(state,{mode:'bot',stage:'options_empty',serviceKey:'lodging',data:{startDate:'2026-12-08',endDate:'2026-12-09',passengers:3,availabilityProposal:{status:'no-options',alternatives:[{patch:{startDate:'2026-12-09'}}]}}});
 inbound('today','Necesito para hoy');await drain(db,'s',opts);
 assert.equal(sent.length,1);assert.match(sent[0],/esta noche/);assert.equal(map.get(state).mode,'human');assert.equal(map.get(state).supportContext.reason,'lodging-today');assert.equal(map.get(state).data.passengers,3);
 }finally{globalThis.fetch=savedFetch;await rm(dir,{recursive:true,force:true});}
});
