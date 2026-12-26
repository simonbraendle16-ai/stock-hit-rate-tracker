export function impact(actual:number,plan:number){
 const a=Math.round(actual*100),p=Math.round(plan*100)
 return {loss:Math.max(0,Math.min(p,0)-Math.min(a,0))/100,
 missed:Math.max(0,Math.max(p,0)-Math.max(a,0))/100,
 benefit:Math.max(0,a-p)/100,delta:(p-a)/100}
}
export type Scenario={targets?:{price:number;sharePct:number}[],entry:number,stop:number,target:number,qty:number,fees:number,rate:number,start:number,end:number,short:boolean}
export function replay(s:Scenario,bars:{time:number,high:number,low:number,open:number}[],pending:boolean,step=60){
 if(s.targets?.length){
 if(!Array.isArray(s.targets)||s.targets.some(t=>!t||!Number.isFinite(t.price)||!Number.isFinite(t.sharePct)||t.sharePct<=0)||Math.abs(s.targets.reduce((n,t)=>n+t.sharePct,0)-100)>1e-6)return {status:'Zielanteile prüfen'}
 let net=-s.fees,at=0
 const exits=[]
 for(const t of s.targets){
 const part=single({...s,qty:s.qty*t.sharePct/100,target:t.price,fees:0},bars,pending,step)
 if(part.net==null)return {status:part.status}
 net+=part.net;at=Math.max(at,part.at);exits.push({price:t.price,sharePct:t.sharePct,at:part.at,status:part.status})
 }
 return {status:'Zielstaffel',at,exits,net:Math.round(net*100)/100}
 }
 const result=single(s,bars,pending,step)
 return result.net==null?result:{...result,net:Math.round(result.net*100)/100}
}
function single(s:Scenario,bars:{time:number,high:number,low:number,open:number}[],pending:boolean,step:number){
 const sign=s.short?-1:1
 if(!(s.qty>0&&s.rate>0&&s.fees>=0&&sign*(s.target-s.entry)>0&&sign*(s.entry-s.stop)>0&&s.start<s.end))return {status:'Plan prüfen'}
 let next=Math.floor(s.start/step)*step
 for(const b of bars){
 if(next+step>s.end)break
 if(b.time!==next)return {status:'Kurslücke'}
 next+=step
 const hit=s.short?b.high>=s.stop:b.low<=s.stop
 const goal=s.short?b.low<=s.target:b.high>=s.target
 const touch=b.low<=s.entry&&b.high>=s.entry
 if(b.time<s.start&&(pending?touch:hit||goal))return {status:'Zeitfolge offen'}
 if(pending&&!touch)continue
 if((pending&&(hit||goal))||(hit&&goal))return {status:'Zeitfolge offen'}
 pending=false
 if(hit||goal){
 const price=hit?s.stop:s.target
 if(sign*(b.open-s.stop)<0||sign*(b.open-s.target)>0)return {status:'Kurslücke am Ausstieg'}
 return {status:hit?'Stopp':'Ziel',at:b.time,net:(price-s.entry)*sign*s.qty*s.rate-s.fees}
 }
 }
 return {status:next<s.end?'Kursdaten offen':pending?'Nicht ausgelöst':'Ausstieg offen'}
}