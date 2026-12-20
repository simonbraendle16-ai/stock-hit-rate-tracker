type Group = {title:string,parent?:string,ids:number[]}
export type Layout = Group[]
export function validLayout(value:unknown):value is Layout {
  if(!Array.isArray(value) || value.length>1000) return false
  const titles=new Set<string>(), ids=new Set<number>()
  let root:string|undefined
  for(const g of value){
    if(!g || typeof g.title!=='string' || !g.title || g.title!==g.title.trim() ||
      g.title.length>40 || [...g.title].some(c=>c.charCodeAt(0)<32) ||
      titles.has(g.title) || !Array.isArray(g.ids)) return false
    if(g.parent===undefined) root=g.title
    else if(typeof g.parent!=='string'||g.parent!==root)return false
    titles.add(g.title)
    for(const id of g.ids){
      if(!Number.isSafeInteger(id) || id<1 || ids.has(id)) return false
      ids.add(id)
    }
  }
  return true
}

export function sameInstruments(groups:Layout, current:{id:number,section:string}[], checkSection:boolean){
  const sections=new Map(groups.flatMap(g=>g.ids.map(id=>[id,g.title] as const)))
  return sections.size===current.length && current.every(s=>sections.has(s.id) &&
    (!checkSection || sections.get(s.id)===s.section))
}

// The caller holds a transaction and checks the owner on every read and update.
export const lockLayout = 'SELECT revision,parents FROM watchlist_layout WHERE "userId"=$1 FOR UPDATE'
export const lockStocks = `SELECT id,coalesce(nullif("watchlistSection",''),market) AS section
  FROM stock WHERE "userId"=$1 ORDER BY id FOR UPDATE`
export const updateStocks = `UPDATE stock s SET
  "watchlistSection"=CASE WHEN coalesce(nullif(s."watchlistSection",''),s.market)=v.title
    THEN s."watchlistSection" ELSE v.title END, "sortOrder"=v.pos
  FROM jsonb_to_recordset($2::jsonb) AS v(id int,title text,pos int)
  WHERE s."userId"=$1 AND s.id=v.id
  RETURNING s.id,coalesce(nullif(s."watchlistSection",''),s.market) AS section,s."sortOrder" AS pos`
export const updateLayout = `UPDATE watchlist_layout SET titles=$2,parents=$3::jsonb,revision=revision+1
  WHERE "userId"=$1 RETURNING titles,parents,revision`