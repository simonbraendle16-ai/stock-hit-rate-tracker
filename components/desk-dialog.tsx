'use client'
import { useEffect, useRef } from 'react'
export function DeskDialog({children,title,back}:{children:React.ReactNode,title:string,back:string}){
 const ref=useRef<HTMLDialogElement>(null)
 function hasDraft() { return !!ref.current?.querySelector('form[data-journal-draft]') }
 function canClose() { return !hasDraft() || window.confirm('Ungespeicherte Eingaben verwerfen?') }
 useEffect(()=>{
   const dialog=ref.current
   dialog?.showModal()
   const protect=(event:BeforeUnloadEvent)=>{
     if(dialog?.open && dialog.querySelector('form[data-journal-draft]')){
       event.preventDefault()
       event.returnValue=true
     }
   }
   window.addEventListener('beforeunload',protect)
   return ()=>window.removeEventListener('beforeunload',protect)
 },[])
 return <dialog ref={ref} aria-label={title} onCancel={event=>{if(!canClose())event.preventDefault()}} onClose={()=>location.replace(back)}
 className="fixed inset-0 m-auto max-h-[88dvh] w-[min(94vw,920px)] overflow-auto rounded-3xl border border-white/15 bg-[#05090a] p-6 text-white backdrop:bg-black/80">
 <button className="float-right text-2xl text-[#36ffe5]" aria-label="Schließen" onClick={()=>{if(canClose())ref.current?.close()}}>×</button>
 <h2 className="mb-6 text-2xl">{title}</h2>{children}</dialog>
}
