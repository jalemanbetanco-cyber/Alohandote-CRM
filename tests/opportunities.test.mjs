import test from 'node:test';
import assert from 'node:assert/strict';
import {buildOpportunity,captureOpportunity,importOpportunities,listOpportunities,opportunityContact,updateOpportunity} from '../lib/lead-bot/opportunities.mjs';

const now=Date.UTC(2026,11,12,18);
const base='leadBotAudit/learning-memory-v1';
const leadId='lead-bot-'+'a'.repeat(64)+'-1';
const proposal={status:'no-options',checkedAt:now-1000,query:{startDate:'2026-12-20',endDate:'2026-12-22',people:4}};
const input={leadId,service:'lodging',proposal,data:{lodgingPreferences:{pool:true,location:'lecheria'},phone:'584240000001',customerName:'private'}};

function fakeDB(){
 const records=new Map();
 const doc=path=>({path,id:path.split('/').at(-1),get:async()=>({exists:records.has(path),data:()=>structuredClone(records.get(path))}),
  collection:name=>collection(path+'/'+name)});
 const collection=path=>{
  const limit=(count,filter=()=>true)=>({get:async()=>({docs:[...records]
   .filter(([key,value])=>key.startsWith(path+'/')&&key.split('/').length===path.split('/').length+1&&filter(value))
   .slice(0,count).map(([key,value])=>({id:doc(key).id,data:()=>structuredClone(value)}))})});
  return {doc:id=>doc(path+'/'+id),orderBy:()=>({limit}),where:()=>({limit:n=>limit(n,v=>v.availabilityProposal?.status==='no-options')})};
 };
 let prior=Promise.resolve();
 return {records,collection,runTransaction(fn){
  const task=prior.then(async()=>{const writes=[];const value=await fn({
   get:r=>r.get(),set:(r,data)=>writes.push(()=>records.set(r.path,structuredClone(data))),
   delete:r=>writes.push(()=>records.delete(r.path)),
  });for(const write of writes)write();return value;});
  prior=task.catch(()=>{});
  return task;
 }};
}

test('captures only valid no-option searches and snapshots structured requirements',()=>{
 const row=buildOpportunity(input,now);
 assert.equal(row.request.people,4);assert.equal(row.request.preferences.pool,true);assert.equal(row.status,'pending');
 assert.doesNotMatch(JSON.stringify(row),/584240000001|private/);
 assert.equal(buildOpportunity({...input,proposal:{...proposal,status:'review'}},now),null);
 assert.equal(buildOpportunity({...input,service:'car'},now),null);
 assert.equal(buildOpportunity({...input,proposal:{...proposal,query:{...proposal.query,startDate:'2026-02-30'}}},now),null);
});

test('manual import and automatic capture share identity and preserve the decision',async()=>{
 const db=fakeDB();
 db.records.set('leads/'+leadId,{botSource:true,availabilityProposal:proposal,phone:'584240000001'});
 const row=buildOpportunity(input,now);
 assert.deepEqual(await Promise.all([captureOpportunity(db,input,now),captureOpportunity(db,input,now)]),[true,false]);
 assert.deepEqual(await importOpportunities(db,now),{added:0,matched:1,limited:false});
 const updated=await updateOpportunity(db,{id:row.id,revision:1,status:'offered'},'admin',now);
 assert.equal(updated.revision,2);
 assert.deepEqual(updated.history,[{at:now,status:'offered'}]);
 assert.equal((await listOpportunities(db,'offered')).counts.offered,1);
 await assert.rejects(updateOpportunity(db,{id:row.id,revision:1,status:'closed'},'admin',now),/opportunity-conflict/);
 assert.deepEqual(await opportunityContact(db,row.id),{number:'584240000001'});
});

test('imports recoverable historic records and rejects unrelated or duplicate reservations',async()=>{
 const db=fakeDB();
 const lead={botSource:true,availabilityProposal:proposal,phone:'584240000001'};
 db.records.set('leads/'+leadId,lead);
 assert.equal((await importOpportunities(db,now)).added,1);
 const [row]=(await listOpportunities(db)).items;
 assert.equal(row.historical,true);
 const booking={phone:lead.phone,status:'reserved',accommodationId:'k22',startDate:'2026-12-21'};
 db.records.set('lodgingReservations/unrelated',{...booking,phone:'584240000002'});
 const book=reservationId=>({id:row.id,revision:1,status:'booked',reservationId});
 await assert.rejects(updateOpportunity(db,book('unrelated'),'admin',now),/opportunity-reservation/);
 db.records.set('lodgingReservations/confirmed',booking);
 assert.equal((await updateOpportunity(db,book('confirmed'),'admin',now)).reservationId,'confirmed');
 const other={...input,proposal:{...proposal,checkedAt:now-900}};
 await captureOpportunity(db,other,now);
 const second=buildOpportunity(other,now);
 await assert.rejects(updateOpportunity(db,{...book('confirmed'),id:second.id},'admin',now),/opportunity-reservation-used/);
 const kept=db.records.get(base+'/commercialOpportunities/'+row.id);
 assert.equal(kept.history[0].actorUid,'admin');
 assert.equal(db.records.get('lodgingReservations/confirmed').status,'reserved');
});
