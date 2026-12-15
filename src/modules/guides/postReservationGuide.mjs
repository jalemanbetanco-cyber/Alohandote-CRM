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
