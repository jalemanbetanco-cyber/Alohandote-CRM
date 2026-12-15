import assert from 'node:assert/strict';
import {DB} from './lead-bot-179.test.mjs';
import {DEFAULT_CONFIG} from '../src/modules/leadBot/config.mjs';
import {freshSession,stepSession,parseAnswer,lodgingPeopleNumber} from '../src/modules/leadBot/flow.mjs';
import {lodgingRows} from '../src/modules/leadBot/availabilityCore.mjs';
import {resolveAvailability,externalFresh,availabilityAdmin} from '../lib/lead-bot/availability.mjs';
import {enqueue,drain} from '../lib/lead-bot/engine.mjs';
const now=Date.parse('2026-12-02T21:00:00Z'),date=new Date(now),query={startDate:'2026-12-23',endDate:'2026-12-26',people:3,nights:3};
const asset={id:'apt1',name:'Villamar',active:true,maxCapacity:4,nightlyRate:70,cleaningFee:20,photos:['https://example.com/sales.jpg'],wifiPassword:'PRIVATE',lockCode:'PRIVATE'};
const policy={mode:'auto',revision:1,from:'2026-12-02',to:'2027-01-31',maxNights:30,maxOptions:6,icalMaxHours:4,origin:'https://alohandote-guias.vercel.app',phone:'584248639102',approved:[{id:'apt1',rate:70,cleaning:20}]};
function database(){const db=new DB();db.rows.set('leadBotAudit/availability-settings-v1',structuredClone(policy));db.rows.set('accommodations/apt1',structuredClone(asset));db.rows.set('leadBotAudit/content-settings-v1',{active:DEFAULT_CONFIG});return db;}
const session={...freshSession(),serviceKey:'lodging',data:{startDate:query.startDate,endDate:query.endDate,passengers:3,answers:{}}};
const options={session,sid:'session',eventId:'event',now};
assert.equal(lodgingPeopleNumber('2 adultos 1 nina 3 anos'),3);assert.equal(lodgingPeopleNumber('somos cuatro personas'),4);assert.ok(Number.isNaN(lodgingPeopleNumber('2 o 3 personas')));
const people=DEFAULT_CONFIG.modules.lodging.questions.find(q=>q.type==='people');assert.equal(parseAnswer(people,'2 adultos 1 niña 3 años',{},date,{serviceKey:'lodging'}).parsed.passengers,3);
const dates=DEFAULT_CONFIG.modules.lodging.questions.find(q=>q.type==='dates');assert.ok(parseAnswer(dates,'23 al 23 de diciembre',{},date,{serviceKey:'lodging'}).error);
const records=[{accommodationId:'apt1',status:'reserved',startDate:'2026-12-20',endDate:'2026-12-23'}];
assert.equal(lodgingRows([asset],records,query)[0].available,true,'same-day checkout does not block arrival');
records[0].endDate='2026-12-24';assert.equal(lodgingRows([asset],records,query)[0].available,false);
records[0].status='cancelada';assert.equal(lodgingRows([asset],records,query)[0].available,true);
assert.equal(lodgingRows([asset],[{accommodationId:'apt1',startDate:'bad',endDate:'bad'}],query)[0].available,false);
assert.equal(lodgingRows([asset],[],{...query,people:5}).length,0);
assert.equal(externalFresh({...asset,icalUrl:'https://example.com/cal',icalSyncStatus:[{url:'https://example.com/cal',status:'correcto',lastSyncAt:date.toISOString()}]},policy,now),true);
assert.equal(externalFresh({...asset,icalUrl:'https://example.com/cal'},policy,now),false);
let db=database(),result=await resolveAvailability(db,options);assert.equal(result.mode,'bot');assert.equal(result.stage,'options_sent');assert.equal(result.proposal.items[0].finalPrice,230);
const catalog=[...db.rows].find(([key])=>key.startsWith('publicAvailabilityCatalogs/'))[1];assert.equal(JSON.stringify(catalog).includes('PRIVATE'),false);assert.equal(catalog.dates.people,3);assert.ok(catalog.expiresAt);assert.equal(catalog.items[0].pool,false);
const catalogs=[...db.rows].filter(([key])=>key.startsWith('publicAvailabilityCatalogs/')).length;await resolveAvailability(db,options);assert.equal([...db.rows].filter(([key])=>key.startsWith('publicAvailabilityCatalogs/')).length,catalogs,'idempotent catalog key');
for(const [label,modify]of [
 ['changed price',db=>db.rows.get('accommodations/apt1').nightlyRate=80],
 ['stale iCal',db=>db.rows.get('accommodations/apt1').icalUrl='https://example.com/cal'],
 ['occupied',db=>db.rows.set('lodgingReservations/book',{accommodationId:'apt1',status:'pending',startDate:'2026-12-24',endDate:'2026-12-27'})],
 ['unapproved',db=>db.rows.get('leadBotAudit/availability-settings-v1').approved=[]],
 ['outside period',db=>db.rows.get('leadBotAudit/availability-settings-v1').to='2026-12-20'],
 ['disabled',db=>db.rows.get('leadBotAudit/availability-settings-v1').mode='off'],
 ['missing photos',db=>db.rows.get('accommodations/apt1').photos=[]]
]){db=database();modify(db);result=await resolveAvailability(db,options);assert.equal(result.mode,'human',label);assert.equal([...db.rows].filter(([key])=>key.startsWith('publicAvailabilityCatalogs/')).length,0,label);}
db=database();db.rows.get('leadBotAudit/availability-settings-v1').mode='review';result=await resolveAvailability(db,options);assert.equal(result.mode,'human');assert.equal(result.proposal.status,'review');assert.ok(!result.messages[0].text.includes('catalogo='));
let r=stepSession(freshSession(),{type:'text',text:'2'},{content:DEFAULT_CONFIG,availabilityMode:'auto',now:date});
r=stepSession(r.session,{type:'text',text:'23 al 26 de diciembre'},{content:DEFAULT_CONFIG,availabilityMode:'auto',now:date});
r=stepSession(r.session,{type:'text',text:'2 adultos 1 niña 3 años'},{content:DEFAULT_CONFIG,availabilityMode:'auto',now:date});assert.equal(r.session.stage,'availability_confirm');assert.ok(r.reply.includes('👥 *Huéspedes:* 3'));
assert.equal(stepSession(r.session,{type:'text',text:'no'},{content:DEFAULT_CONFIG,availabilityMode:'auto',now:date}).session.stage,'lodging_correct');
r=stepSession(r.session,{type:'text',text:'sí'},{content:DEFAULT_CONFIG,availabilityMode:'auto',now:date});assert.equal(r.availability,true);
// Actual engine path: search, catalog, no duplicate sending, then human handoff.
db=database();let seq=0,sent=[];
async function receive(text){const message={id:'188-'+(++seq),phone:'56941350277',type:'text',text,at:now,profileName:'Test'};const sid=await enqueue(db,message);await drain(db,sid,{content:DEFAULT_CONFIG,now:()=>now,env:{},send:async m=>{sent.push(m);return 'wamid';}});return {sid,message};}
await receive('2');await receive('23 al 26 de diciembre');await receive('2 adultos 1 niña 3 años');const last=await receive('si');assert.ok(sent.at(-1).text.includes('catalogo='));assert.equal(db.rows.get('leadBotSessions/'+last.sid).stage,'options_sent');
const count=sent.length;await enqueue(db,last.message);await drain(db,last.sid,{content:DEFAULT_CONFIG,now:()=>now,send:async()=>assert.fail('duplicate offer')});assert.equal(sent.length,count);
await receive('Hola, me interesa Villamar');assert.equal(db.rows.get('leadBotSessions/'+last.sid).mode,'human');assert.equal(db.rows.get('leadBotSessions/'+last.sid).data.availabilityProposal.items[0].finalPrice,230);
// Concurrent manual takeover must cancel automated offer delivery.
db=database();let sid=await enqueue(db,{id:'manual',phone:'56941350277',type:'text',text:'si',at:now});db.rows.set('leadBotSessions/'+sid,{...session,flowSchema:3,mode:'bot',stage:'availability_confirm'});
const originalGet=db.collection.bind(db);let taken=false;
db.collection=name=>{const c=originalGet(name);if(name==='accommodations'){const originalLimit=c.limit.bind(c);c.limit=n=>{const q=originalLimit(n),get=q.get;q.get=async()=>{if(!taken){taken=true;db.rows.set('leadBotSessions/'+sid,{...db.rows.get('leadBotSessions/'+sid),mode:'human',lastHumanAt:now});}return get();};return q;};}return c;};
await drain(db,sid,{content:DEFAULT_CONFIG,now:()=>now,send:async()=>assert.fail('human has priority')});assert.equal(db.rows.get('leadBotSessions/'+sid).mode,'human');
// Revision guard + non-admin endpoints remain protected by control API requireAdmin.
db=database();await assert.rejects(availabilityAdmin(db,{action:'availabilitySave',settings:{...policy,revision:0,approved:['apt1']}},'admin'),/Otra persona/);
db=database();db.rows.get('accommodations/apt1').photos=['data:image/jpeg;base64,'+Buffer.from([255,216,255,224,0,0]).toString('base64')];result=await resolveAvailability(db,options);assert.equal(result.mode,'bot');assert.ok([...db.rows.values()].some(a=>a.kind==='bot-public-image'));assert.ok(result.proposal.url);
// Recheck catches an inventory change while the catalog is being prepared.
db=database();let reads=0;const collections=db.collection.bind(db);db.collection=name=>{const c=collections(name);if(name==='lodgingReservations'){const limit=c.limit.bind(c);c.limit=n=>{const q=limit(n),get=q.get;q.get=async()=>{if(++reads===2)db.rows.set('lodgingReservations/new',{accommodationId:'apt1',startDate:'2026-12-23',endDate:'2026-12-26'});return get();};return q;};}return c;};result=await resolveAvailability(db,options);assert.equal(result.mode,'human');assert.equal([...db.rows].filter(([key])=>key.startsWith('publicAvailabilityCatalogs/')).length,0);
// A delivery timeout pauses without automatically resending the catalog.
db=database();sid=await enqueue(db,{id:'uncertain-search',phone:'56941350277',type:'text',text:'si',at:now});db.rows.set('leadBotSessions/'+sid,{...session,flowSchema:3,mode:'bot',stage:'availability_confirm'});await drain(db,sid,{content:DEFAULT_CONFIG,now:()=>now,send:async()=>{throw Error('timeout');}});assert.equal(db.rows.get('leadBotSessions/'+sid).mode,'human');assert.equal([...db.rows.values()].filter(v=>v.state==='uncertain').length,1);await drain(db,sid,{content:DEFAULT_CONFIG,now:()=>now,send:async()=>assert.fail('uncertain send must not retry')});
assert.equal(lodgingRows([{...asset,icalUrl:'https://example.com/cal'}],[{icalSourceUrl:'https://example.com/cal',source:'ical',startDate:query.startDate,endDate:query.endDate}],query)[0].available,false,'legacy iCal source mapping');
assert.equal(lodgingRows([asset],[{accommodationId:'unknown-property',startDate:query.startDate,endDate:query.endDate}],query)[0].available,false,'unassigned block requires review');
console.log('PASS 188: dates/children confirmation, overlap/cancel/capacity, fresh calendars, approved prices, privacy, expiry, internal review, idempotency, real engine handoff and concurrent human priority.');
