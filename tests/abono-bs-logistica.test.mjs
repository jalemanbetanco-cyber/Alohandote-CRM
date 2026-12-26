import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const src=fs.readFileSync('src/App.jsx','utf8').replaceAll('\r\n','\n');
const context=vm.createContext({});
for(const k of ['num','totalServiceBs','amountBsForRecord','effectiveEuroRate','paymentBucket','normalizeStatus','normalizePaymentHistory','paymentHistoryTotals','storedPaidUsd','storedPaidBs','paymentAmountUsdForRecord','paymentAmountBsForRecord','isBsPaymentMethod','normalizeResellerCustomerPayments','resellerCustomerPaymentTotals','isResellerReservation','isResellerRole','alohandoteReceivableTarget','pendingAmount','rentalReceiptMatch','rentalTaskBalance','rentalReceiptSummary']){
 const i=src.indexOf('\nfunction '+k+'(');assert.ok(i>=0,k);
 vm.runInContext(src.slice(i,src.indexOf('\n}',i)+2),context);
}
context.euroRateValue=(rates,fallback)=>Number(fallback)||0;
context.normalizeRole=r=>String(r||'').toLowerCase();
const base={id:'r1',vehicleId:'auto',status:'reserved',totalAmount:150,amount:0,customerName:'Prueba',paymentMethod:'$ Efectivo'};
const check=props=>context.rentalReceiptSummary({...base,...props},null);
const bs={paymentMethod:"Pago en Bs",amount:1,amountBs:1,bcvEuroRate:500,totalAmountBs:75000,depositAmount:100};
const saldo=p=>context.rentalTaskBalance(p,check(p),true);
test("1 Bs se conserva con equivalente redondeado",()=>{const r=check(bs);assert.equal(r.receivedBs,1);assert.equal(r.pendingBs,74999);assert.equal(r.state,"due");assert.equal(saldo(bs).total,250)});
test("1 Bs en historial con equivalente en cero",()=>{const p={...bs,paymentHistory:[{method:"Bs",amountBs:1,rawAmount:1,amountUsd:0,bcvEuroRate:500}]};assert.equal(check(p).pendingBs,74999);assert.equal(saldo(p).total,250)});
test("sin tasa, con total congelado",()=>assert.equal(check({...bs,bcvEuroRate:""}).pendingBs,74999));
test("sin equivalencia verificable no indica pagado",()=>assert.equal(check({...bs,bcvEuroRate:"",totalAmountBs:""}).state,"review"));
test("abono de un centavo USD",()=>assert.equal(saldo({...bs,bcvEuroRate:100,totalAmountBs:15000}).total,249.99));
test("suma del depósito parcial",()=>assert.equal(saldo({...bs,securityDepositAmountUsd:70}).total,180));
test("pago en USD y 1 Bs",()=>assert.equal(saldo({...bs,paymentHistory:[{method:"Bs",amountBs:1,bcvEuroRate:500},{method:"Efectivo",amountUsd:50}]}).total,200));
test("el abono no se duplica",()=>assert.equal(check({...bs,paymentHistory:[{id:"a",method:"Bs",rawAmount:1},{id:"a",method:"Bs",rawAmount:1}]}).receivedBs,1));
test("depósito no informado",()=>assert.equal(saldo({...bs,depositAmount:""}).total,null));
test("PDF disponible con revisión",()=>{assert.ok(src.includes("onPrint(record,{info,balance})"));assert.ok(src.includes('totalValue: review ? "Por conciliar"'));});
