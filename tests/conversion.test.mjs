import test from 'node:test';
import assert from 'node:assert/strict';
import {conversionDecision as decide,applyConversion as apply,finishConversion as finish,conversionLeadFields} from '../lib/lead-bot/conversion.mjs';
const now=Date.UTC(2026,11,8,12),url='https://alohandote-guias.vercel.app/?catalogo='+ 'a'.repeat(36);
const items=[{id:'a',name:'Saipa Quick Automático',finalPrice:190},{id:'b',name:'Saipa Quick Sincrónico',finalPrice:160}];
const proposal={status:'sent-options',url,expiresAt:now+3600000,checkedAt:now,items,currency:'EUR',query:{startDate:'2026-12-15',endDate:'2026-12-18',deliveryTime:'10:00',returnTime:'10:00'}};
const session=()=>({mode:'bot',stage:'options_sent',serviceKey:'car',cycle:2,data:{availabilityProposal:proposal,startDate:'2026-12-15',endDate:'2026-12-18'},serviceCatalogs:{car:{url,expiresAt:proposal.expiresAt}},commercialInfoContext:{kind:'list',source:'catalog',catalogUrl:url,service:'car',at:now,ids:['b','a']}});
const d=(s,t,extra={})=>decide(s,{text:t,type:'text',...extra},now);
const pick=()=>apply(session(),d(session(),'Me interesa el Saipa automático'),now).session;
test('unique selection',()=>assert.equal(d(session(),'Me interesa el Saipa automático').item.id,'a'));
test('ambiguous model',()=>assert.equal(d(session(),'Me interesa el Saipa Quick').kind,'clarify'));
test('number maps to shown order',()=>assert.equal(d(session(),'Quiero reservar la opción 1').item.id,'b'));
test('no bare number capture',()=>assert.equal(d(session(),'2'),null));
test('no undelivered catalog',()=>assert.equal(d({...session(),serviceCatalogs:{}},'Me interesa el Saipa automático'),null));
test('no expired catalog',()=>assert.equal(decide(session(),{text:'Me interesa el Saipa automático'},now+3600001),null));
test('human mode',()=>assert.equal(d({...session(),mode:'human'},'Me interesa el Saipa automático'),null));
test('name prompt',()=>assert.equal(pick().data.conversion.status,'awaiting-name'));
test('name details',()=>assert.equal(d(pick(),'A nombre de Carlos Rodríguez').name,'Carlos Rodríguez'));
test('single name explicitly requested',()=>assert.equal(d(pick(),'A nombre de José').name,'José'));
test('greeting is not name',()=>assert.equal(d(pick(),'Muchas gracias'),null));
test('new dates are not name',()=>assert.equal(d(pick(),'Mejor del 17 al 19'),null));
test('change of service ignored',()=>assert.equal(decide(pick(),{text:'Necesito un apartamento'},now,null,'lodging'),null));
test('price question not name',()=>assert.equal(d(pick(),'¿Cuánto debo pagar?'),null));
test('negative intent ignored',()=>assert.equal(d(session(),'No me interesa el Saipa automático'),null));
test('payment instructions not interpreted as name',()=>assert.equal(d(pick(),'Ya pagué'),null));
test('audio ignored',()=>assert.equal(d(pick(),'Carlos Rodríguez',{type:'audio'}),null));
test('name triggers actual search and preserves dates',()=>{const a=apply(pick(),d(pick(),'Carlos Rodríguez'),now);assert.equal(a.availability,true);assert.equal(a.session.data.startDate,'2026-12-15');assert.equal(a.session.data.aiNeedsConfirmation,false);});
const validating=()=>apply(pick(),d(pick(),'Carlos Rodríguez'),now).session;
const result=(p=proposal)=>({mode:'bot',stage:'options_sent',proposal:p});
test('verified selection produces quote-ready',()=>{const f=finish(validating(),result(),now);assert.equal(f.handoff,true);assert.equal(f.record.price,190);assert.equal(f.selected.id,'a');});
test('price updated from fresh search',()=>assert.equal(finish(validating(),result({...proposal,items:[{...items[0],finalPrice:210}]}),now).record.price,210));
test('selected vehicle disappears',()=>{const f=finish(validating(),result({...proposal,items:[items[1]]}),now);assert.equal(f.handoff,false);assert.equal(f.record.status,'refresh-required');});
test('technical failure is review',()=>assert.equal(finish(validating(),{mode:'human'},now).record.status,'review'));
test('travel does not quote local rate',()=>assert.equal(finish(validating(),result({...proposal,quotePending:true}),now).record.price,null));
test('stale recheck cannot confirm',()=>assert.equal(finish(validating(),result({...proposal,checkedAt:now-1}),now).handoff,false));
test('lead summary is not reservation',()=>{const f=finish(validating(),result(),now),fields=conversionLeadFields({conversion:f.record,chosenOption:f.selected});assert.equal(fields.botNeedsHuman,true);assert.equal(fields.status,undefined);assert.equal(fields.botConversion.status,'quote-ready');});
test('normal search unaffected',()=>assert.equal(finish(session(),result(),now),null));
test('mixed question selection',()=>assert.equal(d(session(),'Me interesa el Saipa automático. ¿Cuánto tengo que pagar para reservar?').item.id,'a'));
test('lodging selection',()=>{const s=session();s.serviceKey='lodging';s.data.availabilityProposal={...proposal,items:[{id:'v',name:'Res. Vistamar',finalPrice:145}],currency:'USD'};s.serviceCatalogs={lodging:{url,expiresAt:proposal.expiresAt}};assert.equal(d(s,'Me interesa el Vistamar').item.id,'v');});
test('CP110: actual catalog label with AT abbreviation',()=>{
 const s=session();s.data.availabilityProposal={...proposal,items:[{id:'a',name:'Saipa Quick #3 - AT, Gris oscuro',finalPrice:190},{id:'b',name:'Dongfeng S30 AT',finalPrice:190}]};
 assert.equal(d(s,'Me interesa el Saipa automático.').item.id,'a');
});
test('CP110: transmission stored separately, not in commercial name',()=>{
 const s=session();s.data.availabilityProposal={...proposal,items:[{id:'a',name:'Saipa Quick #3 - Gris oscuro',finalPrice:190},{id:'b',name:'Saipa Quick #1 - Plateado',finalPrice:160}]};
 const meta=[{id:'a',brand:'Saipa',model:'Quick',transmission:'Automática'},{id:'b',brand:'Saipa',model:'Quick',transmission:'Sincrónica'}];
 const selected=decide(s,{text:'Me interesa el Saipa automático.',type:'text'},now,null,'car',meta);
 assert.equal(selected.item.id,'a');
 const next=apply(s,selected,now);assert.match(next.reply,/nombre/);assert.equal(next.availability,undefined);
 assert.equal(d(next.session,'A nombre de Carlos Rodríguez.').kind,'validate');
});
test('CP110: no false automatic match from manual metadata',()=>{
 const s=session();s.data.availabilityProposal={...proposal,items:[{id:'a',name:'Saipa Quick #3 Gris oscuro',finalPrice:190}]};
 assert.equal(decide(s,{text:'Me interesa el Saipa automático'},now,{catalogSelection:{id:'a',url,service:'car'}},'car',[{id:'a',transmission:'Manual'}]),null);
});
test('two automatic Saipas require clarification',()=>{
 const s=session();s.data.availabilityProposal={...proposal,items:[{id:'a',name:'Saipa Quick #3 AT',finalPrice:190},{id:'b',name:'Saipa Quick #4 AT',finalPrice:190}]};
 const pick=d(s,'Me interesa el Saipa automático');assert.equal(pick.kind,'clarify');
 const next=apply(s,pick,now);next.session.commercialInfoContext=next.info;
 assert.equal(d(next.session,'2').item.id,'b');
});
test('metadata comes exclusively from exact previously sent catalogue',async()=>{
 const {readSelectionMetadata}=await import('../lib/lead-bot/conversion.mjs');
 const s=session();const db={collection(name){assert.equal(name,'publicAvailabilityCatalogs');return {doc(id){assert.equal(id,'a'.repeat(36));return {async get(){return {data:()=>({published:true,assetType:'cars',expiresAt:new Date(now+60000).toISOString(),items:[{id:'a',transmission:'Automática'},{id:'not-in-proposal',transmission:'Manual'}]})}}}}}}};
 const metadata=await readSelectionMetadata(db,s,{text:'Me interesa el Saipa automático'},now,{mode:'auto',origin:'https://alohandote-guias.vercel.app/'});
 assert.deepEqual(metadata.map(x=>x.id),['a']);
});
test('metadata cannot be fetched from untrusted origin',async()=>{
 const {readSelectionMetadata}=await import('../lib/lead-bot/conversion.mjs');
 assert.deepEqual(await readSelectionMetadata({collection(){throw Error('unexpected')}},session(),{text:'Me interesa el Saipa automático'},now,{mode:'auto',origin:'https://invalid.example'}),[]);
});
test('CP110 V2: after fallback search, preserve selection instead of ending at catalogue',async()=>{
 const {followThroughSelection}=await import('../lib/lead-bot/conversion.mjs');
 const s=session();s.serviceCatalogs={};s.stage='availability_search';
 const p={...proposal,query:{...proposal.query,transmission:'automatic'},items:[{id:'a',name:'Saipa Quick #3 Gris oscuro',finalPrice:190},{id:'b',name:'Dongfeng S30',finalPrice:190}]};
 const reference={url:p.url,expiresAt:p.expiresAt};
 const next=await followThroughSelection({}, {session:s,event:{text:'Me interesa el Saipa automático.'},resolved:result(p),reference,now,explicitService:'car',policy:{mode:'auto',origin:'https://alohandote-guias.vercel.app/'}});
 assert.match(next.reply,/nombre/);assert.equal(next.session.data.conversion.id,'a');
 assert.equal(d(next.session,'A nombre de Carlos Rodríguez.').kind,'validate');
});
test('CP110 V2: unknown model does not select unrelated car',async()=>{
 const {followThroughSelection}=await import('../lib/lead-bot/conversion.mjs');
 const s=session();const p={...proposal,items:[{id:'b',name:'Dongfeng S30 AT',finalPrice:190}]};
 const next=await followThroughSelection({}, {session:s,event:{text:'Me interesa el Saipa automático.'},resolved:result(p),reference:{url:p.url,expiresAt:p.expiresAt},now,explicitService:'car'});
 assert.match(next.reply,/no aparece entre las opciones disponibles/);assert.equal(next.session.data.conversion,null);
});
test('CP110 V2: no catalogue, no closing',async()=>{
 const {followThroughSelection}=await import('../lib/lead-bot/conversion.mjs');
 assert.equal(await followThroughSelection({}, {session:session(),event:{text:'Me interesa el Saipa automático.'},resolved:{mode:'human'},reference:null,now}),null);
});
test('CP110 V2: new dates and cross-service requests keep normal path',async()=>{
 const {isSelectionFollowThrough}=await import('../lib/lead-bot/conversion.mjs');
 assert.equal(isSelectionFollowThrough({text:'Me interesa el Saipa automático del 17 al 19'},'car','car'),false);
 assert.equal(isSelectionFollowThrough({text:'Me interesa el apartamento'},'car','lodging'),false);
 assert.equal(isSelectionFollowThrough({text:'Me interesa el Saipa automático. ¿Tiene aire?'},'car','car'),false);
});
test('refinement: new alternatives arrive in one message with catalogue link',async()=>{
 const {composeConversionMessages,followThroughSelection}=await import('../lib/lead-bot/conversion.mjs');
 const p={...proposal,items:[{id:'b',name:'Dongfeng S30 Automático',finalPrice:190},{id:'c',name:'Dongfeng A60 Automático',finalPrice:190}]};
 const reference={url:p.url,expiresAt:p.expiresAt},resolved={...result(p),messages:[{type:'text',text:'Encontré opciones. '+url+' Elige una opción.'}]};
 const next=await followThroughSelection({}, {session:session(),event:{text:'Me interesa el Saipa automático.'},resolved,reference,now,explicitService:'car'});
 const out=composeConversionMessages(resolved,{postSelection:next,reference});
 assert.equal(out.messages.length,1);assert.match(out.messages[0].text,/no aparece entre las opciones/);assert.match(out.messages[0].text,/1\. Dongfeng S30/);assert.match(out.messages[0].text,/2\. Dongfeng A60/);assert.match(out.messages[0].text,/catalogo=/);assert.doesNotMatch(out.messages[0].text,/Elige una opción/);
});
test('refinement: verified closing sends confirmation only and cleans punctuation',async()=>{
 const {composeConversionMessages}=await import('../lib/lead-bot/conversion.mjs');
 const s=validating();s.data.conversion.name='Carlos Rodríguez.';
 const f=finish(s,result(),now);
 const out=composeConversionMessages({...result(),messages:[{type:'text',text:'Catálogo '+url}]},{closing:f,reference:{url}});
 assert.equal(out.messages.length,1);assert.equal(out.internalRevalidation,true);assert.match(out.messages[0].text,/¡Gracias, Carlos Rodríguez!/);assert.doesNotMatch(out.messages[0].text,/catalogo=|según la consulta/);
});
test('refinement: changed availability still sends updated alternative catalogue',async()=>{
 const {composeConversionMessages}=await import('../lib/lead-bot/conversion.mjs');
 const p={...proposal,items:[items[1]]};const f=finish(validating(),result(p),now);
 const out=composeConversionMessages({...result(p),messages:[{type:'text',text:'Catálogo '+url}]},{closing:f,reference:{url}});
 assert.equal(out.internalRevalidation,false);assert.ok(out.messages.some(m=>m.text.includes(url)));
});
test('refinement: ordinary search and travel images are preserved',async()=>{
 const {composeConversionMessages}=await import('../lib/lead-bot/conversion.mjs');
 const messages=[{type:'image',url:'https://example.invalid/travel.png'},{type:'text',text:'Catálogo '+url}];
 const ordinary=composeConversionMessages({messages},{reference:{url}});
 assert.deepEqual(ordinary.messages,messages);
 const updated=composeConversionMessages({messages},{postSelection:{reply:'¿Cuál prefieres?'},reference:{url}});
 assert.equal(updated.messages[0],messages[0]);assert.match(updated.messages[1].text,/catalogo=/);
});
