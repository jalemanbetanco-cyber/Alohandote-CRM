import fs from 'node:fs';
import crypto from 'node:crypto';
const root=process.cwd();
if(!fs.existsSync('package.json')){console.error('Abre la terminal dentro del proyecto Alohandote (donde está package.json).');process.exit(1);}
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
console.log('Proyecto encontrado:',pkg.name||'Alohandote');
console.log('Node:',process.version);
console.log('Después ejecuta: npm install firebase-admin');
console.log('Luego: npm run build');
// No imprimir claves ni modificar reglas de producción.
const rulesPath='firestore.rules';
if(fs.existsSync(rulesPath)){
 const before=fs.readFileSync(rulesPath,'utf8');let count=0;
 let after=before.replace(/!\(collectionId in \[([^\]]*)\]\)/g,(all,inside)=>{
  count++;const names=['leadBotSessions','leadBotEvents','leadBotAudit'].filter(name=>!inside.includes(`'${name}'`));
  return `!(collectionId in [${inside}${names.length?', '+names.map(name=>`'${name}'`).join(', '):''}])`;
 });
 if(count<2){console.log('No se reconoció la regla general. Comparte tus reglas actuales para adaptarlas; no se modificaron.');}
 else if(after!==before){const backup=`firestore.rules.backup-${Date.now()}`;fs.writeFileSync(backup,before);fs.writeFileSync(rulesPath,after);console.log('Reglas locales preparadas. Respaldo:',backup);console.log('Copia firestore.rules completo a Firebase → Firestore → Reglas → Publicar.');}
 else console.log('Las reglas locales ya excluyen los datos privados del bot. Confirma que esa versión esté publicada en Firebase.');
}else console.log('No hay firestore.rules local. Comparte tus reglas vigentes para preparar la exclusión de datos privados del bot.');
if(fs.existsSync('vercel.json')){const c=JSON.parse(fs.readFileSync('vercel.json','utf8'));if(c.rewrites||c.routes)console.log('Hay rutas personalizadas en vercel.json. Verifica que /api/lead-bot-whatsapp llegue a la función y no a index.html.');}
const file='BOT_VERIFY_TOKEN_GENERADO.txt';
if(!fs.existsSync(file)){fs.writeFileSync(file,crypto.randomBytes(32).toString('hex')+'\n',{mode:0o600});console.log('Token de verificación generado en',file,'(cópialo en Vercel; no lo publiques).');}
if(fs.existsSync('.gitignore')){const old=fs.readFileSync('.gitignore','utf8');if(!old.includes('BOT_VERIFY_TOKEN_GENERADO.txt'))fs.appendFileSync('.gitignore','\nBOT_VERIFY_TOKEN_GENERADO.txt\n*service-account*.json\n');}
