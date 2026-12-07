// Short-lived references only. No prices, conversation text or private records.
export const INFO_TTL=30*60000;
export const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const services=['car','lodging'];
const validId=v=>typeof v==='string'&&v.length>0&&v.length<=150&&!v.includes('/');
export function infoContext(session,now){
 const r=session.commercialInfoContext;
 if(!r||!services.includes(r.service)||!Number.isFinite(r.at)||r.at>now||now-r.at>=INFO_TTL||!Array.isArray(r.ids)||!r.ids.length||r.ids.length>6||!r.ids.every(validId)||!Array.isArray(r.topics))return null;
 return r;
}
export function infoReference(text,context){
 if(!context)return null;
 const n=normalize(text).replace(/^[¿¡]+|[.!?]+$/g,'').trim();
 const booking=/^(?:quiero reservar|quiero cotizar|solicito cotizacion de)\s+/.test(n);
 const m=n.replace(/^(?:quiero reservar|quiero cotizar|solicito cotizacion de)\s+/,'').match(/^(?:(?:me interesa|prefiero|elijo|quiero ver|quiero saber de)\s+)?(?:(?:la|el)\s+)?(?:opcion\s+)?([1-6]|primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|sext[oa])$/);
 const map={primer:1,primero:1,primera:1,segundo:2,segunda:2,tercer:3,tercero:3,tercera:3,cuarto:4,cuarta:4,quinto:5,quinta:5,sexto:6,sexta:6};
 if(m&&context.kind==='list'){const i=(Number(m[1])||map[m[1]])-1;return {kind:booking?'booking':'pick',id:context.ids[i]||null};}
 if(context.kind==='list'&&/^(?:cualquiera(?: me sirve| esta bien)?|el que sea|la que sea|todos|todas|me da igual)$/.test(n))return {kind:'any'};
 if(context.kind==='asset'&&/^(?:y\b|tiene\b|cuenta con\b|es\b|cuanto\b|cual\b|donde\b|como\b|fotos?\b|videos?\b|precio\b|ubicacion\b|wifi\b|piscina\b|estacionamiento\b|aire acondicionado\b|planta electrica\b)/.test(n))return {kind:'follow',id:context.ids[0]};
 return null;
}
export function makeInfoContext(service,assets,topics,now,kind){
 const ids=assets.map(x=>x.id).filter(validId).slice(0,6);
 return ids.length?{service,ids,topics:[...new Set(topics)].slice(0,12),at:now,kind:kind||(ids.length===1?'asset':'list')}:null;
}
