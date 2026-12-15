const cents=value=>Number.isFinite(Number(value))?Math.max(0,Math.round(Number(value)*100)):0;
const number=value=>Number(value)||0;
export function depositIncomeRows(deposits=[],reservations=[],vehicles=[]) {
 const reservationById=new Map(reservations.map(row=>[String(row.id||row.__docId||''),row]));
 const vehicleById=new Map(vehicles.map(row=>[String(row.id),row]));
 return deposits.flatMap(deposit=>{
  if(deposit.status==='Anulado'||deposit.custodyOpen===true||(!deposit.settledAt&&deposit.custodyOpen!==false))return [];
  const reservation=reservationById.get(String(deposit.reservationId||''))||{};
  const assetId=String(deposit.vehicleId||reservation.vehicleId||''),asset=vehicleById.get(assetId)||{};
  const retained=cents(deposit.retainedAmountUsd);let available=retained,allocatedBs=0;
  const retainedBs=cents(deposit.retainedAmountBs);
  let includedAvailable=Math.min(retained,cents(deposit.reservationAppliedDepositAmountUsd));
  const lines=(Array.isArray(deposit.deductions)?deposit.deductions:[]).map((line,index)=>({...line,index,charge:cents(line.amount)})).filter(line=>line.charge>0);
  const total=lines.reduce((sum,line)=>sum+line.charge,0);
  if(retained>total)lines.push({index:'manual',type:'Retención adicional de garantía',description:deposit.settlementNotes||'',charge:retained-total});
  // Legacy guarantees without deduction details remain visible as a single row.
  return lines.map(line=>{
   const covered=Math.min(available,line.charge);available-=covered;
   const included=Math.min(includedAvailable,covered);includedAvailable-=included;
   const incomeCharge=line.charge-included;
   const cumulativeBs=retained?Math.round(retainedBs*(retained-available)/retained):0;
   const coveredBs=(cumulativeBs-allocatedBs)/100;allocatedBs=cumulativeBs;
   const category=line.type==='Exceso de kilometraje'?'Exceso de kilómetros':line.type==='Combustible faltante'?'Cargo por combustible faltante':line.type||'Retención de garantía';
   return {id:`security-deposit-retention-${deposit.id||deposit.__docId}-${line.index}`,date:String(deposit.settledAt||deposit.updatedAt||'').slice(0,10),type:'Ingreso',category,module:'Renta Car',description:`${deposit.customerName||reservation.customerName||'Cliente'} · ${category}${line.description?' · '+line.description:''}`,amount:incomeCharge/100,rawAmount:incomeCharge/100,reservationIncludedAmountUsd:included/100,additionalCoveredAmountUsd:(covered-included)/100,coveredAmountUsd:covered/100,pendingAmountUsd:(line.charge-covered)/100,amountBsManual:deposit.currency==='Bs'?Math.round(incomeCharge/100*number(deposit.bcvEuroRate)*100)/100:0,coveredAmountBs:coveredBs,bcvEuroRate:deposit.bcvEuroRate||'',method:deposit.method||deposit.originalMethod||'',status:deposit.status||'Liquidado',responsible:deposit.settledByName||'',sourceId:deposit.reservationId||'',sourceType:'securityDepositDeduction',depositId:deposit.id||deposit.__docId,assetType:'Vehículo',assetId,assetName:asset.name||deposit.vehicleName||reservation.vehicleName||'',quantity:number(line.quantity),unitRate:number(line.unitRate),originalAmount:number(line.originalAmount??line.amount),originalCurrency:line.amountCurrency||'USD',isSecurityDepositRetention:true,nonCashReclassification:true};
  });
 });
}
export function additionalDepositReceivable(deposit,rows,{now,responsible='',uid='',email=''}={}) {
 const pending=rows.filter(row=>row.pendingAmountUsd>0),amount=pending.reduce((sum,row)=>sum+cents(row.pendingAmountUsd),0)/100;
 if(!amount)return null;
 const categories=[...new Set(pending.map(row=>row.category))];
 return {date:String(now||deposit.settledAt||'').slice(0,10),transactionType:'Ingreso',type:'Ingreso',category:categories.length===1?categories[0]:'Cargos adicionales de Renta Car',financialNature:'Ingreso operativo',costCenter:'Renta Car',beneficiary:deposit.customerName||'',description:'Saldo pendiente de liquidación · '+pending.map(row=>`${row.category}: USD ${row.pendingAmountUsd.toFixed(2)}`).join(' · '),amount:String(amount),amountUsd:String(amount),currency:'USD',paymentMethod:'$ Efectivo',expenseStatus:'Por pagar',assetType:'Vehículo',assetId:pending[0].assetId,sourceType:'securityDepositAdditionalReceivable',sourceReservationId:deposit.reservationId||'',sourceDepositId:deposit.id||deposit.__docId||'',depositIncomeVersion:161,chargeBreakdown:pending.map(row=>({category:row.category,amountUsd:row.pendingAmountUsd})),responsible,createdByUid:uid,createdByEmail:email,createdByName:responsible};
}
