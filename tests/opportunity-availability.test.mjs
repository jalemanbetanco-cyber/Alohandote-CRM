import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

test('preview checks real calendar cores and lists only matching authorized assets',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'alo-opportunity-'));
 try{
  let source=await readFile(new URL('../lib/lead-bot/opportunityAvailability.mjs',import.meta.url),'utf8');
  source=source.replace(/from '(\.\.\/\.\.\/src\/modules\/[^']+)'/g,(_,path)=>"from '"+new URL(path,new URL('../lib/lead-bot/',import.meta.url)).href+"'")
   .replace("from '../../src/domain/maintenance.js'","from './maintenance.mjs'");
  await Promise.all([
   writeFile(join(folder,'preview.mjs'),source),
   writeFile(join(folder,'availability.mjs'),"export const readAvailabilitySettings=async(db,service)=>db.settings[service],rows=async(db,name)=>db[name]||[],externalFresh=asset=>!asset.stale;"),
   writeFile(join(folder,'maintenance.mjs'),"export const isNonBlockingShortMaintenance=()=>false;"),
  ]);
  const {checkOpportunityAvailability}=await import(pathToFileURL(join(folder,'preview.mjs')));
  const now=Date.UTC(2026,11,12,18);
  const policy={mode:'review',from:'2026-12-12',to:'2027-01-15',maxNights:20};
  const db={
   settings:{
    lodging:{...policy,approved:[{id:'open',rate:50,cleaning:10},{id:'stale',rate:50,cleaning:10}]},
    car:{...policy,approved:[{id:'auto',rate:60,cleaning:10},{id:'manual',rate:60,cleaning:10}]},
   },
   accommodations:[{id:'open',name:'Apto',maxCapacity:4,nightlyRate:50,cleaningFee:10},{id:'stale',maxCapacity:4,nightlyRate:50,cleaningFee:10,stale:true},{id:'unapproved',maxCapacity:4,nightlyRate:50,cleaningFee:10}],
   lodgingReservations:[{accommodationId:'open',status:'reserved',startDate:'2026-12-20',endDate:'2026-12-22'}],
   vehicles:[{id:'auto',name:'Auto',transmission:'automatic',dailyRentalRate:60,washVacuumFee:10},{id:'manual',transmission:'manual',dailyRentalRate:60,washVacuumFee:10}],
   reservations:[{vehicleId:'auto',status:'reserved',startDate:'2026-12-20',endDate:'2026-12-22',deliveryTime:'10:00',returnTime:'10:00'}],
  };
  const dates={startDate:'2026-12-20',endDate:'2026-12-22',people:4};
  const lodging=await checkOpportunityAvailability(db,{service:'lodging',request:dates},now);
  assert.equal(lodging.checkedPeriods.length,5);
  assert.equal(lodging.options.some(option=>option.startDate===dates.startDate),false);
  assert.ok(lodging.options.length>0);
  assert.ok(lodging.options.every(option=>option.assetId==='open'&&option.estimatedTotal===110));
  const car=await checkOpportunityAvailability(db,{service:'car',request:{...dates,deliveryTime:'10:00',returnTime:'10:00',transmission:'automatic',travel:true}},now);
  assert.equal(car.options.some(option=>option.startDate===dates.startDate),false);
  assert.ok(car.options.length>0);
  assert.ok(car.options.every(option=>option.assetId==='auto'&&option.estimatedTotal===null));
  await assert.rejects(checkOpportunityAvailability(db,{service:'lodging',request:{...dates,startDate:'2026-12-01',endDate:'2026-12-02'}},now),/opportunity-dates/);
 }finally{await rm(folder,{recursive:true,force:true});}
});
