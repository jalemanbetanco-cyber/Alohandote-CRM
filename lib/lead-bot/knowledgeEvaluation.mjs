// Bounded, read-only evaluation. No text, contact identifiers, external AI or writes.
import {cleanKnowledgeRef} from './learningMemory.mjs';
const DAY=86400000,LIMIT=1000,WINDOW=30*60000;
const topicSet=new Set(['dates','availability','pricing','delivery','equipment','conditions','support']);
const key=k=>k.id+':'+k.revision+':'+k.publishedAt;
export function evaluateKnowledge(rows,entries,now=Date.now(),truncated=false){
 const from=now-7*DAY,groups=new Map(),versions=new Map(),topics=new Map();
 const valid=rows.filter(r=>r?.kind==='learning-event'&&Number.isFinite(r.at)&&r.at>=from&&r.at<=now&&['customer','bot','human'].includes(r.direction));
 const titles=new Map(entries.map(e=>[e.id,e.title]));
 for(const e of entries){
  if(!e.active||!Array.isArray(e.aliases)||!e.aliases.length||e.aliases.length>12||!cleanKnowledgeRef({...e,variant:0}))continue;
  versions.set(key(e),{id:e.id,revision:e.revision,publishedAt:e.publishedAt,title:e.title,service:e.service,current:true,uses:0,exact:0,semantic:0,repeated:0,humanAfter:0,observed:0,variants:e.aliases.map((question,i)=>({index:i,question,uses:0}))});
 }
 for(const r of valid){
  if(!/^[a-f0-9]{64}$/.test(r.conversation||''))continue;
  const list=groups.get(r.conversation)||[];list.push(r);groups.set(r.conversation,list);
 }
 let uses=0,exact=0,semantic=0;
 for(const list of groups.values()){
  list.sort((a,b)=>a.at-b.at);
  const dailySignals=new Map();
  for(let i=0;i<list.length;i++){
   const r=list[i],k=r.direction==='bot'?cleanKnowledgeRef(r.knowledge):null;
   if(k){
    const id=key(k),v=versions.get(id)||{id:k.id,revision:k.revision,publishedAt:k.publishedAt,title:titles.get(k.id)||'Conocimiento histórico',service:k.service,current:false,uses:0,exact:0,semantic:0,repeated:0,humanAfter:0,observed:0,variants:[]};
    const signals=dailySignals.get(id)||new Set();
    dailySignals.set(id,signals);
    v.uses++;uses++;
    if(k.match==='semantic'){v.semantic++;semantic++;signals.add('semanticDays');}
    else{v.exact++;exact++;const variant=v.variants.find(a=>a.index===k.variant);if(variant)variant.uses++;}
    // Attribute only until the next different customer topic or next learned response.
    // Same-day pseudonyms cannot follow across midnight; absence is not success.
    let repeated=false,human=false,observed=false;
    for(let j=i+1;j<list.length;j++){
     const next=list[j];if(next.at<=r.at)continue;if(next.at-r.at>WINDOW)break;
     if(next.direction==='bot'&&cleanKnowledgeRef(next.knowledge))break;
     if(next.direction==='customer'){if(!topicSet.has(r.topic)||next.topic!==r.topic)break;repeated=true;observed=true;}
     if(next.direction==='human'){human=true;observed=true;}
    }
    if(observed)v.observed++;
    if(repeated){v.repeated++;signals.add('repeatedDays');}
    if(human){v.humanAfter++;signals.add('humanDays');}
    versions.set(id,v);
   }
   if(r.direction==='customer'&&topicSet.has(r.topic)){
    const t=topics.get(r.topic)||{topic:r.topic,questions:0,repeated:0};
    t.questions++;
    const prev=list.slice(0,i).reverse().find(x=>x.direction==='customer');
    if(prev&&prev.at<r.at&&r.at-prev.at<=WINDOW&&prev.topic===r.topic)t.repeated++;
    topics.set(r.topic,t);
   }
  }
  for(const [id,signals] of dailySignals){
   const version=versions.get(id);
   version.useDays=(version.useDays||0)+1;
   for(const signal of signals)version[signal]=(version[signal]||0)+1;
  }
 }
 return {from,to:now,sampleSize:valid.length,limit:LIMIT,truncated,uses,exact,semantic,conversationDays:groups.size,items:[...versions.values()].sort((a,b)=>Number(b.current)-Number(a.current)||b.uses-a.uses),topics:[...topics.values()].sort((a,b)=>b.repeated-a.repeated||b.questions-a.questions)};
}
export async function readKnowledgeEvaluation(db,published,now=Date.now()){
 const col=db.collection('leadBotAudit').doc('learning-memory-v1').collection('learningEvents');
 const snap=await col.where('at','>=',now-7*DAY).where('at','<=',now).orderBy('at','desc').limit(LIMIT+1).get();
 return evaluateKnowledge(snap.docs.slice(0,LIMIT).map(d=>d.data()),published?.entries||[],now,snap.docs.length>LIMIT);
}
