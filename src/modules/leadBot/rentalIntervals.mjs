// Shared availability contract for CRM and WhatsApp. All times mean Venezuela (UTC-04).
const DAY=86400000;
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const dateOk=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export const rentalTimeOk=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v||'');
const stamp=(d,t)=>Date.parse(d+'T'+t+':00-04:00');
const dayStart=d=>dateOk(d)?stamp(d,'00:00'):NaN;
export function requestedRentalInterval(q={}){
 if(!dateOk(q.startDate)||!dateOk(q.endDate)||!rentalTimeOk(q.deliveryTime)||!rentalTimeOk(q.returnTime))return null;
 const start=stamp(q.startDate,q.deliveryTime),end=stamp(q.endDate,q.returnTime);
 return end>start?{start,end}:null;
}
export const reservationReleased=r=>['cancelled','canceled','cancelada','cancelado','anulada','anulado','anulada / devolucion','anulacion','devolucion'].includes(norm(r.status))||!!(r.cancelledAt||r.refundAt||r.receivableClosed||r.calendarReleased||r.cancellationType==='annulment_refund');
const maintenance=r=>['maintenance','mantenimiento','correctivo','preventivo'].includes(norm(r.status));
function rentalRecordInterval(r){
 const sd=String(r.startDate||r.deliveryDate||'').slice(0,10),ed=String(r.endDate||r.returnDate||'').slice(0,10);
 if(!dateOk(sd)||!dateOk(ed)||ed<sd)return null;
 // Maintenance and legacy/incomplete hours retain full-day protection.
 if(maintenance(r))return {start:dayStart(sd),end:dayStart(ed)+DAY};
 const st=r.deliveryTime||r.startTime,et=r.returnTime||r.endTime;
 if(!rentalTimeOk(st)||!rentalTimeOk(et))return {start:dayStart(sd),end:dayStart(ed)+DAY};
 const start=stamp(sd,st),end=stamp(ed,et);
 return end>start?{start,end}:{start:dayStart(sd),end:dayStart(ed)+DAY};
}
const dateTime=v=>{
 const s=String(v||'').trim();
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)||!dateOk(s.slice(0,10))||!rentalTimeOk(s.slice(11,16)))return NaN;
 return Date.parse(s+(/(?:Z|[+-]\d\d:\d\d)$/.test(s)?'':'-04:00'));
};
function transferRecordInterval(r){
 const start=dateTime(r.startDateTime),end=dateTime(r.endDateTime);
 if(Number.isFinite(start)&&Number.isFinite(end)&&end>start)return {start,end};
 const sd=String(r.startDateTime||'').slice(0,10),ed=String(r.endDateTime||r.startDateTime||'').slice(0,10);
 if(!dateOk(sd)||!dateOk(ed)||ed<sd)return null;
 return {start:dayStart(sd),end:dayStart(ed)+DAY};
}
const overlap=(a,b)=>!a||!b||a.start<b.end&&a.end>b.start;
export function vehicleSchedule(vehicleId,records,transfers,q,{isNonBlockingShortMaintenance=()=>false}={}){
 const id=String(vehicleId||''),request=requestedRentalInterval(q);
 if(!request||!id)return {available:false,uncertain:true,conflicts:[],transferConflicts:[]};
 const relevant=(records||[]).filter(r=>!reservationReleased(r)&&!(maintenance(r)&&isNonBlockingShortMaintenance(r)));
 const matches=relevant.filter(r=>String(r.vehicleId||'')===id&&overlap(rentalRecordInterval(r),request));
 const unknown=relevant.filter(r=>!String(r.vehicleId||'').trim()&&overlap(rentalRecordInterval(r),request));
 const transferConflicts=(transfers||[]).filter(r=>String(r.logisticsVehicleId||'')===id&&(r.serviceType==='transfer'||!r.serviceType)&&!['cotizacion','cancelada','cancelado','cancelled','canceled'].includes(norm(r.status))&&overlap(transferRecordInterval(r),request));
 return {available:!matches.length&&!unknown.length&&!transferConflicts.length,uncertain:unknown.length>0,conflicts:matches,transferConflicts};
}
