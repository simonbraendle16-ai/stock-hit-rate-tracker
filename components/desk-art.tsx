import { useState, useEffect } from 'react'

const captions:Record<number,string[]>={
  1:['Alter Bibliothekssaal','Nebliger Wald','Gebirgsfluss','Italienischer Kreuzgang','Studierzimmer','Bibliothek im Wald'],
  3:['HMS Prince of Wales','Bismarck','Yamato','USS Lexington'],
  6:['Wendeltreppe','Datenlandschaft','Historischer Kartensaal']
}
export function DeskArt({page,name}:{page:number;name:string}) {
  const [index,show]=useState(0)
  const [paused,pause]=useState(false)
  const [date,setDate]=useState('')
  const scenes=captions[page]||[]
  const n=scenes.length
  useEffect(()=>{
    pause(matchMedia('(prefers-reduced-motion: reduce)').matches)
    if(page!==1)return
    const refresh=()=>setDate(new Date().toLocaleDateString('de-DE',{dateStyle:'full',timeZone:'Europe/Berlin'}))
    refresh()
    const timer=setInterval(refresh,60000)
    return ()=>clearInterval(timer)
  },[page])
  useEffect(()=>{
    if(n<2||paused)return
    const timer=setInterval(()=>{if(!document.hidden)show(i=>(i+1)%n)},12000)
    return ()=>clearInterval(timer)
  },[paused,n,index])
  if(page===2)return null
  return <div className={'desk-art art-'+page}>
    <header>
      {scenes.map((label,i)=><img key={label} alt="" className={index===i?'shown':''} src={'/desk-art/'+(page===3?'ships-'+(i+1)+'.png':page+'-'+(i+1)+'.jpg')}/>)}
      <div>
        {page!==6&&<div className="kicker">{page===1?date:page===3?'Rückblick':'Wellen'}</div>}
        <div className="desk-name">{name}</div>
      </div>
      {n>1&&<div className="gallery" role="group" aria-label="Hintergrundmotiv">
        <button aria-label="Vorheriges Bild" onClick={()=>show((index+n-1)%n)}>‹</button>
        <div><small>MOTIV {index+1} / {n}</small>{scenes[index]}</div>
        <button aria-label={paused?'Bildwechsel fortsetzen':'Bildwechsel pausieren'} onClick={()=>pause(!paused)}>{paused?'▷':'Ⅱ'}</button>
        <button aria-label="Nächstes Bild" onClick={()=>show((index+1)%n)}>›</button>
      </div>}
    </header>
  </div>
}
