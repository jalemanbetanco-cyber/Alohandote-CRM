export const OPERATION_LABELS = {vehicle_delivery:'Entrega de vehículo',vehicle_reception:'Recepción de vehículo',lodging_delivery:'Entrada al alojamiento',lodging_cleaning:'Salida / limpieza',hr_task:'Tarea operativa'};
export const CLOSURE_FIELDS = {vehicle_delivery:'deliveryClosureAudit',vehicle_reception:'receptionClosureAudit',lodging_delivery:'checkInClosureAudit',lodging_cleaning:'cleaningClosureAudit'};
export function closureStamp({user={},profile={},role='',responsible='',now=new Date().toISOString(),source='crm',submission=null}={}) {
  return {version:1,closedAt:now,actorUid:user?.uid||'',actorEmail:user?.email||'',actorName:profile?.name||user?.displayName||user?.email||'No registrado',actorRole:role||'',responsible:responsible||'',source,
    ...(submission?{publicSubmissionId:submission.id||'',submittedAt:submission.createdAt||'',reportedBy:submission.payload?.responsible||submission.payload?.createdByName||'',identityVerified:false}: {})};
}
export function closureHistory({reservations=[],lodgings=[],tasks=[],cleanings=[],receptions=[]}={}) {
 const rows=new Map();
 function add(record,operation,legacyAt,legacyName,legacyRole='',reservationId=record.reservationId||record.id) {
  const audit=record[CLOSURE_FIELDS[operation]] || record.closureAudit;
  const closedAt=audit?.closedAt||legacyAt;if(!closedAt)return;
  const key=`${operation}|${reservationId}`;
  const row={id:key,reservationId:reservationId||'',operation,label:OPERATION_LABELS[operation],assetName:record.vehicleName||record.accommodationName||record.assetName||record.title||'',customerName:record.customerName||'',
   closedAt,actorName:audit?.actorName||legacyName||'No registrado',actorUid:audit?.actorUid||'',actorEmail:audit?.actorEmail||'',actorRole:audit?.actorRole||legacyRole||'',responsible:audit?.responsible||'',source:audit?.source||'histórico',verified:Boolean(audit?.actorUid),reportedBy:audit?.reportedBy||''};
  const prior=rows.get(key);if(!prior || (audit && !prior.verified) || String(closedAt)>String(prior.closedAt))rows.set(key,row);
 }
 for(const r of reservations){add(r,'vehicle_delivery',r.deliveryCompletedAt||r.deliveredAt,r.deliveredBy);add(r,'vehicle_reception',r.receptionCompletedAt||r.receptionAt||r.returnedAt,r.receivedBy);}
 for(const r of lodgings){add(r,'lodging_delivery',r.checkInDoneAt,r.checkInBy);add(r,'lodging_cleaning',r.cleaningCompletedAt||r.checkOutDoneAt,r.cleaningBy||r.checkOutBy);}
 for(const r of cleanings)add(r,'lodging_cleaning',r.completedAt,r.completedBy,r.completedByRole);
 for(const r of receptions)add(r,'vehicle_reception',r.createdAt,r.createdByName,r.createdByRole);
 for(const r of tasks)if(r.status==='Completada')add(r,r.operationType in CLOSURE_FIELDS?r.operationType:'hr_task',r.completedAt,r.completedBy,r.completedByRole);
 const records=[...reservations,...lodgings];
 for(const record of records){
  const reservationId=record.id||record.reservationId;
  for(const [operation,reopening] of Object.entries(record.operationalReopenings||{})){
   const row=rows.get(`${operation}|${reservationId}`);
   if(row){row.reopening=reopening;row.isReopened=reopening.status==='pending';}
  }
  for(const event of record.operationalReopenHistory||[]){
   const current=rows.get(`${event.operation}|${reservationId}`),old=event.previousClosure;
   if(!old?.closedAt||current?.closedAt===old.closedAt)continue;
   const id=`${event.operation}|${reservationId}|history|${event.id}`;
   rows.set(id,{...current,id,reservationId,operation:event.operation,label:OPERATION_LABELS[event.operation],assetName:record.vehicleName||record.accommodationName||current?.assetName||'',customerName:record.customerName||'',closedAt:old.closedAt,actorName:old.actorName||'No registrado',actorUid:old.actorUid||'',actorEmail:old.actorEmail||'',actorRole:old.actorRole||'',source:old.source||'histórico',responsible:old.responsible||'',reopening:event,isReopened:false,archived:true});
  }
 }
 return [...rows.values()].sort((a,b)=>String(b.closedAt).localeCompare(String(a.closedAt)));
}
export function closureDateLabel(value) {
 const date=new Date(value);return Number.isNaN(date.getTime())?'No registrada':new Intl.DateTimeFormat('es-VE',{timeZone:'America/Caracas',day:'2-digit',month:'2-digit',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true}).format(date);
}
export function closureMonth(value) {
 const date=new Date(value);if(Number.isNaN(date.getTime()))return '';
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Caracas',year:'numeric',month:'2-digit'}).formatToParts(date);return `${parts.find(p=>p.type==='year').value}-${parts.find(p=>p.type==='month').value}`;
}
