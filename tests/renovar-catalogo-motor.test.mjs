import {DEFAULT_CONFIG} from '../src/modules/leadBot/config.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
// Execute the actual production drain with simulated dependencies, Firestore and send.
test('WhatsApp renueva catálogo con datos conservados',async()=>{
 const savedFetch=globalThis.fetch;
 const dir=await mkdtemp(join(tmpdir(),'alo-cp110-'));
 try{
 const source=await readFile(new URL('../lib/lead-bot/engine.mjs',import.meta.url),'utf8');
 const realConversion=new URL('../lib/lead-bot/conversion.mjs',import.meta.url).href;
 const now=Date.UTC(2026,11,14,15,5),url='https://alohandote-guias.vercel.app/?catalogo='+'a'.repeat(36),ref={url,expiresAt:now+7200000};
 const p={status:'sent-options',url,expiresAt:ref.expiresAt,checkedAt:now,currency:'EUR',query:{transmission:'automatic'},items:[{id:'saipa',name:'Saipa Quick gris oscuro',finalPrice:190},{id:'dongfeng',name:'Dongfeng S30',finalPrice:190}]};
 const resolved={mode:'bot',stage:'options_sent',proposal:p,messages:[{type:'text',text:'Catálogo '+url}],diagnostic:''};
 const stubs={
 'orchestration':"export const coalesceInbox=async()=>0,mustSearchFlow=()=>false,catalogReference=p=>({url:p.url,expiresAt:p.expiresAt});",
 'catalogQuality':"export const recordCatalogQuality=async()=>{},classifySearch=r=>r.proposal?.status==='no-options'?'noOptions':'catalogSent';",
 'humanPriority':"export * from '"+new URL('../lib/lead-bot/humanPriority.mjs',import.meta.url).href+"';",
 'complementaryService':"export const complementaryRequest=()=>null,offeredComplement=()=>null;",
 'commercialAdvisor':"export const advisorAnswer=async({event})=>/saipa|s30/i.test(event.text)?({reply:'respuesta informativa incorrecta'}):({delegateFlow:true}),normalizeCommercialFragment=e=>e;",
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
 const collection=db.collection;
 db.collection=path=>path==='reservations'?{...collection(path),where:field=>({limit:()=>({get:async()=>({docs:field==='phone'?[{data:()=>({phone:'56912345678',vehicleId:'antiguo',startDate:'2026-12-11',endDate:'2026-12-13',status:'returned'})}]:[]})})})}:collection(path);
 map.set(state,{mode:'bot',stage:'service',flowSchema:3,cycle:1,data:{},lastError:''});

 const freshUrl='https://alohandote-guias.vercel.app/?catalogo='+'b'.repeat(36);
 const expired={...p,url,expiresAt:now-3600000};
 const base={mode:'bot',stage:'options_sent',flowSchema:3,serviceKey:'car',cycle:1,data:{availabilityProposal:expired,startDate:'2026-12-15',endDate:'2026-12-18',deliveryTime:'10:00',returnTime:'10:00',days:3,modelPreference:'saipa',transmissionPreference:'automatic',answers:{}},lastError:''};
 map.set(state,base);
 db.result={...resolved,proposal:{...p,url:freshUrl,items:[{id:'new',name:'Saipa Quick nuevo',finalPrice:190}],query:{...p.query,startDate:base.data.startDate,endDate:base.data.endDate,deliveryTime:'10:00',returnTime:'10:00',days:3}},messages:[{type:'text',text:'Catálogo '+freshUrl}]};
 inbound('refresh','no me abre el link que carro es?');await drain(db,'s',opts);
 assert.ok(sent.at(-1).includes(freshUrl));
 assert.ok(!sent.at(-1).includes(url));
 assert.match(sent.at(-1),/enlace actualizado/);
 assert.match(sent.at(-1),/Saipa Quick nuevo/);
 assert.equal(map.get(state).data.startDate,'2026-12-15');
 assert.equal(map.get(state).data.modelPreference,'saipa');
 assert.equal(map.get(state).data.availabilityProposal.url,freshUrl);
 assert.equal(map.get(state).serviceCatalogs.car.url,freshUrl);
 db.result={mode:'bot',stage:'options_empty',proposal:{status:'no-options',items:[]},messages:[{type:'text',text:'Sin opciones'}]};
 inbound('empty','No me abre el link');await drain(db,'s',opts);
 assert.match(sent.at(-1),/no encontré opciones disponibles/);
 assert.ok(!sent.at(-1).includes(freshUrl));
 const count=sent.length;
 map.set(state,{...base,mode:'human',stage:'human',lastHumanAt:now,humanPauseReason:'manual-lock'});
 inbound('manual','No me abre el link');await drain(db,'s',opts);
 assert.equal(sent.length,count);
 assert.equal(map.get('leadBotEvents/manual').reason,'manual-lock');
 }finally{globalThis.fetch=savedFetch;await rm(dir,{recursive:true,force:true});}
});
