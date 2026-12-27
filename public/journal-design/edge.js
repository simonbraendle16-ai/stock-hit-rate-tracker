const edgeDesk=(()=>{
const root=document.querySelector('#edgeDesk'),dialog=document.createElement('dialog'),modal=document.createElement('dialog')
document.body.append(dialog,modal);dialog.id='edgeEdit';modal.id='edgeList'
const shadow=root.attachShadow({mode:'open'}),$=s=>shadow.querySelector(s)
shadow.innerHTML='<link rel="stylesheet" href="edge-report.css"><div class="flex toolbar"><button class="link" id="toggleFilters" aria-expanded="false">Filter ＋</button><select id="scope" aria-label="Planvergleich"><option value="all">Vorschau</option><option value="strict">Bestätigt</option></select><select id="currency" aria-label="Währung"></select></div><div class="flex" hidden id="filters"></div><div id="view"></div>'
const month=document.querySelector('#psychMonth'),months='Jan Feb Mär Apr Mai Jun Jul Aug Sep Okt Nov Dez'.split(' ')
let year,rows=[],ready=false,pending,hidden=false,trades=[],skips=[],currency=''
let lastWidth=0
new ResizeObserver(()=>{
 if(root.clientWidth && root.clientWidth!==lastWidth){
  lastWidth=root.clientWidth
  if(ready&&!hidden)paint()
 }
}).observe(root)
const currencyKey='journal.edge.currency'
let preferred='USD'
try{preferred=localStorage.getItem(currencyKey)||preferred}catch{}
const reasons=[...psychology.errors,'Kombinierte Handelsfehler','Außerhalb des Edges']
const fs=['depot','symbol','strategy']
const money=x=>(x||0).toLocaleString('de-DE',{maximumFractionDigits:2})+' '+(currency==='USD'?'$':esc(currency)),sum=(a,f)=>a.reduce((s,t)=>s+f(t),0),pct=(n,d)=>d?Math.round(n*100/d)+' %':'–',esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const add=(p,t,v='')=>{let e=document.createElement(t);e.textContent=v;p.append(e);return e}
function button(p,v,fn){let e=add(p,'button',v);e.type='button';e.onclick=fn;return e}

const date=x=>new Date(x).toLocaleDateString('sv-SE',{timeZone:'Europe/Berlin'})

async function api(data){
 const r=await fetch('/journal/edge',{cache:'no-store',...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})})
 if(!r.ok)throw Error(r.status===409?'Daten geändert. Bitte neu laden.':'Journalbewertung nicht verfügbar. Eingaben und Verbindung prüfen.')
 return r.json()
}

async function load(){
 if(pending)return pending
 pending=api().then(data=>{rows=data.map(r=>r.key.startsWith('s')?{...r.body,...r,skip:true}:r);ready=true;draw()}).catch(e=>{ready=false;$('#view').textContent=e.message;throw e}).finally(()=>pending=null)
 return pending
}
window.addEventListener('focus',()=>{
 if(ready&&!hidden&&!pending&&!dialog.open&&!modal.open)load().catch(()=>{})
})
function draw(){
 if(hidden||!ready)return
 const mapped=rows.map(r=>{
 const b=r.body||{},errors=b.errors||[],dt=date(r.start)
 return {...r,i:Number(r.key.slice(1)),m:Number(dt.slice(5,7))-1,y:Number(dt.slice(0,4)),side:r.short?'Short':'Long',a:r.actual,p:!r.skip&&b.edge===false?0:b.net,edge:r.skip||r.fingerprint===b.fingerprint?(b.edge??null):null,k:b.edge===false?23:errors.length>1?22:errors[0]??0,ok:b.confirmed&&(r.skip||r.fingerprint===b.fingerprint),unit:r.unit||'Unbekannt'}
 })
 const yp=document.querySelector('[aria-label="Journaljahr"]')
 for(const y of new Set(mapped.map(r=>r.y)))if(![...yearPicker.options].some(o=>+o.value===y))yearPicker.add(new Option(y,y))
 if(!yp&&yearPicker.options.length>1)document.querySelector('#year').after(yearPicker)
 const active=mapped.filter(t=>t.y===year)
 const cur=$('#currency'),old=preferred
 cur.replaceChildren(...[...new Set(active.map(t=>t.unit))].sort().map(v=>new Option(v,v)))
 for(const unit of [old,'USD'])if([...cur.options].some(o=>o.value===unit)){cur.value=unit;break}
 currency=cur.value;cur.hidden=cur.options.length<2
 const selected=active.filter(r=>r.unit===currency)
 trades=selected.filter(r=>!r.skip).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)||a.i-b.i);skips=selected.filter(r=>r.skip)
 const filters=$('#filters'),prev=fs.map(k=>$('#'+k)?.value)
 filters.replaceChildren()
 fs.forEach((k,i)=>{const el=add(filters,'select'),name=['Alle Depots','Alle Instrumente','Alle Strategien'][i];el.id=k;el.setAttribute('aria-label',name);el.add(new Option(name,''));for(const v of new Set(selected.map(t=>t[k]).filter(Boolean)))el.add(new Option(v,v,false,prev[i]===v));el.onchange=()=>{offset=0;render()}})
 button(filters,'Filter zurücksetzen',()=>{fs.forEach(k=>$('#'+k).value='');offset=0;render()})
 paint()
}
$('#toggleFilters').onclick=()=>{const f=$('#filters');f.hidden=!f.hidden;$('#toggleFilters').setAttribute('aria-expanded',!f.hidden);if(ready)paint()}
$('#currency').onchange=()=>{preferred=$('#currency').value;try{localStorage.setItem(currencyKey,preferred)}catch{}draw();offset=0;render()}
function setup(j){modal.close();edit(j==null?{key:'s'+crypto.randomUUID(),skip:true,revision:0,unit:currency}:skips[j])}
function openItem(i){modal.close();edit(trades.find(t=>t.i===i))}
const line=(a,b)=>'<div class="line"><span>'+a+'</span><b>'+b+'</b></div>',loss=t=>Math.max(0,Math.min(0,t.p)-Math.min(0,t.a)),miss=t=>Math.max(0,Math.max(0,t.p)-Math.max(0,t.a)),cost=t=>Math.max(0,t.p-t.a),net=t=>t.p-t.a
let groups=[]
function cases(a,label,skip=false){return '<button class="link" onclick="edgeDesk.list('+ (groups.push([a,label,skip])-1)+')">'+label+' · '+a.length+' ›</button>'}
function show(title,html){modal.innerHTML='<div class="flex"><small>Journal</small><button onclick="edgeDesk.closeList()">Schließen ×</button></div><h2>'+title+'</h2>'+html; if(!modal.open)modal.showModal();modal.scrollTop=0}
function list(j){const [a,title,skip]=groups[j];show(title,a.map(t=>'<div class="line"><span>'+months[t.m]+' · '+esc(t.symbol)+' '+t.side+'<br><span class="muted">'+esc(t.depot)+' · '+(skip?esc(t.reason):'#'+(t.i))+'</span></span><button onclick="'+(skip?'edgeDesk.setup('+skips.indexOf(t)+')':'edgeDesk.openItem('+t.i+')')+'">'+(t.ok?money(skip?t.p:t.a):'Prüfen')+' ›</button></div>').join('')||'Keine Fälle')}
const spark=(vals,color)=>{
 let hi=Math.max(...vals,1),lo=Math.min(...vals,0),pts=vals.map((v,i)=>[i*100+50,114-(v-lo)*100/(hi-lo)])
 let d=pts.map((p,i)=>vals[i]===null?'':(i&&vals[i-1]!==null?'L':'M')+p.join(',')).join(' '),id='fill'+color.slice(2);if(vals.includes(null)&&color==='--a')return '<div class="series">'+vals.map(v=>'<span style="width:8%"><i style="height:'+(v||0)+'%"></i></span>').join('')+'</div>'
 if(!d.trim())return '<div class="series"></div>'
 return '<svg viewBox="0 0 1200 130" preserveAspectRatio="none" style="width:100%;height:105px;display:block"><defs><linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="var('+color+')" stop-opacity=".38"/><stop offset="1" stop-color="var('+color+')" stop-opacity="0"/></linearGradient></defs><path opacity="'+(vals.includes(null)?0:1)+'" d="'+d+' V130 H50 Z" fill="url(#'+id+')"/><path d="'+d+'" stroke="var('+color+')" stroke-width="3" fill="none" vector-effect="non-scaling-stroke"/>'+pts.map(([x,y],i)=>vals[i]===null?'':'<circle cx="'+x+'" cy="'+y+'" r="6" fill="var('+color+')"/>').join('')+'</svg>'
}
function timeline(v,label,color,unit=''){
 return '<div class="timeline"><div class="flex">'+label+'</div>'+spark(v,color)+'<div class="ticks">'+v.map((x,i)=>'<button onclick="edgeDesk.pick('+i+')">'+(x===null?"–":Math.round(x)+unit)+'<br><span>'+months[i]+'</span></button>').join('')+'</div></div>'
}
$('#scope').onchange=paint
shadow.addEventListener('keydown',e=>{if(e.target.matches('input,select'))e.stopPropagation()})
let inspectPoint
function curve(b,n){
if(!b.length)return '<p>Kein Vergleich für diese Auswahl.</p>'
let a=0,p=0
const pts=[{a,p,m:-1},...b.map(t=>({a:a+=t.a,p:p+=t.p,m:t.m,i:t.i}))]
const W=Math.max(220,Math.round(root.clientWidth)),H=W<600?240:316
const v=pts.flatMap(t=>[t.p,t.a]),unitStep=10**Math.floor(Math.log10(Math.max(.01,Math.max(...v)-Math.min(...v))/5)),step=Math.max(.01,Math.ceil((Math.max(...v)-Math.min(...v))/(5*unitStep))*unitStep),lo=Math.floor(Math.min(...v)/step)*step,hi=Math.max(lo+step,Math.ceil(Math.max(...v)/step)*step)
const right=W-88,x=i=>16+(right-16)*i/b.length,y=z=>18+(hi-z)/(hi-lo)*(H-40)
function path(k,reverse=false){
 const ids=pts.map((_,i)=>i).filter(i=>!i||i===b.length||(month.value<0?pts[i].m!==pts[i+1].m||i%6===0:i%Math.ceil(b.length/8)===0))
 if(reverse)ids.reverse()
 const Y=i=>y(pts[i][k])
 const slopes=ids.slice(1).map((j,r)=>(Y(j)-Y(ids[r]))/(x(j)-x(ids[r])))
 const tangent=r=>{
  if(!r)return slopes[0]
  if(r===slopes.length)return slopes[r-1]
  const a=slopes[r-1],b=slopes[r]
  return a*b<=0?0:2*a*b/(a+b)
 }
 let d=(reverse?'L':'M')+x(ids[0])+' '+Y(ids[0])
 ids.slice(1).forEach((j,r)=>{
 const i=ids[r],w=(x(j)-x(i))*0.19
 d+=' C'+[x(i)+w,Y(i)+w*(0.22*tangent(r)+0.78*slopes[r]),x(j)-w,Y(j)-w*(0.22*tangent(r+1)+0.78*slopes[r]),x(j),Y(j)].join(' ')
 })
 return d
}
let svg='<path stroke="#698085" d="M'+right+' 8V'+(H-20)+'"/>'
const marks=[{v:a,label:'Ist',color:'var(--a)'},{v:p,label:'Plan',color:'#f6fbff'}].sort((a,b)=>b.v-a.v)
marks.forEach(m=>m.pos=y(m.v))
if(marks[1].pos-marks[0].pos<26){
 marks[0].pos=Math.max(14,Math.min(H-47,(marks[0].pos+marks[1].pos)/2-13))
 marks[1].pos=marks[0].pos+26
}
for(let z=lo;z<=hi;z+=step){
 svg+='<path stroke="'+(z?'#253538':'#698085')+'" d="M16 '+y(z)+'H'+(right+5)+'"/>'
 if(marks.every(m=>Math.abs(m.pos-y(z))>19))svg+='<text x="'+(right+12)+'" y="'+(y(z)+4)+'">'+z.toLocaleString('de-DE')+'</text>'
}
for(const m of marks)svg+='<path stroke="'+m.color+'" d="M'+right+' '+y(m.v)+' L'+(right+9)+' '+m.pos+'"/><rect x="'+(right+9)+'" y="'+(m.pos-11)+'" width="78" height="22" rx="4" fill="'+m.color+'"/><text x="'+(right+48)+'" y="'+(m.pos+4)+'" text-anchor="middle" fill="#041012" font-weight="600" font-size="'+Math.min(11,121/(m.label.length+money(m.v).length+1))+'">'+m.label+' '+money(m.v)+'</text>'
svg+='<path fill="var(--a)" opacity=".10" d="'+path('p')+path('a',true)+'Z"/>'
for(let k of ['p','a'])svg+='<path stroke="'+(k==='a'?'var(--a)':'#f6fbff')+'" stroke-width="'+(k==='a'?2.8:2.1)+'" stroke-linecap="round" fill="none" d="'+path(k)+'"/>'
pts.forEach((t,i)=>{if(i&&(month.value<0?t.m!==pts[i+1]?.m&&(W>620||t.m%3===2):i%Math.ceil(b.length/(W>600?10:4))===0))svg+='<text x="'+x(i)+'" y="'+(H-3)+'" text-anchor="middle">'+(month.value<0?months[t.m]:'#'+(1000+t.i))+'</text>'})
inspectPoint=i=>{
i=Math.max(0,Math.min(b.length,Math.round(i)))
let t=pts[i],d=t.p-t.a
$('#probe').setAttribute('transform','translate('+x(i)+' 0)')
$('#probe').innerHTML='<path stroke="#819699" stroke-dasharray="3 4" d="M0 10V'+(H-20)+'"/>'+['a','p'].map(k=>'<circle r="5" cy="'+y(t[k])+'" fill="'+(k==='a'?'var(--a)':'white')+'" stroke="#071012"/>').join('')
$('#reading').textContent=(i?months[t.m]+' · bis #'+(1000+t.i):'Start')+'   /   Ist '+money(t.a)+'   ·   Plan '+money(t.p)+'   ·   Differenz '+money(d)
$('#scrub').value=i
}
return '<div class="totals"><div>━ Tatsächlich<b style="color:var(--a)">'+money(a)+'</b></div><div>━ Nach Plan · hypothetisch<b>'+money(p)+'</b></div><div>'+(p>=a?'Nettonachteil':'Nettovorteil')+'<b style="color:'+(p>a?'var(--red)':'var(--a)')+'">'+money(Math.abs(p-a))+'</b></div></div><svg style="width:100%;display:block;touch-action:pan-y" viewBox="0 0 '+W+' '+H+'" fill="#aec1c3" font-size="11" onpointermove="edgeDesk.inspectPoint(((event.clientX-this.getBoundingClientRect().left)*'+W+'/this.clientWidth-16)*'+b.length+'/'+(right-16)+')" onpointerleave="edgeDesk.inspectPoint('+b.length+')" aria-label="Kumuliertes Netto in der gewählten Währung">'+svg+'<g id="probe"></g></svg><input style="width:100%;accent-color:var(--a);height:12px;padding:0" id="scrub" aria-label="Trade auswählen" type="range" min="0" max="'+b.length+'" oninput="edgeDesk.inspectPoint(+this.value)"><p id="reading"></p><details><summary>'+b.length+' von '+n+' Trades verglichen · Berechnung</summary><p>Die Kurven verbinden ausgewählte Zwischenstände. Die Markierungen und Zahlen zeigen den exakten Stand beim gewählten Trade. Kumuliert ab null in Einstiegsreihenfolge. Außerhalb des Edges entfällt der Trade im Plan. Bei regelkonformen Trades bleibt das Ergebnis gleich. Sonst gilt das hinterlegte Szenario. Vorteile mindern die Differenz. Offene Bewertungen und ausgelassene Setups bleiben in beiden Kurven außen vor.</p>'+cases(b,'Verglichene Trades')+'</details>'
}

function paint(){
 const preview=$('#scope').value==='all'
 groups=[]
 const filter=t=>fs.every(k=>!$('#'+k).value||$('#'+k).value===t[k]),period=t=>month.value<0||t.m==month.value
 const base=trades.filter(filter),a=base.filter(period),yes=a.filter(t=>t.edge),no=a.filter(t=>t.edge===false),n=yes.length+no.length,all=base.filter(t=>t.edge!==null&&Number.isFinite(t.a)&&Number.isFinite(t.p)&&(preview||t.ok)),b=all.filter(period),s=skips.filter(filter).filter(period),done=s.filter(t=>t.ok),total=sum(b,cost),delta=sum(b,net)
 const drafts=b.filter(t=>!t.ok)
 const byMonth=(v,f)=>months.map((_,i)=>f(v.filter(t=>t.m===i)))
 const fy=yes.filter(t=>Number.isFinite(t.a)),fn=no.filter(t=>Number.isFinite(t.a))
 const wins=v=>v.filter(t=>t.a>0),pnl=v=>sum(v,t=>t.a),pf=v=>{let l=-pnl(v.filter(t=>t.a<0));return l?(pnl(wins(v))/l).toFixed(2):'–'}
 const ratio=pct(yes.length,n),actual=pnl(b),plan=actual+delta,benefit=total-delta,sk=sum(done,t=>t.p),w=done.filter(t=>t.p>0),l=done.filter(t=>t.p<0)
 const ranks=reasons.map((name,i)=>({name,v:b.filter(t=>t.k===i&&cost(t)>0)})).filter(x=>x.v.length).sort((x,y)=>sum(y.v,cost)-sum(x.v,cost))
 const compare=(name,x,y)=>'<div class="pair"><b>'+x+'</b><span>'+name+'</span><b>'+y+'</b></div>'
 const low=Math.min(0,actual,plan),high=Math.max(0,actual,plan),range=high-low||1
 const signed=x=>(x>0?'+':'')+money(x)
 const track=(v,label,kind)=>'<div class="outcome '+kind+'"><div class="flex"><span>'+label+'</span><strong>'+signed(v)+'</strong></div><div class="scale"><i style="left:'+100*(Math.min(0,v)-low)/range+'%;width:'+100*Math.abs(v)/range+'%"></i><b style="left:'+100*(-low)/range+'%"></b></div></div>'
 const selectedFilters=fs.map(k=>$('#'+k).value).filter(Boolean)
 $('#toggleFilters').textContent=(selectedFilters.join(' · ')||'Filter')+($('#filters').hidden?' ＋':' −')
 const lead=(id,label,v,sub)=>'<a href="#'+id+'" onclick="edgeDesk.jump(event)"><span>'+label+'</span><strong>'+v+'</strong>'+sub+'</a>'
 $('#view').innerHTML=`<div class="leads">${lead('edge','Im Edge',ratio,yes.length+' von '+n+' Einstiegen')}${lead('cost',preview?'Fehlerkosten · Vorschau':'Fehlerkosten',b.length?money(total):'–',b.length?money(Math.abs(delta))+(delta<0?' Nettovorteil':' Nettonachteil'):'Noch offen')}${lead('skip','Ausgelassen',done.length?money(sk):'–',done.length+' von '+s.length+' simuliert')}</div>
 <section id="equity"><div class="flex"><h2>Was wäre nach Plan drin gewesen?</h2></div><p>Kumuliertes Netto · ${esc(currency)} · ${month.value<0?"Monatsend- und Zwischenstände":"Geglätteter Verlauf"} · ${esc(month.selectedOptions[0]?.text||"Gesamtjahr")} · ${year}</p>${curve(b,a.length)}</section>
 <section id="edge"><div class="flex"><h2>Mein Edge</h2>${cases(a.filter(t=>t.edge===null),'Offen')}</div>
 <p>${n?("Davon "+[...yes,...no].filter(t=>!t.ok).length+" vorläufig"):"Keine Edge-Zuordnung für diese Auswahl"}</p><div class="edgeGrid"><div class="ring" style="${n?"":"background:#263638;"}--pct:${n?ratio.replace(' ',''):'0%'}"><div><strong>${ratio}</strong>im Edge</div></div>
 <div>${compare('',cases(yes,'Innerhalb'),cases(no,'Außerhalb'))}${compare('Netto',fy.length?money(pnl(fy)):'–',fn.length?money(pnl(fn)):'–')}${compare('Treffer',pct(wins(fy).length,fy.length),pct(wins(fn).length,fn.length))}${compare('Ø Trade',fy.length?money(pnl(fy)/fy.length):'–',fn.length?money(pnl(fn)/fn.length):'–')}${compare('Profitfaktor',pf(fy),pf(fn))}</div></div>
 ${month.value<0?timeline(byMonth(base,v=>v.some(t=>t.edge!==null)?100*v.filter(t=>t.edge).length/v.filter(t=>t.edge!==null).length:null),'Edge-Treue','--a','%'):''}</section>
 <section id="cost"><div class="flex"><h2>Was haben mich Fehler gekostet?</h2>${cases(a.filter(t=>!t.ok),'Zu prüfen')}</div>

 ${b.length?`<p>${preview?"Vorschau":"Bestätigt"} · ${b.length} Trades${preview?" · "+drafts.length+" vorläufig":""}</p>
 <div class="comparison">${track(actual,'Tatsächliches Ergebnis','real')}${track(plan,'Nach Plan · hypothetisch','model')}</div>
 <div class="gap"><strong>${money(Math.abs(delta))}</strong> ${delta>0?'mehr wären nach Plan möglich gewesen.':delta<0?'mehr hast du tatsächlich erzielt.':'Unterschied zum Plan.'}</div>
 <div class="ledger"><div><span>Vermeidbare Verluste</span><b>${money(sum(b,loss))}</b></div><div><span>Entgangene Gewinne</span><b>${money(sum(b,miss))}</b></div><div><span>Fehlerkosten gesamt</span><b class="red">${money(total)}</b></div></div>
 <div class="offset">Davon abgezogen werden <b>${money(benefit)}</b> aus Abweichungen, die dir Geld eingebracht haben.</div>`:'<p>Kein Vergleich für diese Auswahl.</p>'}
 <div class="flex">${cases(b.filter(t=>t.ok),"Bestätigt")}${preview?cases(drafts,"Vorläufig"):""}</div>
 <h2 style="margin-top:32px">Teuerste Handelsfehler</h2>
 ${ranks.map(({name,v})=>'<button class="expense" onclick="edgeDesk.list('+(groups.push([v,name,false])-1)+')"><span>'+esc(name)+'<sub>'+v.length+' Fälle · Ø '+money(sum(v,cost)/v.length)+'</sub></span><i style="width:'+sum(v,cost)*100/sum(ranks[0].v,cost)+'%"></i><b>'+money(sum(v,cost))+' ›</b></button>').join('')||'Keine Kosten für diese Auswahl'}
 ${month.value<0?'<div class="dual">'+timeline(byMonth(all,v=>v.length?sum(v,cost):null),'Fehlerkosten · '+esc(currency),'--red')+timeline(byMonth(all,v=>v.length?sum(v,net):null),'Nettonachteil · '+esc(currency),'--blue')+'</div>':''}</section>
 <section id="skip"><div class="flex"><h2>Ausgelassene Setups</h2><button onclick="edgeDesk.setup()">+ Setup</button></div>
 <div class="split"><div><div class="big">${done.length?money(sk):'–'}</div>Hypothetisches Netto · ${pct(w.length,done.length)} Treffer<br>${cases(done,'Abgeschlossen',true)}　${cases(s.filter(t=>!t.ok),'Offen',true)}</div>
 <div>${line(cases(w,'Entgangene Gewinne',true),money(sum(w,t=>t.p)))}${line(cases(l,'Vermiedene Verluste',true),money(-sum(l,t=>t.p)))}</div></div>
 <div class="dots">${s.map(t=>'<button onclick="edgeDesk.setup('+skips.indexOf(t)+')" style="--c:'+(!t.ok?'#93a2a4':t.p>0?'var(--a)':'var(--red)')+'">'+esc(t.symbol)+'<b>'+(t.ok?money(t.p):'Offen')+'</b></button>').join('')}</div>
 <div class="flex">${[...new Set(s.map(t=>t.reason))].map(k=>cases(s.filter(t=>t.reason===k),esc(k)+' · '+money(sum(done.filter(t=>t.reason===k),t=>t.p)),true)).join('')}</div></section>`
 const inside=b.filter(t=>t.edge===true),outside=b.filter(t=>t.edge===false)
 if(b.length)inspectPoint(b.length)
 const execution=inside.filter(t=>t.k!==0),changed=execution.length+outside.length
 const insight=preview&&b.length?['Vorschau mit '+drafts.length+' vorläufigen Vergleichen.']:[]
 if(n)insight.push(yes.length+' von '+n+' bewerteten Einstiegen lagen in deinem Edge.')
 if(inside.length)insight.push('Bei '+execution.length+' von '+inside.length+' verglichenen Trades innerhalb deines Edges hast du Ausführungsfehler festgehalten.')
 if(b.length)insight.push('Bei den '+b.length+' verglichenen Trades insgesamt lag das tatsächliche Netto '+(delta?money(Math.abs(delta))+(delta>0?' unter':' über')+' dem Planvergleich.':'gleichauf mit dem Planvergleich.'))
 if(done.length)insight.push('Separat hätten '+done.length+' ausgelassene Setups zusammen '+signed(sk)+' ergeben.')
 const enough=n&&b.length
 const title=!enough?'Für ein Gesamtbild fehlen noch Bewertungen.':outside.length&&execution.length?(yes.length>no.length?'Die meisten Einstiege passen zu deiner Strategie. Abweichungen gibt es beim Einstieg und im weiteren Verlauf.':'Abweichungen zeigen sich beim Einstieg und im weiteren Verlauf.'):changed?(execution.length?'Bei den verglichenen Trades liegen die Abweichungen nach dem Einstieg.':'Die Abweichungen beginnen bereits beim Einstieg.'):'In den verglichenen Fällen ist keine Abweichung erfasst.'
 const action=!enough?'Ergänze zuerst die offenen Bewertungen im gewählten Zeitraum.':changed?'Notiere bei den nächsten fünf Setups vorab, wann du einsteigst, wann du aussteigst und wann du bewusst verzichtest. Markiere danach die erste Abweichung und ihren Grund.':'Notiere bei den nächsten fünf Setups, welche Bedingung für deine Entscheidung ausschlaggebend war. Vergleiche danach genommene und ausgelassene Setups.'
 document.querySelector('#fazit').innerHTML='<small>Mein Fazit · '+month.selectedOptions[0].text+' · '+year+'</small><h2>'+title+'</h2><p>'+insight.join(' ')+'</p><aside><small>Mein nächster Schritt</small>'+action+'</aside>'
}


function edit(r){
 dialog.replaceChildren()
 const b=r.body||{},p=r.plan||{},skip=r.skip
 button(dialog,'Schließen',()=>dialog.close())
 add(dialog,'h2',skip?'Ausgelassenes Setup':'#'+r.key.slice(1)+' · '+r.symbol+' · '+r.depot)
 function field(name,value,type='text'){
 let e=add(add(dialog,'label',name),'input');e.type=type;e.step='any';e.value=value??'';return e
 }
 function select(name,options,value){
 let e=add(add(dialog,'label',name),'select')
 options.forEach(x=>e.add(new Option(x,x)));e.value=value||options[0];return e
 }
 if(!skip){
 add(dialog,'p',date(r.start)+' · '+(r.short?'Short':'Long')+' · '+(r.unit||'Währung offen'))
 button(dialog,'Trade-Akte öffnen',()=>window.top.location.assign('/journal?tradeId='+r.key.slice(1)))
 if(b.confirmed&&b.fingerprint!==r.fingerprint)add(dialog,'p','Trade geändert. Vergleich erneut prüfen.')
}
const edge=skip?null:select('War dein Einstieg innerhalb deines Edges?',['Offen','Ja','Nein'],b.edge==null?'Offen':b.edge?'Ja':'Nein')
 const errorBox=add(dialog,'details')
errorBox.hidden=skip;add(errorBox,'summary','Handelsfehler auswählen')
const errors=skip?[]:psychology.errors.map((name,i)=>{const e=field(name,'','checkbox');errorBox.append(e.parentNode);e.checked=b.errors?.includes(i);return e})
 const symbol=field('Kurssymbol',r.symbol),start=field('Einstieg · mit Zeitzone',r.start||new Date().toISOString()),direction=select('Richtung',['Long','Short'],r.short?'Short':'Long'),unit=field('Kontowährung',r.unit)
 const depot=field('Depot',r.depot),strategy=field('Strategie',r.strategy)
 for(const e of [symbol,start,direction,unit,depot,strategy])e.disabled=!skip
 const reason=field(skip?'Grund für den Verzicht':'Gedanken / Beleg',b.reason)
 const context=skip?field('Gedanken / Chartlink',b.context):null
 const scenario=b.scenario||{},more=add(dialog,'details');add(more,'summary','Plan und Kursverlauf');more.open=!!skip
 let inputs={}
 for(const [key,name,v] of [['entry','Einstieg',p.entryPrice],['stop','Stopp',p.stopLoss],['target','Ziel',p.targets?.length>1?null:p.takeProfit],['qty','Effektive Stückzahl',p.positionSize],['rate','Umrechnungskurs',p.quoteToAccountRate??(p.quoteCurrency===r.unit&&r.unit?1:null)],['fees','Gesamtkosten in Kontowährung',p.feeEntry!=null&&p.feeExit!=null?p.feeEntry+p.feeExit:null]])inputs[key]=field(name,scenario[key]??v,'number')
 for(const el of Object.values(inputs))more.append(el.parentNode)
 const targets=scenario.targets||p.targets||[]
 if(targets.length>1){
 inputs.target.value=targets[0].price;inputs.target.parentNode.hidden=true
 add(more,'p','Zielstaffel · '+targets.map(t=>t.sharePct+' % bei '+t.price).join(' · '))
 }
 const end=field('Prüfen bis · mit Zeitzone',b.end||new Date(Date.now()+(skip?86400000:0)).toISOString())
 more.append(end.parentNode)
 const follow=field('Offenen Verlauf automatisch nachprüfen','','checkbox');follow.checked=!!b.follow;more.append(follow.parentNode)
 const status=add(dialog,'p',b.status||'Feste Ziele und Stopp · durchgängige Kurse · lineare Stückrechnung')
 if(b.proof?.exits)for(const x of b.proof.exits)add(more,'p',x.sharePct+' % · '+x.status+' · '+new Date(x.at*1000).toISOString())
 const net=field('Netto nach Plan',b.net,'number')
 let method=b.method||'manual'
 const summary=add(dialog,'strong')
 function update(){
 const outside=edge?.value==='Nein',clean=errors[0]?.checked
 errorBox.querySelector('summary').textContent=errors.flatMap((e,i)=>e.checked?[psychology.errors[i]]:[]).join(' · ')||'Handelsfehler auswählen'
 if(outside&&errors[0])errors[0].checked=false
 if(clean&&!outside&&Number.isFinite(r.actual))net.value=String(r.actual)
 net.disabled=outside||clean
 if(outside)net.value='0'
 const a=skip?0:r.actual
 summary.textContent=Number.isFinite(a)?'Ist '+a.toLocaleString('de-DE')+' '+unit.value+(net.value!==''?' · Differenz '+(+net.value-a).toLocaleString('de-DE')+' '+unit.value:''):'Netto offen'
 }
 dialog.oninput=e=>{if(e.target===edge&&edge.value==='Ja'&&errors[6]?.checked){errors[6].checked=false;net.value=''}if(e.target===net||more.contains(e.target)||[symbol,start,direction].includes(e.target)){if(e.target!==net&&e.target!==follow)net.value='';method='manual'}update()};update()
 const numbers=()=>({...Object.fromEntries(Object.entries(inputs).map(([k,e])=>[k,e.value===''?null:+e.value])),...(targets.length>1?{targets}:{})})
 const calculate=button(dialog,'Kursverlauf prüfen',async()=>{
 try{
 if(edge?.value==='Nein'||errors[0]?.checked)throw Error('Vergleich bereits bestimmt.')
 calculate.disabled=true
 const scenarioNow=()=>JSON.stringify({...numbers(),start:Date.parse(start.value)/1000,end:Date.parse(end.value)/1000,symbol:symbol.value,short:direction.value==='Short'})
 const sent=scenarioNow(),before=net.value
 const result=await api({simulate:JSON.parse(sent),pending:skip})
 if(scenarioNow()!==sent||net.value!==before)return
 status.textContent=result.status+(result.at?' · '+new Date(result.at*1000).toISOString()+' · '+result.interval:'')
 net.value=result.net??'';method='model';update()
 }catch(e){status.textContent=e.message}finally{calculate.disabled=false}
 })
 if(!b.confirmed&&b.net==null&&!skip&&p.entryPrice&&p.stopLoss&&edge.value!=='Nein'&&Object.values(inputs).every(e=>e.value)&&!errors[0]?.checked)calculate.click()
 for(const confirmed of [false,true])button(dialog,confirmed?'Betrag bestätigen':'Offen speichern',async()=>{
 try{
 const ids=errors.flatMap((e,i)=>e.checked?[i]:[])
 if(confirmed&&!skip&&edge.value!=='Nein'&&!ids.length)throw Error('Bitte Handelsfehler oder „Kein Handelsfehler“ wählen.')
 if(ids.includes(0)&&ids.length>1)throw Error('Bitte Fehler oder „Kein Handelsfehler“ wählen.')
 if(calculate.disabled)throw Error('Kursprüfung läuft noch.')
 if(confirmed&&!net.value)throw Error('Netto nach Plan fehlt.')
 const body={follow:follow.checked&&!confirmed,edge:skip?true:edge.value==='Offen'?null:edge.value==='Ja',errors:ids,confirmed,net:net.value===''?null:+net.value,method:errors[0]?.checked?'none':method,scenario:numbers(),reason:reason.value,context:context?.value,status:status.textContent,end:end.value,fingerprint:r.fingerprint,...(skip?{start:start.value,unit:unit.value,symbol:symbol.value,short:direction.value==='Short',strategy:strategy.value,depot:depot.value}:{})}
 await api({key:r.key,revision:r.revision,body});await load();render();dialog.close()
 }catch(e){status.textContent=e.message}
 })
 dialog.showModal()
}

return {filter(entries){
 if(!ready||hidden||!fs.some(k=>$('#'+k)?.value))return entries
 const ids=new Set(trades.filter(t=>fs.every(k=>!$('#'+k).value||$('#'+k).value===t[k])).map(t=>t.i))
 return entries.filter(e=>ids.has(e.tradeId))
},inspectPoint(i){inspectPoint(i)},setup,openItem,list,closeList:()=>modal.close(),pick(i){month.value=i;month.dispatchEvent(new Event('change'))},jump(e){e.preventDefault();$(e.currentTarget.hash)?.scrollIntoView({behavior:'smooth'})},
 render(y,m,demo){year=y;hidden=demo;root.hidden=demo;document.querySelector('#fazit').hidden=demo;if(!demo){if(ready)draw();else load().catch(()=>{})}},
 async open(id){try{if(!ready)await load();if(!id){groups.push([trades,'Einstieg bewerten',false]);list(groups.length-1);return}const r=rows.find(x=>x.key==='t'+id);if(r)edit(r);else alert('Bitte einen ausgeführten Trade auswählen.')}catch(e){alert(e.message)}}}
})()