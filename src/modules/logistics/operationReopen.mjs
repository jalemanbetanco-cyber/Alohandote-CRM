import {CLOSURE_FIELDS} from './operationAudit.mjs';
export function isOperationReopened(record={},operation='') {return record.operationalReopenings?.[operation]?.status==='pending';}
export function reopenedOperationWithinWindow(record={},tomorrow=''){
 return Object.keys(CLOSURE_FIELDS).some(operation=>{
  const date=String(operation.endsWith('delivery')?record.startDate||record.deliveryDate||'':record.endDate||record.returnDate||'').slice(0,10);
  return isOperationReopened(record,operation)&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&date<=tomorrow;
 });
}
export function matchesOperationalTask(task={},reservationId='',operation=''){
 if(String(task.reservationId||task.sourceId||'')!==String(reservationId))return false;
 if(task.operationType)return task.operationType===operation;
 const text=`${task.title||''} ${task.module||''}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const words={vehicle_delivery:['entrega','entregar','delivery'],vehicle_reception:['recepcion','recibir','devolucion','retorno'],lodging_delivery:['check-in','checkin','entrega alojamiento'],lodging_cleaning:['limpieza','check-out','checkout','recibir alojamiento']};
 return (words[operation]||[]).some(word=>text.includes(word));
}
export function buildOperationReopen({record={},operation='',reason='',actor={},expectedClosedAt='',previousClosure=null}={}){
 if(!CLOSURE_FIELDS[operation])throw new Error('Esta tarea no admite reapertura desde este historial.');
 const motive=String(reason).trim();if(motive.length<3)throw new Error('Escribe el motivo de la reapertura.');
 if(!actor.actorUid)throw new Error('Inicia sesión para reabrir la tarea.');
 if(isOperationReopened(record,operation))throw new Error('La tarea ya está reabierta y pendiente.');
 if(/cancel|anulad/i.test(String(record.status||''))||record.cancelledAt||record.refundAt||record.calendarReleased)throw new Error('No se puede reabrir una tarea de una reserva anulada o liberada.');
 const prior=record[CLOSURE_FIELDS[operation]]||previousClosure;
 if(!prior?.closedAt)throw new Error('No se encontró el cierre original. Actualiza el historial.');
 if(record[CLOSURE_FIELDS[operation]]?.closedAt&&expectedClosedAt&&record[CLOSURE_FIELDS[operation]].closedAt!==expectedClosedAt)throw new Error('El cierre cambió. Actualiza el historial antes de reabrirlo.');
 const event={id:`${operation}|${record.id||''}|${actor.closedAt}`,operation,reason:motive,reopenedAt:actor.closedAt,reopenedByUid:actor.actorUid,reopenedByName:actor.actorName,reopenedByEmail:actor.actorEmail,reopenedByRole:actor.actorRole,previousClosure:{...prior}};
 return {event,patch:{operationalReopenings:{...(record.operationalReopenings||{}),[operation]:{...event,status:'pending'}},operationalReopenHistory:[...(record.operationalReopenHistory||[]),event],updatedAt:actor.closedAt}};
}
