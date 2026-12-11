import test from 'node:test';
import assert from 'node:assert/strict';
import {lifecycleDecision} from '../lib/lead-bot/lifecycle.mjs';
const now=Date.UTC(2026,11,11,12),session={mode:'human',lastHumanAt:now-11*60000},lookup={signals:[],uncertain:false};
const route=(text,s=session,service='')=>lifecycleDecision(s,{text,type:'text',at:now},lookup,now,service);
for(const text of ['Encima de la cesta','Ella tiene hoy control sano','Creo a las 11:30','Ya por acá','Estoy llegando','Gracias']){
 test('silent: '+text,()=>{const r=route(text);assert.equal(r.route,'support');assert.equal(r.reply,'')});
}
test('explicit commercial request retains route',()=>assert.equal(route('Necesito un vehículo del 15 al 18 de diciembre',session,'car').route,'commercial'));
test('urgent and payment replies remain specific',()=>{assert.match(route('Tengo un accidente').reply,/urgente/);assert.match(route('Ya realicé la transferencia').reply,/pago/)});
test('existing bot intake is unaffected',()=>assert.equal(route('El 19 a las diez', {mode:'bot',serviceKey:'car',lifecycleCommercial:true}),null));
