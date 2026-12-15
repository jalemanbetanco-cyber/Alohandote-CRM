import {createHash} from 'node:crypto';
import {readPublished} from './dynamicKnowledge.mjs';
import {readKnowledgeEvaluation} from './knowledgeEvaluation.mjs';

const MIN_DAYS=3;
const MAX_DRAFTS=6;
const DAY_OFFSET=4*3600000;
const date=at=>new Date(at-DAY_OFFSET).toISOString().slice(0,10);
const audit=db=>db.collection('leadBotAudit').doc('learning-memory-v1');
const hash=value=>createHash('sha256').update(value).digest('hex');

const rules=[
  {key:'human', metric:'humanDays', title:'Revisar atención humana posterior',
    draft:'Revisa si la intervención posterior cambió la respuesta o correspondió al proceso habitual. Reproduce la consulta con atención humana activa y comprueba que el bot cede el turno. Si corriges la información aprobada, revisa intervenciones posteriores y usos en la evaluación de la nueva publicación.'},
  {key:'repeat', metric:'repeatedDays', title:'Revisar consultas repetidas',
    draft:'Comprueba si las repeticiones corresponden a una respuesta incompleta, preguntas distintas o pruebas del equipo. Reproduce la consulta con una pregunta original y una equivalente. Si publicas una revisión, compara las repeticiones por conversación-día y el volumen de uso con la versión anterior.'},
  {key:'semantic', metric:'semanticDays', title:'Verificar equivalencias semánticas',
    draft:'Verifica que las consultas equivalentes mantengan el servicio, alcance y significado aprobados. Prueba una pregunta exacta, una equivalente y otra con intención distinta. Si conviene añadir una variante, redacta una pregunta general sin datos del cliente y repite las tres pruebas.'},
];

export function planOptimization(evaluation){
  const candidates=[];
  for(const item of evaluation.items){
    if(!item.current)continue;
    for(const rule of rules){
      const days=item[rule.metric]||0;
      if(days<MIN_DAYS)continue;
      const id=hash(['optimization-v1',item.id,item.revision,item.publishedAt,rule.key].join(':'));
      candidates.push({
        id,
        type:'qa',
        source:{kind:'optimization',date:date(evaluation.to),key:rule.key,knowledgeId:item.id,revision:item.revision,publishedAt:item.publishedAt},
        service:item.service,
        title:rule.title,
        draft:rule.draft,
        evidence:{days,useDays:item.useDays||0,uses:item.uses,from:evaluation.from,to:evaluation.to,truncated:evaluation.truncated===true},
      });
    }
  }
  candidates.sort((a,b)=>rules.findIndex(r=>r.key===a.source.key)-rules.findIndex(r=>r.key===b.source.key)
    ||b.evidence.days-a.evidence.days||a.id.localeCompare(b.id));
  // Evaluated items are bounded by the published registry. New writes are bounded separately.
  return candidates;
}

export async function syncOptimization(db,{now=Date.now(),pilot=false}={}){
  const published=await readPublished(db);
  const evaluation=await readKnowledgeEvaluation(db,published,now);
  const candidates=planOptimization(evaluation);
  const summary={added:0,existing:0,stale:0,eligible:candidates.length,minDays:MIN_DAYS,limit:MAX_DRAFTS,
    sampleSize:evaluation.sampleSize,conversationDays:evaluation.conversationDays,truncated:evaluation.truncated,pilot};
  if(!candidates.length)return summary;
  const proposals=audit(db).collection('trainingProposals');
  const registry=audit(db).collection('trainingConfig').doc('published-v1');

  // All reads happen before writes. Registry/source changes trigger transactional revalidation.
  return db.runTransaction(async tx=>{
    const registrySnapshot=await tx.get(registry);
    const entries=registrySnapshot.data()?.entries;
    const active=new Map((Array.isArray(entries)?entries:[]).filter(entry=>entry.active).map(entry=>[entry.id,entry]));
    const sourceIds=[...new Set(candidates.map(item=>item.source.knowledgeId))];
    const refs=candidates.map(item=>proposals.doc(item.id));
    const [sources,existing]=await Promise.all([
      Promise.all(sourceIds.map(id=>tx.get(proposals.doc(id)))),
      Promise.all(refs.map(ref=>tx.get(ref))),
    ]);
    const approved=new Map(sourceIds.map((id,index)=>[id,sources[index].data()]));
    const result={...summary};
    for(const [index,item] of candidates.entries()){
      if(existing[index].exists){result.existing++;continue;}
      const {knowledgeId,revision,publishedAt}=item.source;
      const published=active.get(knowledgeId);
      const source=approved.get(knowledgeId);
      if(published?.revision!==revision||published.publishedAt!==publishedAt||published.service!==item.service
        ||source?.status!=='approved'||source.type!=='knowledge'||source.revision!==revision
        ||source.service!==item.service||source.scope!==published.scope||source.draft!==published.answer){
        result.stale++;continue;
      }
      if(result.added===MAX_DRAFTS)continue;
      tx.set(refs[index],{
        ...item,evidence:{...item.evidence,pilot},scope:'unspecified',asset:'',
        status:'pending',revision:1,createdAt:now,updatedAt:now,
        history:[{action:'created',at:now}],
      });
      result.added++;
    }
    return result;
  });
}
