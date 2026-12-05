import {catalogProfile,catalogMaps,catalogTime,catalogText} from './catalogCore.mjs';
export const EQUIPMENT_FIELDS = [
 ['wifi','Wifi'],['ac','Aire acondicionado'],['equippedKitchen','Cocina equipada'],['hotWater','Agua caliente'],['washer','Lavadora'],['dryer','Secadora'],['coffeeMaker','Cafetera'],['microwave','Microondas'],['airFryer','Air fryer'],['iron','Plancha'],['sofaBed','Sofá cama'],['sofa','Sofá tradicional'],['bedding','Ropa de cama'],['elevator','Ascensor']
];
const norm = v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export function accommodationDraft(asset={}) {
 const draft={...asset,photos:Array.isArray(asset.photos)?[...asset.photos]:[],commercialProfileVersion:1};
 if(asset.commercialProfileVersion===1)return draft;
 const profile=catalogProfile(asset);
 Object.assign(draft,{commercialLocation:profile.location,mapsUrl:profile.mapsUrl,maxCapacity:profile.capacity||asset.maxCapacity||'',checkInTime:profile.checkIn,checkOutTime:profile.checkOut,pool:profile.pool,parking:profile.parking,tourVideoUrl:profile.videoUrl});
 if(typeof asset.catalogDetails?.equipment==='string') {
  const lines=asset.catalogDetails.equipment.split('\n').map(x=>x.trim()).filter(Boolean);
  for(const [key,label] of EQUIPMENT_FIELDS)draft[key]=lines.some(line=>norm(line)===norm(label));
  const known=new Set(EQUIPMENT_FIELDS.map(([,label])=>norm(label)));
  draft.equipmentExtra=lines.filter(line=>!known.has(norm(line))&&!/^\d+\s*(habitaci|bañ|ban|tv)/i.test(line)).join('\n');
 }
 return draft;
}
export function accommodationValidation(draft={},admin=false) {
 if(!String(draft.name||'').trim())return {section:'info',message:'Indica el nombre del alojamiento.'};
 if(!Number.isInteger(Number(draft.maxCapacity))||Number(draft.maxCapacity)<1||Number(draft.maxCapacity)>1000)return {section:'info',message:'Indica una capacidad máxima válida.'};
 if(draft.mapsUrl&&!catalogMaps(draft.mapsUrl))return {section:'info',message:'Pega un enlace HTTPS válido de Google Maps.'};
 for(const key of ['checkInTime','checkOutTime'])if(draft[key]&&!catalogTime(draft[key]))return {section:'info',message:'Revisa las horas de entrada y salida.'};
 for(const key of ['rooms','bathrooms','tvCount','towelsCount'])if(draft[key]!==''&&draft[key]!=null&&(!Number.isInteger(Number(draft[key]))||Number(draft[key])<0))return {section:'info',message:'Las cantidades deben ser números enteros iguales o mayores que cero.'};
 if(admin)for(const key of ['nightlyRate','resellerNightlyRate','cleaningFee','investmentCost','allyProfitValue'])if(draft[key]!==''&&draft[key]!=null&&(!Number.isFinite(Number(draft[key]))||Number(draft[key])<0))return {section:'admin',message:'Revisa los montos: deben ser números iguales o mayores que cero.'};
 return null;
}
// Solo estos campos pueden cambiar desde el acceso comercial del catálogo.
export function accommodationPublicPatch(draft) {
 const keys=['name','residence','commercialLocation','mapsUrl','rooms','bathrooms','maxCapacity','checkInTime','checkOutTime','pool','parking','tvCount','towelsCount','equipmentExtra','tourVideoUrl','tourVideoPath','photos',...EQUIPMENT_FIELDS.map(([key])=>key)];
 const patch={commercialProfileVersion:1};
 for(const key of keys)if(draft[key]!==undefined)patch[key]=draft[key];
 patch.name=catalogText(draft.name,160);patch.commercialLocation=catalogText(draft.commercialLocation,400);patch.equipmentExtra=catalogText(draft.equipmentExtra,2000);patch.mapsUrl=catalogMaps(draft.mapsUrl);
 return patch;
}
export function reorderPhoto(photos,index,target) {const next=[...photos];if(index<0||target<0||index>=next.length||target>=next.length)return next;const [photo]=next.splice(index,1);next.splice(target,0,photo);return next;}
