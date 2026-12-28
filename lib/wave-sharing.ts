import {sql,eq,or} from 'drizzle-orm'
import {fibonacciObservation as wave} from './db/schema'

// Only the Desk collection and wave charts opt into sharing.
export function waveScope(actor:string){
 return or(eq(wave.userId,actor),partnerScope(actor))
}
export function partnerScope(actor:string){
 return sql`exists(select 1 from desk_wave_pair p where
 ((p.host_id=${actor} and p.guest_id=${wave.userId}) or
 (p.guest_id=${actor} and p.host_id=${wave.userId})))`
}
