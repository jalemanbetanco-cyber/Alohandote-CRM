import assert from 'node:assert/strict';
import {DB} from './lead-bot-179.test.mjs';
import {DEFAULT_CONFIG} from '../src/modules/leadBot/config.mjs';
import {freshSession,stepSession} from '../src/modules/leadBot/flow.mjs';
import {parseLodgingDates,lodgingGuestCount} from '../src/modules/leadBot/lodgingIntake.mjs';
import {parseNaturalRequest} from '../src/modules/leadBot/naturalDates.mjs';
import {enqueue,drain} from '../lib/lead-bot/engine.mjs';
const now=new Date('2026-12-03T12:00:00Z'),options={content:DEFAULT_CONFIG,availabilityMode:'auto',now};
const say=(s,text)=>stepSession(s,{text,type:'text'},options);
// Exact failures observed in the recording.
for(const text of ['Para el día de hoy 3 de diciembre y salida el 5 de diciembre','Entrada el día de hoy 3 de diciembre y salida el 5 de diciembre','entrada 3 y salida el 5 de diciembre']){const d=parseLodgingDates(text,{now});assert.equal(d.error,'',text);assert.equal(d.data.startDate,'2026-12-03');assert.equal(d.data.endDate,'2026-12-05');}
let d=parseLodgingDates('3 y 4 de diciembre',{now});assert.ok(d.data.dateChoice);assert.ok(d.error.includes('Responde *1* o *2*'));assert.equal(parseLodgingDates('2',{now,previous:d.data}).data.endDate,'2026-12-05');assert.equal(parseLodgingDates('1',{now,previous:d.data}).data.endDate,'2026-12-04');assert.equal(parseLodgingDates('dos noches',{now,previous:d.data}).data.endDate,'2026-12-05');
assert.equal(parseLodgingDates('las noches 3 y 4 de diciembre',{now}).data.endDate,'2026-12-05');
assert.ok(parseLodgingDates('las noches 3 y 5 de diciembre',{now}).error);
d=parseLodgingDates('El día 3 de diciembre',{now});assert.ok(d.error.includes('Qué día sales'));assert.equal(d.data.startDate,'2026-12-03');d=parseLodgingDates('5',{now,previous:d.data});assert.equal(d.error,'');assert.equal(d.data.endDate,'2026-12-05');
assert.equal(parseLodgingDates('hoy por dos noches',{now}).data.endDate,'2026-12-05');
assert.ok(parseLodgingDates('hoy 4 de diciembre y salida el 5',{now}).error.includes('no coinciden'));
assert.ok(parseLodgingDates('31 de febrero al 3 de marzo',{now}).error);
assert.ok(parseLodgingDates('hoy al hoy',{now}).error.includes('posterior'));
for(const text of ['1 persona','una persona','un huésped','yo solo','para mí','una sola persona'])assert.equal(lodgingGuestCount(text).count,1,text);
for(const text of ['una pareja','somos una pareja'])assert.equal(lodgingGuestCount(text).count,2,text);
assert.equal(lodgingGuestCount('2 adultos y 1 niña de 3 años').count,3);assert.equal(lodgingGuestCount('4 personas, 2 adultos y 2 niños').count,4);assert.ok(Number.isNaN(lodgingGuestCount('2 o 3 personas',{embedded:true}).count));
let r=say(freshSession(),'Hola');r=say(r.session,'Tendrá el arb disponible');assert.equal(r.session.serviceKey,'lodging');assert.ok(!r.reply.includes('1. Renta car'));
r=say(r.session,'3 y 4 de diciembre');assert.ok(r.reply.includes('2.'));r=say(r.session,'2');assert.equal(r.session.data.endDate,'2026-12-05');r=say(r.session,'1 persona');assert.equal(r.session.stage,'availability_confirm');assert.ok(r.reply.includes('(2 noches)'));assert.ok(r.reply.includes('*Huéspedes:* 1'));
const stored=r.session;r=say(r.session,'No');assert.equal(r.session.stage,'lodging_correct');assert.equal(r.session.data.endDate,'2026-12-05');r=say(r.session,'somos 3 personas');assert.equal(r.session.data.passengers,3);assert.equal(r.session.data.startDate,'2026-12-03');r=say(r.session,'La salida es el 6 de diciembre');assert.equal(r.session.data.endDate,'2026-12-06');assert.equal(r.session.data.passengers,3);assert.equal(say(r.session,'Sí, correcto').availability,true);
r=say(stored,'No');r=say(r.session,'fechas');assert.equal(r.session.stage,'q:lodging_dates');assert.equal(r.session.data.passengers,1);
r=say(stored,'No');r=say(r.session,'huéspedes');assert.equal(r.session.stage,'q:lodging_people');assert.equal(r.session.data.startDate,'2026-12-03');
r=say(freshSession(),'Necesito alojamiento del 3 al 5 de diciembre para 4 personas');assert.equal(r.session.stage,'availability_confirm');assert.equal(r.session.data.passengers,4);
r=say(freshSession(),'Necesito alojamiento desde hoy por dos noches, somos 2');assert.equal(r.session.stage,'availability_confirm');assert.equal(r.session.data.endDate,'2026-12-05');
r=say(say(freshSession(),'2').session,'¿Hay para hoy 3 de diciembre y salida el 5 de diciembre?');assert.equal(r.session.stage,'q:lodging_people');assert.equal(r.session.mode,'bot');r=say(r.session,'alojamiento');assert.ok(!r.reply.includes('Indica las fechas'));
r=say(say(freshSession(),'2').session,'somos 4 personas');assert.equal(r.session.stage,'q:lodging_dates');r=say(r.session,'hoy hasta el 5 de diciembre');assert.equal(r.session.stage,'availability_confirm');
r=say(say(freshSession(),'2').session,'hoy hasta el 5 de diciembre');r=say(r.session,'La salida es el 6 de diciembre');assert.equal(r.session.stage,'q:lodging_people');assert.equal(r.session.data.endDate,'2026-12-06');
r=say(say(freshSession(),'2').session,'alojamiento');assert.ok(!r.reply.includes('Por ejemplo'));assert.equal(say(r.session,'no gracias').session.mode,'human');
assert.equal(parseNaturalRequest('salida 12/12/2026 10 am y devolución 14/12/2026 10 am',{now}).data.startDate,'2026-12-12','car departure terminology retained');
// Real persistence and search after clarification; no undefined values sent to Firestore.
const db=new DB();db.rows.set('leadBotAudit/availability-settings-v1',{mode:'auto',revision:1,from:'2026-12-03',to:'2027-12-03',maxNights:30,maxOptions:6,icalMaxHours:4,origin:'https://alohandote-guias.vercel.app',phone:'584248639102',approved:[{id:'apt',rate:50,cleaning:10}]});db.rows.set('accommodations/apt',{id:'apt',name:'Arabella',active:true,maxCapacity:4,nightlyRate:50,cleaningFee:10,photos:['https://example.com/photo.jpg']});
let i=0,sent=[],sid;
for(const text of ['Hola','Tendrá el arb disponible','3 y 4 de diciembre','2','1 persona','Sí, correcto']){sid=await enqueue(db,{id:'191-'+(++i),phone:'56941350277',profileName:'Prueba',at:now.getTime(),type:'text',text});await drain(db,sid,{content:DEFAULT_CONFIG,now:()=>now.getTime(),env:{},send:async m=>{sent.push(m);return 'wamid';}});}
const s=db.rows.get('leadBotSessions/'+sid);assert.equal(s.stage,'options_sent');assert.equal(s.data.availabilityProposal.items[0].finalPrice,110);assert.ok(sent.at(-1).text.includes('catalogo='));
function defined(value){if(Array.isArray(value))for(const v of value)defined(v);else if(value&&typeof value==='object')for(const [k,v]of Object.entries(value)){assert.notEqual(v,undefined,'undefined persisted: '+k);defined(v);}}for(const value of db.rows.values())defined(value);
console.log('PASS 191: recorded failures, redundant date references, nights/date clarification, partial dates, singular guests, inline intake, corrections without reset, no duplicated question and real catalog delivery.');
