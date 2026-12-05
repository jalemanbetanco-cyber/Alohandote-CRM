import {catalogHttps,catalogMaps,catalogText,catalogPrice} from './catalogCore.mjs';
export const VEHICLE_FEATURES=[['ac','Aire acondicionado'],['airbag','Airbags'],['powerSteering','Dirección asistida'],['powerWindows','Vidrios eléctricos'],['bluetooth','Bluetooth'],['screen','Pantalla'],['parkingSensors','Sensores de estacionamiento'],['sunroof','Quemacoco']];
export function carCapacity(asset={}){const explicit=Number(asset.passengerCapacity||asset.maxPassengers||asset.passengers||asset.seats||asset.capacity||0);if(explicit>0)return Math.floor(explicit);return /van|minivan/i.test(`${asset.vehicleType||''} ${asset.model||''}`)?7:5;}
export function vehicleDraft(asset={}){return {...asset,carProfileVersion:1,passengerCapacity:carCapacity(asset),year:String(asset.year||''),commercialLocation:asset.commercialLocation||'',tourVideoUrl:asset.tourVideoUrl||'',equipmentExtra:asset.equipmentExtra||'',photos:Array.isArray(asset.photos)?[...asset.photos]:[]};}
export function vehicleValidation(asset={},admin=false){
 if(!String(asset.name||'').trim())return{section:'info',message:'Indica el nombre del vehículo.'};
 if(!Number.isInteger(Number(asset.passengerCapacity))||Number(asset.passengerCapacity)<1||Number(asset.passengerCapacity)>100)return{section:'info',message:'Indica una cantidad válida de pasajeros.'};
 if(asset.mapsUrl&&!catalogMaps(asset.mapsUrl))return{section:'info',message:'Pega un enlace HTTPS válido de Google Maps.'};
 if(admin){for(const key of ['dailyRentalRate','resellerDailyRate','washVacuumFee','investmentCost','pricePerKm','transferPricePerKm','allyProfitValue'])if(asset[key]!==''&&asset[key]!=null&&(!Number.isFinite(Number(asset[key]))||Number(asset[key])<0))return{section:'admin',message:'Revisa los montos administrativos: deben ser números iguales o mayores que cero.'};
 if(asset.contractOwnerMode==='Otro titular'&&['contractOwnerFullName','contractOwnerDocumentNumber','contractOwnerAddress','contractOwnerPhone'].some(key=>!String(asset[key]||'').trim()))return{section:'admin',message:'Completa los datos obligatorios del titular contractual.'};}
 return null;
}
export function vehiclePublicPatch(asset){const patch={carProfileVersion:1};for(const key of ['name','brand','model','year','color','vehicleType','transmission','fuelType','passengerCapacity','commercialLocation','mapsUrl','tourVideoUrl','tourVideoPath','equipmentExtra','photos',...VEHICLE_FEATURES.map(([key])=>key)])if(asset[key]!==undefined)patch[key]=asset[key];return patch;}
export function carCatalogItem(asset,price,photos,{quotePending=false}={}){
 const finalPrice=quotePending===true?null:catalogPrice(price);if(finalPrice===null&&!quotePending)throw new Error(`Revisa el precio final de ${asset.name||'un vehículo'}.`);
 return {assetType:'cars',id:catalogText(asset.id,160),name:catalogText(asset.name,160)||'Vehículo',finalPrice,...(quotePending?{quotePending:true}:{}),capacity:carCapacity(asset),brand:catalogText(asset.brand,80),model:catalogText(asset.model,80),year:catalogText(asset.year,10),color:catalogText(asset.color,80),vehicleType:catalogText(asset.vehicleType,80),transmission:catalogText(asset.transmission,80),fuelType:catalogText(asset.fuelType,80),location:catalogText(asset.commercialLocation,400),mapsUrl:catalogMaps(asset.mapsUrl),equipment:catalogText([...VEHICLE_FEATURES.filter(([key])=>asset[key]===true).map(([,label])=>label),asset.equipmentExtra||''].filter(Boolean).join('\n'),2000),videoUrl:catalogHttps(asset.tourVideoUrl||asset.videoUrl),coverUrl:catalogHttps(asset.photos?.[0]?.thumbnailUrl||asset.coverUrl),photos:photos.map(catalogHttps).filter(Boolean).slice(0,9)};
}
export function carCatalogQuery(query={}){
 const startDate=String(query.startDate||'').slice(0,10),endDate=String(query.endDate||'').slice(0,10),start=Date.parse(`${startDate}T00:00:00Z`),end=Date.parse(`${endDate}T00:00:00Z`);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(startDate)||!/^\d{4}-\d{2}-\d{2}$/.test(endDate)||!Number.isFinite(start)||!Number.isFinite(end)||new Date(start).toISOString().slice(0,10)!==startDate||new Date(end).toISOString().slice(0,10)!==endDate||end<start)throw new Error('Consulta un rango válido de entrega y devolución.');
 const people=Number(query.people??query.passengers??1),days=Number(query.rentalDays??query.days??Math.max(1,Math.round((end-start)/86400000)));
 if(!Number.isInteger(people)||people<1||people>100||!Number.isInteger(days)||days<1||days>3660)throw new Error('Revisa los pasajeros y días del alquiler.');
 return {startDate,endDate,people,days};
}
