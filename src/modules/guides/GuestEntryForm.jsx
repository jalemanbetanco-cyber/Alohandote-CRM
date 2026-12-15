import {useState,useRef} from 'react';
import {GUEST_ENTRY_WHATSAPP,RESERVATION_CHANNELS,OPERATIONS_WHATSAPP,OPERATIONS_PHONE_LABEL,emptyGuestEntry,guestEntryErrors,guestEntryMessage} from './guestEntry.mjs';
import './guestEntry.css';
export function GuestEntryForm({accommodation='',value,onChange}){
 const [local,setLocal]=useState(emptyGuestEntry),[errors,setErrors]=useState({});
 const form=useRef(null);const draft=value??local,setDraft=onChange||setLocal;
 function change(key,value){setDraft({...draft,[key]:value});setErrors(previous=>({...previous,[key]:''}));}
 function submit(event){
  const next=guestEntryErrors(draft);setErrors(next);
  if(Object.keys(next).length){event.preventDefault();form.current?.querySelector(`[data-field="${Object.keys(next)[0]}"]`)?.focus();return;}
 }
 const error=(key)=>errors[key]?<small className="dg-entry-error" role="alert">{errors[key]}</small>:null;
 return <form className="dg-entry-form" ref={form} action={GUEST_ENTRY_WHATSAPP} method="get" target="_blank" rel="noopener noreferrer" onSubmit={submit}>
  <p>Comparte tus datos para coordinar el ingreso con vigilancia.</p>
  <input type="hidden" name="text" value={guestEntryMessage(draft,accommodation)}/>
  <label>Nombre y apellido<input data-field="fullName" autoComplete="name" value={draft.fullName} maxLength={160} required onChange={e=>change('fullName',e.target.value)} aria-invalid={Boolean(errors.fullName)}/>{error('fullName')}</label>
  <label>Cédula de identidad<input data-field="document" autoComplete="off" value={draft.document} maxLength={40} placeholder="Ej. V-12345678" required onChange={e=>change('document',e.target.value)} aria-invalid={Boolean(errors.document)}/>{error('document')}</label>
  <div className="dg-entry-dates"><label>Desde<input type="date" data-field="startDate" value={draft.startDate || ''} required onChange={e=>change('startDate',e.target.value)} aria-invalid={Boolean(errors.startDate)}/>{error('startDate')}</label><label>Hasta<input type="date" data-field="endDate" value={draft.endDate || ''} min={draft.startDate || undefined} required onChange={e=>change('endDate',e.target.value)} aria-invalid={Boolean(errors.endDate)}/>{error('endDate')}</label></div>
  <label>Canal de reserva<select data-field="reservationChannel" value={draft.reservationChannel || ''} required onChange={e=>change('reservationChannel',e.target.value)} aria-invalid={Boolean(errors.reservationChannel)}><option value="">Selecciona una opción</option>{RESERVATION_CHANNELS.map(channel=><option key={channel} value={channel}>{channel}</option>)}</select>{error('reservationChannel')}</label>
  <label>¿Llegas en vehículo?<select data-field="hasVehicle" value={draft.hasVehicle} required onChange={e=>change('hasVehicle',e.target.value)} aria-invalid={Boolean(errors.hasVehicle)}><option value="">Selecciona una opción</option><option value="yes">Sí, llego en vehículo</option><option value="no">No, llego sin vehículo</option></select>{error('hasVehicle')}</label>
  {draft.hasVehicle==='yes'&&<div className="dg-two"><label>Modelo del vehículo<input data-field="vehicleModel" autoComplete="off" value={draft.vehicleModel} maxLength={100} placeholder="Ej. Toyota Corolla" required onChange={e=>change('vehicleModel',e.target.value)} aria-invalid={Boolean(errors.vehicleModel)}/>{error('vehicleModel')}</label><label>Placa del vehículo<input data-field="vehiclePlate" autoComplete="off" value={draft.vehiclePlate} maxLength={24} required onChange={e=>change('vehiclePlate',e.target.value)} aria-invalid={Boolean(errors.vehiclePlate)}/>{error('vehiclePlate')}</label></div>}
  <p className="dg-entry-hint">Envía el mensaje por WhatsApp y espera la confirmación de nuestro equipo.</p>
  <button type="submit" className="dg-primary">Enviar datos por WhatsApp</button>
 </form>;
}
export function GuideOperationsHelp({hostContact=''}){
 return <aside className="dg-operations-help" aria-label="Equipo de operaciones"><h2>📲 Equipo de operaciones</h2>
 <p>¿Tu anfitrión no responde? Nuestro equipo puede ayudarte:</p><a className="dg-operations-number" href={OPERATIONS_WHATSAPP} target="_blank" rel="noopener noreferrer">{OPERATIONS_PHONE_LABEL}</a>
 <p>También coordinará contigo la hora de salida y la limpieza.</p>
 <div className="dg-actions"><a className="dg-button" href={OPERATIONS_WHATSAPP} target="_blank" rel="noopener noreferrer">WhatsApp de operaciones</a>{hostContact&&hostContact!==OPERATIONS_WHATSAPP&&<a className="dg-button" href={hostContact} target="_blank" rel="noopener noreferrer">Contactar al anfitrión</a>}</div>
 </aside>;
}
