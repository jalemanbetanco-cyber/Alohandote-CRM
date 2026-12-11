// Review-only training queue. Never read from the live response engine.
import {createHash,randomUUID} from 'node:crypto';
const base=db=>db.collection('leadBotAudit').doc('learning-memory-v1');
const proposals=db=>base(db).collection('trainingProposals');
const reports=db=>base(db).collection('supervisorReports');
const services=['car','lodging','unknown'];
const features={wifi:'wifi',pool:'piscina',parking:'estacionamiento',kitchen:'utensilios de cocina',ac:'aire acondicionado',hotWater:'agua caliente'};
const findingIds=['repeated','human-after-bot','catalog-gap','human-claim','conflict'];
const states=['pending','approved','rejected'];
const clean=v=>String(v??'').trim();
const hash=s=>createHash('sha256').update(s).digest('hex');
const sensitive=/https?:\/\/|@|\b\d{7,}\b|\b(?:cedula|pasaporte|contrasena|clave de acceso|cuenta bancaria|pin|codigo de acceso|comprobante)\b/i;
function safeText(value,max,required=false){const s=clean(value);if(s.length>max||(required&&!s)||sensitive.test(s.normalize('NFD').replace(/[\u0300-\u036f]/g,'')))throw Error('training-invalid-text');return s;}
const count=v=>Number.isFinite(Number(v))?Math.max(0,Math.min(500,Math.trunc(Number(v)))):0;
function seed(id,type,source,service,title,draft,evidence,now){
 return {id,type,source,service,title,draft,evidence,scope:'unspecified',asset:'',status:'pending',revision:1,createdAt:now,updatedAt:now,history:[{action:'created',at:now}]};
}
export function proposalsFromReport(report,now=Date.now()){
 if(report?.status!=='complete'||!/^\d{4}-\d{2}-\d{2}$/.test(report.date||''))return [];
 const date=report.date,out=[];
 for(const c of Array.isArray(report.claims)?report.claims.slice(0,24):[]){
  if(!Object.hasOwn(features,c?.feature))continue;
  const yes=count(c.yes),no=count(c.no);if(!yes&&!no)continue;
  const service=services.includes(c.scope)?c.scope:'unknown';
  const id=hash('claim:'+date+':'+(c.scope==='both'?'both':service)+':'+c.feature);
  out.push(seed(id,'knowledge',{kind:'report',date,key:c.feature},service,'Validar '+features[c.feature],
   yes&&no?'':yes?'Sí, cuenta con '+features[c.feature]+'.':'No cuenta con '+features[c.feature]+'.',
   {yes,no,conflict:yes>0&&no>0,truncated:report.truncated===true},now));
 }
 for(const f of Array.isArray(report.findings)?report.findings.slice(0,5):[]){
  if(!findingIds.includes(f?.id)||!count(f.count))continue;
  try{const id=hash('qa:'+date+':'+f.id);out.push(seed(id,'qa',{kind:'report',date,key:f.id},'unknown',safeText(f.title,150,true),safeText(f.action+'\nQA: '+f.qa,1000,true),{count:count(f.count),truncated:report.truncated===true},now));}catch{}
 }
 return [...new Map(out.map(x=>[x.id,x])).values()];
}
export async function syncTraining(db,{date='',now=Date.now()}={}){
 let source;
 if(date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('training-invalid-report');const r=await reports(db).doc(date).get();source=r.exists?[r.data()]:[];}
 else{const s=await reports(db).orderBy('date','desc').limit(14).get();source=s.docs.map(d=>d.data());}
 const all=source.flatMap(r=>proposalsFromReport(r,now));let added=0,existing=0;
 // Bound admin import; one report normally has <=29 proposals. Existing decisions are immutable on import.
 const unique=[...new Map(all.map(x=>[x.id,x])).values()].slice(0,420);
 for(let i=0;i<unique.length;i+=30){
  const chunk=unique.slice(i,i+30),refs=chunk.map(x=>proposals(db).doc(x.id));
  const counts=await db.runTransaction(async tx=>{const snaps=await Promise.all(refs.map(ref=>tx.get(ref)));let made=0;for(let j=0;j<chunk.length;j++)if(!snaps[j].exists){tx.set(refs[j],chunk[j]);made++;}return {made,existing:chunk.length-made};});
  added+=counts.made;existing+=counts.existing;
 }
 return {added,existing,limit:420,truncated:all.length>420};
}
export async function readTraining(db){
 const snap=await proposals(db).orderBy('updatedAt','desc').limit(100).get();
 const items=snap.docs.map(d=>d.data());
 return {items,counts:Object.fromEntries(states.map(s=>[s,items.filter(x=>x.status===s).length])),limit:100};
}
export async function createTraining(db,body,uid,now=Date.now()){
 if(!['knowledge','qa'].includes(body.type)||!services.includes(body.service))throw Error('training-invalid-scope');
 const id=hash('manual:'+randomUUID()),item=seed(id,body.type,{kind:'manual'},body.service,safeText(body.title,150,true),safeText(body.draft,1000),{},now);
 item.history[0].by=uid;await proposals(db).doc(id).create(item);return item;
}
export async function reviewTraining(db,body,uid,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(body.id||'')||!Number.isInteger(body.revision)||!['save','approve','reject','reopen'].includes(body.decision))throw Error('training-invalid-action');
 const ref=proposals(db).doc(body.id);
 return db.runTransaction(async tx=>{
  const snap=await tx.get(ref);if(!snap.exists)throw Error('training-not-found');
  const old=snap.data();if(old.revision!==body.revision)throw Error('training-conflict');
  if(body.decision==='reopen'&&old.status==='pending'||body.decision!=='reopen'&&old.status!=='pending')throw Error('training-invalid-state');
  const next={...old,revision:old.revision+1,updatedAt:now};
  if(body.decision==='save'||body.decision==='approve'){
   if(!services.includes(body.service)||!['unspecified','service','asset'].includes(body.scope))throw Error('training-invalid-scope');
   next.service=body.service;next.scope=body.scope;next.asset=body.scope==='asset'?safeText(body.asset,150,true):'';
   next.title=safeText(body.title,150,true);next.draft=safeText(body.draft,1000,body.decision==='approve');
   if(body.decision==='approve'){
    if(body.verified!==true)throw Error('training-verification-required');
    if(old.type==='knowledge'&&(next.service==='unknown'||next.scope==='unspecified'))throw Error('training-invalid-scope');
    next.status='approved';
   }
  }else if(body.decision==='reject')next.status='rejected';
  else next.status='pending';
  const note=safeText(body.note,400,body.decision==='reject'||body.decision==='approve'&&old.evidence?.conflict===true);
  next.history=[...(Array.isArray(old.history)?old.history:[]),{action:body.decision,at:now,by:uid,note,previousStatus:old.status,revision:next.revision}].slice(-30);
  tx.set(ref,next);return next;
 });
}
