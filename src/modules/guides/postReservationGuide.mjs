// Construcción del mensaje, independiente del mecanismo de envío.
export function guestWhatsAppPhone(value='') {
 const raw=String(value).trim();
 let digits=raw.replace(/\D/g,'');
 if(/^00/.test(digits))digits=digits.slice(2);
 if(/^0(?:412|414|416|424|426)\d{7}$/.test(digits))digits='58'+digits.slice(1);
 if(/^(?:412|414|416|424|426)\d{7}$/.test(digits))digits='58'+digits;
 const explicit=/^(?:\+|00)/.test(raw);
 return (explicit?/^[1-9]\d{7,14}$/:/^[1-9]\d{10,14}$/).test(digits)?digits:'';
}
export function postReservationGuideMessage(link) {
 const url=new URL(link);
 if(url.protocol!=='https:'||url.username||url.password||!url.searchParams.get('g'))throw new Error('La guía no tiene un enlace válido.');
 return `Hola \u{1F44B} ¡Gracias por elegir *Alohandote*! ❤️

En esta guía encontrarás la información necesaria para tu estadía: ubicación, cómo llegar y retirar las llaves, horarios, normas, inventario y uso de los electrodomésticos.

\u{1F517} *Consulta la guía aquí:* ${url.href}`;
}
export function postReservationGuideDelivery(reservation,guide,link) {
 if(!reservation?.id||!reservation.accommodationId)throw new Error('Primero guarda la reserva del alojamiento.');
 if(!guide?.published||guide.assetType!=='lodging'||String(guide.assetId)!==String(reservation.accommodationId))throw new Error('Publica primero la guía de este alojamiento.');
 const phone=guestWhatsAppPhone(reservation.phone);
 if(!phone)throw new Error('Indica el WhatsApp del huésped con código de país.');
 const text=postReservationGuideMessage(link);
 return {reservationId:String(reservation.id),phone,text,url:`https://wa.me/${phone}?text=${encodeURIComponent(text)}`};
}

export function guideWelcomeEligible(record={}) {
 const status=String(record.status||'').trim().toLowerCase();
 return ['reserved','reservado','reservada'].includes(status)
  && Boolean(record.id&&record.accommodationId)
  && !record.externalUid && !record.icalUid && !record.importedFromIcal
  && !record.sourceIcalUrl;
}
export function publishedGuideLink(token, origin) {
 if(!/^[a-f0-9]{48}$/.test(token||''))throw new Error('La guía no tiene un enlace publicado válido.');
 const url=new URL(origin);
 if(!['https:','http:'].includes(url.protocol))throw new Error('El dominio de la guía no es válido.');
 // Mismo token compacto que utiliza el módulo de guías digitales.
 const bytes=token.match(/.{2}/g).map(byte=>parseInt(byte,16));
 const compact=btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
 url.search='';url.hash='';url.searchParams.set('g',compact);
 return url.href;
}
export async function loadPostReservationGuide({reservationId,readReservation,readGuide,readPublicGuide,origin}) {
 const stored=await readReservation(reservationId);
 const record=stored?{...stored,id:reservationId}:null;
 if(!record||!guideWelcomeEligible(record))throw new Error('La reserva debe estar guardada y confirmada para preparar la bienvenida.');
 if(!guestWhatsAppPhone(record.phone))throw new Error('Completa el WhatsApp del huésped con código de país y guarda la reserva.');
 const guide=await readGuide(`lodging-${encodeURIComponent(String(record.accommodationId))}`);
 if(!guide?.published||guide.assetType!=='lodging'||String(guide.assetId)!==String(record.accommodationId))throw new Error('Este alojamiento no tiene una guía publicada. Publícala en Guías digitales y pulsa Reintentar.');
 const link=publishedGuideLink(guide.publicToken,origin);
 const published=await readPublicGuide(guide.publicToken);
 if(!published?.published||published.assetType!=='lodging')throw new Error('La guía pública no está disponible. Vuelve a publicarla en Guías digitales y pulsa Reintentar.');
 const delivery=postReservationGuideDelivery(record,guide,link);
 return {...delivery,accommodation:guide.assetLabel||published.assetLabel||'Alojamiento',customerName:record.customerName||'Huésped'};
}

// Renta Car: comparar únicamente los datos relevantes para la bienvenida,
// sin modificar ni persistir el borrador de la reserva.
export function carGuideDraftKey(record={}) {
 const trim=value=>String(value??'').trim();
 return JSON.stringify([
  trim(record.vehicleId),trim(record.customerName),guestWhatsAppPhone(record.phone)||trim(record.phone),
  trim(record.startDate),trim(record.endDate),trim(record.deliveryTime)||'12:00',trim(record.returnTime)||'12:00',
 ]);
}
// El CRM almacena un solo campo de nombre completo. Convención para el saludo:
// 4 o más componentes: primer nombre + primer apellido (2 nombres, 2 apellidos).
// 3 componentes: primer nombre + segundo componente. El operador puede corregirlo.
export function shortCarCustomerName(value='') {
 const tokens=String(value??'').trim().split(/\s+/).filter(Boolean),parts=[];
 const particles=new Set(['de','del','la','las','los','da','do','dos','das','van','von']);
 for(let i=0;i<tokens.length;i++){
  let part=tokens[i];
  while(i+1<tokens.length&&particles.has(tokens[i].toLowerCase()))part+=' '+tokens[++i];
  parts.push(part);
 }
 if(parts.length<2)return parts[0]||'';
 return parts[0]+' '+parts[parts.length>=4?2:1];
}
export function carGuideWelcomeText(name,link) {
 const url=new URL(link);
 if(url.protocol!=='https:'||!url.searchParams.get('g')||url.username||url.password)throw new Error('La guía no tiene un enlace válido.');
 const greeting=String(name??'').trim().replace(/\s+/g,' ').slice(0,100);
 return `Hola${greeting?' '+greeting:''}👋 Gracias por reservar tu vehículo con *Alohandote · Renta Car*.

🚘 Consulta en tu guía dónde retirar y devolver el vehículo, así como las indicaciones para tu alquiler.

🆘 Si necesitas asistencia, desde la guía puedes solicitar una grúa y descargar la póliza de seguro.

🔗 ${url.href}`;
}
export function carReservationGuideMessage(record,guide,published,link) {
 return carGuideWelcomeText(shortCarCustomerName(record.customerName),link);
}
export async function loadCarReservationGuide({reservationId,draftKey,readReservation,readGuide,readPublicGuide,origin}) {
 if(!reservationId)throw new Error('Primero guarda la reserva del vehículo.');
 const record=await readReservation(reservationId);
 if(!record||!record.vehicleId||!['reserved','reservado','reservada','reserva'].includes(String(record.status||'').trim().toLowerCase()))throw new Error('La reserva debe estar guardada y confirmada para compartir la guía.');
 if(carGuideDraftKey(record)!==draftKey)throw new Error('Los datos de la reserva cambiaron. Guarda los cambios o vuelve a abrir la reserva antes de compartir.');
 const phone=guestWhatsAppPhone(record.phone);
 if(!phone)throw new Error('Completa el WhatsApp del cliente con código de país y guarda la reserva.');
 const unavailable=()=>Object.assign(new Error('Este vehículo no tiene una guía publicada disponible. Publícala en Guías digitales y pulsa Reintentar.'),{code:'guide-unavailable'});
 const guide=await readGuide('cars-'+encodeURIComponent(String(record.vehicleId)));
 if(!guide?.published||guide.assetType!=='cars'||String(guide.assetId)!==String(record.vehicleId))throw unavailable();
 const link=publishedGuideLink(guide.publicToken,origin);
 let published;
 try{published=await readPublicGuide(guide.publicToken);}catch(error){if(error?.code==='permission-denied')throw unavailable();throw error;}
 if(!published?.published||published.assetType!=='cars')throw unavailable();
 const text=carReservationGuideMessage(record,guide,published,link);
 return {reservationId,phone,link,text,url:'https://wa.me/'+phone+'?text='+encodeURIComponent(text),accommodation:published.title||published.assetLabel||'Vehículo',customerName:record.customerName||'Cliente',greetingName:shortCarCustomerName(record.customerName)};
}
