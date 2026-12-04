import {validateConfig,migrateConfig} from '../../src/modules/leadBot/config.mjs';
export const contentRef=db=>db.collection('leadBotAudit').doc('content-settings-v1');
export async function readContent(db){return db.runTransaction(async tx=>{const snap=await tx.get(contentRef(db));const d=snap.data()||{};return {revision:d.revision||0,draft:migrateConfig(d.draft),migrated:!!d.draft&&d.draft.schema!==3,active:d.active||null,publishedAt:d.publishedAt||0};});}
export async function writeContent(db,{action,content,revision,uid}){
 const clean=validateConfig(content);
 return db.runTransaction(async tx=>{const ref=contentRef(db),snap=await tx.get(ref),d=snap.data()||{};if(Number(revision)!==Number(d.revision||0))throw new Error('content-conflict');const at=Date.now(),next={revision:(d.revision||0)+1,draft:clean,editedAt:at,editedBy:uid};if(action==='publishContent')Object.assign(next,{active:clean,previousActive:d.active||null,publishedAt:at});tx.set(ref,next,{merge:true});tx.set(db.collection('leadBotAudit').doc(),{action,actorUid:uid,at,revision:next.revision});return {ok:true,revision:next.revision};});
}
