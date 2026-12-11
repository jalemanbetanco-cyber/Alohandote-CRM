import test from 'node:test';
import assert from 'node:assert/strict';
import {guideGuestContext,activeGuestContext,guestAdvisorIntent,readGuestAdvice,lifecycleDecision} from '../lib/lead-bot/lifecycle.mjs';
const now=Date.UTC(2026,11,10,18);
const guide={type:'text',text:'🛂 Datos para autorización de ingreso\nAlojamiento: Puerto Banus, K-22, Lecheria\nDesde: 18/01/2027\nHasta: 22/01/2027\nCanal de reserva: Airbnb\nNombre y apellido: Persona de prueba\nCédula: V-12345678\nVehículo: Ford\nPlaca: ABC123'};
const g=guideGuestContext(guide,now),s={mode:'human',guestContext:g};
const query={type:'text',text:'Ok gracias, una pregunta utensilios para cocinar tiene disponible el apartamento??'};
const db=rows=>({collection:()=>({limit:()=>({get:async()=>({docs:rows.map(a=>({data:()=>a}))})})})});
test('guide extracts minimal stay context, not identity or authorization',()=>{assert.deepEqual(g,{property:'Puerto Banus, K-22, Lecheria',startDate:'2027-01-18',endDate:'2027-01-22',source:'guide-self-reported',at:now});assert.equal(guideGuestContext({...guide,text:guide.text.replace('18/01/2027','31/02/2027')},now),null);});
test('guest context persists through future stay and expires after checkout',()=>{assert.ok(activeGuestContext(s,Date.UTC(2027,0,20)));assert.equal(activeGuestContext(s,Date.UTC(2027,0,26)),null)});
test('utensils available question is not a sales intent',()=>assert.deepEqual(guestAdvisorIntent(s,query,now).topics,['kitchen']));
test('new cross-service rental or separate booking may remain commercial',()=>{for(const text of ['Necesito alquilar un vehículo','Quiero otra reserva de alojamiento para otra persona'])assert.equal(guestAdvisorIntent(s,{type:'text',text},now),null)});
test('payment, urgent issues and access secrets stay human',()=>{for(const text of ['Dame la clave de ingreso','No funciona la cocina','Ya pagué'])assert.equal(guestAdvisorIntent(s,{type:'text',text},now).followup,true)});
test('read only exact property and verified utensils',async()=>{const intent=guestAdvisorIntent(s,query,now);assert.match(await readGuestAdvice(db([{name:'Puerto Banús K22',equippedKitchen:true,equipmentExtra:'Utensilios de cocina, vajilla'}]),intent),/Sí, cuentas con los utensilios necesarios/);assert.equal(await readGuestAdvice(db([{name:'Puerto Banús K23',equippedKitchen:true}]),intent),'');assert.equal(await readGuestAdvice(db([{name:'Puerto Banús K22',equippedKitchen:true}]),intent),'Sí, cuentas con los utensilios necesarios para cocinar cómodamente.');assert.match(await readGuestAdvice(db([{name:'Puerto Banús K22',equippedKitchen:true,equipmentExtra:'Sin utensilios'}]),intent),/confirmarte los utensilios/);assert.equal(await readGuestAdvice(db([{name:'Puerto Banús K22',equippedKitchen:true},{name:'Puerto Banús K22',equippedKitchen:true}]),intent),'')});

test('compound amenities are answered once, check-in and check-out natural phrasing recognized',async()=>{
 const asset={name:'Puerto Banús K22',wifi:true,hotWater:true,checkInTime:'14:00',checkOutTime:'12:00'};
 const intent=t=>guestAdvisorIntent(s,{type:'text',text:t},now);
 assert.equal(await readGuestAdvice(db([asset]),intent('¿Tiene Wi-Fi y agua caliente?')),'Sí, tiene wifi y agua caliente.');
 assert.equal(await readGuestAdvice(db([asset]),intent('¿A qué hora puedo ingresar?')),'La hora de entrada es 14:00.');
 assert.equal(await readGuestAdvice(db([asset]),intent('¿A qué hora debo salir?')),'La hora de salida es 12:00.');
 assert.match(await readGuestAdvice(db([{...asset,checkInTime:''}]),intent('¿A qué hora puedo ingresar?')),/confirmarte el horario de entrada/);
});
test('incident classified before ordinary amenity query',()=>{for(const text of ['No funciona el aire acondicionado','El aire acondicionado no enfría'])assert.equal(guestAdvisorIntent(s,{type:'text',text},now).incident,'aire acondicionado')});
test('equipped kitchen convention applies to Villamar and other properties',async()=>{
 const intent=guestAdvisorIntent({...s,guestContext:{...g,property:'Puerto Banús K23'}},query,now);
 assert.equal(await readGuestAdvice(db([{name:'Puerto Banús K23',equippedKitchen:true}]),intent),'Sí, cuentas con los utensilios necesarios para cocinar cómodamente.');
 const villamar=guestAdvisorIntent({...s,guestContext:{...g,property:'Villamar B-80, Lechería'}},query,now);
 assert.equal(await readGuestAdvice(db([{name:'Villamar B-80',equippedKitchen:true}]),villamar),'Sí, cuentas con los utensilios necesarios para cocinar cómodamente.');
 assert.match(await readGuestAdvice(db([{name:'Villamar B-80',equippedKitchen:false}]),villamar),/confirmarte los utensilios/);
});

test('new car enquiry without verb alquilar escapes guest mode',()=>{const e={type:'text',text:'Necesito un vehículo del 15 de diciembre a las 10 am al 18 de diciembre a las 10 am'};assert.equal(guestAdvisorIntent(s,e,now),null);assert.equal(lifecycleDecision({...s,lifecycleHint:{kind:'service_coordination',at:now}},e,{signals:[],uncertain:false},now).route,'commercial');});
