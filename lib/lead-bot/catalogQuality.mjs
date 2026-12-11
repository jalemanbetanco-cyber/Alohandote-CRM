// Aggregate only search attempts, no names, phones, text, prices or catalogue URLs.
const outcomes=['catalogSent','noOptions','review','deliveryFailed','humanPriority','technicalError'];
const day=ms=>new Date(ms-4*3600000).toISOString().slice(0,10);
const empty=()=>Object.fromEntries(outcomes.map(k=>[k,0]));
const count=v=>Number.isFinite(Number(v))?Math.max(0,Math.trunc(Number(v))):0;
const latencyEmpty=()=>({samples:0,totalMs:0,over30s:0});
function latencyOf(v={}){return {samples:count(v.samples),totalMs:count(v.totalMs),over30s:count(v.over30s)};}
export function summarizeQuality(c,latency){
 const attempts=outcomes.reduce((a,k)=>a+count(c[k]),0);
 const technical=count(c.deliveryFailed)+count(c.technicalError);
 const eligible=count(c.catalogSent)+technical+count(c.review);
 return {attempts,technical,review:count(c.review),noOptions:count(c.noOptions),humanPriority:count(c.humanPriority),eligible,
  catalogRate:eligible?Math.round(100*count(c.catalogSent)/eligible):null,
  averageSeconds:latency.samples?Math.round(latency.totalMs/latency.samples/1000):null,
  slow:latency.over30s,samples:latency.samples};
}
export function classifySearch(resolved){
 if(resolved?.proposal?.status==='sent-options'&&resolved.mode==='bot'&&resolved.proposal.items?.length)return 'catalogSent';
 if(resolved?.proposal?.status==='no-options'&&resolved.mode==='bot')return 'noOptions';
 if(resolved?.proposal?.status==='review'||resolved?.mode==='human'&&resolved?.proposal)return 'review';
 return 'technicalError';
}
export async function recordCatalogQuality(db,eventRef,service,outcome,now){
 if(!['car','lodging'].includes(service)||!outcomes.includes(outcome))return;
 try{const date=day(now),ref=db.collection('leadBotAudit').doc('catalog-quality-'+date+'-'+service);
 await db.runTransaction(async tx=>{
  const [event,snap]=await Promise.all([tx.get(eventRef),tx.get(ref)]);if(event.data()?.qualityRecorded===true)return;
  const old=snap.data()?.counts||{},counts=empty();for(const k of outcomes)counts[k]=Math.max(0,Number(old[k])||0);
  counts[outcome]++;
  const latency=latencyOf(snap.data()?.latency);
  const received=Number(event.data()?.at);const elapsed=now-received;
  if(Number.isFinite(received)&&received>0&&elapsed>=0&&elapsed<=86400000){latency.samples++;latency.totalMs+=elapsed;if(elapsed>30000)latency.over30s++;}
  tx.set(ref,{kind:'catalog-quality',date,service,counts,latency,updatedAt:now});tx.set(eventRef,{qualityRecorded:true},{merge:true});
 });}catch{console.warn('[lead-bot-quality] metric-write-failed');}
}
export async function readCatalogQuality(db,now=Date.now(),days=7){
 const n=Math.max(1,Math.min(30,Number(days)||7)), dates=Array.from({length:n},(_,i)=>day(now-i*86400000));
 const records=await Promise.all(dates.flatMap(date=>['car','lodging'].map(async service=>({date,service,data:(await db.collection('leadBotAudit').doc('catalog-quality-'+date+'-'+service).get()).data()}))));
 const services={car:empty(),lodging:empty()},latency={car:latencyEmpty(),lodging:latencyEmpty()};
 const daily=dates.map(date=>({date,car:empty(),lodging:empty()}));
 for(const r of records){const row=daily.find(d=>d.date===r.date);for(const k of outcomes){const v=count(r.data?.counts?.[k]);services[r.service][k]+=v;row[r.service][k]=v;}const l=latencyOf(r.data?.latency);for(const k of Object.keys(l))latency[r.service][k]+=l[k];}
 const diagnostics=Object.fromEntries(['car','lodging'].map(k=>[k,summarizeQuality(services[k],latency[k])]));
 return {from:dates.at(-1),to:dates[0],services,attempts:diagnostics.car.attempts+diagnostics.lodging.attempts,catalogs:services.car.catalogSent+services.lodging.catalogSent,diagnostics,daily};
}
