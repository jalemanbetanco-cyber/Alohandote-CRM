import assert from 'node:assert/strict';
import {DEFAULT_CONFIG,validateConfig,migrateConfig,makeQuestion} from '../src/modules/leadBot/config.mjs';
import {freshSession,stepSession,parseAnswer,leadProjection} from '../src/modules/leadBot/flow.mjs';
import {DEFAULT_CONFIG as oldConfig} from '../src/modules/leadBot/legacyConfig.mjs';
import {enqueue,drain} from '../lib/lead-bot/engine.mjs';
import {createMediaHandler,MAX_IMAGE_BYTES} from '../lib/lead-bot/media.mjs';
import {signatureValid} from '../lib/lead-bot/security.mjs';
const date=new Date('2026-12-01T18:00:00Z');
const original=structuredClone(DEFAULT_CONFIG);original.modules.car.mode='afterQuestions';const config=validateConfig(original);
const step=(s,text,c=config)=>stepSession(s,{type:'text',text},{content:c,now:date});
let result=step(freshSession(),'Hola');assert.ok(result.reply.includes('Alojamientos'));
result=step(result.session,'rent car');assert.equal(result.messages.length,4);assert.equal(result.messages[1].type,'image');assert.ok(result.messages[2].text.includes('A60: 70'));assert.equal(result.session.mode,'bot');
result=step(result.session,'Nombre: José Alemán\n10/12/2026 al 13/12/2026\n10:00 am y 2:00 pm');assert.equal(result.session.mode,'human');assert.equal(result.handoff,true);assert.equal(result.session.data.customerName,'José Alemán');assert.equal(result.session.data.deliveryTime,'10:00');assert.ok(leadProjection(result.session,'56941350277').note.includes('Datos para cotizar'));
assert.equal(step(result.session,'Hola').reply,'');
result=step(freshSession(),'2');assert.equal(result.session.mode,'bot');assert.ok(result.reply.includes('fechas'));result=step(result.session,'10/12/2026 al 13/12/2026');assert.ok(result.reply.includes('personas'));result=step(result.session,'4');assert.equal(result.handoff,true);assert.ok(result.reply.includes('opciones disponibles'));assert.equal(result.session.data.passengers,4);assert.equal(leadProjection(result.session,'56941350277').module,'Alojamientos');
let bad=step(step(freshSession(),'2').session,'31/02/2026 al 13/12/2026');assert.equal(bad.handoff,false);assert.ok(/fecha/i.test(bad.reply));
let c=structuredClone(config);c.modules.car.faqs=[{question:'Viajes',aliases:['viaje a caracas'],answer:'Te compartimos las tarifas de viaje.',image:'https://example.com/viajes.jpg',handoff:false}];c.modules.lodging.faqs=[{question:'Viajes',aliases:['viaje a caracas'],answer:'Consulta al equipo de alojamientos.',image:'',handoff:false}];c=validateConfig(c);
result=step(step(freshSession(),'1',c).session,'viaje a Caracas',c);assert.equal(result.messages[1].type,'image');assert.equal(result.messages[0].text,'Te compartimos las tarifas de viaje.');assert.equal(result.session.mode,'bot');
result=step(step(freshSession(),'2',c).session,'viaje a Caracas',c);assert.equal(result.messages[0].text,'Consulta al equipo de alojamientos.');assert.ok(!result.messages.some(m=>m.type==='image'));
c.modules.car.faqs[0].handoff=true;assert.equal(step(step(freshSession(),'1',c).session,'viaje a Caracas',c).handoff,true);
c=structuredClone(config);c.modules.car.mode='afterIntro';assert.equal(step(freshSession(),'1',c).handoff,true);
c=structuredClone(config);c.modules.lodging.questions[0].handoffAfter=true;assert.equal(step(step(freshSession(),'2',c).session,'10/12/2026 al 13/12/2026',c).handoff,true);
c=structuredClone(config);c.modules.car.questions=[{...makeQuestion('group'),label:'Cotización',text:'Nombre, fechas y horas',type:'group'}];c=validateConfig(c);result=step(freshSession(),'1',c);result=step(result.session,'Nombre: José Alemán',c);assert.equal(result.handoff,false);result=step(result.session,'10/12/2026 al 13/12/2026',c);assert.equal(result.handoff,false);result=step(result.session,'10:00 am y 2:00 pm',c);assert.equal(result.handoff,true);
const people={...makeQuestion('people'),type:'people',min:2,max:5};assert.ok(parseAnswer(people,'6',{},date).error);assert.equal(parseAnswer(people,'4',{},date).value,'4');
const choice={...makeQuestion('choice'),type:'choice',options:['Automático','Sincrónico']};assert.equal(parseAnswer(choice,'2',{},date).value,'Sincrónico');
assert.equal(parseAnswer({...people,required:false},'saltar',{},date).value,'Sin indicar');
c=structuredClone(config);c.modules.car.questions[0].type='dates';result=step(step(freshSession(),'1',c).session,'Soy José',c);assert.equal(result.handoff,false);assert.ok(result.reply.includes('dos fechas'));
const migrated=migrateConfig(oldConfig);assert.equal(migrated.schema,3);assert.equal(migrated.modules.car.questions.length,1);assert.equal(migrated.modules.lodging.questions.length,2);assert.equal(migrated.modules.car.conditions,oldConfig.conditions);assert.equal(migrated.modules.car.previousQuestions.length,7);validateConfig(migrated);
assert.ok(stepSession(freshSession(),{type:'text',text:'Hola'},{content:oldConfig,now:date}).reply.includes('servicio'));
// Firestore transaccional mínimo, con prohibición real de lecturas después de escribir.
class Ref{constructor(db,path){this.db=db;this.path=path;this.id=path.split('/').at(-1);}collection(name){return new Col(this.db,this.path+'/'+name);}async get(){const data=this.db.rows.get(this.path);return{exists:data!==undefined,data:()=>structuredClone(data)};}async set(data,opt){this.db.apply([['set',this,data,opt]]);}}
class Col{constructor(db,path){this.db=db;this.path=path;}doc(id){return new Ref(this.db,this.path+'/'+(id||'random'+(++this.db.n)));}limit(n){return{get:async()=>{const docs=[...this.db.rows].filter(([p])=>p.startsWith(this.path+'/')&&!p.slice(this.path.length+1).includes('/')).slice(0,n).map(([p,d])=>({ref:new Ref(this.db,p),data:()=>structuredClone(d)}));return{docs,empty:!docs.length};}};}}
class DB{constructor(){this.rows=new Map();this.n=0;}collection(n){return new Col(this,n);}apply(ops){for(const [kind,r,d,o]of ops)if(kind==='delete')this.rows.delete(r.path);else this.rows.set(r.path,o?.merge?{...this.rows.get(r.path),...structuredClone(d)}:structuredClone(d));}batch(){const ops=[];return{set:(...a)=>ops.push(['set',...a]),delete:r=>ops.push(['delete',r]),commit:async()=>this.apply(ops)};}async runTransaction(fn){let wrote=false;const ops=[];const result=await fn({get:async r=>{assert.equal(wrote,false);return r.get();},set:(...a)=>{wrote=true;ops.push(['set',...a]);},delete:r=>{wrote=true;ops.push(['delete',r]);}});this.apply(ops);return result;}}
const db=new DB(),sent=[];let seq=0;
async function receive(text){const msg={id:'message'+(++seq),phone:'56941350277',type:'text',text,at:date.getTime(),profileName:'José'};const sid=await enqueue(db,msg);await drain(db,sid,{content:config,now:()=>date.getTime()+100,send:async m=>{sent.push(m);return 'wamid';}});return {sid,msg};}
const first=await receive('2');await receive('10/12/2026 al 13/12/2026');await receive('4');assert.equal([...db.rows.keys()].filter(k=>k.startsWith('leads/')).length,1);assert.equal(db.rows.get('leadBotSessions/'+first.sid).mode,'human');const count=sent.length;await receive('Hola');assert.equal(sent.length,count);
await enqueue(db,first.msg);await drain(db,first.sid,{content:config,now:()=>date.getTime()+100,send:async()=>assert.fail('duplicate')});
const db2=new DB();const sid2=await enqueue(db2,{id:'fail',phone:'56941350277',type:'text',text:'1',at:date.getTime()});let attempt=0;await drain(db2,sid2,{content:config,now:()=>date.getTime()+100,send:async()=>{if(++attempt===2)throw Error('timeout');return 'wamid';}});assert.equal(attempt,2);assert.equal(db2.rows.get('leadBotSessions/'+sid2).mode,'human');
// Adjuntar imagen: escritura solo admin, lectura solo documentos públicos de imagen.
const mediaDb=new DB(),getServices=()=>({db:mediaDb});let allow=true;
const media=createMediaHandler({getServices,authorize:async()=>{if(!allow)throw Error('forbidden');return 'admin';}});
const jpg=Buffer.from([255,216,255,224,0,0]);let response=await media(new Request('https://app.test/api/lead-bot-media',{method:'POST',body:jpg}));assert.equal(response.status,200);const asset=await response.json();response=await media(new Request('https://app.test'+asset.path));assert.equal(response.headers.get('content-type'),'image/jpeg');assert.deepEqual(Buffer.from(await response.arrayBuffer()),jpg);
allow=false;assert.equal((await media(new Request('https://app.test/api/lead-bot-media',{method:'POST',body:jpg}))).status,403);allow=true;
assert.equal((await media(new Request('https://app.test/api/lead-bot-media',{method:'POST',body:'<svg/>'}))).status,400);
assert.equal((await media(new Request('https://app.test/api/lead-bot-media',{method:'POST',headers:{'content-length':String(MAX_IMAGE_BYTES+1)},body:jpg}))).status,413);
assert.equal((await media(new Request('https://app.test/api/lead-bot-media?asset=content-settings-v1'))).status,404);
const unknownDb=new DB(),unknownSid=await enqueue(unknownDb,{id:'unknown',phone:'56941350277',type:'text',text:'2',at:date.getTime()});await drain(unknownDb,unknownSid,{content:config,now:()=>date.getTime()+100,send:async()=> 'wamid'});await enqueue(unknownDb,{id:'unknown2',phone:'56941350277',type:'text',text:'¿Tienen piscina?',at:date.getTime()});await drain(unknownDb,unknownSid,{content:config,now:()=>date.getTime()+100,send:async()=> 'wamid'});assert.ok([...unknownDb.rows.values()].some(v=>v.kind==='question'&&v.module==='lodging'));
assert.equal(signatureValid(Buffer.from('{}'),'bad','secret'),false);
console.log('PASS 179: recorridos breves car/alojamientos, parámetros editables, grupo de datos, límites y opciones, FAQ con imagen aislada por servicio, intervención humana configurable, migración, lead, deduplicación, fallo parcial, consultas pendientes e imágenes públicas con escritura autenticada.');

export {DB};
