import test from 'node:test';import assert from 'node:assert/strict';
import {evaluateKnowledge,readKnowledgeEvaluation} from '../lib/lead-bot/knowledgeEvaluation.mjs';
import {learningRecord,captureLearningExchange} from '../lib/lead-bot/learningMemory.mjs';
const now=Date.UTC(2026,11,11,20),id='a'.repeat(64),conversation='b'.repeat(64),env={BOT_LEARNING_ENABLED:'true',BOT_LEARNING_SECRET:'s'.repeat(40)};
const k={id,revision:2,publishedAt:now-3600000,variant:0,service:'car'};
const pub={...k,title:'Delivery aeropuerto',active:true,aliases:['entregan en aeropuerto','cuanto cuesta el delivery']};
const row=(direction,at,extra={})=>({kind:'learning-event',conversation,direction,at:now+at,topic:'delivery',...extra});
test('counts accepted knowledge by publication and variant; subsequent signals are not success rates',()=>{
 const rows=[row('customer',-10000),row('bot',-9000,{knowledge:k}),row('customer',-8000),row('human',-7000),row('bot',-6000,{knowledge:{...k,variant:1}}),row('customer',-5000,{topic:'equipment'}),row('human',-4000),row('bot',-3000,{knowledge:{...k,revision:1,publishedAt:now-7200000}})];
 const r=evaluateKnowledge(rows,[pub],now);assert.equal(r.uses,3);assert.equal(r.items[0].uses,2);assert.equal(r.items[0].repeated,1);assert.equal(r.items[0].humanAfter,1);assert.deepEqual(r.items[0].variants.map(v=>v.uses),[1,1]);assert.equal(r.items[1].current,false);assert.equal(r.topics.find(t=>t.topic==='delivery').repeated,1);assert.doesNotMatch(JSON.stringify(r),/bbbbbbbbbbbbbbbb/);
});
test('no historical inference; inactive or republished knowledge remains historical; limits and invalid data',()=>{
 const r=evaluateKnowledge([row('bot',-1000),row('bot',-2000,{knowledge:{...k,variant:99}}),row('bot',-9*86400000,{knowledge:k}),row('bot',-100,{knowledge:k})],[{...pub,publishedAt:now-50}],now,true);
 assert.equal(r.uses,1);assert.equal(r.items[0].uses,0);assert.equal(r.items[1].uses,1);assert.equal(r.truncated,true);
});
test('learning metadata is validated, private fields dropped, and pilot respected',()=>{
 const item={id:'private-id',phone:'56912345678',at:now,type:'bot_reply',text:'Sí, tarifa',knowledgeRef:{...k,phone:'56912345678',raw:'personal'},knowledgeTopic:'delivery'};
 const r=learningRecord(item,env,now);assert.deepEqual(r.data.knowledge,k);assert.equal(r.data.topic,'delivery');assert.doesNotMatch(JSON.stringify(r),/private-id|56912345678|personal|Sí, tarifa/);assert.equal(learningRecord(item,{...env,BOT_LEARNING_TEST_PHONES:'123'},now),null);
 assert.equal(learningRecord({...item,knowledgeRef:{...k,variant:99}},env,now).data.knowledge,undefined);
});
test('only fully accepted deliveries acquire knowledge metadata and duplicate webhooks are deduplicated',async()=>{
 const records=new Map(),events=new Map(),doc=id=>({id,get:async()=>({exists:records.has(id),data:()=>records.get(id)})});
 const db={collection:n=>n==='leadBotEvents'?{doc:id=>({get:async()=>({data:()=>events.get(id)})})}:{doc:()=>({collection:()=>({doc})})},runTransaction:fn=>fn({get:r=>r.get(),set:(r,v)=>records.set(r.id,v)})};
 const item={id:'msg',phone:'56912345678',at:now,type:'text',text:'¿Entregan en aeropuerto?'};
 const ev={state:'sent',metaMessageId:'ok',updatedAt:now,reply:'Sí',knowledgeRef:k,knowledgeTopic:'delivery'};
 events.set('msg',{...ev,state:'uncertain'});await captureLearningExchange(db,item,env,x=>x,now);assert.equal(records.size,1);
 events.set('msg',{...ev,reason:'human-priority-before-send'});await captureLearningExchange(db,item,env,x=>x,now);assert.equal(records.size,1);
 events.set('msg',ev);await captureLearningExchange(db,item,env,x=>x,now);await captureLearningExchange(db,item,env,x=>x,now);assert.equal(records.size,2);assert.deepEqual([...records.values()].find(r=>r.direction==='bot').knowledge,k);
});
test('bounded read queries at most 1001 rows',async()=>{
 let max=0;const q={where:()=>q,orderBy:()=>q,limit:n=>{max=n;return q;},get:async()=>({docs:Array.from({length:1001},()=>({data:()=>row('bot',-1000)}))})};
 const db={collection:()=>({doc:()=>({collection:()=>q})})};const r=await readKnowledgeEvaluation(db,{entries:[pub]},now);assert.equal(max,1001);assert.equal(r.sampleSize,1000);assert.equal(r.truncated,true);
});
test('semantic metrics are separate from existing exact counts and never attributed to a published variant',()=>{
 const semantic={...k,variant:-1,match:'semantic'};
 const r=evaluateKnowledge([row('bot',-2000,{knowledge:k}),row('bot',-1000,{knowledge:semantic})],[pub],now);
 assert.equal(r.uses,2);assert.equal(r.exact,1);assert.equal(r.semantic,1);assert.equal(r.items[0].exact,1);assert.equal(r.items[0].semantic,1);assert.deepEqual(r.items[0].variants.map(v=>v.uses),[1,0]);
 const item={id:'private-id',phone:'56912345678',at:now,type:'bot_reply',text:'Sí',knowledgeRef:semantic,knowledgeTopic:'delivery'};
 assert.deepEqual(learningRecord(item,env,now).data.knowledge,semantic);
 assert.equal(learningRecord({...item,knowledgeRef:{...semantic,variant:1}},env,now).data.knowledge,undefined);
});
