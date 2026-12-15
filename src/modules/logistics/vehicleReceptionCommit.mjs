export function receptionWriteId(reservationId='',cycle='',fallback=''){
 const safe=value=>encodeURIComponent(String(value)).replace(/\./g,'%2E');
 return reservationId?`vehicle-reception-${safe(reservationId)}-${safe(cycle||'initial')}`:`vehicle-reception-${safe(fallback)}`;
}
export function receptionSaveError(error={}){
 const code=String(error?.code||'');
 if(code.includes('permission-denied'))return 'Firebase rechazó el guardado por permisos. La recepción y el gasto no se confirmaron. Solicita revisar el acceso de Logística a los registros operativos y al gasto de lavado.';
 if(code.includes('unavailable')||code.includes('deadline-exceeded'))return 'No se pudo confirmar el guardado por conexión. Revisa Internet e intenta de nuevo; se reutilizará el mismo registro para evitar duplicados.';
 return error?.message||'No se pudo guardar la recepción. Intenta de nuevo.';
}
export async function commitVehicleReception({db,sdk,plan}){
 const {doc,collection,runTransaction}=sdk;
 const vehicleRef=doc(db,'vehicles',plan.vehicleId);
 const reservationRef=plan.reservationId?doc(db,'reservations',plan.reservationId):null;
 const receiptRef=doc(db,'vehicleCheckins',plan.receiptId);
 const taskRefs=(plan.tasks||[]).map(task=>doc(db,'hrTasks',task.id));
 const auditRef=doc(collection(db,'auditLogs'));
 return runTransaction(db,async transaction=>{
  // Read only operational documents. The Logística profile does not need a financial query.
  const vehicle=await transaction.get(vehicleRef);
  const reservation=reservationRef?await transaction.get(reservationRef):null;
  const receipt=await transaction.get(receiptRef);
  const taskSnapshots=await Promise.all(taskRefs.map(ref=>transaction.get(ref)));
  if(!vehicle.exists())throw new Error('No se encontró el vehículo. Actualiza la agenda.');
  if(reservationRef&&!reservation.exists())throw new Error('No se encontró la reserva vinculada. Actualiza la agenda.');
  const fresh=reservation?.data()||{};
  const pendingCycle=fresh.operationalReopenings?.vehicle_reception;
  if(receipt.exists()&&plan.idempotent&&pendingCycle?.status!=='pending'&&(!reservationRef||fresh.receptionCommitId===plan.receiptId))return {alreadySaved:true};
  if((plan.cycle||'')!==(pendingCycle?.status==='pending'?pendingCycle.reopenedAt||'':''))throw new Error('El estado de la recepción cambió. Actualiza la agenda antes de guardar.');
  if(/cancel|anulad/i.test(String(fresh.status||''))||fresh.cancelledAt||fresh.refundAt||fresh.calendarReleased)throw new Error('La reserva fue anulada o liberada. Actualiza la agenda.');
  const delivered=Number(fresh.deliveryKm||fresh.kmEntrega||plan.deliveryKm||0);
  if(Number(plan.deliveryKm)>0&&delivered!==Number(plan.deliveryKm))throw new Error('El kilometraje de entrega cambió. Actualiza la agenda antes de guardar.');
  if(delivered>Number(plan.receipt.currentKm))throw new Error('El kilometraje recibido no puede ser menor al kilometraje de entrega.');
  transaction.set(receiptRef,{...plan.receipt,createdAt:receipt.exists()?(receipt.data().createdAt||plan.now):plan.now},{merge:true});
  transaction.set(vehicleRef,plan.vehiclePatch,{merge:true});
  if(reservationRef){
   const reopenPatch=pendingCycle?.status==='pending'?{operationalReopenings:{...fresh.operationalReopenings,vehicle_reception:{...pendingCycle,status:'closed',closedAgainAt:plan.now}}}:{};
   transaction.set(reservationRef,{...plan.reservationPatch,...reopenPatch},{merge:true});
  }
  if(plan.expense){transaction.set(doc(db,'generalExpenses',plan.expense.id),plan.expense.payload,{merge:true});}
  taskRefs.forEach((ref,index)=>{const snap=taskSnapshots[index];if(snap.exists()&&snap.data().status!=='Cancelada'&&(!snap.data().operationType||snap.data().operationType==='vehicle_reception'))transaction.set(ref,plan.taskPatch,{merge:true});});
  transaction.set(auditRef,plan.audit);
  return {alreadySaved:false,reservation:fresh};
 });
}
