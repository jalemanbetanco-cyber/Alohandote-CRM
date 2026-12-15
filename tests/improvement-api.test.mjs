import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
test('actual control route authenticates before reading and never writes or sends',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'alo-improvement-'));
 try{
 const real=new URL('../lib/lead-bot/improvement.mjs',import.meta.url).href;
 let src=await readFile(new URL('../api/lead-bot-control.js',import.meta.url),'utf8');
 src=src.replace(/from '\.\.\/lib\/lead-bot\/improvement\.mjs'/,"from '"+real+"'").replace(/from '\.\.\/lib\/lead-bot\/([^']+)\.mjs'/g,"from './$1.mjs'").replace("from '../src/modules/leadBot/flow.mjs'","from './flow.mjs'");
 src=src.replace("import('../lib/lead-bot/commercialForecast.mjs')","import('"+new URL('../lib/lead-bot/commercialForecast.mjs',import.meta.url).href+"')");
 src=src.replace("import('../lib/lead-bot/opportunities.mjs')","import('./opportunities.mjs')");
 await writeFile(join(dir,'control.mjs'),src);
 const byPath={opportunities:'export const listOpportunities=async()=>({items:[],total:0});','dynamicKnowledge':'export const readPublished=async()=>({entries:[]}),publishKnowledge=async()=>{},disableKnowledge=async()=>{},dynamicEnabled=()=>false;','training':'export const syncTraining=async()=>({added:0}),readTraining=async()=>({items:[]}),createTraining=async()=>{},reviewTraining=async()=>{};','supervisor':'export const supervisorEnabled=()=>false,cronAuthorized=()=>false,runSupervisor=async()=>{},readSupervisorHistory=async()=>[],previewSupervisor=async()=>{};', 'learningMemory':'export const readLearningMemory=async()=>null,learningEnabled=()=>false;', 'catalogQuality':'export const readCatalogQuality=async(db,now,days)=>{if(days!==undefined&&days!==28)throw Error("days");return {daily:[],services:{car:{technicalError:2}}};};',
 'availability':'export const availabilityAdmin=()=>{throw Error("write")};',
 'audience':'export const readAudience=async()=>({}),audienceAction=()=>{throw Error("write")};',
 'content':'export const readContent=async()=>({}),writeContent=()=>{throw Error("write")};',
 'human':'export const humanReply=()=>{throw Error("send")};',
 'admin':`const db={collection:(name)=>{if(name!=='leadBotAudit')throw Error('unexpected collection');return {where:()=>({limit:()=>({get:async()=>({docs:[{id:'question-'+'a'.repeat(64),data:()=>({status:'pending',question:'fecha',module:'car'})}]})})})}}};export const adminServices=()=>({db}),requireAdmin=async r=>{if(r.headers.get('authorization')!=='Bearer admin')throw Error('unauthorized');return 'admin';},botConfiguration=()=>({});`,
 'flow':'export const freshSession=()=>({});','engine':'export const drain=()=>{throw Error("send")};'};
 for(const [name,body] of Object.entries(byPath)) await writeFile(join(dir,name+'.mjs'),body);
 const {POST}=await import(pathToFileURL(join(dir,'control.mjs')));
 const make=(token,action='improvementAnalyze')=>new Request('https://example.test/api',{method:'POST',headers:{authorization:token,'content-type':'application/json'},body:JSON.stringify({action})});
 assert.equal((await POST(make('Bearer other','commercialForecast'))).status,403);
 for(const action of ['opportunityList','opportunityImport','opportunityAvailability','opportunityContact','opportunityUpdate']){
  assert.equal((await POST(make('Bearer other',action))).status,403);
 }
 assert.equal((await (await POST(make('Bearer admin','opportunityList'))).json()).total,0);
 const forecastResponse=await POST(make('Bearer admin','commercialForecast'));
 assert.equal(forecastResponse.status,200);
 const {forecast}=await forecastResponse.json();
 assert.equal(forecast.services.car.forecast.length,7);
 assert.ok(forecast.services.car.forecast.every(day=>day.estimate===null));
 const saved=process.env.OPENAI_API_KEY;delete process.env.OPENAI_API_KEY;
 try{assert.equal((await POST(make('Bearer other'))).status,403);const res=await POST(make('Bearer admin'));assert.equal(res.status,200);const p=(await res.json()).improvement;assert.equal(p.items[0].id,'car-technical');assert.equal(p.pendingCount,1);assert.equal(p.aiStatus,'unavailable');}finally{if(saved!==undefined)process.env.OPENAI_API_KEY=saved;}
 }finally{await rm(dir,{recursive:true,force:true});}
});
