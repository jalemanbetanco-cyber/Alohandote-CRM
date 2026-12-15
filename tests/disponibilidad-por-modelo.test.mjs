import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG } from '../src/modules/leadBot/config.mjs';
import { commercialService, freshSession, stepSession } from '../src/modules/leadBot/flow.mjs';
import { lifecycleDecision } from '../lib/lead-bot/lifecycle.mjs';
import { humanPriority } from '../lib/lead-bot/humanPriority.mjs';

const config = DEFAULT_CONFIG;
const now = new Date('2026-12-14T15:05:00Z');
const settings = {content:config,now,carAvailabilityMode:'auto',availabilityMode:'auto'};
const first = {type:'text',text:'Uno de eso Saipa es automático? Para hoy'};
const second = {type:'text',text:'El S30 sirve?'};
const safeLookup = {signals:[],uncertain:false};

test('el Saipa automático para hoy entra a Renta Car y conserva la fecha',()=>{
  assert.equal(commercialService(first,config),'car');
  const result=stepSession(freshSession(),first,settings);
  assert.equal(result.session.serviceKey,'car');
  assert.equal(result.session.stage,'car_quote');
  assert.equal(result.session.carPartial.startDate,'2026-12-14');
  assert.equal(result.session.data.modelPreference,'saipa');
  assert.equal(result.session.data.transmissionPreference,'automatic');
  assert.match(result.reply,/hora de recepción, la fecha de devolución y la hora de devolución/);
  assert.ok(!result.availability);
});

test('el S30 es otra opción de la misma consulta, con búsqueda al completar los datos',()=>{
  const initial=stepSession(freshSession(),first,settings);
  const changed=stepSession(initial.session,second,settings);
  assert.equal(changed.session.carPartial.startDate,'2026-12-14');
  assert.equal(changed.session.data.modelPreference,'s30');
  assert.equal(changed.session.data.transmissionPreference,'automatic');
  const complete=stepSession(changed.session,{type:'text',text:'Retiro a las 2 pm y devolución mañana a las 2 pm'},settings);
  assert.equal(complete.availability,true);
  assert.equal(complete.session.data.startDate,'2026-12-14');
  assert.equal(complete.session.data.endDate,'2026-12-15');
  assert.equal(complete.session.data.modelPreference,'s30');
});

test('puede volver al flujo comercial tras un saludo o cotización sin reserva de vehículo',()=>{
  const afterGreeting={mode:'human',stage:'human',supportContext:{reason:'greeting',status:'pending',at:+now-60000}};
  for(const message of [first,second]) {
    assert.equal(commercialService(message,config),'car');
    assert.equal(lifecycleDecision(afterGreeting,message,safeLookup,+now,'car').route,'commercial');
  }
});

test('mantiene asistencia activa, reserva vigente, pausa manual y período de atención humana',()=>{
  const active={signals:[{service:'car',state:'active'}],uncertain:false};
  const urgent={mode:'human',stage:'human',supportContext:{reason:'urgent',status:'pending',at:+now-60000}};
  assert.notEqual(lifecycleDecision({mode:'human'},first,active,+now,'car')?.route,'commercial');
  assert.notEqual(lifecycleDecision(urgent,first,safeLookup,+now,'car')?.route,'commercial');
  assert.notEqual(lifecycleDecision({mode:'human',humanPauseReason:'manual-lock'},first,safeLookup,+now,'car')?.route,'commercial');
  assert.equal(humanPriority({lastHumanAt:+now-60000},{...first,at:+now},+now).hold,true);
  assert.equal(commercialService({type:'text',text:'El S30 no sirve, no arranca'},config),'');
});
