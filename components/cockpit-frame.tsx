'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { DeskArt } from './desk-art'
import './desk-frame.css'
import Link from 'next/link'
import { Activity } from 'lucide-react'
import type { ReactNode } from 'react'
import { CockpitNav } from '@/components/cockpit-nav'

/** Shared presentation; account controls come from the authenticated header. */
function OriginalFrame({ account, moneyIssue }: { account: ReactNode; moneyIssue?: string | null }) {
  return (
    <header className="cockpit-header">
      <a className="cockpit-skip" href="#cockpit-content">Zum Inhalt</a>
      <div className="cockpit-top">
        <Link href="/" className="cockpit-brand">
          <span className="cockpit-logo"><Activity aria-hidden="true" /></span>
          <span>Trading Cockpit</span>
        </Link>
        <div className="cockpit-account">{account}</div>
      </div>
      <aside className="cockpit-sidebar">
        <p className="cockpit-nav-label">Arbeitsbereiche</p>
        <CockpitNav />
      </aside>
      {moneyIssue && <p role="status" className="cockpit-money-issue">{moneyIssue}</p>}
    </header>
  )
}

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
const themes={mint:['Türkis','#36ffe5'],blue:['Eisblau','#65cdff'],purple:['Violett','#bd98ff']}
const routes=['/','/daily-sheet','/watchlist','/trades','/analysis','/journal','/tracking','/archiv']
function Icon({i}:{i:number}){
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[i]}/></svg>
}
function preference(key:string, value?:string) {
  try {
    if (value === undefined) return localStorage.getItem('desk.' + key)
    localStorage.setItem('desk.' + key, value)
  } catch { /* private browsing */ }
}
export function CockpitFrame(props:{account:ReactNode;moneyIssue?:string|null}) {
  const page=routes.indexOf(usePathname())
  return [1,2,3,4,6].includes(page) ? <DeskFrame key={page} page={page} {...props}/> : <OriginalFrame {...props}/>
}
function DeskFrame({page,account,moneyIssue}:{page:number; account:ReactNode; moneyIssue?:string|null}) {
  const [closed,hide]=useState(false)
  const [theme,color]=useState<keyof typeof themes>('mint')
  const [query,search]=useState('')
  const [mode,setMode]=useState('')
  const panel=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const mq=matchMedia('(max-width:1050px)')
    const update=()=>hide(mq.matches||preference('closed')==='true')
    update()
    const saved=preference('theme')
    if(saved==='purple'||saved==='blue')color(saved)
    mq.addEventListener('change',update)
    return ()=>mq.removeEventListener('change',update)
  },[])
  function open(title:string){setMode(title);search('');panel.current?.showModal()}
  function toggle(){
    if(!matchMedia('(max-width:1050px)').matches)preference('closed',String(!closed))
    hide(!closed)
  }
  return <>
    <div className={'desk-shell '+theme+(closed?' closed':'')}>
      <a className="cockpit-skip" href="#cockpit-content">Zum Inhalt</a>
      <aside id="rail" inert={closed}>
        <button id="brand" onClick={()=>location.assign('/')}><i aria-hidden="true"/>The Trading Desk</button>
        <button id="search" onClick={()=>open('Suche')}><Icon i={9}/>Suche</button>
        <nav aria-label="Bereiche">{names.map((name,i)=><Fragment key={name}>
          {[1,3,6].includes(i)&&<hr/>}
          <button data-watch={i===2?"":undefined} className={page===i?'current':''} aria-current={page===i?'page':undefined} onClick={()=>page!==i?location.assign(routes[i]):matchMedia('(max-width:1050px)').matches&&hide(true)}><Icon i={i}/>{name}</button>
        </Fragment>)}</nav>
        <div className="lower">
          <button onClick={()=>{hide(true);document.getElementById('desk-account')?.querySelector('button')?.click()}}><Icon i={10}/>Depots</button>
          <button onClick={()=>open('Einstellungen')}><Icon i={11}/>Einstellungen</button>
          <button onClick={()=>location.assign('/settings')}><Icon i={12}/>Profil</button>
          <small>{names[page]}</small>
        </div>
      </aside>
      <button id="toggle" aria-controls="rail" aria-expanded={!closed} aria-label={'Seitenleiste '+(closed?'öffnen':'schließen')} onClick={toggle}><Icon i={8}/></button>
      <dialog ref={panel} aria-labelledby="desk-title">
        <div className="top"><h2 id="desk-title">{mode}</h2><button aria-label="Schließen" onClick={()=>panel.current?.close()}>×</button></div>
        {mode==='Suche'&&<div id="content"><input aria-label="Bereiche durchsuchen" placeholder="Bereiche durchsuchen" value={query} onChange={e=>search(e.target.value)}/>{names.map((name,i)=>name.toLowerCase().includes(query.toLowerCase())&&<button className="result" key={name} onClick={()=>location.assign(routes[i])}>{name}</button>)}</div>}
        {mode==='Einstellungen'&&<><h3>Leitfarbe für alle Bereiche</h3><div className="options">{(Object.keys(themes) as (keyof typeof themes)[]).map(k=><button key={k} aria-pressed={theme===k} onClick={()=>{color(k);preference('theme',k)}}><i className="swatch" style={{background:themes[k][1]}}/>{themes[k][0]}</button>)}</div><CockpitNav/></>}

      </dialog>
    </div>
    <div id="desk-account" className="cockpit-account">{account}</div>
    {moneyIssue&&<p role="status" className="desk-warning">{moneyIssue}</p>}
    <DeskArt page={page} name={names[page]}/>
  </>
}
