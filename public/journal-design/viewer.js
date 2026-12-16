window.installViewer=function installViewer(document,editor){
const $=s=>document.querySelector(s);
const vp=$('#viewport'),picture=$('#picture');
let factor=1,fitting=true,drag=null;
function zoom(value,x=vp.clientWidth/2,y=vp.clientHeight/2){
 if(!picture.naturalWidth||!vp.clientWidth)return;
 const rect=vp.getBoundingClientRect(),old=picture.getBoundingClientRect();
 const px=(rect.left+x-old.left)/old.width,py=(rect.top+y-old.top)/old.height;
 factor=Math.max(Math.min(.05,vp.clientWidth/picture.naturalWidth,vp.clientHeight/picture.naturalHeight),Math.min(8,value));
 picture.style.width=picture.naturalWidth*factor+'px';picture.style.height=picture.naturalHeight*factor+'px';
 vp.scrollLeft=px*picture.offsetWidth-x;vp.scrollTop=py*picture.offsetHeight-y;
 $('#scale').textContent=Math.round(factor*100)+' %'
}
function fit(){fitting=true;if(picture.naturalWidth)zoom(Math.min(vp.clientWidth/picture.naturalWidth,vp.clientHeight/picture.naturalHeight))}
function manual(z,x,y){fitting=false;zoom(z,x,y)}
picture.onload=fit;new document.defaultView.ResizeObserver(()=>{if(fitting&&editor.open)fit()}).observe(vp);
$('#fit').onclick=fit;$('#actual').onclick=()=>manual(1);$('#plus').onclick=()=>manual(factor*1.35);$('#minus').onclick=()=>manual(factor/1.35);
vp.onwheel=e=>{e.preventDefault();const r=vp.getBoundingClientRect();manual(factor*(e.deltaY<0?1.18:1/1.18),e.clientX-r.left,e.clientY-r.top)};
vp.onpointerdown=e=>{if(e.button!==0)return;drag=[e.clientX,e.clientY,vp.scrollLeft,vp.scrollTop];vp.setPointerCapture(e.pointerId)};
vp.onpointermove=e=>{if(drag){vp.scrollLeft=drag[2]+drag[0]-e.clientX;vp.scrollTop=drag[3]+drag[1]-e.clientY}};
vp.onlostpointercapture=()=>drag=null;
function enlarge(){const full=editor.classList.toggle('large');$('#expand').textContent=full?'Zurück zum Eintrag':'⛶ Großansicht';fit();$('#expand').focus()}
$('#expand').onclick=enlarge;vp.ondblclick=enlarge;
return {fit,enlarge,resetZoom(){fitting=true}}
}
