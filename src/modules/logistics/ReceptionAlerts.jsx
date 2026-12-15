import {useEffect,useRef,useState} from 'react';
import {receptionAlerts} from './receptionAlerts.mjs';
import './receptionAlerts.css';
export function ReceptionAlerts({reservation={},reception={}}){
 const [now,setNow]=useState(()=>new Date());
 useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),30000);return()=>clearInterval(timer);},[]);
 const alerts=receptionAlerts(reservation,reception,now).filter(item=>item.type!=='km');
 if(!alerts.length)return null;
 return <div className="reception-alerts" aria-live="polite">{alerts.map(item=><div key={item.type} className="reception-alert"><strong>{item.title}</strong><p>{item.text}</p></div>)}</div>;
}
export function ReceptionClosureAlert({report,onClose}){
 const button=useRef(null);
 useEffect(()=>{const prior=document.activeElement;button.current?.focus();return()=>{if(prior?.isConnected)prior.focus?.();};},[]);
 return <div className="reception-alert-overlay"><section role="alertdialog" aria-modal="true" aria-labelledby="reception-alert-title" className="reception-alert-dialog" onKeyDown={event=>{if(event.key==='Escape')onClose();if(event.key==='Tab'){event.preventDefault();button.current?.focus();}}}><h2 id="reception-alert-title">Recepción guardada · Revisar incidencias</h2><p>{report.vehicleName}</p><div className="reception-alerts">{report.alerts.map(item=><div className="reception-alert" key={item.type}><strong>{item.title}</strong><p>{item.text}</p></div>)}</div><button type="button" ref={button} onClick={onClose}>Entendido</button></section></div>;
}
