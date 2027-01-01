/* Shared by index.html and radar.html: helpers, official colors, warnings, and the radar layer. */
'use strict';
const $=s=>document.getElementById(s), C=WX.counties, API='https://api.weather.gov';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ST={AL:'Alabama',MS:'Mississippi',TN:'Tennessee'};
const TZ='America/Chicago';
const clock=d=>new Date(d).toLocaleTimeString('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit'});
const dayKey=d=>new Date(d).toLocaleDateString('en-US',{timeZone:TZ});
const when=d=>(dayKey(d)===dayKey(Date.now())?'':new Date(d).toLocaleDateString('en-US',{timeZone:TZ,weekday:'long'})+' ')+clock(d);
const get=async u=>{const a=new AbortController(),t=setTimeout(()=>a.abort(),20000);
  try{const r=await fetch(u,{signal:a.signal,cache:'no-cache'});if(!r.ok)throw Error(r.status);return await r.json()}finally{clearTimeout(t)}};
C.forEach(c=>{c.same='0'+({AL:'01',MS:'28',TN:'47'}[c.s])+c.id.slice(3);c.full=`${c.n} County, ${ST[c.s]}`});

/* Official National Weather Service colors. Never recolor these to match the brand. */
const NWS={'Tornado Warning':'#FF0000','Extreme Wind Warning':'#FF8C00','Severe Thunderstorm Warning':'#FFA500','Flash Flood Warning':'#8B0000','Snow Squall Warning':'#C71585','Tornado Watch':'#FFFF00','Severe Thunderstorm Watch':'#DB7093','Flash Flood Statement':'#8B0000','Severe Weather Statement':'#00FFFF','Flood Warning':'#00FF00','Flood Watch':'#2E8B57','Flash Flood Watch':'#2E8B57','Flood Advisory':'#00FF7F','Flood Statement':'#00FF00','Ice Storm Warning':'#8B008B','Blizzard Warning':'#FF4500','Winter Storm Warning':'#FF69B4','Winter Storm Watch':'#4682B4','Winter Weather Advisory':'#7B68EE','Extreme Cold Warning':'#0000FF','Extreme Cold Watch':'#5F9EA0','Cold Weather Advisory':'#AFEEEE','High Wind Warning':'#DAA520','High Wind Watch':'#B8860B','Wind Advisory':'#D2B48C','Lake Wind Advisory':'#D2B48C','Dense Fog Advisory':'#708090','Freeze Warning':'#483D8B','Freeze Watch':'#00FFFF','Frost Advisory':'#6495ED','Extreme Heat Warning':'#C71585','Extreme Heat Watch':'#800000','Heat Advisory':'#FF7F50','Red Flag Warning':'#FF1493','Fire Weather Watch':'#FFDEAD','Tropical Storm Warning':'#B22222','Tropical Storm Watch':'#F08080','Hurricane Warning':'#DC143C','Hurricane Watch':'#FF00FF','Special Weather Statement':'#FFE4B5','Hazardous Weather Outlook':'#EEE8AA','Air Quality Alert':'#808080'};
const ORDER=Object.keys(NWS);
const color=e=>NWS[e]||'#C8CDD3';
const ink=h=>{const f=i=>{const v=parseInt(h.slice(i,i+2),16)/255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(1)+.7152*f(3)+.0722*f(5)>.179?'#000':'#fff'};
const rank=a=>{const i=ORDER.indexOf(a.event);return(a.emergency?-100:0)+(i<0?(/Warning/.test(a.event)?19.5:60):i)};

function name(a){return a.emergency?(/Tornado/.test(a.event)?'Tornado Emergency':'Flash Flood Emergency'):a.event}
function places(h){if(h.length===C.length)return'All 27 counties';return Object.keys(ST).map(s=>{const n=h.filter(c=>c.s===s).map(c=>c.n);return n.length?`<b>${ST[s]}:</b> ${n.join(', ')}`:''}).filter(Boolean).join('<br>')}

async function fetchAlerts(q){
  const j=await get(`${API}/alerts/active?${q}`);
  if(!Array.isArray(j.features))throw Error('format');
  return j.features.filter(f=>f.properties.status==='Actual'&&f.properties.messageType!=='Cancel'&&new Date(f.properties.ends||f.properties.expires)>Date.now()).map(f=>{
    const p=f.properties,g=p.geocode||{},m=p.parameters||{};
    const hit=C.filter(c=>(g.SAME||[]).includes(c.same)||(g.UGC||[]).includes(c.id)||(g.UGC||[]).includes(c.z));
    const emergency=(m.tornadoDamageThreat||[]).includes('CATASTROPHIC')||(m.flashFloodDamageThreat||[]).includes('CATASTROPHIC');
    const v=/\.([A-Z]{4})\.([A-Z]{2})\.([A-Z])\.(\d{4})\./.exec(m.VTEC?.[0]||'');
    /* What this message does, the way SSRAS reads it (fetcher._vtec_kind): new, update or ending. */
    const act=(m.VTEC||[]).map(x=>/\/[OTEX]\.([A-Z]{3})\./.exec(x)?.[1]).filter(Boolean),kind=!act.length||act.some(x=>/NEW|EXA|EXB/.test(x))?'new':act.every(x=>/CAN|EXP|UPG/.test(x))?'ending':'update';
    return{id:f.id,kind,zones:p.affectedZones||[],key:v?v.slice(1).join('.'):f.id||p.event+p.sent,event:p.event,until:p.ends||p.expires,head:p.headline,text:p.description,do:p.instruction,office:p.senderName,area:p.areaDesc,hit,st:[...new Set((g.UGC||[]).map(u=>u.slice(0,2)))],geo:f.geometry,emergency,motion:m.eventMotionDescription?.[0],hail:m.maxHailSize?.[0],wind:m.maxWindGust?.[0],seen:m.tornadoDetection?.[0],threat:(/^Tor/.test(p.event)?m.tornadoDamageThreat:/^Sev/.test(p.event)?m.thunderstormDamageThreat:m.flashFloodDamageThreat)?.[0]}
  }).sort((a,b)=>rank(a)-rank(b))}
function facts(a){return[a.seen&&`Tornado: ${esc(a.seen.toLowerCase())}`,a.wind&&/[1-9]/.test(a.wind)&&`Wind up to ${esc(a.wind.toLowerCase())}`,a.hail&&+a.hail>0&&`Hail up to ${esc(a.hail)} in`].filter(Boolean).join('. ')}

/* Radar: NWS 1 km composite, read one grid cell at a time, then repainted in the GRLevel3 colors Tim uses on air.
   SCALE is the official NWS color for 0, 0.5, 1 ... 74.5 dBZ, taken from the NWS legend. */
const RAD='https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows';
const SCALE='939bb58d96b38993b28590b1808cb07a87ae7684ad7281ac6c7dab6678a96276a86074a75c71a6586ea5566ca4536aa44f67a34b64a14962a14660a04460a04769a6496faa4b76ae4f7fb35289b9548fbd5695c1599fc75ca8cc5eaece5db1cb5cb6c55abbc059bebc58c2b957c7b355cbae54cfaa53d2a751d69f49d68e43d6833ed67736d6672dd65528d64a22d63f1bd62e12d61d0ed5140ece140ec5130dbc120db5120daf120ca6110c9c100c96100b90100b880f0b820e0b7f0e0a7b0d0a770d0a710c0a6e0b0a6b0b0a660a0961090e6109226b083f7b075d8b0670960584a005a2b004bfc002d3ca02e7d501ffe101fcdb06fad80af9d40ef7cf14f4c919f2c51df0c120eebc26ebb62bebb32decb329efb324f1b21ef3b21bf5b217f7b212fab20cfbb108fdb105fd0101f20202eb0404e30505d80707cd0909c50a0bbe0b0cb30d0ea80f10a21011a40e0fa60d0ea70b0ba8090aaa0809ac0607ad0405ae0303b00202fffdfffbecfff9e1fef7d5fef4c5fef0b4fdeea9fdeb9efde88dfde57cfce474fce674fcea75fded74fdef74fdf175fef575fef875fefa75fffc75ffab00fca000f69a00f39300ef8900eb7f00e57900e27200df6800da5e00d5'.match(/.{6}/g).map(h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)));
const GR=[[10,[164,164,255],[100,100,192]],[20,[64,128,255],[32,64,128]],[30,[0,255,0],[0,128,0]],[40,[255,255,0],[255,128,0]],[50,[255,0,0],[160,0,0]],[60,[255,0,255],[128,0,128]],[70,[255,255,255],[128,128,128]],[80,[128,128,128],[128,128,128]]];
const LUT=Array.from({length:700},(_,i)=>{const v=10+i/10;let b=Math.min(GR.length-2,Math.max(0,Math.floor(v/10)-1));const r=GR[b],t=(v-r[0])/10;return[0,1,2].map(c=>Math.round(r[1][c]+(r[2][c]-r[1][c])*t))});
const seenColor=new Map();
function dbz(r,g,b){const k=r<<16|g<<8|b;let v=seenColor.get(k);if(v===undefined){let best=0,bd=1e9;SCALE.forEach((c,i)=>{const d=(c[0]-r)**2+(c[1]-g)**2+(c[2]-b)**2;if(d<bd){bd=d;best=i}});v=best/2;seenColor.set(k,v)}return v}
let smooth=true;
/* Where a picture comes from: the national composite, or one radar. inv = grid cells per degree at a zoom. */
const NATIONAL={id:'',name:'Radar',url:RAD,layer:'conus_bref_qcd',late:10,inv:()=>100};
const oneRadar=(id,lat,lon,tdwr)=>{const l=id.toLowerCase(),d=tdwr?4:5;return{id,name:id,url:`https://opengeo.ncep.noaa.gov/geoserver/${l}/ows`,layer:l+(tdwr?'_bref1':'_sr_bref'),late:20,inv:z=>z<7?50:z<9?100:z<10.5?200:400,bounds:L.latLngBounds([lat-d,lon-d],[lat+d,lon+d])}};
const RadarLayer=L.GridLayer.extend({
  createTile(p,done){
    const N=256,src=this.options.src,I=src.inv(p.z),c=document.createElement('canvas');c.width=c.height=N;
    const z=p.z,n=N*2**z,lonAt=x=>x/n*360-180,latAt=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI;
    /* Ask for a box lined up on the radar's own 0.01 degree cells, one image pixel for each cell. */
    const x0=Math.floor((lonAt(p.x*N)+130)*I)-1,x1=Math.ceil((lonAt((p.x+1)*N)+130)*I)+1,y0=Math.floor((55-latAt(p.y*N))*I)-1,y1=Math.ceil((55-latAt((p.y+1)*N))*I)+1,w=x1-x0,h=y1-y0;
    const i=new Image();i.crossOrigin='anonymous';
    i.onerror=()=>done(Error('radar tile'),c);
    i.onload=()=>{
      const s=document.createElement('canvas');s.width=w;s.height=h;const sg=s.getContext('2d',{willReadFrequently:true});sg.drawImage(i,0,0);
      const a=sg.getImageData(0,0,w,h).data,v=new Float32Array(w*h);let any=false;
      for(let k=0;k<v.length;k++){if(a[k*4+3]>127){v[k]=dbz(a[k*4],a[k*4+1],a[k*4+2]);if(v[k]>=10)any=true}else v[k]=-20}
      if(any){const g=c.getContext('2d'),o=g.createImageData(N,N),d=o.data,X=new Float32Array(N);
        for(let x=0;x<N;x++)X[x]=(lonAt(p.x*N+x+.5)+130)*I-x0;
        for(let y=0;y<N;y++){const Y=(55-latAt(p.y*N+y+.5))*I-y0;
          for(let x=0;x<N;x++){let q;
            if(smooth){const fx=X[x]-.5,fy=Y-.5,ix=Math.max(0,Math.min(w-2,Math.floor(fx))),iy=Math.max(0,Math.min(h-2,Math.floor(fy))),tx=fx-ix,ty=fy-iy,k=iy*w+ix;
              q=(v[k]*(1-tx)+v[k+1]*tx)*(1-ty)+(v[k+w]*(1-tx)+v[k+w+1]*tx)*ty}
            else q=v[Math.floor(Y)*w+Math.floor(X[x])];
            if(q>=10){const l=LUT[Math.min(699,Math.round((q-10)*10))],k=(y*N+x)*4;d[k]=l[0];d[k+1]=l[1];d[k+2]=l[2];d[k+3]=255}}}
        g.putImageData(o,0,0)}
      done(null,c)};
    i.src=`${src.url}?service=WMS&version=1.1.1&request=GetMap&layers=${src.layer}&styles=&format=image/png&transparent=true&srs=EPSG:4326&width=${w}&height=${h}&bbox=${(x0/I-130).toFixed(4)},${(55-y1/I).toFixed(4)},${(x1/I-130).toFixed(4)},${(55-y0/I).toFixed(4)}&time=${this.options.time}`;
    return c}});

/* Loop player used by both maps. label(text, late) paints the clock. */
function radarLoop(map,playBtn,label,opacity,src=NATIONAL){
  let frames=[],at=0,timer=null;
  const show=i=>{at=i;frames.forEach((f,k)=>f.layer.setOpacity(k===i?opacity:0));clock_()};
  const clock_=()=>{const f=frames[at];if(!f)return;const late=Date.now()-frames.at(-1).t>src.late*60000;label(src.name+(late?' is old: ':' at ')+clock(f.t),late)};
  const start=()=>{if(!frames.length)return;frames.forEach(f=>{if(!map.hasLayer(f.layer))f.layer.addTo(map)});let hold=0;timer=setInterval(()=>{if(at===frames.length-1&&hold++<3)return;hold=0;show((at+1)%frames.length)},450);playBtn.textContent='Stop loop'};
  const stop=()=>{clearInterval(timer);timer=null;playBtn.textContent='Play loop';if(frames.length)show(frames.length-1)};
  playBtn.onclick=()=>timer?stop():start();
  async function load(){
    const my=src;
    try{
      const a=new AbortController(),k=setTimeout(()=>a.abort(),20000);let x;
      try{const r=await fetch(src.url+'?service=WMS&version=1.3.0&request=GetCapabilities',{signal:a.signal});if(!r.ok)throw 0;x=await r.text()}finally{clearTimeout(k)}
      if(my!==src)return;
      const X=new DOMParser().parseFromString(x,'text/xml'),Y=[...X.querySelectorAll('Layer')].find(l=>[...l.children].some(c=>c.localName==='Name'&&c.textContent.split(':').pop()===src.layer))||X;
      const T=Y.querySelector('Dimension[name="time"]').textContent.trim().split(',').map(s=>s.trim()).filter(s=>!isNaN(new Date(s)));
      const last=new Date(T.at(-1)).getTime();
      if(frames.length&&frames.at(-1).t===last){clock_();return}
      /* Newest scan plus the scans closest to 8, 16 ... 48 minutes earlier. */
      const pick=[...new Set(Array.from({length:7},(_,i)=>{const want=last-(6-i)*8*60000;return T.reduce((m,s)=>Math.abs(new Date(s)-want)<Math.abs(new Date(m)-want)?s:m)}))];
      const old=frames,playing=!!timer;clearInterval(timer);timer=null;
      frames=pick.map(s=>old.find(f=>f.s===s)||{s,t:new Date(s).getTime(),layer:new RadarLayer({src,time:s,...(src.bounds&&{bounds:src.bounds}),pane:'radar',opacity:0,maxZoom:14})});
      const top=frames.at(-1).layer.addTo(map);
      /* Keep the previous picture up until the new one has arrived. */
      const gone=old.filter(f=>!frames.includes(f)),prev=old.at(-1);let swapped=false;
      const swap=()=>{if(swapped||my!==src)return;swapped=true;show(frames.length-1);gone.forEach(f=>f.layer.remove());if(playing)start()};
      if(prev)prev.layer.setOpacity(opacity);
      top.once('load',swap);setTimeout(swap,6000);if(!prev)swap();
    }catch{if(my!==src)return;if(!frames.length)label(`${src.name} is not loading`,true);else clock_()}}
  /* Change radars: clear the old picture at once so one radar is never shown under another's name. */
  function use(s){if(s.id===src.id)return;clearInterval(timer);timer=null;playBtn.textContent='Play loop';frames.forEach(f=>f.layer.remove());frames=[];at=0;src=s;label(`Loading ${s.id||'radar'}`,false);load()}
  load();setInterval(load,120000);setInterval(clock_,30000);
  return{load,use,redraw(){frames.forEach(f=>map.hasLayer(f.layer)&&f.layer.redraw())}}}

/* ---------- "Live now" banner on both pages ----------
   YouTube does not let a web page ask whether a channel is live, so this reads live.json from the poster's public folder:
   {"live":true,"checked":<unix seconds>}. No file, a failed load or a check over 15 minutes old all mean no banner.
   Preview it on this PC only by adding ?live=test to the address. */
const LIVE_URL='https://raw.githubusercontent.com/SawmanTim/FCWXTH-Poster/main/live.json';
const liveTest=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&/[?&]live=test\b/.test(location.search);
function liveShow(on){
  let b=$('live');if(!on){b?.remove();return}
  if(b)return;b=document.createElement('a');b.id='live';b.href='https://www.youtube.com/@timhaithcockweather/live';b.target='_blank';b.rel='noopener';
  b.innerHTML='<b>LIVE NOW</b><span>Tim is on the air.</span><u>Watch on YouTube</u>';
  /* On the radar it sits in the header beside the title, so the map loses no room. */
  const h=document.querySelector('.ssr h1');h?h.after(b):document.querySelector('header').before(b)}
const liveOn=(j,now=Date.now())=>j?.live===true&&Math.abs(now/1000-j.checked)<900;
async function liveCheck(){if(liveTest){liveShow(true);return}let j=null;try{j=await get(LIVE_URL)}catch{}liveShow(liveOn(j))}
liveCheck();setInterval(()=>{if(!document.hidden)liveCheck()},120000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)liveCheck()});
