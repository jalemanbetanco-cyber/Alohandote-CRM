import test from 'node:test';
import assert from 'node:assert/strict';
import {guestAdvisorIntent,lifecycleDecision} from '../lib/lead-bot/lifecycle.mjs';

const now=Date.parse('2026-12-12T22:09Z');
const session={mode:'human',guestContext:{source:'guide-self-reported',property:'Girasol Suites',endDate:'2026-12-12'}};
const event={type:'text',text:'Necesito un alojamiento para hoy con salida mañana, somos 2 adultos y 1 niño'};
test('busca una estadía a partir de la fecha de salida anterior',()=>{
 assert.equal(guestAdvisorIntent(session,event,now),null);
 assert.equal(lifecycleDecision(session,event,{signals:[],uncertain:false},now)?.service,'lodging');
});
test('la estadía activa conserva el contexto para una solicitud superpuesta',()=>{
 const staying={...session,guestContext:{...session.guestContext,endDate:'2026-12-13'}};
 assert.ok(guestAdvisorIntent(staying,event,now)?.followup);
 assert.equal(guestAdvisorIntent(staying,{...event,text:'Necesito alojamiento para un amigo para hoy con salida mañana'},now),null);
});
test('una extensión o incidencia sigue por atención de huésped',()=>{
 for(const [text,expectsIncident] of [['Necesito extender la reserva una noche',false],['No funciona el aire acondicionado',true]]){
  const intent=guestAdvisorIntent(session,{...event,text},now);
  assert.equal(Boolean(intent?.incident),expectsIncident);
  assert.ok(intent?.followup);
 }
});
