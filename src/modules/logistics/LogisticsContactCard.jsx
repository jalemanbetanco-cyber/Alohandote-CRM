import {useEffect,useState,useRef} from 'react';
import {logisticsWhatsApp,logisticsPhone} from './contactCore.mjs';
import './logisticsContact.css';
export function LogisticsContactCard({name='',phone='',assetName='',date='',time='',operation='checkout',canEdit=false,onSave,keyReturnInstructions='',location=''}){
 const [draft,setDraft]=useState({name,phone}),[editing,setEditing]=useState(!phone),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const lock=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{setDraft({name,phone});},[name,phone]);
 const dirty=draft.name!==name||draft.phone!==phone;
 const url=logisticsWhatsApp(draft.phone,{name:draft.name,assetName,date,time,operation,keyReturnInstructions,location});
 async function save(){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{await onSave(draft);if(alive.current){setNotice('Contacto guardado. La operación sigue pendiente.');setEditing(false);}}
  catch(cause){if(alive.current)setError(/permission|denied/.test(cause?.code||'')?'No tienes permiso para guardar el contacto. Solicita revisar el acceso de Logística.':cause?.message||'No se pudo guardar el contacto. Intenta de nuevo.');}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 return <section className="lc-card" aria-label="Contacto del cliente">
  <div className="lc-heading"><strong>Contacto del cliente</strong>{canEdit&&<button type="button" disabled={busy} onClick={()=>{if(editing)setDraft({name,phone});setEditing(!editing);setError('');}}> {editing?'Cancelar edición':'Editar contacto'}</button>}</div>
  {editing&&canEdit?<div className="lc-fields"><label>Nombre de contacto<input value={draft.name} maxLength={160} disabled={busy} onChange={e=>{setDraft({...draft,name:e.target.value});setNotice('');}}/></label><label>WhatsApp del cliente<input type="tel" inputMode="tel" value={draft.phone} maxLength={24} placeholder="+58 414 000 0000" disabled={busy} onChange={e=>{setDraft({...draft,phone:e.target.value});setNotice('');}}/></label><small>Para otro país, incluye su código. Los móviles venezolanos con 04 se convierten a +58.</small><button type="button" className="lc-save" onClick={save} disabled={busy}>{busy?'Guardando contacto…':'Guardar contacto'}</button></div>:<p className="lc-person">{draft.name||'Nombre por completar'}</p>}
  {url?<a className="lc-whatsapp" href={url} target="_blank" rel="noopener noreferrer" onClick={e=>{e.stopPropagation();e.currentTarget.href=logisticsWhatsApp(draft.phone,{name:draft.name,assetName,date,time,operation,keyReturnInstructions,location});}}>WhatsApp · +{logisticsPhone(draft.phone)}</a>:<p className="lc-missing">Agrega el contacto para coordinar directamente con el cliente.</p>}
  {dirty&&editing&&<small className="lc-hint">Guarda el contacto para que también lo vea tu equipo.</small>}
  <small className="lc-hint">Abre WhatsApp con el mensaje preparado; revisa y pulsa Enviar.</small>
  {notice&&<p className="lc-success" role="status">{notice}</p>}{error&&<p className="lc-error" role="alert">{error}</p>}
 </section>;
}
