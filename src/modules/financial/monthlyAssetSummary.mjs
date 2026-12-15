const cents=value=>Number.isFinite(Number(value))?Math.round(Number(value)*100):0;
export function monthlyAssetSummary(entries=[]) {
 const unique=new Map(entries.map(entry=>[String(entry.vehicleId),entry]));
 const sum=field=>[...unique.values()].reduce((total,entry)=>total+cents(entry.result[field]),0)/100;
 const earned=sum('netAssetIncome'),expenses=sum('assetExpenses');
 return {earned,expenses,operatingResult:(cents(earned)-cents(expenses))/100,
  grossIncome:sum('grossServiceIncome'),commissions:sum('commissionExpense'),depositCharges:sum('depositChargeIncome'),
  assets:[...unique.values()].map(entry=>({vehicleId:entry.vehicleId,name:entry.name,...entry.result}))};
}
