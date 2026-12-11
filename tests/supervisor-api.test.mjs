import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {pathToFileURL} from 'node:url';
test('actual control route isolates cron from admin routes',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'alo-supervisor-'));
 const secret='a'.repeat(40),old=process.env.CRON_SECRET;process.env.CRON_SECRET=secret;
 try{
 let src=await readFile(new URL('../api/lead-bot-control.js',import.meta.url),'utf8');
 src=src.replace(/from '\.\.\/lib\/lead-bot\/([^']+)\.mjs'/g,"from './$1.mjs'").replace("from '../src/modules/leadBot/flow.mjs'","from './flow.mjs'");
 await writeFile(join(dir,'control.mjs'),src);
 const byPath={'dynamicKnowledge':'export const readPublished=async()=>({entries:[]}),publishKnowledge=async()=>{},disableKnowledge=async()=>{},dynamicEnabled=()=>false;','training':'export const syncTraining=async()=>({added:0}),readTraining=async()=>({items:[]}),createTraining=async()=>{},reviewTraining=async()=>{};',
 'supervisor':`export const supervisorEnabled=()=>true,cronAuthorized=(h,e)=>h==='Bearer '+e.CRON_SECRET,runSupervisor=async()=>({status:'complete',date:'2026-12-10',events:3}),readSupervisorHistory=async()=>[],previewSupervisor=async()=>({events:3});`,
 'learningMemory':'export const readLearningMemory=async()=>({}),learningEnabled=()=>false;',
 'improvement':'export const buildImprovementPlan=()=>({}),prioritizeImprovement=async()=>({});',
 'catalogQuality':'export const readCatalogQuality=async()=>({});',
 'availability':'export const availabilityAdmin=()=>{throw Error("write")};',
 'audience':'export const readAudience=async()=>({}),audienceAction=()=>{throw Error("write")};',
 'content':'export const readContent=async()=>({}),writeContent=()=>{throw Error("write")};',
 'human':'export const humanReply=()=>{throw Error("send")};',
 'admin':`export const adminServices=()=>({db:{}}),requireAdmin=async r=>{if(r.headers.get('authorization')!=='Bearer admin')throw Error('unauthorized');return 'admin';},botConfiguration=()=>({});`,
 'flow':'export const freshSession=()=>({});','engine':'export const drain=()=>{throw Error("send")};'};
 for(const [name,body] of Object.entries(byPath))await writeFile(join(dir,name+'.mjs'),body);
 const {GET,POST}=await import(pathToFileURL(join(dir,'control.mjs')));
 const make=(token,method='GET')=>new Request('https://example.test/api',{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},...(method==='POST'?{body:JSON.stringify({action:'supervisorPreview'})}:{})});
 const res=await GET(make(secret));assert.equal(res.status,200);assert.deepEqual(await res.json(),{status:'complete',date:'2026-12-10',events:3});
 assert.equal((await GET(make('wrong'))).status,403);assert.equal((await POST(make(secret,'POST'))).status,403);
 const preview=await POST(make('admin','POST'));assert.equal(preview.status,200);assert.deepEqual(await preview.json(),{preview:{events:3}});
 }finally{if(old===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=old;await rm(dir,{recursive:true,force:true});}
});
