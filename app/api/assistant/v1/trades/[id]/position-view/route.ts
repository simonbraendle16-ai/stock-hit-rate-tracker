import { NextRequest } from 'next/server'
import { apiResponseError, requireApiScope, versionFromHeader, positiveId, readJsonObject } from '@/lib/assistant-api'
import { pool } from '@/lib/db'

type Context = { params: Promise<{id:string}> }
const response=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})

export async function GET(req:NextRequest,context:Context){
  try{
    const owner=await requireApiScope(req,'trades:read')
    const id=positiveId((await context.params).id)
    const result=await pool.query('SELECT snapshot FROM desk_position_view WHERE trade_id=$1 AND owner_id=$2',[id,owner])
    return response(result.rows[0]??{},result.rowCount?200:404)
  }catch(e){return apiResponseError(e)}
}

export async function PATCH(req:NextRequest,context:Context){
  try{
    const owner=await requireApiScope(req,'trades:write')
    const id=positiveId((await context.params).id),version=versionFromHeader(req)
    const b=await readJsonObject(req)
    const {at,price,pnl,stop,target,positionId,symbol,units,side,entry}=b
    const positive=(v:unknown)=>typeof v==='number' && Number.isFinite(v) && v>0
    if(typeof at!=='string'|| !Number.isFinite(Date.parse(at)) || Math.abs(Date.now()-Date.parse(at))>600000 ||
       !positive(price)|| !Number.isFinite(pnl) || !positive(units)|| !positive(entry) ||
       typeof positionId!=='string'||typeof symbol!=='string'|| !['long','short'].includes(String(side))||
       (stop!==null&&!positive(stop))||(target!==null&&!positive(target)))return response({},400)
    const snapshot={at:new Date(at).toISOString(),price,pnl,stop,target}
    const result=await pool.query(`
      INSERT INTO desk_position_view (trade_id,owner_id,snapshot)
      SELECT id,"userId",$1::jsonb FROM trade
      WHERE id=$2 AND "userId"=$3 AND version=$4 AND status='aktiv' AND "portfolioId"=15
        AND "externalSource"->>'kind'='broker_execution_import'
        AND "externalSource"#>>'{execution,broker}'='e8_terminal'
        AND "externalSource"#>>'{execution,positionId}'=$5
        AND ticker=$6 AND direction=$7 AND ("externalSource"#>>'{execution,units}')::float8=$8
        AND ("externalSource"#>>'{execution,openPrice}')::float8=$9
      ON CONFLICT (trade_id) DO UPDATE SET snapshot=excluded.snapshot
      WHERE desk_position_view.owner_id=excluded.owner_id AND
        (desk_position_view.snapshot IS NULL OR desk_position_view.snapshot->>'at'<=excluded.snapshot->>'at')
      RETURNING snapshot`,[JSON.stringify(snapshot),id,owner,version,positionId,symbol,side,units,entry])
    return response(result.rows[0]??{},result.rowCount?200:409)
  }catch(e){return apiResponseError(e)}
}
