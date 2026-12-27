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


const narrow=matchMedia('(max-width:1050px)')
const home=$('desk-overview'), panel=$('#panel'), content=$('#content')
let selected=0, view=null

function pref(key,value){
  try{
    if(value===undefined)return localStorage.getItem('desk.'+key)
    localStorage.setItem('desk.'+key,String(value))
  }catch{ /* Lokale Ablage kann im Dateimodus deaktiviert sein. */ }
}
let theme=Object.hasOwn(themes,pref('theme'))?pref('theme'):'mint'

function applyLook(){
  document.documentElement.style.setProperty('--a',themes[theme][1])
  home.dataset.color=theme
  const doc=view?.contentDocument
  if(!doc?.body)return
  const color=themes[theme][1]
  doc.body.dataset.color=theme
  doc.body.classList.toggle('closed',home.hasAttribute('closed'))
  for(const node of [doc.documentElement,doc.body]){
    for(const prop of ['--accent','--a','--c0'])node.style.setProperty(prop,color)
  }
}

function side(hide){
  document.body.classList.toggle('closed',hide)
  $('#rail').inert=hide
  $('#toggle').setAttribute('aria-expanded',String(!hide))
  $('#toggle').setAttribute('aria-label','Seitenleiste '+(hide?'öffnen':'schließen'))
  home.toggleAttribute('closed',hide||narrow.matches)
  applyLook()
}
function adapt(){side(narrow.matches||pref('closed')==='true')}
narrow.addEventListener('change',adapt)
;['toggle','search','depot','settings','profile'].forEach((id,k)=>$('#'+id).insertAdjacentHTML('afterbegin',icon(8+k)))
$('#toggle').onclick=()=>{
  const hide=!$('#rail').inert
  side(hide)
  if(!narrow.matches)pref('closed',hide)
  if(!hide&&narrow.matches)$('#links [aria-current=page]')?.focus()
}

function display(title){
  $('#heading').textContent=title
  content.replaceChildren()
  if(narrow.matches)side(true)
  panel.showModal()
}
function textLine(value,tag='p'){
  const el=document.createElement(tag);el.textContent=value;content.append(el)
  return el
}
$('#close').onclick=()=>panel.close()
$('#profile').onclick=()=>window.parent.location.assign('/settings')
$('#depot').onclick=()=>{
  display('Alle Depots')
  textLine('Die Aktivität zählt deine erfassten Dokumente in allen Depots.')
}
$('#settings').onclick=()=>{
  display('Einstellungen')
  textLine('Leitfarbe für alle Bereiche','h3')
  const box=textLine('','div');box.className='options'
  for(const [key,[label,color]] of Object.entries(themes)){
    const btn=document.createElement('button')
    btn.dataset.theme=key
    btn.textContent=label
    const swatch=document.createElement('i');swatch.className='swatch';swatch.style.background=color;btn.prepend(swatch)
    btn.setAttribute('aria-pressed',String(theme===key))
    btn.onclick=()=>{
      theme=key;pref('theme',key);applyLook()
      for(const item of box.children)item.setAttribute('aria-pressed',String(item===btn))
    }
    box.append(btn)
  }
}

home.addEventListener('day-summary',event=>{
  const {title,labels,values,sum}=event.detail
  display(title)
  textLine('Tagesaktivität','h3')
  textLine(labels.map((label,i)=>label+' · '+values[i]).join('\n'))
  textLine('Gesamt · '+sum,'strong')
})

function nav(){
  $('#links').innerHTML=names.map((name,i)=>
    ([1,3,6].includes(i)?'<hr>':'')+'<button data-index="'+i+'" '+
    (selected===i?'class="current" aria-current="page"':'')+'>'+icon(i)+name+'</button>'+
    (!selected&&!i?'<button class="sub" data-anchor="activity">Aktivität</button><button class="sub" data-anchor="banner">Monatsrückblick</button>':'')
  ).join('')
}
function go(i,anchor) {
  panel.close()
  if(narrow.matches)side(true)
  if(i===0){home.jump(anchor||'home');return}
  const path=['/','/daily-sheet','/watchlist','/trades','/analysis','/journal','/tracking','/archiv'][i]
  if(path)window.parent.location.assign(path)
}
$('#brand').onclick=()=>go(0)
$('#links').onclick=e=>{
  const button=e.target.closest('button')
  if(button)go(Number(button.dataset.index||0),button.dataset.anchor)
}

$('#search').onclick=()=>{
 display('Suche','')
 window.deskSearch(content,names,go,path=>window.parent.location.assign(path),[['Aktivität',()=>go(0,'activity')],['Monatsrückblick',()=>go(0,'banner')]])
}
document.addEventListener('keydown',e=>{
  if(panel.open||e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented)return
  if(e.key==='Escape'&&narrow.matches&&!$('#rail').inert){side(true);$('#toggle').focus();return}
  if(!selected&&['ArrowLeft','ArrowRight'].includes(e.key))home.move(e.key==='ArrowRight'?1:-1)
})
history.scrollRestoration='manual'
adapt();nav()

function showTutorial(){
  display('Dein erster Tag im Desk')
  panel.scrollTop=0
  textLine('Hier hältst du fest, was du vorhattest, was du tatsächlich gehandelt hast und was du daraus lernst. Ein Eintrag im Desk löst keine Order aus.')
  textLine('Fang mit dem Daily Sheet an. Hast du schon einen Trade gemacht? Dann geh direkt zu „Trades“ und ergänze danach im Journal, wie du entschieden hast.')
  textLine('Daten sparen','h3')
  textLine('Beim Öffnen und Aktualisieren lädt der Desk Bilder und Daten. Sobald du fertig bist, warte auf die Speicherbestätigung und schließe den Tab oder die App ganz. Lass sie nicht im Hintergrund offen.')
  textLine('Was mache ich wo?','h3')
  const pages=[
    'Im Kalender siehst du, an welchen Tagen du etwas eingetragen hast. Wähle einen Tag für die Details. Die Aktivität zählt Einträge über alle Depots hinweg.',
    'Halte vor dem Handel fest, wie du dich heute fühlst. So kannst du später nachsehen, wie du in den Tag gestartet bist.',
    'Mit „+ Aktie hinzufügen“ merkst du dir einen Wert, den du beobachten willst. Hier kannst du Ideen sammeln, bevor du einen konkreten Trade planst.',
    'Prüfe zuerst das Depot. Trage für deinen Plan Einstieg, Stopp und Ziel ein. Ergänze nach der Ausführung die tatsächlichen Kurse und beim Abschluss den Ausstieg.',
    'Hier sammelst du Kursbewegungen für deine Wellenanalyse. Vergleiche, wie weit ähnliche Bewegungen liefen und wo sie drehten. Du kannst diesen Bereich am Anfang überspringen.',
    'Wähle den passenden Trade und beschreibe deine Entscheidung. Was lief nach Plan, was würdest du anders machen? Eine ausgelassene Gelegenheit kannst du getrennt als ausgelassenes Setup festhalten.',
    'Wähle einen Zeitraum und prüfe, wie sich dein Kapital entwickelt hat. Vergleiche die Trefferquote mit dem Nettoergebnis. Viele kleine Gewinne können durch einen großen Verlust aufgezehrt werden.',
    'Hier findest du ältere Einträge wieder. Grenze die Suche ein und öffne den gesuchten Eintrag, wenn du eine frühere Entscheidung nachlesen möchtest.'
  ]
  pages.forEach((description,i)=>{
    const row=textLine('','details')
    row.className='tutorial-page'
    const label=document.createElement('summary')
    label.textContent=names[i]
    const body=document.createElement('p')
    body.textContent=description
    row.append(label,body)
  })
  textLine('Über „Tutorial“ in der Seitenleiste der Startseite kannst du diese Anleitung jederzeit nachlesen.')
  textLine('Zum Desk','button').onclick=()=>panel.close()
}
$('#tutorial').onclick=showTutorial
const fromGift=window.parent.location.hash==='#tutorial'
if(fromGift||pref('tutorialSeen')===null){
  showTutorial()
  pref('tutorialSeen','1')
  if(fromGift)window.parent.history.replaceState(window.parent.history.state,'',window.parent.location.pathname+window.parent.location.search)
}