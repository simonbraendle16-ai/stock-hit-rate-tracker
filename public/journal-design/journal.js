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
let theme=Object.hasOwn(themes,pref('theme'))?pref('theme'):'mint',frame,index=-1
const narrow=matchMedia('(max-width:1050px)'),panel=$('#panel'),content=$('#content')
const session={pause:{},journal:[],trades:null}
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
function canLeave(){return !frame?.contentWindow?.deskDirty?.()||confirm('Ungespeicherte Eingaben verwerfen und den Bereich wechseln?')}
function display(title,html){
 $('#heading').textContent=title;content.innerHTML=html
 if(narrow.matches)side(true)
 panel.showModal()
}
$('#close').onclick=()=>panel.close()

$('#settings').onclick=()=>{
 display('Einstellungen','<h3>Leitfarbe für alle Bereiche</h3><div class="options">'+Object.entries(themes).map(([k,[name,c]])=>'<button data-theme="'+k+'" aria-pressed="'+(k===theme)+'"><i class="swatch" style="background:'+c+'"></i>'+name+'</button>').join('')+'</div>')
 content.querySelectorAll('button').forEach(b=>b.onclick=()=>{
  theme=b.dataset.theme;pref('theme',theme);applyTheme()
  content.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',el===b))
 })
}
function applyTheme(){document.documentElement.style.setProperty('--a',themes[theme][1]);frame?.contentWindow?.deskTheme?.(theme)}
const moods=['Ruhig','Zuversichtlich','Unruhig','Erschöpft','Nachdenklich','Zufrieden','Unsicher','Andere'],topics=['Konzentration','Geduld','Erwartungen','Pausen','Selbstvertrauen','Routinen','Andere'];
const examples=[],lessons=['Wenn ich mir Zeit nehme, kann ich meine Gedanken besser sortieren.','Ich darf meine Meinung ändern, wenn ich etwas dazulerne.','Nach einem Spaziergang sehe ich klarer, was mich beschäftigt.','Es hilft mir, aufzuschreiben, was ich noch nicht weiß.','Ich muss nicht auf jede Frage sofort eine Antwort haben.','Ein ruhiger Anfang macht für mich einen Unterschied.'];
[5,7,4,9,6,8,5,9,12,8,10,7].forEach((n,m)=>{for(let i=0;i<n;i++){let k=examples.length;examples.unshift({month:m,feeling:moods[[0,1,2,0,3,1,0,2,0,1][(k*7)%10]],theme:topics[[0,1,2,3,1,2,0,1,0,0][(k*3)%10]],lesson:i===0?lessons[m%6]:'',type:['Erkenntnis','Grundüberzeugung','Wichtiger Gedanke'][m%3]})}});

window.journalSamples=examples
window.sessionData=session
window.closedSide=()=>isSidebarClosed()||narrow.matches
window.activeTheme=()=>theme
index=5
nav()
updateSide()
applyTheme()
const routes=['/','/daily-sheet','/watchlist','/trades','/analysis','/journal','/tracking','/archiv']
function visit(path){if(canLeave())window.parent.location.assign(path)}
$('#links').onclick=e=>{
 const b=e.target.closest('button')
 if(b && b.dataset.index!=='5')visit(routes[Number(b.dataset.index)])
 else if(b && narrow.matches)side(true)
}
$('#brand').onclick=()=>visit('/')
$('#profile').onclick=()=>visit('/settings')
$('#depot').onclick=()=>display('Alle Depots','<p>Das Journal zeigt deine persönlichen Einträge.</p>')
$('#search').onclick=()=>{
 display('Suche','')
 window.deskSearch(content,names,i=>(visit)(routes[i]),visit,[['Journaleinträge',()=>visit('/journal?entries=1')]])
}
window.addEventListener('beforeunload',event=>{
 if(frame?.contentWindow?.deskDirty?.()){event.preventDefault();event.returnValue=true}
})
async function loadJournal(){
 try{
  const result=await fetch('/journal/personal?results=1',{cache:'no-store',signal:AbortSignal.timeout(12000)})
  if(!result.ok)throw Error()
  const entries=await result.json()
  if(!Array.isArray(entries))throw Error()
  session.journal=entries
  return true
 }catch{return false}
}
window.journalReady=loadJournal()
function load(){
 frame=document.createElement('iframe')
 frame.title='Journal'
 frame.src='view.html'
 if(new URLSearchParams(location.search).has('write')){
   window.finishWriter=saved=>{
     if(typeof window.frameElement?.finishWriter==='function')window.frameElement.finishWriter(saved)
     else window.top.location.assign('/journal?tradeId='+Number(new URLSearchParams(location.search).get('write')))
   }
   document.body.append(frame)
   frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:9999;border:0'
 }else $('#stage').append(frame)
}
load()