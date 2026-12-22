function day(s){
 const v=String(s||'').slice(0,10);
 if(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)
   throw Error('Fecha iCal inválida');
 return v;
}
function range(a,b){
 const startDate=day(a), endDate=day(b);
 if(endDate<=startDate) throw Object.assign(Error('Revisa las fechas de entrada y salida'),{invalidInterval:true});
 return {startDate,endDate};
}
export function block(row,rules){
 if(!row||rules.released(row)||rules.imported(row))return null;
 const status=rules.status(row.status)||'reserved';
 if(status==='cancelled'||(status==='maintenance'&&rules.short(row)))return null;
 if(!row.accommodationId)throw Error('Falta el alojamiento');
 return {accommodationId:String(row.accommodationId),...range(row.startDate,row.endDate),status,source:'alohandote-public-ical'};
}
function equal(a,b){
 return a&&b?Object.keys(a).every(k=>a[k]===b[k]):!a&&!b;
}
export function verify(text,expected){
 const s=text.replace(/\r\n?/g,'\n').replace(/\n[ \t]/g,'').trim();
 if(!s.startsWith('BEGIN:VCALENDAR\n')||!s.endsWith('\nEND:VCALENDAR')||/^(RRULE|RDATE|EXDATE|STATUS:CANCELLED|METHOD:CANCEL)/mi.test(s))throw Error('Calendario no verificable');
 const events=[...s.matchAll(/^BEGIN:VEVENT\n([\s\S]*?)^END:VEVENT$/gm)];
 if(events.length!==s.split('BEGIN:VEVENT').length-1||events.length!==s.split('END:VEVENT').length-1)throw Error('Evento incompleto');
 const key=r=>r.startDate+' / '+r.endDate;
 const actual=events.map(([,e])=>{
   const field=name=>{
     const values=e.split('\n').filter(l=>l.startsWith(name));
     const m=values.length===1&&values[0].match(/^DT(?:START|END)(?:;VALUE=DATE)?:(\d{4})(\d{2})(\d{2})$/);
     if(!m)throw Error('Formato de fecha iCal inesperado');
     return m.slice(1).join('-');
   };
   return key(range(field('DTSTART'),field('DTEND')));
 }).sort();
 const wanted=expected.map(key).sort();
 if(JSON.stringify(actual)!==JSON.stringify(wanted)){
   const extra=actual.find(i=>!wanted.includes(i)),missing=wanted.find(i=>!actual.includes(i));
   const detail=[extra&&'Sobra '+extra,missing&&'Falta '+missing].filter(Boolean).join(' · ');
   throw Error('Diferencia · CRM '+wanted.length+' · iCal '+actual.length+' · '+(detail||'Revisar eventos repetidos'));
 }
 return actual.length;
}
export async function reconcile(id,io,rules){
 const [rows,old]=await Promise.all([io.read('lodgingReservations',id),io.read('publicIcalBlocks',id)]);
 const wanted=new Map(), pending=[];
 for(const [k,row] of rows){
   try {
     const value=block(row,rules);
     if(value)wanted.set(k,value);
   } catch(err) {
     if(!err.invalidInterval)throw err;
     const prior=old.get(k);
     const detail=String(k)+' ('+day(row.startDate)+' a '+day(row.endDate)+')';
     pending.push(detail+(prior?' [bloqueo previo conservado]':' [sin bloqueo previo]'));
     if(prior)wanted.set(k,prior);
   }
 }
 const changed=[...new Set([...wanted.keys(),...old.keys()])].filter(k=>!equal(wanted.get(k),old.get(k)));
 if(changed.length>450)throw Error('Demasiados cambios para una actualización segura');
 if(changed.length)await io.commit(async tx=>{
   const changes=await Promise.all(changed.map(async k=>{
     const [source,prior]=await Promise.all([tx.read('lodgingReservations',k),tx.read('publicIcalBlocks',k)]);
     // Una advertencia de fechas nunca autoriza a retirar un registro ambiguo.
     if(pending.length && !wanted.has(k) && source)return null;
     if(pending.length && !wanted.has(k) && prior){
       if(prior.source!=='alohandote-public-ical')return null;
       if(!equal(old.get(k),prior))throw Error('Cambió el bloqueo público. Reintenta.');
     }
     const current=source&&String(source.accommodationId)===id?block(source,rules):null;
     if(!equal(current,wanted.get(k)))throw Error('La reserva cambió durante la verificación');
     if(!current&&prior?.accommodationId!==id)return null;
     return [k,current];
   }));
   for(const change of changes)if(change)tx.write(...change);
 });
 let count;
 try {
   count=verify(await io.calendar(id),[...wanted.values()]);
 } catch(err) {
   if(!pending.length)throw err;
   throw Error('Verificación incompleta. '+err.message+' · Revisar salida y entrada de '+pending.join(', '));
 }
 if(pending.length)throw Object.assign(Error('Actualización parcial · '+count+' eventos verificados. Salida igual o anterior a la entrada. Revisar '+pending.join(', ')),{partialCalendar:true});
 return count;
}
export async function retry(work,wait=ms=>new Promise(r=>setTimeout(r,ms))){
 for(let i=0;;i++){
   try{return await work(i);}
   catch(e){
     if(e.partialCalendar||i===3||['permission-denied','unauthenticated','invalid-argument'].includes(e.code))throw e;
     await wait(600*2**i);
   }
 }
}
