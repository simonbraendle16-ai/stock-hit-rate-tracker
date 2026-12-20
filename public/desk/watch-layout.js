const watchState=parent.sessionData
let pending=false,drag=null,marked=null,editing=null
window.deskDirty=()=>pending
const dialog=$('arrange')
const message=text=>{$('layoutStatus').textContent=text}
const chosen=new Set()
const pathName=g=>g.parent?g.parent+' › '+g.title:g.title
const siblings=(groups,parent)=>groups.filter(g=>g.parent===parent)
const childrenOf=name=>watchState.layout.filter(g=>g.parent===name)
function orderTabs(groups,source,parent,position,title){
 const rest=structuredClone(groups)
 const tab=source?rest.splice(source.group,1)[0]:{ids:[]}
 const children=rest.filter(g=>g.parent===tab.title&&tab.title)
 const remaining=rest.filter(g=>!children.includes(g))
 const peers=siblings(remaining,parent)
 const before=peers[position]
 const at=before?remaining.indexOf(before):parent?remaining.findIndex(g=>g.title===parent)+1+peers.length:remaining.length
 remaining.splice(at,0,{title,ids:tab.ids,...(parent?{parent}:{})},...children.map(g=>({...g,parent:title})))
 return remaining
}
function moveValues(groups,ids,target,position){
 const next=groups.map(g=>({...g,ids:g.ids.filter(id=>!ids.includes(id))}))
 next[target].ids.splice(position,0,...ids)
 return next
}
function selection(){
 $('bulkMove').hidden=$('clearChoice').hidden=!chosen.size
 $('bulkMove').textContent=chosen.size+' verschieben'
}
function selectValue(row,id,symbol){
 const box=document.createElement('input')
 box.type='checkbox';box.checked=chosen.has(id)
 box.setAttribute('aria-label',symbol+' auswählen')
 box.onclick=e=>e.stopPropagation()
 box.onkeydown=e=>e.stopPropagation()
 box.onchange=()=>{box.checked?chosen.add(id):chosen.delete(id);selection()}
 row.append(box)
}
function origin(source){
 const ids=chosen.has(source.id)?watchState.layout.flatMap(g=>g.ids.filter(id=>chosen.has(id))):[source.id]
 return {...source,ids,y:scrollY,x:scrollX}
}
$('bulkMove').onclick=()=>{
 const id=chosen.values().next().value
 if(id)arrange({id,group:watchState.layout.findIndex(g=>g.ids.includes(id))})
}
$('clearChoice').onclick=()=>{chosen.clear();selection();render()}
function refreshCategories(){
 const selected=$('category').value
 $('category').replaceChildren(new Option('Alle Kategorien',''))
 for(const [title] of data)$('category').add(new Option(title,title))
 if(data.some(([name])=>name===selected))$('category').value=selected
}
async function saveLayout(groups,show,source){
 if(pending)return
 if(JSON.stringify(groups)===JSON.stringify(watchState.layout))return
 pending=true
 message('Speichern …')
 try{
   const res=await fetch('/desk-data/watch',{method:'PATCH',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({revision:watchState.revision,before:watchState.layout,groups})})
   if(!res.ok){
     message(res.status===409?'Watchlist wurde inzwischen geändert. Bitte neu laden.':'Nicht gespeichert. Bitte erneut versuchen.')
     return
   }
   const result=await res.json()
   watchState.acceptLayout(groups,result.revision)
   data=watchState.watch
   refreshCategories()
   if(source?.id!=null){
     source.ids.forEach(id=>chosen.delete(id))
     selection()
   }
   if(show){
     folded.delete(groups.find(g=>g.title===show)?.parent)
     folded.delete(show)
     $('query').value=''
     $('category').value=''
   }
   render()
   if(show){
     const tab=[...$('groups').children].find(el=>el.dataset.title===show)
     tab?.scrollIntoView({block:'nearest'})
   }
   message(source?.id!=null?source.ids.length+' verschoben · '+pathName(groups.find(g=>g.ids.includes(source.id))):'Watchlist gespeichert.')
   if(source)scrollTo({left:source.x,top:source.y,behavior:'instant'})
 }catch{message('Speichern nicht bestätigt. Bitte neu laden.')}
 finally{pending=false}
}
function positions(){
 const field=$('tabPosition')
 field.replaceChildren()
 const groups=watchState.layout
 const moving=editing?.id!=null
 const choices=moving?groups[Number($('tabTarget').value)].ids.filter(id=>!editing.ids.includes(id)):siblings(groups,$('tabParent').value||undefined).filter(g=>g!==groups[editing?.group])
 const names=new Map(data.flatMap(([,rows])=>rows.map(r=>[r[7],r[0]+' · '+r[1]])))
 choices.forEach((v,i)=>field.add(new Option('Vor '+(moving?names.get(v):v.title),String(i))))
 field.add(new Option('Am Ende',String(choices.length)))
 const same=moving&&editing.ids.length===1&&Number($('tabTarget').value)===editing.group
 field.value=String(same?groups[editing.group].ids.indexOf(editing.id):!moving&&editing?.group!=null&&groups[editing.group].parent===($('tabParent').value||undefined)?siblings(groups,groups[editing.group].parent).indexOf(groups[editing.group]):choices.length)
}
function arrange(source,under){
 if(pending)return
 editing=source?origin(source):null
 const moving=source?.id!=null
 const group=watchState.layout[source?.group]
 $('arrangeTitle').textContent=moving?editing.ids.length+' verschieben':source?'Reiter bearbeiten':under?'Neuer Unterreiter':'Neuer Reiter'
 const parentField=$('tabParent')
 parentField.replaceChildren(new Option('Hauptreiter',''))
 for(const g of siblings(watchState.layout,undefined))if(g!==group)parentField.add(new Option('Unter '+g.title,g.title))
 parentField.value=under||group?.parent||''
 $('labelParent').hidden=moving||!!(group&&childrenOf(group.title).length)
 $('labelName').hidden=moving
 $('tabName').value=moving?'':group?.title||''
 $('tabName').required=!moving
 $('labelTarget').hidden=!moving
 $('tabTarget').replaceChildren()
 watchState.layout.forEach((g,i)=>$('tabTarget').add(new Option(pathName(g),String(i))))
 if(moving)$('tabTarget').value=String(source.group)
 $('removeTab').hidden=!source||moving||group.ids.length>0||childrenOf(group.title).length>0
 $('tabError').textContent=''
 positions()
 dialog.showModal()
}
$('tabParent').onchange=positions
$('tabTarget').onchange=positions
$('newTab').hidden=!watchState.editable
$('newTab').onclick=()=>arrange(null)
$('removeTab').onclick=()=>{
 if(!editing||editing.id!=null||childrenOf(watchState.layout[editing.group].title).length||watchState.layout[editing.group].ids.length)return
 dialog.close()
 void saveLayout(watchState.layout.filter((_,i)=>i!==editing.group))
}
$('cancelTab').onclick=()=>dialog.close()
$('arrangeForm').onsubmit=e=>{
 e.preventDefault()
 const groups=watchState.layout, position=Number($('tabPosition').value)
 const target=Number($('tabTarget').value)
 let next,show
 if(editing?.id!=null){
   next=moveValues(groups,editing.ids,target,position)
 }else{
   const title=$('tabName').value.trim()
   if(!title||groups.some((g,i)=>i!==editing?.group&&g.title.toLowerCase()===title.toLowerCase())){
     $('tabError').textContent='Bitte einen freien Namen eingeben.'
     return
   }
   next=orderTabs(groups,editing,$('tabParent').value||undefined,position,title)
   show=title
 }
 dialog.close()
 void saveLayout(next,show,show?null:editing)
}
function clearMark(){
 marked?.classList.remove('dropBefore','dropAfter','dropInside')
 marked=null
}
function movable(el,group,id,label){
 if(!watchState.editable)return
 const source={group,id}
 const handle=document.createElement('button')
 handle.type='button'
 handle.className='moveHandle'
 handle.textContent='⠿'
 handle.title=label+' · Ziehen oder zum Verschieben anklicken'
 handle.setAttribute('aria-label',label+' verschieben')
 handle.onclick=e=>{e.stopPropagation();arrange(source)}
 handle.onkeydown=e=>e.stopPropagation()
 const host=id==null?el.parentNode:el
 host.append(handle)
 const begin=e=>{
   if(pending){e.preventDefault();return}
   drag=origin(source)
   e.dataTransfer.effectAllowed='move'
   e.dataTransfer.setData('text/plain',label)
 }
 function end(){
   clearMark();drag=null
   if(data!==watchState.watch)window.refreshWatch()
 }
 for(const node of [el,handle]){
   node.draggable=true
   node.ondragstart=begin
   node.ondragend=end
 }
 function hover(e){
   if(!drag||pending)return
   if(drag.id==null&&(id!=null||watchState.layout[drag.group].parent!==watchState.layout[group].parent))return
   if(id!=null&&drag.ids.includes(id))return
   e.preventDefault()
   e.stopPropagation()
   clearMark()
   const bounds=el.getBoundingClientRect()
   const after=e.clientY>bounds.top+bounds.height/2
   const inside=drag.id!=null&&id==null
   marked=el
   el.classList.add(inside?'dropInside':after?'dropAfter':'dropBefore')
   if(e.type!=='drop')return
   const groups=watchState.layout
   const moved=drag
   let next
   if(moved.id==null){
     const tab=groups[moved.group]
     if(moved.group===group){end();return}
     const peers=siblings(groups,tab.parent).filter(g=>g!==tab)
     next=orderTabs(groups,moved,tab.parent,peers.indexOf(groups[group])+Number(after),tab.title)
   }else{
     const ids=groups[group].ids.filter(x=>!moved.ids.includes(x))
     next=moveValues(groups,moved.ids,group,inside?ids.length:ids.indexOf(id)+Number(after))
   }
   end()
   void saveLayout(next,null,moved)
 }
 handle.ondragover=hover
 handle.ondrop=hover
 el.ondragover=hover
 el.ondrop=hover
 el.ondragleave=e=>{if(!el.contains(e.relatedTarget))clearMark()}
}