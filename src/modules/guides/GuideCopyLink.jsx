import {useState} from 'react';
export async function copyGuideLink(value,input,{clipboard=globalThis.navigator?.clipboard,doc=globalThis.document}={}){
 if(clipboard?.writeText){try{await clipboard.writeText(value);return true;}catch{/* Navegador o permisos: ofrecer alternativa. */}}
 if(!input)return false;input.focus();input.select();input.setSelectionRange?.(0,value.length);
 try{if(doc?.execCommand?.('copy'))return true;}catch{/* El enlace permanece seleccionado para copiar manualmente. */}
 return false;
}
export function GuideCopyLink({value,inputRef}){
 const [state,setState]=useState(''),[busy,setBusy]=useState(false);
 const copy=async()=>{if(busy)return;setBusy(true);setState('');try{const ok=await copyGuideLink(value,inputRef.current);setState(ok?'Enlace copiado.':'El navegador bloqueó la copia automática. El enlace está seleccionado: usa Ctrl+C o mantén pulsado y elige Copiar.');}finally{setBusy(false);}};
 return <div style={{display:'flex',flexDirection:'column',gap:6,maxWidth:'100%'}}><button type="button" disabled={busy} onClick={copy}>{busy?'Copiando…':'Copiar enlace'}</button>{state&&<small role="status" style={{maxWidth:360,lineHeight:1.5,overflowWrap:'anywhere'}}>{state}</small>}</div>;
}
