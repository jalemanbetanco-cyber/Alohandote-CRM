import {AvailabilitySettings} from './AvailabilitySettings.jsx';
import {AudienceSettings} from './AudienceSettings.jsx';
import {uploadImage} from './imageUpload.mjs';
import {requestControl} from './controlClient.mjs';
import {useState,useRef} from 'react';
import {auth} from '../../firebase';
import {BotEditor} from './BotEditor.jsx';
import {requestSummary} from './flow.mjs';
import './leadBot.css';
function CatalogQuality({quality}){
 if(!quality)return <p className="lb-info-box">Indicadores no disponibles. Actualiza las conversaciones para volver a consultar.</p>;
 const {attempts=0,catalogs=0,services={},diagnostics={},daily=[]}=quality;
 const labels={catalogSent:'Catálogo enviado',noOptions:'Sin opciones',review:'Revisión necesaria',deliveryFailed:'Fallo de envío',humanPriority:'Prioridad humana',technicalError:'Error o restricción técnica'};
 return <section className="lb-info-box" aria-label="Indicadores de catálogos">
 <h3>Inteligencia comercial · Calidad y alertas</h3><p>{quality.from} al {quality.to} · Últimos 7 días</p>
 <p><strong>{attempts}</strong> intentos registrados · <strong>{catalogs}</strong> catálogos aceptados por WhatsApp</p>
 <p>Intentos, no clientes únicos ni reservas. La aceptación del envío no implica lectura.</p>
 {['car','lodging'].map(key=>{const d=diagnostics[key],c=services[key]||{};return <div key={key}><h4>{key==='car'?'Renta Car':'Alojamientos'}</h4>
 {d&&<><p><strong>{d.catalogRate===null?'Sin muestra':d.catalogRate+'%'}</strong> de entrega entre intentos con opciones, revisión o error; excluye sin opciones y prioridad humana.</p>
 <p>Tiempo medio desde mensaje hasta registro: {d.averageSeconds===null?'Sin mediciones':d.averageSeconds+' s'} · {d.samples} mediciones · {d.slow} superiores a 30 s.</p>
 {d.technical>0&&<p role="alert">⚠ {d.technical} errores técnicos o de envío. Revisar registros de Vercel y WhatsApp.</p>}
 {d.review>0&&<p>⚠ {d.review} búsquedas requieren revisión comercial.</p>}
 {d.noOptions>0&&<p>{d.noOptions} sin opciones: revisar demanda y disponibilidad; no son necesariamente fallos.</p>}
 </>}
 <ul>{Object.entries(labels).map(([k,label])=><li key={k}>{label}: {c[k]||0}</li>)}</ul></div>;})}
 {daily.length>0&&<details><summary>Desglose diario de catálogos y errores</summary><ul>{daily.map(r=><li key={r.date}>{r.date} · Renta Car: {r.car.catalogSent} enviados / {r.car.deliveryFailed+r.car.technicalError} errores · Alojamientos: {r.lodging.catalogSent} enviados / {r.lodging.deliveryFailed+r.lodging.technicalError} errores</li>)}</ul></details>}
 </section>;
}
function OpportunityPanel({call}){
 const labels={pending:'Pendiente',offered:'Alternativa ofrecida',booked:'Reserva confirmada',closed:'Cerrado'};
 const [filter,setFilter]=useState('pending');
 const [list,setList]=useState(null);
 const [selected,setSelected]=useState(null);
 const [status,setStatus]=useState('pending');
 const [reservation,setReservation]=useState('');
 const [availability,setAvailability]=useState(null);
 const [contact,setContact]=useState(null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [error,setError]=useState('');
 const load=async key=>{setList(await call({action:'opportunityList',status:key}));setFilter(key);};
 const run=async task=>{
  setBusy(true);setError('');setNotice('');
  try{await task();}catch(err){setError(err.message||'No se pudo completar la acción.');}
  finally{setBusy(false);}
 };
 const clear=()=>{setSelected(null);setAvailability(null);setContact(null);};
 const pick=row=>{
  setSelected(row);setStatus(row.status);setReservation(row.reservationId||'');
  setAvailability(null);setContact(null);setError('');setNotice('');
 };
 const checkedAt=at=>new Date(at).toLocaleString('es-VE',{timeZone:'America/Caracas'});
 const dateRange=r=>r.startDate+(r.deliveryTime?' '+r.deliveryTime:'')+' al '+r.endDate+(r.returnTime?' '+r.returnTime:'');
 async function save(){
  const result=await call({action:'opportunityUpdate',id:selected.id,revision:selected.revision,status,reservationId:reservation.trim()});
  pick(result.item);
  setNotice('Desenlace registrado.');
  await load(status);
 }
 return <section className="lb-info-box" aria-label="Seguimiento de oportunidades comerciales">
  <h3>Seguimiento de oportunidades comerciales · Fase 19</h3>
  <div className="lb-actions">
   <button type="button" disabled={busy} onClick={()=>run(async()=>{clear();await load(filter);})}>Cargar oportunidades</button>
   <button type="button" disabled={busy} onClick={()=>run(async()=>{
    const {imported}=await call({action:'opportunityImport'});
    clear();await load('pending');
    setNotice(imported.added+' casos importados de '+imported.matched+' elegibles en leads recientes.'+(imported.limited?' La consulta alcanzó su límite.':''));
   })}>Importar búsquedas previas</button>
  </div>
  {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
  {list&&<>
   <p>{list.total} casos en la muestra reciente · {list.counts.booked} con reserva vinculada.{list.limited?' Vista limitada a los registros disponibles en la muestra.':''}</p>
   <div className="lb-tabs">{Object.keys(labels).map(key=><button type="button" key={key} aria-pressed={filter===key} disabled={busy} onClick={()=>run(async()=>{clear();await load(key);})}>{labels[key]} ({list.counts[key]})</button>)}</div>
   {!list.items.length&&<p>Sin casos en este estado.</p>}
   {list.items.map(row=><article className="lb-session" key={row.id}>
    <strong>{row.service==='car'?'Renta Car':'Alojamientos'} · {dateRange(row.request)}</strong>
    <p>{row.request.people} {row.service==='car'?'pasajeros':'huéspedes'} · búsqueda del {checkedAt(row.checkedAt)}{row.historical?' · importada':''}</p>
    <button type="button" disabled={busy} onClick={()=>pick(row)}>Revisar oportunidad</button>
   </article>)}
  </>}
  {selected&&<article className="lb-info-box">
   <h4>{selected.service==='car'?'Renta Car':'Alojamientos'} · {dateRange(selected.request)}</h4>
   <p>Lead {selected.leadId}</p>
   {selected.historical&&<p>El historial puede tener preferencias incompletas. Revísalas en la conversación antes de ofrecer una opción.</p>}
   <div className="lb-actions">
    <button type="button" disabled={busy} onClick={()=>run(async()=>{setAvailability(null);setAvailability((await call({action:'opportunityAvailability',id:selected.id})).availability);})}>Consultar alternativas</button>
    <button type="button" disabled={busy} onClick={()=>run(async()=>setContact(await call({action:'opportunityContact',id:selected.id})))}>Preparar contacto</button>
    {contact&&<a href={'https://wa.me/'+contact.number} target="_blank" rel="noreferrer">Abrir conversación en WhatsApp</a>}
   </div>
   {availability&&<div aria-live="polite">
    <p>Calendario consultado el {checkedAt(availability.checkedAt)} · {availability.checkedPeriods.length} períodos revisados. Confirma disponibilidad antes de ofrecer o reservar.</p>
    {!availability.options.length&&<p>Sin opciones verificadas para estos períodos y requisitos.</p>}
    {availability.options.length>0&&<ul>{availability.options.map(option=><li key={option.assetId+':'+option.startDate}>
     {option.name} · {dateRange(option)}{option.estimatedTotal===null?' · Tarifa por confirmar':' · estimado '+new Intl.NumberFormat('es-VE',{style:'currency',currency:option.currency}).format(option.estimatedTotal)}
    </li>)}</ul>}
   </div>}
   <label>Desenlace<select value={status} onChange={e=>setStatus(e.target.value)} disabled={busy}>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   {status==='booked'&&<label>ID de la reserva creada en el CRM<input value={reservation} onChange={e=>setReservation(e.target.value)} maxLength={150} disabled={busy}/></label>}
   <button type="button" disabled={busy||status==='booked'&&!reservation.trim()} onClick={()=>run(save)}>Guardar desenlace</button>
   {!!selected.history.length&&<details><summary>Historial de estados</summary>
    <ul>{selected.history.map((event,index)=><li key={index}>{checkedAt(event.at)} · {labels[event.status]}</li>)}</ul>
   </details>}
  </article>}
 </section>;
}
function CommercialForecastPanel({call}){
 const [report,setReport]=useState(null);
 const [status,setStatus]=useState('idle');
 const [error,setError]=useState('');
 const load=async()=>{
  setStatus('loading');setError('');
  try{
   const result=await call({action:'commercialForecast'});
   setReport(result.forecast);setStatus('ready');
  }catch(e){
   setError(e.message||'No se pudo calcular la proyección comercial.');
   setStatus('error');
  }
 };
 const dateLabel=date=>new Intl.DateTimeFormat('es-VE',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
 const trendLabels={up:'Aumento',down:'Descenso',stable:'Variación menor al 25 %',insufficient:'Muestra insuficiente'};
 const alertText={
  technical:a=>a.count+' errores técnicos o de entrega. Revisar los registros de búsqueda y envío.',
  'no-options':a=>a.count+' de '+a.sample+' búsquedas quedaron sin opciones. Contrastar fechas y horas con la disponibilidad del CRM.',
  review:a=>a.count+' búsquedas derivadas a revisión. Revisar las conversaciones pendientes.',
  growing:a=>'Las búsquedas evaluadas aumentaron '+a.percent+' %. Revisar capacidad y disponibilidad para la próxima semana.',
 };
 return <section className="lb-info-box" aria-label="Inteligencia comercial predictiva">
  <h3>Inteligencia comercial predictiva · Fase 18</h3>
  <button type="button" onClick={load} disabled={status==='loading'}>{status==='loading'?'Calculando…':'Calcular proyección comercial'}</button>
  {error&&<p role="alert">{error}</p>}
  {report&&<div aria-live="polite">
   <p>Historial {report.historyFrom} al {report.historyTo} · Días cerrados de Venezuela.</p>
   <p>Compara {report.currentFrom} al {report.historyTo} con {report.previousFrom} al {report.previousTo}. Las búsquedas evaluadas incluyen las que terminaron con catálogo aceptado o sin opciones.</p>
   {Object.entries(report.services).map(([key,service])=><article className="lb-session" key={key}>
    <h4>{key==='car'?'Renta Car':'Alojamientos'}</h4>
    <p>Búsquedas evaluadas: {service.current.assessed} frente a {service.previous.assessed} en el período anterior · {service.current.assessedDays}/7 y {service.previous.assessedDays}/7 días con búsquedas · {trendLabels[service.trend.direction]}{service.trend.percent!==null?' ('+(service.trend.percent>0?'+':'')+service.trend.percent+' %)':''}.</p>
    <p>Sin opciones: {service.current.noOptions} de {service.current.assessed}{service.current.noOptionRate!==null?' ('+service.current.noOptionRate+' %)':''}.</p>
    {service.alerts.length>0&&<ul>{service.alerts.map(alert=><li key={alert.kind}>{alertText[alert.kind](alert)}</li>)}</ul>}
    <details open><summary>Proyección para los próximos siete días</summary>
     <ul>{service.forecast.map(day=><li key={day.date}><strong>{dateLabel(day.date)}</strong> · {day.estimate===null?'Muestra insuficiente':day.estimate+' búsquedas estimadas · rango observado '+day.low+'–'+day.high} · {day.sampledDays}/{day.possibleDays} días comparables con búsquedas evaluadas.</li>)}</ul>
    </details>
   </article>)}
   <p>La estimación usa la mediana de días equivalentes con actividad. La fecha corresponde al día en que se hace la búsqueda. Las fechas de alquiler, las reservas y los ingresos se consultan en el CRM.</p>
  </div>}
 </section>;
}
function ImprovementPanel({plan,call}){
 const [analysis,setAnalysis]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const current=analysis||plan;
 const analyze=async()=>{setBusy(true);setError('');try{const d=await call({action:'improvementAnalyze'});setAnalysis(d.improvement);}catch(e){setError(e.message||'No se pudo consultar el análisis.');}finally{setBusy(false);}};
 if(!current)return null;
 return <section className="lb-info-box" aria-label="Mejora continua"><h3>Mejora continua · Alohandote AI</h3>
 <p>Recomendaciones de revisión, no cambios automáticos. {current.pendingCount} consultas distintas pendientes (muestra de hasta {current.pendingLimit} registros). {current.metricsAvailable?'Métricas del '+current.from+' al '+current.to: 'Métricas no disponibles.'}</p>
 <button type="button" disabled={busy||!current.items?.length} onClick={analyze}>{busy?'Analizando…':'Priorizar con IA'}</button>
 {analysis&&<button type="button" disabled={busy} onClick={()=>setAnalysis(null)}>Volver a indicadores actuales</button>}
 {error&&<p role="alert">{error}</p>}
 <p>{current.source==='ai-ranked'?'Orden revisado por IA.':current.aiStatus==='fallback'?'IA no disponible; se conservó el orden por reglas.':current.aiStatus==='unavailable'?'API de IA no configurada; se conserva el orden por reglas.':'Orden por criticidad y evidencia registrada.'}</p>
 {!current.items?.length&&<p>No hay recomendaciones basadas en los registros disponibles. Esto no demuestra ausencia de fallos.</p>}
 {current.items?.map(item=><details key={item.id}><summary>P{item.priority} · {item.service==='car'?'Renta Car':'Alojamientos'} · {item.title} ({item.count})</summary><p>{item.action}</p><p><strong>Caso QA:</strong> {item.qa}</p><p>Validar en el editor y publicar manualmente solo si corresponde.</p></details>)}
 <p>Las consultas pendientes se atienden en Configurar y probar → servicio → Consultas pendientes. Los contadores son señales, no reservas ni clientes perdidos.</p></section>;
}
function LearningMemoryPanel({memory,enabled}){
 if(!enabled)return <section className="lb-info-box"><h3>Memoria de aprendizaje · Fase 11</h3><p>Captura desactivada. Requiere configuración voluntaria en el servidor.</p></section>;
 if(!memory)return <section className="lb-info-box"><h3>Memoria de aprendizaje · Fase 11</h3><p>No fue posible consultar la memoria. La operación comercial continúa.</p></section>;
 const labels={dates:'Fechas y horarios',availability:'Disponibilidad',pricing:'Tarifas',delivery:'Entrega y traslado',equipment:'Equipamiento',conditions:'Condiciones',support:'Asistencia',audio:'Notas de voz',image:'Imágenes','private-or-unknown':'Privado o no clasificado',other:'Otros'};
 const features={wifi:'Wi-Fi',pool:'Piscina',parking:'Estacionamiento',kitchen:'Utensilios/cocina',ac:'Aire acondicionado',hotWater:'Agua caliente'};
 return <section className="lb-info-box"><h3>Memoria de aprendizaje · Fase 11</h3><p>Muestra reciente: {memory.sampleSize} eventos de hasta {memory.limit} · {memory.from} al {memory.to}. No equivale a conversaciones únicas.</p><p>{memory.groups.customer} mensajes entrantes · {memory.groups.human} intervenciones humanas detectadas · {memory.groups.bot} respuestas aceptadas del bot.</p>
 <p>Señales de mejora (no fallos confirmados): {memory.patterns?.repeatedTopic||0} conversaciones-día con tema repetido · {memory.patterns?.humanAfterBot||0} con intervención humana posterior al bot.</p><details><summary>Temas observados</summary><ul>{Object.entries(memory.topics).map(([k,v])=><li key={k}>{labels[k]||k}: {v}</li>)}</ul></details>
 <details><summary>Posibles aprendizajes de respuestas humanas ({memory.examples.length})</summary>{!memory.examples.length&&<p>Sin afirmaciones comerciales estructuradas en la muestra.</p>}{memory.examples.map((x,i)=><p key={i}>{features[x.feature]||x.feature}: {x.value==='yes'?'Sí':'No'} · {x.scope==='car'?'Renta Car':x.scope==='lodging'?'Alojamientos':'Alcance por validar'} · Pendiente de verificación</p>)}<p>No se incorporan al bot ni constituyen confirmación de características.</p></details>
 <p>Solo señales y afirmaciones estructuradas. No se guardan textos, archivos ni identificadores directos en esta memoria. Las señales por conversación son seudonimizadas.</p></section>;
}
function SupervisorPanel({history,enabled,call}){
 const [current,setCurrent]=useState(null),[preview,setPreview]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const run=async(action)=>{setBusy(true);setNotice('');try{const d=await call({action});if(action==='supervisorPreview')setPreview(d.preview);else{setCurrent(d.history);setNotice(d.run.status==='already-registered'?'El día ya tiene un reporte; no se realizó otra llamada a IA.':'Reporte registrado.');}}catch(e){setNotice(e.message||'No se pudo ejecutar el análisis.');}finally{setBusy(false);}};
 if(!enabled)return <section className="lb-info-box"><h3>IA supervisora · Fase 12</h3><p>Desactivada. Habilita la configuración del servidor.</p></section>;
 const rows=current||history||[];
 const renderReport=(r)=><div><p>{r.events} eventos analizados · {r.groups?.customer||0} clientes / {r.groups?.bot||0} bot / {r.groups?.human||0} humanos (mensajes, no clientes únicos).</p>
 {r.truncated&&<p role="alert">Muestra limitada a 500 eventos; el reporte no representa todo el día.</p>}
 <p>{r.catalogAccepted||0} catálogos aceptados detectados · {r.knownCatalogOutcome||0} respuestas con indicador de catálogo conocido.</p>
 <p>{r.aiStatus==='ranked'?'Priorizado por IA.':r.aiStatus==='fallback'?'IA no disponible; se conservó el orden local.':r.aiStatus==='preview'?'Vista previa sin IA ni persistencia.':'Diagnóstico por reglas.'}</p>
 {!r.findings?.length&&<p>Sin señales de mejora en esta muestra; no implica ausencia de fallos.</p>}
 {r.findings?.map(f=><article key={f.id}><strong>P{f.priority} · {f.title} ({f.count})</strong><p>{f.action}</p><p>QA: {f.qa}</p></article>)}
 {r.claims?.length>0&&<details><summary>Afirmaciones humanas pendientes de verificar</summary>{r.claims.map(x=><p key={x.scope+x.feature}>{x.scope} · {x.feature}: {x.yes} afirmativas / {x.no} negativas</p>)}</details>}</div>;
 return <section className="lb-info-box"><h3>IA supervisora · Fase 12</h3><p>Informe diario del día anterior (hora de Venezuela). Señales de revisión, no errores o ventas perdidas confirmadas. No modifica respuestas ni reservas.</p>
 <button type="button" disabled={busy} onClick={()=>run('supervisorPreview')}>Vista previa de hoy</button> <button type="button" disabled={busy} onClick={()=>run('supervisorRun')}>Analizar día anterior</button>
 {notice&&<p role="status">{notice}</p>}{preview&&<details open><summary>Vista previa {preview.date}</summary>{renderReport(preview)}</details>}
 <h4>Histórico · últimos 14 informes</h4>{!rows.length&&<p>Sin informes registrados.</p>}
 {rows.map(r=><details key={r.date}><summary>{r.date} · {r.status==='complete'?r.events+' eventos':'Pendiente de finalizar'}</summary>{r.status==='complete'?renderReport(r):<p>El análisis quedó incompleto; no se vuelve a cobrar IA automáticamente.</p>}</details>)}</section>;
}
function TrainingPanel({initial,call,learningEnabled,published}){
 const [data,setData]=useState(initial),[filter,setFilter]=useState('pending'),[editing,setEditing]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const labels={pending:'Pendientes',approved:'Aprobadas',rejected:'Rechazadas'},serviceLabels={car:'Renta Car',lodging:'Alojamientos',unknown:'Por definir'};
 const update=(k,v)=>setEditing(p=>({...p,[k]:v}));
 const [optimization,setOptimization]=useState(null);
 const request=async(body)=>{setBusy(true);setNotice('');try{const d=await call(body);setData(d.training);if(body.action==='optimizationGenerate'){setOptimization(d.optimization);setFilter('pending');}else if(body.action==='trainingSync')setNotice(d.sync.added+' propuestas nuevas · '+d.sync.existing+' ya registradas.');else{setEditing(null);setNotice('Cambio registrado. No se ha publicado al bot.');}}catch(e){setNotice(e.message||'No se pudo completar la acción.');}finally{setBusy(false);}};
 const open=x=>setEditing({...x,note:'',verified:false});
 const create=()=>setEditing({id:'',type:'knowledge',service:'unknown',title:'',draft:'',scope:'unspecified',asset:'',note:'',verified:false});
 const submit=decision=>{if(!editing)return;const e=editing;if(!e.id)return request({action:'trainingCreate',type:e.type,service:e.service,title:e.title,draft:e.draft});
 return request({action:'trainingReview',id:e.id,revision:e.revision,decision,service:e.service,scope:e.scope,asset:e.asset,title:e.title,draft:e.draft,note:e.note,verified:e.verified});};
 const items=(data?.items||[]).filter(x=>x.status===filter);
 return <section className="lb-info-box" aria-label="Centro de entrenamiento"><h3>Centro de entrenamiento IA · Fase 13</h3>
 <p>Propuestas de conocimiento y QA. Aprobar significa validar para revisión futura; no activa respuestas ni modifica el CRM comercial.</p>
 {data===null&&<p role="alert">No fue posible cargar la bandeja. Intenta importar los informes.</p>}
 <div className="lb-actions"><button type="button" disabled={busy||!!editing} onClick={()=>request({action:'trainingSync'})}>Importar informes del supervisor</button><button type="button" disabled={busy||!!editing} onClick={create}>Nueva propuesta manual</button></div>
 <section className="lb-info-box" aria-label="Autooptimización supervisada">
 <h4>Autooptimización supervisada · Fase 17</h4>
 <p>El supervisor diario propone pruebas para conocimientos publicados a partir de señales de los últimos siete días. Cada propuesta necesita evidencia en tres conversaciones-día como mínimo y entra a esta bandeja para revisión.</p>
 <button type="button" disabled={!learningEnabled||busy||!!editing} onClick={()=>request({action:'optimizationGenerate'})}>Generar propuestas de mejora</button>
 {!learningEnabled&&<p>La memoria de aprendizaje está desactivada.</p>}
 {optimization&&<p role="status">{optimization.added} nuevas · {optimization.existing} ya registradas · {optimization.sampleSize} eventos analizados{optimization.pilot?' · muestra del piloto':''}{optimization.truncated?' · muestra limitada':''}. {!optimization.eligible?'Sin señales que alcancen el mínimo de evidencia.':''}{optimization.stale?' Algunas publicaciones cambiaron y requieren una nueva evaluación.':''}</p>}
 </section>
 {notice&&<p role="status">{notice}</p>}
 <div className="lb-tabs">{Object.keys(labels).map(k=><button type="button" key={k} disabled={busy||!!editing} aria-pressed={filter===k} onClick={()=>setFilter(k)}>{labels[k]} ({data?.counts?.[k]||0})</button>)}</div>
 <p>Muestra de hasta {data?.limit||100} propuestas recientes.</p>
 {editing&&<div className="lb-info-box"><h4>{editing.id?'Revisar propuesta':'Nueva propuesta'}</h4>
 {!editing.id&&<label>Tipo<select value={editing.type} onChange={e=>update('type',e.target.value)}><option value="knowledge">Conocimiento comercial</option><option value="qa">Caso QA</option></select></label>}
 {editing.evidence?.conflict&&<p role="alert">Afirmaciones contradictorias: define el alcance correcto, redacta la respuesta y documenta cómo la verificaste.</p>}
 <label>Título<input maxLength={150} value={editing.title} onChange={e=>update('title',e.target.value)} disabled={busy||editing.status&&editing.status!=='pending'}/></label>
 <label>Servicio<select value={editing.service} onChange={e=>update('service',e.target.value)} disabled={busy||editing.status&&editing.status!=='pending'}>{Object.entries(serviceLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 {editing.id&&editing.type==='knowledge'&&<><label>Alcance<select value={editing.scope} onChange={e=>update('scope',e.target.value)} disabled={busy||editing.status!=='pending'}><option value="unspecified">Por verificar</option><option value="service">Todo el servicio</option><option value="asset">Activo específico</option></select></label>{editing.scope==='asset'&&<label>Nombre o ID del activo<input maxLength={150} value={editing.asset} onChange={e=>update('asset',e.target.value)} disabled={busy||editing.status!=='pending'}/></label>}</>}
 <label>{editing.type==='qa'?'Acción y caso de prueba':'Respuesta propuesta'}<textarea maxLength={1000} value={editing.draft} onChange={e=>update('draft',e.target.value)} disabled={busy||editing.status&&editing.status!=='pending'}/></label>
 {editing.id&&<label>Nota de revisión (obligatoria al rechazar o aprobar contradicciones)<textarea maxLength={400} value={editing.note} onChange={e=>update('note',e.target.value)} disabled={busy}/></label>}
 {editing.status==='pending'&&<label className="lb-check"><input type="checkbox" checked={editing.verified} onChange={e=>update('verified',e.target.checked)} disabled={busy}/> Verifiqué los hechos, el alcance y la propuesta; no contiene datos privados.</label>}
 <div className="lb-actions">{!editing.id?<button type="button" disabled={busy||!editing.title.trim()} onClick={()=>submit('save')}>Crear pendiente</button>:editing.status==='pending'?<><button type="button" disabled={busy} onClick={()=>submit('save')}>Guardar borrador</button><button type="button" disabled={busy||!editing.verified||!editing.draft.trim()} onClick={()=>submit('approve')}>Aprobar para revisión futura</button><button type="button" disabled={busy||!editing.note.trim()} onClick={()=>submit('reject')}>Rechazar</button></>:<button type="button" disabled={busy} onClick={()=>submit('reopen')}>Reabrir revisión</button>}<button type="button" disabled={busy} onClick={()=>setEditing(null)}>Cerrar</button></div>
 </div>}
 {!items.length&&<p>No hay propuestas en este estado.</p>}
 {items.map(x=><article className="lb-session" key={x.id}><strong>{x.title}</strong><p>{x.type==='qa'?'Prueba QA':'Conocimiento'} · {serviceLabels[x.service]||'Por definir'} · {x.source?.kind==='optimization'?'Fase 17 · '+x.source.date:x.source?.date||'Manual'} · {labels[x.status]}</p>
 {x.source?.kind==='optimization'&&<p>{published?.entries?.find(item=>item.id===x.source.knowledgeId)?.title||'Publicación de conocimiento'} · Evidencia al generar la propuesta: {x.evidence.days} conversaciones-día con la señal · {x.evidence.useDays} con uso de la publicación · {x.evidence.uses} respuestas aceptadas · revisión {x.source.revision}{x.evidence.pilot?' · piloto':''}.</p>}
 {x.evidence?.conflict&&<p role="alert">Contradicción detectada: {x.evidence.yes} afirmativas / {x.evidence.no} negativas.</p>}
 {x.evidence?.truncated&&<p>Muestra parcial del informe.</p>}
 {x.scope==='asset'&&<p>Activo: {x.asset}</p>}{x.draft&&<p>{x.draft}</p>}
 <button type="button" disabled={busy||!!editing} onClick={()=>open(x)}>Revisar</button><details><summary>Historial de decisiones</summary>{x.history?.map((h,i)=><p key={i}>{new Date(h.at).toLocaleString()} · {({created:'Creada',save:'Editada',approve:'Aprobada',reject:'Rechazada',reopen:'Reabierta'})[h.action]||h.action}{h.note?' · '+h.note:''}</p>)}</details></article>)}
 </section>;
}
function DynamicKnowledgePanel({training,published,enabled,call}){
 const [data,setData]=useState(published),[selected,setSelected]=useState(''),[aliases,setAliases]=useState(''),[verified,setVerified]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const candidates=(training?.items||[]).filter(x=>x.type==='knowledge'&&x.status==='approved');
 const entries=data?.entries||[],chosen=candidates.find(x=>x.id===selected);
 const select=id=>{setSelected(id);setAliases((entries.find(x=>x.id===id)?.aliases||[]).join('\n'));setVerified(false);setNotice('');};
 const action=async(body)=>{setBusy(true);setNotice('');try{const d=await call(body);setData(d.published);setNotice(body.action==='knowledgeDisable'?'Conocimiento desactivado.':'Publicación guardada. '+(d.dynamicEnabled?'Disponible para futuras preguntas coincidentes.':'El uso en el bot está deshabilitado.'));setSelected('');setAliases('');setVerified(false);}catch(e){setNotice(e.message||'No se pudo completar la acción.');}finally{setBusy(false);}};
 return <section className="lb-info-box" aria-label="Base de conocimiento dinámica"><h3>Base de conocimiento dinámica · Fase 14</h3>
 <p>{enabled?'Uso habilitado en el bot.':'Uso deshabilitado en el bot.'} Preguntas informativas con coincidencia exacta o equivalencia semántica habilitada. No reemplaza disponibilidad, reservas, pagos ni prioridad humana.</p>
 <p>{entries.filter(x=>x.active).length} configuraciones activas · límite {data?.limit||60}. Si una propuesta es reabierta o cambia de revisión, su publicación deja de ser elegible. Actualiza conversaciones tras aprobar propuestas nuevas.</p>
 {notice&&<p role="status">{notice}</p>}
 <label>Conocimiento aprobado<select value={selected} disabled={busy} onChange={e=>select(e.target.value)}><option value="">Seleccionar propuesta</option>{candidates.map(x=><option key={x.id} value={x.id}>{x.title} · {x.service==='car'?'Renta Car':'Alojamientos'}</option>)}</select></label>
 {chosen&&<div><p><strong>Respuesta:</strong> {chosen.draft}</p><p>Alcance: {chosen.scope==='asset'?chosen.asset:'Todo el servicio'}</p><label>Preguntas equivalentes (una por línea, máximo 12)<textarea value={aliases} onChange={e=>setAliases(e.target.value)} maxLength={2200} disabled={busy} rows={5} placeholder="¿Entregan los vehículos en el aeropuerto?"/></label>
 <label className="lb-check"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)} disabled={busy}/>Confirmo que las preguntas corresponden a esta respuesta y alcance.</label>
 <button type="button" disabled={busy||!verified||!aliases.trim()} onClick={()=>action({action:'knowledgePublish',id:chosen.id,revision:chosen.revision,confirmed:true,aliases:aliases.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)})}>Publicar conocimiento</button></div>}
 {entries.map(x=><article key={x.id} className="lb-session"><strong>{x.title}</strong><p>{x.active?'Configurado activo':'Desactivado'} · {x.service==='car'?'Renta Car':'Alojamientos'} · {x.assetName||'Todo el servicio'}</p><p>{x.answer}</p><details><summary>Preguntas activadoras e historial</summary>{x.aliases.map(a=><p key={a}>{a}</p>)}{x.history?.map((h,i)=><p key={i}>{new Date(h.at).toLocaleString()} · {h.action==='publish'?'Publicación':'Desactivación'}</p>)}</details>{x.active&&<button type="button" disabled={busy} onClick={()=>action({action:'knowledgeDisable',id:x.id})}>Desactivar conocimiento</button>}</article>)}
 </section>;
}
function KnowledgeEvaluationPanel({enabled,semanticEnabled,semanticPilot,call}){
 const [result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const analyze=async()=>{setBusy(true);setError('');try{setResult(await call({action:'knowledgeEvaluate'}));}catch(e){setError(e.message||'No fue posible analizar la memoria.');}finally{setBusy(false);}};
 const r=result?.evaluation,labels={dates:'Fechas y horarios',availability:'Disponibilidad',pricing:'Precios',delivery:'Entrega / delivery',equipment:'Equipamiento',conditions:'Condiciones',support:'Asistencia'};
 return <section className="lb-info-box"><h3>Evaluación del aprendizaje · Fases 15 y 16</h3>
 <p>Inteligencia semántica · {semanticEnabled?(semanticPilot?'Piloto activo':'Sin números de piloto; no se aplica'):'Desactivada'}. Reconocimiento conservador de entrega en aeropuerto y consultas simples de equipamiento; solo respuestas aprobadas. Las coincidencias ambiguas siguen el flujo normal.</p>
 <p>Utilización observada de conocimientos publicados y señales de seguimiento. No son conversiones, satisfacción ni fallos confirmados.</p>
 <button type="button" disabled={!enabled||busy} onClick={analyze}>{busy?'Analizando…':'Analizar últimos 7 días'}</button>
 {!enabled&&<p>Activa la memoria de aprendizaje para registrar métricas.</p>}{error&&<p role="alert">{error}</p>}
 {r&&<><p>{result.pilot?'Captura limitada a números de prueba. ':'Captura de números habilitados. '}{r.sampleSize} eventos de hasta {r.limit} · {r.conversationDays} conversaciones-día · {r.uses} respuestas aprendidas aceptadas por WhatsApp · exactas: {r.exact} · semánticas: {r.semantic}.</p>
 {r.truncated&&<p>Muestra limitada: se analizaron los eventos más recientes, no el total.</p>}
 <p>Solo cuenta respuestas registradas a partir de la instalación. Seguimiento hasta 30 minutos, dentro del mismo día de Venezuela. No mide lectura ni resolución.</p>
 {!r.items.length&&<p>No hay conocimientos evaluables todavía.</p>}
 {r.items.map(x=><article className="lb-session" key={x.id+':'+x.revision+':'+x.publishedAt}><strong>{x.title}</strong><p>{x.current?'Publicación configurada activa':'Versión histórica'} · revisión {x.revision} · {x.service==='car'?'Renta Car':'Alojamientos'}</p>
 <p>Envíos aceptados: {x.uses} · exactos: {x.exact} · semánticos: {x.semantic} · tema repetido después: {x.repeated} · intervención humana posterior: {x.humanAfter}.</p>
 <p>{x.uses===0?'Sin evidencia de uso en esta muestra; prueba o revisa las variantes.':x.repeated||x.humanAfter?'Revisar conversaciones de seguimiento antes de cambiar la respuesta.':'Sin señales de seguimiento observadas; no confirma resolución.'}</p>
 {!!x.variants.length&&<details><summary>Uso por pregunta publicada (solo coincidencias exactas)</summary>{x.variants.map(v=><p key={v.index}>{v.question}: {v.uses}</p>)}</details>}</article>)}
 <details><summary>Temas para revisar y ampliar conocimiento</summary>{r.topics.map(t=><p key={t.topic}>{labels[t.topic]||t.topic}: {t.questions} mensajes · {t.repeated} repeticiones de tema. Revisar el contexto antes de proponer variantes.</p>)}</details></>}
 </section>;
}
export function LeadBotPanel(){
 const replyIds=useRef({}),[drafts,setDrafts]=useState({}),[open,setOpen]=useState(false),[view,setView]=useState('editor'),[remote,setRemote]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const call=async body=>{
  if(!auth.currentUser)throw new Error('Inicia sesión para consultar el bot.');
  const token=await auth.currentUser.getIdToken();return requestControl({token,body});
 };
 const upload=async file=>{if(!auth.currentUser)throw new Error('Inicia sesión para adjuntar imágenes.');return uploadImage(file,{token:await auth.currentUser.getIdToken()});};
 const refresh=async()=>{setBusy(true);setError('');try{setRemote(await call());}catch(e){setError(e.message);}finally{setBusy(false);}};
 const control=async(id,action)=>{if(action==='restart'&&!window.confirm('¿Iniciar una nueva solicitud? El siguiente mensaje del cliente activará el bot.'))return;setBusy(true);setError('');try{await call({sessionId:id,action});setRemote(await call());}catch(e){setError(e.message);}finally{setBusy(false);}};
 const reply=async row=>{const text=drafts[row.id]||'';if(!text.trim())return;const key=row.id+'|'+text;replyIds.current[key]||=crypto.randomUUID();setBusy(true);setError('');try{await call({action:'reply',sessionId:row.id,text,requestId:replyIds.current[key]});delete replyIds.current[key];setDrafts(prev=>({...prev,[row.id]:''}));setRemote(await call());}catch(e){setError(e.message);}finally{setBusy(false);}};
 return <section className="lb-panel"><button type="button" className="secondary" onClick={()=>setOpen(!open)} aria-expanded={open}>Asistente WhatsApp · Editor y conversaciones</button>{open&&<div className="lb-content"><div className="lb-tabs" aria-label="Gestión del asistente"><button type="button" aria-pressed={view==='editor'} onClick={()=>setView('editor')}>Configurar y probar</button><button type="button" aria-pressed={view==='conversations'} onClick={()=>setView('conversations')}>Conversaciones reales</button></div><div hidden={view!=='editor'}><BotEditor call={call} upload={upload}/><AvailabilitySettings call={call}/><AvailabilitySettings call={call} service="car"/></div><div hidden={view!=='conversations'}><AudienceSettings call={call}/><div className="lb-row-heading"><h3>Conversaciones reales</h3><button type="button" disabled={busy} onClick={refresh}>{busy?'Actualizando…':'Actualizar conversaciones'}</button></div><p>Aquí gestionas los chats de WhatsApp. La prueba del borrador se encuentra en Configurar y probar.</p>{error&&<p role="alert" className="lb-error-box">{error}</p>}{remote&&<><CatalogQuality quality={remote.quality}/><CommercialForecastPanel call={call}/><OpportunityPanel call={call}/><LearningMemoryPanel memory={remote.learning} enabled={remote.learningEnabled}/><SupervisorPanel key={JSON.stringify(remote.supervisor)} history={remote.supervisor} enabled={remote.supervisorEnabled} call={call}/><TrainingPanel key={JSON.stringify(remote.training)} initial={remote.training} call={call} learningEnabled={remote.learningEnabled} published={remote.published}/><DynamicKnowledgePanel key={JSON.stringify(remote.published)} training={remote.training} published={remote.published} enabled={remote.dynamicEnabled} call={call}/><KnowledgeEvaluationPanel enabled={remote.learningEnabled} semanticEnabled={remote.semanticEnabled} semanticPilot={remote.semanticPilot} call={call}/><ImprovementPanel key={JSON.stringify(remote.improvement)} plan={remote.improvement} call={call}/><section className="lb-info-box"><h3>Seguimiento comercial · Conversaciones recientes</h3><p>De las {remote.sessions.length} conversaciones cargadas: {remote.sessions.filter(r=>r.data?.conversion?.status==='awaiting-name').length} esperan nombre · {remote.sessions.filter(r=>r.data?.conversion?.status==='quote-ready').length} listas para cotizar · {remote.sessions.filter(r=>['review','refresh-required'].includes(r.data?.conversion?.status)).length} requieren revisión.</p><p>Estados actuales de esta muestra, no reservas ni tasa histórica de conversión.</p></section><p>{remote.config.enabled?'Bot habilitado':'Bot desactivado'} · {remote.config.live?'Modo real':'Solo números de prueba'}</p>{remote.config.missing.length>0&&<p>Configuración pendiente: {remote.config.missing.join(', ')}</p>}{!remote.sessions.length&&<p>Todavía no hay conversaciones reales.</p>}{remote.sessions.map(row=><article className="lb-session" key={row.id}><strong>{row.name||'Contacto'} · +{row.phone}</strong><small>{row.mode==='human'?'Atención humana · Bot pausado':'Bot activo'}</small>{row.mode==='human'&&<p className="lb-info-box">El bot no responde automáticamente mientras el equipo tiene la conversación. Para iniciar otra prueba, pulsa Reactivar bot y después envía un Hola nuevo desde WhatsApp.</p>}{row.audienceReason&&<p>{row.audienceReason}</p>}{row.supportContext?.status==='pending'&&<div className="lb-info-box"><strong>{row.supportContext.reason==='urgent'?'Asistencia urgente':'Asistencia posventa / gestión humana'}</strong><p>{({payment:'Consulta de pago',operations:'Coordinación operativa',attachment:'Archivo por revisar',greeting:'Saludo con gestión previa',context:'Continuidad de gestión',acknowledgment:'Confirmación del cliente',urgent:'Incidencia urgente'})[row.supportContext.reason]||'Atención pendiente'}</p>{row.supportContext.reservationStates?.length>0&&<p>Reservas relacionadas: {row.supportContext.reservationStates.map(x=>({'car:active':'Vehículo en servicio','car:upcoming':'Vehículo próximo','car:recent':'Vehículo reciente','car:pending':'Vehículo pendiente','lodging:active':'Estadía activa','lodging:upcoming':'Estadía próxima','lodging:recent':'Estadía reciente','lodging:pending':'Estadía pendiente'})[x]||x).join(' · ')}</p>}{row.supportContext.uncertain&&<p>Consulta CRM parcial; revisar manualmente.</p>}</div>}<pre>{requestSummary(row.data)}</pre>{row.data?.conversion&&<div className="lb-info-box"><strong>Continuidad comercial · Cotización</strong><p>{{'awaiting-name':'Esperando nombre del cliente',validating:'Revalidando disponibilidad','quote-ready':'Datos listos para cotizar · requiere confirmación humana',review:'Revisión humana necesaria','refresh-required':'Opción requiere actualización'}[row.data.conversion.status]||'En seguimiento'}</p>{row.data.conversion.status==='quote-ready'&&<><p>{row.data.conversion.name} · {row.data.conversion.assetName}</p><p>{row.data.conversion.price===null?'Tarifa por verificar':row.data.conversion.currency+' '+row.data.conversion.price}</p><p>No constituye una reserva ni un pago confirmado.</p></>}</div>}{row.data?.availabilityProposal&&<div className="lb-info-box"><strong>Propuesta de disponibilidad</strong><p>{row.data.availabilityProposal.status==='review'?'Solo revisión interna':row.data.availabilityProposal.status==='sent-options'?(Object.values(row.serviceCatalogs||{}).some(v=>v?.url&&v.url===row.data.availabilityProposal.url)?'Catálogo aceptado por WhatsApp':'Propuesta generada · envío no acreditado en esta conversación'):row.data.availabilityProposal.status==='no-options'?'Sin opciones para la búsqueda':'Requiere revisión'}</p>{row.data.availabilityProposal.url&&<a href={row.data.availabilityProposal.url} target="_blank" rel="noopener noreferrer">Abrir catálogo propuesto</a>}{row.data.availabilityProposal.items?.map(a=><p key={a.id}>{a.name}: {row.data.availabilityProposal.currency||'USD'} {a.finalPrice}</p>)}{row.data.availabilityProposal.excluded?.map((a,i)=><small key={i}>{a.name}: {a.reason}<br/></small>)}</div>}{Object.entries(row.serviceCatalogs||{}).filter(([k,v])=>['car','lodging'].includes(k)&&v?.expiresAt>Date.now()&&typeof v.url==='string'&&/^https:\/\//.test(v.url)).map(([k,v])=><p key={k}><a href={v.url} target="_blank" rel="noopener noreferrer">Último catálogo enviado · {k==='car'?'Renta Car':'Alojamientos'} ({v.count} opciones)</a></p>)}{row.lastMessage&&<p><strong>Último mensaje:</strong> {row.lastMessage}</p>}{row.pendingQuestion&&<p><strong>Consulta por revisar:</strong> {row.pendingQuestion}</p>}{row.lastAgentReply&&<p><strong>Última respuesta humana:</strong> {row.lastAgentReply}</p>}{row.lastError&&<p role="alert">{row.lastError}</p>}{row.mode==='human'&&<div><label htmlFor={'lb-reply-'+row.id}>Responder por el mismo número del bot</label><textarea id={'lb-reply-'+row.id} maxLength={1500} value={drafts[row.id]||''} onChange={e=>setDrafts(prev=>({...prev,[row.id]:e.target.value}))}/><button type="button" disabled={busy||!drafts[row.id]?.trim()} onClick={()=>reply(row)}>Enviar respuesta humana</button></div>}<div className="lb-actions"><a href={`https://wa.me/${row.phone.replace(/\D/g,'')}`} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a><button disabled={busy} type="button" onClick={()=>control(row.id,'pause')}>Tomar conversación</button><button disabled={busy} type="button" onClick={()=>control(row.id,'restart')}>Reactivar bot · Nueva solicitud</button><button disabled={busy} type="button" onClick={()=>control(row.id,'drain')}>Procesar pendientes</button></div></article>)}</>}</div></div>}</section>;
}
