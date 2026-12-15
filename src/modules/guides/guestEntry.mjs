export const OPERATIONS_PHONE = '584146431415';
export const OPERATIONS_PHONE_LABEL = '+58 414 643 1415';
export const OPERATIONS_WHATSAPP = `https://wa.me/${OPERATIONS_PHONE}`;
export const GUEST_ENTRY_WHATSAPP = 'https://wa.me/584248639102';
export const RESERVATION_CHANNELS = ['Alohandote','Airbnb','Otro'];
export function emptyGuestEntry(){return {fullName:'',document:'',hasVehicle:'',vehicleModel:'',vehiclePlate:'',startDate:'',endDate:'',reservationChannel:''};}
const clean = value => String(value ?? '').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim();
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0,10) === value;
const displayDate = value => validDate(value) ? value.split('-').reverse().join('/') : '';
export function guestEntryErrors(value={}){
 const errors={};
 if(clean(value.fullName).split(' ').filter(Boolean).length<2)errors.fullName='Indica tu nombre y apellido.';
 if(!clean(value.document))errors.document='Indica tu cédula de identidad.';
 if(!validDate(value.startDate))errors.startDate='Selecciona la fecha de entrada.';
 if(!validDate(value.endDate))errors.endDate='Selecciona la fecha de salida.';
 else if(validDate(value.startDate)&&value.endDate<=value.startDate)errors.endDate='La salida debe ser posterior a la entrada.';
 if(!RESERVATION_CHANNELS.includes(value.reservationChannel))errors.reservationChannel='Selecciona el canal de tu reserva.';
 if(!['yes','no'].includes(value.hasVehicle))errors.hasVehicle='Indica si llegas en vehículo.';
 if(value.hasVehicle==='yes'){
  if(!clean(value.vehicleModel))errors.vehicleModel='Indica el modelo del vehículo.';
  if(!clean(value.vehiclePlate))errors.vehiclePlate='Indica la placa del vehículo.';
 }
 return errors;
}
export function guestEntryMessage(value={},accommodation=''){
 const vehicle=value.hasVehicle==='yes';
 return `🛂 Datos para autorización de ingreso\nAlojamiento: ${clean(accommodation)||'Alojamiento Alohandote'}\nDesde: ${displayDate(value.startDate)}\nHasta: ${displayDate(value.endDate)}\nCanal de reserva: ${RESERVATION_CHANNELS.includes(value.reservationChannel)?value.reservationChannel:''}\nNombre y apellido: ${clean(value.fullName)}\nCédula: ${clean(value.document)}\nVehículo: ${vehicle?clean(value.vehicleModel):'Sin vehículo'}\nPlaca: ${vehicle?clean(value.vehiclePlate).toLocaleUpperCase('es'):'No aplica'}`;
}
export function guestEntryWhatsApp(value={},accommodation=''){
 if(Object.keys(guestEntryErrors(value)).length)throw new Error('Completa los datos de ingreso.');
 return `${GUEST_ENTRY_WHATSAPP}?text=${encodeURIComponent(guestEntryMessage(value,accommodation))}`;
}
