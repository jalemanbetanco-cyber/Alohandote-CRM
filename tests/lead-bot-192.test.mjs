import assert from 'node:assert/strict';
import {DB} from './lead-bot-179.test.mjs';
import {guideWhatsAppUrl} from '../src/modules/guides/guideWhatsApp.mjs';
import {carRequest,carRows} from '../src/modules/leadBot/carAvailabilityCore.mjs';
import {resolveCarAvailability} from '../lib/lead-bot/carAvailability.mjs';
const now=new Date('2026-12-03T15:00Z');
const message='Hola 👋 ¡Gracias por elegir *Alohandote*! 🌿\n\n🔗 *Consulta la guía aquí:* https://alohandote-guias.vercel.app/?g=abc&otro=1\n👨‍👩‍👧 🇻🇪 🗝️ 😊';
for(const [agent,host]of [['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/158','web.whatsapp.com'],['Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari','web.whatsapp.com'],['Mozilla/5.0 (iPhone; CPU iPhone OS) Mobile Safari','wa.me'],['Mozilla/5.0 (Linux; Android) Mobile Chrome','wa.me']]){const url=new URL(guideWhatsAppUrl(message,agent));assert.equal(url.hostname,host);assert.equal(url.searchParams.get('text'),message);assert.ok(!url.href.includes('%25F0'),'emoji must not be double encoded');}
const timing={startDate:'2026-12-07',endDate:'2026-12-14',deliveryTime:'15:00',returnTime:'15:00'},q=carRequest(timing,now);
assert.equal(q.days,7);
assert.equal(carRequest({...timing,endDate:'2026-12-07',returnTime:'18:00'},now).days,1);
assert.equal(carRequest({...timing,startDate:'2026-12-30',endDate:'2027-01-02'},now).days,3);
assert.equal(carRequest({...timing,startDate:'2028-02-28',endDate:'2028-03-01'},now).days,2);
assert.equal(carRequest({...timing,startDate:'2027-02-28',endDate:'2027-03-01'},now).days,1);
assert.throws(()=>carRequest({...timing,endDate:'2026-12-07',returnTime:'14:00'},now));
const car={id:'quick',name:'Saipa Quick',dailyRentalRate:50,washVacuumFee:10,active:true,photos:['https://example.com/car.jpg']};
assert.equal(carRows([car],[],[],q)[0].totalPrice,360);
// Billing is corrected without weakening the existing inventory/transfer checks.
assert.equal(carRows([car],[{vehicleId:'quick',status:'reserved',startDate:'2026-12-14',endDate:'2026-12-15'}],[],q)[0].available,false);
const db=new DB();db.rows.set('vehicles/quick',car);db.rows.set('leadBotAudit/car-availability-settings-v1',{mode:'auto',revision:1,from:'2026-12-03',to:'2027-12-03',maxNights:30,maxOptions:6,icalMaxHours:4,origin:'https://alohandote-guias.vercel.app',phone:'584248639102',approved:[{id:'quick',rate:50,cleaning:10}]});
const old={source:'bot189-car',dates:{days:8},items:[{id:'quick',finalPrice:410}]};db.rows.set('publicAvailabilityCatalogs/old',structuredClone(old));
const result=await resolveCarAvailability(db,{session:{data:timing},sid:'192-session',eventId:'192-event',now:now.getTime()});assert.equal(result.mode,'bot');assert.equal(result.proposal.query.days,7);assert.equal(result.proposal.items[0].finalPrice,360);assert.ok(result.messages[0].text.includes('7 días'));
const published=[...db.rows].filter(([key])=>key.startsWith('publicAvailabilityCatalogs/')&&key!=='publicAvailabilityCatalogs/old')[0][1];assert.equal(published.dates.days,7);assert.equal(published.items[0].finalPrice,360);assert.equal(published.currency,'EUR');assert.deepEqual(db.rows.get('publicAvailabilityCatalogs/old'),old,'already shared proposals are not rewritten');
console.log('PASS 192: desktop/mobile Unicode share links, seven-day price EUR 360, date boundaries, one-day minimum, blocking unchanged and old proposals preserved.');
