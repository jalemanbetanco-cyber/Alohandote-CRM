import {documentOperation} from './documentOperation.mjs';
import {useEffect,useRef,useState} from 'react';
import {ref,uploadBytesResumable,getDownloadURL} from 'firebase/storage';
import {auth,storage,isFirebaseReady} from '../../firebase';
import {DOCUMENT_LIMIT,PDF_MAX_BYTES,validateVehiclePdf,documentDownloadName} from './vehicleDocuments.mjs';
import './vehicleDocuments.css';

export function VehicleDocuments({documents=[],assetKey,onChange,onBusy,disabled=false}) {
 const [category,setCategory]=useState('documentation'),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[error,setError]=useState('');
 const lock=useRef(false),active=useRef(null),alive=useRef(true);
 const [action,setAction]=useState(''),[ready,setReady]=useState(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;active.current?.cancel();};},[]);
 async function bounded(work,label){
  const operation=documentOperation(label==='Preparando PDF…'?30000:60000);active.current=operation;setAction(label);
  try{return await operation.run(Promise.resolve().then(()=>work(operation)));}
  finally{if(active.current===operation)active.current=null;}
 }
 const items=Array.isArray(documents)?documents:[];
 function begin(){if(lock.current||disabled)return false;lock.current=true;setBusy(true);onBusy(true);setError('');return true;}
 function end(){lock.current=false;if(alive.current){setBusy(false);onBusy(false);}}
 function failure(cause){if(!alive.current)return;setError(/unauthorized|permission/.test(cause?.code||'')?'Tu usuario no tiene permiso para acceder a estos documentos. Revisa las reglas de Storage.':cause?.message||'No se pudo completar la operación. Intenta nuevamente.');}
 async function upload(event){
  const file=event.target.files?.[0];event.target.value='';if(!file||!begin())return;
  try{
   if(items.length>=DOCUMENT_LIMIT)throw new Error(`Puedes adjuntar hasta ${DOCUMENT_LIMIT} PDF por vehículo.`);
   const id=crypto.randomUUID(),path=`vehicle-documents/${encodeURIComponent(assetKey)}/${id}.pdf`;
   await bounded(async operation=>{
   await validateVehiclePdf(file);
   if(!isFirebaseReady||!storage||!auth?.currentUser)throw new Error('Inicia sesión para subir documentos.');
   setProgress(0);
   const task=uploadBytesResumable(ref(storage,path),file,{contentType:'application/pdf'});
   await new Promise((resolve,reject)=>{const unsubscribe=task.on('state_changed',s=>{if(alive.current)setProgress(Math.round(s.bytesTransferred/s.totalBytes*100));},reject,resolve);operation.onCancel(()=>{unsubscribe?.();task.cancel?.();});});
   },'Subiendo PDF…');
   if(!alive.current)return;
   onChange([...items,{id,path,name:documentDownloadName(file.name),category,size:file.size,uploadedAt:new Date().toISOString(),uploadedBy:auth.currentUser.uid}]);
  }catch(cause){failure(cause);}finally{end();}
 }
 async function download(item){
  if(!begin())return;
  let viewer=null;
  try{
   setReady(null);
   if(!storage||!auth?.currentUser)throw new Error('Inicia sesión para descargar documentos.');
   if(!String(item.path||'').startsWith(`vehicle-documents/${encodeURIComponent(assetKey)}/`))throw new Error('La referencia del documento no es válida.');
   // Open during the click, before awaiting Firebase, to avoid popup blockers.
   viewer=window.open('about:blank','_blank');
   if(viewer){viewer.opener=null;viewer.document.title='Preparando PDF';viewer.document.body.textContent='Preparando documento… Puedes cerrar esta pestaña si cancelas la operación.';}
   const url=await bounded(()=>getDownloadURL(ref(storage,item.path)),'Preparando PDF…');
   if(!alive.current){viewer?.close();return;}
   const parsed=new URL(url);
   if(parsed.protocol!=='https:'||parsed.hostname!=='firebasestorage.googleapis.com')throw new Error('Firebase devolvió un enlace de documento no válido.');
   setReady({url,name:item.name});
   if(viewer&&!viewer.closed)viewer.location.replace(url);
  }catch(cause){viewer?.close();failure(cause);}finally{end();}
 }
 function remove(item){
  if(lock.current||disabled)return;
  if(!window.confirm(`¿Eliminar «${item.name}»? Se borrará al pulsar Guardar cambios. Puedes cancelar la ficha para conservarlo.`))return;
  onChange(items.filter(entry=>entry.path!==item.path),item);
 }
 return <section className="vd-panel"><h3>Documentos del vehículo</h3><p className="ae-hint">Documentación y pólizas en un solo lugar. Uso interno; no aparecen en el catálogo del cliente.</p>
 <div className="ae-grid"><label>Tipo de documento<select value={category} disabled={busy||disabled} onChange={e=>setCategory(e.target.value)}><option value="documentation">Documentación del vehículo</option><option value="insurance">Póliza de seguro</option></select></label><label className="ae-upload-button">＋ Adjuntar PDF<input type="file" accept="application/pdf,.pdf" disabled={busy||disabled||items.length>=DOCUMENT_LIMIT} onChange={upload}/></label></div>
 <p className="ae-hint">Hasta 10 MB por PDF. Pulsa Guardar cambios para conservar los adjuntos en la ficha.</p>
 {busy&&<div className="vd-actions"><p role="status">{action}{action==='Subiendo PDF…'?` ${progress}%`:''}</p><button type="button" onClick={()=>active.current?.cancel()}>Cancelar operación</button></div>}{error&&<p role="alert" className="vd-error">{error}</p>}
 {ready&&<p role="status">PDF listo. <a href={ready.url} target="_blank" rel="noopener noreferrer">Abrir PDF</a>. Para guardarlo, usa el botón de descarga del visor de tu navegador.</p>}
 {['documentation','insurance'].map(type=><section key={type}><h4>{type==='insurance'?'Póliza de seguro':'Documentación'}</h4>{items.filter(item=>item.category===type).length===0?<p className="ae-hint">Sin documentos adjuntos.</p>:<ul className="vd-list">{items.filter(item=>item.category===type).map(item=><li key={item.id}><div><strong>{item.name}</strong><small>PDF · {(Number(item.size||0)/1024/1024).toFixed(1)} MB</small></div><div className="vd-actions"><button type="button" disabled={busy||disabled} onClick={()=>download(item)}>Descargar</button><button type="button" className="vd-delete" disabled={busy||disabled} onClick={()=>remove(item)}>Eliminar</button></div></li>)}</ul>}</section>)}
 </section>;
}
