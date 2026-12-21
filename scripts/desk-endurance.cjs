const fs=require('node:fs'),path=require('node:path')
const {chromium}=require(process.env.PW_CORE||'playwright-core')
const pages=['desk-home/index','desk/1','desk/2','desk/3','desk/4','journal-design/index','desk/6','desk-archive/index']
const root=path.resolve('public')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const years=['2026'],months=Array(12).fill(0)
const list=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const api=n=>({
'/journal/personal':list(n,i=>({year:2026,month:i%12,lesson:'Notiz '+i,theme:'Geduld',feeling:'Ruhig',type:'Notiz'})),
'/archiv/documents':list(n,i=>({id:'j'+i,kind:i%3,date:'2026-01-01',dateLabel:'01.01.2026',title:'Dokument '+i,subtitle:'Test',text:'Notiz '+i,symbol:'AB',links:[]})),
'/desk-data/watch':list(Math.min(n,100),i=>({id:i+1,ticker:'AB'+i,name:'Test '+i,section:'Liste',market:''})),
'/api/sparklines':{sparks:{}},'/desk-data/trades':{rows:[],accounts:[]},
'/desk-data/waves':{waves:[],durations:[],rows:[],years,year:years[0],months,matrices:months.map(()=>list(3,()=>[0,0,0]))},
'/desk-data/summary':{accounts:[],history:{timeline:[],scope:'Test'},year:2026},
'/api/daily-sheet':{date:'2026-12-16',answers:[],states:[],revision:0},'/desk-activity':null})
;(async()=>{
const browser=await chromium.launch({channel:'msedge'})
try{
const p=await browser.newPage({reducedMotion:'no-preference'})
const errors=new Set()
p.on('pageerror',e=>errors.add(e.message))
let data,reads=0
await p.route('**/*',async r=>{
 const u=new URL(r.request().url()),k=u.pathname
 if(u.hostname!=='test.invalid'||r.request().method()!=='GET')return r.abort()
 if(Object.hasOwn(data,k)){reads++;await wait(k==='/api/sparklines'?1800:1300);return r.fulfill({contentType:'application/json',body:JSON.stringify(data[k])})}
 const file=path.resolve(root,'.'+k)
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''})
 if(k.endsWith('-content.html'))await wait(100)
 return r.fulfill({path:file})
})

const assert=require('node:assert/strict')

p.setDefaultTimeout(7500)
const failures=[]
for(const n of [0,6,240,1000]){
 data=api(n)
 for(const width of [390,768,1366,1920]){
  try{
   await p.setViewportSize({width,height:width<1000?844:900})
   reads=0
   await p.goto('https://test.invalid/'+pages[5]+'.html')
   const f=p.frameLocator('#stage iframe')
   await f.locator('#mine:enabled').waitFor()
   const pic=f.locator('header img.shown')
   await pic.waitFor({state:'attached'})
   const scene=()=>pic.getAttribute('src')
   const images=new Set([await scene()])
   for(let j=0;j<5;j++){
    const prev=await scene()
    await p.waitForFunction(old=>document.querySelector('#stage iframe').contentDocument.querySelector('header img.shown')?.getAttribute('src')!==old,prev,{timeout:16000})
    images.add(await scene())
   }
   await f.locator('#new').click()
   await f.locator('#forward').click()
   await f.locator('#moment').fill('Entwurf '+n)
   const paused=await scene()
   await wait(11000)
   assert.equal(await scene(),paused)
   assert.equal(await f.locator('#moment').inputValue(),'Entwurf '+n)
   p.once('dialog',d=>d.accept())
   await f.locator('#exit').click()
   await wait(11000)
   assert.notEqual(await scene(),paused)
   assert.equal(images.size,5)
   assert.equal(reads,1)
   await p.goto('https://test.invalid/'+pages[7]+'.html')
   const archive=p.frameLocator('#stage iframe')
   await archive.locator('#query').fill('Notiz')
   await archive.locator('#tab1').click()
   const current=await archive.locator('header img.shown').getAttribute('src')
   await wait(11000)
   assert.notEqual(await archive.locator('header img.shown').getAttribute('src'),current)
   assert.equal(await archive.locator('#query').inputValue(),'Notiz')
   assert.equal(reads,2)
   console.log('PASS',n,width,images.size,reads)
  }catch(e){failures.push([n,width,e.message.slice(0,100)]);console.log('FAIL',failures.at(-1))}
 }
}
assert.deepEqual(failures,[])
assert.deepEqual([...errors],[])
}finally{await browser.close()}})()
