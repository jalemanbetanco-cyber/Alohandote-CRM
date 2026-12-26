import test from 'node:test';
import assert from 'node:assert/strict';
import {stepSession} from '../src/modules/leadBot/flow.mjs';
import {DEFAULT_CONFIG as content} from '../src/modules/leadBot/config.mjs';
import {parseNaturalRequest as parse} from '../src/modules/leadBot/naturalDates.mjs';
const now=new Date('2026-12-24T15:21Z'),startDate='2026-12-28',endDate='2026-12-29';
function chat(returningClient=true,ai=null){
 let s;
 return text=>{const r=stepSession(s,{text,type:'text',returningClient,ai},{content,now,carAvailabilityMode:'auto'});s=r.session;return r};
}
const pickup={startDate,deliveryTime:'09:00'};
for(const returning of [true,false])for(const word of ['Am*','*am','a. m.','9am','9 de la mañana','PM*'])test('Chat completo '+returning+' '+word,()=>{
 const send=chat(returning);
 send('Amigo cómo estás?');
 const r=send('Para el lunes tendrá el carro disponible 🥺');assert.match(r.reply,/28\/12/);
 assert.equal(send('Lo necesito').reply,'');
 const start=send('Lunes 28 / 9am');assert.deepEqual(start.session.carPartial,pickup);
 const ret=send('Al siguiente día a las 9');assert.equal(ret.session.carPartial.endDate,endDate);
 assert.match(ret.reply,/29\/12/);assert.ok(!ret.availability);
 assert.equal(send('san').reply,'');
 const ok=send(word);assert.ok(ok.availability);const d=ok.session.data;
 assert.deepEqual([d.startDate,d.deliveryTime,d.endDate,d.returnTime],[startDate,'09:00',endDate,word==='PM*'?'21:00':'09:00']);
});
for(const t of ['al día siguiente a las 9am','al otro día a las nueve de la mañana','el siguiente día a la misma hora','24 horas después','lo devuelvo al día siguiente a las 9 am'])test(t,()=>{
 const r=parse(t,{now,previous:pickup});assert.deepEqual(r.data,{...pickup,endDate,returnTime:'09:00'});
});
for(const t of ['9am recibir 9am entega','9 de la mañana recibir 9 de la mañana entrega'])test(t,()=>{
 const r=parse(t,{now,previous:{...pickup,endDate}});assert.equal(r.data.returnTime,'09:00');assert.equal(r.data.deliveryTime,'09:00');
});
test('31 de diciembre',()=>assert.equal(parse('al día siguiente a la misma hora',{now,previous:{...pickup,startDate:'2026-12-31'}}).data.endDate,'2027-01-01'));
test('falta fecha de retiro',()=>assert.ok(parse('al día siguiente a las 9am',{now}).error));
test('el día siguiente conserva una hora indicada antes',()=>assert.equal(parse('al día siguiente',{now,previous:{...pickup,returnTime:'15:00'}}).data.returnTime,'15:00'));
test('alquiler legítimo del mismo día',()=>{
 const r=chat()('Carro retiro el 28/12 9am devolución el 28/12 6pm');assert.ok(r.availability);assert.equal(r.session.data.endDate,startDate);
});
function invalid(){
 const send=chat();const r=send('Carro retiro el 28/12 9am devolución el 28/12 9am');
 assert.ok(!r.availability);assert.match(r.reply,/29\/12/);return send;
}
test('confirmar día siguiente',()=>{const r=invalid()('Sí');assert.ok(r.availability);assert.equal(r.session.data.endDate,endDate)});
test('rechazar sugerencia',()=>{const r=invalid()('No');assert.ok(!r.availability);assert.deepEqual(r.session.carPartial,pickup)});
test('no repetir error',()=>assert.ok(invalid()('9am recibir 9am entega').handoff));
test('frustración pasa a asesor',()=>{const r=invalid()('Tengo rato explicándote');assert.ok(r.handoff);assert.match(r.reply,/asesor/);assert.match(r.summary,/28\/12/)});
test('corregir el intervalo anterior',()=>{const r=invalid()('Al siguiente día a las 9am');assert.ok(r.availability);assert.equal(r.session.data.endDate,endDate)});
test('la interpretación local prevalece',()=>{
 const send=chat(true,{certainty:'clear',intent:'provide_details',service:'car',endDate:startDate});
 const r=send('Carro retiro el 28/12 9am y lo devuelvo al día siguiente a la misma hora');assert.ok(r.availability);assert.equal(r.session.data.endDate,endDate);
});
