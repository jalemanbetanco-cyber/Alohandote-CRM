import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
const s=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8')
function part(a,b){const start=s.indexOf(a),end=s.indexOf(b,start);assert.ok(start>=0&&end>start);return s.slice(start,end)}
const code=part('function accommodationIcalUrls(','async function readExternalIcalUrl(')+part('function parseIcsEventsForAccommodation(','async function importIcsText(')+part('function icalSchedulerHourInCaracas(','const inventoryReadyForIcal=')
const blank='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Estei//Hosting Calendar 1.0//EN\r\nCALSCALE:GREGORIAN\r\nEND:VCALENDAR'
const event=(id='e',cancel=false)=>blank.replace('END:VCALENDAR','BEGIN:VEVENT\nUID:'+id+'\nDTSTART;VALUE=DATE:20261222\nDTEND;VALUE=DATE:20261223\n'+(cancel?'STATUS:CANCELLED\n':'')+'END:VEVENT\nEND:VCALENDAR')
const url='https://api.estei.app/example.ics',air='https://airbnb.com/example.ics'
function setup(){
 const apt={id:'3G',icalUrls:[url,air],lastIcalSyncAt:new Date().toISOString()},calls=[],memory=new Map()
 let alerts={}
 const store={items:[],createItem:r=>store.items.push({...r,id:r.externalUid}),editItem:(id,r)=>Object.assign(store.items.find(x=>x.id===id),r),removeItem:id=>store.items=store.items.filter(x=>x.id!==id)}
 const cal=(rawText,provider='estei')=>({rawText,provider,label:provider,url:provider==='estei'?url:air})
 const env={accommodations:[apt],window:{},localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},setEsteiReadings:f=>alerts=f(alerts),lodgingStore:store,normalizeText:String,profile:null,user:null,emptyLodgingReservation:(accommodationId,startDate)=>({accommodationId,startDate}),isCleaningPermanentlyClosed:()=>false,caracasIsoDate:()=>'2026-12-23',isIcalImportedBlock:r=>r.source==='ical',readExternalIcalUrl:async u=>{calls.push(u);return cal(event())}}
 const [sync,run,due]=new Function(...Object.keys(env),code+';return [syncAllExternalIcalsSilent,reconcileIcalEventsForAccommodation,esteiDue]')(...Object.values(env))
 return {sync,due,store,calls,apt,alert:()=>alerts['3G'],read:(text,provider='estei',extraEstei=false)=>run(apt,[cal(text,provider)],{extraEstei})}
}
test('consulta adicional solo Estei y sin repeticiones inmediatas',async()=>{
 const {sync,store,calls}=setup();await sync();await sync();assert.deepEqual(calls,[url]);assert.equal(store.items.length,1);assert.equal(store.items[0].startDate,'2026-12-22');assert.equal(store.items[0].endDate,'2026-12-23')
})
test('15 minutos, sin afectar alojamientos sin Estei',()=>{
 const {due,apt}=setup();const now=new Date();apt.icalSyncStatus=[{url,lastSyncAt:now.toISOString()}]
 assert.equal(due(apt,new Date(+now+14*60000)),false);assert.equal(due(apt,new Date(+now+15*60000)),true)
 assert.equal(due({...apt,icalUrls:[air]},new Date(+now+20*60000)),false)
})
test('calendario vacío protege reserva futura y avisa',async()=>{
 const {read,store,alert}=setup();await read(event().replace('20261223','20261226'));const stats=await read(blank)
 assert.equal(stats.protectedEmptyFeed,1);assert.equal(store.items.length,1);assert.ok(alert().warning)
})
test('cancelación explícita de Estei',async()=>{
 const {read,store}=setup();await read(event());await read(event('e',true));assert.equal(store.items.length,0)
})
test('lectura parcial no barre otras reservas y no duplica',async()=>{
 const {read,store}=setup();await read(event().replace('20261223','20261226'));await read(event('b'),'estei',true);await read(event('b'),'estei',true);assert.equal(store.items.length,2)
})
test('Airbnb mantiene liberación por calendario completo',async()=>{
 const {read,store}=setup();await read(event().replace('20261223','20261226'),'airbnb');await read(blank,'airbnb');assert.equal(store.items.length,0)
})
