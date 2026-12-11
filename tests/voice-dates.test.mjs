import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNaturalRequest,canonicalCarReturn} from '../src/modules/leadBot/naturalDates.mjs';
import {stepSession,freshSession} from '../src/modules/leadBot/flow.mjs';
import {DEFAULT_CONFIG} from '../src/modules/leadBot/config.mjs';
const now=new Date('2026-12-11T01:00:00Z'),previous={startDate:'2026-12-16',deliveryTime:'10:00',returnTime:'10:00'};
const session={mode:'bot',stage:'car_quote',serviceKey:'car',carPartial:previous};
const opts={content:DEFAULT_CONFIG,now,carAvailabilityMode:'auto',availabilityMode:'auto'};
for(const text of ['19','Diecinueve.','El día diecinueve de diciembre','Lo devolvería el diecinueve','La devolución sería diecinueve','19 de diciembre','19/12/2026','El sábado']){
 test('partial return: '+text,()=>{assert.equal(canonicalCarReturn({type:'text',text},session,+now),'Devolución 2026-12-19');assert.deepEqual(parseNaturalRequest(text,{now,previous}).data,{...previous,endDate:'2026-12-19'});});
}
test('no bare numbers treated as dates outside sole missing field',()=>{for(const text of ['19 personas','a las 19','no necesito 19','15','32','19 euros','¿19?'])assert.equal(canonicalCarReturn({type:'text',text},session,+now),'');assert.equal(canonicalCarReturn({type:'text',text:'19'}, {...session,stage:'options_sent'},+now),'');assert.equal(canonicalCarReturn({type:'text',text:'19'}, {...session,carPartial:{startDate:previous.startDate}},+now),'');});
test('voice range through actual commercial flow',()=>{let n=stepSession(freshSession(),{type:'text',text:'Necesito alquilar un carro automático del dieciséis al diecinueve de diciembre'},opts);assert.equal(n.session.carPartial.endDate,'2026-12-19');n=stepSession(n.session,{type:'text',text:'10 am y 10 am'},opts);assert.equal(n.availability,true);assert.equal(n.session.data.endDate,'2026-12-19');});
test('incremental missing return through actual commercial flow',()=>{let n=stepSession(freshSession(),{type:'text',text:'Necesito un vehículo el dieciséis de diciembre'},opts);n=stepSession(n.session,{type:'text',text:'10 am y 10 am'},opts);assert.match(n.reply,/fecha de devolución/);assert.deepEqual(n.session.carPartial,previous);const canonical=canonicalCarReturn({text:'Diecinueve.'},n.session,+now);assert.equal(canonical,'Devolución 2026-12-19');n=stepSession(n.session,{type:'text',text:canonical},opts);assert.equal(n.availability,true);assert.equal(n.session.data.startDate,previous.startDate);assert.equal(n.session.data.endDate,'2026-12-19');assert.equal(n.session.data.returnTime,'10:00');});
test('midday and midnight parsing retains prior behavior',()=>{const q=parseNaturalRequest('del 16 de diciembre a las 12 del mediodía al 19 de diciembre a las 12 de la medianoche',{now});assert.equal(q.data.deliveryTime,'12:00');assert.equal(q.data.returnTime,'00:00');});
