import {vehicleSchedule} from './rentalIntervals.mjs';
import {vehicleMatches} from './commercialPreferences.mjs';
import {carCapacity} from '../catalog/vehicleCore.mjs';
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const dateOk=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const timeOk=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const carTimestamp=(date,time)=>Date.parse(date+'T'+time+':00-04:00');
export function carTimeParts(text){return [...String(text).matchAll(/\b(\d{1,2})(?::(\d{2}))\s*(am|pm|a\.\s*m\.|p\.\s*m\.)?|\b(\d{1,2})\s*(am|pm)\b/gi)].map(m=>{let h=Number(m[1]||m[4]),suffix=(m[3]||m[5]||'').replace(/[.\s]/g,'').toLowerCase();if(suffix&&(h<1||h>12))return '';if(suffix)h=h%12+(suffix==='pm'?12:0);const time=String(h).padStart(2,'0')+':'+(m[2]||'00');return timeOk(time)?time:'';}).filter(Boolean);}
export function carRequest(data,now=new Date()){
 const {startDate,endDate,deliveryTime,returnTime}=data;
 if(!dateOk(startDate)||!dateOk(endDate)||!timeOk(deliveryTime)||!timeOk(returnTime))throw Error('Revisa las fechas y horas de recepción y devolución.');
 const start=carTimestamp(startDate,deliveryTime),end=carTimestamp(endDate,returnTime);
 if(start<new Date(now).getTime())throw Error('La fecha y hora de recepción no pueden haber pasado.');
 if(end<=start)throw Error('La devolución debe ser posterior a la recepción.');
 // Bill elapsed calendar days; the return date does not add another rental day.
 // Same-day rentals retain the one-day minimum. Hours still validate chronology.
 const days=Math.max(1,Math.round((Date.parse(endDate+'T00:00:00Z')-Date.parse(startDate+'T00:00:00Z'))/86400000));
 const people=Number(data.carPassengers||data.people||1);
 if(!Number.isInteger(people)||people<1||people>100)throw Error('Indícame una cantidad válida de pasajeros.');
 const transmission=['automatic','manual','any'].includes(data.transmissionPreference)?data.transmissionPreference:'any';
 const transmissionFallback=['automatic','manual'].includes(data.transmissionFallback)&&data.transmissionFallback!==transmission?data.transmissionFallback:'';
 const rawModel=typeof data.modelPreference==='string'?data.modelPreference.slice(0,60):'';
 // A generic request for an economical car is not a make/model filter.
 const modelWords=norm(rawModel).replace(/[^a-z0-9 ]/g,' ').trim();
 const modelPreference=/^(?:(?:un|una|el|la|vehiculo|vehiculos|carro|carros|auto|autos|coche|coches|modelo|economico|economica|economicos|economicas|barato|barata|baratos|baratas|automatico|automatica|sincronico|sincronica|manual|de|bajo|costo|mas)\s*)+$/.test(modelWords)?'':rawModel;
 const travelRequest=data.travelRequest===true,travelDestination=travelRequest?String(data.travelDestination||'').slice(0,80):'';
 const b=data.carBudget,budget=!travelRequest&&b?.currency==='EUR'&&['unit','total'].includes(b.scope)&&Number.isFinite(b.amount)&&b.amount>0?b:null;
 return {startDate,endDate,deliveryTime,returnTime,days,people,transmission,transmissionFallback,modelPreference,travelRequest,travelDestination,budget};
}
export const rentable=a=>(a.operationalRole||'rental')==='rental'&&a.rentable!==false&&a.commercialCalendarVisible!==false&&a.active!==false;
export const carFee=a=>Number(a.washVacuumFee??a.vehicleWashVacuumFee??a.lavadoAspirado??0);
export function carRows(assets,records,transfers,q,{isNonBlockingShortMaintenance=()=>false}={}){
 return assets.filter(rentable).filter(a=>carCapacity(a)>=q.people&&vehicleMatches(a,q)).filter(a=>!q.budget||(q.budget.scope==='unit'?Number(a.dailyRentalRate):Number(a.dailyRentalRate)*q.days+carFee(a))<=q.budget.amount).map(a=>{
  const schedule=vehicleSchedule(a.id,records,transfers,q,{isNonBlockingShortMaintenance});
  return {...a,available:schedule.available,availabilityUncertain:schedule.uncertain,totalPrice:Math.round((Number(a.dailyRentalRate)*q.days+carFee(a))*100)/100};
 }).sort((a,b)=>a.totalPrice-b.totalPrice||String(a.id).localeCompare(String(b.id)));
}
