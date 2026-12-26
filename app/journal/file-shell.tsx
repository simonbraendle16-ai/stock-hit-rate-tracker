'use client'

import { useEffect, useState, type ReactNode } from 'react'

const colors = {mint:['Türkis','#36ffe5'],blue:['Eisblau','#65cdff'],purple:['Violett','#bd98ff']}
type Theme = keyof typeof colors

export function FileShell({ children, hero, id, options }: {
  children: ReactNode
  hero: ReactNode
  id: number
  options: {id:number; ticker:string; status:string}[]
}) {
  const [theme,setTheme] = useState<Theme>('mint')
  useEffect(()=>{
    try {
      const key = localStorage.getItem('desk.theme')
      if(key && Object.hasOwn(colors,key)) setTheme(key as Theme)
    } catch {}
    function guard(event:BeforeUnloadEvent){
      if(document.querySelector('form[data-journal-draft]')){
        event.preventDefault()
        event.returnValue = true
      }
    }
    window.addEventListener('beforeunload',guard)
    return ()=>window.removeEventListener('beforeunload',guard)
  },[])
  return <div className="trade-file" style={{'--a':colors[theme][1]} as React.CSSProperties}>
    <header><div className="wrap">
      <nav>
        <div className="brand"><a href="/journal"><small>← The Trading Desk</small></a><span>Trade-Akte</span></div>
        <div className="themes">{Object.entries(colors).map(([key,[name,color]])=>
          <button type="button" className="dot" key={key} aria-label={name} aria-pressed={key===theme}
            style={{background:color}} onClick={()=>{
              setTheme(key as Theme)
              try { localStorage.setItem('desk.theme',key) } catch {}
            }}/>)}</div>
      </nav>
      <div className="row tools">
        <select aria-label="Trade auswählen" value={id} onChange={event=>{
          const next = event.target.value
          event.target.value=String(id)
          location.assign('/journal?tradeId='+next)
        }}>
          {options.map(t=><option key={t.id} value={t.id}>#{t.id} · {t.ticker} · {t.status}</option>)}
        </select>
        <a href={'/trades/'+id}>Trade und Belege ↗</a>
      </div>
    {hero}</div></header>
    {children}
  </div>
}
