// Proyección comercial explícita; no copia cierres ni movimientos de caja.
const fields = [
 'customerIdType','email','customerNationality','customerCivilStatus','contractCity',
 'deliveryTime','returnTime','approxKm','additionalKmPurchased','dailyKmLimit',
 'includedKm','authorizedKm','rentalDays','dailyRate','pricePerKm','washVacuumFee',
 'bcvEuroRate','totalAmountBs','note','licenseDoc','idDoc',
 'resellerChannel','salesChannelType','resellerNetDailyRate','resellerNetTotalUsd',
 'alohandoteReceivableUsd','resellerMarginUsd','resellerPricingManual',
 'vehicleOwnershipType','allyProfitMode','allyProfitValue','alohandoteIncomeUsd'
];
export function carQuoteSnapshot(draft, locations) {
 const snapshot={quoteSnapshotVersion:166,...locations};
 for(const key of fields) if(draft[key]!==undefined) snapshot[key]=draft[key];
 return snapshot;
}
