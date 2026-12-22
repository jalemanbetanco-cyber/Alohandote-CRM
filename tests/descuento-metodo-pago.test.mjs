import test from 'node:test';
import assert from 'node:assert/strict';
import {paymentAnswer,passiveInbound} from '../lib/lead-bot/lifecycle.mjs';
const answer='No, mantenemos el mismo precio para cualquier método de pago. 😊';
for(const text of ['Corazón   No hay algún descuento si pago en divisa','¿Hay descuento en divisas?', 'Si te pago en efectivo, ¿hay descuento?', 'Hola, buenas tardes. ¿Tienen algún descuento pagando en dólares?', 'Por Zelle hacen descuento?', '¿Hay rebaja por pago móvil?', 'Si pago en euros hay algún descuento?', '¿Ofrecen descuentos por transferencia?']){
 test(text,()=>{const e={type:'text',text};assert.equal(passiveInbound({stage:'human'},e),false);assert.equal(paymentAnswer(e),answer)});
}
for(const text of ['Ya pagué en divisas','Comprobante de pago en efectivo','Hazme un descuento si pago en efectivo','Hay descuento por 5 noches','¿Hay descuento en efectivo y disponibilidad mañana?', '¿Hay descuento si pago en divisa? Necesito un reembolso','¿Hay descuento en dólares? Me urge una grúa','¿Hay descuento de 10% en efectivo?', '¿Cómo pago?', '¿Cuánto cuesta en dólares?']){
 test(text,()=>assert.notEqual(paymentAnswer({type:'text',text}),answer));
}
test('adjunto',()=>assert.notEqual(paymentAnswer({type:'image',text:'Hay descuento en efectivo'}),answer));
