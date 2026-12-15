import {useEffect,useRef,useState} from 'react';
export function MobileOperationsLayout({mode}){
 const [open,setOpen]=useState(false),ref=useRef(null),button=useRef(null);
 useEffect(()=>{
  // Una página sin viewport se reduce a unos 980px en muchos navegadores móviles.
  let meta=document.querySelector('meta[name="viewport"]');
  const created=!meta;if(!meta){meta=document.createElement('meta');meta.name='viewport';document.head.appendChild(meta);}
  const previous=meta.getAttribute('content');
  const unsuitable=!previous||!/(?:^|,)\s*width\s*=\s*device-width(?:\s*,|$)/i.test(previous);
  if(unsuitable)meta.setAttribute('content','width=device-width, initial-scale=1, viewport-fit=cover');
  return()=>{if(created)meta.remove();else if(unsuitable){if(previous===null)meta.removeAttribute('content');else meta.setAttribute('content',previous);}};
 },[]);
 useEffect(()=>{
  const shell=ref.current?.closest('.app-shell');if(!shell)return;
  const previous=shell.style.getPropertyValue('--crm-viewport-height');
  const update=()=>shell.style.setProperty('--crm-viewport-height',(window.visualViewport?.height||window.innerHeight)+'px');
  update();window.visualViewport?.addEventListener('resize',update);window.addEventListener('resize',update);
  return()=>{window.visualViewport?.removeEventListener('resize',update);window.removeEventListener('resize',update);if(previous)shell.style.setProperty('--crm-viewport-height',previous);else shell.style.removeProperty('--crm-viewport-height');};
 },[]);
 useEffect(()=>{setOpen(false);},[mode]);
 useEffect(()=>{
  const shell=ref.current?.closest('.app-shell');shell?.classList.toggle('mobile-menu-open',open);
  return()=>shell?.classList.remove('mobile-menu-open');
 },[open]);
 useEffect(()=>{
  const close=event=>{if(event.key==='Escape'&&open){setOpen(false);button.current?.focus();}};
  document.addEventListener('keydown',close);return()=>document.removeEventListener('keydown',close);
 },[open]);
 return <><style>{mobileCss}</style><header className="mobile-crm-header" ref={ref}><div><strong>Alohandote</strong><span>Operaciones y atención</span></div><button ref={button} type="button" aria-controls="crm-sidebar" aria-expanded={open} onClick={()=>setOpen(value=>!value)}>{open?'✕ Cerrar menú':'☰ Menú'}</button></header></>;
}
const mobileCss=`
.mobile-crm-header{display:none}
@media screen and (max-width:900px){
 html,body,#root{min-width:0!important;width:100%;max-width:100%}
 html{scroll-padding-top:76px}
 .app-shell{display:flex!important;flex-direction:column!important;grid-template-columns:minmax(0,1fr)!important;min-width:0!important;width:100%!important;padding:0!important;gap:0!important}
 .app-shell>*{min-width:0;max-width:100%}
 .mobile-crm-header{display:flex;order:-5;position:sticky;top:0;z-index:120;align-items:center;justify-content:space-between;gap:12px;background:#fff;padding:10px 14px;padding-top:max(10px,env(safe-area-inset-top));border-bottom:1px solid #e5e2dd}
 .mobile-crm-header>div{display:grid;gap:2px}.mobile-crm-header strong{font-size:17px;color:#262b26}.mobile-crm-header span{font-size:11px;color:#6c756d}
 .mobile-crm-header button{min-height:44px;border:1px solid #dedfd7;border-radius:10px;background:#f7f7f2;font:inherit;font-size:14px;padding:9px 13px;color:#293c2c}
 .app-shell>.sidebar{display:none!important;order:-4;width:100%!important;position:static!important;max-height:65vh;max-height:65svh;overflow:auto;padding:16px!important;border-right:0;border-bottom:1px solid #dedfd7;overscroll-behavior:contain}
 .app-shell.mobile-menu-open>.sidebar{display:block!important}
 .app-shell>.sidebar .brand-logo,.app-shell>.sidebar>div:has(>h1){display:none}
 .app-shell>.corporate-module-nav{order:-3;position:static!important;display:flex!important;flex-wrap:nowrap!important;width:100%;overflow-x:auto!important;gap:8px!important;padding:10px 12px!important;margin:0!important;border-radius:0!important;scrollbar-width:thin;scroll-snap-type:x proximity}
 .app-shell>.corporate-module-nav .nav-group{display:flex;flex:0 0 auto;flex-wrap:nowrap;gap:8px}.corporate-module-nav .nav-group-label{display:none!important}
 .app-shell>.corporate-module-nav button{flex:0 0 auto;min-height:44px;font-size:13px!important;padding:10px 14px!important;white-space:nowrap;scroll-snap-align:start}
 .app-shell>.mobile-top-switch{order:-2;display:flex!important;overflow-x:auto;flex-wrap:nowrap;gap:8px;margin:0!important;padding:8px 12px!important;width:100%}
 .app-shell>.mobile-top-switch button{min-height:42px;flex:0 0 auto;font-size:13px;white-space:nowrap}
 .module-ops-panel,.logistics-workspace{width:100%!important;padding:14px 12px!important;margin:0!important;border-radius:0!important}
 .module-ops-panel .topbar{display:flex!important;flex-direction:column;align-items:stretch;gap:10px}
 .module-ops-panel h2{font-size:23px!important;line-height:1.2}
 .module-ops-panel .vehicle-subtitle{font-size:13px!important;line-height:1.5}
 .module-ops-panel .topbar-actions{display:flex;flex-wrap:wrap;gap:8px}.module-ops-panel .topbar-actions button{min-height:44px;flex:1 1 140px;font-size:12px}
 .module-ops-grid{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:18px!important}
 .module-ops-grid>.history-list{min-width:0!important;padding:14px!important;border-radius:16px!important}
 .module-ops-grid h3{font-size:16px!important;line-height:1.4;margin-bottom:14px}
 .module-ops-grid .history-row.reception-row{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:12px!important;padding:16px 0!important;min-width:0}
 .module-ops-grid .reception-row>div{width:100%;min-width:0}
 .module-ops-grid .reception-row strong{display:block;font-size:16px!important;line-height:1.4;overflow-wrap:anywhere}
 .module-ops-grid .reception-row span,.module-ops-grid .reception-row small{display:block;font-size:13px!important;line-height:1.6;overflow-wrap:anywhere}
 .module-ops-grid .reception-row button{width:100%;min-height:46px;font-size:14px!important;margin:0!important;padding:11px 14px!important}
 .module-ops-grid .lc-quick{display:flex;align-items:center;justify-content:center;min-height:46px;padding:11px 14px;margin:6px 0 8px;border-radius:10px;background:#e8f3e9;color:#215a36;font-size:14px;text-decoration:none;overflow-wrap:anywhere}
 .modal-backdrop{z-index:1000!important;padding:8px!important;padding-bottom:max(8px,env(safe-area-inset-bottom))!important;align-items:center!important}
 .modal-backdrop>.modal{width:100%!important;max-width:640px!important;min-width:0!important;max-height:calc(100vh - 16px)!important;max-height:calc(var(--crm-viewport-height,100dvh) - 16px)!important;overflow-y:auto!important;overscroll-behavior:contain;border-radius:16px!important;padding:16px!important}
 .modal-backdrop .modal-header{position:sticky;top:-16px;background:#fff;z-index:5;margin:-16px -16px 14px;padding:16px;border-bottom:1px solid #ece9e4}
 .modal-backdrop .modal-header h3{font-size:20px!important;line-height:1.25}
 .modal-backdrop .modal-header button{min-width:44px;min-height:44px;flex-shrink:0}
 .modal-backdrop input:not([type=checkbox]):not([type=radio]),.modal-backdrop select,.modal-backdrop textarea{font-size:16px!important;min-height:46px;max-width:100%;min-width:0}
 .modal-backdrop label{font-size:13px;line-height:1.5}
 .modal-backdrop .form-grid{grid-template-columns:minmax(0,1fr)!important}
 .modal-backdrop .bottom-actions{position:sticky;bottom:-16px;z-index:4;background:#fff;padding:12px 0 max(12px,env(safe-area-inset-bottom));display:flex!important;flex-wrap:wrap!important;gap:8px;border-top:1px solid #ece9e4}
 .modal-backdrop .bottom-actions button{min-height:46px;flex:1 1 145px;justify-content:center;font-size:14px!important}
 .lc-card{padding:14px!important}.lc-whatsapp{width:100%;min-height:48px}.lc-fields .lc-save{width:100%;min-height:44px}
 .lc-heading{align-items:flex-start;flex-wrap:wrap}.lc-heading button{min-height:40px;padding:7px 0!important}
}
@media(prefers-reduced-motion:reduce){.app-shell *{scroll-behavior:auto!important}}
`;
