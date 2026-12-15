export function depositApplicationPatch(deposit,reservation,{amount,reason,expectedAmount,uid,email,name,now}) {
 const value=Number(amount),old=Number(deposit.reservationAppliedDepositAmountUsd||0);
 if(deposit.custodyOpen!==false||deposit.status==='Anulado')throw new Error('Solo puedes clasificar garantías ya liquidadas.');
 if(Math.abs(old-Number(expectedAmount||0))>0.001)throw new Error('Otro usuario modificó esta aplicación. Vuelve a abrirla.');
 if(!reservation||String(reservation.id||reservation.__docId||'')!==String(deposit.reservationId||''))throw new Error('No se encontró la reserva vinculada.');
 if(deposit.vehicleId&&String(deposit.vehicleId)!==String(reservation.vehicleId||''))throw new Error('La garantía y la reserva corresponden a vehículos distintos.');
 const max=Math.min(Number(deposit.retainedAmountUsd)||0,Number(reservation.totalAmount||reservation.totalUsd)||0);
 if(!Number.isFinite(value)||value<0||value>max+0.001)throw new Error(`El importe debe estar entre 0 y ${max.toFixed(2)} USD, sin superar la retención ni el total de la reserva.`);
 if(String(reason||'').trim().length<10)throw new Error('Describe por qué el importe ya está incluido en la reserva.');
 const rounded=Math.round(value*100)/100;
 if(Math.abs(rounded-old)<0.001)return null;
 return {reservationAppliedDepositAmountUsd:rounded,
  depositApplicationAudit:[...(Array.isArray(deposit.depositApplicationAudit)?deposit.depositApplicationAudit:[]),{previousAmountUsd:old,amountUsd:rounded,reason:String(reason).trim(),uid:uid||'',email:email||'',name:name||'',at:now}],
  depositApplicationUpdatedAt:now,depositApplicationUpdatedBy:uid||''};
}
