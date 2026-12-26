import type { ReactNode } from 'react'
import type { bundles } from '@/lib/journal-trade'
import { fileValues } from '@/lib/trade-file'
import { MoodBadge } from '@/components/mood-check'
import { FileShell } from './file-shell'
import './trade-file.css'

type RecordData = Awaited<ReturnType<typeof bundles>> extends Map<number,infer R> ? R : never
const number=(n?:number|null)=>n==null || !Number.isFinite(n)?'—':n.toLocaleString('de-DE',{maximumFractionDigits:8})
const stamp=(at:Date)=>at.toLocaleString('de-DE',{timeZone:'Europe/Berlin',dateStyle:'medium',timeStyle:'short'})
const names:Record<string,string>={eroeffnet:'Einstieg',geschlossen:'Geschlossen',teilverkauf:'Teilverkauf',nachkauf:'Nachkauf',stop_verschoben:'Stop verschoben',ziel_geaendert:'Ziel geändert',notiz:'Notiz',invalidation_ignoriert:'Invalidierung ignoriert'}

export function TradeFile({record,options,children,waves}:{
  record:RecordData
  options:{id:number;ticker:string;status:string}[]
  children:ReactNode
  waves:ReactNode
}){
  const {t,history,result,depot,currency}=record
  const {execution:e,net,r,risk,entry,exit,average,size,duration}=fileValues(t,history)
  const unit=e?.volumeLots!=null?' Lot':e?.units!=null?' Einh.':''
  const money=e?.currency??t.accountCurrency??currency
  const facts=[
    [t.openedAt?'Einstieg':'Planpreis',number(entry)],
    [average?'Ø Ausstieg':'Ausstieg',number(exit)],
    ['Menge',number(size)+(size!=null?unit:'')],['Haltedauer',duration],
    ['Netto in R',r==null?'—':r.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'})+' R']
  ]
  const events=history.map(h=>({at:h.at,title:names[h.type]??h.type,
    value:[h.quantity!=null?number(h.quantity):null,h.price!=null?number(h.price):null].filter(Boolean).join(' × '),note:h.note}))
  if(e?.fills?.length){
    for(const f of e.fills)events.push({at:new Date(f.at),title:f.side==='BUY'?'Kauf':'Verkauf',value:number(f.units)+' × '+number(f.price),note:null})
  }else{
    if(t.openedAt&&!history.some(h=>h.type==='eroeffnet'))events.push({at:t.openedAt,title:'Einstieg',value:number(entry),note:null})
    if(t.closedAt&&!history.some(h=>h.type==='geschlossen'))events.push({at:t.closedAt,title:t.status==='abgebrochen'?'Abgebrochen':'Geschlossen',value:number(exit),note:null})
  }
  events.sort((a,b)=>+a.at- +b.at)
  const hero=<div className="hero row">
    <div><h1>{t.ticker}</h1><div className="meta">{['#'+t.id,depot,t.direction,t.openedAt&&stamp(t.openedAt),t.status].filter(Boolean).join(' · ')}</div></div>
    <div className="result"><div className="meta">{t.status==='abgeschlossen'?'Nettoergebnis':'Status'}</div>
      <div className={net!=null&&net<0?'big neg':'big'}>{result.replace(/^Netto (?=[+0-9-])/,'')}</div>
    </div>
  </div>
  return <FileShell id={t.id} hero={hero} options={options}>
    <main>
      <div className="facts">{facts.map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}</div>
      <div className="columns">
        <section>{children}</section>
        <aside>
          <h2>Tradeverlauf</h2>
          <div className="events">
            {!events.length&&<p>Noch keine Ereignisse.</p>}
            {events.map((event,i)=><div className="event" key={i}>
              <div className="row"><strong>{event.title}</strong><b>{event.value}</b></div>
              <time>{stamp(event.at)}</time>{event.note&&<p>{event.note}</p>}
            </div>)}
          </div>
          <details open><summary>Plan und Strategie</summary>
            {t.strategy&&<p>{t.strategy}</p>}
            {!t.strategy&&!t.planContext&&<p>Keine Strategie hinterlegt.</p>}
            {t.planContext&&<>
              {([['Erwartung',t.planContext.expectedMove],['Einstieg',t.planContext.entryTrigger],['Stop',t.planContext.stopManagement],['Ziel',t.planContext.targetManagement]]).map(([label,text])=>text&&<p key={label}><span className="tag">{label}</span><br/>{text}</p>)}
              {t.planContext.rules?.map((rule,i)=><p key={i}>{rule.name} {rule.version} · {rule.text}</p>)}
            </>}
            {(t.stopLoss!=null||t.takeProfit!=null)&&<p>Letzter Stand · Stop {number(t.stopLoss)} · Ziel {number(t.takeProfit)}</p>}
          </details>
          {waves}
          <details><summary>Ursprüngliche Trade-Notiz</summary><p>{t.notes||'Keine Notiz hinterlegt.'}</p></details>
          <details><summary>Abrechnung und Risiko</summary><p>{result}</p>
            <p>{Number.isFinite(risk)&&risk>0?'Anfangsrisiko '+number(risk)+' '+(money??''):'Kein belastbares Anfangsrisiko. R bleibt offen.'}</p>
            {e&&<p>{e.broker} · {e.currency}<br/>Brutto {number(e.gross)} · Provision {number(e.commission)} · Swap {number(e.swap)}</p>}
            <a className="link" href={'/trades/'+t.id}>Trade und Belege ↗</a>
          </details>
          <MoodBadge score={t.moodEntry} tags={t.moodEntryTags} note={t.moodEntryNote} phase="entry"/>
          <MoodBadge score={t.moodExit} tags={t.moodExitTags} note={t.moodExitNote} phase="exit"/>
        </aside>
      </div>
      <footer>Trade #{t.id} · Zeiten in Berlin · Kurse {t.quoteCurrency??'laut Trade'} · Fehlende Angaben sind mit — gekennzeichnet.</footer>
    </main>
  </FileShell>
}
