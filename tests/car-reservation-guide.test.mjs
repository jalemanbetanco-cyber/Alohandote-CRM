import test from 'node:test';
import assert from 'node:assert/strict';
import {carGuideDraftKey,loadCarReservationGuide,loadPostReservationGuide,publishedGuideLink,shortCarCustomerName,carGuideWelcomeText} from '../src/modules/guides/postReservationGuide.mjs';

const token='a'.repeat(48),origin='https://example.com/?old=1';
const car={vehicleId:'car/2',customerName:'Ana Pérez',phone:'04141234567',status:'reserved',startDate:'2027-01-04',endDate:'2027-01-08',deliveryTime:'09:00',returnTime:'09:00'};
const guide={assetType:'cars',assetId:'car/2',published:true,publicToken:token,title:'Nombre del borrador',welcomeTemplate:'Hola {huesped} 👋 Tu {vehiculo}: {enlace}',publishedAt:'1',updatedAt:'1'};
const pub={assetType:'cars',published:true,title:'Saipa Quick #2'};
function fixtures(overrides={}) {
 const seen=[];
 const options={reservationId:'res-1',draftKey:carGuideDraftKey(car),origin,
 readReservation:async id=>{seen.push(['reservation',id]);return car},
 readGuide:async id=>{seen.push(['guide',id]);return guide},
 readPublicGuide:async id=>{seen.push(['public',id]);return pub},...overrides};
 return {seen,options};
}
test('reserva guardada usa vehículo, cliente y teléfono persistidos con enlace publicado',async()=>{
 const {seen,options}=fixtures();
 const result=await loadCarReservationGuide(options);
 assert.deepEqual(seen,[['reservation','res-1'],['guide','cars-car%2F2'],['public',token]]);
 assert.equal(result.customerName,'Ana Pérez');assert.equal(result.phone,'584141234567');
 assert.equal(result.text,carGuideWelcomeText('Ana Pérez',publishedGuideLink(token,origin)));
 assert.equal(result.greetingName,'Ana Pérez');
 assert.equal(new URL(result.url).searchParams.get('text'),result.text);
 assert.equal(new URL(result.url).pathname,'/584141234567');
});
for(const [key,value] of Object.entries({vehicleId:'car-other',customerName:'Otro cliente',phone:'04141234568',startDate:'2027-01-05',endDate:'2027-01-09',deliveryTime:'10:00',returnTime:'10:00'})) {
 test('no comparte si cambia '+key+' sin guardar',async()=>{
  const {seen,options}=fixtures({draftKey:carGuideDraftKey({...car,[key]:value})});
  await assert.rejects(loadCarReservationGuide(options),/Guarda los cambios/);
  assert.equal(seen.length,1);
 });
}
test('acepta teléfono equivalente y descarta parámetros viejos del enlace',async()=>{
 const {options}=fixtures({draftKey:carGuideDraftKey({...car,phone:'+58 414 1234567'})});
 const result=await loadCarReservationGuide(options);
 assert.equal(new URL(result.link).searchParams.get('old'),null);
});
test('tras guardar el traspaso se consulta exclusivamente la nueva guía',async()=>{
 const record={...car,vehicleId:'car-new'};const {seen,options}=fixtures({draftKey:carGuideDraftKey(record),readReservation:async()=>record,readGuide:async id=>{assert.equal(id,'cars-car-new');return {...guide,assetId:'car-new'}},readPublicGuide:async()=>({...pub,title:'Nuevo vehículo'})});
 const result=await loadCarReservationGuide(options);assert.equal(result.accommodation,'Nuevo vehículo');assert.equal(result.text,carGuideWelcomeText('Ana Pérez',result.link));
});
for(const status of ['maintenance','pending','cancelled','returned','']) test('no comparte estado '+(status||'vacío'),async()=>{
 const {options}=fixtures({readReservation:async()=>({...car,status})});await assert.rejects(loadCarReservationGuide(options),/guardada y confirmada/);
});
test('no comparte si no hay ID',async()=>{await assert.rejects(loadCarReservationGuide(fixtures({reservationId:''}).options),/Primero guarda/);});
test('no comparte si no hay teléfono válido',async()=>{
 const record={...car,phone:'123'};const {options}=fixtures({draftKey:carGuideDraftKey(record),readReservation:async()=>record});await assert.rejects(loadCarReservationGuide(options),/WhatsApp/);
});
for(const invalid of [null,{...guide,published:false},{...guide,assetType:'lodging'},{...guide,assetId:'otro'}]) test('no comparte guía privada inválida '+JSON.stringify(invalid?.assetType),async()=>{
 await assert.rejects(loadCarReservationGuide(fixtures({readGuide:async()=>invalid}).options),{code:'guide-unavailable'});
});
test('guía pública ausente o retirada',async()=>{await assert.rejects(loadCarReservationGuide(fixtures({readPublicGuide:async()=>null}).options),{code:'guide-unavailable'});});
test('guía pública sin permisos por retiro',async()=>{await assert.rejects(loadCarReservationGuide(fixtures({readPublicGuide:async()=>{throw Object.assign(new Error('denied'),{code:'permission-denied'})}}).options),{code:'guide-unavailable'});});
test('guía pública de otro servicio',async()=>{await assert.rejects(loadCarReservationGuide(fixtures({readPublicGuide:async()=>({...pub,assetType:'lodging'})}).options),{code:'guide-unavailable'});});
test('no usa texto del borrador sin publicar',async()=>{const result=await loadCarReservationGuide(fixtures({readGuide:async()=>({...guide,updatedAt:'2',welcomeTemplate:'BORRADOR'})}).options); assert.doesNotMatch(result.text,/BORRADOR/);assert.match(result.text,/Renta Car/);});
test('no comparte token inválido',async()=>{await assert.rejects(loadCarReservationGuide(fixtures({readGuide:async()=>({...guide,publicToken:'invalid'})}).options),/enlace publicado válido/);});
test('alojamientos conserva mensaje, ruta, teléfono y enlace anteriores',async()=>{
 const seen=[];
 const result=await loadPostReservationGuide({reservationId:'lodging-1',origin,readReservation:async()=>({id:'lodging-1',accommodationId:'apt1',status:'reserved',customerName:'Ana',phone:'04141234567'}),readGuide:async id=>{seen.push(id);return {assetType:'lodging',assetId:'apt1',published:true,publicToken:token,assetLabel:'Apartamento'}},readPublicGuide:async()=>({assetType:'lodging',published:true})});
 assert.deepEqual(seen,['lodging-apt1']);assert.match(result.text,/retirar las llaves/);assert.equal(result.phone,'584141234567');
});

test('mensaje solicitado exacto para Daniel Alejandro Moreno Perez',async()=>{
 const record={...car,customerName:'Daniel Alejandro Moreno Perez'};
 const {options}=fixtures({draftKey:carGuideDraftKey(record),readReservation:async()=>record});
 const result=await loadCarReservationGuide(options);
 assert.equal(result.greetingName,'Daniel Moreno');
 assert.equal(result.text,`Hola Daniel Moreno👋 Gracias por reservar tu vehículo con *Alohandote · Renta Car*.

🚘 Consulta en tu guía dónde retirar y devolver el vehículo, así como las indicaciones para tu alquiler.

🆘 Si necesitas asistencia, desde la guía puedes solicitar una grúa y descargar la póliza de seguro.

🔗 ${result.link}`);
 assert.equal(new URL(result.url).searchParams.get('text'),result.text);
 assert.equal(record.customerName,'Daniel Alejandro Moreno Perez');
});
for(const [full,expected] of [
 ['Daniel Alejandro Moreno Perez','Daniel Moreno'],
 ['  Ana   Pérez  ','Ana Pérez'],
 ['José Pérez García','José Pérez'],
 ['María José de la Cruz García','María de la Cruz'],
 ['José','José'],
 ['', ''],
 ['  ',''],
 ['María de los Ángeles Pérez García','María Pérez'],
])test('saludo abreviado '+JSON.stringify(full),()=>assert.equal(shortCarCustomerName(full),expected));
test('el mensaje del panel está normalizado aunque exista una plantilla publicada antigua',async()=>{
 const result=await loadCarReservationGuide(fixtures({readGuide:async()=>({...guide,welcomeTemplate:'TEXTO ANTIGUO'})}).options);
 assert.doesNotMatch(result.text,/TEXTO ANTIGUO/);
});
test('nombre corregido para el saludo conserva texto y enlace sin guardar la reserva',()=>{
 const link=publishedGuideLink(token,origin);
 const text=carGuideWelcomeText('Juan Pérez',link);
 assert.match(text,/^Hola Juan Pérez👋/);assert.ok(text.endsWith(link));
});
