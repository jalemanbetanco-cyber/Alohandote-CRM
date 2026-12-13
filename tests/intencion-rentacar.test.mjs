import test from 'node:test';
import assert from 'node:assert/strict';
import {lifecycleDecision} from '../lib/lead-bot/lifecycle.mjs';
const now=Date.UTC(2026,11,13,1);
const state={mode:'human',stage:'human'};
const event={type:'text',text:'Me interesa un carro para el 13 al 15 de diciembre'};
const lookup={signals:[],uncertain:false};
test('una nueva consulta con intervalo explícito es comercial',()=>{
 assert.equal(lifecycleDecision(state,event,lookup,now,'car')?.route,'commercial');
 assert.equal(lifecycleDecision(state,{...event,text:'Me interesa un carro del 13 al 15 de diciembre'},lookup,now,'car')?.route,'commercial');
});
test('el interés genérico y una solicitud de descuento conservan revisión humana',()=>{
 for(const text of ['Me interesa un carro','Me interesa un carro del 13 al 15 de diciembre, ¿algún descuento?','Me interesa un carro del 13 al 15 de diciembre para cambiar mi reserva'])assert.equal(lifecycleDecision(state,{...event,text},lookup,now,'car')?.route,'support',text);
});
test('respeta una reserva activa y una incidencia urgente pendiente',()=>{
 assert.equal(lifecycleDecision(state,event,{signals:[{service:'car',state:'active'}],uncertain:false},now,'car')?.route,'support');
 assert.equal(lifecycleDecision({...state,supportContext:{at:now-10,status:'pending',reason:'urgent'}},event,lookup,now,'car')?.route,'support');
});

test('una cotización anterior no impide consultar fechas nuevas',()=>{
 const previous={...state,lifecycleHint:{at:now-60_000,kind:'quote'},supportContext:{at:now-100,status:'pending',reason:'context'}};
 assert.equal(lifecycleDecision(previous,event,lookup,now,'car')?.route,'commercial');
 assert.equal(lifecycleDecision(previous,event,{...lookup,uncertain:true},now,'car')?.route,'support');
});
