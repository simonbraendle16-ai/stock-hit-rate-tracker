const {fs,path,chromium,pages,root,wait,api}=require('./desk-test-data.cjs')
;(async()=>{
const browser=await chromium.launch({channel:'msedge'})
try{
const p=await browser.newPage({reducedMotion:'reduce'})
const errors=new Set()
p.on('pageerror',e=>errors.add(e.message))
let data
await p.route('**/*',async r=>{
 const u=new URL(r.request().url()),k=u.pathname
 if(u.hostname!=='test.invalid'||r.request().method()!=='GET')return r.abort()
 if(Object.hasOwn(data,k)){await wait(k==='/api/sparklines'?700:200);return r.fulfill({contentType:'application/json',body:JSON.stringify(data[k])})}
 const file=path.resolve(root,'.'+k)
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''})
 if(k.endsWith('-content.html'))await wait(100)
 return r.fulfill({path:file})
})
for(const n of [6,500]){
data=api(n)
for(const width of [390,768,1366,1920]){
 await p.setViewportSize({width,height:width<1000?844:900})
 for(const i of [0,1,2,3,4,5,6,7]){
 errors.clear()
 const t=Date.now()
 await p.goto('https://test.invalid/'+pages[i]+'.html',{waitUntil:'domcontentloaded'})
 if(i)await p.waitForFunction(()=>document.querySelector('#stage iframe')?.contentDocument?.body?.innerText.length>10,null,{timeout:3500}).catch(()=>errors.add('no content'))
 const ready=Date.now()-t
 await wait(1000)
 const dims=await Promise.all(p.frames().map(f=>f.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.body.innerText.length])))
 console.log([n,width,i,ready,JSON.stringify(dims),...errors].join(';'))
 }
}
}
}finally{await browser.close()}})()
