import {normalizeVisibility} from '../../src/modules/reseller/assetVisibility.mjs';
const ref=db=>db.collection('leadBotAudit').doc('reseller-assets-v1');
export async function visibilityPolicy(db){return normalizeVisibility((await ref(db).get()).data());}
export async function saveVisibility(db,input,uid){
 if(input?.configured!==true||!Number.isInteger(input.revision)||input.revision<0)throw Error('invalid');
 for(const key of ['cars','lodging'])if(!Array.isArray(input[key])||input[key].length>500||input[key].some(id=>typeof id!=='string'||!id||id.length>160))throw Error('invalid');
 const [cars,lodging]=await Promise.all(['vehicles','accommodations'].map(async name=>{const snap=await db.collection(name).limit(2001).get();if(snap.docs.length>2000)throw Error('too-many-assets');return new Set(snap.docs.map(d=>String(d.data()?.id??d.id??d.ref?.id)));}));
 if(input.cars.some(id=>!cars.has(id))||input.lodging.some(id=>!lodging.has(id)))throw Error('assets-changed');
 const next=normalizeVisibility(input);
 return db.runTransaction(async tx=>{const target=ref(db),snapshot=await tx.get(target),old=normalizeVisibility(snapshot.data());if(old.revision!==input.revision)throw Error('conflict');const policy={...next,revision:old.revision+1};tx.set(target,{...policy,updatedAt:Date.now(),updatedBy:uid});tx.set(db.collection('leadBotAudit').doc(),{action:'reseller-assets',actorUid:uid,at:Date.now(),previous:old,next:policy});return policy;});
}
export function createVisibilityHandler({getServices,authorizeAdmin}){return async request=>{
 const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 try{
  if(!['GET','POST'].includes(request.method))return json({error:'Método no permitido.'},405);
  const services=getServices();
  const bearer=request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];if(!bearer)throw Error('unauthorized');
  const user=await services.auth.verifyIdToken(bearer,true),snap=await services.db.collection('users').doc(user.uid).get(),profile=snap.data();
  if(profile?.active===false||profile?.isActive===false)throw Error('inactive');
  if(!snap.exists){
   // The CRM also grants access through an active HR record, without a users document.
   if(!user.email)throw Error('no-access');
   const hr=await services.db.collection('hrPeople').where('email','==',user.email).get();
   const allowed=hr.docs.some(d=>{const p=d.data();return String(p.status||'Activo')!=='Inactivo'&&String(p.appAccess||'').toLowerCase().includes('con acceso');});
   if(!allowed)throw Error('no-access');
  }
  if(request.method==='GET')return json({policy:await visibilityPolicy(services.db)});
  const uid=await authorizeAdmin(request,services);
  if(Number(request.headers.get('content-length')||0)>180000)return json({error:'Selección demasiado grande.'},413);
  const raw=await request.text();if(raw.length>180000)return json({error:'Selección demasiado grande.'},413);
  let body;try{body=JSON.parse(raw);}catch{throw Error('invalid');}
  return json({policy:await saveVisibility(services.db,body,uid)});
 }catch(e){const messages={unauthorized:'Inicia sesión nuevamente.',forbidden:'Solo Administración puede cambiar la selección.',inactive:'Tu acceso está desactivado. Consulta con Administración.', 'no-access':'No se encontró un perfil con acceso activo en el CRM.',invalid:'Revisa la selección de vehículos y alojamientos.',conflict:'Otro administrador guardó cambios. Vuelve a cargar antes de guardar.', 'assets-changed':'El listado de activos cambió. Recarga y revisa la selección.', 'too-many-assets':'El listado supera el límite de esta configuración.'};return json({error:messages[e.message]||'No se pudo cargar o guardar la selección de activos.'},e.message==='unauthorized'?401:['forbidden','inactive','no-access'].includes(e.message)?403:e.message==='conflict'?409:['invalid','assets-changed','too-many-assets'].includes(e.message)?400:503);}
};}
