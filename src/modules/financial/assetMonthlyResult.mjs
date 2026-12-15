const cents=value=>Number.isFinite(Number(value))?Math.round(Number(value)*100):0;
export function assetMonthlyResult({grossService=0,rentalNet=0,commission=0,depositCharges=0,expenses=0}={}) {
 const gross=cents(grossService),seller=cents(commission),deductions=cents(depositCharges),cost=cents(expenses);
 const net=gross-seller+deductions;
 return {grossServiceIncome:gross/100,rentalNetIncome:cents(rentalNet)/100,
  commissionExpense:seller/100,otherServiceIncome:(gross-seller-cents(rentalNet))/100,
  depositChargeIncome:deductions/100,netAssetIncome:net/100,assetExpenses:cost/100,
  operatingResult:(net-cost)/100};
}
