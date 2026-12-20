const watchState=parent.sessionData
let pending=false,drag=null,marked=null,editing=null
window.deskDirty=()=>pending
const dialog=$('arrange')
const message=text=>{$('layoutStatus').textContent=text}
function reorder(groups,source,target,position){
 const next=structuredClone(groups)
 if(source.id==null){
   const [tab]=next.splice(source.group,1)
   next.splice(position,0,tab)
 }else{
   const ids=next[source.group].ids
   ids.splice(ids.indexOf(source.id),1)
   next[target].ids.splice(position,0,source.id)
 }
 return next
}
function refreshCategories(){
 const selected=$('category').value
 $('category').replaceChildren(new Option('Alle Kategorien',''))
 for(const [title] of data)$('category').add(new Option(title,title))
 if(data.some(([name])=>name===selected))$('category').value=selected
}
async function saveLayout(groups,show){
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
   if(show){
     folded.delete(show)
     $('query').value=''
     $('category').value=''
   }
   render()
   if(show){
     const tab=[...$('groups').children].find(el=>el.dataset.title===show)
     tab?.scrollIntoView({block:'nearest'})
   }
   message('Watchlist gespeichert.')
 }catch{message('Speichern nicht bestätigt. Bitte neu laden.')}
 finally{pending=false}
}
function positions(){
 const field=$('tabPosition')
 field.replaceChildren()
 const groups=watchState.layout
 const moving=editing?.id!=null
 const choices=moving?groups[Number($('tabTarget').value)].ids.filter(id=>id!==editing.id):groups.filter((_,i)=>i!==editing?.group)
 const names=new Map(data.flatMap(([,rows])=>rows.map(r=>[r[7],r[0]+' · '+r[1]])))
 choices.forEach((v,i)=>field.add(new Option('Vor '+(moving?names.get(v):v.title),String(i))))
 field.add(new Option('Am Ende',String(choices.length)))
 const same=moving&&Number($('tabTarget').value)===editing.group
 field.value=String(same?groups[editing.group].ids.indexOf(editing.id):!moving&&editing?editing.group:choices.length)
}
function arrange(source){
 if(pending)return
 editing=source
 const moving=source?.id!=null
 const group=watchState.layout[source?.group]
 $('arrangeTitle').textContent=moving?'Instrument verschieben':source?'Reiter bearbeiten':'Neuer Reiter'
 $('labelName').hidden=moving
 $('tabName').value=moving?'':group?.title||''
 $('tabName').required=!moving
 $('labelTarget').hidden=!moving
 $('tabTarget').replaceChildren()
 watchState.layout.forEach((g,i)=>$('tabTarget').add(new Option(g.title,String(i))))
 if(moving)$('tabTarget').value=String(source.group)
 $('removeTab').hidden=!source||moving||group.ids.length>0
 $('tabError').textContent=''
 positions()
 dialog.showModal()
}
$('tabTarget').onchange=positions
$('newTab').hidden=!watchState.editable
$('newTab').onclick=()=>arrange(null)
$('removeTab').onclick=()=>{
 if(!editing||editing.id!=null||watchState.layout[editing.group].ids.length)return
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
   next=reorder(groups,editing,target,position)
   show=groups[target].title
 }else{
   const title=$('tabName').value.trim()
   if(!title||groups.some((g,i)=>i!==editing?.group&&g.title.toLowerCase()===title.toLowerCase())){
     $('tabError').textContent='Bitte einen freien Namen eingeben.'
     return
   }
   next=structuredClone(groups)
   const ids=editing?next.splice(editing.group,1)[0].ids:[]
   next.splice(position,0,{title,ids})
   show=title
 }
 dialog.close()
 void saveLayout(next,show)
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
   drag=source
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
   if(drag.id==null&&id!=null)return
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
   const old=drag.id==null?drag.group:groups[drag.group].ids.indexOf(drag.id)
   let pos=drag.id==null?group:inside?groups[group].ids.length:groups[group].ids.indexOf(id)
   if(after&&!inside)pos++
   if((drag.id==null||drag.group===group)&&old<pos)pos--
   const next=reorder(groups,drag,group,pos)
   const show=drag.id==null?null:groups[group].title
   end()
   void saveLayout(next,show)
 }
 handle.ondragover=hover
 handle.ondrop=hover
 el.ondragover=hover
 el.ondrop=hover
 el.ondragleave=e=>{if(!el.contains(e.relatedTarget))clearMark()}
}
