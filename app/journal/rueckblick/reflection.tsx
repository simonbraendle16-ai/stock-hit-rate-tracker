'use client'

import { useEffect, useRef, useState } from 'react'
import { moods, shift, summarize, type Entry } from '@/lib/reflection'
import styles from './reflection.module.css'

export type Note = { id: string, date: string, situation: string, intention: string | null,
  action: string | null, thoughts: string | null, reflection: string | null }

type Props = { topics?: {label:string,count:number}[] | null, overview?: {month:string, count:number, thoughts:string[] | null}[] | null, month: string, today: string, q: string, page: number, rows: Entry[] | null,
  notes: Note[] | null, save: (date: string, revision: number, states: string[]) => Promise<string> }

export function Reflection({ month, today, q, page, rows, notes, overview, topics, save }: Props) {
  const prior = rows?.find(r => r.date === today)
  const [values, setValues] = useState(prior?.states ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState<Note>()
  const [picture, setPicture] = useState(1)
  const [paused,setPaused] = useState(false)
  const [theme,setTheme] = useState('#36ffe5')
  const [thought,setThought] = useState(0)
  const thoughts = overview?.find(r => r.month === month)?.thoughts ?? []
  const maximum = Math.max(1,...(overview ?? []).map(r => r.count))
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    try {
      const color = localStorage.getItem('reflection-color')
      if (color && ['#36ffe5','#65cdff','#bd98ff'].includes(color)) setTheme(color)
    } catch { /* Optional display preference. */ }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true)
  },[])
  useEffect(() => {
    if (paused || note) return
    const id = window.setInterval(() => {
      if (!document.hidden) setPicture(p => p%5+1)
    },10000)
    return () => window.clearInterval(id)
  },[paused,note,picture])
  const current = today.startsWith(month)
  const dirty = values.length !== (prior?.states.length ?? 0) || values.some(v => !prior?.states.includes(v))
  const stats = summarize(rows ?? [])
  const link = (m: string, p = 1) => '?' + new URLSearchParams({ month: m, q, page: String(p) })
  useEffect(() => {
    if (!dirty) return
    function warn(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (saved && !dirty) window.location.reload()
  }, [saved, dirty])
  async function submit() {
    setBusy(true)
    setError('')
    try {
      const result = await save(today, prior?.revision ?? 0, values)
      if (result === 'ok') {
        setValues(prior?.states ?? [])
        setSaved(true)
        return
      }
      setError('Der Tag oder die Auswahl hat sich geändert. Bitte neu laden und vergleichen.')
    } catch { setError('Speichern nicht bestätigt. Deine Auswahl bleibt hier sichtbar.') }
    setBusy(false)
  }
  return <main className={styles.root} style={{'--accent':theme} as React.CSSProperties}>
    <header style={{ backgroundImage: 'linear-gradient(0deg,#000e,transparent 90%),url(/reflection/' + picture + '.jpg)' }}>
      <div><small>Persönlicher Rückblick</small><h1>Mein Journal</h1></div>
      <div className={styles.controls}>
      <button aria-label="Vorheriges Bild" onClick={() => setPicture((picture+3)%5+1)}>←</button>
      <button onClick={() => setPaused(!paused)}>{paused ? 'Abspielen' : 'Pause'}</button>
      <button aria-label="Nächstes Bild" onClick={() => setPicture(picture % 5 + 1)}>{picture} / 5　→</button>
      </div>
    </header>
    <div className={styles.body}>
      <nav aria-label="Journal">
        <a href="/journal">← Journal</a>
        <div className={styles.controls}>{[['Türkis','#36ffe5'],['Eisblau','#65cdff'],['Violett','#bd98ff']].map(([label,color]) =>
          <button key={color} aria-label={label} aria-pressed={theme===color} style={{color}}
            onClick={() => {setTheme(color);try {localStorage.setItem('reflection-color',color)} catch { /* optional */ }}}>●</button>)}</div>
      </nav>
      {overview ? <section>
        <h2>Einträge pro Monat · {month.slice(0,4)}</h2>
        <div className={styles.year}>{Array.from({length:12},(_,i) => {
          const key = month.slice(0,5)+String(i+1).padStart(2,'0')
          const n = overview.find(r => r.month===key)?.count ?? 0
          const label = ['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'][i]
          return key>today.slice(0,7) ? <span key={key}>–<br/>{label}</span> :
            <a key={key} href={link(key)} aria-current={month===key?'date':undefined}>
              {n}<i style={{height:Math.max(2,70*n/maximum)}}/>{label}</a>
        })}</div>
      </section> : <p role="alert">Jahresübersicht nicht verfügbar.</p>}
      <nav aria-label="Monat">
        {month > '1900-01' && <a aria-label="Vormonat" href={link(shift(month,-1))}>←</a>}
        <h2>{new Date(month+'-01T12:00Z').toLocaleString('de-DE',{month:'long',year:'numeric',timeZone:'UTC'})}</h2>
        {!current && <><a aria-label="Folgemonat" href={link(shift(month,1))}>→</a>
          <a href={link(today.slice(0,7))}>Heute</a></>}
      </nav>
      {rows === null ? <p role="alert">Stimmung nicht geladen. <a href="">Erneut versuchen</a></p> : <>
        {current && <fieldset disabled={busy}>
          <legend>Wie fühlst du dich heute?</legend>
          <div className={styles.grid}>{moods.map(([id,label,color]) =>
            <label key={id}><input type="checkbox" checked={values.includes(id)}
              onChange={e => setValues(e.target.checked ? [...values,id] : values.filter(v => v !== id))}
              style={{color}} />{label}</label>)}</div>
          <footer><button disabled={!dirty || busy} onClick={submit}>{busy ? 'Speichert …' : values.length || !dirty ? 'Speichern' : 'Auswahl löschen'}</button>
            <span role="status">{error || (dirty ? 'Ungespeicherte Änderung' : !prior ? 'Noch keine Auswahl' :
              !values.length ? 'Auswahl geleert' : 'Gespeichert für heute')}</span></footer>
          {error && <a href="">Neu laden</a>}
        </fieldset>}
        <section><h2>Stimmung im Monat</h2>
          {stats.days ? <><p>{stats.days} {stats.days === 1 ? 'Tag' : 'Tage'} mit Auswahl · Mehrfachauswahl möglich</p>
            <div className={styles.grid}>{moods.map(([id,label,color],i) => stats.counts[i] > 0 &&
              <div key={id}><span>{label} · {stats.counts[i]} ({Math.round(100*stats.counts[i]/stats.days)} %)</span>
                <div className={styles.track}><div style={{background:color,width:stats.counts[i]/stats.days*100+'%'}} /></div>
              </div>)}</div>
            <details><summary>Tagesverlauf</summary>{rows.map(row => <p key={row.date}>{row.date.slice(8)}.　{moods.filter(([id]) => row.states.includes(id)).map(m => m[1]).join(', ') || 'Auswahl geleert'}</p>)}</details>
          </> : <p>Keine Stimmung für diesen Monat eingetragen.</p>}
        </section></>}
      <section><h2>Wiederkehrende Themen</h2>
        {!topics ? <p>Themen nicht geladen.</p> : topics.length ?
          <footer>{topics.map(t => <a key={t.label} href={'?'+new URLSearchParams({month,q:'#'+t.label})}>#{t.label} · {t.count}</a>)}</footer> :
          <p>Hier erscheinen eigene Hashtags, die du in mindestens zwei Notizen im Monat verwendest.</p>}
      </section>
      {overview && <section><h2>Was ich mitnehme</h2>
          {thoughts.length ? <><p className={styles.thought}>{thoughts[thought] ?? thoughts[0]}</p>
          {thoughts.length>1 && <footer><button aria-label="Voriger Gedanke" onClick={() => setThought((thought+thoughts.length-1)%thoughts.length)}>←</button>
            {thought+1} / {thoughts.length}<button aria-label="Nächster Gedanke" onClick={() => setThought((thought+1)%thoughts.length)}>→</button></footer>}</> :
            <p>Für diesen Monat ist noch kein Rückblick festgehalten.</p>}
      </section>}
      <section><h2>Meine Notizen</h2>
        <form method="get"><input type="hidden" name="month" value={month}/>
          <input type="search" name="q" maxLength={160} aria-label="Notizen durchsuchen" placeholder="Im Monat suchen" defaultValue={q}/>
          <button>Suchen</button>{q && <a href={'?month='+month}>Zurücksetzen</a>}</form>
        {!notes ? <p role="alert">Notizen nicht geladen. <a href="">Erneut versuchen</a></p> :
          !notes.length ? <p>{q ? 'Keine passenden Notizen.' : 'Keine Notizen auf dieser Seite.'}</p> :
          <div className={styles.cards}>{notes.slice(0,24).map(item =>
            <button key={item.id} onClick={() => { setNote(item); dialog.current?.showModal(); dialog.current?.scrollTo(0,0) }}>
              <small>{item.date}</small><span>{item.situation}</span></button>)}</div>}
        <footer>{page > 1 && <a href={link(month,page-1)}>Zurück</a>}
          {notes && notes.length > 24 && <a href={link(month,page+1)}>Weiter</a>}</footer>
      </section>
      <dialog ref={dialog} aria-label="Notiz lesen" onClose={() => setNote(undefined)}>
        <nav><h2>{note?.date}</h2><button onClick={() => dialog.current?.close()}>Schließen</button></nav>
        {note && [['Situation',note.situation],['Absicht',note.intention],['Handlung',note.action],
          ['Gedanken',note.thoughts],['Rückblick',note.reflection]].map(([label,text]) =>
            text && <section key={label}><small>{label}</small><p>{text}</p></section>)}
      </dialog>
    </div>
  </main>
}
