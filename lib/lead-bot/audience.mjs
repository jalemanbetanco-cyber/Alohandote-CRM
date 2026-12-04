import {hash} from './security.mjs';
export const audienceRef=db=>db.collection('leadBotAudit').doc('audience-settings-v1');
export const contactRef=(db,phone)=>db.collection('leadBotAudit').doc('existing-'+hash(phone));
export function normalizePhone(value){let p=String(value||'').trim().replace(/[\s()+.\-]/g,'');if(/^00/.test(p))p=p.slice(2);if(/^0(?:412|414|416|424|426)\d{7}$/.test(p))p='58'+p.slice(1);return /^[1-9]\d{7,14}$/.test(p)?p:'';}
export async function readAudience(db){const d=(await audienceRef(db).get()).data()||{};return {startedAt:d.startedAt||0,ready:d.ready===true,synced:d.synced===true,cursor:d.cursor||'',pages:d.pages||0,imported:d.imported||0};}
export async function audienceAction(db,body,{env=process.env,fetcher=fetch,now=()=>Date.now()}={}){
 const ref=audienceRef(db);let state=await readAudience(db);
 if(body.action==='audienceImport'){
 const lines=String(body.phones||'').split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean);if(!lines.length||lines.length>500)throw Error('Entre 1 y 500 teléfonos por importación.');
 const phones=lines.map(normalizePhone);if(phones.some(p=>!p))throw Error('Hay teléfonos inválidos. Usa un número por línea con código de país.');
 for(let i=0;i<phones.length;i+=200){const b=db.batch();for(const phone of new Set(phones.slice(i,i+200)))b.set(contactRef(db,phone),{kind:'existing-contact',phone,source:'manual',at:now()},{merge:true});await b.commit();}return readAudience(db);
 }
 if(body.action==='audienceConfirm'){
 if(!state.synced||body.confirmed!==true)throw Error('Completa la importación y confirma la revisión del historial.');await ref.set({ready:true,confirmedAt:now()},{merge:true});return readAudience(db);
 }
 if(body.action!=='audienceSync')throw Error('Acción inválida.');
 if(env.WHATSAPP_PROVIDER!=='kapso'||!env.KAPSO_API_KEY||!/^\d+$/.test(env.META_WA_PHONE_NUMBER_ID||''))throw Error('Configura Kapso antes de importar.');
 if(state.synced)return state;
 if(!state.startedAt){await db.runTransaction(async tx=>{const s=await tx.get(ref);if(!s.data()?.startedAt)tx.set(ref,{startedAt:now(),ready:false,synced:false,cursor:'',pages:0,imported:0});});state=await readAudience(db);}
 const version=env.META_GRAPH_VERSION||'v24.0';if(!/^v\d+\.\d+$/.test(version))throw Error('Versión de API inválida.');
 const url=new URL(`https://api.kapso.ai/meta/whatsapp/${version}/${env.META_WA_PHONE_NUMBER_ID}/conversations`);url.searchParams.set('limit','100');if(state.cursor)url.searchParams.set('after',state.cursor);
 const response=await fetcher(url.toString(),{headers:{'X-API-Key':env.KAPSO_API_KEY},signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('No se pudo importar desde Kapso. Reintenta; el bot seguirá protegido.');const data=await response.json();if(!Array.isArray(data.data))throw Error('Respuesta de Kapso inválida.');
 const next=data.paging?.cursors?.after||'';if(next&&next===state.cursor)throw Error('Kapso repitió la página; importación detenida.');
 const phones=[...new Set(data.data.filter(c=>!Number.isFinite(Date.parse(c.created_at))||Date.parse(c.created_at)<=state.startedAt).map(c=>normalizePhone(c.phone_number)).filter(Boolean))];
 await db.runTransaction(async tx=>{const current=(await tx.get(ref)).data()||{};if((current.cursor||'')!==state.cursor||current.synced)return;
 for(const phone of phones)tx.set(contactRef(db,phone),{kind:'existing-contact',phone,source:'kapso-snapshot',at:now()},{merge:true});
 tx.set(ref,{cursor:next,synced:!next,pages:state.pages+1,imported:state.imported+phones.length},{merge:true});});return readAudience(db);
}
