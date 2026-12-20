const $=s=>document.querySelector(s)
const names=['Startseite','Daily Sheet','Watchlist','Trades','Wellen','Journal','Auswertung','Archiv']
const icons=[
'M2 11 12 3l10 8M5 10v11h5v-7h4v7h5V10',
'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15M5 9l4 1M15 10l4-1',
'M2 12Q12 -3 22 12Q12 27 2 12ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
'M3 7h17l-4-4M21 17H4l4 4M6 4v3m12 10v3',
'M1 7Q6 2 12 7T23 7M1 12Q6 7 12 12T23 12M1 17Q6 12 12 17T23 17',
'M5 3h15v18H5zM9 3v18m3-13h5m-5 4h4M3 8h3m-3 8h3',
'M3 3v18h18M7 16v-3m5 3v-6m5 6V7M6 9l5-4 3 1 5-4',
'M3 3h18v5H3zM5 8v12h14V8m-9 4h4',
'M4 2h16v20H4zM10 2v20',
'M10 3a7 7 0 1 0 0 14 7 7 0 1 0 0-14m5 12 6 6',
'M4 7V5l14-3v5M3 7h18v14H3zM21 12h-6v4h6',
'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h5m4 0h9M7 4h4v4H7zM14 10h4v4h-4zM8 16h4v4H8z',
'M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21q0-7 8-7t8 7z']
function icon(i){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[i]+'"/></svg>'}
const themes={mint:['Türkis','#36ffe5'],blue:['Eisblau','#65cdff'],purple:['Violett','#bd98ff']}
function pref(key,value){try{if(value===undefined)return localStorage.getItem('desk.'+key);localStorage.setItem('desk.'+key,value)}catch{}}
let theme=Object.hasOwn(themes,pref('theme'))?pref('theme'):'mint',account='all',frame,index=-1
const narrow=matchMedia('(max-width:1050px)'),panel=$('#panel'),content=$('#content')
const session={pause:{}}
const isSidebarClosed=()=>document.body.classList.contains('closed')
function side(hide){
 document.body.classList.toggle('closed',hide)
 $('#rail').inert=hide
 $('#toggle').setAttribute('aria-expanded',!hide)
 $('#toggle').setAttribute('aria-label','Seitenleiste '+(hide?'öffnen':'schließen'))
 frame?.contentWindow?.deskSide?.(hide||narrow.matches)
}
function updateSide(){side(narrow.matches||pref('closed')==='true')}
narrow.onchange=updateSide
;['toggle','search','depot','settings','profile'].forEach((id,k)=>$('#'+id).insertAdjacentHTML('afterbegin',icon(8+k)))
$('#toggle').onclick=()=>{side(!isSidebarClosed());if(!narrow.matches)pref('closed',isSidebarClosed())}
window.activePage=()=>frame?.contentWindow

function nav(){
 $('#links').innerHTML=names.map((n,k)=>([1,3,6].includes(k)?'<hr>':'')+'<button data-index="'+k+'" '+(index===k?'class="current" aria-current="page"':'')+'>'+icon(k)+n+'</button>'+(!index&&!k?'<button class="sub" data-anchor="activity">Aktivität</button><button class="sub" data-anchor="banner">Monatsrückblick</button>':'')).join('')
}
$('#links').onclick=e=>{
 const b=e.target.closest('button');if(!b||b.disabled)return
 if(b.dataset.anchor){if(narrow.matches)side(true);frame.contentDocument.getElementById(b.dataset.anchor).scrollIntoView();return}
 go(+b.dataset.index)
}
$('#brand').onclick=()=>go(0)
function display(title,html){
 $('#heading').textContent=title;content.innerHTML=html
 if(narrow.matches)side(true)
 panel.showModal()
}
$('#close').onclick=()=>panel.close()

$('#profile').onclick=()=>parent.location.assign('/settings')
$('#settings').onclick=()=>{
 display('Einstellungen','<h3>Leitfarbe für alle Bereiche</h3><div class="options">'+Object.entries(themes).map(([k,[name,c]])=>'<button data-theme="'+k+'" aria-pressed="'+(k===theme)+'"><i class="swatch" style="background:'+c+'"></i>'+name+'</button>').join('')+'</div>')
 content.querySelectorAll('button').forEach(b=>b.onclick=()=>{
  theme=b.dataset.theme;pref('theme',theme);applyTheme()
  content.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',el===b))
 })
}

function applyTheme(){document.documentElement.style.setProperty('--a',themes[theme][1]);frame?.contentWindow?.deskTheme?.(theme)}
const routes=["/","/daily-sheet","/watchlist","/trades","/analysis","/journal","/tracking","/archiv"]
index=Number(document.currentScript.dataset.page)
window.closedSide=()=>isSidebarClosed()||narrow.matches
window.activeTheme=()=>theme
window.changeDeskTheme=key=>{if(Object.hasOwn(themes,key)){theme=key;pref('theme',theme);applyTheme()}}
window.sessionData=session
window.bookIcon=icon(5)
function go(i){
 if(routes[i])parent.location.assign(routes[i])
}
$('#depot').onclick=()=>parent.location.assign('/settings')
$('#search').onclick=()=>{
 display('Suche','')
 window.deskSearch(content,names,i=>(path=>window.parent.location.assign(path))(routes[i]),path=>window.parent.location.assign(path),[])
}
updateSide();applyTheme();nav()
const wait=setTimeout(()=>{$('#loader').hidden=false},320)
// Both header galleries keep the last decoded image visible during navigation.
window.createHeaderLoader=(doc,scenes)=>{
 const pictures=Array.from(doc.querySelectorAll('header img[data-later]'))
 let sequence=0
 return async index=>{
  const request=++sequence
  for(let offset=0;offset<pictures.length;offset++){
   const current=(index+offset)%pictures.length
   const image=pictures[current]
   if(!image.hasAttribute('src'))image.src=image.dataset.later
   try{await image.decode()}catch{
    if(request!==sequence)return
    image.removeAttribute('src')
    continue
   }
   if(request!==sequence)return
   pictures.forEach((el,k)=>el.classList.toggle('shown',current===k))
   const label=doc.createElement('small')
   label.textContent='MOTIV '+(current+1)+' / '+scenes.length
   doc.querySelector('#caption').replaceChildren(label,scenes[current])
   return current
  }
  doc.querySelector('#caption').textContent='Bild nicht verfügbar'
 }
}
async function load(){
 const endpoint={2:'/desk-data/watch',3:'/desk-data/positions',4:'/desk-data/waves'+location.search,6:'/desk-data/summary'}[index]
 const quotes=index===2?fetch('/api/sparklines?closes=1',{signal:AbortSignal.timeout(12000)})
  .then(r=>r.ok?r.json():null).catch(()=>null):null
 async function read(url,as){
  const res=await fetch(url)
  if(!res.ok)throw Error()
  return res[as]()
 }
 const [html,model]=await Promise.all([read(index+'-content.html','text'),endpoint&&read(endpoint,'json')])
 if(index===2){
  session.watchPending=true
  let sparks={}
  const items=Array.isArray(model)?model:model.items
  const sections=new Map((model.titles||[]).map(title=>[title,[]]))
  for(const s of items){
    if(!sections.has(s.section))sections.set(s.section,[])
    sections.get(s.section).push(s.id)
  }
  session.layout=[...sections].map(([title,ids])=>({title,ids,...(Object.hasOwn(model.parents||{},title)?{parent:model.parents[title]}:{})}))
  session.revision=model.revision
  session.editable=!!model.editable
  function groupRows(){
    const rows=new Map()
    for(const s of items){
      const q=sparks[s.id],ok=q?.status==='ok'
      const info=ok?[s.market,q.approximate?'Näherung':'',new Date(q.quotedAt*1000).toLocaleString('de-DE')].filter(Boolean).join(' · '):s.market
      rows.set(s.id,[s.ticker,s.name,ok?q.last.toLocaleString('de-DE'):'—',q?.currency||'',ok?q.changePct:null,info,q?.closes,s.id])
    }
    return session.layout.map(g=>[g.title,g.ids.map(id=>rows.get(id))])
  }
  session.acceptLayout=(layout,revision)=>{
    session.layout=layout
    session.revision=revision
    session.watch=groupRows()
  }
  session.watch=groupRows()
  quotes.then(result=>{
   session.watchPending=false
   session.watchFailed=!result?.sparks
   if(result?.sparks){sparks=result.sparks;session.watch=groupRows()}
   frame?.contentWindow?.refreshWatch?.()
  })

 }
 if(index===3){
  const {rows:entries,accounts}=model
  const rows=entries.filter(entry=>entry.status==='geplant'||entry.status==='aktiv')
  session.trades=rows
  session.accounts=accounts
  $('#depot').onclick=()=>{
   display('Depot für Trades','<div class="options"></div>')
   for(const a of [{id:'all',name:'Alle Depots'},...accounts]){
    const b=document.createElement('button')
    b.textContent=a.name+' · '+rows.filter(t=>a.id==='all'||t.portfolioId===a.id).length
    b.setAttribute('aria-pressed',account===a.id)
    b.onclick=()=>{
     account=a.id
     $('#depot').innerHTML=icon(10)
     $('#depot').append(a.name)
     frame.contentWindow.deskAccount(a.id)
     panel.close()
    }
    content.firstChild.append(b)
   }
  }
 }
 window.tradeMark=function mark(symbol){
 const n=Array.from(symbol).reduce((a,c)=>a+c.codePointAt(0),0)%6+3
 return '<svg class="mark" aria-hidden="true" viewBox="0 0 40 40">'+Array.from({length:n},(_,i)=>'<ellipse cx="20" cy="12" rx="5" ry="9" transform="rotate('+360*i/n+' 20 20)"/>').join('')+'</svg>'
}
 if(index===4){
  session.waves=model
 }
 if(index===6){
  session.summary=model
  const groups=new Map()
  for(const a of session.summary.accounts){
   const key=a.kind+':'+(a.currency||a.name)
   if(!groups.has(key))groups.set(key,{label:(a.kind==='demo'?'Demo':'Echtgeld')+' · '+(a.currency||'ohne Währung'),names:[],count:0})
   const group=groups.get(key)
   group.names.push(a.name)
   group.count+=a.changes.filter(x=>x.result!=null).length+(a.incomplete?.length||0)
  }
  session.summary.groups=[...groups.values()].sort((a,b)=>b.count-a.count)
  window.activePage=()=>frame.contentWindow
  window.setDepot=v=>{account=v;$('#depot').innerHTML=icon(10);$('#depot').append(v==='all'?'Alle Depots':v)}
  $('#depot').onclick=()=>{
   display('Depot für die Auswertung','<div class="options"></div>')
   for(const v of [...session.summary.groups.filter(g=>g.names.length>1).map(g=>g.label),...session.summary.accounts.map(a=>a.name)]){
    const b=document.createElement('button');b.textContent=v==='all'?'Alle Depots':v
    b.setAttribute('aria-pressed',account===v)
    b.onclick=()=>{frame.contentWindow.deskAccount(v);panel.close()}
    content.firstChild.append(b)
   }
  }
 }
 frame=document.createElement('iframe')
 frame.title=names[index]
 frame.className='incoming'
 frame.onload=()=>{
  clearTimeout(wait)
  $('#loader').hidden=true
  frame.classList.remove('incoming')
 }
 frame.srcdoc=html
 $('#stage').append(frame)
}
load().catch(()=>{
 clearTimeout(wait)
 $('#loader').hidden=true
 display('Ladefehler','<p>Bitte Seite neu laden.</p>')
})
window.onbeforeunload=e=>{if(frame?.contentWindow?.deskDirty?.()){e.preventDefault();e.returnValue=true}}