import {prepareCatalogItems,readCatalogContact,saveCatalogContact} from './catalogPreparation.mjs';
import {carCatalogItem} from './vehicleCore.mjs';
import {AccommodationEditor} from './AccommodationEditor';
import {useEffect,useRef,useState} from 'react';
import {doc,getDoc,setDoc} from 'firebase/firestore';
import {getDownloadURL,ref,uploadBytes} from 'firebase/storage';
import {db,storage,isFirebaseReady} from '../../firebase';
import {CATALOG_COLLECTION,CATALOG_LIMIT,catalogShareWhatsAppUrl,catalogShareMessage,catalogText,catalogHttps,catalogMaps,catalogPrice,catalogMoney,catalogTime,catalogDate,catalogProfile,catalogPhotoSources,catalogItem,catalogSnapshot,catalogToken,catalogLink,catalogYoutube} from './catalogCore.mjs';
import './availabilityCatalog.css';

const PHONE = '584146431415';
const contactStorage=()=>{try{return window.localStorage;}catch{return null;}};
const explainError = error => String(error?.code || '').includes('permission') || String(error?.code || '').includes('unauthorized')
  ? 'Firebase no permitió guardar. Revisa las reglas del catálogo y los permisos de tu usuario. Para subir archivos se usan los permisos de Guías digitales.'
  : error?.message || 'No se pudo completar la operación. Intenta de nuevo.';
function downloadRef(assetId,name,assetType='lodging') { return ref(storage,`digital-guides/${assetType==='cars'?'cars':'lodging'}-${encodeURIComponent(String(assetId))}/${name}`); }
async function publicPhoto(assetId,source,assetType='lodging') {
  if (catalogHttps(source)) return catalogHttps(source);
  if (!storage) throw new Error('Configura Firebase Storage para compartir las fotos del alojamiento.');
  const response = await fetch(source); const blob = await response.blob();
  if (!['image/jpeg','image/png','image/webp'].includes(blob.type) || blob.size > 5*1024*1024) throw new Error('Una foto no es compatible o supera 5 MB. Revisa las fotos del alojamiento.');
  const digest = await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  const hash = Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  const fileRef = downloadRef(assetId,`catalog-photo-${hash}`,assetType);
  try { return await getDownloadURL(fileRef); } catch(error) { if (error?.code !== 'storage/object-not-found') throw error; }
  await uploadBytes(fileRef,blob,{contentType:blob.type,cacheControl:'public,max-age=31536000,immutable'});
  return getDownloadURL(fileRef);
}
function CatalogVideo({url}) {
  const [failed,setFailed] = useState(false);
  const embed = catalogYoutube(url);
  return <div className="ac-video">{embed ? <iframe title="Video de recorrido" src={embed} allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin"/> : <video controls playsInline preload="none" src={url} onError={()=>setFailed(true)}/>}<a href={url} target="_blank" rel="noopener noreferrer">{failed ? 'No se pudo reproducir aquí. Abrir video' : 'Abrir video en otra pestaña'}</a></div>;
}
function CatalogDetailDialog({item,section,onClose}) {
  const dialog=useRef(null),[photo,setPhoto]=useState(0),[failed,setFailed]=useState(false);
  const title=section==='photos'?(item.assetType==='cars'?'Fotos del vehículo':'Fotos del alojamiento'):section==='video'?'Video recorrido':'Equipamiento';
  const count=item.photos.length;
  const move=step=>{setFailed(false);setPhoto(index=>(index+step+count)%count);};
  useEffect(()=>{
    const modal=dialog.current;modal?.showModal?.();
    const oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
    return ()=>{document.body.style.overflow=oldOverflow;if(modal?.open)modal.close();};
  },[]);
  return <dialog ref={dialog} className={`ac-detail-dialog ac-detail-${section}`} aria-label={`${title} · ${item.name}`} onCancel={event=>{event.preventDefault();onClose();}} onKeyDown={event=>{if(section==='photos'&&count>1){if(event.key==='ArrowRight'){event.preventDefault();move(1);}if(event.key==='ArrowLeft'){event.preventDefault();move(-1);}}}}>
    <header className="ac-detail-header"><div><span>{item.name}</span><h2>{title}</h2></div><button type="button" className="ac-close-detail" onClick={onClose} autoFocus>✕ Cerrar</button></header>
    <div className="ac-detail-content">
      {section==='photos'&&count>0&&<><div className="ac-photo-stage">{failed?<p>No pudimos cargar esta foto.</p>:<img key={item.photos[photo]} src={item.photos[photo]} alt={`${item.name} · foto ${photo+1} de ${count}`} onError={()=>setFailed(true)}/>}</div><div className="ac-photo-controls"><button type="button" className="ac-button" disabled={count<2} onClick={()=>move(-1)} aria-label="Foto anterior">← Anterior</button><span aria-live="polite">{photo+1} / {count}</span><button type="button" className="ac-button" disabled={count<2} onClick={()=>move(1)} aria-label="Foto siguiente">Siguiente →</button></div><p className="ac-detail-hint">Usa las flechas para recorrer los espacios.</p></>}
      {section==='video'&&item.videoUrl&&<CatalogVideo url={item.videoUrl}/>}
      {section==='equipment'&&<>{item.equipment?<ul className="ac-equipment">{item.equipment.split('\n').filter(Boolean).map((line,index)=><li key={index}><span aria-hidden="true">✓</span>{line}</li>)}</ul>:<p>Consulta con Alohandote el equipamiento de esta opción.</p>}<div className="ac-detail-extras">{item.assetType==='cars'?<><span>⚙️ {item.transmission||'Transmisión por confirmar'}</span><span>⛽ {item.fuelType||'Combustible por confirmar'}</span><span>👥 {item.capacity} pasajeros</span></>:<><span>🏊 Piscina: {item.pool?'Sí':'No'}</span><span>🅿️ Estacionamiento: {item.parking?'Sí':'No'}</span><span>👥 Hasta {item.capacity} personas</span></>}</div></>}
    </div>
  </dialog>;
}
function CatalogStayCard({item,dates,currency,phone,onDetail}) {
  const [failedPhoto,setFailedPhoto]=useState(false);
  const message=`Hola, me interesa ${item.name} del ${catalogDate(dates.startDate)} al ${catalogDate(dates.endDate)} para ${dates.people} huésped(es). Precio final de la propuesta: ${catalogMoney(item.finalPrice,currency)}.`;
  const contact=phone?`https://wa.me/${phone}?text=${encodeURIComponent(message)}`:'';
  return <article className="ac-stay">
    {item.photos[0]&&!failedPhoto?<button type="button" className="ac-cover-button" onClick={()=>onDetail('photos')} aria-label={`Ver fotos de ${item.name}`}><img className="ac-cover" src={item.coverUrl || item.photos[0]} alt={item.name} loading="lazy" decoding="async" onError={()=>setFailedPhoto(true)}/><span className="ac-photo-badge">▧ {item.photos.length} foto{item.photos.length===1?'':'s'}</span></button>:<div className="ac-cover ac-cover-empty">🏡<span>{failedPhoto?'Foto no disponible':'Fotos por confirmar'}</span></div>}
    <div className="ac-stay-body"><h2>{item.name}</h2><div className="ac-location-row"><p className="ac-location">{item.location||'Ubicación por confirmar'}</p>{item.mapsUrl?<a className="ac-map-link" href={item.mapsUrl} target="_blank" rel="noopener noreferrer" aria-label={`Ver ubicación de ${item.name} en Google Maps`}>📍 Ver ubicación <span aria-hidden="true">↗</span></a>:<span className="ac-map-missing">📍 Ubicación por confirmar</span>}</div>
    <div className="ac-features"><span>👥 {item.capacity} personas máx.</span><span>🏊 {item.pool?'Con piscina':'Sin piscina'}</span><span>🅿️ {item.parking?'Con estacionamiento':'Sin estacionamiento'}</span></div>
    <div className="ac-price-line"><div><span>Precio final de la estadía</span><strong>{catalogMoney(item.finalPrice,currency)}</strong></div><span className="ac-night-count">{dates.nights} noche{dates.nights===1?'':'s'}</span></div>
    <div className="ac-times"><div><span>🕑 Entrada</span><strong>{catalogTime(item.checkIn)||'Por confirmar'}</strong></div><div><span>🕛 Salida</span><strong>{catalogTime(item.checkOut)||'Por confirmar'}</strong></div></div>
    <nav className="ac-card-actions" aria-label={`Explorar ${item.name}`}>
      {item.photos.length>0&&<button type="button" onClick={()=>onDetail('photos')}><span aria-hidden="true">▧</span> Ver fotos</button>}
      {item.videoUrl&&<button type="button" onClick={()=>onDetail('video')}><span aria-hidden="true">▷</span> Ver video recorrido</button>}
      <button type="button" onClick={()=>onDetail('equipment')}><span aria-hidden="true">☷</span> Equipamiento</button>
    </nav>
    {contact&&<a className="ac-button ac-primary" href={contact} target="_blank" rel="noopener noreferrer">Me interesa <span aria-hidden="true">↗</span></a>}
    </div>
  </article>;
}
function CatalogCarCard({item,dates,currency,phone,onDetail,quotePending=false,travelDestination=''}) {
 const [failed,setFailed]=useState(false);
 const message=quotePending?`Hola, me interesa ${item.name} para viajar a ${travelDestination}, del ${catalogDate(dates.startDate)} ${dates.deliveryTime||''} al ${catalogDate(dates.endDate)} ${dates.returnTime||''}, ${dates.days} día(s). Solicito cotización de viaje.`:`Hola, me interesa ${item.name} del ${catalogDate(dates.startDate)} ${dates.deliveryTime||''} al ${catalogDate(dates.endDate)} ${dates.returnTime||''}, ${dates.days} día(s). Precio final de la propuesta: ${catalogMoney(item.finalPrice,currency)}.`;
 return <article className="ac-stay ac-car">
  {item.photos[0]&&!failed?<button className="ac-cover-button" type="button" onClick={()=>onDetail('photos')} aria-label={`Ver fotos de ${item.name}`}><img className="ac-cover" src={item.photos[0]} alt={item.name} loading="lazy" decoding="async" onError={()=>setFailed(true)}/><span className="ac-photo-badge">▧ {item.photos.length} foto{item.photos.length===1?'':'s'}</span></button>:<div className="ac-cover ac-cover-empty">🚘<span>Fotos por confirmar</span></div>}
  <div className="ac-stay-body"><h2>{item.name}</h2><p className="ac-location">{[item.brand,item.model,item.year,item.color].filter(Boolean).join(' · ')}</p><div className="ac-features"><span>⚙️ {item.transmission||'Transmisión por confirmar'}</span><span>👥 {item.capacity} pasajeros</span><span>⛽ {item.fuelType||'Por confirmar'}</span></div>
  <div className="ac-price-line"><div><span>{quotePending?'Tarifa especial del viaje':'Precio final del alquiler'}</span><strong>{quotePending?'Por cotizar':catalogMoney(item.finalPrice,currency)}</strong></div><span className="ac-night-count">{dates.days} día{dates.days===1?'':'s'}</span></div>
  <div className="ac-times"><div><span>Entrega</span><strong>{catalogDate(dates.startDate)} {dates.deliveryTime||''}</strong></div><div><span>Devolución</span><strong>{catalogDate(dates.endDate)} {dates.returnTime||''}</strong></div></div>
  {(item.location||item.mapsUrl)&&<div className="ac-location-row"><p className="ac-location">{item.location||'Punto de entrega'}</p>{item.mapsUrl&&<a className="ac-map-link" href={item.mapsUrl} target="_blank" rel="noopener noreferrer" aria-label={`Ver punto de entrega de ${item.name} en Google Maps`}>📍 Punto de entrega ↗</a>}</div>}
  <nav className="ac-card-actions" aria-label={`Explorar ${item.name}`}>{item.photos.length>0&&<button type="button" onClick={()=>onDetail('photos')}><span aria-hidden="true">▧</span> Ver fotos</button>}{item.videoUrl&&<button type="button" onClick={()=>onDetail('video')}><span aria-hidden="true">▷</span> Ver video recorrido</button>}<button type="button" onClick={()=>onDetail('equipment')}><span aria-hidden="true">☷</span> Equipamiento</button></nav>
  {phone&&<a className="ac-button ac-primary" href={`https://wa.me/${phone}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">{quotePending?'Solicitar cotización para este viaje ↗':'Me interesa este vehículo ↗'}</a>}</div>
 </article>;
}
export function CatalogPage({catalog,preview=false}) {
  // bot188-expiry: expiration is enforced in the open page as well as on initial load.
  const [clock,setClock]=useState(()=>Date.now());
  useEffect(()=>{if(!catalog.expiresAt)return;const timer=setInterval(()=>setClock(Date.now()),15000);return ()=>clearInterval(timer);},[catalog.expiresAt]);
  const expired=catalog.expiresAt&&clock>=Date.parse(catalog.expiresAt);
  const [detail,setDetail]=useState(null);
  const cars=catalog.assetType==='cars',travel=cars&&catalog.quotePending===true;
  const duration=cars?catalog.dates.days:catalog.dates.nights;
  const selected=detail?catalog.items.find(item=>item.id===detail.id):null;
  if(expired)return <div className="ac-public ac-message"><h1>Esta propuesta venció</h1><p>Contacta a Alohandote para actualizar precios y disponibilidad.</p><a className="ac-button" href={`https://wa.me/${catalog.contactPhone}?text=${encodeURIComponent(cars?'Hola, necesito actualizar mi propuesta de vehículo.':'Hola, necesito actualizar mi propuesta de alojamiento.')}`}>Consultar nuevamente</a></div>;
  return <div className="ac-public"><style>{'body{margin:0}'}</style><header className="ac-public-header"><a className="ac-brand" href="#catalogo">Alohandote<span>{cars?'Renta Car':'Alojamientos'}</span></a>{preview&&<span className="ac-preview-tag">Vista previa</span>}</header>
    <main id="catalogo" className="ac-public-main"><section className="ac-intro"><h1>{travel?'Vehículos para tu viaje':'Opciones disponibles'}</h1>{travel&&<p>Destino: {catalog.travelDestination}. La tarifa del recorrido se confirma con nuestro equipo.</p>}<div className="ac-date-summary"><span>{catalogDate(catalog.dates.startDate)} → {catalogDate(catalog.dates.endDate)}</span><span>{duration} {cars?'día':'noche'}{duration===1?'':'s'}{!(cars&&catalog.botTiming)&&<> · {catalog.dates.people} {cars?'pasajero':'huésped'}{catalog.dates.people===1?'':cars?'s':'es'}</>}</span></div></section>{/* bot189-car-timing */}<div className="ac-options-heading"><h2>{catalog.items.length} {cars?'vehículo':'alojamiento'}{catalog.items.length===1?'':'s'} para elegir</h2></div>
    <div className="ac-public-grid">{catalog.items.map(item=>cars?<CatalogCarCard key={item.id} item={item} dates={{...catalog.dates,...catalog.botTiming}} currency={catalog.currency} phone={catalog.contactPhone} quotePending={travel} travelDestination={catalog.travelDestination} onDetail={section=>setDetail({id:item.id,section})}/>:<CatalogStayCard key={item.id} item={item} dates={catalog.dates} currency={catalog.currency} phone={catalog.contactPhone} onDetail={section=>setDetail({id:item.id,section})}/>)}</div><footer className="ac-public-footer">Alohandote · {cars?'Tu alquiler, más sencillo.':'Tu estadía, más sencilla.'}</footer></main>
    {selected&&<CatalogDetailDialog key={`${selected.id}-${detail.section}`} item={selected} section={detail.section} onClose={()=>setDetail(null)}/>}
  </div>;
}
export function AvailabilityCatalogPublic({token}) {
  const [state,setState] = useState({status:'loading'}),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let live=true; setState({status:'loading'});
    if (!/^[a-f0-9]{36}$/.test(token || '')) {setState({status:'invalid'});return;}
    if (!isFirebaseReady || !db) {setState({status:'error'});return;}
    getDoc(doc(db,CATALOG_COLLECTION,token)).then(snapshot=>{
      if(!live)return;
      if(!snapshot.exists() || snapshot.data().published!==true) return setState({status:'invalid'});
      const data=snapshot.data();
      if(![1,2].includes(data.schemaVersion) || (data.schemaVersion===2&&data.assetType!=='cars') || !Array.isArray(data.items) || data.items.length<1 || data.items.length>CATALOG_LIMIT) throw new Error('Catálogo no válido');
      const cars=data.assetType==='cars',travel=cars&&data.quotePending===true;
      if(travel&&data.items.some(item=>item.quotePending!==true||item.finalPrice!==null))throw new Error('Catálogo de viaje no válido');
      const items=data.items.map(item=>cars?carCatalogItem({...item,passengerCapacity:item.capacity,equipmentExtra:item.equipment,tourVideoUrl:item.videoUrl},item.finalPrice,Array.isArray(item.photos)?item.photos:[],{quotePending:travel}):catalogItem({...item,catalogDetails:item},item.finalPrice,Array.isArray(item.photos)?item.photos:[]));
      const catalog=catalogSnapshot({query:data.dates,currency:data.currency,contactPhone:data.contactPhone,items,assetType:cars?'cars':'lodging',quotePending:travel,travelDestination:data.travelDestination});
      setState({status:'ready',catalog:{...catalog,botTiming:cars&&/^([01]\d|2[0-3]):[0-5]\d$/.test(data.botTiming?.deliveryTime||'')&&/^([01]\d|2[0-3]):[0-5]\d$/.test(data.botTiming?.returnTime||'')?{deliveryTime:data.botTiming.deliveryTime,returnTime:data.botTiming.returnTime}:null,createdAt:catalogText(data.createdAt,40),expiresAt:catalogText(data.expiresAt,40),requiresConfirmation:data.requiresConfirmation===true}});
    }).catch(()=>{if(live)setState({status:'error'});});
    return ()=>{live=false;};
  },[token,retry]);
  if(state.status==='ready')return <CatalogPage catalog={state.catalog}/>;
  return <div className="ac-public ac-message" role="status"><span className="ac-brand">Alohandote</span><h1>{state.status==='loading'?'Preparando tus opciones…':state.status==='invalid'?'Este enlace no está disponible':'No pudimos abrir el catálogo'}</h1><p>{state.status==='loading'?'Un momento, por favor.':'Comprueba tu conexión o solicita el enlace a Alohandote.'}</p>{state.status==='error' && <button className="ac-button" onClick={()=>setRetry(n=>n+1)}>Volver a intentar</button>}</div>;
}
function CatalogAssetEditor({asset,onSave,onClose,convertHeic,assetType}) {
  return <AccommodationEditor asset={asset} onSave={onSave} onClose={onClose} convertHeic={convertHeic} assetType={assetType}/>;
}
export function AvailabilityCatalogBuilder({assets,query,onSaveAsset,canEditDetails=true,initialContact=PHONE,convertHeic,assetType='lodging',contactPreferenceKey='local'}) {
  const cars=assetType==='cars';
  const [open,setOpen]=useState(false),[chosen,setChosen]=useState(()=>new Set(assets.slice(0,CATALOG_LIMIT).map(a=>String(a.id)))),[prices,setPrices]=useState({}),[overrides,setOverrides]=useState({}),[currency,setCurrency]=useState('USD'),[phone,setPhone]=useState(()=>readCatalogContact(contactStorage(),contactPreferenceKey,initialContact)),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[published,setPublished]=useState(null),[preview,setPreview]=useState(false),[editing,setEditing]=useState(null);
  const lock=useRef(false),current=useRef({assets,query}),photoCache=useRef(new Map()),alive=useRef(true);current.current={assets,query};
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const availableIds=assets.map(asset=>String(asset.id)).sort().join('|');
  useEffect(()=>{
    const eligible=new Set(current.current.assets.map(asset=>String(asset.id)));
    setChosen(old=>{const next=new Set([...old].filter(id=>eligible.has(id)));return next.size===old.size?old:next;});
    setPublished(null);
  },[availableIds]);
  const sharePanel=useRef(null);
  useEffect(()=>{if(published)sharePanel.current?.scrollIntoView?.({behavior:'smooth',block:'nearest'});},[published]);
  useEffect(()=>{setPhone(readCatalogContact(contactStorage(),contactPreferenceKey,initialContact));setPublished(null);},[contactPreferenceKey,initialContact]);
  function rememberPhone(){
    try{const value=saveCatalogContact(contactStorage(),contactPreferenceKey,phone);setPhone(value);setError('');setNotice('Número predeterminado guardado para tu usuario en este navegador.');}
    catch(cause){setError(cause.message);}
  }
  const enriched=assets.map(a=>overrides[a.id]?{...a,...overrides[a.id]}:a);
  const selected=enriched.filter(a=>chosen.has(String(a.id)));
  const invalid=()=>{setPublished(null);setNotice('');setError('');};
  const toggle=id=>{if(busy)return;invalid();setChosen(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else if(next.size<CATALOG_LIMIT)next.add(id);return next;});};
  function ensureAvailable(ids,dates){
    const latest=current.current;
    if(!alive.current)throw new Error('La consulta se cerró. Vuelve a generar el catálogo desde la disponibilidad actual.');
    if(latest.query.startDate!==dates.startDate || latest.query.endDate!==dates.endDate || Number(latest.query.people)!==Number(dates.people) || (cars&&(latest.query.deliveryTime!==dates.deliveryTime||latest.query.returnTime!==dates.returnTime)) || ids.some(id=>!latest.assets.some(a=>String(a.id)===id)))throw new Error('La disponibilidad cambió mientras preparabas el catálogo. Revisa la consulta y vuelve a generarlo.');
  }
  async function generate(){
    if(lock.current)return;setError('');setNotice('');
    if(!isFirebaseReady || !db)return setError('Conecta Firebase para generar un enlace que el cliente pueda abrir.');
    if(!selected.length)return setError('Selecciona al menos una opción.');
    const ids=selected.map(a=>String(a.id)),dates={...query};
    const selection=selected.map(asset=>({asset,price:prices[asset.id] ?? String(asset.totalPrice ?? 0)}));
    try{
      const drafts=selection.map(({asset,price})=>(cars?carCatalogItem:catalogItem)(asset,price,[]));
      catalogSnapshot({query:dates,currency,contactPhone:phone,items:drafts,assetType});
      if(!/^\d{8,15}$/.test(phone.replace(/\D/g,'')))throw new Error('Indica tu WhatsApp con código de país (ejemplo: 584146431415).');
      ensureAvailable(ids,dates);
      lock.current=true;setBusy('Preparando fotos…');
      const items=await prepareCatalogItems({
        selection,drafts,assetType,cache:photoCache.current,resolvePhoto:publicPhoto,
        resolveMaps:async asset=>{
          const guide=await getDoc(doc(db,'digitalGuides',`${cars?'cars':'lodging'}-${encodeURIComponent(String(asset.id))}`));
          return guide.exists()?guide.data().mapsUrl:'';
        },
        onProgress:(done,total)=>{if(alive.current)setBusy(done<total?`Preparando fotos ${done}/${total}…`:'Verificando datos…');}
      });
      ensureAvailable(ids,dates);
      const snapshot=catalogSnapshot({query:dates,currency,contactPhone:phone,items,assetType}),token=catalogToken();
      if(cars&&/^([01]\d|2[0-3]):[0-5]\d$/.test(dates.deliveryTime||'')&&/^([01]\d|2[0-3]):[0-5]\d$/.test(dates.returnTime||''))snapshot.botTiming={deliveryTime:dates.deliveryTime,returnTime:dates.returnTime};
      if(new TextEncoder().encode(JSON.stringify(snapshot)).length>800000)throw new Error('El catálogo supera el tamaño permitido. Selecciona menos alojamientos.');
      setBusy('Generando enlace…');
      await setDoc(doc(db,CATALOG_COLLECTION,token),snapshot);
      setPublished({url:catalogLink(token),catalog:snapshot});
      setNotice('Catálogo listo. Copia el enlace o compártelo por WhatsApp.' + (items.some(item=>!item.mapsUrl) ? ' Hay opciones sin Google Maps: añade su enlace en Detalles / video y genera otro catálogo.' : ''));
    }catch(cause){setError(explainError(cause));}finally{lock.current=false;setBusy('');}
  }
  async function copy(){try{await navigator.clipboard.writeText(published.url);setNotice('Enlace copiado.');}catch{setNotice('Selecciona y copia el enlace del campo.');}}
  async function saveDetails(patch){
    await onSaveAsset(editing.id,patch);
    setOverrides(old=>({...old,[editing.id]:patch}));invalid();
  }
  const shareText=published ? catalogShareMessage(published.catalog,published.url) : '';
  return <section className="ac-builder" aria-label={cars?'Catálogo de vehículos disponibles':'Catálogo de alojamientos disponibles'}><div className="ac-builder-heading"><div><span className="ac-eyebrow">PARA COMPARTIR CON TU CLIENTE</span><h3>{cars?'Un enlace, tus mejores vehículos':'Un enlace, tus mejores opciones'}</h3><p>Selecciona {cars?'vehículos':'alojamientos'} y ajusta el precio final de esta propuesta.</p></div><button type="button" className="ac-button ac-primary" onClick={()=>setOpen(!open)} aria-expanded={open}>{open?'Cerrar catálogo':cars?'Crear catálogo de vehículos':'Crear catálogo para WhatsApp'}</button></div>
    {open && <div className="ac-builder-content"><p className="ac-quiet">{catalogDate(query.startDate)} {cars?query.deliveryTime:''} → {catalogDate(query.endDate)} {cars?query.returnTime:''} · {cars?query.rentalDays:query.nights} {cars?'día(s)':'noche(s)'} · {query.people} {cars?'pasajero(s)':'huésped(es)'}. Los precios editados aquí no cambian las tarifas del activo.</p>
      <fieldset disabled={Boolean(busy)}><div className="ac-toolbar"><label>Moneda de los precios<select value={currency} onChange={e=>{setCurrency(e.target.value);setPrices(Object.fromEntries(assets.map(asset=>[asset.id,''])));invalid();}}><option value="USD">USD</option><option value="EUR">EUR (€)</option><option value="VES">Bolívares (Bs)</option></select><small>Al cambiarla se limpian los montos para que ingreses el precio en la nueva moneda.</small></label><div className="ac-contact-settings"><label>WhatsApp de contacto<input type="tel" inputMode="tel" autoComplete="tel" maxLength={20} value={phone} onChange={e=>{setPhone(e.target.value);invalid();}}/></label><button type="button" className="ac-button" onClick={rememberPhone}>Guardar como predeterminado</button><small>Con código de país. Puedes cambiarlo para cada propuesta; al guardarlo se recuerda para tu usuario en este navegador.</small></div></div>
      <div className="ac-selection-tools"><strong>{selected.length} {cars?'vehículo(s) seleccionado(s)':'alojamiento(s) seleccionado(s)'} · máximo {CATALOG_LIMIT}</strong><button type="button" onClick={()=>{setChosen(new Set(assets.slice(0,CATALOG_LIMIT).map(a=>String(a.id))));invalid();}}>Seleccionar {assets.length>CATALOG_LIMIT?`primeros ${CATALOG_LIMIT}`:'todos'}</button><button type="button" onClick={()=>{setChosen(new Set());invalid();}}>Quitar todos</button></div>
      <div className="ac-builder-list">{enriched.map(asset=>{
        const checked=chosen.has(String(asset.id)),profile=cars?carCatalogItem(asset,0,[]):catalogProfile(asset),photo=asset.photos?.[0]?.thumbnailUrl || catalogPhotoSources(asset)[0];
        return <div className={`ac-builder-row ${checked?'is-selected':''}`} key={asset.id}><label className="ac-pick"><input type="checkbox" checked={checked} disabled={!checked && selected.length>=CATALOG_LIMIT} onChange={()=>toggle(String(asset.id))} aria-label={`Incluir ${asset.name}`}/>{photo && <img src={photo} alt="" loading="lazy"/>}<span><strong>{asset.name}</strong><small>{profile.location || 'Ubicación por confirmar'} · Hasta {profile.capacity} personas</small>{!photo && <small>Sin fotos cargadas</small>}{profile.videoUrl && <small>▶ Video disponible</small>}</span></label><label className="ac-price-input">Precio final ({currency==='VES'?'Bs':currency})<input type="text" inputMode="decimal" disabled={!checked} value={prices[asset.id] ?? String(asset.totalPrice ?? 0)} onChange={e=>{setPrices(old=>({...old,[asset.id]:e.target.value}));invalid();}} aria-label={`Precio final de ${asset.name}`}/></label>{canEditDetails && <button type="button" className="ac-button" onClick={()=>setEditing(asset)}>Detalles / video</button>}</div>;
      })}</div>{assets.length===0 && <p>No hay opciones disponibles para estas fechas y capacidad.</p>}
      </fieldset>
      {error && <p className="ac-error" role="alert">{error}</p>}{notice && <p className="ac-success" role="status">{notice}</p>}
      <div className="ac-builder-actions"><button type="button" className="ac-button ac-primary" disabled={Boolean(busy) || !selected.length} onClick={generate}>{busy || (published?'Generar otro enlace':'Generar enlace')}</button></div>
      {published && <div className="ac-share" ref={sharePanel}><label>Enlace listo para compartir<input readOnly value={published.url} onFocus={e=>e.target.select()} aria-label="Enlace del catálogo"/></label><div className="ac-share-buttons"><button className="ac-button" type="button" onClick={copy}>Copiar enlace</button><button className="ac-button" type="button" onClick={()=>setPreview(true)}>Vista previa</button><a className="ac-button ac-primary" href={catalogShareWhatsAppUrl(shareText)} target="_blank" rel="noopener noreferrer">Compartir por WhatsApp</a></div><small>Este enlace conserva estas opciones y precios. Si cambias la selección, genera y comparte un nuevo enlace.</small></div>}
    </div>}
    {editing && <CatalogAssetEditor key={editing.id} asset={editing} onSave={saveDetails} onClose={()=>setEditing(null)} convertHeic={convertHeic} assetType={assetType}/>}
    {preview && published && <CatalogPreview catalog={published.catalog} onClose={()=>setPreview(false)}/>}
  </section>;
}
function CatalogPreview({catalog,onClose}) {
  const dialog=useRef(null);useEffect(()=>{dialog.current?.showModal?.();},[]);
  return <dialog ref={dialog} className="ac-preview-dialog" onCancel={e=>{e.preventDefault();onClose();}}><div className="ac-preview-bar"><strong>Vista previa del cliente</strong><button type="button" className="ac-button" onClick={onClose}>Cerrar</button></div><CatalogPage catalog={catalog} preview/></dialog>;
}
