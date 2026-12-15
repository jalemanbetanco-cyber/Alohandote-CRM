import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8');
const code=app.slice(app.indexOf('  const [icalChecks'),app.indexOf('  const leadsStore ='));
test('error de 1H mientras se registra 4C',async()=>{
 const state={},errors=[],audit=[];
 const env={useState:()=>[state,fn=>Object.assign(state,fn(state))],useRef:current=>({current}),selectedAccommodationId:'4C',db:{},isFirebaseReady:true,setError:x=>errors.push(x),logAudit:async(...args)=>audit.push(args),retryAlohaIcal:fn=>fn(0),reconcileAlohaIcal:async id=>{if(id==='1H')throw Error('CRM 3 · iCal 4');return 1},isReservationReleasedFromCalendar:null,isIcalImportedBlock:null,normalizeStatus:null,isNonBlockingShortMaintenance:null};
 const [sync,get]=new Function(...Object.keys(env),code+';return [syncPublicIcalBlocksForAccommodation,checkForLodging]')(...Object.values(env));
 await sync({id:'1H'});
 assert.equal(get({accommodationId:'4C'}),undefined);
 assert.equal(get({accommodationId:'1H'}).state,'error');
 assert.equal(audit[0][2],'1H');
 await sync({id:'4C'});assert.equal(get({accommodationId:'4C'}).state,'ok');
 assert.equal(get({accommodationId:'1H'}).state,'error');
 assert.deepEqual(errors,[]);
});
