'use client'
import { useEffect, useRef } from 'react'
export function DeskDialog({children,title,back}:{children:React.ReactNode,title:string,back:string}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{ref.current?.showModal()},[])
 return <dialog ref={ref} aria-label={title} onClose={()=>location.replace(back)}
 className="fixed inset-0 m-auto max-h-[88dvh] w-[min(94vw,920px)] overflow-auto rounded-3xl border border-white/15 bg-[#05090a] p-6 text-white backdrop:bg-black/80">
 <button className="float-right text-2xl text-[#36ffe5]" aria-label="Schließen" onClick={()=>ref.current?.close()}>×</button>
 <h2 className="mb-6 text-2xl">{title}</h2>{children}</dialog>
}
