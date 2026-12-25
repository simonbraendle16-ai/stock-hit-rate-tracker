'use strict'
const $=s=>document.querySelector(s)
const {docs,labels,icon,colors,go}=parent.archiveModel()
const newNotes=new Map()
const byId=new Map(docs.map(d=>[d.id,d]))
const reader=$('#reader'),scrollBox=$('#scroll'),query=$('#query'),cards=$('#cards')
const viewer=parent.installViewer(document,reader)
window.deskSide=hide=>document.body.classList.toggle('closed',hide)
window.deskTheme=key=>document.documentElement.style.setProperty('--a',colors[key][1])
window.deskSide(parent.closedSide());window.deskTheme(parent.activeTheme())
const slides=[...document.querySelectorAll('header img')]
let scene=Math.floor(Math.random()*2),timer,paused=parent.sessionData.pause[7]??matchMedia('(prefers-reduced-motion: reduce)').matches
function show(i){
 scene=(i+2)%2
 slides.forEach((s,j)=>s.classList.toggle('shown',j===scene))
 clearTimeout(timer)
 if(!paused&&!reader.open&&!document.hidden)timer=setTimeout(()=>show(scene+1),10000)
 const b=$('#pause')
 b.textContent=paused?'▶':'Ⅱ'
 b.title=b.ariaLabel=paused?'Bildwechsel fortsetzen':'Bildwechsel pausieren'
}
$('#prev').onclick=()=>show(scene-1)
$('#next').onclick=()=>show(scene+1)
$('#pause').onclick=()=>{parent.sessionData.pause[7]=paused=!paused;show(scene)}
document.addEventListener('visibilitychange',()=>show(scene))
window.deskArrow=key=>{if(!reader.open)show(scene+(key==='ArrowLeft'?-1:1))}
show(scene)
function el(tag,text,cls){
 const node=document.createElement(tag)
 if(text!=null)node.textContent=text
 if(cls)node.className=cls
 return node
}
function button(label,fn,cls){
 const b=el('button',label,cls);b.type='button';b.onclick=fn;return b
}
let tab=0,limit=24,selected=null,stack=[],url=null
const filters=['from','until','image','linked'].map(id=>$('#'+id))
const [from,until,imageOnly,linked]=filters
$('#find').insertAdjacentHTML('afterbegin',icon(9))
$('#filter').insertAdjacentHTML('afterbegin',icon(11))
$('#filter').onclick=()=>{
 const hidden=$('#filters').hidden=!$('#filters').hidden
 $('#filter').setAttribute('aria-expanded',!hidden)
}
$('#filters').onsubmit=e=>e.preventDefault()
$('#filters').oninput=query.oninput=()=>render(true)
const tabs=labels.map((label,i)=>{
 const b=button(label,()=>{tab=i;render(true)})
 b.id='tab'+i;b.setAttribute('role','tab');b.setAttribute('aria-controls','cards')
 $('#tabs').append(b);return b
})
document.addEventListener('keydown',e=>{
 if(reader.open||e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input,textarea,select'))return
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return
 e.preventDefault()
 if(tabs.includes(e.target)){
  const b=tabs[(tab+(e.key==='ArrowRight'?1:-1)+3)%3];b.click();b.focus()
 }else window.deskArrow(e.key)
})
function highlight(node,text,q){
 const start=q?text.toLowerCase().indexOf(q):-1
 if(start<0){node.textContent=text;return}
 const cut=node.className==='snippet'?Math.max(0,start-42):0
 node.append((cut?'…':'')+text.slice(cut,start),el('mark',text.slice(start,start+q.length)),text.slice(start+q.length))
}
function card(d,q){
 const b=button('',()=>openDoc(d),'card')
 b.dataset.id=d.id
 const emblem=el('span',null,'emblem')
 emblem.innerHTML=d.kind===2?parent.tradeMark(d.symbol):icon(d.kind===0?4:5)
 const title=el('strong'),meta=el('small'),excerpt=el('span',null,'snippet')
 highlight(title,d.title,q);highlight(meta,d.dateLabel+'   ·   '+d.subtitle,q);highlight(excerpt,d.text,q)
 const foot=el('span','Lesen  ↗','foot')
 if(d.image)foot.insertAdjacentHTML('beforeend','<svg viewBox="0 0 24 24" aria-label="Mit Bild"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m4 18 5-4 3 2 4-5 5 6"/></svg>')
 if(d.links.length)foot.insertAdjacentHTML('beforeend','<svg viewBox="0 0 24 24" aria-label="Verknüpft"><path d="M10 14 14 10M9 10l5-5a4 4 0 0 1 6 6l-4 4M15 14l-5 5a4 4 0 0 1-6-6l4-4"/></svg>')
 b.append(emblem,title,meta,excerpt,foot);return b
}
function render(reset=false,target=null){
 if(reset)limit=24
 const q=query.value.trim().toLowerCase()
 const hits=docs.filter(d=>q.split(/\s+/).every(word=>d.search.includes(word))&&(!from.value||d.date>=from.value)&&(!until.value||d.date<=until.value)&&(!imageOnly.checked||d.image)&&(!linked.checked||d.links.length))
 const list=hits.filter(d=>d.kind===tab)
 if(target){
  const index=list.indexOf(target)
  if(index>=0)limit=24*(1+Math.floor(index/24))
 }
 tabs.forEach((b,i)=>{
  b.replaceChildren(labels[i],el('span',hits.filter(d=>d.kind===i).length))
  b.setAttribute('aria-selected',tab===i);b.tabIndex=i===tab?0:-1
 })
 const chips=$('#chips');chips.replaceChildren()
 filters.forEach((f,i)=>{
  if(i<2?!f.value:!f.checked)return
  const label=['Ab ','Bis ','Mit Bild','Mit Verknüpfung'][i]+(i<2?f.value.split('-').reverse().join('.'):'')
  chips.append(button(label+' ×',()=>{if(i<2)f.value='';else f.checked=false;render(true)}))
 })
 if(chips.childElementCount)chips.append(button('Filter zurücksetzen',()=>{$('#filters').reset();render(true)}))
 cards.setAttribute('aria-labelledby',tabs[tab].id)
 cards.replaceChildren(...list.slice(0,limit).map(d=>card(d,q)))
 $('#more').hidden=list.length<=limit
 $('#status').textContent=parent.loadFailed?'Dokumente konnten nicht geladen werden. Bitte neu laden.':from.value&&until.value&&from.value>until.value?'Das Enddatum liegt vor dem Beginn.':list.length?'':hits.length?'Keine Treffer in diesem Bereich. Wähle einen anderen Reiter.':'Keine Treffer. Ändere die Suche oder entferne einen Filter.'
}
$('#more').onclick=()=>{const first=limit;limit+=24;render();cards.children[first]?.focus({preventScroll:true})}
function dispose(){if(url)URL.revokeObjectURL(url);url=null;$('#picture').removeAttribute('src')}
function openDoc(d,previous){
 if(reader.open&&!previous)stack.push({doc:selected,top:scrollBox.scrollTop,expanded:!!$('#relations details')?.open})
 selected=d;dispose()
 $('#back').hidden=!stack.length
 $('#kind').textContent=labels[d.kind]
 $('#heading').textContent=d.title
 $('#meta').textContent=d.dateLabel+' · '+d.subtitle
 $('#copy').textContent=d.text
 $('#viewer').hidden=!d.image
 if(d.image){
  viewer.resetZoom()
  $('#picture').src=typeof d.image==='string'?d.image:(url=URL.createObjectURL(d.image))
 }
 $('#source').hidden=!d.original
 $('#source').textContent='Zum Original ↗'
 $('#source').onclick=()=>go([4,5,3][d.kind],{key:d.original})
 const rel=$('#relations');rel.replaceChildren()
 if(d.kind===2 && /^t[1-9]\d*$/.test(d.id)){
  const id=Number(d.id.slice(1))
  const existing=d.links.filter(key=>byId.get(key)?.kind===1).length
  const label=()=>'Trade-Akte öffnen ('+(existing+(newNotes.get(id)||0))+')'
  const overview=button(label(),()=>top.location.assign('/journal?tradeId='+id),'related')
  const saved=()=>{
   newNotes.set(id,(newNotes.get(id)||0)+1)
   overview.textContent=label()
  }
  rel.append(button('Eintrag schreiben',()=>writeTrade(id,saved),'related'),overview)
 }
 if(d.kind!==2){
  const key=d.links.find(k=>/^t[1-9]\d*$/.test(k))
  if(key)rel.append(button('Trade-Akte #'+key.slice(1),()=>top.location.assign('/journal?tradeId='+key.slice(1)),'related'))
 }
 const direct=d.links.map(id=>byId.get(id)).filter(Boolean)
 const same=d.symbol?docs.filter(x=>x.symbol===d.symbol&&x!==d&&!d.links.includes(x.id)):[]
 function row(x){
  const b=button('',()=>openDoc(x),'related')
  b.append(el('span',x.title),el('small',labels[x.kind]+' · '+x.dateLabel),el('span','↗'));return b
 }
 if(direct.length)rel.append(el('h3','Direkt verknüpft'),...direct.map(row))
 if(same.length){
  const details=el('details');details.open=!!previous?.expanded
  details.append(el('summary','Weitere Einträge zu '+d.symbol+' ('+same.length+')'),...same.map(row));rel.append(details)
 }
 if(!reader.open){reader.showModal();show(scene)}
 $('#close').focus({preventScroll:true});scrollBox.scrollTop=previous?.top||0
}
$('#back').onclick=()=>{const prev=stack.pop();if(prev)openDoc(prev.doc,prev)}
$('#close').onclick=()=>reader.close()
reader.oncancel=e=>{if(reader.classList.contains('large')){e.preventDefault();viewer.enlarge()}}
reader.onclose=()=>{stack=[];dispose();show(scene)}
window.deskTarget=({key,q})=>{
 const d=byId.get(key);if(!d)return
 tab=d.kind;query.value=q||''
 render(true,d)
 const b=cards.querySelector('[data-id="'+CSS.escape(key)+'"]')
 b?.scrollIntoView({block:'center'});b?.focus({preventScroll:true});openDoc(d)
}
render()


if(location.hash)window.deskTarget({key:location.hash.slice(1)})
