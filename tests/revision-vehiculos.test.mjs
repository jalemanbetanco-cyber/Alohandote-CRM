import test from 'node:test';
import assert from 'node:assert/strict';
import {carRequest,carRows} from '../src/modules/leadBot/carAvailabilityCore.mjs';
import {explainCars} from '../lib/lead-bot/carSearchReview.mjs';
const assets=['Saipa #2','Saipa #6','Dongfeng S30','Dongfeng A60'].map((name,i)=>({id:String(i),name,dailyRentalRate:i===0?50:i===3?70:60,washVacuumFee:10,transmission:i?'automatic':'manual'}));
const q=carRequest({startDate:'2026-12-15',endDate:'2026-12-16',deliveryTime:'18:00',returnTime:'19:00'},new Date('2026-12-15T12:00Z'));
const earlier={...q,returnTime:'18:00'};
const busy=assets.slice(2).map(a=>({vehicleId:a.id,startDate:q.endDate,endDate:q.endDate,deliveryTime:'18:30',returnTime:'21:00'}));
const free=(query,records=[])=>carRows(assets,records,[],query).filter(a=>a.available);
const check=(query=q,records=[],extra={})=>explainCars({assets,records,transfers:[],query,settings:{approved:assets,maxOptions:6},items:assets.slice(0,2),excluded:[],eligible:free(query,records),...extra});
test('24 h',()=>assert.equal(durationLabel(earlier,1),'1 día'));
test('25 h conserva tarifa',()=>assert.equal(durationLabel(q,q.days),'25 h · Tarifa de 1 día'));
test('sin conflictos siguen los cuatro a las 19',()=>assert.deepEqual(free(q).map(a=>a.totalPrice),[60,70,70,80]));
test('cruce 18:30 afecta solo a las 19',()=>{assert.equal(free(earlier,busy).length,4);assert.equal(free(q,busy).length,2);assert.match(check(q,busy)[0].reason,/Sin cruce al devolver a las 18:00/)});
test('inicio exacto de otra reserva',()=>assert.equal(free(q,busy.map(r=>({...r,deliveryTime:'19:00'}))).length,4));
test('modelo Saipa',()=>{const m={...q,modelPreference:'saipa'};assert.equal(free(m).length,2);assert.match(check(m)[0].reason,/modelo/)});
test('límite',()=>assert.match(check(q,[],{settings:{approved:assets,maxOptions:2}})[0].reason,/Límite/));
test('autorización',()=>assert.match(check(q,[],{settings:{approved:[],maxOptions:2}})[0].reason,/autorización/));
test('no expone cliente',()=>assert.ok(!JSON.stringify(check(q,busy.map(r=>({...r,customer:'privado'})))).includes('privado')));
test('conserva razón de tarifa',()=>assert.equal(check(q,[],{excluded:[{id:'2',reason:'Tarifa cambió'}]})[0].reason,'Tarifa cambió'));

import {readFileSync} from 'node:fs';
import {modelPreference} from '../src/modules/leadBot/commercialPreferences.mjs';
function durationLabel(...args){
 const source=readFileSync(new URL('../lib/lead-bot/engine.mjs',import.meta.url),'utf8');
 const fn=source.slice(source.indexOf('function durationLabel('),source.indexOf('function formatCarCatalog('));
 return Function(fn+';return durationLabel')()(...args);
}
test('todos los modelos elimina filtro previo',()=>assert.equal(modelPreference('Muéstrame todos los vehículos disponibles','saipa'),''));
test('todos los Saipa mantiene modelo',()=>assert.equal(modelPreference('todos los Saipa','saipa'),'saipa'));
test('respuesta de hora conserva modelo',()=>assert.equal(modelPreference('7 pm','saipa'),'saipa'));
