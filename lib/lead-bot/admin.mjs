import {getApps,initializeApp,cert} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
let services;
export function adminServices(){
 if(services)return services;
 const credential=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||'{}');
 if(!process.env.BOT_FIREBASE_PROJECT_ID||credential.project_id!==process.env.BOT_FIREBASE_PROJECT_ID)throw new Error('firebase-project-not-configured');
 const app=getApps().find(a=>a.name==='alohandote-lead-bot')||initializeApp({credential:cert(credential)},'alohandote-lead-bot');
 services={db:getFirestore(app),auth:getAuth(app)};return services;
}
export async function requireAdmin(request,services){
 const token=request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];if(!token)throw new Error('unauthorized');
 const user=await services.auth.verifyIdToken(token,true);
 const snap=await services.db.collection('users').doc(user.uid).get(),p=snap.data();
 if(!snap.exists||!['admin','Administrador','administrador'].includes(p.role)||p.active===false||p.isActive===false)throw new Error('forbidden');
 return user.uid;
}
export function botConfiguration(env=process.env){
 const required=['META_APP_SECRET','META_VERIFY_TOKEN','META_WA_ACCESS_TOKEN','META_WA_PHONE_NUMBER_ID','META_GRAPH_VERSION','FIREBASE_SERVICE_ACCOUNT_JSON','BOT_FIREBASE_PROJECT_ID'];
 if(env.WHATSAPP_PROVIDER==='kapso')required.splice(0,required.length,'KAPSO_WEBHOOK_SECRET','KAPSO_API_KEY','META_WA_PHONE_NUMBER_ID','META_GRAPH_VERSION','FIREBASE_SERVICE_ACCOUNT_JSON','BOT_FIREBASE_PROJECT_ID');
 return {enabled:env.BOT_ENABLED==='true',live:env.BOT_LIVE==='true',testPhones:String(env.BOT_TEST_PHONES||'').split(',').map(x=>x.replace(/\D/g,'')).filter(Boolean),missing:required.filter(k=>!env[k])};
}
