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
test('publica ejemplos de sugerencia y antepone la respuesta aprobada en contexto de alojamiento',async()=>{
 const db=mock();
 const draft='Gracias por compartir sus sugerencias🙏 Las revisaremos de inmediato para atender los puntos que nos señala y seguir mejorando nuestro servicio.';
 const aliases=['Una sugerencia','Como sugerencia','Es solo una sugerencia','Tengo una sugerencia','Les dejo una sugerencia','Quiero dejar una sugerencia'];
 db.rows.set('trainingProposals/'+id,{...p,service:'lodging',draft});
 await publishKnowledge(db,{...body,aliases},'admin');
 const read=(text,checkoutContext=true)=>readDynamicAnswer(db,{session:{},checkoutContext,env,event:{type:'text',text}});
 const complaint='Una sugerencia: la nevera, el microondas y la campana estaban sucios.';
 assert.equal((await read(complaint))?.reply,draft);
 assert.equal(await read(complaint,false),null);
 assert.equal(await read('¿Tiene microondas?'),null);
 assert.equal(await read('Una sugerencia: hay un incendio'),null);
 assert.equal(await read('Una sugerencia: solicito un reembolso'),null);
 assert.equal(await read('Una sugerencia: quiero reservar otra vez'),null);
 assert.equal(await read('Una sugerencia: la nevera tenía un comprobante'),null);
});
