import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {pathToFileURL} from 'node:url';
test('actual API training actions require admin; cron cannot approve',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'alo-train-'));
 try{
 let src=await readFile(new URL('../api/lead-bot-control.js',import.meta.url),'utf8');
 src=src.replace(/from '\.\.\/lib\/lead-bot\/([^']+)\.mjs'/g,"from './$1.mjs'").replace("from '../src/modules/leadBot/flow.mjs'","from './flow.mjs'");
 src=src.replace("import('../lib/lead-bot/knowledgeEvaluation.mjs')","import('"+new URL('../lib/lead-bot/knowledgeEvaluation.mjs',import.meta.url).href+"')");
 src=src.replace("import('../lib/lead-bot/optimization.mjs')","import('./optimization.mjs')");
 await writeFile(join(dir,'control.mjs'),src);
 const modules={optimization:'export const syncOptimization=async()=>({added:1});','dynamicKnowledge':'export const readPublished=async()=>({entries:[]}),publishKnowledge=async()=>{},disableKnowledge=async()=>{},dynamicEnabled=()=>false;',
 training:'export const syncTraining=async()=>({added:2}),readTraining=async()=>({items:[]}),createTraining=async()=>{},reviewTraining=async(db,b,uid)=>{if(uid!=="admin")throw Error("bad")};',
 supervisor:'export const supervisorEnabled=()=>true,cronAuthorized=(h)=>h==="Bearer cron",runSupervisor=async()=>({status:"complete",date:"2026-12-11"}),readSupervisorHistory=async()=>[],previewSupervisor=async()=>({});',
 learningMemory:'export const readLearningMemory=async()=>null,learningEnabled=e=>e.BOT_LEARNING_ENABLED==="true";',
 improvement:'export const buildImprovementPlan=()=>({}),prioritizeImprovement=async()=>({});',
 catalogQuality:'export const readCatalogQuality=async()=>({});',
 availability:'export const availabilityAdmin=()=>{throw Error("write")};',
 audience:'export const readAudience=async()=>({}),audienceAction=()=>{throw Error("write")};',
 content:'export const readContent=async()=>({}),writeContent=()=>{throw Error("write")};',
 human:'export const humanReply=()=>{throw Error("send")};',
 admin:'const q={where:()=>q,orderBy:()=>q,limit:()=>q,get:async()=>({docs:[]})};export const adminServices=()=>({db:{collection:()=>({doc:()=>({collection:()=>q})})}}),requireAdmin=async r=>{if(r.headers.get("authorization")!=="Bearer admin")throw Error("unauthorized");return "admin";},botConfiguration=()=>({});',
 flow:'export const freshSession=()=>({});',engine:'export const drain=()=>{throw Error("send")};'};
 for(const [name,body] of Object.entries(modules))await writeFile(join(dir,name+'.mjs'),body);
 const {POST,GET}=await import(pathToFileURL(join(dir,'control.mjs')));
 const make=(token,action)=>new Request('https://example.test/api',{method:action?'POST':'GET',headers:{authorization:'Bearer '+token,'content-type':'application/json'},...(action?{body:JSON.stringify({action})}:{})});
 assert.equal((await POST(make('other','trainingReview'))).status,403);
 assert.equal((await POST(make('cron','trainingReview'))).status,403);
 assert.equal((await POST(make('other','knowledgePublish'))).status,403);assert.equal((await POST(make('cron','knowledgePublish'))).status,403);assert.equal((await POST(make('admin','knowledgeRead'))).status,200);
 assert.equal((await POST(make('other','knowledgeEvaluate'))).status,403);assert.equal((await POST(make('cron','knowledgeEvaluate'))).status,403);
 const old=process.env.BOT_LEARNING_ENABLED;try{process.env.BOT_LEARNING_ENABLED='false';assert.equal((await POST(make('admin','knowledgeEvaluate'))).status,409);process.env.BOT_LEARNING_ENABLED='true';const evaluation=await POST(make('admin','knowledgeEvaluate'));assert.equal(evaluation.status,200);assert.equal((await evaluation.json()).evaluation.uses,0);}finally{if(old===undefined)delete process.env.BOT_LEARNING_ENABLED;else process.env.BOT_LEARNING_ENABLED=old;}
 assert.equal((await POST(make('other','optimizationGenerate'))).status,403);
 assert.equal((await POST(make('cron','optimizationGenerate'))).status,403);
 try{
  process.env.BOT_LEARNING_ENABLED='false';
  assert.equal((await POST(make('admin','optimizationGenerate'))).status,409);
  process.env.BOT_LEARNING_ENABLED='true';
  const generated=await POST(make('admin','optimizationGenerate'));
  assert.equal(generated.status,200);assert.equal((await generated.json()).optimization.added,1);
  const scheduled=await GET(make('cron'));
  assert.deepEqual(await scheduled.json(),{status:'complete',date:'2026-12-11'});
 }finally{if(old===undefined)delete process.env.BOT_LEARNING_ENABLED;else process.env.BOT_LEARNING_ENABLED=old;}
 const sync=await POST(make('admin','trainingSync'));assert.equal(sync.status,200);assert.equal((await sync.json()).sync.added,2);
 const cron=await GET(make('cron'));assert.deepEqual(await cron.json(),{status:'complete',date:'2026-12-11'});
 }finally{await rm(dir,{recursive:true,force:true});}
});
