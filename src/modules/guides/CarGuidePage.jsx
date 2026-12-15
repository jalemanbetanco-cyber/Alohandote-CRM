import React, { useEffect, useId, useRef, useState } from "react";
import { CAR_GUIDE_CONDITIONS } from "./carGuideConditions.mjs";
import { CarGuidePolicy } from "./CarGuidePolicy.jsx";
import { CAR_GUIDE_CONTACTS, CAR_GUIDE_COVER_SECTION, CAR_GUIDE_TOW_MESSAGE, carGuideWhatsApp, carGuideBluetoothName, carGuideCoverPhoto, isCarGuidePolicyPdfUrl } from "./carGuide.mjs";

const carStyles = `
.dg-car{padding-bottom:calc(110px + env(safe-area-inset-bottom, 0px))}
.dg-car .dg-car-footer{display:grid;grid-template-columns:1fr 1fr;gap:8px;max-width:728px;margin:auto}
.dg-car .dg-car-footer button{min-height:44px;padding:8px 6px;border:1px solid var(--dg-line);border-radius:10px;background:#fff;color:var(--dg-ink);font:inherit;cursor:pointer}
.dg-car .dg-car-footer button:last-child{font-weight:700;color:#236647}
.dg-car .dg-car-actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.dg-car .dg-car-actions .dg-button{min-height:44px}
.dg-car .dg-car-steps{padding-inline-start:24px;margin:12px 0}
.dg-car .dg-car-steps li+li{margin-top:8px}
.dg-car .dg-car-quick{padding:16px;margin:0 0 12px;border:1px solid var(--dg-line);border-radius:16px;background:#fff}
.dg-car .dg-car-quick h2{font-size:18px;margin:0 0 8px}
.dg-root.dg-car .dg-car-assistance-list{display:grid;gap:12px}
.dg-root.dg-car .dg-car-assistance-card{
  box-sizing:border-box;border:1px solid var(--dg-line);border-radius:16px;background:#fff;
  min-inline-size:0;margin:0;padding:0;overflow:hidden
}
.dg-root.dg-car .dg-car-assistance-card .dg-car-assistance-row{
  box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;
  gap:10px;min-block-size:74px;padding:12px 14px;margin:0;color:var(--dg-ink)
}
.dg-root.dg-car .dg-car-assistance-row .dg-car-assistance-title{
  display:flex;align-items:center;gap:8px;min-inline-size:0;margin:0;padding:0;
  font-size:16px;font-weight:700;line-height:1.3;overflow-wrap:anywhere
}
.dg-root.dg-car .dg-car-assistance-icon{flex:none;inline-size:1.25rem;text-align:center}
.dg-root.dg-car .dg-car-assistance-row .dg-button{
  box-sizing:border-box;min-block-size:44px;margin:0;padding:8px 12px;font-size:14px;font-weight:600;line-height:1.25
}
.dg-root.dg-car .dg-car-assistance-card .dg-car-assistance-body{
  border-top:1px solid var(--dg-line);padding:12px 14px 14px;font-size:15px;line-height:1.5
}
.dg-root.dg-car .dg-car-assistance-body>p:first-child{margin-top:0}
.dg-root.dg-car .dg-car-assistance-body>p:last-child{margin-bottom:0}
.dg-car .dg-car-hint{font-size:13px;color:#505852}
.dg-car .dg-stay-hero.dg-car-hero-no-photo{min-height:0}
.dg-car .dg-car-hero-no-photo .dg-stay-intro{position:static;min-height:0;padding:16px}
.dg-root.dg-car .dg-car-grid{
  display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:1fr;gap:12px
}
.dg-root.dg-car .dg-car-grid .dg-car-index-card{
  box-sizing:border-box;display:grid;grid-column:span 2;grid-template-rows:auto 1fr;align-content:start;
  align-items:start;justify-items:stretch;gap:6px;width:100%;min-width:0;padding:13px;text-align:left
}
.dg-root.dg-car .dg-car-grid .dg-car-index-card:last-child:nth-child(odd){grid-column:2 / span 2}
.dg-root.dg-car .dg-car-grid .dg-car-index-card .dg-car-index-title{
  display:grid;grid-template-columns:1.15rem minmax(0,1fr);align-items:start;gap:6px;min-block-size:2.6em;
  font-size:15px;line-height:1.3
}
.dg-root.dg-car .dg-car-grid .dg-car-index-card .dg-car-index-title strong{
  display:block;margin:0;font:inherit;font-weight:700;overflow-wrap:anywhere;hyphens:none
}
.dg-root.dg-car .dg-car-grid .dg-car-index-card .dg-car-index-icon{margin:0;font:inherit;text-align:center}
.dg-root.dg-car .dg-car-grid .dg-car-index-card small{
  display:block;min-width:0;margin:0;font-size:13px;line-height:1.4;overflow-wrap:anywhere
}
.dg-car .dg-stay-hero:has(.dg-stay-cover){grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center}
.dg-car .dg-stay-cover{width:100%;height:clamp(150px,45vw,280px);max-height:none;object-position:center}
.dg-car .dg-stay-intro h1,.dg-car .dg-stay-heading h1{font-size:clamp(24px,5.8vw,32px);line-height:1.18;overflow-wrap:anywhere}
.dg-car .dg-stay-home,.dg-car .dg-topic-card>summary,.dg-car .dg-car-menu .dg-button{min-height:44px;font-size:16px}
.dg-car .dg-car-quick,.dg-car .dg-topic-body{font-size:16px;line-height:1.55}
.dg-car .dg-button:focus-visible,.dg-car button:focus-visible,.dg-car summary:focus-visible{outline:2px solid #236647;outline-offset:2px}
.dg-car .dg-car-menu{box-sizing:border-box;width:min(calc(100% - 24px),480px);max-height:80vh;overflow:auto;position:fixed;inset:auto 0 12px;margin:auto;padding:18px;border:1px solid var(--dg-line);border-radius:18px;color:var(--dg-ink);background:#fff}
.dg-car .dg-car-menu::backdrop{background:#191b1a66}
.dg-car .dg-car-menu .dg-car-actions{display:grid}
.dg-car .dg-car-file{position:relative;cursor:pointer}
.dg-car .dg-car-file input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}
.dg-car .dg-car-file:focus-within{outline:2px solid #236647;outline-offset:2px}
@media(max-width:330px){
  .dg-root.dg-car .dg-car-grid{grid-template-columns:minmax(0,1fr);grid-auto-rows:1fr}
  .dg-root.dg-car .dg-car-grid .dg-car-index-card,.dg-root.dg-car .dg-car-grid .dg-car-index-card:last-child:nth-child(odd){grid-column:1}
  .dg-root.dg-car .dg-car-grid .dg-car-index-card .dg-car-index-title{min-block-size:0}
  .dg-root.dg-car .dg-car-assistance-card .dg-car-assistance-row{padding-inline:10px;gap:6px}
}
`;

const towLink = carGuideWhatsApp(CAR_GUIDE_CONTACTS.tow, CAR_GUIDE_TOW_MESSAGE);
const commercialLink = carGuideWhatsApp(CAR_GUIDE_CONTACTS.commercial);
const logisticsLink = carGuideWhatsApp(CAR_GUIDE_CONTACTS.logistics);

export function CarGuidePage({ content, css, Inline, Video }) {
  const [page, setPage] = useState("home");
  const [open, setOpen] = useState("");
  const [copyFeedback, setCopyFeedback] = useState("");
  const [menu, setMenu] = useState("");
  const [brokenPhoto, setBrokenPhoto] = useState("");
  const [downloadedPolicy, setDownloadedPolicy] = useState("");
  const menuRef = useRef(null);
  const menuHeading = useId();
  const heading = useRef(null);
  const navigation = useRef(false);
  const d = content.carGuide || {};
  const bluetoothName = carGuideBluetoothName(d.bluetoothName);
  const cover = carGuideCoverPhoto(content.media);
  const photo = cover?.url !== brokenPhoto ? cover : null;
  const extras = content.media.filter(item => !["arrival", "car-radio", "car-return", CAR_GUIDE_COVER_SECTION].includes(item.section));
  const title = content.title?.trim() || content.assetLabel;
  const hasPolicy = isCarGuidePolicyPdfUrl(d.policyUrl);
  const markPolicyDownloaded = () => setDownloadedPolicy(d.policyUrl);
  const trip = d.fuel || d.includedKm || d.toolsLocation || content.rules;
  const groups = [
    ["arrival", "Recibe tu vehículo", "Ubicación e indicaciones", "📍"],
    ["assistance", "Seguro y asistencia", "Grúa, póliza y qué hacer ante una falla", "🆘"],
    ["equipment", "Bluetooth y radio", "Conecta tu teléfono", "🎵"],
    ...(trip ? [["use", "Durante el alquiler", "Combustible, kilometraje y cuidados", "🚘"]] : []),
    ["departure", "Devuelve el vehículo", "Ubicación e indicaciones", "🔑"],
    ...(extras.length ? [["extra", "Más información", "Fotos, videos y servicios", "ℹ️"]] : []),
    ["conditions", "Términos & Condiciones", "Tarifas, requisitos y depósito", "📋"],
  ];
  const go = (group, topic = "") => {
    if (page !== group || open !== topic) navigation.current = true;
    setPage(group);
    setOpen(topic);
    setCopyFeedback("");
  };
  useEffect(() => {
    if (!navigation.current) return;
    navigation.current = false;
    heading.current?.focus({ preventScroll: true });
    if (page === "home") window.scrollTo(0, 0);
    else heading.current?.scrollIntoView?.({ block: "start" });
  }, [page, open]);
  useEffect(() => {
    const dialog = menuRef.current;
    if (menu && dialog && !dialog.open) dialog.showModal();
  }, [menu]);
  useEffect(() => {
    if (!copyFeedback) return;
    const timer = setTimeout(() => setCopyFeedback(""), 4000);
    return () => clearTimeout(timer);
  }, [copyFeedback]);
  const copyPin = async () => {
    try {
      await navigator.clipboard.writeText(d.bluetoothPin);
      setCopyFeedback("Clave Bluetooth copiada.");
    } catch {
      setCopyFeedback("Mantén pulsada la clave para copiarla.");
    }
  };
  const text = value => value ? <p className="dg-preline"><Inline text={value}/></p> : null;
  const external = (href, label, primary = true) => href ? <a className={primary ? "dg-button dg-primary" : "dg-button"} href={href} target="_blank" rel="noopener noreferrer">{label}</a> : null;
  const media = items => items.map((item, index) => item.kind === "video"
    ? <Video item={item} key={item.url + index}/>
    : <figure key={item.url + index}><a href={item.url} target="_blank" rel="noopener noreferrer"><img className="dg-tutorial-image" src={item.url} alt={item.caption || "Referencia del vehículo"} loading="lazy"/></a>{item.caption && <figcaption>{item.caption}</figcaption>}</figure>);
  const showPolicy = () => {
    menuRef.current?.close();
    go("assistance");
  };
  const topic = (id, icon, title, body, assistance = false) => (
    <details key={id} className={assistance ? "dg-topic-card dg-car-assistance-card" : "dg-topic-card"} open={open === id}>
      <summary className={assistance ? "dg-car-assistance-row" : undefined} aria-expanded={open === id}
        aria-controls={open === id ? "dg-car-" + id : undefined} onClick={event => { event.preventDefault(); setOpen(open === id ? "" : id); }}>
        <span className={assistance ? "dg-car-assistance-title" : undefined}>
          <span className={assistance ? "dg-car-assistance-icon" : "dg-nav-emoji"} aria-hidden="true">{icon}</span>{title}
        </span>
        <span className="dg-topic-chevron" aria-hidden="true">{open === id ? "−" : "+"}</span>
      </summary>
      {open === id && <div className={assistance ? "dg-topic-body dg-car-assistance-body" : "dg-topic-body"} id={"dg-car-" + id}>{body}</div>}
    </details>
  );
  return <div className="dg-root dg-public dg-stay dg-car"><style>{css}{carStyles}</style>
    <main className="dg-page">
      <header className="dg-stay-brand"><img src="/alohandote-logo.png" alt="Alohandote"/><div><strong>Alohandote</strong><span>Guía de Renta Car</span></div></header>
      {page === "home" ? <>
        <article className={photo ? "dg-stay-hero" : "dg-stay-hero dg-car-hero-no-photo"}>
          {photo && <img className="dg-stay-cover" src={photo.url} alt={photo.caption || title} loading="eager" onError={() => setBrokenPhoto(photo.url)}/>}
          <div className="dg-stay-intro">
            <h1 ref={heading} tabIndex={-1}>{title}</h1>
          </div>
        </article>
        <section className="dg-stay-index" aria-label="Contenido de la guía">
          <div className="dg-category-grid dg-car-grid">{groups.map(([id, label, hint, icon]) =>
            <button key={id} type="button" className="dg-category dg-car-index-card" data-group={id} onClick={() => go(id, id === "conditions" ? CAR_GUIDE_CONDITIONS[0].id : id === "equipment" ? "bluetooth" : "")}>
              <span className="dg-car-index-title"><span className="dg-car-index-icon" aria-hidden="true">{icon}</span><strong>{label}</strong></span>
              <small>{hint}</small>
            </button>)}</div>
        </section>
      </> : <>
        <nav className="dg-stay-nav" aria-label="Volver a la guía"><button type="button" className="dg-stay-home" onClick={() => go("home")}>← Atrás</button></nav>
        <section className="dg-stay-content" aria-labelledby="dg-car-heading">
          <div className="dg-stay-heading"><h1 id="dg-car-heading" ref={heading} tabIndex={-1}>{groups.find(([id]) => id === page)?.[1]}</h1></div>
          {page === "arrival" && <>
            <section className="dg-car-quick">
              <h2>Punto de entrega</h2>
              {text(content.address)}
              <div className="dg-car-actions">{external(content.mapsUrl,"📍 Abrir ubicación")}</div>
              {media(content.media.filter(item => item.section === "arrival"))}
            </section>
            {topic("instructions", "📋", "Antes de recibirlo", <>
              {text(content.welcome)}{text(content.arrival)}{text(content.requirements)}
              <ul className="dg-car-steps">
                <li>Graba el estado del vehículo y cualquier detalle estético.</li>
                <li>Revisa el nivel de combustible.</li>
                <li>Anota el kilometraje de entrega.</li>
              </ul>
            </>)}
          </>}
          {page === "assistance" && <div className="dg-car-assistance-list">
            <CarGuidePolicy key={d.policyUrl || "privada"} url={d.policyUrl} instructions={d.policyInstructions} downloadStarted={downloadedPolicy === d.policyUrl} onDownload={markPolicyDownloaded}/>
            {topic("tow", "🆘", "¿Qué hacer ante una falla?", <>
              <p><span aria-hidden="true">🚨</span> <strong>Falla mecánica fuera del horario de atención</strong></p>
              <p>Nuestro equipo atiende de <strong>7:00 a. m. a 9:00 p. m.</strong> Si el vehículo presenta una falla fuera de ese horario, sigue estos pasos.</p>
              <ol className="dg-car-steps">
                <li>Detente en un lugar seguro y enciende las luces de emergencia.</li>
                <li>Contacta directamente a la <strong>grúa autorizada</strong>.</li>
                <li>Envíale la póliza del seguro, tu ubicación, la placa del vehículo y una breve descripción de la falla.</li>
                <li>Coordina el traslado del vehículo y del conductor al destino que indiques.</li>
                <li>Avísanos por WhatsApp cuando hayas coordinado la asistencia. Te responderemos en cuanto podamos.</li>
              </ol>
            </>, true)}
          </div>}
          {page === "conditions" && CAR_GUIDE_CONDITIONS.map(({id, icon, title, items}) =>
            topic(id, icon, title, <ul className="dg-car-steps">
              {items.map(item => <li key={item}>{item}</li>)}
            </ul>)
          )}
          {page === "equipment" && <>
            {(bluetoothName || d.bluetoothPin) && <section className="dg-car-quick" aria-label="Datos de Bluetooth">
              <h2>Conexión Bluetooth</h2>
              {text(bluetoothName && "Dispositivo · " + bluetoothName)}
              {d.bluetoothPin && <div className="dg-wifi-panel"><div><span>Clave Bluetooth</span><strong className="dg-wifi-value">{d.bluetoothPin}</strong><button type="button" onClick={copyPin}>Copiar clave</button></div></div>}
            </section>}
            {topic("bluetooth", "🎵", "Pasos para conectar el teléfono", <>
              <ol className="dg-car-steps">
                <li>Con el vehículo estacionado, selecciona Bluetooth en el radio.</li>
                <li>Activa el Bluetooth de tu teléfono y selecciona {bluetoothName ? <strong>{bluetoothName}</strong> : "el equipo del vehículo"}.</li>
                <li>Si te pide la clave, {d.bluetoothPin ? "usa el código que aparece arriba." : "consúltala con Logística."}</li>
              </ol>
              {text(d.radioInstructions)}{media(content.media.filter(item => item.section === "car-radio"))}
            </>)}
          </>}
          {page === "use" && topic("care", "🚘", "Cuidados del vehículo", <>
            {text(d.fuel && "Combustible · " + d.fuel)}
            {text(d.includedKm && "Kilometraje incluido · " + d.includedKm)}
            {text(d.toolsLocation && "Repuesto y herramientas · " + d.toolsLocation)}
            {text(content.rules)}
          </>)}
          {page === "departure" && <section className="dg-car-quick">
            <h2>Punto de devolución</h2>
            {text(d.returnAddress)}
            {text(content.departure)}
            {!d.returnAddress && !d.returnMapsUrl && text("Confirma el punto de devolución con Logística.")}
            <div className="dg-car-actions">{external(d.returnMapsUrl,"📍 Abrir ubicación")}</div>
            {media(content.media.filter(item => item.section === "car-return"))}
          </section>}
          {page === "extra" && media(extras)}
        </section>
      </>}
    </main>
    {copyFeedback && <p className="dg-copy-feedback" role="status">{copyFeedback}</p>}
    <nav className="dg-stay-help" aria-label="Contactos de la guía"><div className="dg-car-footer">
      <button type="button" aria-haspopup="dialog" onClick={() => setMenu("help")}>¿Necesitas ayuda?</button>
      <button type="button" aria-haspopup="dialog" onClick={() => setMenu("whatsapp")}>WhatsApp</button>
    </div></nav>
    <dialog ref={menuRef} className="dg-car-menu" aria-labelledby={menuHeading} onClose={() => setMenu("")}>
      <h2 id={menuHeading}>{menu === "help" ? "¿Necesitas ayuda?" : "WhatsApp de Alohandote"}</h2>
      <div className="dg-car-actions">{menu === "help" ? <>
        {external(towLink,"Contactar grúa")}
        {d.towPhone && <a className="dg-button" href={"tel:+" + d.towPhone}>Llamar a la grúa</a>}
        {hasPolicy ? <a className="dg-button" href={d.policyUrl} target="_blank" rel="noopener noreferrer"
          download="Poliza-Alohandote.pdf" onClick={markPolicyDownloaded}>Descargar póliza</a>
          : <button type="button" className="dg-button" onClick={showPolicy}>Consultar póliza</button>}
      </> : <>
        {external(commercialLink,"Comercial · +58 424-8639102")}
        {external(logisticsLink,"Logística · +58 414-6431415",false)}
      </>}
      <button type="button" className="dg-button" onClick={() => menuRef.current?.close()}>Cerrar</button>
      </div>
    </dialog>
  </div>;
}
