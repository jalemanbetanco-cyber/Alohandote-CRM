import test from 'node:test';
import assert from 'node:assert/strict';
import {paymentAnswer} from '../lib/lead-bot/lifecycle.mjs';
import {commercialCourtesy,freshSession,stepSession} from '../src/modules/leadBot/flow.mjs';
import {DEFAULT_CONFIG as content} from '../src/modules/leadBot/config.mjs';
const info=paymentAnswer({text:'Datos para pagar'});
const methods=paymentAnswer({text:'Métodos de pago'});
const s={...freshSession(),flowSchema:3,serviceKey:'car',stage:'car_quote',mode:'bot',data:{answers:{},modelPreference:'saipa'}};
const send=(session,text)=>stepSession(session,{type:'text',text},{content,now:new Date('2026-12-17T15:00Z'),carAvailabilityMode:'auto'});
for(const text of ['Pásame los datos','Envíame los datos','Mándame los datos','Me pasas los datos por favor','Buenos días Hermano Pásame los datos','¿Podrías enviarme los datos?','Me puede enviar los datos','Dame tus datos']){
 test(text,()=>{assert.ok(info);assert.ok(paymentAnswer({text})===info)});
}
for(const text of ['Metidos de pago?','Métodos de pago?','Metdos de pago','Formas de pago?'])test(text,()=>{assert.ok(methods);assert.ok(paymentAnswer({text})===methods)});
for(const text of ['Pásame los datos del apartamento','Pásame los datos del contrato','Pásame los datos de la reserva','No me envíes los datos','Ya pagué','Pásame los datos necesito una grúa','Qué datos les envío para pagar']){
 test(text,()=>assert.ok(paymentAnswer({text})!==info));
}
for(const text of ['Muchas gracias por la información, ya agendé su número.','Gracias por la información','Muchas gracias','Le estaré contactando al tener la fecha exacta','No tengo aún fecha exacta','Aún no tengo las fechas definidas','Te aviso cuando tenga la fecha','Solo estoy consultando']){
 test(text,()=>{const r=send(s,text);assert.ok(commercialCourtesy(s,{text}));assert.ok(r.reply&&!/[?¿]/.test(r.reply));assert.ok(!r.availability);assert.equal(r.session.stage,'car_quote');assert.equal(r.session.data.modelPreference,'saipa')});
}
test('nueva consulta retoma fechas',()=>{const r=send(send(s,'No tengo aún fecha exacta').session,'18 de diciembre 9am al 19 de diciembre 9am');assert.ok(r.availability);assert.equal(r.session.data.startDate,'2026-12-18');assert.equal(r.session.data.modelPreference,'saipa')});
test('agradecimiento con solicitud',()=>assert.equal(commercialCourtesy(s,{text:'Gracias, quiero alquilar un vehículo mañana'}),''));
test('no fechas exactas pero consulta real',()=>assert.equal(commercialCourtesy(s,{text:'No tengo fecha exacta, ¿tienen autos automáticos?'}),''));
test('respeta asesor',()=>assert.equal(commercialCourtesy({...s,mode:'human'},{text:'No tengo aún fecha exacta'}),''));
test('respeta archivos',()=>{assert.equal(commercialCourtesy(s,{type:'image',text:'Muchas gracias'}),'');assert.equal(paymentAnswer({type:'image',text:'Pásame los datos'}),'')});
