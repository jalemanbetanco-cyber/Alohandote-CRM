import test from 'node:test';
import assert from 'node:assert/strict';
import {paymentAnswer} from '../lib/lead-bot/lifecycle.mjs';
const details=paymentAnswer({text:'Envíame los datos del pago móvil, zelle, Usdt.'});
const methods='Aceptamos $ efectivo, Zelle, Usdt o Bs tasa euro.';
test('datos completos',()=>{assert.match(details,/^Ok, Métodos de pago disponibles:/);assert.match(details,/01340062880621045613/);assert.match(details,/Titular: Xiomara Zambrano$/)});
for(const [expected,examples] of [
 [details,['Si correcto me envía por favor el Pago móvil','¿Me puedes enviar el pago móvil?', 'Me pasas el Zelle','¿Cuál es el correo de Binance?', 'Datos para pagar','¿Dónde transfiero?', 'A qué número hago el pago','Dame los datos de USDT','Pásame la cuenta bancaria','Datos de pago por favor','Me mandas el Banesco','¿Cuál es su pago móvil?']],
 [methods,['¿Qué métodos de pago aceptan?', '¿Aceptan Zelle?', '¿Reciben Bs?', 'Puedo pagar por transferencia?', '¿Cómo les pago?', '¿Cuáles son las formas de pago?', '¿Tienen pago móvil?', '¿Aceptan USDT?']],
 ['', ['Ya pagué por pago móvil','Te envío mis datos de Zelle','Tengo un problema con el carro','Quiero reservar','Comprobante de pago móvil','No me envíes los datos de pago','Reembolso por Zelle','Urgente accidente, dame el pago móvil','Ya les envié el pago móvil','¿Cuánto tengo que pagar?']]
])for(const text of examples)test(text,()=>assert.equal(paymentAnswer({text}),expected));
test('pregunta por los datos que debe enviar el propio cliente',()=>assert.equal(paymentAnswer({text:'¿Qué datos les envío para pagar?'}),''));
test('consulta de formas de pago',()=>assert.equal(paymentAnswer({text:'¿Cómo hago para pagar?'}),methods));
