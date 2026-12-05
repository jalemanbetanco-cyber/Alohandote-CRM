import {ref,getDownloadURL,uploadBytesResumable} from 'firebase/storage';
import {storage,isFirebaseReady} from '../../firebase';
export const PHOTO_LIMIT=9;
export function mediaFileError(file,kind='photo') {
 if(!file)return 'Selecciona un archivo.';
 if(kind==='video')return !['video/mp4','video/webm'].includes(file.type)?'Usa un video MP4 o WebM.':file.size>30*1024*1024?'El video supera 30 MB. Puedes usar un enlace de YouTube.':'';
 const allowed=/^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(file.type)||/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name||'');
 return !allowed?'Usa fotos JPG, PNG, WebP o HEIC.':file.size>30*1024*1024?'La foto supera 30 MB. Usa una versión más liviana.':'';
}
async function decode(file) {
 if(typeof createImageBitmap==='function')try{return await createImageBitmap(file);}catch{}
 const url=URL.createObjectURL(file);
 try{return await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('No se pudo abrir la foto. Usa JPG, PNG o WebP.'));image.src=url;});}finally{URL.revokeObjectURL(url);}
}
function resize(image,maxSide,quality) {
 const ratio=Math.min(1,maxSide/Math.max(image.width,image.height));
 const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));
 const context=canvas.getContext('2d');if(!context)throw new Error('No se pudo preparar la foto en este navegador.');
 context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('No se pudo comprimir la foto.')),'image/jpeg',quality));
}
export async function prepareAssetPhoto(file,convertHeic) {
 const error=mediaFileError(file);if(error)throw new Error(error);
 let image;
 try{image=await decode(file);}catch(cause){if(!convertHeic||!(/heic|heif/i.test(file.type)||/\.(heic|heif)$/i.test(file.name||'')))throw cause;image=await decode(await convertHeic(file));}
 try{const photo=await resize(image,1600,0.78),thumbnail=await resize(image,480,0.7);if(photo.size>5*1024*1024||thumbnail.size>5*1024*1024)throw new Error('La foto sigue siendo demasiado grande. Intenta con otra versión.');return {photo,thumbnail};}finally{image.close?.();}
}
export async function uploadAssetMedia(assetKey,file,kind,{convertHeic,onProgress=()=>{},onTask=()=>{},onCreated=()=>{},isCancelled=()=>false,assetType='lodging'}={}) {
 if(!isFirebaseReady||!storage)throw new Error('Configura Firebase Storage para subir archivos.');
 const error=mediaFileError(file,kind);if(error)throw new Error(error);
 const prepared=kind==='photo'?await prepareAssetPhoto(file,convertHeic):{video:file};
 if(isCancelled())throw Object.assign(new Error('Carga cancelada.'),{code:'storage/canceled'});
 const primary=prepared.photo||prepared.video;
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await primary.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
 const folder=`digital-guides/${assetType==='cars'?'cars':'lodging'}-${encodeURIComponent(String(assetKey))}`;
 async function upload(blob,name,start,weight) {
  if(isCancelled())throw Object.assign(new Error('Carga cancelada.'),{code:'storage/canceled'});
  const path=`${folder}/${name}`,fileRef=ref(storage,path);
  try {const url=await getDownloadURL(fileRef);onProgress(start+weight);return {url,path};}catch(error){if(error?.code!=='storage/object-not-found')throw error;}
  const task=uploadBytesResumable(fileRef,blob,{contentType:blob.type,cacheControl:'public,max-age=31536000,immutable'});onTask(task);
  await new Promise((resolve,reject)=>task.on('state_changed',snap=>onProgress(start+weight*(snap.totalBytes?snap.bytesTransferred/snap.totalBytes:0)),reject,resolve));
  onCreated(path);onTask(null);return {url:await getDownloadURL(fileRef),path};
 }
 if(kind==='video'){const result=await upload(primary,`video-${hash}`,0,100);return {url:result.url,storagePath:result.path};}
 const full=await upload(prepared.photo,`photo-${hash}`,0,85),thumb=await upload(prepared.thumbnail,`thumb-${hash}`,85,15);
 return {name:file.name||'foto.jpg',type:'image/jpeg',url:full.url,thumbnailUrl:thumb.url,storagePath:full.path,thumbnailPath:thumb.path,catalogReady:true,uploadedAt:new Date().toISOString()};
}
