import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reconcile,verify,retry,block} from '../src/domain/icalMirror.mjs';
const app=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8');
const method=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>0);return app.slice(i,app.indexOf('\n}',i)+2)};
const rules=new Function([method('normalizeStatus'),method('isReservationReleasedFromCalendar'),method('isIcalImportedRecord')].join('\n')+';return {released:isReservationReleasedFromCalendar,imported:isIcalImportedRecord,status:normalizeStatus,short:r=>r.short}')();
const a={accommodationId:'K22',startDate:'2026-12-14',endDate:'2026-12-15',status:'reserved'};
const b={...a,startDate:'2026-12-15',endDate:'2026-12-19'};
const ics=rows=>['BEGIN:VCALENDAR','VERSION:2.0',...rows.flatMap(r=>['BEGIN:VEVENT','DTSTART;VALUE=DATE:'+r.startDate.replaceAll('-',''),'DTEND;VALUE=DATE:'+r.endDate.replaceAll('-',''),'END:VEVENT']),'END:VCALENDAR'].join('\r\n');
function mock(){
 const source=new Map(),pub=new Map(),tables={lodgingReservations:source,publicIcalBlocks:pub};
 const io={calls:0,read:async(t,id)=>new Map([...tables[t]].filter(([,r])=>r.accommodationId===id)),
 commit:async work=>{
   io.calls++;const pending=[];
   await work({read:async(t,k)=>tables[t].get(k),write:(k,v)=>pending.push([k,v])});
   for(const [k,v] of pending)v?pub.set(k,v):pub.delete(k);
 },calendar:async id=>ics([...(await io.read('publicIcalBlocks',id)).values()])};
 return {source,pub,io,sync:(id='K22')=>reconcile(id,io,rules)};
}
test('14 libre con salida el 14 y siguiente entrada el 15',async()=>{
 const {source,pub,sync}=mock();source.set('1',a).set('2',b).set('3',{...a,startDate:'2026-12-13',endDate:a.startDate});
 assert.equal(await sync(),3);source.delete('1');assert.equal(await sync(),2);
 assert.deepEqual([...pub.keys()],['2','3']);assert.equal(pub.get('3').endDate,a.startDate);
});
test('traslado y cambio de fechas sin duplicación',async()=>{
 const {source,pub,sync}=mock();source.set('1',a);await sync();source.set('1',{...b,accommodationId:'B'});
 await sync('B');assert.equal(await sync(),0);assert.equal(pub.size,1);assert.equal(pub.get('1').startDate,b.startDate);
});
test('otra reserva legítima conserva la noche',async()=>{
 const {source,pub,sync}=mock();source.set('1',a).set('2',a);await sync();source.delete('1');await sync();assert.ok(pub.has('2'));
});
for(const patch of [{status:'anulada'},{calendarReleased:true},{refundAt:'2026-12-14'},{channel:'Airbnb'},{externalUid:'estei'},{status:'maintenance',short:true}])
 test('excluir '+JSON.stringify(patch),async()=>{
  const {source,pub,sync}=mock();pub.set('1',a);source.set('1',{...a,...patch});await sync();assert.equal(pub.size,0);
 });
test('no filtra nombres y no reescribe lo idéntico',async()=>{
 const {source,pub,io,sync}=mock();source.set('1',{...a,customerName:'Cliente'});await sync();await sync();assert.equal(io.calls,1);assert.ok(!pub.get('1').customerName);
});
test('mismo conteo con otra fecha',()=>assert.throws(()=>verify(ics([a]),[b]),/Diferencia/));
test('respuesta inválida',()=>assert.throws(()=>verify('<html>',[])));
test('fecha errónea conserva bloqueos',async()=>{
 const {source,pub,sync}=mock();pub.set('1',a);source.set('2',{...b,startDate:'2026-02-30'});await assert.rejects(sync());assert.ok(pub.has('1'));
});
test('cambio concurrente cancela la escritura',async()=>{
 const {source,pub,io,sync}=mock();pub.set('1',a);const commit=io.commit;
 io.commit=work=>{source.set('1',b);return commit(work)};await assert.rejects(sync(),/cambió/);assert.equal(pub.get('1'),a);
});
test('respuesta antigua y tres reintentos',async()=>{
 const {io,sync}=mock();let n=0;io.calendar=async()=>ics(++n<4?[a]:[]);assert.equal(await retry(()=>sync(),async()=>{}),0);assert.equal(n,4);
});
test('error persistente termina',async()=>{
 let n=0;await assert.rejects(retry(()=>{n++;throw Error('red')},async()=>{}));assert.equal(n,4);
});
test('no insiste si faltan permisos',async()=>{
 let n=0;await assert.rejects(retry(()=>{n++;throw Object.assign(Error(),{code:'permission-denied'})},async()=>{}));assert.equal(n,1);
});
test('integración del CRM',()=>{
 const code=app.slice(app.indexOf('  const [icalChecks'),app.indexOf('  const leadsStore ='));
 assert.ok(code.includes('getDocsFromServer'));new Function(code);
 assert.ok(app.includes('existingLodgingForEdit?.accommodationId'));assert.ok(!app.includes('await removePublicIcalBlock('));
 assert.ok(app.includes('await refreshLodgingExport(row.source.accommodationId)'));
});
