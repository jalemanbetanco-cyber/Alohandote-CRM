import test from 'node:test';
import assert from 'node:assert/strict';
import {stepSession} from '../src/modules/leadBot/flow.mjs';
import {DEFAULT_CONFIG as content} from '../src/modules/leadBot/config.mjs';
import {parseLodgingDates as parse} from '../src/modules/leadBot/lodgingIntake.mjs';
const now=new Date('2026-12-24T01:00Z');
const today='2026-12-23',tomorrow='2026-12-24';
function chat(returningClient=false){
 let s;
 return text=>{const r=stepSession(s,{text,type:'text',returningClient},{content,now,availabilityMode:'auto'});s=r.session;return r};
}
for(const text of ['por la noche de hoy','esta noche','solo por hoy','un apartamento de hoy para mañana','desde hoy con salida mañana','hoy es la entrada y mañana en la mañana la salida','entro hoy y salgo mañana temprano','hoy pa mañana','hoy por una noche','hoy para manana'])test(text,()=>{
 const r=parse(text,{now});assert.equal(r.error,'');assert.deepEqual(r.data,{startDate:today,endDate:tomorrow});
});
for(const text of ['de mañana para el otro día','mañana para pasado mañana','mañana hasta el día siguiente'])test(text,()=>{
 assert.deepEqual(parse(text,{now}).data,{startDate:tomorrow,endDate:'2026-12-25'});
});
test('salida con tres menciones de mañana',()=>{
 const r=parse('Mañana en la mañana saldré solo es para descansar el viaje y seguir el día de mañana',{now,previous:{startDate:today}});
 assert.equal(r.error,'');assert.equal(r.data.endDate,tomorrow);
});
for(const returning of [false,true])test('primera conversación, cliente recurrente '+returning,()=>{
 const send=chat(returning);send('Buenas');
 for(const msg of ['Necesito un alojamiento por la noche de hoy','Mañana en la mañana saldré solo es para descansar el viaje y seguir el día de mañana','Hoy es la entrada y mañana en la mañana la salida']){
 const r=send(msg);assert.match(r.reply,/personas/i);assert.equal(r.session.data.passengers,undefined);assert.ok(!r.availability)}
 const r=send('Dos');assert.ok(r.availability);assert.equal(r.session.data.passengers,2);assert.equal(r.session.data.endDate,tomorrow);
});
for(const [answer,start] of [['mañana',tomorrow],['hoy',today],['la segunda',tomorrow],['23/12',today]])test('segunda conversación, elige '+answer,()=>{
 const send=chat();send('Tienen un apto de una sola habitación');
 const a=send('Hoy para mañana');assert.equal(a.session.data.passengers,undefined);assert.equal(a.session.data.answers.roomRequest.value,'Una habitación');
 const b=send('Y puede ser de mañana para el otro día');assert.match(b.reply,/25\/12/);assert.ok(!b.availability);
 const c=send('Dos');assert.equal(c.session.data.passengers,2);assert.ok(!c.availability);
 const d=send(answer);assert.ok(d.availability);assert.equal(d.session.data.startDate,start);assert.equal(d.session.data.passengers,2);assert.ok(!d.session.pendingNights);
});
test('cambio inequívoco',()=>{const send=chat();send('Un apartamento de hoy para mañana');send('Mejor de mañana para el otro día');const r=send('dos');assert.ok(r.availability);assert.equal(r.session.data.startDate,tomorrow)});
test('mensaje completo',()=>{const r=chat()('Un apartamento para esta noche somos dos');assert.ok(r.availability);assert.equal(r.session.data.passengers,2)});
test('Caracas en fin de año',()=>assert.equal(parse('esta noche',{now:new Date('2027-01-01T03:50Z')}).data.endDate,'2027-01-01'));
test('dos noches',()=>assert.equal(parse('desde hoy por dos noches',{now}).data.endDate,'2026-12-25'));
for(const t of ['hoy','hoy o mañana'])test('pedir aclaración '+t,()=>assert.ok(parse(t,{now}).error));
for(const suffix of ['dos','2'])test('para '+suffix,()=>{const r=chat()('Un apartamento de hoy para mañana para '+suffix);assert.ok(r.availability);assert.equal(r.session.data.passengers,2)});
test('fecha y personas juntas al elegir',()=>{const send=chat();send('Un apto de hoy para mañana');send('Y puede ser de mañana para el otro día');const r=send('mañana para dos');assert.ok(r.availability);assert.equal(r.session.data.startDate,tomorrow);assert.equal(r.session.data.passengers,2)});
