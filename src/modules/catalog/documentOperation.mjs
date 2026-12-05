// Cancellation settles our wait even when Firebase's request keeps retrying.
export function documentOperation(timeoutMs=45000) {
 let rejectWait,settled=false,cleanup=()=>{},cleaned=false;
 const clean=()=>{if(cleaned)return;cleaned=true;try{cleanup();}catch{}};
 const stopped=new Promise((_,reject)=>{rejectWait=reject;});
 const stop=(message,code)=>{
  if(settled)return;
  settled=true;clearTimeout(timer);
  const error=Object.assign(new Error(message),{code});
  rejectWait(error);
  clean();
 };
 const timer=setTimeout(()=>stop('La operación tardó demasiado. Revisa tu conexión e intenta nuevamente.','document/timeout'),timeoutMs);
 return {
  onCancel(fn){cleanup=fn;if(settled)try{fn();}catch{}},
  cancel(){stop('Operación cancelada. Puedes volver a intentar.','document/canceled');},
  async run(promise){try{return await Promise.race([promise,stopped]);}finally{settled=true;clearTimeout(timer);clean();}}
 };
}
