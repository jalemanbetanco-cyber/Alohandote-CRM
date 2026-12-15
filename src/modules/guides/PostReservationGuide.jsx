import {useEffect,useState,useRef} from 'react';
import {getDoc,doc} from 'firebase/firestore';
import {db,isFirebaseReady} from '../../firebase';
import {loadPostReservationGuide} from './postReservationGuide.mjs';
import './postReservationGuide.css';

const read=async(collection,id)=>{
 const snapshot=await getDoc(doc(db,collection,id));
 return snapshot.exists()?snapshot.data():null;
};
const bounded=(promise)=>new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(new Error('La conexión está tardando. Pulsa Reintentar.')),12000);
 promise.then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});
});
export function PostReservationGuide({reservationId,revision='',reveal=false}){
 const [state,setState]=useState({status:'loading'}),[reload,setReload]=useState(0);
 const action=useRef(null),revealed=useRef('');
 const requestKey=`${reservationId}|${revision}|${reload}`;
 useEffect(()=>{
  let live=true;setState({status:'loading',requestKey});
  const load=async()=>{
   if(!isFirebaseReady||!db)throw new Error('Conecta Firebase para consultar la guía publicada.');
   return loadPostReservationGuide({reservationId,
    readReservation:id=>read('lodgingReservations',id),
    readGuide:id=>read('digitalGuides',id),
    readPublicGuide:id=>read('publicDigitalGuides',id),
    origin:window.location.href});
  };
  bounded(load()).then(delivery=>{if(live)setState({status:'ready',delivery,requestKey});})
   .catch(error=>{if(live)setState({status:'error',requestKey,message:error?.code==='permission-denied'?'No tienes acceso para consultar la reserva o su guía. Revisa los permisos con el administrador.':error.message||'No se pudo preparar la bienvenida.'});});
  return()=>{live=false;};
 },[reservationId,revision,reload]);
 useEffect(()=>{
  if(!reveal||state.requestKey!==requestKey||state.status==='loading'||revealed.current===requestKey)return;
  revealed.current=requestKey;
  action.current?.scrollIntoView?.({block:'center',behavior:'auto'});
 },[reveal,state.status,state.requestKey,requestKey]);
 if(state.status==='loading'||state.requestKey!==requestKey)return <div ref={action} className="prg-action" aria-live="polite"><span>Preparando bienvenida y guía…</span></div>;
 if(state.status==='error')return <div ref={action} className="prg-action prg-unavailable"><p role="status">{state.message}</p><button type="button" onClick={()=>setReload(value=>value+1)}>Reintentar</button></div>;
 const {delivery}=state;
 return <div ref={action} className="prg-action"><a className="prg-send" href={delivery.url} target="_blank" rel="noopener noreferrer">Enviar bienvenida y guía</a><small>{delivery.accommodation} · +{delivery.phone}</small></div>;
}
