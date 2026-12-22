import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogRecovery,stepSession} from '../src/modules/leadBot/flow.mjs';
import {DEFAULT_CONFIG as content} from '../src/modules/leadBot/config.mjs';
const now=new Date('2026-12-17T15:00Z');
const opts={content,now,carAvailabilityMode:'auto',availabilityMode:'auto'};
const url='https://example.test/?catalogo=old';
const car={mode:'bot',stage:'options_sent',flowSchema:3,serviceKey:'car',data:{startDate:'2026-12-18',endDate:'2026-12-20',deliveryTime:'09:00',returnTime:'13:00',modelPreference:'saipa',transmissionPreference:'automatic',carBudget:{scope:'unit',amount:65,currency:'EUR'},availabilityProposal:{url,expiresAt:now.getTime()-1000,items:[{name:'Viejo'}]},answers:{}}};
const lodge={...car,serviceKey:'lodging',data:{startDate:'2026-12-18',endDate:'2026-12-20',passengers:3,lodgingPreferences:{city:'Barcelona',parking:true},availabilityProposal:{url,expiresAt:0},answers:{}}};
const refresh=(s,text)=>catalogRecovery(s,{type:'text',text},opts);
for(const text of ['no me abre el link que carro es?','No me abre el link','No puedo abrir el catálogo','El enlace venció','El link no funciona','Reenvíame el enlace por favor','¿Me puedes reenviar el catálogo?','El catálogo expiró','No me carga la página']){
 test(text,()=>{const r=refresh(car,text);assert.ok(r?.availability);assert.equal(r.session.stage,'availability_search');for(const k of ['startDate','endDate','deliveryTime','returnTime','modelPreference','transmissionPreference','carBudget'])assert.deepEqual(r.session.data[k],car.data[k]);assert.ok(!r.session.data.availabilityProposal);assert.ok(car.data.availabilityProposal)});
}
test('alojamiento conserva huéspedes y preferencias',()=>{const r=refresh(lodge,'No puedo ver el catálogo');assert.ok(r?.availability);assert.equal(r.session.data.passengers,3);assert.deepEqual(r.session.data.lodgingPreferences,lodge.data.lodgingPreferences)});
test('fecha pasada solicita nuevo rango',()=>{const r=refresh({...car,data:{...car.data,startDate:'2026-12-16'}},'No me abre el link');assert.ok(!r.availability);assert.match(r.reply,/ya pasaron/);assert.equal(r.session.stage,'car_quote');assert.ok(!r.session.data.startDate)});
test('link aun vigente igualmente actualiza',()=>assert.ok(refresh({...car,data:{...car.data,availabilityProposal:{url,expiresAt:now.getTime()+900000}}},'No me abre el link').availability));
test('no resucita otra búsqueda',()=>assert.ok(!refresh({...car,stage:'car_quote'},'No me abre el link').availability));
test('recupera campos desde propuesta',()=>{const r=refresh({...car,data:{availabilityProposal:{url,query:car.data},answers:{},modelPreference:'saipa'}},'No abre el link');assert.ok(r.availability);assert.equal(r.session.data.startDate,'2026-12-18')});
for(const text of ['No me abre el link de pago','No me abre el link de la guía','No me abre el link, quiero cancelar la reserva','No me abre el link, cambia las fechas al 22','Ya pagué','No me abre el link del contrato'])test(text,()=>assert.equal(refresh(car,text),null));
test('human lock',()=>assert.equal(refresh({...car,humanPauseReason:'manual-lock'},'No me abre el link'),null));
test('human mode',()=>assert.equal(refresh({...car,mode:'human'},'No me abre el link'),null));
test('sin contexto consulta servicio',()=>assert.match(refresh({mode:'bot',stage:'service',data:{}},'No me abre el link').reply,/vehículos o alojamientos/));
test('simulador retoma búsqueda',()=>assert.ok(stepSession(car,{type:'text',text:'No me abre el link'},opts).availability));
test('fecha conocida y hora faltante pregunta solo por hora',()=>{const s=structuredClone(car);delete s.data.returnTime;const r=refresh(s,'No me abre el link');assert.ok(!r.availability);assert.equal(r.session.carPartial.startDate,'2026-12-18');assert.match(r.reply,/hora de devolución/)});
test('recupera preferencias desde propuesta si faltan',()=>{const s={...car,data:{availabilityProposal:{url,query:{startDate:'2026-12-18',endDate:'2026-12-20',deliveryTime:'09:00',returnTime:'13:00',modelPreference:'saipa',transmission:'automatic',people:2}},answers:{}}};const r=refresh(s,'No me abre el link');assert.ok(r.availability);assert.equal(r.session.data.modelPreference,'saipa');assert.equal(r.session.data.transmissionPreference,'automatic');assert.equal(r.session.data.carPassengers,2)});
test('se venció el link',()=>assert.ok(refresh(car,'Se venció el link').availability));
test('enlace que me enviaste',()=>assert.ok(refresh(car,'No me abre el enlace que me enviaste').availability));

import {resolveAvailability} from '../lib/lead-bot/availability.mjs';
import {resolveCarAvailability} from '../lib/lead-bot/carAvailability.mjs';
test('resolver real genera otro token y reconsulta inventario de ambos servicios',async()=>{
 const assetsCar=[{id:'s1',name:'Saipa Quick',brand:'Saipa',model:'Quick',transmission:'Automático',passengerCapacity:5,dailyRentalRate:60,washVacuumFee:10,photos:['https://example.test/car.jpg']},{id:'s2',name:'Saipa Quick 2',brand:'Saipa',model:'Quick',transmission:'Automático',passengerCapacity:5,dailyRentalRate:65,washVacuumFee:10,photos:['https://example.test/car2.jpg']}];
 const assetsLodge=[{id:'a1',name:'Apartamento en Barcelona',city:'Barcelona',maxCapacity:4,nightlyRate:55,cleaningFee:0,photos:['https://example.test/apt.jpg']},{id:'a2',name:'Otro apartamento Barcelona',city:'Barcelona',maxCapacity:4,nightlyRate:60,cleaningFee:0,photos:['https://example.test/apt2.jpg']}];
 for(const [service,resolver,assets,collection,records,original] of [['car',resolveCarAvailability,assetsCar,'vehicles','reservations',car],['lodging',resolveAvailability,assetsLodge,'accommodations','lodgingReservations',lodge]]){
  const policy={mode:'auto',from:'2026-12-01',to:'2027-02-28',maxOptions:6,maxNights:10,revision:1,approved:assets.map(a=>({id:a.id,rate:a.dailyRentalRate??a.nightlyRate,cleaning:a.washVacuumFee??a.cleaningFee})),origin:'https://alohandote-guias.vercel.app',phone:'584248639102'};
  const blocked=[];const published=new Map();
  const db={collection:name=>({doc:id=>({get:async()=>({data:()=>policy}),set:async value=>{assert.equal(name,'publicAvailabilityCatalogs');published.set(id,value)}}),limit:()=>({get:async()=>({docs:(name===collection?assets:name===records?blocked:[]).map(a=>({id:a.id,data:()=>a}))})})})};
  const session=structuredClone(original);delete session.data.lodgingPreferences;
  const first=await resolver(db,{session,sid:'lead',eventId:'before',now:now.getTime(),env:{}});
  assert.ok(first.proposal?.url);assert.equal(first.proposal.items.length,2);
  // Authorization has changed since the first catalogue.
  policy.approved.shift();
  session.data.availabilityProposal=first.proposal;
  const r=refresh(session,'No me abre el link');assert.ok(r.availability);
  const fresh=await resolver(db,{session:r.session,sid:'lead',eventId:'after',now:now.getTime()+1000,env:{}});
  assert.ok(fresh.proposal?.url&&fresh.proposal.url!==first.proposal.url);
  assert.deepEqual(fresh.proposal.items.map(a=>a.id),[assets[1].id]);
  assert.equal(published.size,2);
  assert.ok(fresh.proposal.expiresAt>first.proposal.expiresAt);
 }
});
