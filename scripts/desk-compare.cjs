const {fs,path,chromium,pages,root,wait,api}=require('./desk-test-data.cjs')
;(async()=>{
const browser=await chromium.launch({channel:'msedge'})
try{
const p=await browser.newPage({reducedMotion:'reduce'})
const errors=new Set()
p.on('pageerror',e=>errors.add(e.message))
let data,before
const old=new Map(['desk/shell.js','desk/2-content.html','desk/3-content.html','journal-design/viewer.js','desk/6-content.html','journal-design/view.html','journal-design/journal.js'].map(name=>['/'+name,require('node:child_process').execFileSync('git',['show','9fb1f7f:public/'+name])]))
await p.route('**/*',async r=>{
 const u=new URL(r.request().url()),k=u.pathname
 if(u.hostname!=='test.invalid'||r.request().method()!=='GET')return r.abort()
 if(Object.hasOwn(data,k)){await wait(k==='/api/sparklines'?700:200);return r.fulfill({contentType:'application/json',body:JSON.stringify(data[k])})}
 const file=path.resolve(root,'.'+k)
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''})
 if(k.endsWith('-content.html'))await wait(100)
 if(before&&old.has(k))return r.fulfill({body:old.get(k),contentType:k.endsWith('html')?'text/html':'text/javascript'})
 return r.fulfill({path:file})
})
for(const n of [6,500]){
data=api(n)
for(const width of [1366]){
 await p.setViewportSize({width,height:width<1000?844:900})
 for(let trial=0;trial<=20;trial++)for(before of (trial%2?[false,true]:[true,false]))for(const i of [2,3,4,5,6]){
 errors.clear()
 const t=Date.now()
 await p.goto('https://test.invalid/'+pages[i]+'.html',{waitUntil:'domcontentloaded'})
 if(i)await p.waitForFunction(()=>document.querySelector('#stage iframe')?.contentDocument?.body?.innerText.length>10,null,{timeout:3500}).catch(()=>errors.add('no content'))
 const ready=Date.now()-t
 if(i===2||i===5)await p.waitForFunction(()=>{const w=document.querySelector('#stage iframe').contentWindow;return w.document.querySelector('#mine')?!w.document.querySelector('#mine').disabled:!window.sessionData.watchPending},null,{timeout:3500}).catch(()=>errors.add('unfinished'))
 const done=Date.now()-t
 const dims=await Promise.all(p.frames().map(f=>f.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.body.innerText.length])))
 console.log([n,trial,before?0:1,i,ready,done,JSON.stringify(dims),...errors].join(';'))
 }
}
}
}finally{await browser.close()}})()
