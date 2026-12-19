"use client"
import { useEffect, useState } from 'react'
import { checkTimes, parseNet } from '@/lib/closing-result'
import { closeTrade, recordCompletedTrade } from '@/app/actions/trades'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import type { TradeRow } from '@/lib/trade-stats'

export function CloseDialog({trade,open,onOpenChange,onDone,prefillExit=null,targetId=null}:{
  trade:TradeRow;open:boolean;onOpenChange:(v:boolean)=>void;onDone:()=>void;prefillExit?:number|null;targetId?:number|null
}) {
  const historical = trade.status === 'geplant'
  const [start,setStart]=useState(''), [amount,setAmount]=useState('')
  const [size,setSize]=useState('')
  const needsSize = historical && !(Number(trade.positionSize)>0)
  const net = parseNet(amount)
  const [exit,setExit]=useState(''),[fee,setFee]=useState(''),[at,setAt]=useState(''),[busy,setBusy]=useState(false)
  const valid = (net === null || Number.isFinite(net)) && (exit ? Number(exit)>0 : net !== null)
  useEffect(()=>{if(open){setStart('');setSize('');setAmount('');setExit(prefillExit==null?'':String(prefillExit));setFee('');const d=new Date();setAt(new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19))}},[open,prefillExit])
  async function submit(){
    setBusy(true)
    try{
      const end = new Date(at)
      if (historical) checkTimes(new Date(start), end)
      else if (trade.openedAt) checkTimes(new Date(trade.openedAt), end)
      const data = {quantity:needsSize ? Number(size) : undefined,actualExitPrice:exit ? Number(exit) : null,tradeNet:net,
        feeExit:fee===''?undefined:Number(fee),targetId,at:end.toISOString()}
      if (historical) await recordCompletedTrade(trade.id,trade.version,new Date(start).toISOString(),data)
      else await closeTrade(trade.id,data)
      toast.success('Ausführung gespeichert. Deine Bewertung bleibt als Aufgabe offen.');onOpenChange(false);onDone()
    }catch(e){toast.error(e instanceof Error?e.message:'Speichern fehlgeschlagen.')}finally{setBusy(false)}
  }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader>
    <DialogTitle>{trade.ticker} abschließen</DialogTitle><DialogDescription>Erfasse den tatsächlichen Ausstieg. An die persönliche Bewertung erinnert dich die App und die nächste Sitzung.</DialogDescription>
    </DialogHeader><div className="space-y-4">
      {historical && <div className="space-y-2"><Label htmlFor="entry-at">Eingestiegen am</Label>
        <Input id="entry-at" type="datetime-local" step="1" value={start} onChange={e=>setStart(e.target.value)}/>
        <p className="text-xs text-muted-foreground">Einstieg bei {trade.entryPrice} {trade.quoteCurrency}. Der Trade wird direkt abgeschlossen.</p>
        {needsSize && <><Label htmlFor="entry-size">Positionsgröße</Label>
          <Input id="entry-size" type="number" step="any" min="0" value={size} onChange={e=>setSize(e.target.value)}/></>}
      </div>}
      {trade.accountCurrency && <div className="space-y-2">
        <Label htmlFor="close-net">Nettoergebnis ({trade.accountCurrency})</Label>
        <Input id="close-net" type="text" placeholder="+125,50 oder -40,00" value={amount} onChange={e=>setAmount(e.target.value)}/>
        <p className="text-xs text-muted-foreground">Gesamter Trade inklusive Teilverkäufen und Gebühren. Dieser Betrag hat Vorrang. Leer lassen für die Berechnung aus dem Kurs.</p>
        {net !== null && !Number.isFinite(net) && <p role="alert">Bitte einen gültigen Betrag eingeben.</p>}
      </div>}
      <div className="space-y-2"><Label htmlFor="close-price">Tatsächlicher Ausstiegskurs ({trade.quoteCurrency??'Kurswährung offen'})</Label><Input id="close-price" type="number" min="0" step="any" value={exit} onChange={e=>setExit(e.target.value)}/>
        {prefillExit!==null&&<p className="text-xs text-muted-foreground">Der Zielkurs ist vorbelegt. Bestätige oder ersetze ihn durch den tatsächlichen Ausführungskurs.</p>}</div>
      <div className="space-y-2"><Label htmlFor="close-at">Ausgestiegen am</Label><Input id="close-at" type="datetime-local" step="1" value={at} onChange={e=>setAt(e.target.value)}/></div>
      {trade.tradedWithMoney&&<div className="space-y-2"><Label htmlFor="close-fee">Ausstiegsgebühr ({trade.accountCurrency??'Kontowährung offen'})</Label><Input id="close-fee" type="number" min="0" step="any" value={fee} onChange={e=>setFee(e.target.value)} placeholder={String(trade.feeExit??0)}/></div>}
    </div><DialogFooter><Button disabled={busy||!valid||(needsSize&&!(Number(size)>0))||!at||(historical&&!start)} onClick={submit}>{busy?'Wird gespeichert…':'Ausführung speichern'}</Button></DialogFooter></DialogContent></Dialog>
}
