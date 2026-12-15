import {OPERATIONS_WHATSAPP,OPERATIONS_PHONE_LABEL} from './guestEntry.mjs';
import './guideHome.css';
const paths={arrival:'M12 21s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12Z M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0',stay:'m3 10 9-7 9 7 M5 9v12h14V9 M9 21v-8h6v8',equipment:'M8 3v5 M16 3v5 M6 8h12v4a6 6 0 0 1-12 0V8 M12 18v4',rules:'M9 4H5v18h14V4h-4 M9 2h6v5H9Z M8 12h8 M8 16h8',inventory:'m3 7 9-4 9 4v13H3V7 m0 0 9 5 9-5 M12 12v8',departure:'M13 3H4v18h9 M10 12h11 m-4-4 4 4-4 4',extra:'M12 11v6 M12 7h.01 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0'};
function Icon({id}){return <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[id]||paths.extra}/></svg>;}
export function GuideHome({content,photo,groups,go,schedules,headingRef}){
 return <div className="dg-home-clean">
  <article className="dg-home-intro">
   {photo&&<img className="dg-home-photo" src={photo.url} alt={photo.caption||content.assetLabel||'Tu alojamiento'} loading="eager"/>}
   <div className="dg-home-title"><p className="dg-home-kicker">Tu estancia, paso a paso</p><h1 ref={headingRef} tabIndex={-1}>{content.title}</h1>{content.assetLabel&&!content.title.toLocaleLowerCase().includes(content.assetLabel.toLocaleLowerCase())&&<p className="dg-home-location">{content.assetLabel}</p>}</div>
   {!content.hiddenSections.includes('schedule')&&schedules}
  </article>
  <section className="dg-home-index" aria-labelledby="dg-home-index-title"><h2 id="dg-home-index-title">Tu guía</h2><p>Elige lo que necesitas consultar.</p><div className="dg-home-links">{groups.map(([id,label,hint])=><button type="button" className="dg-home-link" data-group={id} key={id} onClick={()=>go(id)}><span className="dg-home-symbol"><Icon id={id}/></span><span className="dg-home-link-copy"><strong>{label}</strong><small>{hint}</small></span><span className="dg-home-arrow" aria-hidden="true">›</span></button>)}</div></section>
  <details className="dg-home-support"><summary><span>Más ayuda</span><span className="dg-home-support-indicator" aria-hidden="true">+</span></summary><div><p>Si tu anfitrión no responde, nuestro equipo de operaciones puede ayudarte. También coordina tu salida y la limpieza.</p><a href={OPERATIONS_WHATSAPP} target="_blank" rel="noopener noreferrer">Contactar operaciones <span>{OPERATIONS_PHONE_LABEL}</span></a></div></details>
 </div>;
}
