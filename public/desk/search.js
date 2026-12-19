window.deskSearch = function(content,names,go,visit,extra){
 const input=document.createElement('input')
 input.type='search'
 input.placeholder='Seiten und Archiv durchsuchen'
 input.setAttribute('aria-label',input.placeholder)
 input.maxLength=120
 input.autocomplete='off'
 const found=document.createElement('div')
 found.id='found'
 found.style.cssText='max-height:55dvh;overflow:auto;overflow-wrap:anywhere'
 const status=document.createElement('p')
 status.setAttribute('role','status')
 content.replaceChildren(input,status,found)
 function add(label,action){
  const button=document.createElement('button')
  button.className='result'
  button.textContent=label
  button.style.cssText='display:block;width:100%;text-align:left;white-space:normal;height:auto;padding:10px'
  button.onclick=action
  found.append(button)
 }
 let timer, pending
 input.oninput=()=>{
  clearTimeout(timer)
  pending?.abort()
  const q=input.value.trim().toLowerCase()
  found.replaceChildren()
  status.textContent=''
  for(const [name,action] of [...extra,...names.map((name,i)=>[name,()=>go(i)])]){
   if(name.toLowerCase().includes(q))add(name,action)
  }
  if(!q)return
  const controller=pending=new AbortController()
  status.textContent='Archiv wird durchsucht …'
  timer=setTimeout(async()=>{
   if(!input.isConnected)return
   try{
    const response=await fetch('/archiv/documents',{method:'POST',headers:{'Content-Type':'application/json'},
     body:JSON.stringify(q),signal:controller.signal,cache:'no-store'})
    if(!response.ok)throw Error()
    const rows=await response.json()
    if(controller.signal.aborted)return
    status.textContent=rows.length>30?'30 neueste Treffer im Archiv. Bitte Suche eingrenzen.':rows.length?'Archivtreffer: '+rows.length:'Keine Archivtreffer.'
    for(const row of rows.slice(0,30)){
     const label=['Welle','Journal','Trade'][row.kind]
     add([label,row.day.split('-').reverse().join('.'),row.title,'#'+row.id].join(' · '),
      ()=>visit('/archiv?doc='+encodeURIComponent(row.id)))
    }
   }catch{
    if(!controller.signal.aborted)status.textContent='Archivsuche derzeit nicht verfügbar.'
   }
  },300)
 }
 input.onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing){e.preventDefault();found.querySelector('button')?.click()}
 }
 input.oninput()
 input.focus()
}
