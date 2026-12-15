export function logisticsPhone(value=''){
 let digits=String(value).replace(/\D/g,'');
 if(digits.startsWith('00'))digits=digits.slice(2);
 if(/^0(?:412|414|416|424|426)\d{7}$/.test(digits))digits='58'+digits.slice(1);
 return /^[1-9]\d{7,14}$/.test(digits)?digits:'';
}
export function logisticsContact(record={}){
 return {name:String(record.logisticsContactName||record.customerName||'').trim(),phone:String(record.logisticsContactPhone||record.phone||record.customerPhone||record.contactPhone||'').trim()};
}
export function logisticsContactPatch(contact={},updatedBy=''){
 const name=String(contact.name||'').trim(),phone=logisticsPhone(contact.phone);
 if(!name)throw new Error('Indica el nombre de la persona de contacto.');
 if(name.length>160)throw new Error('El nombre es demasiado largo.');
 if(!phone)throw new Error('Revisa el teléfono e incluye el código de país. Ejemplo: +58 414 000 0000.');
 return {logisticsContactName:name,logisticsContactPhone:phone,logisticsContactUpdatedAt:new Date().toISOString(),logisticsContactUpdatedBy:updatedBy};
}

export function logisticsTime(value=''){
 const match=String(value).trim().toLowerCase().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?\s*m\.?)?$/);
 if(!match)return '';
 let hour=Number(match[1]);const minute=Number(match[2]),suffix=(match[3]||'').replace(/[.\s]/g,'');
 if(minute>59||hour>23||suffix&&(hour<1||hour>12))return '';
 if(suffix)hour=hour%12+(suffix==='pm'?12:0);
 return (hour%12||12)+':'+String(minute).padStart(2,'0')+(hour<12?' a. m.':' p. m.');
}
export function logisticsFirstName(value=''){
 const first=String(value).trim().split(/\s+/)[0]||'';
 return first?first[0].toLocaleUpperCase('es')+first.slice(1).toLocaleLowerCase('es'):'';
}
export function logisticsToday(now=new Date()){
 const parts=new Intl.DateTimeFormat('en',{timeZone:'America/Caracas',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const get=type=>parts.find(part=>part.type===type)?.value;
 return get('year')+'-'+get('month')+'-'+get('day');
}
export function lodgingOperationTimes(asset={},record={}){
 return {checkInTime:asset.checkInTime||record.checkInTime||record.deliveryTime||'',checkOutTime:asset.checkOutTime||record.checkOutTime||record.returnTime||''};
}
export function logisticsMessage({name='',assetName='',date='',time='',operation='checkout',keyReturnInstructions='',location='',now=new Date()}={}){
 const generic=/airbnb|not available|reserved|reserva ical|booking/i.test(name);
 const first=generic?'':logisticsFirstName(name);
 const greeting='Hola'+(first?', '+first:'')+' 👋 Somos el equipo de Logística de *Alohandote*.';
 const raw=String(date||'').slice(0,10),valid=/^\d{4}-\d{2}-\d{2}$/.test(raw);
 const today=valid&&raw===logisticsToday(now);
 const short=valid?raw.slice(8,10)+'/'+raw.slice(5,7)+(raw.slice(0,4)!==logisticsToday(now).slice(0,4)?'/'+raw.slice(0,4):''):'';
 const day=today?'hoy'+(short?', '+short:''):short?'el '+short:'';
 const hour=logisticsTime(time);
 const when=[day,hour?(operation==='checkout'?'hasta las ':'a las ')+hour:''].filter(Boolean).join(' ');
 const asset=assetName?'*'+assetName+'*':'*vehículo reservado*';
 if(operation==='delivery'||operation==='reception'){
  const vehicleWhen=[day,hour?'a las '+hour.replace(/a\. m\./g,'am').replace(/p\. m\./g,'pm'):''].filter(Boolean).join(' ');
  const place=String(location||'').replace(/\s+/g,' ').replace(/📍\s*$/u,'').trim();
  return greeting.replace('*Alohandote*','Alohandote')+'\n\n'+(operation==='delivery'?'Tu entrega del ':'La devolución del ')+(assetName||'vehículo reservado')+' está prevista'+(vehicleWhen?' para '+vehicleWhen:', con horario por confirmar')+(place?' en '+place+'📍':'.')+'\n\nConfírmanos la hora, por favor. Agradecemos tu puntualidad 🙌\n\n📌 *Este WhatsApp es exclusivo para coordinar la entrega y devolución del vehículo.* Para gestionar tu depósito en garantía, extender el alquiler u otra solicitud, comunícate con la persona o whatsapp donde realizaste tu reserva.';
 }
 return greeting+'\n\nTu salida de '+(assetName?'*'+assetName+'*':'tu alojamiento')+' está prevista'+(when?' para *'+when+'*':', con horario por confirmar')+'.\n\n¿A qué hora tienes previsto salir?'+(keyReturnInstructions?'\n\n🔑 '+keyReturnInstructions:'')+'\n\n📲 Al salir, confírmanos por este chat que ya te retiraste'+(keyReturnInstructions?' y dejaste las llaves':'')+'. Así podremos coordinar la limpieza. ¡Gracias! 😊\n\n📌 *Este WhatsApp es exclusivo para coordinar la entrega y limpieza del alojamiento.* Para otras solicitudes o consultas, comunícate con la persona o WhatsApp donde realizaste tu reserva, por favor.';
}
export function logisticsWhatsApp(phone,context={}){
 const number=logisticsPhone(phone);
 return number?'https://wa.me/'+number+'?text='+encodeURIComponent(logisticsMessage(context)):'';
}

// Solo se reconocen las unidades indicadas por el anfitrión; la ficha puede anular la sugerencia.
export function suggestedKeyReturnType(assetName=''){
 const name=String(assetName).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const compact=name.replace(/[^a-z0-9]/g,'');
 const arabella=/arabella/.test(compact)&&/arabella(?:apto|apartamento)?(?:14|73)(?!\d)/.test(compact.replace(/^residencias|^res/,''));
 const banus=/puertobanus(?:apto|apartamento)?k22(?!\d)/.test(compact);
 return arabella||banus?'safe':'security';
}
export function keyReturnInstruction(asset={}){
 const type=asset.keyReturnType&&asset.keyReturnType!=='auto'?asset.keyReturnType:suggestedKeyReturnType(asset.name||asset.assetName||'');
 if(type==='none')return '';
 if(type==='custom')return String(asset.keyReturnInstructions||'').trim().slice(0,1000);
 if(type==='safe')return 'Deja las llaves en la misma caja de seguridad donde las recogiste y asegúrate de cerrarla correctamente.';
 return 'Deja las llaves en vigilancia, en el mismo lugar donde las retiraste.';
}

export function logisticsVehicleName(vehicle={}){
 const brand=String(vehicle.brand||'').trim(),model=String(vehicle.model||'').trim();
 const norm=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const base=brand&&norm(model).startsWith(norm(brand)+' ')?model:[brand,model].filter(Boolean).join(' ');
 if(!base)return 'vehículo reservado';
 const transmission=String(vehicle.transmission||'').trim().toLocaleLowerCase('es');
 return base+(transmission&&!norm(base).includes(norm(transmission))?' '+transmission:'');
}
