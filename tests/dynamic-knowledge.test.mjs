import test from 'node:test';import assert from 'node:assert/strict';
import {publishKnowledge,disableKnowledge,readDynamicAnswer,readPublished} from '../lib/lead-bot/dynamicKnowledge.mjs';
const id='a'.repeat(64),other='b'.repeat(64),env={BOT_DYNAMIC_KNOWLEDGE_ENABLED:'true'},answer='Sí, nuestras tarifas para deliverys van desde 10$ a 20$ por traslado.';
const aliases=['¿Entregan los vehículos en el aeropuerto?','¿Pueden llevarme el carro al aeropuerto?','¿Cuánto cuesta el delivery al aeropuerto?'];
const p={id,revision:3,status:'approved',type:'knowledge',title:'Entrega aeropuerto',draft:answer,service:'car',scope:'service'};
function mock(){const rows=new Map([['trainingProposals/'+id,p],['vehicles/v1',{name:'Saipa Quick #1',ac:true,active:true}]]);
 const ref=(path)=>({id:path.split('/').at(-1),get:async()=>({exists:rows.has(path),data:()=>rows.get(path),id:path.split('/').at(-1)}),set:async v=>rows.set(path,v)});
 const col=name=>({doc:id=>ref(name+'/'+id),where:(k,op,val)=>({limit:()=>({get:async()=>({docs:[...rows].filter(([key,v])=>key.startsWith(name+'/')&&v[k]===val).map(([key])=>({id:key.split('/').at(-1),data:()=>rows.get(key)}))})})})});
 return {rows,collection:n=>n==='leadBotAudit'?{doc:()=>({collection:col})}:col(n),runTransaction:async f=>f({get:r=>r.get(),set:(r,v)=>r.set(v)})};
}
const body={id,revision:3,confirmed:true,aliases};
const ask=(db,text,session={},explicitService='',e=env)=>readDynamicAnswer(db,{session,event:{type:'text',text,phone:'56912345678',at:Date.now()},explicitService,env:e});
test('explicit publication recognizes accent/punctuation variants and preserves exact answer',async()=>{const db=mock();assert.equal(await ask(db,aliases[0]),null);await publishKnowledge(db,body,'admin');for(const text of aliases){assert.equal((await ask(db,text)).reply,answer);}assert.equal((await ask(db,'Entregan los vehiculos en el aeropuerto')).reply,answer);});
test('disabled flag, human ownership, service mismatch, and mixed request never use learned answer',async()=>{const db=mock();await publishKnowledge(db,body,'admin');assert.equal((await ask(db,aliases[0],{mode:'human'})).reply,answer);assert.equal(await ask(db,aliases[0],{mode:'human',humanPauseReason:'manual-lock'}),null);assert.equal(await ask(db,aliases[0],{mode:'human',lastHumanAt:Date.now()-60000}),null);assert.equal((await ask(db,aliases[0],{mode:'human',lastHumanAt:Date.now()-360000})).reply,answer);assert.equal(await ask(db,aliases[0],{mode:'human',lastError:'uncertain'}),null);assert.equal((await ask(db,aliases[2],{serviceKey:'lodging'})).reply,answer);assert.equal(await ask(db,aliases[0],{},'lodging'),null);assert.equal(await ask(db,aliases[0],{},'',{}),null);assert.equal(await ask(db,aliases[0]+' Necesito reservar del 15 al 18 de diciembre'),null);});
test('rejects unapproved, QA, stale revision, sensitive and booking aliases',async()=>{const db=mock();for(const text of ['¿Hay disponibilidad para hoy?','¿Puedo reservar el carro?','¿Cuánto cuesta el alquiler?','¿Pueden llevarme al aeropuerto el 15/12?','¿Cuál es la cuenta bancaria?'])await assert.rejects(publishKnowledge(db,{...body,aliases:[text]},'admin'),/alias/);await assert.rejects(publishKnowledge(db,{...body,revision:2},'admin'),/source/);db.rows.set('trainingProposals/'+id,{...p,type:'qa'});await assert.rejects(publishKnowledge(db,body,'admin'),/source/);});
test('conflicting alias fails closed; disable preserves history',async()=>{const db=mock();await publishKnowledge(db,body,'admin');db.rows.set('trainingProposals/'+other,{...p,id:other});await assert.rejects(publishKnowledge(db,{...body,id:other},'admin'),/conflict/);await disableKnowledge(db,{id},'admin');assert.equal(await ask(db,aliases[0]),null);assert.equal((await readPublished(db)).entries[0].history.length,2);});
test('reopened source invalidates publication automatically',async()=>{const db=mock();await publishKnowledge(db,body,'admin');db.rows.set('trainingProposals/'+id,{...p,status:'pending',revision:4});assert.equal(await ask(db,aliases[0]),null);});
test('asset exact ID and name required; changed inventory fact blocks stale answer',async()=>{const db=mock();db.rows.set('trainingProposals/'+id,{...p,scope:'asset',asset:'v1',draft:'Sí, tiene aire acondicionado.'});await assert.rejects(publishKnowledge(db,{...body,aliases:['¿Tiene aire acondicionado?']},'admin'),/asset-alias/);await publishKnowledge(db,{...body,aliases:['¿Tiene aire acondicionado el Saipa Quick #1?']},'admin');assert.equal((await ask(db,'¿Tiene aire acondicionado el Saipa Quick #1?')).reply,'Sí, tiene aire acondicionado.');db.rows.set('vehicles/v1',{name:'Saipa Quick #1',ac:false,active:true});assert.equal(await ask(db,'¿Tiene aire acondicionado el Saipa Quick #1?'),null);});
test('lookup failure never prevents regular bot flow',async()=>assert.equal(await ask({collection(){throw Error('db')}},aliases[0]),null));
const sem={...env,BOT_SEMANTIC_KNOWLEDGE_ENABLED:'true',BOT_LEARNING_TEST_PHONES:'56912345678'};
test('semantic equivalent uses the approved response and does not attribute a manual alias',async()=>{
 const db=mock();await publishKnowledge(db,body,'admin');
 for(const q of ['¿Me pueden dejar el auto cuando aterrice?','¿Qué cobran por llevarme el vehículo al terminal aéreo?','¿Hacen entregas de vehículos en el aeropuerto?','¿Podrían entregarme un coche en el aeropuerto?']){
  const a=await ask(db,q,{},'',sem);assert.equal(a?.reply,answer,q);assert.equal(a.knowledgeRef.match,'semantic');assert.equal(a.knowledgeRef.variant,-1);
 }
 assert.equal((await ask(db,aliases[0],{},'',sem)).knowledgeRef.variant,0);
 assert.equal(await ask(db,'¿Me pueden dejar el auto cuando aterrice?',{},'',env),null);
 assert.equal(await ask(db,'¿Me pueden dejar el auto cuando aterrice?',{},'',{...sem,BOT_LEARNING_TEST_PHONES:''}),null);
 assert.equal(await ask(db,'¿Me pueden dejar el auto cuando aterrice?',{},'',{...sem,BOT_LEARNING_TEST_PHONES:'12345'}),null);
});
test('semantic exclusions: dates, mixed requests, transport of people, direction, negation, assets and unsupported qualifiers',async()=>{
 const db=mock();await publishKnowledge(db,body,'admin');
 for(const q of ['¿Me llevan al aeropuerto?','¿Pueden llevarme el carro al aeropuerto mañana?','¿Pueden llevarme el carro al aeropuerto y reservarlo?','¿Cuánto cuesta llevar el carro del aeropuerto a Lechería?','¿Pueden recoger el auto en el aeropuerto?','¿Pueden devolver el auto en el aeropuerto?','¿Ofrecen recepción del carro en el aeropuerto?','¿No pueden dejar el carro en el aeropuerto?','¿Pueden dejar mi carro en el aeropuerto?','¿Pueden dejar el carro en el aeropuerto gratis?','¿Pueden llevarme el carro al aeropuerto? ¿Aceptan Zelle?','¿Me pueden dejar el auto cuando aterrice a las 10?','¿Pueden dejar el auto Saipa en el aeropuerto?','¿Ofrecen entregas en el aeropuerto?','¿Pueden llevarme el carro al aeropuerto de Maiquetía?'])assert.equal(await ask(db,q,{},'',sem),null,q);
 assert.equal(await ask(db,'¿Me pueden dejar el auto cuando aterrice?',{humanPauseReason:'manual-lock'},'',sem),null);
 assert.equal(await ask(db,'¿Me pueden dejar el auto cuando aterrice?',{lastHumanAt:Date.now()-1000},'',sem),null);
 assert.equal(await ask(db,'¿Me pueden dejar el auto cuando aterrice?',{},'lodging',sem),null);
 assert.equal(await ask(db,'¿Me pueden dejar el auto cuando aterrice?',{lastError:'uncertain'},'',sem),null);
});
test('semantic conflict, stale source, and disabled publications fail closed; exact takes priority',async()=>{
 const db=mock();await publishKnowledge(db,body,'admin');
 db.rows.set('trainingProposals/'+other,{...p,id:other,draft:'Sí, entregamos.'});
 await publishKnowledge(db,{...body,id:other,aliases:['¿Podrían entregar el auto en el aeropuerto?'].map(x=>x.replace('Podrían','Pueden'))},'admin');
 assert.equal(await ask(db,'¿Me pueden dejar el auto cuando aterrice?',{},'',sem),null);
 assert.equal((await ask(db,aliases[0],{},'',sem)).reply,answer);
 await disableKnowledge(db,{id:other},'admin');
 assert.equal((await ask(db,'¿Me pueden dejar el auto cuando aterrice?',{},'',sem)).reply,answer);
 db.rows.set('trainingProposals/'+id,{...p,status:'pending'});assert.equal(await ask(db,'¿Me pueden dejar el auto cuando aterrice?',{},'',sem),null);
});
test('service-level single amenity follows approved meaning only, not an asset or multi-feature claim',async()=>{
 const db=mock();db.rows.set('trainingProposals/'+id,{...p,service:'lodging',draft:'Sí, tiene wifi.'});
 await publishKnowledge(db,{...body,aliases:['¿Tiene el apartamento wifi?']},'admin');
 assert.equal((await ask(db,'¿El apartamento dispone de wifi?',{},'',sem)).reply,'Sí, tiene wifi.');
 assert.equal(await ask(db,'¿El apartamento dispone de internet?',{},'',sem),null);
 assert.equal(await ask(db,'¿El apartamento dispone de internet y agua caliente?',{},'',sem),null);
 assert.equal(await ask(db,'¿El apartamento dispone de internet de alta velocidad?',{},'',sem),null);
 assert.equal(await ask(db,'¿El apartamento dispone de agua caliente?',{},'',sem),null);
});
