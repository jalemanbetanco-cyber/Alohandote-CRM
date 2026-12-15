import {useEffect,useRef,useState,useCallback} from 'react';
import {VISIBILITY_EVENT,assetKey,targetedRole,visibilityRequest} from './assetVisibility.mjs';
import './resellerAssets.css';
export function useResellerAssetVisibility(user,role,isAdmin=false){
 const [state,setState]=useState({uid:'',policy:null,loading:false,error:''}),generation=useRef(0),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;generation.current++;};},[]);
 const refresh=useCallback(async()=>{
  const token=++generation.current;if(!user?.uid||(!targetedRole(role)&&!isAdmin)){setState({uid:user?.uid||'',policy:null,loading:false,error:''});return;}
  // Retain the last verified selection while refreshing; never open to all on failure.
  setState(s=>({uid:user.uid,policy:s.uid===user.uid?s.policy:null,loading:true,error:''}));
  try{const policy=await visibilityRequest(user);if(alive.current&&token===generation.current)setState({uid:user.uid,policy,loading:false,error:''});}
  catch(error){if(alive.current&&token===generation.current)setState(s=>({...s,policy:targetedRole(role)?null:s.policy,loading:false,error:error.message}));}
 },[user?.uid,role,isAdmin]);
 const verify=useCallback(async()=>{
  try{const policy=await visibilityRequest(user);if(alive.current){generation.current++;setState({uid:user.uid,policy,loading:false,error:''});}return policy;}
  catch(error){if(alive.current){generation.current++;setState(s=>({...s,policy:targetedRole(role)?null:s.policy,loading:false,error:error.message}));}throw error;}
 },[user?.uid,role]);
 useEffect(()=>{refresh();if(!user?.uid||(!targetedRole(role)&&!isAdmin))return;
  const update=e=>{if(e.detail){generation.current++;setState({uid:user.uid,policy:e.detail,loading:false,error:''});}else refresh();};
  const visible=()=>{if(document.visibilityState==='visible')refresh();};
  window.addEventListener(VISIBILITY_EVENT,update);document.addEventListener('visibilitychange',visible);const timer=setInterval(refresh,60000);
  return()=>{generation.current++;clearInterval(timer);window.removeEventListener(VISIBILITY_EVENT,update);document.removeEventListener('visibilitychange',visible);};
 },[refresh]);
 return {...state,policy:state.uid===user?.uid?state.policy:null,refresh,verify};
}
export function ResellerAssetsStatus({access}){return !access.policy||access.error?<div className="rv-assets-status" role="status">{access.error||'Cargando activos habilitados para tu perfil…'}{access.error&&<button type="button" onClick={access.refresh}>Volver a consultar</button>}</div>:null;}
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function ResellerAssetsPanel({user,vehicles,accommodations,access,assetsLoading=false}){
 const [open,setOpen]=useState(false),[draft,setDraft]=useState(null),[search,setSearch]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 function load(){if(assetsLoading)return;const policy=access.policy;if(!policy){access.refresh();setMessage('Espera a que termine la carga y pulsa Editar selección.');return;}setDraft({configured:true,revision:policy.revision,cars:policy.configured?policy.cars.filter(id=>vehicles.some(a=>assetKey(a)===id)):vehicles.map(assetKey),lodging:policy.configured?policy.lodging.filter(id=>accommodations.some(a=>assetKey(a)===id)):accommodations.map(assetKey)});setMessage('');setOpen(true);}
 function choose(type,id,value){setMessage('');setDraft(d=>({...d,[type]:value?[...new Set([...d[type],id])]:d[type].filter(x=>x!==id)}));}
 async function save(){setBusy(true);setMessage('');try{const policy=await visibilityRequest(user,{policy:draft});setDraft(policy);window.dispatchEvent(new CustomEvent(VISIBILITY_EVENT,{detail:policy}));setMessage('Selección guardada. El perfil verá únicamente los activos marcados.');}catch(e){setMessage(e.message);}finally{setBusy(false);}}
 return <section className="admin-card full-span rv-assets"><h3>Activos visibles · Revendedor Renta Car y Alojamientos</h3><p>Selecciona el catálogo común de este perfil. Los demás perfiles conservan su listado. Los activos nuevos deberán agregarse a la selección.</p>{access.error&&<p role="alert">{access.error}</p>}{assetsLoading&&<p role="status">Espera a que cargue el inventario. Si hubo un error, recarga el módulo antes de editar la selección.</p>}{!access.policy?.configured&&<p>Sin selección guardada: por ahora se conserva el listado actual.</p>}<div className="rv-actions"><button type="button" disabled={busy||access.loading||assetsLoading} onClick={load}>Editar selección</button><button type="button" disabled={busy||access.loading||assetsLoading} onClick={access.refresh}>Actualizar configuración</button></div>{message&&<p role="status">{message}</p>}{open&&draft&&<><label>Buscar activo<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nombre, residencia, modelo o color"/></label><fieldset disabled={busy||assetsLoading}><legend>Marca los activos que quieres mostrar</legend><div className="rv-grid">{[['cars','Vehículos',vehicles],['lodging','Alojamientos',accommodations]].map(([type,title,assets])=>{const rows=assets.filter(a=>norm([a.name,a.residence,a.model,a.color].join(' ')).includes(norm(search)));return <section key={type}><h4>{title} · {assets.filter(a=>draft[type].includes(assetKey(a))).length}/{assets.length}</h4><div className="rv-actions"><button type="button" onClick={()=>setDraft(d=>({...d,[type]:[...new Set([...d[type],...rows.map(assetKey)])]}))}>Marcar resultados</button><button type="button" onClick={()=>setDraft(d=>({...d,[type]:d[type].filter(id=>!rows.some(a=>assetKey(a)===id))}))}>Desmarcar resultados</button></div>{!rows.length&&<p>No hay activos que coincidan.</p>}{rows.map(a=><label className="rv-check" key={assetKey(a)}><input type="checkbox" checked={draft[type].includes(assetKey(a))} onChange={e=>choose(type,assetKey(a),e.target.checked)}/><span>{a.name||assetKey(a)}{a.active===false&&<small> · Inactivo</small>}</span></label>)}</section>;})}</div><p>Guardar sin marcar activos deja vacío el catálogo de este perfil. Las reservas existentes no se eliminan.</p><button type="button" onClick={save}>{busy?'Guardando…':'Guardar selección'}</button></fieldset></>}</section>;
}
