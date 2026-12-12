import test from 'node:test';
import assert from 'node:assert/strict';
import {lodgingRows} from '../src/modules/leadBot/availabilityCore.mjs';

const units=['A','B','C','D'].map(id=>({id,name:'Arabella '+id,residence:'Arabella',maxCapacity:4,nightlyRate:50}));
const query={people:3,nights:1,startDate:'2026-12-12',endDate:'2026-12-13'};
const reservation={accommodationId:'A',accommodationName:'Arabella A',note:'Reserva en Arabella A',startDate:query.startDate,endDate:query.endDate,status:'reserved'};
const available=(records)=>lodgingRows(units,records,query).filter(row=>row.available).map(row=>row.id);
test('conserva tres opciones en la residencia de un apartamento ocupado',()=>assert.deepEqual(available([reservation]),['B','C','D']));
test('dos identificadores reconocidos mantienen ambos bloqueos',()=>assert.deepEqual(available([{...reservation,lodgingId:'B'}]),['C','D']));
test('reserva heredada con ID antiguo conserva el bloqueo por nombre',()=>assert.ok(!available([{...reservation,accommodationId:'antiguo'}]).includes('A')));
test('bloqueo sin propiedad identificable conserva revisión conservadora',()=>assert.deepEqual(available([{...reservation,accommodationId:'antiguo',accommodationName:'',note:''}]),[]));
test('una salida permite una entrada el mismo día',()=>assert.deepEqual(available([{...reservation,startDate:'2026-12-11',endDate:query.startDate}]),['A','B','C','D']));
