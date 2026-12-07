// A preferred unit is not an exclusive requirement unless the customer explicitly says so.
// Never modify dates, times, capacity, budget, travel destination, location or transmission.
export function exclusiveAssetRequest(text){
 const n=String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 return /\b(?:solo|solamente|unicamente|exclusivamente)\s+(?:quiero\s+|me interesa\s+|necesito\s+)?(?:ese|esa|este|esta|el mismo|la misma|el dongfeng|el saipa|el chery|el a60|el s30|el apartamento|el vehiculo|la opcion)\b|\b(?:no quiero otro|no quiero otra|no me interesa otro|no me interesa otra|no acepto alternativas|sin alternativas)\b/.test(n);
}
export async function resolveWithCatalogContinuity(resolve,db,args,{mayRetry=async()=>true}={}){
 const first=await resolve(db,args),session=args.session,data=session.data||{};
 if(first?.mode!=='bot'||first.stage!=='options_empty'||first.proposal?.status!=='no-options'||!data.rememberedAssetId||data.exclusiveAsset===true)return {resolved:first,broadened:false};
 // Only broaden the exact-unit filter. The original resolver is responsible for all
 // authorization, hour overlap, pricing, photo, capacity and final calendar rechecks.
 if(!await mayRetry())return {resolved:first,broadened:false};
 const widened={...data};delete widened.rememberedAssetId;delete widened.exclusiveAsset;
 let second;
 try{second=await resolve(db,{...args,session:{...session,data:widened}});}catch{return {resolved:first,broadened:false};}
 if(second?.mode!=='bot'||second.stage!=='options_sent'||second.proposal?.status!=='sent-options'||!second.proposal?.url||!second.proposal.items?.length)return {resolved:first,broadened:false};
 return {resolved:second,broadened:true};
}
export function explainBroadenedCatalog(resolved){
 const messages=Array.isArray(resolved?.messages)?resolved.messages:[];
 const index=messages.findIndex(m=>m.type==='text'&&typeof m.text==='string'&&m.text.includes('catalogo='));
 if(index<0)return resolved;
 return {...resolved,messages:messages.map((m,i)=>i===index?{...m,text:'No encontré disponibilidad verificada para la opción que elegiste. Te comparto otras opciones para las mismas fechas.\n\n'+m.text}:m)};
}
