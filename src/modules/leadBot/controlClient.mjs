export function controlError(error,action){
 if(error?.name==='TimeoutError'||error?.name==='AbortError'||/signal timed out|aborted|timeout/i.test(error?.message||''))return action?'El servidor tardó demasiado. No se confirmó la acción: conserva tus cambios y consulta el estado antes de repetirla.':'El servidor tardó demasiado en responder. Vuelve a consultar; el simulador local funciona sin conexión al servidor una vez cargado el borrador.';
 return error?.message||'No se pudo conectar con el servidor.';
}
export async function requestControl({token,body,fetcher=fetch,timeoutMs=45000}){
 let res;
 try{res=await fetcher('/api/lead-bot-control',{method:body?'POST':'GET',signal:AbortSignal.timeout(timeoutMs),headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});}
 catch(error){throw new Error(controlError(error,body?.action));}
 if(!res.headers.get('content-type')?.includes('application/json'))throw new Error('La API del bot no está disponible. Revisa el despliegue.');
 const data=await res.json();if(!res.ok){const error=new Error(data.error||'No se pudo consultar el bot.');error.issues=data.issues;throw error;}return data;
}
