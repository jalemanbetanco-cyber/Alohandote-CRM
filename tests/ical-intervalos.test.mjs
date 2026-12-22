import test from 'node:test'
import assert from 'node:assert/strict'
import {reconcile,retry,block} from '../src/domain/icalMirror.mjs'
const rules={released:r=>!!r.cancelled,imported:r=>!!r.externalUid,status:s=>s,short:()=>false}
const row={accommodationId:'A',startDate:'2026-12-23',endDate:'2026-12-26',status:'reserved',source:'alohandote-public-ical'}
function setup(){
 const src=new Map([['invalid',{...row,endDate:row.startDate}],['valid',{...row,startDate:'2027-01-03',endDate:'2027-01-04'}]])
 const pub=new Map([['deleted',row]])
 const tables={lodgingReservations:src,publicIcalBlocks:pub}
 const io={read:async t=>new Map(tables[t]),commit:async fn=>fn({read:async(t,k)=>tables[t].get(k),write:(k,v)=>v?pub.set(k,v):pub.delete(k)}),
 calendar:async()=>['BEGIN:VCALENDAR',...[...pub.values()].map(r=>'BEGIN:VEVENT\nDTSTART:'+r.startDate.replaceAll('-','')+'\nDTEND:'+r.endDate.replaceAll('-','')+'\nEND:VEVENT'),'END:VCALENDAR'].join('\n')}
 return {pub,src,io,run:()=>reconcile('A',io,rules)}
}
test('retiro confirmado y aviso sin inventar duración',async()=>{
 const {pub,run}=setup();let n=0
 await assert.rejects(retry(()=>{n++;return run()},async()=>{}),/parcial.*invalid.*sin bloqueo previo/)
 assert.equal(n,1);assert.deepEqual([...pub.keys()],['valid'])
})
test('conserva la última publicación de un intervalo invertido',async()=>{
 const {pub,src,run}=setup();pub.set('invalid',row);src.set('invalid',{...row,endDate:'2026-12-21'})
 await assert.rejects(run(),/previo conservado/);assert.equal(pub.get('invalid'),row)
 assert.throws(()=>block(src.get('invalid'),rules),/Revisa/)
})
test('si reaparece la reserva antes de confirmar se conserva',async()=>{
 const {io,run,src,pub}=setup();const commit=io.commit
 io.commit=f=>{src.set('deleted',row);return commit(f)}
 await assert.rejects(run(),/incompleta/);assert.ok(pub.has('deleted'))
})
test('no retira registros de origen desconocido durante una alerta',async()=>{
 const {pub,run}=setup();pub.set('deleted',{...row,source:'other'})
 await assert.rejects(run(),/incompleta/);assert.ok(pub.has('deleted'))
})
test('al corregir las fechas desaparece el aviso',async()=>{
 const {src,run}=setup();await assert.rejects(run(),/parcial/)
 src.set('invalid',row);assert.equal(await run(),2)
})
