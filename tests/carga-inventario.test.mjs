import test from 'node:test';
import assert from 'node:assert/strict';
import {listenAssets,assetNotice,mayStartIcal} from '../src/domain/assetRead.mjs';
function scenario(){
 let i=0;
 const queue=new Map(),events=[],connections=[];
 const clock={setTimeout(fn,ms){queue.set(++i,{fn,ms});return i},clearTimeout(k){queue.delete(k)}};
 const stop=listenAssets((next,fail)=>{const c={next,fail,closed:false};connections.push(c);return ()=>{c.closed=true}},event=>events.push(event),clock);
 return {queue,connections,events,stop,tick(){const [k,v]=[...queue][0];queue.delete(k);v.fn();return v.ms},last:()=>events.at(-1)};
}
test('espera al servidor aunque la caché llegue vacía',()=>{
 const x=scenario(),c=x.connections[0];
 c.next({metadata:{fromCache:true},docs:[]});assert.equal(x.last().phase,'loading');
 x.tick();assert.equal(x.last().phase,'slow');
 c.next({metadata:{fromCache:false},docs:[{id:'a'}]});assert.equal(x.last().phase,'ready');assert.equal(x.queue.size,0);x.stop();
});
test('respuesta vacía real',()=>{
 const x=scenario();x.connections[0].next({metadata:{fromCache:false},docs:[]});
 assert.equal(x.last().phase,'ready');assert.equal(assetNotice({assetStage:x.last()},'vehículos','vacío')[0],'vacío');x.stop();
});
test('cambio local pendiente no se interpreta como vacío confirmado',()=>{
 const x=scenario();x.connections[0].next({metadata:{hasPendingWrites:true}});assert.equal(x.last().phase,'loading');x.stop();
});
test('reintentos limitados',()=>{
 const x=scenario();for(const ms of [1000,2000,4000]){x.connections.at(-1).fail({code:'unavailable'});assert.equal(x.last().phase,'retry');assert.equal(x.tick(),ms)}
 x.connections.at(-1).fail({code:'unavailable'});assert.equal(x.last().phase,'error');assert.equal(x.queue.size,0);x.stop();
});
for(const code of ['permission-denied','unauthenticated','resource-exhausted']){
 test('sin bucle para '+code,()=>{const x=scenario();x.connections[0].fail({code});assert.equal(x.last().phase,'error');assert.equal(x.queue.size,0);assert.ok(assetNotice({loadError:{code}},'vehículos','')[1].includes(code));x.stop()});
}
test('reintento exitoso y respuesta anterior ignorada',()=>{
 const x=scenario();x.connections[0].fail({code:'aborted'});x.tick();x.connections[1].next({docs:[1]});x.connections[0].next({docs:[]});assert.deepEqual(x.last().snapshot.docs,[1]);x.stop();
});
test('salir cancela reintento',()=>{
 const x=scenario();x.connections[0].fail({code:'internal'});x.stop();assert.equal(x.queue.size,0);assert.ok(x.connections[0].closed);
});
test('cerrar sesión ignora respuesta tardía',()=>{
 const x=scenario();x.stop();x.connections[0].next({docs:[1]});assert.equal(x.events.length,1);
});
test('lectura lenta permite reintento',()=>assert.ok(assetNotice({assetStage:{phase:'slow'}},'vehículos','')[2]));
test('iCal espera al inicio y no depende de vehículos indefinidamente',()=>{
 assert.equal(mayStartIcal({loading:true},{},{}),false);
 assert.equal(mayStartIcal({loading:true,assetStage:{phase:'slow'}},{},{}),true);
 assert.equal(mayStartIcal({},{loading:true},{}),false);
 assert.equal(mayStartIcal({},{},{loadError:{}}),false);
 assert.equal(mayStartIcal({},{},{}),true);
});
import {readFileSync} from 'node:fs';
test('cierre y cambio de sesión invalidan lecturas del perfil anterior',async()=>{
 const app=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8');
 const start=app.indexOf('    let sessionGeneration=0,profileTimer;');
 assert.ok(start>0);
 const body=app.slice(start,app.indexOf('  }, []);',start));
 assert.ok(!body.includes('safetyTimer'));
 let profile=null,login,finish,loading=false;
 const env={onAuthStateChanged:(_,fn)=>{login=fn;return ()=>{}},auth:{},db:{},setUser:()=>{},setAuthLoading:x=>loading=x,setProfile:x=>profile=x,adminEmails:[],getDoc:()=>new Promise(r=>finish=r),getDocs:async()=>({docs:[]}),doc:()=>{},query:()=>{},collection:()=>{},where:()=>{},normalizeRole:x=>x,setTimeout:()=>1,clearTimeout:()=>{}};
 const cleanup=new Function(...Object.keys(env),body)(...Object.values(env));
 const old=login({uid:'old'});const resolveOld=finish;
 await login(null);assert.equal(profile,null);assert.equal(loading,false);
 const next=login({uid:'new'});finish({exists:()=>true,data:()=>({role:'seller'})});await next;
 resolveOld({exists:()=>true,data:()=>({role:'admin'})});await old;
 assert.equal(profile.uid,'new');assert.equal(profile.role,'seller');cleanup();
});
