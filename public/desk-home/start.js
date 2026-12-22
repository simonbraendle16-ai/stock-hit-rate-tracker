// Originalansicht mit aggregierten persönlichen Dokumentationszahlen.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const weekday = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
  const total = values => values.reduce((a,b) => a+b, 0)
  const clocks = [undefined,'Asia/Tokyo','Europe/London','America/New_York'].map(timeZone =>
    new Intl.DateTimeFormat('de-DE',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}))

  class DeskOverview extends HTMLElement {
    constructor() {
      super()
      this.attachShadow({mode:'open'}).append(document.querySelector('#overview').content.cloneNode(true))
      this.find = selector => this.shadowRoot.querySelector(selector)
      this.paused = reduced.matches
      this.photos = [...this.shadowRoot.querySelectorAll('#photos img')]
      this.find('#photos').classList.add('first-paint')
      this.active = Math.max(0, this.photos.findIndex(photo => photo.dataset.later === 'assets/images/0-3.jpg'))
      this.generation = 0
    }

    connectedCallback() {
      if(this.ready) return
      this.ready = true
      this.setupPhotos()
      this.setupClocks()
      this.setupProfit()
      const query=new URLSearchParams(location.search)
      fetch('/desk-activity?'+query,{cache:'no-store'})
        .then(response => response.ok ? response.json() : null)
        .then(model => this.showMonth(model))
        .catch(() => this.showMonth(null))
      this.find('.down').onclick = e => { e.preventDefault(); this.jump('activity') }
      document.addEventListener('visibilitychange',()=>this.refresh())
      reduced.addEventListener('change',()=>{ if(reduced.matches) this.pause(true) })
    }

    async setupProfit() {
      const area=this.find('#weekdayProfit')
      const [depot,period]=area.querySelectorAll('select')
      const modes=area.querySelectorAll('button')
      const plot=area.querySelector('.profitPlot'),status=area.querySelector('[role=status]')
      const details=area.querySelector('details')
      const names=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag']
      const format=new Intl.NumberFormat('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'})
      try {
        const response=await fetch('/desk-data/weekdays'+location.search,{cache:'no-store'})
        if(!response.ok) throw new Error('weekdays')
        const {accounts,active,month}=await response.json()
        if(!accounts.length){status.textContent='Kein Depot vorhanden.';return}
        period.options[0].textContent=new Date(month+'-01T12:00Z').toLocaleDateString('de-DE',{year:'numeric',month:'long',timeZone:'UTC'})
        for(const a of accounts) depot.add(new Option(a.name+' · '+(a.currency||'Währung fehlt'),String(a.id)))
        if(active!=null) depot.value=String(active)
        depot.hidden=period.hidden=false
        let average=false
        function draw() {
          const account=accounts[depot.selectedIndex]
          const {days,weekend,incomplete}=account[period.value]
          const values=days.map(d=>d.count ? d.cents/(average?d.count:1)/100 : 0)
          const up=Math.max(0,...values),down=Math.max(0,...values.map(v=>-v))
          const scale=68/(up+down||1)
          plot.style.setProperty('--baseline',(up+down?16+up*scale:50)+'%')
          plot.replaceChildren()
          days.forEach(({count},i)=>{
            const column=document.createElement('div')
            column.className=values[i]<0?'loss':''
            column.innerHTML='<div class="profitAxis"><i><b></b></i></div><strong></strong><small></small>'
            column.querySelector('i').style.height=Math.abs(values[i])*scale+'%'
            column.querySelector('b').textContent=count?format.format(values[i]):'–'
            column.querySelector('strong').textContent=names[i]
            column.querySelector('small').textContent=count===1?'1 Trade':count+' Trades'
            plot.append(column)
          })
          modes.forEach((b,i)=>b.setAttribute('aria-pressed',String(average===(i===1))))
          status.textContent=!account.currency?'Kontowährung fehlt.':days.some(d=>d.count)?'':'Keine auswertbaren Trades für Montag bis Freitag.'
          details.hidden=false
          details.querySelector('p').textContent='Abgeschlossene Trades nach Eröffnung in Berliner Zeit. Der Durchschnitt teilt das Nettoergebnis durch die Anzahl der ausgewerteten Trades je Wochentag. Ausgeschlossen im Zeitraum: '+weekend+' am Wochenende, '+incomplete+' ohne vollständiges Ergebnis. Im Depot ohne Eröffnungsdatum: '+account.undated+'.'
        }
        modes.forEach((b,i)=>b.onclick=()=>{average=i===1;draw()})
        depot.onchange=period.onchange=draw
        draw()
      } catch {
        status.textContent='Wochentage konnten nicht geladen werden. '
        const retry=document.createElement('button')
        retry.textContent='Erneut versuchen'
        retry.onclick=()=>{status.textContent='Laden …';depot.replaceChildren();this.setupProfit()}
        status.append(retry)
      }
    }

    jump(id) {
      this.find('#'+id).scrollIntoView({behavior:reduced.matches?'instant':'smooth'})
    }

    refresh() {
      clearTimeout(this.clockTimer)
      clearTimeout(this.photoTimer)
      if(this.hidden || document.hidden) return
      this.tick()
      if(!this.paused) this.photoTimer=setTimeout(()=>this.move(1),60000)
    }

    setupClocks() {
      const cities = [...this.shadowRoot.querySelectorAll('#cities time')]
      for(let n=0;n<=24;n+=3) {
        const label=document.createElement('span')
        label.style.left=n/24*100+'%'
        label.textContent=String(n).padStart(2,'0')
        this.find('#scale').append(label)
      }
      // Daily city hours, not a live market status. Use browser wall time for the shared axis.
      const rows=cities.map((time,i)=>{
        const row=time.parentElement
        const caption=document.createElement('span')
        caption.append(...row.childNodes)
        row.append(caption)
        return {row,caption,start:[9,8,8][i],clock:clocks[i+1]}
      })
      let day
      const drawDay=now=>{
        const date=new Date(now)
        const label=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
        for(const {row,caption,start,clock} of rows){
          const ranges=[]
          for(let m=0;m<1440;m+=15){
            date.setHours(0,m,0,0)
            const hour=Number(clock.format(date).slice(0,2))
            if(hour<start||hour>=start+9)continue
            const last=ranges.at(-1)
            if(last&&last.end===m)last.end+=15
            else ranges.push({begin:m,end:m+15})
          }
          row.replaceChildren()
          let widest=0
          for(const {begin,end} of ranges){
            const bar=document.createElement('b')
            bar.style.left=begin/14.4+'%'
            bar.style.width=(end-begin)/14.4+'%'
            if(end-begin>widest){bar.append(caption);widest=end-begin}
            row.append(bar)
          }
          row.title=ranges.map(r=>label(r.begin)+' – '+label(r.end)).join(', ')+' · Ortszeit'
          caption.setAttribute('aria-label',caption.firstChild.textContent+' '+row.title)
        }
      }
      this.tick=()=>{
        const now=new Date()
        if(day!==now.toDateString()){day=now.toDateString();drawDay(now)}
        this.find('#here').textContent=clocks[0].format(now)+' · Ortszeit'
        this.find('#needle').style.left=(now.getHours()*3600+now.getMinutes()*60+now.getSeconds())/864+'%'
        cities.forEach((time,i)=>{ time.textContent=clocks[i+1].format(now) })
        this.clockTimer=setTimeout(this.tick,1000-now.getMilliseconds())
      }
      this.refresh()
    }

    setupPhotos() {
      const [prev,next,pause]=this.shadowRoot.querySelectorAll('#controls button')
      prev.onclick=()=>this.move(-1)
      next.onclick=()=>this.move(1)
      pause.onclick=()=>this.pause(!this.paused)
      this.photos.forEach((im,i)=>{im.alt=['Dom von Siena','Gotische Kathedrale','Alpen','Kreuzgang'][i]})
      this.updatePauseLabel()
      this.move(0)
    }

    updatePauseLabel() {
      const button=this.find('#pause')
      button.textContent=this.paused?'▷':'Ⅱ'
      button.title=this.paused?'Bildwechsel starten':'Bildwechsel pausieren'
      button.setAttribute('aria-label',button.title)
    }

    pause(paused) {
      this.paused=paused
      this.updatePauseLabel()
      this.refresh()
    }

    async move(delta) {
      const generation=++this.generation
      const length=this.photos.length
      clearTimeout(this.photoTimer)
      this.active=(this.active+delta+length)%length
      for(let n=0;n<length;n++){
        const i=(this.active+n*(delta<0?-1:1)+length)%length
        const photo=this.photos[i]
        if(!photo.src) {
          photo.fetchPriority='high'
          photo.src=photo.dataset.later
        }
        try { await photo.decode() } catch {
          if(generation!==this.generation) return
          continue
        }
        if(generation!==this.generation) return
        this.active=i
        this.photos.forEach(img=>{
          img.classList.toggle('on',img===photo)
          img.setAttribute('aria-hidden',String(img!==photo))
        })
        if(this.find('#photos').classList.contains('first-paint')){
          void photo.offsetWidth
          this.find('#photos').classList.remove('first-paint')
        }
        this.refresh()
        return
      }
      this.pause(true)
      this.find('#photos').setAttribute('aria-label','Motive nicht verfügbar')
    }

    showMonth(model) {
      const calendar=this.find('#calendar'),bars=this.find('#bars')
      const note=this.find('#note'),metrics=this.find('#metrics')
      const plot=this.find('#line')
      const showUnavailable=()=>{
        this.find('#activity .row span').textContent='–'
        this.find('#review h3').textContent='Keine Monatsdaten'
        metrics.textContent='Der Monatsrückblick ist nicht verfügbar.'
        note.textContent='Die Monatsdaten konnten nicht geladen werden.'
        plot.hidden=true
      }
      if(!model || !Array.isArray(model.counts) || !Array.isArray(model.labels)) return showUnavailable()
      const {year,month,counts,labels}=model
      const date=new Date(Date.UTC(year,month-1,1))
      const length=new Date(Date.UTC(year,month,0)).getUTCDate()
      if(!Number.isInteger(year)||!Number.isInteger(month)||month<1||month>12||
         labels.length!==3||counts.length!==length||counts.some(row=>!Array.isArray(row)||row.length!==3||
         row.some(n=>!Number.isSafeInteger(n)||n<0))) return showUnavailable()
      const offset=(date.getUTCDay()+6)%7
      const format=options=>date.toLocaleDateString('de-DE',{...options,timeZone:'UTC'})
      const monthName=format({month:'long'}),caption=monthName+' '+year
      const captionBox=this.find('#activity .row span')
      const picker=document.createElement('input')
      picker.type='month'
      picker.value=year+'-'+String(month).padStart(2,'0')
      picker.max=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',dateStyle:'short'}).format(new Date()).slice(0,7)
      picker.setAttribute('aria-label','Aktivitätsmonat')
      picker.style.cssText='background:transparent;color:inherit;font:inherit;border:0;color-scheme:dark;max-width:100%'
      picker.onchange=()=>{
        if(picker.value&&picker.validity.valid)location.assign('?month='+picker.value+'#activity')
      }
      captionBox.replaceChildren(picker)
      if(location.hash==='#activity')requestAnimationFrame(()=>this.jump('activity'))
      this.find('#review h3').textContent=caption
      const days=counts.map(total)
      const values=labels.map((_,k)=>total(counts.map(row=>row[k])))
      values.push(days.filter(Boolean).length)
      const fields=[...labels,'aktive Tage']
      for(const [k,value] of values.entries()) {
        const cell=document.createElement('div'),num=document.createElement('b')
        num.textContent=value+(k===3?' / '+length:'')
        cell.append(num,fields[k]);metrics.append(cell)
      }
      const point=this.drawChart(days,format({month:'short'}))
      const announce=(title,n)=>{
        const strong=document.createElement('strong')
        strong.textContent=title
        note.replaceChildren(strong,' · '+n+(n===1?' Eintrag':' Einträge'))
      }
      note.setAttribute('aria-live','polite')
      for(const day of weekday){
        const el=document.createElement('span')
        el.textContent=day;el.className='muted';calendar.append(el)
      }
      const byDay=Array(7).fill(0)
      days.forEach((v,i)=>{
        byDay[(offset+i)%7]+=v
        const button=document.createElement('button')
        if(!i)button.style.gridColumnStart=String(offset+1)
        button.textContent=i+1
        if(v)button.dataset.on=''
        const title=(i+1)+'. '+monthName
        button.title=v+(v===1?' Eintrag':' Einträge')
        button.setAttribute('aria-label',title+', '+button.title)
        button.onclick=()=>{
          calendar.querySelector('.selected')?.classList.remove('selected')
          button.classList.add('selected')
          announce(title,v);point(i)
          this.dispatchEvent(new CustomEvent('day-summary',{detail:{title:title+' '+year,labels,values:counts[i],sum:v}}))
        }
        calendar.append(button)
      })
      const scale=Math.min(12,178/Math.max(1,...byDay))
      byDay.forEach((n,i)=>{
        const button=document.createElement('button'),bar=document.createElement('i'),label=document.createElement('span')
        bar.style.height=n*scale+'px';label.textContent=weekday[i]
        button.append(String(n),bar,label)
        button.onclick=()=>{
          calendar.querySelector('.selected')?.classList.remove('selected')
          announce(weekday[i]+' · '+monthName,n)
        }
        bars.append(button)
      })
    }

    drawChart(days,month) {
      const plot=this.find('#line'),detail=this.find('#detail')
      let running=0,selected=days.length-1
      const cumulative=days.map(v=>running+=v)
      const maximum=Math.max(3,Math.ceil(running/3)*3)
      const x=i=>36+(plot.clientWidth-52)*i/(days.length-1)
      const y=v=>12+(plot.clientHeight-42)*(1-v/maximum)
      const point=i=>{
        selected=Math.max(0,Math.min(days.length-1,i))
        detail.textContent=(selected+1)+'. '+month+' · +'+days[selected]+' am Tag · '+cumulative[selected]+' gesamt'
        const dot=this.find('#dot')
        if(!dot)return
        dot.setAttribute('cx',x(selected))
        dot.setAttribute('cy',y(cumulative[selected]))
      }
      const draw=()=>{
        if(plot.clientWidth<60)return
        const path='M'+cumulative.map((v,i)=>x(i)+' '+y(v)).join(' L')
        const ticks=[0,6,13,20,days.length-1]
        plot.innerHTML='<defs><linearGradient id="glow" x2="0" y2="1"><stop stop-color="var(--c1)" stop-opacity=".42"/><stop offset="1" stop-color="var(--c1)" stop-opacity=".015"/></linearGradient></defs>'+
        [0,1,2,3].map(i=>'<text y="'+(y(i*maximum/3)+4)+'">'+i*maximum/3+'</text><path d="M36 '+y(i*maximum/3)+'H'+(plot.clientWidth-16)+'" stroke="#23292a"/>').join('')+
        ticks.map(i=>'<text text-anchor="middle" x="'+x(i)+'" y="'+(plot.clientHeight-6)+'">'+(i+1)+'</text>').join('')+
        '<path d="'+path+' V'+y(0)+' H36Z" fill="url(#glow)"/><path d="'+path+'" stroke="var(--c0)" fill="none" stroke-width="3"/><circle id="dot" r="5" stroke="#000" fill="var(--c0)"/>'
        point(selected)
      }
      new ResizeObserver(draw).observe(plot)
      plot.onpointermove=e=>point(Math.round((e.clientX-plot.getBoundingClientRect().left-36)*(days.length-1)/(plot.clientWidth-52)))
      plot.onpointerleave=()=>point(days.length-1)
      plot.onkeydown=e=>{
        if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
          e.stopPropagation()
          e.preventDefault()
          point(selected+(e.key==='ArrowRight'?1:-1))
        }
      }
      return point
    }
  }
  customElements.define('desk-overview',DeskOverview)
})()
