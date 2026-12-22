import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveAvailability} from '../lib/lead-bot/availability.mjs';
import {stepSession,freshSession} from '../src/modules/leadBot/flow.mjs';
import {DEFAULT_CONFIG} from '../src/modules/leadBot/config.mjs';
import {lodgingPreferences} from '../src/modules/leadBot/commercialPreferences.mjs';
const now=Date.parse('2026-12-15T15:47:00Z');
function inquiry(){
 let s=freshSession();
 for(const text of ['Hola, saludos! Buen día. Tienes disponible el apartamento en Barcelona para hoy?','Mañana','Dos']){
  s=stepSession(s,{type:'text',text},{content:DEFAULT_CONFIG,now:new Date(now),availabilityMode:'auto'}).session;
 }
 return s;
}
async function simulate(change=()=>{}){
 const session=inquiry();
 const assets=['Res. Tepuy, Nueva Barcelona','Res. Arabella, Apto 73, Lecheria','Arabella, Apto PB-2 Torre 1, Lecheria','Arabella, Apto 1-4, Lecheria'].map((name,i)=>({id:'apt'+i,name,maxCapacity:[6,5,5,6][i],nightlyRate:60+5*i,cleaningFee:0,photos:['https://example.com/apt.jpg']}));
 const settings={mode:'auto',from:'2026-12-01',to:'2027-02-28',maxOptions:6,maxNights:10,revision:1,approved:assets.map(a=>({id:a.id,rate:a.nightlyRate,cleaning:0}))};
 const records=[];let catalog,reads=0;
 const state={assets,session,settings,records};change(state);
 const db={collection:name=>({doc:()=>({get:async()=>({data:()=>settings}),set:async value=>{assert.equal(name,'publicAvailabilityCatalogs');catalog=value}}),limit:()=>({get:async()=>{
 if(name==='accommodations'&&++reads===2)state.second?.();
 return {docs:(name==='accommodations'?assets:records).map(a=>({id:a.id,data:()=>({...a})}))};
 }})})};
 const result=await resolveAvailability(db,{session,sid:'qa',eventId:'case',now,env:{}});
 return {result,catalog,ids:catalog?.items.map(i=>i.id)||[],text:result.messages[0].text};
}
test('WhatsApp 15 al 16, dos huéspedes, cuatro opciones de cinco o seis plazas',async()=>{
 const r=await simulate();assert.deepEqual(r.ids,['apt0','apt1','apt2','apt3']);assert.equal(r.catalog.dates.people,2);assert.equal(r.catalog.dates.startDate,'2026-12-15');assert.equal(r.catalog.dates.endDate,'2026-12-16');assert.match(r.text,/3 alternativas en Lechería/);assert.match(r.text,/catalogo=/);
});
test('solo Barcelona',async()=>assert.deepEqual((await simulate(({session})=>session.data.lodgingPreferences=lodgingPreferences('Solo en Barcelona'))).ids,['apt0']));
test('Barcelona primero aunque cueste más',async()=>assert.deepEqual((await simulate(({settings,assets})=>{settings.maxOptions=1;assets[0].nightlyRate=settings.approved[0].rate=90})).ids,['apt0']));
test('sin Tepuy identifica la zona de las alternativas',async()=>{const r=await simulate(({settings})=>settings.approved.shift());assert.equal(r.ids.length,3);assert.match(r.text,/están en Lechería/)});
test('sin inventar plazas',async()=>assert.deepEqual((await simulate(({session})=>session.data.passengers=6)).ids,['apt0','apt3']));
test('sin fotos no consume el límite',async()=>assert.deepEqual((await simulate(({assets,settings})=>{assets[0].photos=[];settings.maxOptions=1})).ids,['apt1']));
test('respeta presupuesto',async()=>assert.deepEqual((await simulate(({session})=>session.data.lodgingBudget={amount:65,currency:'USD',scope:'total'})).ids,['apt0','apt1']));
test('respeta piscina y aparcamiento',async()=>assert.deepEqual((await simulate(({session,assets})=>{Object.assign(session.data.lodgingPreferences,{pool:true,parking:true});assets[2].pool=assets[2].parking=true})).ids,['apt2']));
test('no publica si están ocupados, sin autorización, tarifa modificada o iCal vencido',async()=>{
 const r=await simulate(({assets,settings,records})=>{settings.approved.shift();assets[1].nightlyRate++;assets[2].icalUrl='https://example.com/ical';records.push({accommodationId:'apt3',startDate:'2026-12-15',endDate:'2026-12-16',status:'reserved'})});assert.equal(r.catalog,undefined);assert.equal(r.result.proposal.status,'no-options');
});
test('reserva concurrente cancela la publicación',async()=>assert.equal((await simulate(state=>state.second=()=>state.records.push({accommodationId:'apt2',status:'reserved',startDate:'2026-12-15',endDate:'2026-12-16'}))).catalog,undefined));
test('no inventa ubicación',async()=>assert.equal((await simulate(({assets})=>assets[2].name='Otro apartamento')).ids.length,3));
test('no cambia la ciudad si se exige Barcelona y no hay oferta',async()=>{
 const r=await simulate(({session,settings})=>{session.data.lodgingPreferences=lodgingPreferences('Únicamente en Barcelona');settings.approved.shift()});
 assert.equal(r.catalog,undefined);
});
test('no amplía otras ciudades',async()=>assert.deepEqual((await simulate(({session})=>session.data.lodgingPreferences=lodgingPreferences('en Lechería'))).ids,['apt1','apt2','apt3']));
