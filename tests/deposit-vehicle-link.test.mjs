import test from "node:test";
import assert from "node:assert/strict";
import { depositCanFollowVehicle, depositVehiclePatch, reservationTransferPatch, settlementVehicleLink } from "../src/modules/rentcar/depositVehicleLink.mjs";

const deposit = {id:"d1", reservationId:"r1", vehicleId:"anterior", amountUsd:100, receivedAmount:100, currency:"USD", method:"Zelle", custodyOpen:true};
const parent = {__docId:"r1", id:"id-historico", vehicleId:"reemplazo", securityDepositCustodyOpen:true};
const draft = {reservationId:"r1", vehicleId:"reemplazo", _reservationAvailable:true, _depositVehicleId:"anterior"};

test("mueve solo el vínculo del depósito recibido, conservando su identidad y sus importes",()=>{
  const patch = depositVehiclePatch(deposit,"r1","reemplazo","ahora");
  assert.deepEqual(patch,{vehicleId:"reemplazo",updatedAt:"ahora"});
  assert.equal(depositVehiclePatch({...deposit,...patch},"r1","reemplazo","después"),null);
  assert.equal(depositVehiclePatch(deposit,"otra","reemplazo","ahora"),null);
});
test("traslada un pendiente vacío y conserva históricos liquidados y anulados",()=>{
  assert.equal(depositCanFollowVehicle({...deposit,amountUsd:0,status:"Pendiente",custodyOpen:false},"r1"),true);
  for(const fields of [{custodyOpen:false},{status:"Anulado"},{status:"Devuelto"},{settledAt:"ayer"}]) {
    assert.equal(depositVehiclePatch({...deposit,...fields},"r1","reemplazo","ahora"),null);
  }
});
test("puede liquidar una garantía heredada contra el vehículo correcto de la misma reserva",()=>{
  assert.equal(settlementVehicleLink(deposit,parent,draft),"reemplazo");
});
test("rechaza cambios concurrentes de vehículo, reserva o pérdida de la reserva vinculada",()=>{
  for(const [row, reservation] of [
    [{...deposit,vehicleId:"otro"},parent], [{...deposit,reservationId:"r2"},parent],
    [deposit,{...parent,vehicleId:"otro"}], [deposit,{...parent,__docId:"r2"}], [deposit,null],
  ]) assert.throws(()=>settlementVehicleLink(row,reservation,draft),/cambió/);
});
test("mantiene el flujo previo para un depósito cuya reserva ya no existía al abrir",()=>{
  assert.equal(settlementVehicleLink(deposit,null,{...draft,_reservationAvailable:false,vehicleId:"anterior"}),"anterior");
});
test("editar el vehículo no pisa la custodia registrada ni la fecha original",()=>{
  const patch=reservationTransferPatch({vehicleId:"reemplazo",securityDepositCustodyOpen:false,securityDepositAmountUsd:"0"}, {...parent,createdAt:"original"},"ahora");
  assert.deepEqual(patch,{vehicleId:"reemplazo",createdAt:"original",creationDate:"original",updatedAt:"ahora",modifiedAt:"ahora"});
});
