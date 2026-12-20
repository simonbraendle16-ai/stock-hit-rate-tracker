'use client'

import { useState, useRef, useEffect, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { moods, shift, type Entry } from '@/lib/reflection'
import { analyze, type Result } from './analysis'
import './feelings.css'

const themes = [
  ['mint','Türkis','#36ffe5'],['blue','Eisblau','#65cdff'],['purple','Violett','#bd98ff']
]
const months = 'Januar Februar März April Mai Juni Juli August September Oktober November Dezember'.split(' ')
const fmt = new Intl.NumberFormat('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'})
const money = (cents:number) => fmt.format(cents/100)
const sign = (value:number) => value<0?'neg':value>0?'pos':''
const names = (states:string[]) => moods.filter(([key])=>states.includes(key)).map(m=>m[1]).join(' · ')
type Props = {
  today:string, year:number, from:'daily'|'tracking', depot?:number,
  portfolios:{id:number,name:string,currency:string}[], entries:Entry[]|null,
  results:{undated:number,trades:Result[]}|null
}

export default function View({today,year,from,depot,portfolios,entries,results}:Props){
  const router = useRouter()
  const root = useRef<HTMLDivElement>(null)
  const currentYear = Number(today.slice(0,4))
  const last = year===currentYear ? Number(today.slice(5,7)) : 12
  const [month,setMonth] = useState(last)
  const [span,setSpan] = useState(1)
  const end = year+'-'+String(month).padStart(2,'0')
  const start = shift(end,1-span)
  const {days,frequency,groups,total,matched,excluded} = analyze(entries??[],results?.trades??[],start,end)
  const up = Math.max(0,...groups.map(g=>g.net))
  const down = Math.max(0,...groups.map(g=>-g.net))
  const scale = 70/(up+down||1)
  const zero = up+down ? 15+up*scale : 50
  const currency = portfolios.find(p=>p.id===depot)?.currency
  const change = (y:number,id?:number)=>router.replace('/gefuehlszustaende?from='+from+'&year='+y+'&depot='+(id??''),{scroll:false})
  function paint(key:string){
    const theme = themes.find(t=>t[0]===key)??themes[0]
    root.current?.style.setProperty('--a',theme[2])
    root.current?.querySelectorAll('[data-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.getAttribute('data-theme')===theme[0])))
  }
  useEffect(()=>{
    try {paint(localStorage.getItem('desk.theme')??'mint')} catch {paint('mint')}
  },[])
  return <div ref={root} className="deskFeelings">
    <header><div><div className="flex" style={{width:'100%',padding:0}}>
      <nav><small>The Trading Desk　</small>{themes.map(([key,label,color])=>
        <button key={key} className="sw" data-theme={key} aria-label={label} style={{'--c':color} as CSSProperties}
          onClick={()=>{paint(key);try{localStorage.setItem('desk.theme',key)}catch{ /* local only */ }}} />)}</nav>
      <a href={from==='daily'?'/daily-sheet':'/tracking'}>← {from==='daily'?'Daily Sheet':'Auswertung'}</a>
    </div><h1>Gefühlszustände</h1></div></header>
    <main>
      <div className="flex">
        <h2 id="period" aria-live="polite">{span>1 && months[Number(start.slice(5))-1]+(start.slice(0,4)!==String(year)?' '+start.slice(0,4):'')+' – '}{months[month-1]} {year}</h2>
        <nav aria-label="Zeitraum">{[1,3,6].map(n=><button key={n} aria-pressed={span===n} onClick={()=>setSpan(n)}>{n} {n===1?'Monat':'Monate'}</button>)}</nav>
      </div>
      {!entries ? <p role="alert">Gefühlsauswahl konnte nicht geladen werden. <button onClick={()=>router.refresh()}>Erneut versuchen</button></p> : <>
      <section id="profit">
        <div className="flex"><h2>Gewinn &amp; Verlust</h2>
          {!!portfolios.length && <select aria-label="Depot für Gewinn und Verlust" value={depot} onChange={e=>change(year,Number(e.target.value))}>
            {portfolios.map(p=><option key={p.id} value={p.id}>{p.name} · {p.currency||'Währung fehlt'}</option>)}</select>}
          {!!matched.length && <div>Netto　<strong id="total" className={sign(total)}>{money(total)} {currency}</strong></div>}
        </div>
        {!results ? <p role="alert">Trade-Ergebnisse konnten nicht geladen werden. <button onClick={()=>router.refresh()}>Erneut versuchen</button></p>
        : !currency ? <p>Für dieses Depot fehlt die Kontowährung.</p>
        : !days.length ? <p>Keine Gefühlsauswahl in diesem Zeitraum.</p>
        : !matched.length ? <p>Kein abgeschlossener Trade mit berechenbarem Nettoergebnis und Gefühlsauswahl am Einstiegstag.</p>
        : <div className="scroll"><div id="results" style={{'--zero':zero+'%','--num':groups.length} as CSSProperties}>
          {groups.map(g=><div key={g.label} className={'col '+sign(g.net)}>
            <div className="plot"><div className="bar" style={{'--size':Math.abs(g.net)*scale+'%'} as CSSProperties}><b>{money(g.net)}</b></div></div>
            <span>{g.label}</span></div>)}
        </div></div>}
        {results && <details><summary>Trades &amp; Berechnung</summary>
          <p>{matched.length} berücksichtigt · {excluded} im Zeitraum ausgeschlossen · {results.undated} im Depot ohne Einstiegsdatum</p>
          <p>Gefühle am Einstiegstag (Berlin). Bei Mehrfachauswahl zählt ein Trade für jedes Gefühl, im Nettoergebnis einmal. Nur abgeschlossene Trades mit zuordenbarem Ergebnis nach Kosten in {currency}.</p>
          {groups.map(g=><article key={g.label}>{g.label} · {g.count} {g.count===1?'Trade':'Trades'} · Gewinne {money(g.win)} · Verluste {money(g.loss)}</article>)}
          {matched.map((t,i)=><article key={i}><time>{t.date.split('-').reverse().join('.')}</time>{t.ticker} · <b className={sign(t.net)}>{money(t.net)} {currency}</b> · {names(t.selection)}</article>)}
        </details>}
      </section>
      <h2>Häufigkeit</h2><p>{days.length} {days.length===1?'Tag':'Tage'} mit Gefühlsauswahl</p>
      {!!days.length && frequency.map(({label,color,count})=>{
        const pct = Math.round(count*100/days.length)
        return <div key={label} className="row">{label}<div className="rail"><i style={{background:color,width:pct+'%'}}/></div><b>{count} {count===1?'Tag':'Tage'}</b><span>{pct} %</span></div>
      })}
      <section><div className="flex"><h2>Tage mit Gefühlsauswahl</h2>
        <nav><button disabled={year<=1901} aria-label="Vorjahr" onClick={()=>change(year-1,depot)}>‹</button><small>{year}</small>
        <button disabled={year>=currentYear} aria-label="Folgejahr" onClick={()=>change(year+1,depot)}>›</button></nav>
      </div><p>Endmonat wählen</p><div className="year">
        {months.map((label,i)=>{
          const key = year+'-'+String(i+1).padStart(2,'0')
          const count = entries.filter(e=>e.states.length && e.date.startsWith(key)).length
          return <button key={key} aria-label={label+', '+count+(count===1?' Tag':' Tage')} disabled={i>=last} aria-current={month===i+1}
            className={key>=start && key<=end?'active':''} onClick={()=>setMonth(i+1)}>
            {i>=last?'–':count}<i style={{height:count*9}}/>{label.slice(0,3)}</button>
        })}
      </div></section>
      <details><summary>Gefühlsauswahl nach Tagen</summary>{days.map(e=><article key={e.date}><time>{e.date.split('-').reverse().join('.')}</time>{names(e.states)}</article>)}</details>
      </>}
    </main>
  </div>
}
