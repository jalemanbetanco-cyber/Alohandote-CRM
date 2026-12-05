import {carCatalogQuery} from './vehicleCore.mjs';
// Proyección pública explícita: nunca copiar la reserva, la guía o el activo completo.
export const CATALOG_COLLECTION = 'publicAvailabilityCatalogs';
export const CATALOG_LIMIT = 12;
export function catalogText(value, max = 400) { return String(value ?? '').trim().slice(0, max); }
export function catalogHttps(value) {
  try { const url = new URL(String(value || '').trim()); return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''; } catch { return ''; }
}
export function catalogMaps(value) {
  const safe = catalogHttps(value); if (!safe) return '';
  const {hostname:h,pathname:p} = new URL(safe);
  return h === 'maps.app.goo.gl' || (h === 'goo.gl' && p.startsWith('/maps')) || ((h === 'google.com' || h.endsWith('.google.com')) && (p.startsWith('/maps') || h === 'maps.google.com')) ? safe : '';
}
export function catalogPrice(value) {
  const text = String(value ?? '').trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) return null;
  const amount = Number(text.replace(',', '.'));
  return Number.isFinite(amount) && amount >= 0 && amount <= 999999999 ? Math.round(amount * 100) / 100 : null;
}
export function catalogMoney(value, currency = 'USD') {
  const prefix = currency === 'VES' ? 'Bs' : currency === 'EUR' ? '€' : 'USD';
  return `${prefix} ${Number(value || 0).toLocaleString('es-VE', {minimumFractionDigits:2,maximumFractionDigits:2})}`;
}
export function catalogTime(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || ''));
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return '';
  const hour = Number(match[1]); return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'a. m.' : 'p. m.'}`;
}
export function catalogDate(value) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  return parts ? `${parts[3]}/${parts[2]}/${parts[1]}` : '';
}
export function catalogQuery(query = {}) {
  const startDate = catalogText(query.startDate,10), endDate = catalogText(query.endDate,10);
  const start = Date.parse(`${startDate}T00:00:00Z`), end = Date.parse(`${endDate}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || !Number.isFinite(start) || !Number.isFinite(end) || new Date(start).toISOString().slice(0,10) !== startDate || new Date(end).toISOString().slice(0,10) !== endDate || end <= start) throw new Error('Consulta un rango válido de entrada y salida.');
  const people = Number(query.people);
  if (!Number.isInteger(people) || people < 1 || people > 1000) throw new Error('Indica una cantidad válida de huéspedes.');
  return {startDate,endDate,people,nights:Math.round((end-start)/86400000)};
}
export function catalogEquipment(asset = {}) {
  return [asset.rooms ? `${asset.rooms} habitación(es)` : '', asset.bathrooms ? `${asset.bathrooms} baño(s)` : '',
    ...[['wifi','Wifi'],['ac','Aire acondicionado'],['equippedKitchen','Cocina equipada'],['hotWater','Agua caliente'],['coffeeMaker','Cafetera'],['microwave','Microondas'],['airFryer','Air fryer'],['iron','Plancha'],['sofaBed','Sofá cama'],['bedding','Ropa de cama'],['sofa','Sofá tradicional'],['elevator','Ascensor'],['washer','Lavadora'],['dryer','Secadora']].filter(([key])=>asset[key] === true).map(([,label])=>label),asset.tvCount ? `${asset.tvCount} TV` : '',asset.equipmentExtra || ''].filter(Boolean).join('\n');
}
export function catalogProfile(asset = {}) {
  if (asset.commercialProfileVersion === 1) return {
    location: catalogText(asset.commercialLocation || asset.residence,400), mapsUrl:catalogMaps(asset.mapsUrl),
    equipment:catalogText(catalogEquipment(asset),2000),pool:Boolean(asset.pool),parking:Boolean(asset.parking),
    checkIn:catalogTime(asset.checkInTime)?asset.checkInTime:'',checkOut:catalogTime(asset.checkOutTime)?asset.checkOutTime:'',
    capacity:Math.max(0,Math.floor(Number(asset.maxCapacity)||0)),videoUrl:catalogHttps(asset.tourVideoUrl),
  };
  const profile = asset.catalogDetails || {};
  return {
    location: catalogText(profile.location ?? asset.residence,400),
    mapsUrl: catalogMaps(profile.mapsUrl) || catalogMaps(asset.mapsUrl),
    equipment: catalogText(profile.equipment ?? catalogEquipment(asset),2000),
    pool: typeof profile.pool === 'boolean' ? profile.pool : Boolean(asset.pool),
    parking: typeof profile.parking === 'boolean' ? profile.parking : Boolean(asset.parking),
    checkIn: catalogTime(profile.checkIn ?? asset.checkInTime) ? (profile.checkIn ?? asset.checkInTime) : '',
    checkOut: catalogTime(profile.checkOut ?? asset.checkOutTime) ? (profile.checkOut ?? asset.checkOutTime) : '',
    capacity: Math.max(0,Math.floor(Number(profile.capacity ?? asset.maxCapacity) || 0)),
    videoUrl: catalogHttps(profile.videoUrl),
  };
}
export function catalogPhotoSources(asset = {}) {
  return (Array.isArray(asset.photos) ? asset.photos : []).map(photo=>typeof photo === 'string' ? photo : photo?.url || photo?.downloadURL || photo?.src || photo?.dataUrl || photo?.dataURL || photo?.previewUrl || photo?.preview || photo?.base64 || '').filter(url=>catalogHttps(url) || /^data:image\/(?:jpeg|png|webp);base64,/i.test(url)).slice(0,9);
}
export function catalogItem(asset, price, photos) {
  const finalPrice = catalogPrice(price); if (finalPrice === null) throw new Error(`Revisa el precio final de ${asset.name || 'un alojamiento'}.`);
  const profile = catalogProfile(asset);
  if (!profile.capacity) throw new Error(`Indica la capacidad de ${asset.name || 'el alojamiento'} en sus detalles.`);
  return {id:catalogText(asset.id,160),name:catalogText(asset.name,160) || 'Alojamiento',finalPrice,...profile,coverUrl:catalogHttps(asset.photos?.[0]?.thumbnailUrl || asset.coverUrl),photos:photos.map(catalogHttps).filter(Boolean).slice(0,9)};
}
export function catalogSnapshot({query,currency,contactPhone,items,assetType='lodging',quotePending=false,travelDestination=''}) {
  const cars=assetType==='cars';
  const travel=cars&&quotePending===true;
  if(items.some(item=>travel?(item.quotePending!==true||item.finalPrice!==null):(item.quotePending===true||catalogPrice(item.finalPrice)===null)))throw new Error('Precio o modo de cotización inválido.');
  const dates = cars ? carCatalogQuery(query) : catalogQuery(query);
  if(items.some(item=>(item.assetType==='cars')!==cars))throw new Error('No mezcles alojamientos y vehículos en el mismo catálogo.');
  if (!['USD','EUR','VES'].includes(currency)) throw new Error('Selecciona la moneda del catálogo.');
  if (!items.length || items.length > CATALOG_LIMIT) throw new Error(`Selecciona entre 1 y ${CATALOG_LIMIT} ${cars?'vehículos':'alojamientos'}.`);
  if (items.some(item=>item.capacity < dates.people)) throw new Error('Una opción no tiene capacidad para todos los huéspedes.');
  return {schemaVersion:cars?2:1,...(cars?{assetType:'cars'}:{}),published:true,createdAt:new Date().toISOString(),...(travel?{quotePending:true,travelDestination:catalogText(travelDestination,80)}:{}),dates,currency,contactPhone:String(contactPhone || '').replace(/\D/g,'').slice(0,15),items};
}
export function catalogToken() { return Array.from(crypto.getRandomValues(new Uint8Array(18)),n=>n.toString(16).padStart(2,'0')).join(''); }
export function catalogLink(token, origin = window.location.href) { const url = new URL(origin); url.search='';url.hash='';url.searchParams.set('catalogo',token);return url.href; }
export function catalogYoutube(value) {
  try { const url = new URL(catalogHttps(value)); const id = url.hostname === 'youtu.be' ? url.pathname.slice(1) : ['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname) ? (url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1]) : ''; return /^[a-zA-Z0-9_-]{11}$/.test(id || '') ? `https://www.youtube-nocookie.com/embed/${id}` : ''; } catch { return ''; }
}


// Fechas sin desfase horario, incluidos rangos entre meses o años diferentes.
export function catalogShareDates(start,end) {
 const parse=value=>{const [year,month,day]=value.split('-').map(Number);return {year,month,day};};
 const a=parse(start),b=parse(end);
 const month=value=>new Intl.DateTimeFormat('es',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(value.year,value.month-1,value.day)));
 if(start===end)return `${a.day} de ${month(a)}`;
 if(a.year!==b.year)return `${a.day} de ${month(a)} de ${a.year} al ${b.day} de ${month(b)} de ${b.year}`;
 if(a.month!==b.month)return `${a.day} de ${month(a)} al ${b.day} de ${month(b)}`;
 return `${a.day} ${b.day===a.day+1?'y':'al'} ${b.day} de ${month(a)}`;
}
export function catalogShareMessage(catalog,url) {
 const {startDate,endDate}=catalog.dates;
 return `Hola \u{1F44B} Gracias por cotizar con *Alohandote*.

Consulta aquí las opciones para el *${catalogShareDates(startDate,endDate)}*, con precios, fotos y detalles:

\u{1F517} ${url}

Si tienes alguna duda, estamos para ayudarte \u{1F60A}`;
}

// En escritorio evita la redirección de wa.me a api.whatsapp.com.
// Los puntos Unicode se codifican una sola vez como UTF-8.
export function catalogShareWhatsAppUrl(message, userAgent = globalThis.navigator?.userAgent || '') {
 const base=/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ? 'https://wa.me/' : 'https://web.whatsapp.com/send';
 return `${base}?text=${encodeURIComponent(message)}`;
}
