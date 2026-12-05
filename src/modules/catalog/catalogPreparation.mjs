import {catalogHttps,catalogPhotoSources,catalogMaps} from './catalogCore.mjs';

// Un límite compartido para fotos antiguas y ubicaciones evita saturar la conexión móvil.
export async function prepareCatalogItems({selection,drafts,assetType,resolvePhoto,resolveMaps,cache=new Map(),onProgress=()=>{}}){
 const tasks=[],items=drafts.map(item=>({...item,photos:[]}));
 let done=0,total=0;
 for(let i=0;i<selection.length;i++){
  const {asset}=selection[i],sources=catalogPhotoSources(asset);total+=sources.length;
  items[i].photos=new Array(sources.length);
  if(!drafts[i].mapsUrl&&(assetType==='cars'?asset.carProfileVersion:asset.commercialProfileVersion)!==1){
   tasks.push(async()=>{try{items[i].mapsUrl=catalogMaps(await resolveMaps(asset));}catch{/* La guía es opcional. */}});
  }
  sources.forEach((source,index)=>{
   const direct=catalogHttps(source),key=assetType+'|'+asset.id+'|'+source;
   if(direct){items[i].photos[index]=direct;done++;return;}
   if(cache.has(key)){items[i].photos[index]=cache.get(key);done++;return;}
   tasks.push(async()=>{
    const url=await resolvePhoto(asset.id,source,assetType);
    if(!catalogHttps(url))throw new Error('No se pudo preparar una foto. Vuelve a intentarlo.');
    cache.set(key,url);items[i].photos[index]=url;done++;onProgress(done,total);
   });
  });
 }
 onProgress(done,total);
 let cursor=0,failure;
 const worker=async()=>{while(!failure){const index=cursor++;if(index>=tasks.length)return;try{await tasks[index]();}catch(error){failure=error;}}};
 // Esperar a todos evita que queden cargas activas tras habilitar Reintentar.
 await Promise.all(Array.from({length:Math.min(3,tasks.length)},worker));
 if(failure)throw failure;
 return items;
}
const contactKey=scope=>'alohandote.catalog.contact.v1:'+encodeURIComponent(scope||'local');
export function readCatalogContact(storage,scope,fallback){
 try{return storage?.getItem(contactKey(scope))||fallback;}catch{return fallback;}
}
export function saveCatalogContact(storage,scope,value){
 const phone=String(value||'').replace(/\D/g,'');
 if(!/^\d{8,15}$/.test(phone))throw new Error('Indica un WhatsApp válido con código de país.');
 if(!storage)throw new Error('Este navegador no permite guardar el número.');
 try{storage.setItem(contactKey(scope),phone);}catch{throw new Error('No se pudo recordar el número en este navegador. Puedes usarlo para esta propuesta.');}
 return phone;
}
