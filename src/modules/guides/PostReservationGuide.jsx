import {useEffect,useState,useRef} from 'react';
import {getDoc,getDocFromServer,doc} from 'firebase/firestore';
import {db,isFirebaseReady} from '../../firebase';
import {carGuideDraftKey,carGuideWelcomeText,loadCarReservationGuide,loadPostReservationGuide} from './postReservationGuide.mjs';
import {copyGuideLink} from './GuideCopyLink.jsx';
import './postReservationGuide.css';

const read=async(collection,id,server=false)=>{
 const snapshot=await (server?getDocFromServer:getDoc)(doc(db,collection,id));
 return snapshot.exists()?snapshot.data():null;
};
const bounded=(promise)=>new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(new Error('La conexión está tardando. Pulsa Reintentar.')),12000);
 promise.then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});
});
export function PostReservationGuide({reservationId,revision='',reveal=false,service='lodging',draft,onEditGuide}){
 const car=service==='cars',draftKey=car?carGuideDraftKey(draft):'';
 const [copied,setCopied]=useState('');
 const [greetingOverride,setGreetingOverride]=useState(null);
 const messageField=useRef(null);
 const [state,setState]=useState({status:'loading'}),[reload,setReload]=useState(0);
 const action=useRef(null),revealed=useRef('');
 const requestKey=JSON.stringify([service,reservationId,revision,reload,draftKey]);
 const revealKey=car?JSON.stringify([service,reservationId,revision]):requestKey;
 useEffect(()=>{
  let live=true;setState({status:'loading',requestKey});setCopied('');setGreetingOverride(null);
  const load=async()=>{
   if(!isFirebaseReady||!db)throw new Error('Conecta Firebase para consultar la guía publicada.');
   return (car?loadCarReservationGuide:loadPostReservationGuide)({reservationId,draftKey,
    readReservation:id=>read(car?'reservations':'lodgingReservations',id,car),
    readGuide:id=>read('digitalGuides',id,car),
    readPublicGuide:id=>read('publicDigitalGuides',id,car),
    origin:window.location.href});
  };
  const start=()=>bounded(load()).then(delivery=>{if(live)setState({status:'ready',delivery,requestKey});})
   .catch(error=>{if(live)setState({status:'error',requestKey,code:error?.code,message:error?.code==='permission-denied'?'No tienes acceso para consultar la reserva o su guía. Revisa los permisos con el administrador.':error.message||'No se pudo preparar la bienvenida.'});});
  const timer=car?setTimeout(start,300):null;
  if(!car)start();
  return()=>{live=false;if(timer!==null)clearTimeout(timer);};
 },[requestKey]);
 useEffect(()=>{
  if(!reveal||state.requestKey!==requestKey||state.status==='loading'||revealed.current===revealKey)return;
  revealed.current=revealKey;
  action.current?.scrollIntoView?.({block:'center',behavior:'auto'});
 },[reveal,state.status,state.requestKey,requestKey,revealKey]);
 if(state.status==='loading'||state.requestKey!==requestKey)return <div ref={action} id={car?"car-reservation-guide":undefined} className="prg-action" aria-live="polite"><span>Preparando bienvenida y guía…</span></div>;
 if(state.status==='error')return <div ref={action} id={car?"car-reservation-guide":undefined} className="prg-action prg-unavailable"><p role="status">{state.message}</p><button type="button" onClick={()=>setReload(value=>value+1)}>Reintentar</button>{car&&state.code==='guide-unavailable'&&onEditGuide&&<button type="button" onClick={onEditGuide}>Abrir editor de guías</button>}</div>;
 const {delivery}=state;
 if(car){
  const greeting=greetingOverride?.key===requestKey?greetingOverride.name:delivery.greetingName;
  const text=carGuideWelcomeText(greeting,delivery.link);
  const url='https://wa.me/'+delivery.phone+'?text='+encodeURIComponent(text);
  return <section ref={action} id="car-reservation-guide" className="prg-action prg-car-compact" aria-label="Guía del cliente">
   <div className="prg-car-main">
    <div className="prg-car-heading"><strong>Guía del cliente</strong><span>Publicada</span></div>
    <a className="prg-send" href={url} target="_blank" rel="noopener noreferrer">Enviar por WhatsApp</a>
   </div>
   <details key={requestKey} className="prg-car-details">
    <summary>Ver mensaje y opciones</summary>
    <div className="prg-car-body">
     <small>{delivery.accommodation} · +{delivery.phone}</small>
     <label>Nombre para el saludo<input type="text" maxLength={100} value={greeting} onChange={event=>{setGreetingOverride({key:requestKey,name:event.target.value});setCopied('');}}/></label>
     <label>Mensaje de bienvenida<textarea ref={messageField} readOnly value={text} rows={7}/></label>
     <div className="prg-car-actions"><button type="button" onClick={async()=>{setCopied('');try{const ok=await copyGuideLink(text,messageField.current);setCopied(ok?'Mensaje copiado.':'Selecciona el mensaje y cópialo manualmente.');}catch{setCopied('Selecciona el mensaje y cópialo manualmente.');}}}>Copiar mensaje</button><a href={delivery.link} target="_blank" rel="noopener noreferrer">Ver guía ↗</a></div>
     {copied&&<small role="status">{copied}</small>}
    </div>
   </details>
  </section>;
 }
 return <div ref={action} className="prg-action"><a className="prg-send" href={delivery.url} target="_blank" rel="noopener noreferrer">Enviar bienvenida y guía</a><small>{delivery.accommodation} · +{delivery.phone}</small></div>;
}
