const amount=value=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0;
const round=value=>Math.round((value+Number.EPSILON)*100)/100;
export function rentalCommissionBase(total,record={}) {
 const lodging=Boolean(record.accommodationId||record.lodgingId||record.propertyId||record.module==='Alojamientos');
 const wash=lodging?amount(record.cleaningFee):amount(record.washVacuumFee??record.vehicleWashVacuumFee??record.lavadoAspirado);
 const delivery=amount(record.vehicleDeliveryFee??record.deliveryFee??record.transferFee);
 return round(Math.max(0,amount(total)-wash-delivery));
}
export function rentalCommission(total,record,percent) {
 return round(rentalCommissionBase(total,record)*Math.min(100,amount(percent))/100);
}
export function commissionWasPaid(record={}) {
 return record.commissionPaid===true||record.commissionPaymentStatus==='Pagado';
}
export function commissionDueAmount(total,record,percent) {
 if(record.commissionWaived)return 0;
 // Paid commissions are historical transactions, never retroactive estimates.
 if(commissionWasPaid(record))return round(amount(record.commissionPaidAmountUsd??record.sellerCommission));
 return rentalCommission(total,record,percent);
}
export function rentalNetAfterCommission(total,record,commission) {
 return round(rentalCommissionBase(total,record)-amount(commission));
}
