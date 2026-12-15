export const DEFAULT_RENTAL_LOCATION = 'Res. Girasol Suites';
const label = /^\s*(?:📍\s*)?(?:lugar\s+de\s+)?(entrega|entregar|recepci[oó]n|recepcionar|recibir|devoluci[oó]n)(?:\s+en)?\s*:\s*(.*?)\s*$/iu;
const clean = value => String(value ?? '').replace(/\s+/g,' ').replace(/📍\s*$/u,'').trim();
export function reservationLocations(record = {}) {
 const legacy={deliveryLocation:'',returnLocation:''};
 for(const line of String(record.logisticsNote || record.note || record.notes || '').split(/\r?\n/)){
  const match=line.match(label);if(!match)continue;
  const key=/^entreg/iu.test(match[1])?'deliveryLocation':'returnLocation';
  if(match[2].trim())legacy[key]=clean(match[2]);
 }
 return Object.fromEntries(['deliveryLocation','returnLocation'].map(key=>[key,Object.prototype.hasOwnProperty.call(record,key)?clean(record[key]):legacy[key]]));
}
export function withoutLocationInstructions(note = '') {
 return String(note || '').split(/\r?\n/).filter(line=>!label.test(line)).join('\n');
}
export function operationLocation(record = {}, operation = 'reception') {
 const places=reservationLocations(record);return operation==='delivery'?places.deliveryLocation:places.returnLocation;
}
