const levels={'completo':1,'lleno':1,'full':1,'3/4':.75,'medio tanque':.5,'medio':.5,'1/2':.5,'1/4':.25,'vacio':0,'vacío':0};
function fuel(value){const key=String(value||'').trim().toLowerCase();return key==='bajo'?{min:0,max:.25,low:true}:Object.hasOwn(levels,key)?{min:levels[key],max:levels[key]}:null;}
const fraction=value=>({.25:'1/4',.5:'1/2',.75:'3/4',1:'1'}[value]||String(value));
export function receptionAlerts(reservation={},reception={},at=new Date(),excessKm=0){
 const alerts=[];
 if(Number(excessKm)>0)alerts.push({type:'km',title:'Exceso de kilómetros',text:`Exceso no contratado: ${excessKm} km.`});
 const outgoing=reservation.deliveryFuelLevel||reservation.departureFuelLevelSnapshot||reception.departureFuelLevel||'';
 const incoming=reception.fuelLevel||'';const a=fuel(outgoing),b=fuel(incoming);
 if(a&&b&&a.min>b.max){
  const missing=a.min-b.max;
  alerts.push({type:'fuel',title:'Combustible faltante',text:b.low?`Falta más de ${fraction(missing)} de tanque (más del ${missing*100} %). Entrega: ${outgoing} · Recepción: ${incoming}.`:`Falta ${fraction(missing)} de tanque (${missing*100} %). Entrega: ${outgoing} · Recepción: ${incoming}.`});
 }else if(a&&b&&a.min===b.max&&b.low&&a.min>0){
  alerts.push({type:'fuel',title:'Combustible faltante',text:`Recibido en nivel Bajo, por debajo del nivel de entrega (${outgoing}). Faltante de hasta 1/4 de tanque; requiere verificación.`});
 }else if(!a||!b){alerts.push({type:'fuel-unknown',title:'Combustible sin comparar',text:'No hay niveles de entrega y recepción suficientes para calcular el faltante.'});}
 const date=String(reservation.endDate||'').slice(0,10),time=String(reservation.returnTime||'');
 if(/^\d{4}-\d{2}-\d{2}$/.test(date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){
  const due=Date.parse(`${date}T${time}:00-04:00`),now=new Date(at).getTime();
  if(Number.isFinite(now)&&Number.isFinite(due)){
   const minutes=Math.max(0,Math.floor((now-due)/60000));
   if(minutes>0){const hours=Math.floor(minutes/60),rest=minutes%60;alerts.push({type:'late',title:'Devolución tardía',minutes,text:`Retraso: ${hours?`${hours} h `:''}${rest||!hours?`${rest} min`:''}. Devolución prevista: ${date.split('-').reverse().join('/')} a las ${time} (Venezuela).`});}
  }
 }
 return alerts;
}
