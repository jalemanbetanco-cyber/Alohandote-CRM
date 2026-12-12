// Reglas hoteleras extraídas del CRM: noches [entrada, salida).
const toISODate=d=>d.toISOString().slice(0,10);
function normalizeStatus(value) {
  const raw = String(value || "")
    .trim()
    .toLowerCase();
  if (
    [
      "cancelled",
      "canceled",
      "cancelada",
      "cancelado",
      "anulada",
      "anulado",
      "anulada / devolución",
      "anulacion",
      "anulación",
      "devolucion",
      "devolución",
    ].includes(raw)
  )
    return "cancelled";
  if (
    [
      "returned",
      "devuelto",
      "devuelta",
      "completado",
      "completada",
      "finalizado",
      "finalizada",
      "cerrado",
      "cerrada",
    ].includes(raw)
  )
    return "returned";
  if (
    ["maintenance", "mantenimiento", "correctivo", "preventivo"].includes(raw)
  )
    return "maintenance";
  if (
    [
      "pending",
      "pre-reserva",
      "prereserva",
      "pre reserva",
      "no disponible",
      "nodisponible",
      "bloqueado",
    ].includes(raw)
  )
    return "pending";
  if (["reserved", "reservado", "reservada", "reserva"].includes(raw))
    return "reserved";
  return "reserved";
}
function isReservationReleasedFromCalendar(item = {}) {
  return (
    normalizeStatus(item.status) === "cancelled" ||
    Boolean(
      item.cancelledAt ||
        item.refundAt ||
        item.calendarReleased ||
        item.cancellationType === "annulment_refund",
    )
  );
}
function isIcalImportedRecord(item = {}) {
  const channel = String(item?.channel || "").toLowerCase();
  const note = String(item?.note || item?.notes || "").toLowerCase();
  const customer = String(item?.customerName || "").toLowerCase();
  const source = String(item?.source || item?.sourceType || "").toLowerCase();
  return (
    source === "ical" ||
    channel.includes("ical") ||
    channel.includes("airbnb") ||
    channel.includes("booking") ||
    note.includes("ical") ||
    note.includes("airbnb") ||
    note.includes("booking") ||
    customer.includes("airbnb") ||
    customer.includes("not available") ||
    Boolean(item?.externalUid)
  );
}
function lodgingAvailabilityOverlaps(
  record = {},
  requestedStart,
  requestedEnd,
) {
  const availabilityDateKey = (value) => {
    if (!value) return "";
    if (typeof value?.toDate === "function")
      return toISODate(value.toDate());
    if (typeof value === "object" && Number.isFinite(value.seconds))
      return toISODate(new Date(value.seconds * 1000));
    if (value instanceof Date) return toISODate(value);
    const raw = String(value).trim();
    const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    const localMatch = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
    if (localMatch)
      return `${localMatch[3]}-${localMatch[2].padStart(2, "0")}-${localMatch[1].padStart(2, "0")}`;
    return "";
  };
  const existingStart = availabilityDateKey(
    record.startDate ||
      record.checkInDate ||
      record.checkIn ||
      record.arrivalDate ||
      "",
  );
  const existingEnd = availabilityDateKey(
    record.endDate ||
      record.checkOutDate ||
      record.checkOut ||
      record.departureDate ||
      "",
  );
  const searchStart = availabilityDateKey(requestedStart);
  const searchEnd = availabilityDateKey(requestedEnd);
  if (!existingStart || !existingEnd || !searchStart || !searchEnd)
    return false;

  // Regla hotelera por noches: [entrada, salida). Cualquier noche coincidente
  // bloquea el activo; una salida sí puede coincidir con la próxima entrada.
  return existingStart < searchEnd && existingEnd > searchStart;
}
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const urlKey=v=>String(v||'').trim().replace(/\/$/,'').toLowerCase();
export function recordMatches(a,r){
 if([r.accommodationId,r.lodgingId,r.propertyId].filter(Boolean).map(String).includes(String(a.id)))return true;
 const source=urlKey(r.icalSourceUrl||r.icalUrl||r.sourceUrl||r.url);
 if(source&&[a.icalUrl,...(Array.isArray(a.icalUrls)?a.icalUrls:[])].some(u=>u&&urlKey(u)===source))return true;
 const key=norm(r.icalSourceKey||r.externalUid||r.uid);
 if(key&&[a.id,a.name,a.residence].some(v=>v&&key.includes(norm(v))))return true;
 const name=norm(r.accommodationName||r.propertyName||r.assetName||r.title);
 if(name&&!['alojamiento','airbnb (not available)','reserved'].includes(name)&&[a.name,a.residence].some(v=>v&&(norm(v).includes(name)||name.includes(norm(v)))))return true;
 const haystack=norm(`${r.note||''} ${r.description||''} ${r.channel||''} ${r.customerName||''} ${r.summary||''}`);
 return !!haystack&&[a.name,a.residence].some(v=>v&&haystack.includes(norm(v)));
}
export function lodgingRows(assets,records,query){
 // A live block with no identifiable property cannot be safely assigned: review manually.
 const assetIds=new Set(assets.map(asset=>String(asset.id)));
 const linkedIdsByRecord=new Map();
 const unknown=new Set();
 for(const record of records){
  if(isReservationReleasedFromCalendar(record))continue;
  // A recognized property ID takes precedence over a shared residence name.
  const linkedIds=[record.accommodationId,record.lodgingId,record.propertyId]
   .filter(Boolean).map(String).filter(id=>assetIds.has(id));
  if(linkedIds.length)linkedIdsByRecord.set(record,new Set(linkedIds));
  else if(!assets.some(asset=>recordMatches(asset,record)))unknown.add(record);
 }
 return assets.filter(a=>a.active!==false&&Number(a.maxCapacity)>=query.people).map(a=>{
  const matches=record=>{
   const linkedIds=linkedIdsByRecord.get(record);
   return linkedIds?linkedIds.has(String(a.id)):unknown.has(record)||recordMatches(a,record);
  };
  const conflicts=records.filter(matches).filter(r=>!isReservationReleasedFromCalendar(r)).filter(r=>{
   // Conservative: malformed blocks and all maintenance require human review.
   const start=r.startDate||r.checkInDate||r.checkIn||r.arrivalDate;
   const end=r.endDate||r.checkOutDate||r.checkOut||r.departureDate;
   if(!start||!end)return true;
   if(!lodgingAvailabilityOverlaps(r,'1000-01-01','9999-12-31'))return true;
   return lodgingAvailabilityOverlaps(r,query.startDate,query.endDate);
  });
  const nightlyRate=Number(a.nightlyRate),cleaningFee=Number(a.cleaningFee??0);
  return {...a,available:!conflicts.length,nightlyRate,cleaningFee,totalPrice:Math.round((nightlyRate*query.nights+cleaningFee)*100)/100};
 }).sort((a,b)=>a.totalPrice-b.totalPrice||String(a.id).localeCompare(String(b.id)));
}
