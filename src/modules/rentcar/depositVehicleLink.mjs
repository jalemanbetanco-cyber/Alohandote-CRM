export const reservationKey = row => String(row?.__docId || row?.id || "");
const key = value => String(value || "");

export function depositCanFollowVehicle(deposit, reservationId) {
  if (key(deposit.reservationId) !== key(reservationId)) return false;
  if (deposit.settledAt || deposit.refundedAt || /^(anulado|devuelto|retenido|liquidado)/i.test(deposit.status || "")) return false;
  return deposit.custodyOpen !== false || (deposit.status === "Pendiente" && !Number(deposit.amountUsd));
}

export function depositVehiclePatch(deposit, reservationId, vehicleId, now) {
  if (!vehicleId || !depositCanFollowVehicle(deposit, reservationId) || key(deposit.vehicleId) === key(vehicleId)) return null;
  return {vehicleId: key(vehicleId), updatedAt: now};
}

export function settlementVehicleLink(deposit, parent, draft) {
  if (
    key(deposit.reservationId) !== key(draft.reservationId) ||
    key(deposit.vehicleId) !== key(draft._depositVehicleId) ||
    (parent && (reservationKey(parent) !== key(draft.reservationId) || key(parent.vehicleId) !== key(draft.vehicleId))) ||
    (!parent && draft._reservationAvailable)
  ) {
    throw new Error("La garantía o su reserva cambió mientras estaba abierta. Vuelve a abrir la liquidación.");
  }
  return key(parent?.vehicleId || deposit.vehicleId);
}

export function reservationTransferPatch(payload, current, now) {
  // La reserva puede haberse actualizado al registrar o liquidar la garantía.
  // Un intercambio de vehículo no debe sobrescribir el estado de custodia.
  const patch = Object.fromEntries(Object.entries(payload).filter(([field]) => !field.startsWith("securityDeposit")));
  const createdAt = current.createdAt || current.creationDate || payload.createdAt || now;
  return {...patch, createdAt, creationDate: current.creationDate || current.createdAt || payload.creationDate || createdAt, updatedAt: now, modifiedAt: now};
}
