export const QUESTION_KEYS=['dates','times','transmission','passengers','delivery','return','name'];
export const QUESTION_LABELS={dates:'Fechas',times:'Horas',transmission:'Transmisión',passengers:'Personas',delivery:'Lugar de entrega',return:'Lugar de devolución',name:'Nombre',confirm:'Confirmación'};
export const DEFAULT_CONFIG={schema:1,welcome:'Hola 👋 ¿Qué servicio necesitas?\n1. Renta car\n2. Alojamientos',carAliases:['1','renta car','rent car','carro','vehículo','alquilar un carro','auto'],lodgingAliases:['2','alojamientos','alojamiento','apartamento','hospedaje'],intro:'Ok, te compartiremos nuestras condiciones y catálogo de precios.',catalogUrl:'https://alohandote-guias.vercel.app/bot/catalogo-renta-car.jpg',catalogCaption:'Catálogo Alohandote · Tarifas por día. Opciones sujetas a disponibilidad.',conditions:`🚘 Alohandote | Rent a Car

💶 Tarifa
• Vehículos desde 50 € hasta 70 € por día, según el modelo. A60: 70 €/día.
• Lavado y aspirado: 10 €.
• Incluye 150 km diarios. Kilómetro adicional: 0,20 USD.
• Para viajes, solicita una cotización según el destino antes de reservar.
• Uso personal. No se permite trabajar con aplicaciones de transporte ni trasladar pasajeros comercialmente.

📋 Requisitos
• Tener 21 años o más.
• Presentar cédula y licencia de conducir vigente.
• Solo conduce quien firma el contrato, salvo autorización previa.

💵 Depósito reembolsable
• 100 USD para conductores de 25 años o más.
• 200 USD para conductores de 21 a 24 años.
• Se devuelve al finalizar el alquiler, después de revisar el vehículo.

📍 Entrega y devolución
• Av. Río, Nueva Barcelona (Perrokeros).
• Domicilio: desde 10 USD, según ubicación.
• Devolver con el mismo nivel de combustible. Si falta, cargo de 20 USD.
• Retrasos: 8 USD por hora adicional.

🛡️ Seguridad
• Vehículos con seguro y servicio de grúa a nivel nacional.
• El contrato se firma al recibir el vehículo.`,handoff:'Voy a pasar tu consulta al equipo de Alohandote para que te ayude 😊',lodgingHandoff:'Nuestro equipo de alojamientos revisará las opciones disponibles y continuará contigo 😊',confirmation:'¡Gracias! 😊 Tu solicitud quedó registrada. Nuestro equipo revisará disponibilidad y precio final para enviarte las opciones.',customQuestions:[],order:[...QUESTION_KEYS],questions:{dates:'¿Qué fechas necesitas? Indica entrada y devolución con día, mes y año. Ejemplo: 10/12/2026 al 13/12/2026.',times:'¿A qué hora recibirías el vehículo y a qué hora lo devolverías? Ejemplo: entrega 10:30 am y devolución 2:00 pm.',transmission:'¿Qué transmisión prefieres?\n1. Automático\n2. Sincrónico\n3. Me sirve cualquiera',passengers:'¿Cuántas personas viajarán en el vehículo?',delivery:'📍 ¿Dónde necesitas recibir el vehículo? Escribe el lugar o la dirección.',return:'📍 ¿Dónde lo devolverías? Puedes escribir «mismo lugar».',name:'¿Cuál es tu nombre y apellido?',confirm:'¿Está correcto? Responde «Sí» para pasar la solicitud al equipo o «Corregir» para cambiar los datos.'},faqs:[]};
export const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
export function aliasMatches(text,aliases){const n=normalize(text);return aliases.some(a=>{const v=normalize(a);return v&&(n===v||(!/^\d+$/.test(v)&&(' '+n+' ').includes(' '+v+' ')));});}
export class BotContentError extends Error {
 constructor(path,section,message){super('invalid-bot-content');this.issues=[{path,section,message}];}
}
export function validateConfig(raw){
 const fail=(path='welcome',section='general',message='Revisa el contenido del editor.')=>{throw new BotContentError(path,section,message);};
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail();
 const c={schema:2};
 const sections={welcome:'general',intro:'car',conditions:'car',catalogUrl:'car',catalogCaption:'car',handoff:'general',lodgingHandoff:'lodging',confirmation:'questions'};
 const labels={welcome:'Bienvenida',intro:'Respuesta de Renta car',conditions:'Condiciones',catalogUrl:'Enlace del catálogo',catalogCaption:'Texto del catálogo',handoff:'Respuesta del asesor',lodgingHandoff:'Respuesta de Alojamientos',confirmation:'Respuesta tras confirmar'};
 for(const [key,max]of Object.entries({welcome:1500,intro:1500,conditions:3500,catalogUrl:1000,catalogCaption:900,handoff:1500,lodgingHandoff:1500,confirmation:1500})){
  if(typeof raw[key]!=='string'||raw[key].length>max)fail(key,sections[key],`${labels[key]}: usa hasta ${max} caracteres.`);
  if(!['catalogUrl','catalogCaption','conditions','intro'].includes(key)&&!raw[key].trim())fail(key,sections[key],`${labels[key]} no puede estar vacío.`);c[key]=raw[key].trim();
 }
 if(c.catalogUrl){let u;try{u=new URL(c.catalogUrl);}catch{fail('catalogUrl','car','El catálogo necesita un enlace HTTPS público de imagen.');}if(u.protocol!=='https:'||u.username||u.password)fail('catalogUrl','car','El catálogo necesita un enlace HTTPS sin usuario ni contraseña.');}
 for(const key of ['carAliases','lodgingAliases']){
  if(!Array.isArray(raw[key])||raw[key].length>30||raw[key].some(v=>typeof v!=='string'||v.length>100))fail(key,key==='carAliases'?'car':'lodging','Usa hasta 30 frases de 100 caracteres.');
  c[key]=[...new Map(raw[key].map(v=>v.trim()).filter(v=>normalize(v)).map(v=>[normalize(v),v])).values()];
  if(!c[key].length)fail(key,key==='carAliases'?'car':'lodging','Agrega al menos una palabra o número para reconocer este servicio.');
 }
 if(c.carAliases.some(a=>c.lodgingAliases.some(b=>normalize(a)===normalize(b))))fail('lodgingAliases','lodging','Renta car y Alojamientos no pueden compartir la misma palabra o número.');
 c.customQuestions=raw.customQuestions||[];
 if(!Array.isArray(c.customQuestions)||c.customQuestions.length>12||c.customQuestions.some(q=>!q||!/^custom_[a-z0-9]{8,32}$/.test(q.id)||typeof q.label!=='string'||!q.label.trim()||q.label.length>100)||new Set(c.customQuestions.map(q=>q.id)).size!==c.customQuestions.length)fail('customQuestions','questions','Cada pregunta propia necesita un nombre (hasta 100 caracteres). Máximo: 12.');
 c.customQuestions=c.customQuestions.map(q=>({id:q.id,label:q.label.trim()}));const keys=[...QUESTION_KEYS,...c.customQuestions.map(q=>q.id)];
 if(!Array.isArray(raw.order)||new Set(raw.order).size!==raw.order.length||raw.order.some(v=>!keys.includes(v)))fail('order','questions','Hay una pregunta repetida o no reconocida en el recorrido.');
 if(raw.order.includes('return')&&raw.order.includes('delivery')&&raw.order.indexOf('return')<raw.order.indexOf('delivery'))fail('order','questions','Coloca Lugar de entrega antes de Lugar de devolución para reconocer «mismo lugar».');
 c.order=[...raw.order];c.questions={};
 for(const k of [...keys,'confirm']){const v=raw.questions?.[k]??DEFAULT_CONFIG.questions[k]??'';if(typeof v!=='string'||v.length>1500||((c.order.includes(k)||k==='confirm')&&!v.trim()))fail('questions.'+k,'questions',`Completa la pregunta «${QUESTION_LABELS[k]||c.customQuestions.find(q=>q.id===k)?.label||k}» (hasta 1500 caracteres).`);c.questions[k]=v.trim();}
 if(!Array.isArray(raw.faqs)||raw.faqs.length>100)fail('faqs','faq','Puedes agregar hasta 100 respuestas frecuentes.');const triggers=new Set();
 c.faqs=raw.faqs.map((f,i)=>{
  const at=(field,message)=>fail(`faqs.${i}.${field}`,'faq',`Respuesta frecuente ${i+1}: ${message}`);
  if(!f||typeof f.question!=='string'||!f.question.trim()||f.question.length>300)at('question','escribe la pregunta habitual (hasta 300 caracteres).');
  if(typeof f.answer!=='string'||!f.answer.trim()||f.answer.length>3000)at('answer','escribe su respuesta aprobada (hasta 3000 caracteres).');
  if(!Array.isArray(f.aliases)||f.aliases.length>20||f.aliases.some(a=>typeof a!=='string'||a.length>150))at('aliases','usa hasta 20 frases de 150 caracteres.');
  const aliases=[...new Map(f.aliases.map(a=>a.trim()).filter(a=>normalize(a)).map(a=>[normalize(a),a])).values()];
  if(!aliases.length)at('aliases','agrega al menos una frase que el bot reconozca.');
  for(const a of aliases){const n=normalize(a);if(triggers.has(n))at('aliases',`la frase «${a}» ya se usa en otra respuesta.`);triggers.add(n);}
  return{id:'faq-'+i,question:f.question.trim(),answer:f.answer.trim(),aliases};
 });
 if(new TextEncoder().encode(JSON.stringify(c)).length>150000)fail('welcome','general','El contenido supera el tamaño permitido. Reduce los textos o las respuestas frecuentes.');return c;
}
