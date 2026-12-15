import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateKnowledge} from '../lib/lead-bot/knowledgeEvaluation.mjs';
import {planOptimization,syncOptimization} from '../lib/lead-bot/optimization.mjs';

const now=Date.UTC(2026,11,12,20);
const id='a'.repeat(64);
const publication={id,revision:2,publishedAt:now-86400000,service:'car',scope:'service',
  active:true,title:'Entrega en aeropuerto',aliases:['entregan en el aeropuerto'],answer:'Sí, ofrecemos entrega.'};
const marker={id,revision:2,publishedAt:publication.publishedAt,service:'car',match:'semantic',variant:-1};
const source={revision:2,status:'approved',type:'knowledge',service:'car',scope:'service',draft:publication.answer};
const conversation=(digit,base)=>[0,1,2].map((offset)=>({
  kind:'learning-event',at:now+base+offset,conversation:digit.repeat(64),topic:'delivery',
  direction:['bot','customer','human'][offset],...(offset===0?{knowledge:marker}:{}),
}));
const sufficient=['b','c','d'].flatMap((digit,index)=>conversation(digit,-6000+index*1000));

function mock(rows,{publicationAtWrite=publication,approval=source}={}){
  const dbPath='leadBotAudit/learning-memory-v1';
  const registry=dbPath+'/trainingConfig/published-v1';
  const proposalPrefix=dbPath+'/trainingProposals/';
  const data=new Map([[registry,{entries:[publication]}],[proposalPrefix+id,approval]]);
  const writes=[];
  const snapshot=(path,value=data.get(path))=>({exists:value!==undefined,data:()=>value});
  const ref=path=>({path,get:async()=>snapshot(path),collection:name=>collection(path+'/'+name)});
  const collection=path=>{
    const query={doc:key=>ref(path+'/'+key),where:()=>query,orderBy:()=>query,limit:()=>query,
      get:async()=>({docs:rows.map(row=>({data:()=>row}))})};
    return query;
  };
  let queue=Promise.resolve();
  return {writes,data,proposalPrefix,collection,runTransaction(callback){
    const run=queue.then(async()=>{
      const staged=[];
      const result=await callback({
        get:async r=>r.path===registry?snapshot(r.path,{entries:[publicationAtWrite]}):snapshot(r.path),
        set:(r,item)=>staged.push([r.path,item]),
      });
      for(const [path,item] of staged){data.set(path,item);writes.push(path);}
      return result;
    });
    queue=run.catch(()=>{});
    return run;
  }};
}

test('repeated messages in the same conversation-day do not inflate evidence',()=>{
  const rows=[...conversation('b',-8000),...conversation('b',-7000),...conversation('b',-6000)];
  const evaluation=evaluateKnowledge(rows,[publication],now);
  assert.equal(evaluation.items[0].uses,3);
  assert.equal(evaluation.items[0].semanticDays,1);
  assert.equal(evaluation.items[0].repeatedDays,1);
  assert.deepEqual(planOptimization(evaluation),[]);
});

test('triggers actionable QA drafts from distinct conversation-days without exposing identifiers',()=>{
  const evaluation=evaluateKnowledge(sufficient,[publication],now);
  const proposals=planOptimization(evaluation);
  assert.deepEqual(proposals.map(row=>row.source.key),['human','repeat','semantic']);
  for(const proposal of proposals){
    assert.equal(proposal.evidence.days,3);
    assert.equal(proposal.type,'qa');
    assert.doesNotMatch(JSON.stringify(proposal),/b{64}|c{64}|d{64}/);
  }
  const history=evaluateKnowledge(sufficient,[{...publication,revision:3}],now);
  assert.deepEqual(planOptimization(history),[]);
});

test('scheduled and manual generation are idempotent and preserve prior decisions',async()=>{
  const db=mock(sufficient);
  const [first,retry]=await Promise.all([syncOptimization(db,{now,pilot:true}),syncOptimization(db,{now,pilot:true})]);
  assert.equal(first.added,3);
  assert.equal(retry.existing,3);
  const target=db.writes[0];
  const initial=db.data.get(target);
  assert.equal(initial.status,'pending');assert.equal(initial.evidence.pilot,true);
  db.data.set(target,{...initial,status:'rejected',revision:2});
  await syncOptimization(db,{now:now+5000});
  assert.equal(db.data.get(target).status,'rejected');
  assert.equal(db.writes.length,3);
  assert.ok(db.writes.every(path=>path.startsWith(db.proposalPrefix)));
});

test('changes to publication or approval between analysis and write suppress drafts',async()=>{
  for(const config of [{publicationAtWrite:{...publication,active:false}},{approval:{...source,status:'pending'}},
    {publicationAtWrite:{...publication,publishedAt:now}},{approval:{...source,draft:'Respuesta editada'}}]){
    const db=mock(sufficient,config);
    const result=await syncOptimization(db,{now});
    assert.equal(result.stale,3);
    assert.deepEqual(db.writes,[]);
  }
});
