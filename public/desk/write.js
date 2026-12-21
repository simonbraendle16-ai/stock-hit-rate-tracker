function writeTrade(id,onSaved){
  if(!Number.isSafeInteger(id)||id<1)return
  const modal=document.createElement('dialog')
  modal.style.cssText='position:fixed;inset:0;margin:auto;padding:0;border:0;width:100vw;height:100dvh;max-width:none;max-height:none;background:#070908'
  const frame=document.createElement('iframe')
  frame.title='Journal · #'+id
  frame.style.cssText='display:block;width:100%;height:100%;border:0'
  frame.src='/journal-design/index.html?write='+id
  modal.append(frame)
  document.body.append(modal)
  modal.oncancel=e=>{e.preventDefault();frame.contentWindow.activePage?.()?.closeWriter?.()}
  modal.showModal()

  frame.finishWriter=saved=>{
    modal.close();modal.remove()
    if(saved){
      onSaved?.()
      const toast=document.createElement('output')
      toast.textContent='Eintrag zu #'+id+' gespeichert'
      toast.style.cssText='position:fixed;bottom:2rem;left:5%;background:#10231f;color:white;padding:1rem;z-index:9999'
      ;(document.querySelector('dialog[open]')||document.body).append(toast)
      setTimeout(()=>toast.remove(),3500)
    }
  }
}
