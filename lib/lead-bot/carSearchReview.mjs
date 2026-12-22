import {requestedRentalInterval,vehicleSchedule} from '../../src/modules/leadBot/rentalIntervals.mjs';
import {rentable} from '../../src/modules/leadBot/carAvailabilityCore.mjs';
import {vehicleMatches} from '../../src/modules/leadBot/commercialPreferences.mjs';
import {carCapacity} from '../../src/modules/catalog/vehicleCore.mjs';

// Solo motivos internos. Nunca agrega vehículos al catálogo ni modifica precios.
export function explainCars({assets,records,transfers,query,settings,items,excluded,eligible,remembered}){
 const shown=new Set(items.map(a=>a.id));
 const candidates=new Set(eligible.map(a=>a.id));
 const prior=new Map(excluded.map(a=>[a.id,a.reason]));
 const result=[];
 for(const a of assets){
  if(shown.has(a.id)||!rentable(a))continue;
  const approval=settings.approved.find(x=>x.id===a.id);
  let reason=prior.get(a.id);
  if(!approval)reason='Sin autorización';
  else if(remembered&&remembered!==a.id)reason='Selección previa de otro vehículo';
  else if(carCapacity(a)<query.people)reason='Capacidad insuficiente';
  else if(!vehicleMatches(a,{transmission:query.transmission}))reason='Filtro de transmisión';
  else if(!vehicleMatches(a,{modelPreference:query.modelPreference}))reason='Filtro de modelo';
  else if(!reason&&!candidates.has(a.id)&&query.budget)reason='Revisar presupuesto';
  else if(!reason&&candidates.has(a.id)&&items.length>=settings.maxOptions)reason='Límite de opciones configurado ('+settings.maxOptions+')';
  const s=vehicleSchedule(a.id,records,transfers,query);
  if(!s.available){
   const why=s.uncertain?'Bloqueo sin vehículo identificado':s.transferConflicts.length?'Traslado':'Reserva o mantenimiento';
   const at=query.endDate+' '+query.returnTime;
   const earlier={...query,returnTime:query.deliveryTime};
   const freeEarlier=query.returnTime>query.deliveryTime&&requestedRentalInterval(earlier)&&vehicleSchedule(a.id,records,transfers,earlier).available;
   reason=[reason&&!/^Reserva, mantenimiento/.test(reason)?reason:'',why+' hasta la devolución consultada ('+at+')'+(freeEarlier?' · Sin cruce al devolver a las '+earlier.returnTime:'')].filter(Boolean).join(' · ');
  }
  result.push({id:a.id,name:a.name||a.id,reason:reason||'Revisar filtros comerciales'});
 }
 return result;
}
