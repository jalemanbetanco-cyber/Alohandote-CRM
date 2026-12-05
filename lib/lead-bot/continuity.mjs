// Preserve a live commercial request when the customer changes only its scope.
// Never apply a previous reservation, a new greeting or a new explicitly dated request.
export function preserveTravelScope(session,n,requestedService,ai){
 if(session.mode!=='bot'||session.serviceKey!=='car'||!['car_quote','car_travel','options_sent','options_empty'].includes(session.stage))return false;
 if(requestedService&&requestedService!=='car')return false;
 if(/\b(?:hola|buenos dias|buenas tardes|nueva consulta|nuevo alquiler|otra reserva|otras fechas|otra fecha|reclamo|accidente|mi reserva|mi contrato|cancelar|no quiero|no necesito|no me interesa|asesor|humano)\b/.test(n))return false;
 if(!/\b(?:viajar|viaje|viajes|viajaremos|viajo|viajando|larga distancia|fuera de la ciudad|solo local|uso local)\b/.test(n))return false;
 if(ai?.intent==='human'||ai?.intent==='selection')return false;
 return true;
}
export function releaseRememberedAsset(n){
 return /\b(?:otro modelo|otro carro|otro vehiculo|otro apartamento|otra opcion|otras opciones|cualquiera|cualquier modelo|cualquier vehiculo|cualquier alojamiento|mejor un|mejor una|prefiero un|prefiero una|mas economic[oa]s?|mas barat[oa]s?|algo economico|algo mas barato|presupuesto)\b/.test(n)
 || /^(?:\d+(?:[.,]\d{1,2})?)\s*(?:euros?|eur|dolares?|usd|€|\$)\s*(?:por dia|al dia|por noche|en total|total)?[.!]?$/.test(n);
}
