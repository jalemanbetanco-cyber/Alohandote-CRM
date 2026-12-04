export async function optimizeImage(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Selecciona una imagen JPG, PNG o WebP.');
 if(file.size>15*1024*1024)throw new Error('Selecciona una imagen de menos de 15 MB.');
 const url=URL.createObjectURL(file);try{
 const img=new Image();img.src=url;await img.decode();if(img.width*img.height>40000000)throw new Error('La imagen tiene demasiados píxeles. Usa una versión más pequeña.');
 const canvas=document.createElement('canvas'),ratio=Math.min(1,1600/Math.max(img.width,img.height));canvas.width=Math.round(img.width*ratio);canvas.height=Math.round(img.height*ratio);const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
 for(const quality of [.9,.8,.65,.5]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(blob&&blob.size<=450000)return blob;}
 throw new Error('La imagen sigue siendo demasiado grande. Reduce su tamaño e inténtalo de nuevo.');
 }finally{URL.revokeObjectURL(url);}
}
export async function uploadImage(file,{token,fetcher=fetch,origin=location.origin}={}){
 const blob=await optimizeImage(file);const response=await fetcher('/api/lead-bot-media',{method:'POST',signal:AbortSignal.timeout(45000),headers:{Authorization:'Bearer '+token,'Content-Type':'image/jpeg'},body:blob});const data=await response.json();if(!response.ok)throw new Error(data.error||'No se pudo adjuntar la imagen.');return new URL(data.path,origin).href;
}
