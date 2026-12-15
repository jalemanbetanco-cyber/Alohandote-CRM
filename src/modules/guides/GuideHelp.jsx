import {useRef} from 'react';
import {OPERATIONS_WHATSAPP} from './guestEntry.mjs';
import './guideHelp.css';
export function GuideHelp({hostContact}){
 const modal=useRef(null),trigger=useRef(null);
 const close=()=>modal.current?.close();
 return <><nav className="dg-stay-help dg-help-trigger" aria-label="Ayuda"><button type="button" ref={trigger} onClick={()=>modal.current?.showModal()} aria-haspopup="dialog"><span>¿Necesitas ayuda?</span><strong>Contactar →</strong></button></nav><dialog ref={modal} className="dg-help-dialog" aria-labelledby="dg-help-title" aria-describedby="dg-help-description" onClick={e=>{if(e.target===modal.current){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}}} onClose={()=>trigger.current?.focus()}><div className="dg-help-heading"><h2 id="dg-help-title">¿Necesitas ayuda?</h2><button type="button" autoFocus onClick={close} aria-label="Cerrar ayuda">×</button></div><p id="dg-help-description">Si tu anfitrión no responde, puedes contactar a nuestro equipo de operaciones para recibir ayuda.</p><div className="dg-help-actions">{hostContact&&<a href={hostContact} target="_blank" rel="noopener noreferrer">Contactar al anfitrión</a>}<a href={OPERATIONS_WHATSAPP} target="_blank" rel="noopener noreferrer">WhatsApp de operaciones</a></div></dialog></>;
}
