import test from 'node:test';import assert from 'node:assert/strict';
import {publishKnowledge,readDynamicAnswer} from '../lib/lead-bot/dynamicKnowledge.mjs';
const id='a'.repeat(64),other='b'.repeat(64),env={BOT_DYNAMIC_KNOWLEDGE_ENABLED:'true'},answer='Sí, nuestras tarifas para deliverys van desde 10$ a 20$ por traslado.';
const aliases=['¿Entregan los vehículos en el aeropuerto?','¿Pueden llevarme el carro al aeropuerto?','¿Cuánto cuesta el delivery al aeropuerto?'];
const p={id,revision:3,status:'approved',type:'knowledge',title:'Entrega aeropuerto',draft:answer,service:'car',scope:'service'};
function mock(){const rows=new Map([['trainingProposals/'+id,p],['vehicles/v1',{name:'Saipa Quick #1',ac:true,active:true}]]);
 const ref=(path)=>({id:path.split('/').at(-1),get:async()=>({exists:rows.has(path),data:()=>rows.get(path),id:path.split('/').at(-1)}),set:async v=>rows.set(path,v)});
 const col=name=>({doc:id=>ref(name+'/'+id),where:(k,op,val)=>({limit:()=>({get:async()=>({docs:[...rows].filter(([key,v])=>key.startsWith(name+'/')&&v[k]===val).map(([key])=>({id:key.split('/').at(-1),data:()=>rows.get(key)}))})})})});
 return {rows,collection:n=>n==='leadBotAudit'?{doc:()=>({collection:col})}:col(n),runTransaction:async f=>f({get:r=>r.get(),set:(r,v)=>r.set(v)})};
}
const body={id,revision:3,confirmed:true,aliases};
const farewell='¡Gracias por avisarnos! Que tengan un excelente regreso. 🙌';
const notices=['Ya dejamos las llaves','Ya nos retiramos','Ya salimos del apartamento','Ya salimos','Ya salimos, gracias por todo'];
test('publicación de declaraciones de salida en Alojamientos y coincidencia exacta con contexto',async()=>{
 const db=mock();
 db.rows.set('trainingProposals/'+id,{...p,service:'lodging',draft:farewell});
 await publishKnowledge(db,{...body,aliases:notices},'admin');
 const run=(text,session={},checkoutContext=true,explicitService='')=>readDynamicAnswer(db,{session,event:{type:'text',text},env,checkoutContext,explicitService});
 for(const text of notices)assert.equal((await run(text))?.reply,farewell);
 assert.equal((await run('¡Ya salimos del apartamento!'))?.checkout,true);
 assert.equal(await run('Ya salimos, pero no funciona el aire'),null);
 assert.equal(await run('Gracias por todo'),null);
 assert.equal(await run(notices[0],{},false),null);
 assert.equal(await run(notices[0],{},true,'car'),null);
 assert.equal(await run(notices[0],{humanPauseReason:'manual-lock'}),null);
 assert.equal(await run(notices[0],{supportContext:{reason:'urgent',status:'human-attending'}}),null);
});
test('evita publicar notificaciones para Renta Car, activos o preguntas operativas mixtas',async()=>{
 const db=mock();
 await assert.rejects(publishKnowledge(db,{...body,aliases:notices},'admin'),/alias/);
 db.rows.set('trainingProposals/'+id,{...p,service:'lodging',draft:farewell,scope:'asset'});
 await assert.rejects(publishKnowledge(db,{...body,aliases:notices},'admin'),/alias/);
 db.rows.set('trainingProposals/'+id,{...p,service:'lodging',draft:farewell});
 for(const alias of ['Gracias por todo','Ya salimos, ¿nos devuelven el depósito?','Ya dejamos las llaves, ¿podemos reservar mañana?','¿Ya salimos?'])await assert.rejects(publishKnowledge(db,{...body,aliases:[alias]},'admin'),/alias/,alias);
});
