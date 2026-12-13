import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bookingIntent,conversionDecision,applyConversion,finishConversion} from '../lib/lead-bot/conversion.mjs';
const event=text=>({type:'text',text});
const now=1000;
const ref={url:'https://example.com/?catalogo=1',expiresAt:now+1000};
const item={id:'id',name:'Girasol 4C',finalPrice:45};
const p={...ref,status:'sent-options',checkedAt:now,items:[item],currency:'USD'};
const session={mode:'bot',stage:'options_sent',cycle:1,serviceKey:'lodging',serviceCatalogs:{lodging:ref},data:{availabilityProposal:p}};
test('reconoce las preguntas aportadas por el equipo',()=>{
 for(const text of ['Como es el procedimiento para reservar?','Cómo hacemos para reservar?','Como hago para reservar?','Con cuánto se reserva?'])assert.equal(bookingIntent(event(text)),'procedure',text);
 assert.equal(bookingIntent(event('Quiero reservar este..')),'select');
 assert.equal(bookingIntent(event('Como es el procedimiento para cancelar?')),'clarify-cancel');
 assert.equal(bookingIntent(event('¿Cómo cancelo mi reserva?')),'cancel');
});
test('sigue la aclaración para pagar y no confunde fechas o pagos informados',()=>{
 const previous={lastMessage:'Como es el procedimiento para cancelar?',lastInboundAt:now-100};
 assert.equal(bookingIntent(event('Pagar'),previous,now),'procedure');
 assert.equal(bookingIntent(event('Anular'),previous,now),'cancel');
 for(const text of ['Pagar','Ya pagué','Quiero reservar para mañana','¿Cuánto cuesta el alquiler para mañana?','No quiero reservar este'])assert.equal(bookingIntent(event(text),{},now),'');
});
test('nombre simple solo cuando está pendiente, con catálogo y selección vigentes',()=>{
 assert.equal(conversionDecision(session,event('José'),now),null);
 const pending=applyConversion(session,{kind:'name',item},now).session;
 assert.equal(conversionDecision(pending,event('Sí'),now),null);
 assert.equal(conversionDecision(pending,event('Licencia'),now),null);
 assert.equal(conversionDecision(pending,event('José'),ref.expiresAt),null);
 assert.equal(conversionDecision(pending,event('José'),now).name,'José');
 const validating=applyConversion(pending,{kind:'validate',item,name:'José'},now).session;
 const closing=finishConversion(validating,{mode:'bot',proposal:{...p,items:[]}},now);
 assert.equal(closing.handoff,false);
 assert.equal(closing.record.status,'refresh-required');
});
