export const VISIBILITY_EVENT='alohandote-reseller-assets-updated';
export const assetKey=asset=>String(asset?.id??asset?.__docId??'');
export const targetedRole=role=>role==='reseller_all';
export function normalizeVisibility(value){
 if(!value||value.configured!==true)return {configured:false,revision:Number(value?.revision)||0,cars:[],lodging:[]};
 const list=key=>Array.isArray(value[key])?[...new Set(value[key].filter(x=>typeof x==='string'&&x.length>0&&x.length<=160))].sort():[];
 return {configured:true,revision:Number(value.revision)||0,cars:list('cars'),lodging:list('lodging')};
}
export function resellerAssets(assets,type,role,policy){
 if(!targetedRole(role))return assets;
 if(!policy)return [];
 if(policy.configured!==true)return assets;
 const allowed=new Set(policy[type]||[]);return assets.filter(asset=>allowed.has(assetKey(asset)));
}
export function resellerCanUse(policy,role,type,id,{existingId,previousAssetId}={}){
 if(!targetedRole(role)||!id)return true;
 if(existingId&&String(previousAssetId||'')===String(id))return true;
 if(!policy)return false;
 return policy.configured!==true||(policy[type]||[]).includes(String(id));
}
export async function visibilityRequest(user,{policy,fetcher=fetch,signal}={}){
 if(!user?.getIdToken)throw Error('Inicia sesión para consultar la selección de activos.');
 const response=await fetcher('/api/reseller-assets',{method:policy?'POST':'GET',signal,headers:{Authorization:'Bearer '+await user.getIdToken(),...(policy?{'Content-Type':'application/json'}:{})},...(policy?{body:JSON.stringify(policy)}:{})});
 if(!response.headers.get('content-type')?.includes('application/json'))throw Error('La configuración de activos no está disponible. Revisa que la actualización esté publicada.');
 const body=await response.json();if(!response.ok)throw Error(body.error||'No se pudo consultar la selección de activos.');return normalizeVisibility(body.policy);
}
