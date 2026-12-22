import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNaturalRequest} from '../src/modules/leadBot/naturalDates.mjs';
import {freshSession,stepSession} from '../src/modules/leadBot/flow.mjs';
import {DEFAULT_CONFIG as content} from '../src/modules/leadBot/config.mjs';
import {carRequest} from '../src/modules/leadBot/carAvailabilityCore.mjs';
const now=new Date('2026-12-16T17:57:00Z');
const parse=(text,opts={})=>parseNaturalRequest(text,{now,...opts}).data;
const send=(s,text,ai)=>stepSession(s,{type:'text',text,ai},{content,now,carAvailabilityMode:'auto'});
const begin=()=>send(freshSession(),'Quiero alquilar un carro').session;
const message=h=>'El saipa automático sería desde el 2 de enero 9am hasta el 7 de enero '+h;
function verify(r,h){
 assert.ok(r.availability,JSON.stringify(r.messages));
 const d=r.session.data;
 assert.deepEqual([d.startDate,d.endDate,d.deliveryTime,d.returnTime,d.modelPreference,d.transmissionPreference,d.days],['2027-01-02','2027-01-07','09:00',h,'saipa','automatic',5]);
}
for(const [h,time] of [['1 pm','13:00'],['9am','09:00']])test('WhatsApp '+h,()=>verify(send(begin(),message(h)),time));
test('reintento con fechas erróneas anteriores',()=>verify(send({...begin(),carPartial:{startDate:'2026-01-02',endDate:'2026-01-07',deliveryTime:'09:00',returnTime:'13:00'}},message('9am')),'09:00'));
test('IA con año pasado',()=>verify(send(begin(),message('1 pm'),{intent:'provide_details',service:'car',startDate:'2026-01-02',endDate:'2026-01-07'}),'13:00'));
for(const text of ['del 2 al 7 de enero','02/01 al 07/01','del 2 al 7/01','2 de enero al 7 de enero de 2027'])test(text,()=>{const d=parse(text);assert.deepEqual([d.startDate,d.endDate],['2027-01-02','2027-01-07'])});
test('cruce diciembre enero',()=>{const d=parse('30 de diciembre al 3 de enero');assert.deepEqual([d.startDate,d.endDate],['2026-12-30','2027-01-03'])});
test('mensajes separados',()=>assert.equal(parse('hasta el 7 de enero',{previous:parse('desde el 2 de enero')}).endDate,'2027-01-07'));
test('año explícito pasado conserva rechazo',()=>assert.throws(()=>carRequest(parse('02/01/2026 9am al 07/01/2026 1pm'),now),/pasado/));
test('mismo mes pasado',()=>assert.equal(parse('2 de diciembre').startDate,'2026-12-02'));
test('fecha inválida',()=>assert.ok(parseNaturalRequest('31 de febrero',{now}).error));
test('hoy en Venezuela',()=>assert.equal(parse('hoy',{now:new Date('2027-01-01T02:00Z')}).startDate,'2026-12-31'));
test('año explícito futuro',()=>assert.equal(parse('2 de enero de 2028').startDate,'2028-01-02'));
test('alojamiento',()=>assert.equal(parse('2 de enero',{service:'lodging'}).startDate,'2027-01-02'));
