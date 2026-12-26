import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLodgingDates as parse} from '../src/modules/leadBot/lodgingIntake.mjs';
import {stepSession} from '../src/modules/leadBot/flow.mjs';
import {DEFAULT_CONFIG as content} from '../src/modules/leadBot/config.mjs';
const now=new Date('2026-12-25T20:00Z'),startDate='2026-12-30',endDate='2027-01-02',range={startDate,endDate};
const ask='Estoy interesada en rentar del 30 al 2 de enero';
function chat(returningClient=false){
 let s;
 return (text,ai=null,stamp=now)=>{const r=stepSession(s,{type:'text',text,returningClient,ai},{content,now:stamp,availabilityMode:'auto',carAvailabilityMode:'auto'});s=JSON.parse(JSON.stringify(r.session));return r};
}
function people(){const send=chat();send(ask);send('2');return send}
for(const t of [ask,'Del 30 al 2','Del 30 al 2 de enero de 2027','Del 30/12/26 al 2/01/27','del 30 de diciembre al 2 de enero'])test(t,()=>assert.deepEqual(parse(t,{now}).data,range));
for(const t of ['El 2','2','El 2 /01/27','salida el 02/01/2027'])test(t,()=>assert.deepEqual(parse(t,{now,previous:{startDate}}).data,range));
for(const t of ['del 30 al 30','del 31 al 2 de marzo','del 30 al 2 de enero de 2026','del 15 al 12'])test('no inventar '+t,()=>assert.ok(parse(t,{now}).error));
for(const returning of [false,true])test('grabación completa, recurrente '+returning,()=>{
 const send=chat(returning);send('Buenas tardes');const prompt=send(ask);
 assert.match(prompt.reply,/02\/01\/2027/);
 const choice=send('2');assert.match(choice.reply,/3 noches/);assert.equal(choice.session.data.passengers,undefined);
 for(const t of ['Del 30 al 2','El 2','No entiendo su pregunta','El 2 /01/27','Del 30/12/26 al 2/01/27','4 y un bebe de 1 1/2','Ni entiendo, la fecha de entrada es el 30 de diciembre']){
 const r=send(t);assert.ok(!r.availability);assert.doesNotMatch(r.reply,/ya pasó|posterior|reconocer|más de dos/);assert.equal(r.session.data.startDate,startDate);assert.equal(r.session.data.endDate,endDate)}
 const r=send('4');assert.ok(r.availability);assert.equal(r.session.data.passengers,4);assert.match(r.summary,/bebe/);
});
for(const t of ['4 y un bebé de 1 1/2','4 y un bebé de 1½','somos cuatro y un bebé de 18 meses','4 y un bebé de 1 año y medio','4 y un bebé de 1,5 años'])test(t,()=>{
 const send=people();const r=send(t,{intent:'provide_details',service:'lodging',certainty:'clear',guests:1,startDate:'2026-02-01'});assert.match(r.reply,/4 .*5/);assert.ok(!r.availability);const ok=send('5');assert.equal(ok.session.data.passengers,5);assert.equal(ok.session.data.startDate,startDate);assert.ok(ok.availability);
});
for(const [t,count] of [['4 adultos y un bebé de 1 1/2',5],['4 incluyendo un bebé',4],['2 adultos y 2 niños',4],['4 + 1 bebé',5]])test(t,()=>{const r=people()(t);assert.ok(r.availability);assert.equal(r.session.data.passengers,count)});
test('no confundir opción 1 con huésped',()=>{const s=chat();s(ask);const r=s('1');assert.equal(r.session.serviceKey,'car');assert.equal(r.session.carPartial.startDate,startDate);assert.equal(r.session.carPartial.endDate,endDate);assert.ok(!r.availability)});
test('caducidad del menú',()=>{const s=chat();s(ask);const r=s('2',null,new Date(+now+1800001));assert.equal(r.session.data.startDate,undefined)});
test('alojamiento explícito',()=>{const r=chat()('Busco apartamento del 30 al 2 de enero');assert.equal(r.session.data.startDate,startDate);assert.match(r.reply,/personas/)});
test('corregir fecha de salida',()=>{const r=people()('salida el 3');assert.equal(r.session.data.endDate,'2027-01-03')});
test('cambio de mes',()=>assert.deepEqual(parse('del 28 al 3',{now:new Date('2027-02-26T19:00Z')}).data,{startDate:'2027-02-28',endDate:'2027-03-03'}));
test('no adivinar con sí',()=>{const send=people();send('4 y un bebe');assert.ok(!send('sí').availability);assert.equal(send('aparte').session.data.passengers,5)});
test('no alterar modo humano',()=>{const r=stepSession({mode:'human',data:{}},{type:'text',text:ask},{now,content});assert.equal(r.reply,'')});
