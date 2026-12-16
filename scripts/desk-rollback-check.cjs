// Offline rendering only. No checkout, network access or production database.
const {execFileSync}=require('node:child_process')
const fs=require('node:fs')
const ts=require('typescript')
const {renderToStaticMarkup}=require('react-dom/server')
const {createElement}=require('react')
const assert=require('node:assert/strict')
const {PGlite}=require('@electric-sql/pglite')
const file='components/journal-workspace.tsx'
function render(source,entries){
  const js=ts.transpileModule(source,{fileName:file,compilerOptions:{
    target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS
  }}).outputText
  const exports={}
  const modules={'react':require('react'),'react/jsx-runtime':require('react/jsx-runtime'),
    'next/link':{default:'a'},'next/navigation':{useRouter:()=>({})},'@/app/actions/journal':{}}
  new Function('require','exports',js)(name=>modules[name],exports)
  return renderToStaticMarkup(createElement(exports.JournalWorkspace,{
    entries,notes:entries,insights:[],trades:[],initialTradeId:null
  }))
}
;(async()=>{
  const pg=new PGlite()
  try{
    await pg.exec(`CREATE TABLE journal_entry(id uuid default gen_random_uuid(), situation text, "occurredAt" timestamp default now(),version int default 1,kind text default 'user_note',"sourceRefs" jsonb default '[]');
      INSERT INTO journal_entry(situation) VALUES ('Bestand');`)
    const read=async()=> (await pg.query('SELECT * FROM journal_entry ORDER BY situation')).rows
    const current=fs.readFileSync(file,'utf8')
    assert.match(render(current,await read()),/Bestand/)
    await pg.exec("INSERT INTO journal_entry(situation) VALUES ('Neue Notiz')")
    const snapshot=JSON.stringify(await read())
    const old=execFileSync('git',['show','backup/desk-6ad66a9:'+file],{encoding:'utf8'})
    for(const src of [old,current]){
      const html=render(src,await read())
      assert.match(html,/Bestand/)
      assert.match(html,/Neue Notiz/)
      assert.equal(JSON.stringify(await read()),snapshot)
    }
    console.log('Journal rollback OK')
  }finally{await pg.close()}
})()
