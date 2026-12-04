import {DEFAULT_CONFIG,QUESTION_KEYS} from './config.mjs';
export function removeQuestion(content,key){
 const next=structuredClone(content);next.order=next.order.filter(k=>k!==key);
 if(key.startsWith('custom_')){next.customQuestions=next.customQuestions.filter(q=>q.id!==key);delete next.questions[key];}
 return next;
}
export function restoreQuestion(content,key){
 if(!QUESTION_KEYS.includes(key)||content.order.includes(key))return content;
 const next=structuredClone(content);next.questions[key]=next.questions[key]||DEFAULT_CONFIG.questions[key];
 if(key==='delivery'&&next.order.includes('return'))next.order.splice(next.order.indexOf('return'),0,key);else next.order.push(key);
 return next;
}
export function moveQuestion(content,index,delta){
 const next=structuredClone(content),to=index+delta;if(to<0||to>=next.order.length)return content;
 [next.order[index],next.order[to]]=[next.order[to],next.order[index]];return next;
}
export function canMoveQuestion(content,index,delta){
 const to=index+delta;if(to<0||to>=content.order.length)return false;
 const next=moveQuestion(content,index,delta),delivery=next.order.indexOf('delivery'),returned=next.order.indexOf('return');return delivery<0||returned<0||delivery<returned;
}
