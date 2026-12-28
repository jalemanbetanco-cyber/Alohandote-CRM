import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveAvailability} from '../lib/lead-bot/availability.mjs';
import {stepSession,freshSession} from '../src/modules/leadBot/flow.mjs';
import {DEFAULT_CONFIG} from '../src/modules/leadBot/config.mjs';
import {lodgingPreferences} from '../src/modules/leadBot/commercialPreferences.mjs';
const now=Date.parse('2026-12-28T15:47:00Z');
function inquiry(){
 let s=freshSession();
 for(const text of ['2','Del 29 al 30','De este mes','2']){
  const r=stepSession(s,{type:'text',text},{content:DEFAULT_CONFIG,now:new Date(now),availabilityMode:'auto'});
  s=r.session;
  if(text==='De este mes')assert.match(r.reply,/29.12.2026.*30.12.2026/);
 }
 return s;
}
async function simulate(change=()=>{}){
 const session=inquiry();
 const assets=['Res. Tepuy, Nueva Barcelona','Res. Arabella, Apto 73, Lecheria','Arabella, Apto PB-2 Torre 1, Lecheria','Arabella, Apto 1-4, Lecheria'].map((name,i)=>({id:'apt'+i,name,maxCapacity:[4,'5',6,1][i],nightlyRate:60+5*i,cleaningFee:0,photos:['https://example.com/apt.jpg']}));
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

test('WhatsApp del 29 al 30, de este mes, 2',async()=>{
 const r=await simulate();assert.deepEqual(r.catalog.dates,{startDate:'2026-12-29',endDate:'2026-12-30',people:2,nights:1});
 assert.deepEqual(r.catalog.items.map(a=>a.capacity),[4,5,6]);assert.match(r.text,/catalogo=/);assert.equal(r.result.stage,'options_sent');
});
for(const [people,expected] of [[4,[4,5,6]],[5,[5,6]],[6,[6]],[7,[]]])test('grupo de '+people,async()=>{
 const r=await simulate(({session})=>session.data.passengers=people);
 assert.deepEqual(r.catalog?.items.map(i=>i.capacity)||[],expected);
});
test('fichas con capacidad solo comercial, comercial vacía y rango explícito',async()=>{
 const r=await simulate(({assets:a})=>{
  a[0].maxCapacity='';a[0].catalogDetails={capacity:4};
  a[1].catalogDetails={capacity:' '};a[2].maxCapacity='4 a 6 personas';
 });assert.deepEqual(r.catalog.items.map(i=>i.capacity),[4,5,6]);
});
test('manda el límite más bajo',async()=>{
 const r=await simulate(({assets:a,session})=>{session.data.passengers=5;a[0].catalogDetails={capacity:6};a[1].catalogDetails={capacity:4}});
 assert.deepEqual(r.ids,['apt2']);
});
test('sin capacidad fiable no ofrece',async()=>{
 const r=await simulate(({assets:a})=>{a[0].maxCapacity='';a[1].catalogDetails={capacity:0};a[2].maxCapacity='6 a 4'});
 assert.equal(r.catalog,undefined);assert.equal(r.result.proposal.excluded.filter(e=>e.reason==='Capacidad sin validar').length,3);
});
test('no confunde salida el 29 con noche ocupada',async()=>{
 const r=await simulate(({records})=>records.push({accommodationId:'apt0',startDate:'2026-12-28',endDate:'2026-12-29'},{accommodationId:'apt1',startDate:'2026-12-29',endDate:'2026-12-30'}));
 assert.deepEqual(r.ids,['apt0','apt2']);
});
test('no publica capacidad antigua',async()=>{
 const r=await simulate(state=>state.second=()=>state.assets[0].maxCapacity=3);assert.equal(r.catalog,undefined);
});
