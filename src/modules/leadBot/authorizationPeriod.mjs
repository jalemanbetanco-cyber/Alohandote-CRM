export function authorizationPeriod(months,now=new Date()){
 if(![6,12].includes(months))throw Error('Período inválido');
 const today=new Date(new Date(now).getTime()-4*3600000).toISOString().slice(0,10);
 const [year,month,day]=today.split('-').map(Number),target=new Date(Date.UTC(year,month-1+months,1));
 const last=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();target.setUTCDate(Math.min(day,last));
 return {from:today,to:target.toISOString().slice(0,10)};
}
