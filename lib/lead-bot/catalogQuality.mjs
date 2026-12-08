// Aggregate only search attempts, no names, phones, text, prices or catalogue URLs.
const outcomes=['catalogSent','noOptions','review','deliveryFailed','humanPriority','technicalError'];
const day=ms=>new Date(ms-4*3600000).toISOString().slice(0,10);
const empty=()=>Object.fromEntries(outcomes.map(k=>[k,0]));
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
  counts[outcome]++;tx.set(ref,{kind:'catalog-quality',date,service,counts,updatedAt:now});tx.set(eventRef,{qualityRecorded:true},{merge:true});
 });}catch{console.warn('[lead-bot-quality] metric-write-failed');}
}
export async function readCatalogQuality(db,now=Date.now(),days=7){
 const n=Math.max(1,Math.min(30,Number(days)||7)), dates=Array.from({length:n},(_,i)=>day(now-i*86400000));
 const records=await Promise.all(dates.flatMap(date=>['car','lodging'].map(async service=>({date,service,data:(await db.collection('leadBotAudit').doc('catalog-quality-'+date+'-'+service).get()).data()}))));
 const services={car:empty(),lodging:empty()};for(const r of records)for(const k of outcomes)services[r.service][k]+=Math.max(0,Number(r.data?.counts?.[k])||0);
 return {from:dates.at(-1),to:dates[0],services,attempts:Object.values(services).reduce((sum,c)=>sum+outcomes.reduce((a,k)=>a+c[k],0),0),catalogs:services.car.catalogSent+services.lodging.catalogSent};
}
