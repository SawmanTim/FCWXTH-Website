/* The severe weather briefing on the home page. SevereBriefing/public.py writes assets/briefing/latest.json after each 3 AM and 3 PM run. */
(()=>{
const $=i=>document.getElementById(i),e=t=>String(t??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const C=[['#34475a','#fff'],['#66A366','#000'],['#FFE066','#000'],['#FFA366','#000'],['#E06666','#000'],['#EE99EE','#000']],N=['','Marginal','Slight','Enhanced','Moderate','High'];
const fig=p=>`<figure class="brfig"><a href="assets/briefing/${e(p.src)}" target="_blank" rel="noopener"><img src="assets/briefing/${e(p.src)}" alt="${e(p.title)}. ${e(p.note)}" width="${+p.w}" height="${+p.h}" loading="lazy"></a><figcaption><b>${e(p.title)}</b><span>${e(p.note)}</span></figcaption></figure>`;
let shown='';
async function show(){
  let d;try{const r=await fetch('assets/briefing/latest.json',{cache:'no-cache'});if(!r.ok)throw 0;d=await r.json();if(!Array.isArray(d.text)||!d.made)throw 0}catch{return}
  const made=new Date(d.made),hours=(Date.now()-made)/36e5,late=hours>14,key=d.made+late;
  if(hours>48){$('briefing').hidden=$('brNav').hidden=true;return}   // two days old says nothing useful
  if(key===shown)return;shown=key;
  const n=Math.max(0,Math.min(5,+d.level||0));
  $('brStamp').textContent='Made '+made.toLocaleString('en-US',{timeZone:'America/Chicago',weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit'})+' Central';
  $('brText').innerHTML='<div>'+(late?'<p class="old">This briefing is older than usual. Check weather.gov for the latest.</p>':'')
    +(n?`<span class="brlevel" style="--c:${C[n][0]};--t:${C[n][1]}">Level ${n} of 5: ${N[n]}</span>`:'')
    +`<h3>${e(d.head)}</h3>${d.text.map(t=>`<p>${e(t)}</p>`).join('')}</div><p class="do"><b>What to do</b>${e(d.do)}</p>`;
  const p=d.pictures||[];$('brMain').innerHTML=p[0]?fig(p[0]):'';$('brMain').className=p[0]&&p[0].h>p[0].w?'tall':'';$('brMore').innerHTML=p.slice(1).map(fig).join('');
  $('briefing').hidden=$('brNav').hidden=false}
// Tap a graphic: it opens large over the page. Arrows go through them; X, Esc or a tap outside closes it.
const big=document.createElement('dialog');big.id='brBig';big.setAttribute('aria-label','Briefing graphic, large view');
big.innerHTML='<div class="bar"><span id="brNum"></span><button type="button" id="brX" aria-label="Close">&times;</button></div><div class="pic"><img alt=""></div><p><b></b><span></span></p><button type="button" class="go" id="brPrev" aria-label="Previous graphic">&#8249;</button><button type="button" class="go" id="brNext" aria-label="Next graphic">&#8250;</button>';
document.body.append(big);
let list=[],at=0;
// Mouse zoom: click a spot, roll the wheel, drag to move. Phones keep their own pinch.
let k=1,x=0,y=0,grab=null,slid=false;
const pic=big.querySelector('.pic'),im=big.querySelector('img');im.draggable=false;
const lay=()=>{const mx=Math.max(0,(im.offsetWidth*k-pic.clientWidth)/2),my=Math.max(0,(im.offsetHeight*k-pic.clientHeight)/2);
  x=Math.max(-mx,Math.min(mx,x));y=Math.max(-my,Math.min(my,y));im.style.transform=k>1?`translate(${x}px,${y}px) scale(${k})`:'';pic.classList.toggle('in',k>1)};
const zoom=(to,v)=>{to=Math.max(1,Math.min(5,to));const b=pic.getBoundingClientRect(),px=v.clientX-b.left-b.width/2,py=v.clientY-b.top-b.height/2;
  x=px-(px-x)*to/k;y=py-(py-y)*to/k;k=to;if(k===1)x=y=0;lay()};
const flat=()=>{k=1;x=y=0;grab=null;lay()};
pic.addEventListener('wheel',v=>{v.preventDefault();zoom(k*Math.exp(-Math.max(-120,Math.min(120,v.deltaMode?v.deltaY*40:v.deltaY))*.002),v)},{passive:false});
pic.addEventListener('pointerdown',v=>{slid=false;if(v.pointerType==='touch'||v.button||k===1)return;grab={x:v.clientX-x,y:v.clientY-y,sx:v.clientX,sy:v.clientY};pic.setPointerCapture(v.pointerId)});
pic.addEventListener('pointermove',v=>{if(!grab)return;if(Math.hypot(v.clientX-grab.sx,v.clientY-grab.sy)>4)slid=true;if(slid){x=v.clientX-grab.x;y=v.clientY-grab.y;lay()}});
for(const n of['pointerup','pointercancel'])pic.addEventListener(n,()=>{grab=null});
pic.addEventListener('click',v=>{if(slid){slid=false;v.stopPropagation();return}
  if(v.pointerType==='touch')return;
  if(k>1){v.stopPropagation();flat()}else if(v.target===im){v.stopPropagation();zoom(2.5,v)}});
addEventListener('resize',flat);
const put=i=>{flat();at=(i+list.length)%list.length;const f=list[at],m=big.querySelector('img');m.src=f.src;m.alt=f.alt;m.width=f.w;m.height=f.h;
  big.querySelector('p b').textContent=f.title;big.querySelector('p span').textContent=f.note;$('brNum').textContent=list.length>1?`${at+1} of ${list.length}`:'';
  $('brPrev').hidden=$('brNext').hidden=list.length<2};
$('briefing').addEventListener('click',v=>{const a=v.target.closest('.brfig a');if(!a||v.ctrlKey||v.metaKey||v.shiftKey||!big.showModal)return;v.preventDefault();
  const all=[...document.querySelectorAll('#briefing .brfig')];
  list=all.map(f=>{const m=f.querySelector('img');return{src:f.querySelector('a').href,alt:m.alt,w:m.getAttribute('width'),h:m.getAttribute('height'),title:f.querySelector('b').textContent,note:f.querySelector('figcaption span').textContent}});
  put(all.indexOf(a.closest('.brfig')));document.documentElement.style.overflow='hidden';big.showModal()});
big.addEventListener('close',()=>{flat();document.documentElement.style.overflow=''});
big.addEventListener('click',v=>{if(v.target.closest('.go'))put(at+(v.target.closest('#brNext')?1:-1));else if(v.target.closest('#brX')||!v.target.closest('img,p,.bar'))big.close()});
big.addEventListener('keydown',v=>{if(list.length>1&&(v.key==='ArrowRight'||v.key==='ArrowLeft')){v.preventDefault();put(at+(v.key==='ArrowRight'?1:-1))}});
show();setInterval(show,600000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)show()});
})();
