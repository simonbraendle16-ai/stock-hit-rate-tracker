'use client'

import { useEffect, useRef, useState } from 'react'
import { moods, shift, summarize, type Entry } from '@/lib/reflection'
import styles from './reflection.module.css'

export type Note = { id: string, date: string, situation: string, intention: string | null,
  action: string | null, thoughts: string | null, reflection: string | null }

type Props = { month: string, today: string, q: string, page: number, rows: Entry[] | null,
  notes: Note[] | null, save: (date: string, revision: number, states: string[]) => Promise<string> }

export function Reflection({ month, today, q, page, rows, notes, save }: Props) {
  const prior = rows?.find(r => r.date === today)
  const [values, setValues] = useState(prior?.states ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState<Note>()
  const [picture, setPicture] = useState(1)
  const dialog = useRef<HTMLDialogElement>(null)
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
  return <main className={styles.root}>
    <header style={{ backgroundImage: 'linear-gradient(0deg,#000e,transparent 90%),url(/reflection/' + picture + '.jpg)' }}>
      <div><small>Persönlicher Rückblick</small><h1>Journal</h1></div>
      <button aria-label="Nächstes Bild" onClick={() => setPicture(picture % 5 + 1)}>{picture} / 5　→</button>
    </header>
    <div className={styles.body}>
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
              <div key={id}><span>{label} · {stats.counts[i]}</span>
                <div className={styles.track}><div style={{background:color,width:stats.counts[i]/stats.days*100+'%'}} /></div>
              </div>)}</div>
            <details><summary>Tagesverlauf</summary>{rows.map(row => <p key={row.date}>{row.date.slice(8)}.　{moods.filter(([id]) => row.states.includes(id)).map(m => m[1]).join(', ') || 'Auswahl geleert'}</p>)}</details>
          </> : <p>Keine Stimmung für diesen Monat eingetragen.</p>}
        </section></>}
      <section><h2>Meine Notizen</h2>
        <form method="get"><input type="hidden" name="month" value={month}/>
          <input type="search" name="q" maxLength={160} aria-label="Notizen durchsuchen" placeholder="Im Monat suchen" defaultValue={q}/>
          <button>Suchen</button>{q && <a href={'?month='+month}>Zurücksetzen</a>}</form>
        {!notes ? <p role="alert">Notizen nicht geladen. <a href="">Erneut versuchen</a></p> :
          !notes.length ? <p>{q ? 'Keine passenden Notizen.' : 'Keine Notizen auf dieser Seite.'}</p> :
          <div className={styles.cards}>{notes.slice(0,24).map(item =>
            <button key={item.id} onClick={() => { setNote(item); dialog.current?.showModal() }}>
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
