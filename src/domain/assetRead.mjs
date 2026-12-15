// Solo para las listas de vehículos y alojamientos del CRM autenticado.
export const emptyAssets=Object.freeze([]);
export function listenAssets(subscribe, update, clock=globalThis) {
  let live=true, generation=0, failures=0, stop, slow, retry;
  const clear=()=>{clock.clearTimeout(slow);clock.clearTimeout(retry);};
  function connect(){
    const ticket=++generation;
    const active=()=>live&&ticket===generation;
    let confirmed=false;
    clear();
    update({phase:'loading'});
    function waiting(){
      clock.clearTimeout(slow);
      slow=clock.setTimeout(()=>{if(active())update({phase:'slow'});},6500);
    }
    waiting();
    function failed(error){
      if(!active())return;
      ++generation;
      clear();
      stop?.();stop=null;
      const code=String(error?.code||'unknown').replace(/^firestore\//,'');
      if(['unavailable','deadline-exceeded','aborted','internal'].includes(code)&&failures<3){
        failures++;
        update({phase:'retry',attempt:failures});
        retry=clock.setTimeout(()=>{if(live)connect();},1000*2**(failures-1));
      }else update({phase:'error',code});
    }
    try{
      const off=subscribe(snapshot=>{
        if(!active())return;
        if(snapshot.metadata?.fromCache){
          if(confirmed){confirmed=false;waiting();}
          return;
        }
        if(snapshot.metadata?.hasPendingWrites)return;
        clock.clearTimeout(slow);
        confirmed=true;
        failures=0;
        update({phase:'ready',snapshot});
      },failed);
      if(active())stop=off;else off?.();
    }catch(e){failed(e);}
  }
  connect();
  return ()=>{live=false;++generation;clear();stop?.();};
}

export function assetNotice(store,kind,empty){
  const stage=store.assetStage;
  if(stage?.phase==='slow')return ['Sincronizando '+kind+'…','La conexión está tardando. Puedes esperar o reintentar.',true];
  if(stage?.phase==='retry')return ['Reconectando…','Reintento '+stage.attempt+' de 3',false];
  if(store.loadError){
    const code=store.loadError.code||'unknown';
    const description={'permission-denied':'Acceso denegado. Revisa los permisos de tu cuenta.','unauthenticated':'Vuelve a iniciar sesión.','resource-exhausted':'Firebase informó un límite de recursos.','unavailable':'Comprueba tu conexión.'};
    return ['No se pudieron cargar los '+kind,(description[code]||'Reintenta la lectura.')+' ('+code+')',true];
  }
  if(store.loading)return ['Cargando '+kind+'…','Consultando el inventario.',false];
  return [empty,'',true];
}
export function mayStartIcal(vehicles,apartments,bookings){
  return !apartments.loading&&!apartments.loadError&&!bookings.loading&&!bookings.loadError&&
    (!vehicles.loading||vehicles.assetStage?.phase==='slow');
}
