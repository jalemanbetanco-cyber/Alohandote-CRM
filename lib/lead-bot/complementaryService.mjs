import {sharedDatesOf,sharedDateReference} from './serviceContext.mjs';
const TTL=30*60000;
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const car=/\b(?:carro|carros|auto|autos|vehiculo|vehiculos|renta car|rentacar)\b/,lodging=/\b(?:apartamento|apartamentos|apto|aptos|alojamiento|alojamientos|hospedaje|airbnb)\b/;
const group=/\b(?:\d{1,2}|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(?:personas|huespedes|adultos|ninos|pasajeros)\b/;
const sameDates=n=>sharedDateReference(n)||/\b(?:la mismas fechas|la misma fecha|las misma fechas|igual fecha|iguales fechas|mismo dia|las mismas fechas)\b/.test(n);
export function offeredComplement(session,now){
 if(!['car','lodging'].includes(session.serviceKey))return null;
 return {service:session.serviceKey==='car'?'lodging':'car',from:session.serviceKey,at:now};
}
export function complementaryRequest(session,event,now){
 if(session.mode!=='bot'||!['text','button','interactive'].includes(event.type||'text')||!['options_sent','options_empty'].includes(session.stage))return null;
 const n=norm(event.text),from=session.serviceKey;
 if(!['car','lodging'].includes(from)||/\b(?:mi reserva|mi contrato|cancelar|reclamo|emergencia|asesor|humano|no quiero|no necesito|no me interesa|no gracias)\b/.test(n))return null;
 const target=from==='car'?'lodging':'car',hasTarget=(target==='car'?car:lodging).test(n),hasSource=(from==='car'?car:lodging).test(n);
 if(hasSource)return null;
 const offer=session.complementaryOffer,offered=offer?.service===target&&offer.from===from&&Number.isFinite(offer.at)&&offer.at<=now&&now-offer.at<TTL;
 const same=sameDates(n),hasGroup=group.test(n),affirm=/^(?:si|si por favor|si claro|claro que si)[.! ]*$/.test(n);
 // A bare group size can refer to the offered lodging only when the bot explicitly asked for it.
 const implicit=offered&&(same||affirm||target==='lodging'&&hasGroup)&&!/[?¿]/.test(n)&&! /\b(?:precio|tarifa|barato|economico|garantia|kilometros|fotos|video|cambiar|otro|otra)\b/.test(n);
 const explicit=hasTarget&&(hasGroup||same||/\b(?:tambien|necesito|quiero|busco|disponibilidad|disponible|cotizar|alquilar)\b/.test(n))&&!/\b(?:tiene|caracteristicas|ubicacion|piscina|wifi|planta electrica|estacionamiento)\b/.test(n);
 if(!implicit&&!explicit)return null;
 const shared=(same||offered&&(affirm||!hasTarget&&hasGroup))?sharedDatesOf(session,now):null;
 return {service:target,shared,text:(target==='car'?'Necesito un vehículo. ':'Necesito alojamiento. ')+event.text};
}
