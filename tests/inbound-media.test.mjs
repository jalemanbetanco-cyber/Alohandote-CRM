import test from 'node:test';import assert from 'node:assert/strict';
import {extractInboundMedia,mediaEnabled,interpretInboundMedia,downloadInboundMedia} from '../lib/lead-bot/inboundMedia.mjs';
import {incomingMessages} from '../lib/lead-bot/security.mjs';
const env={BOT_MEDIA_ENABLED:'true',BOT_MEDIA_IMAGES_ENABLED:'true',BOT_MEDIA_TEST_PHONES:'56912345678',OPENAI_API_KEY:'fake-openai',WHATSAPP_PROVIDER:'kapso',META_GRAPH_VERSION:'v23.0',META_WA_PHONE_NUMBER_ID:'1234',KAPSO_API_KEY:'fake-kapso'};
const audio={id:'event',phone:'56912345678',type:'audio',text:'',media:{id:'123456789',kind:'audio',mime:'audio/ogg'}};
const image={...audio,type:'image',media:{...audio.media,kind:'image',mime:'image/jpeg'}};
const s={mode:'bot',serviceKey:'car'},lookup={signals:[],uncertain:false};
const run=(e,fetcher,session=s,extra={})=>interpretInboundMedia(e,session,{env:{...env,...extra},fetcher,lookup,now:Date.UTC(2026,11,10)});
function mock(e,output,metaUrl='https://media.kapso.ai/file'){
 const calls=[];const mime=e.media.mime;
 const fetcher=async(url,opts)=>{calls.push({url,opts});if(calls.length===1)return Response.json({id:e.media.id,url:metaUrl,mime_type:mime,file_size:3});if(calls.length===2)return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':mime}});return Response.json(output);};
 return {calls,fetcher};
}
test('voice media IDs extracted; URL injection rejected',()=>{assert.equal(extractInboundMedia({type:'audio',audio:{id:'123456789',mime_type:'audio/ogg; codecs=opus'}}).mime,'audio/ogg');assert.equal(extractInboundMedia({type:'audio',audio:{id:'https://evil.test'}}),null)});
test('webhook keeps authenticated media ID and image caption',()=>{const now=Date.now();const [e]=incomingMessages({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:'1'},messages:[{id:'a',from:audio.phone,timestamp:String(Math.floor(now/1000)),type:'image',image:{id:'123456789',caption:'Me interesa'}}]}}]}]},'1',now);assert.equal(e.media.kind,'image');assert.equal(e.text,'Me interesa')});
test('test phone only by default',()=>assert.equal(mediaEnabled({...audio,phone:'56911111111'},env),false));
test('audio passes transcript to normal text flow',async()=>{const m=mock(audio,{text:'Necesito un vehículo del 15 al 18 de diciembre a las 10 am'});const r=await run(audio,m.fetcher);assert.equal(r.status,'text');assert.match(r.text,/15 al 18/);assert.equal(m.calls[2].opts.body.get('model'),'gpt-transcribe');assert.equal(m.calls[2].opts.headers.Authorization,'Bearer fake-openai')});
test('image classifies visible model without selecting it',async()=>{const m=mock(image,{choices:[{message:{content:'{"kind":"vehicle","label":"Saipa Quick"}'}}]});assert.deepEqual(await run(image,m.fetcher),{status:'image',kind:'vehicle',label:'Saipa Quick'})});
test('payment image never confirms money',async()=>{const m=mock(image,{choices:[{message:{content:'{"kind":"payment","label":"123456789"}'}}]});assert.deepEqual(await run(image,m.fetcher),{status:'support',kind:'payment'})});
test('sensitive audio transcript is not forwarded',async()=>{const m=mock(audio,{text:'Ya pagué, mi cuenta bancaria es 123456789'});assert.deepEqual(await run(audio,m.fetcher),{status:'support',kind:'payment-or-private'})});
test('human mode skips all external calls',async()=>{let n=0;const r=await run(audio,async()=>{n++},{mode:'human'});assert.equal(r.status,'protected');assert.equal(n,0)});
test('known payment caption is not uploaded',async()=>{let n=0;const r=await run({...image,text:'Comprobante de transferencia'},async()=>{n++});assert.equal(r.status,'protected');assert.equal(n,0)});
test('untrusted download host is blocked before credentials leave',async()=>{const m=mock(audio,{text:'hola'},'https://evil.test/file');assert.equal((await run(audio,m.fetcher)).status,'failed');assert.equal(m.calls.length,1)});
test('public Meta CDN never receives Kapso credential',async()=>{const m=mock(audio,{text:'hola'},'https://lookaside.fbsbx.com/file');await run(audio,m.fetcher);assert.deepEqual(m.calls[1].opts.headers,{});assert.equal(m.calls[1].opts.redirect,'error')});
test('images can be disabled independently',async()=>assert.equal((await run(image,()=>{throw Error('unexpected')},s,{BOT_MEDIA_IMAGES_ENABLED:'false'})).status,'disabled'));
test('oversized metadata fails before download',async()=>{let n=0;const r=await run(audio,async()=>{n++;return Response.json({id:audio.media.id,url:'https://media.kapso.ai/file',mime_type:'audio/ogg',file_size:6*1024*1024})});assert.equal(r.status,'failed');assert.equal(n,1)});
test('application/ogg alias is accepted on download',async()=>{let calls=0;const r=await run(audio,async()=>{calls++;if(calls===1)return Response.json({id:audio.media.id,url:'https://media.kapso.ai/file',mime_type:'audio/ogg'});if(calls===2)return new Response(new Uint8Array([1,2]),{headers:{'content-type':'application/ogg'}});return Response.json({text:'Necesito un vehículo'});});assert.equal(r.status,'text');});
test('explicit unavailable model falls back once',async()=>{let calls=0;const r=await run(audio,async(u,o)=>{calls++;if(calls===1)return Response.json({id:audio.media.id,url:'https://media.kapso.ai/file',mime_type:'audio/ogg'});if(calls===2)return new Response(new Uint8Array([1,2]),{headers:{'content-type':'audio/ogg'}});if(calls===3)return Response.json({error:{code:'model_not_found'}},{status:404});assert.equal(o.body.get('model'),'gpt-4o-mini-transcribe');return Response.json({text:'Necesito un vehículo'});});assert.equal(r.status,'text');assert.equal(calls,4);});
test('failed provider fetch logs only stage/code/status',async()=>{const old=console.warn,logs=[];console.warn=(...args)=>logs.push(args.join(' '));try{const r=await run(audio,async()=>Response.json({error:{code:'denied',message:'secret private contents'}},{status:403}));assert.equal(r.status,'failed');assert.match(logs.join(' '),/provider-metadata/);assert.match(logs.join(' '),/403/);assert.doesNotMatch(logs.join(' '),/secret|private contents|fake-kapso/);}finally{console.warn=old;}});
test('401 download falls back to exact Kapso message mirror without leaking credentials',async()=>{
 const e={...audio,id:'wamid.HBgLtest1234567'};
 let calls=0;
 const r=await run(e,async(url,opts)=>{
  calls++;
  if(calls===1)return Response.json({id:e.media.id,url:'https://lookaside.fbsbx.com/file',mime_type:'audio/ogg'});
  if(calls===2){assert.deepEqual(opts.headers,{});return new Response('',{status:401});}
  if(calls===3){assert.match(url,/meta\/whatsapp\/v23.0\/1234\/messages\/wamid/);assert.equal(opts.headers['X-API-Key'],'fake-kapso');return Response.json({data:{id:e.id,from:e.phone,type:'audio',audio:{id:e.media.id,mime_type:'audio/ogg'},kapso:{media_url:'https://media.kapso.ai/mirror'}}});}
  if(calls===4)return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'audio/ogg'}});
  return Response.json({text:'Necesito alquilar un vehículo'});
 });
 assert.equal(r.status,'text');assert.equal(calls,5);
});
test('mirror rejects another sender',async()=>{
 const e={...audio,id:'wamid.HBgLtest1234567'};let calls=0;
 const r=await run(e,async()=>{calls++;if(calls===1)return Response.json({id:e.media.id,url:'https://lookaside.fbsbx.com/file',mime_type:'audio/ogg'});if(calls===2)return new Response('',{status:401});return Response.json({data:{id:e.id,from:'56999999999',type:'audio',audio:{id:e.media.id},kapso:{media_url:'https://media.kapso.ai/mirror'}}});});
 assert.equal(r.status,'failed');assert.equal(calls,3);
});

test('signed Kapso download is preferred and uses token only',async()=>{
 let n=0;
 const r=await run(audio,async(url,opts)=>{
  n++;
  if(n===1)return Response.json({id:audio.media.id,url:'https://lookaside.fbsbx.com/file',download_url:'https://api.kapso.ai/meta/whatsapp/media_download?token=temporary',mime_type:'audio/ogg'});
  if(n===2){assert.equal(url,'https://api.kapso.ai/meta/whatsapp/media_download?token=temporary');assert.deepEqual(opts.headers,{});assert.equal(opts.redirect,'error');return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'application/octet-stream'}});}
  return Response.json({text:'Necesito un vehículo'});
 });
 assert.equal(r.status,'text');assert.equal(n,3);
});
test('signed download rejects hostile host and missing token',async()=>{
 for(const download_url of ['https://evil.test/meta/whatsapp/media_download?token=x','https://api.kapso.ai/meta/whatsapp/media_download','https://api.kapso.ai/other?token=x']){
 let n=0;const r=await run(audio,async()=>{n++;return Response.json({id:audio.media.id,download_url,mime_type:'audio/ogg'});});assert.equal(r.status,'failed');assert.equal(n,1);
 }
});
test('mirror network error logs exact stage',async()=>{
 const e={...audio,id:'wamid.HBgLtest1234567'};let n=0;const old=console.warn,logs=[];console.warn=(...v)=>logs.push(v.join(' '));
 try{const r=await run(e,async()=>{n++;if(n===1)return Response.json({id:e.media.id,url:'https://lookaside.fbsbx.com/file',mime_type:'audio/ogg'});if(n===2)return new Response('',{status:401});throw new TypeError('private url');});assert.equal(r.status,'failed');assert.match(logs.join(' '),/kapso-mirror/);assert.doesNotMatch(logs.join(' '),/private url/);}finally{console.warn=old;}
});
import {visualSelectionDecision} from '../lib/lead-bot/conversion.mjs';
test('visual caption selects only exact unique item from delivered unexpired catalogue',()=>{
 const now=Date.now(),url='https://alohandote-guias.vercel.app/?catalogo=abc',item={id:'s30',name:'Dongfeng S30 Automático'},session={mode:'bot',stage:'options_sent',serviceKey:'car',data:{availabilityProposal:{status:'sent-options',url,expiresAt:now+10000,items:[item]}},serviceCatalogs:{car:{url,expiresAt:now+10000}}},e={type:'image',text:'Quiero este'},result={status:'image',kind:'vehicle',label:item.name};
 assert.deepEqual(visualSelectionDecision(session,e,result,now),{kind:'name',item});
 for(const txt of ['', '¿Quiero este?','No quiero este','Quiero este para otras fechas','¿Cuánto cuesta?'])assert.equal(visualSelectionDecision(session,{...e,text:txt},result,now),null);
 assert.equal(visualSelectionDecision(session,e,{...result,label:'Otro vehículo'},now),null);
 assert.equal(visualSelectionDecision(session,e,result,now+20000),null);
 assert.equal(visualSelectionDecision({...session,mode:'human'},e,result,now),null);
 assert.equal(visualSelectionDecision({...session,serviceCatalogs:{}},e,result,now),null);
 assert.equal(visualSelectionDecision({...session,data:{availabilityProposal:{...session.data.availabilityProposal,items:[item,{...item,id:'s30-2'}]}}},e,result,now).kind,'clarify');
});

test('short visual unit label matches full catalogue title without confusing #5 and #50',()=>{
 const now=Date.now(),url='https://alohandote-guias.vercel.app/?catalogo=abc',item={id:'q5',name:'Saipa quick #5 - Sincrónico, Negro'},other={id:'q50',name:'Saipa quick #50 - Sincrónico, Negro'},session={mode:'bot',stage:'options_sent',serviceKey:'car',data:{availabilityProposal:{status:'sent-options',url,expiresAt:now+10000,items:[item,other]}},serviceCatalogs:{car:{url,expiresAt:now+10000}}},e={type:'image',text:'Quiero este'},result={status:'image',kind:'vehicle',label:'Saipa quick #5'};
 assert.deepEqual(visualSelectionDecision(session,e,result,now),{kind:'name',item});
 for(const label of ['Saipa quick #6','Saipa quick #5 automático','Saipa quick #5 blanco','Saipa'])assert.equal(visualSelectionDecision(session,e,{...result,label},now),null);
 assert.equal(visualSelectionDecision(session,e,{...result,label:'Saipa quick'},now).kind,'clarify');
 const duplicate={id:'q5b',name:'Saipa Quick #5 - Automático, Blanco'};
 assert.equal(visualSelectionDecision({...session,data:{availabilityProposal:{...session.data.availabilityProposal,items:[item,duplicate]}}},e,result,now).kind,'clarify');
});

test('A60 without fleet number matches only unique candidate or asks for exact unit',()=>{
 const now=Date.now(),url='https://alohandote-guias.vercel.app/?catalogo=abc',item={id:'a3',name:'Dongfeng A60 #3 - Automático'},other={id:'s30',name:'Dongfeng S30 Automático'},duplicate={id:'a4',name:'Dongfeng A60 #4 - Automático'},session={mode:'bot',stage:'options_sent',serviceKey:'car',data:{availabilityProposal:{status:'sent-options',url,expiresAt:now+10000,items:[item,other]}},serviceCatalogs:{car:{url,expiresAt:now+10000}}},e={type:'image',text:'Quiero este'},result={status:'image',kind:'vehicle',label:'Dongfeng A60'};
 assert.deepEqual(visualSelectionDecision(session,e,result,now),{kind:'name',item});
 assert.equal(visualSelectionDecision(session,e,{...result,label:'Dongfeng A60 #4'},now),null);
 assert.equal(visualSelectionDecision(session,e,{...result,label:'Dongfeng A60 sincrónico'},now),null);
 assert.equal(visualSelectionDecision({...session,data:{availabilityProposal:{...session.data.availabilityProposal,items:[item,duplicate]}}},e,result,now).kind,'clarify');
});

test('guest audio exception respects manual lock, human inactivity and images',async()=>{const guest={mode:'human',guestContext:{source:'guide-self-reported',endDate:'2027-01-22'}};const now=Date.UTC(2026,11,10);const e={...audio,at:now};for(const session of [{...guest,humanPauseReason:'manual-lock'},{...guest,lastHumanAt:now-120000},{...guest,lastError:'uncertain'},{...guest,supportContext:{status:'pending',reason:'payment'}}]){let calls=0;assert.equal((await run(e,async()=>{calls++},session)).status,'protected');assert.equal(calls,0);}const m=mock(e,{text:'Necesito un vehículo'});assert.equal((await run(e,m.fetcher,guest)).status,'text');let calls=0;assert.equal((await run(image,async()=>{calls++},guest)).status,'protected');assert.equal(calls,0);});
