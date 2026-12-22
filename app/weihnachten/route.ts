import { readFile } from 'node:fs/promises'
import { gift } from '@/lib/christmas'
import { pool } from '@/lib/db'

const preview = (req:Request) => process.env.NODE_ENV === 'development' &&
  ['127.0.0.1','localhost'].includes(new URL(req.url).hostname) && new URL(req.url).searchParams.has('test')

export async function GET(req:Request) {
  const test = preview(req)
  const state = test ? {step:0} : await gift(req.headers)
  if (!state) return Response.redirect(new URL('/',req.url))
  const html = await readFile(process.cwd() + '/app/weihnachten/show.html','utf8')
  return new Response(html.replace('INITIAL_STEP',String(state.step)).replace('IS_TEST',String(test)),
    {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'}})
}
export async function POST(req:Request) {
  if(req.headers.get('x-gift')!=='1') return new Response(null,{status:403})
  const state = await gift(req.headers)
  if(!state) return new Response(null,{status:409})
  const {step,code} = await req.json()
  if(step!==state.step || (step===0 && code!=='12345')) return new Response(null,{status:409})
  const result = await pool.query('UPDATE "user" SET "christmasStep"=$2+1 WHERE id=$1 AND "christmasStep"=$2',[state.id,step])
  return new Response(null,{status:result.rowCount?204:409})
}
