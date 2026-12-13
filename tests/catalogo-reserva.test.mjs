import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bookingSummary,verifiedBookingAmounts,catalogButtonSelection,visualSelectionDecision,reservationCatalogDecision} from '../lib/lead-bot/conversion.mjs';
const now=Date.UTC(2026,11,12,23);
const ref={url:'https://alohandote-guias.vercel.app/?catalogo='+'a'.repeat(36),expiresAt:now+1000};
const item={id:'a',name:'Girasol 4C',finalPrice:145};
const p={...ref,status:'sent-options',query:{startDate:'2026-12-13',endDate:'2026-12-16',people:3,nights:3},items:[item],currency:'USD'};
const session={mode:'bot',stage:'options_sent',serviceKey:'lodging',serviceCatalogs:{lodging:ref},data:{availabilityProposal:p}};
test('reenvía catálogo vigente sin convertir una pregunta en selección',()=>{
 assert.match(reservationCatalogDecision(session,{text:'¿Cómo hago para reservar?'},now),/catalogo=/);
 assert.equal(reservationCatalogDecision(session,{text:'¿Cómo hago para reservar?'},ref.expiresAt),null);
});
test('valida opción, rango y huéspedes; no confía en el importe del texto',()=>{
 const button='Hola, me interesa Girasol 4C del 13/12/2026 al 16/12/2026 para 3 huésped(es). Precio final de la propuesta: USD 1.';
 assert.equal(catalogButtonSelection(session,{text:button},now)?.item.finalPrice,145);
 assert.equal(catalogButtonSelection(session,{text:button.replace('16/12','17/12')},now),null);
 assert.equal(catalogButtonSelection(session,{text:button.replace('3 huésped','4 huésped')},now),null);
});
test('captura identificable elige la unidad; un comprobante no activa la selección',()=>{
 const event={type:'image',text:''};
 assert.equal(visualSelectionDecision(session,event,{status:'image',kind:'lodging',label:'Girasol 4C'},now)?.kind,'booking-summary');
 assert.equal(visualSelectionDecision(session,event,{status:'support',kind:'payment',label:'Girasol 4C'},now),null);
 assert.equal(visualSelectionDecision(session,event,{status:'image',kind:'lodging',label:'Otra unidad'},now),null);
});
test('calcula abono desde tarifa autorizada y excluye limpieza; un viaje requiere cotización',()=>{
 const approvals={approved:[{id:'a',rate:45,cleaning:10}]};
 assert.deepEqual(verifiedBookingAmounts(p,item,approvals,'lodging'),{total:145,deposit:45});
 assert.deepEqual(verifiedBookingAmounts(p,item,{approved:[{id:'a',rate:50,cleaning:0}]},'lodging'),{total:145,deposit:null});
 assert.deepEqual(verifiedBookingAmounts({...p,quotePending:true},item,approvals,'car'),{total:null,deposit:null});
 assert.match(bookingSummary(item,p,'lodging',approvals),/Abono para reservar.*USD 45,00/);
});
