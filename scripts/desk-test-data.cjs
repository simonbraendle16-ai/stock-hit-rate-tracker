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
module.exports={fs,path,chromium,pages,root,wait,api}
