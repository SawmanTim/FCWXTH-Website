{
/* ---------- map ---------- */
let dragged=false;
const area=L.featureGroup();
const map=L.map('map',{zoomControl:false,scrollWheelZoom:false,minZoom:6,maxZoom:11,zoomSnap:.25,dragging:!L.Browser.mobile,attributionControl:false});
L.control.zoom({position:'topleft'}).addTo(map);
map.createPane('radar').style.zIndex=300; map.createPane('lines').style.zIndex=400; map.createPane('warn').style.zIndex=450; map.createPane('names').style.zIndex=600;
map.getPane('names').style.pointerEvents='none';
WX.states.forEach(r=>L.polyline(r,{pane:'lines',color:'#8d99a6',weight:1.5,interactive:false}).addTo(map));
const shape={};
C.forEach(c=>{shape[c.id]=L.polygon(c.r,{pane:'lines',color:'#f4b321',weight:1,opacity:.65,fillColor:'#1d2835',fillOpacity:0}).addTo(area).bindTooltip(c.full,{sticky:true}).on('click',()=>choose(c.id,true))});
area.addTo(map);
const LABEL=['Russellville','Florence','Cullman','Decatur','Hamilton','Jasper','Fayette','Tupelo','Corinth','Aberdeen','Lawrenceburg','Savannah','Pulaski','New Albany','Iuka'];
C.filter(c=>LABEL.includes(c.seat)).forEach(c=>L.marker(c.ll,{pane:'names',interactive:false,keyboard:false,icon:L.divIcon({className:'city',iconSize:[0,0],html:`<span class="${c.seat==='Lawrenceburg'?'up ':''}${['Pulaski','Iuka','Savannah','Aberdeen','New Albany'].includes(c.seat)?'minor':''}">${c.seat}</span>`})}).addTo(map));
const near=()=>$('map').classList.toggle('far',map.getZoom()<7.7);map.on('zoomend',near);
const fit=()=>map.fitBounds(area.getBounds(),{paddingTopLeft:[10,10],paddingBottomRight:[10,70]});
fit();near();
new ResizeObserver(()=>{map.invalidateSize();if(!dragged)fit()}).observe($('map'));
map.on('zoomstart dragstart',e=>{if(e.type==='dragstart')dragged=true});
const warnLayer=L.layerGroup().addTo(map);

radarLoop(map,$('play'),(t,late)=>{$('radarTime').textContent=t;$('radarTime').classList.toggle('late',late)},.85);

/* ---------- alerts ---------- */
let alerts=null,lastGood=0,current=null,station=null,spcToday=null,soon=null;
const ZONES=[...new Set(C.flatMap(c=>[c.id,c.z]))].join(',');
async function loadAlerts(){
  try{
    alerts=(await fetchAlerts('zone='+ZONES)).filter(a=>a.hit.length);
    lastGood=Date.now();
  }catch{}
  drawAlerts();
}
function drawAlerts(){
  const h=$('headline'),sub=$('sub'),box=$('alerts'),stale=Date.now()-lastGood>5*60000;
  warnLayer.clearLayers();
  if(!lastGood||stale){
    /* Never show an all-clear when the feed is down. */
    h.textContent='Warnings are not loading right now';h.style.color='';
    sub.innerHTML='This does not mean there are none. Check <a href="https://www.weather.gov" target="_blank" rel="noopener">weather.gov</a>, your weather radio or your phone.';
    box.innerHTML='';$('alertStamp').textContent=lastGood?`Last good update ${clock(lastGood)}. Trying again every minute.`:'Trying again every minute.';
    document.title='Franklin County Weather with Tim Haithcock';
    drawCountyAlert();return;
  }
  const w=alerts.filter(a=>/Warning/.test(a.event)),n=alerts.length;
  /* The big banner steps aside for dangerous storms, so the warning comes first. */
  $('hero').hidden=alerts.some(a=>/^(Tornado|Severe Thunderstorm|Flash Flood|Extreme Wind) Warning/.test(a.event));
  if(!n){h.textContent='No warnings in our 27 counties right now';sub.textContent='No watches or advisories either, from Alabama to Mississippi to Tennessee.'}
  else if(w.length){const c=new Set(w.flatMap(a=>a.hit.map(x=>x.id))).size,k=new Set(w.map(name)),t=k.size===1?[...k][0]:'';
    h.textContent=t?(w.length===1?`${t} in effect`:`${w.length} ${t.replace(/y$/,'ie')}s in effect`):`${w.length} warnings in effect`;
    sub.textContent=`${c} of our 27 counties ${c===1?'is':'are'} under a warning.`+(n>w.length?` ${n-w.length} other ${n-w.length===1?'alert is':'alerts are'} listed below.`:'')}
  else{h.textContent=n===1?`${alerts[0].event} in effect`:`${n} weather alerts in effect`;sub.textContent='No warnings right now. Here is what the National Weather Service has out.'}
  const open=new Set([...box.querySelectorAll('details[open]')].map(d=>d.dataset.k));
  box.innerHTML=n?alerts.map(a=>{const c=color(a.event),k=esc(a.event+a.until+a.hit.length);
    const fx=facts(a);
    return`<article class="al" style="--c:${c};--t:${ink(c)}"><h3>${esc(name(a))}</h3><div><p><b>Until ${esc(when(a.until))}</b></p><p>${places(a.hit)}</p>${fx?`<p>${fx}</p>`:''}<details data-k="${k}"${open.has(k)?' open':''}><summary>Read the full alert</summary><pre>${esc([a.head,a.text,a.do].filter(Boolean).join('\n\n'))}</pre></details><p class="stamp">${esc(a.office)}</p></div></article>`}).join(''):quiet();
  $('alertStamp').textContent=`Checked ${clock(lastGood)}. Updates every minute. Source: National Weather Service.`;
  document.title=(w.length?`(${w.length}) `:'')+'Franklin County Weather with Tim Haithcock';
  [...alerts].reverse().forEach(a=>{const c=color(a.event);
    if(a.geo)L.geoJSON(a.geo,{pane:'warn',interactive:false,style:{color:c,weight:3.5,fillColor:c,fillOpacity:.12}}).addTo(warnLayer);
    else if(/Watch|Warning|Advisory/.test(a.event))a.hit.forEach(x=>L.polygon(x.r,{pane:'lines',interactive:false,stroke:false,fillColor:c,fillOpacity:.25}).addTo(warnLayer))});
  drawCountyAlert();
}
function quiet(){
  const l=spcToday;
  if(l==null&&!soon)return'';
  return`<div class="quiet">${l!=null?`<dl><div><dt>Severe risk today</dt><dd>${l.short}</dd></div></dl>`:''}${soon?`<div class="soon"><h2>${esc(soon.c.n)} County, ${soon.c.s}</h2>${soon.p.map(x=>`<p><b>${esc(x.name)}</b><span>${esc(x.shortForecast)}, ${x.isDaytime?'high':'low'} ${x.temperature}°</span></p>`).join('')}<a href="#county">Pick your county</a></div>`:''}</div>`}
function drawCountyAlert(){
  const c=C.find(x=>x.id===current),b=$('countyAlert');if(!c)return;
  if(!lastGood||Date.now()-lastGood>5*60000){b.textContent='Warnings are not loading. Check weather.gov.';return}
  const m=alerts.filter(a=>a.hit.includes(c));
  b.innerHTML=m.length?m.map(a=>`<span style="--c:${color(a.event)};--t:${ink(color(a.event))}">${esc(name(a))} until ${esc(when(a.until))}</span>`).join(''):`No watches, warnings or advisories for ${esc(c.n)} County.`}

/* ---------- Tim's own station ---------- */
async function loadStation(){
  try{const j=await get('https://raw.githubusercontent.com/SawmanTim/FCWXTH-Poster/main/state.json'),l=j.station.live,at=(l.saved||j.station.last_obs_at)*1000;
    station=Date.now()-at<60*60000&&Number.isFinite(l.tempF)?{at,tempF:l.tempF,feels:l.feelsF,fl:l.feels_label,dew:l.dewF,hum:l.humidity,dir:l.wind_dir,wind:l.wind_mph,gust:l.gust_mph,rain:l.precip_accum,rate:l.precip_rate,tz:l.tz,press:l.pressure_in,high:l.high_today,low:l.low_today}:null;
  }catch{station=null}
  drawCard();own();if(lastGood)drawAlerts();
}
/* Same layout as the card on Facebook and DESKTOP-4 (FCWXTH_Current_Conditions_Graphic_Design_Specification.md). */
const fx1=v=>Number.isFinite(v)?v.toFixed(1):'--',fx2=v=>Number.isFinite(v)?v.toFixed(2):'--',fx0=v=>Number.isFinite(v)?Math.round(v):'--';
function drawCard(){
  const s=station,b=$('wcard');
  if(!s){b.innerHTML='<p class="off">Tim\'s weather station is not reporting right now. Your county forecast below is still up to date.</p>';return}
  const old=Math.round((Date.now()-s.at)/60000),d=new Date(s.at);
  const tile=(k,v,c='')=>`<div class="tile ${c}"><dt>${k}</dt><dd>${esc(v)}</dd></div>`;
  b.innerHTML=`<div class="wc-head"><h2>Franklin County Weather with Tim Haithcock</h2><p><b>CURRENT CONDITIONS</b><i>•</i>Phil Campbell, AL</p></div>
  <div class="wc-main"><div><p class="wc-temp">${fx1(s.tempF)}°</p><p class="wc-feels"><b>${esc(s.fl||'Feels Like')}</b> ${fx1(s.feels)}°</p></div><dl>${tile('WIND &amp; GUST',`${s.dir||'--'} ${fx1(s.wind)} / ${fx1(s.gust)} mph`,'wind')}</dl></div>
  <dl class="wc-grid">${tile('DEWPOINT',fx1(s.dew)+'°F')}${tile('HUMIDITY',fx0(s.hum)+'%')}${tile('PRESSURE',fx2(s.press)+' in')}${tile('PRECIP RATE',fx2(s.rate)+' in/hr')}${tile('PRECIP ACCUM',fx2(s.rain)+' in')}${tile('TODAY HIGH / LOW',`${fx0(s.high)}° / ${fx0(s.low)}°`)}</dl>
  <div class="wc-foot"><p>As of ${clock(d)} ${esc(s.tz||'')} · ${d.toLocaleDateString('en-US',{timeZone:TZ,month:'short',day:'numeric',year:'numeric'})}${old>=15?` <b class="oldr">This reading is ${old} minutes old</b>`:''}</p><p>Observed at our station "<b>Franklin County Weather with Tim Haithcock</b>" · KALPHILC8 · via Weather Underground</p></div>`}
setInterval(drawCard,60000);

/* ---------- county forecast ---------- */
$('pick').innerHTML=Object.keys(ST).map(s=>`<optgroup label="${ST[s]}">${C.filter(c=>c.s===s).map(c=>`<option value="${c.id}">${c.n}, ${s}</option>`).join('')}</optgroup>`).join('');
$('pick').onchange=e=>choose(e.target.value);
let job=0;
function choose(id,scroll){
  const c=C.find(x=>x.id===id)||C.find(x=>x.id==='ALC059');current=c.id;$('pick').value=c.id;
  try{localStorage.setItem('fcwxth-county',c.id)}catch{}
  C.forEach(x=>shape[x.id].setStyle({weight:x.id===c.id?3.5:1,opacity:x.id===c.id?1:.65}));shape[c.id].bringToFront();
  $('countyTitle').textContent=c.full;drawCountyAlert();
  ['obs','hourly','week'].forEach(k=>$(k).innerHTML='<p class="msg">Loading</p>');$('fcStamp').textContent='';
  if(scroll)$('county').scrollIntoView();
  forecast(c,++job)}
const num=(v,u='')=>v==null||!Number.isFinite(v)?'Not reported':Math.round(v)+u;
function card(d){$('obs').innerHTML=`<h3>Latest reading, ${esc(when(d.at))}</h3><p class="msg">${esc(d.place)}</p><p class="t">${Math.round(d.t)}°</p>${d.sky?`<p><b>${esc(d.sky)}</b></p>`:''}<dl>${d.rows.map(r=>`<div><dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd></div>`).join('')}</dl><p class="stamp">${esc(d.src)}</p>`}
const windy=(d,w,g)=>!(w>=1)&&!(g>=1)?'Calm':`${d||''} ${Math.round(w)} mph${g>=w+3?`, gusts ${Math.round(g)}`:''}`.trim();
async function forecast(c,n){
  let p;try{p=(await get(`${API}/points/${c.ll}`)).properties}catch{if(n===job){['hourly','week'].forEach(k=>$(k).textContent='The forecast is not loading. It will try again in a few minutes.');$('obs').innerHTML='<p>Current conditions are not loading.</p>'}return}
  observe(c,n,p);
  get(p.forecastHourly).then(j=>n===job&&hourly(j.properties.periods.filter(x=>new Date(x.endTime)>Date.now()).slice(0,24))).catch(()=>{if(n===job)$('hourly').textContent='The hourly forecast is not loading.'});
  get(p.forecast).then(j=>{if(n!==job)return;week(j.properties.periods);soon={c,p:j.properties.periods.slice(0,3)};if(lastGood)drawAlerts();$('fcStamp').textContent=`Forecast for ${c.seat}, issued ${when(j.properties.updateTime||j.properties.generatedAt)}. Source: National Weather Service ${OFF[c.o][0]}. All times are Central.`}).catch(()=>{if(n===job)$('week').textContent='The seven-day forecast is not loading.'})}
/* Franklin County uses Tim's own station while it is reporting; every other county uses its nearest airport. */
function own(){const s=station;if(!s||current!=='ALC059')return false;
  card({place:"Tim's weather station, Phil Campbell",at:s.at,t:s.tempF,rows:[['Feels like',num(s.feels,'°')],['Wind',windy(s.dir,s.wind,s.gust)],['Humidity',num(s.hum,'%')],['Dew point',num(s.dew,'°')]],src:'KALPHILC8, via Weather Underground.'});return true}
async function observe(c,n,p){
  if(c.id==='ALC059'){if(!station)await loadStation();if(n!==job||own())return}
  try{const L4=(await get(p.observationStations)).features.slice(0,4);
    for(const f of L4){let o;try{o=(await get(`${API}/stations/${f.properties.stationIdentifier}/observations/latest`)).properties}catch{continue}
      if(n!==job)return;if(o.temperature?.value==null||Date.now()-new Date(o.timestamp)>2*3600e3)continue;
      const F=v=>v?.value==null?null:v.value*9/5+32,M=v=>v?.value==null?0:v.value*.621371,D=o.windDirection?.value,dir=D==null?'':['N','NE','E','SE','S','SW','W','NW'][Math.round(D/45)%8];
      return card({place:f.properties.name,t:F(o.temperature),sky:o.textDescription,rows:[['Feels like',num(F(o.windChill)??F(o.heatIndex)??F(o.temperature),'°')],['Wind',o.windSpeed?.value==null?'Not reported':windy(dir,M(o.windSpeed),M(o.windGust))],['Humidity',num(o.relativeHumidity?.value,'%')],['Dew point',num(F(o.dewpoint),'°')]],at:o.timestamp,src:'Nearest reporting station.'})}
    throw 0}catch{if(n===job)$('obs').innerHTML='<h3>Latest reading</h3><p>No nearby station has reported in the last two hours.</p>'}}
let hrs=null;
function hourly(p){hrs=p;const b=$('hourly'),W=Math.max(260,b.clientWidth),T=p.map(x=>x.temperature),R=p.map(x=>x.probabilityOfPrecipitation?.value||0),top=Math.max(...R),dry=top<10,H=dry?236:350,base=dry?204:318;
  const lo=Math.min(...T),hi=Math.max(...T),x=i=>16+i*(W-32)/(p.length-1),y=t=>140-(t-lo)/Math.max(hi-lo,6)*100,step=W<480?6:3,hr=d=>new Date(d).toLocaleTimeString('en-US',{timeZone:TZ,hour:'numeric'});
  const bw=(W-32)/p.length*.66,anc=i=>i===0?'start':i>p.length-2?'end':'middle';
  /* a label sits just above or just below the line it spans, whichever is closer to its dot */
  const over=i=>{const a=anc(i),l=x(i)-(a==='start'?4:a==='end'?34:19),r=l+38;let m=y(T[i]),n=m;for(let k=0;k<T.length-1;k++)for(let f=0;f<=1;f+=.1){const q=x(k)+f*(x(k+1)-x(k));if(q>=l&&q<=r){const v=y(T[k])+f*(y(T[k+1])-y(T[k]));m=Math.min(m,v);n=Math.max(n,v)}}return y(T[i])-m<=n-y(T[i])+6?m-11:n+22};
  b.innerHTML=`<svg style="height:${H}px" viewBox="0 0 ${W} ${H}" role="img" aria-label="Temperature from ${lo} to ${hi} degrees. Highest rain chance ${Math.max(...R)} percent."><text x="0" y="12">Temperature</text><polyline points="${T.map((t,i)=>x(i)+','+y(t)).join(' ')}" fill="none" stroke="#f4b321" stroke-width="3" stroke-linejoin="round"/>${T.map((t,i)=>i%step?'':`<circle cx="${x(i)}" cy="${y(t)}" r="4" fill="#f4b321"/><text class="v" x="${x(i)}" y="${over(i)}" text-anchor="${anc(i)}">${t}°</text>`).join('')}
  <text x="0" y="192">Chance of rain${dry?top?`: ${top}% at most`:": none expected":""}</text><line x1="0" x2="${W}" y1="${base+.5}" y2="${base+.5}" stroke="#34475a"/>${dry?'':R.map((r,i)=>`<rect x="${x(i)-bw/2}" y="${318-r*.95}" width="${bw}" height="${r*.95}" fill="#2f8cff"/>`+(i%step||!r?'':`<text class="v" x="${x(i)}" y="${312-r*.95}" text-anchor="${anc(i)}">${r}%</text>`)).join('')}
  ${p.map((q,i)=>i%step?'':`<text x="${i?x(i):4}" y="${base+22}" text-anchor="${anc(i)}">${hr(q.startTime)}</text>`).join('')}</svg>`}
let lastW=0;new ResizeObserver(e=>{const w=e[0].contentRect.width;if(hrs&&$('hourly').querySelector('svg')&&Math.abs(w-lastW)>4)hourly(hrs);lastW=w}).observe($('hourly'));
function week(P){const D=[];P.forEach(p=>{const k=p.isDaytime?dayKey(p.startTime):null;
    if(p.isDaytime)D.push({k,d:p});else if(D.length&&!D.at(-1).n)D.at(-1).n=p;else D.push({n:p})});
  $('week').innerHTML=D.slice(0,7).map(({d,n},i)=>{const a=d||n,r=Math.max(d?.probabilityOfPrecipitation?.value||0,n?.probabilityOfPrecipitation?.value||0);
    return`<div class="day"><b>${esc(a.name)}</b><span class="hl">${d?d.temperature+'°':''}${n?`<i>${d?'':'Low '}${n.temperature}°</i>`:''}</span><span class="r"><b>${r}%</b>rain chance</span><p>${esc((d||n).shortForecast)}${d&&n&&n.shortForecast!==d.shortForecast?`. Night: ${esc(n.shortForecast)}`:''}</p></div>`}).join('')}

/* ---------- Storm Prediction Center outlook ---------- */
const LV={TSTM:[0,'#C1E9C1','Thunderstorms, not severe'],MRGL:[1,'#66A366','Level 1 of 5, Marginal'],SLGT:[2,'#FFE066','Level 2 of 5, Slight'],ENH:[3,'#FFA366','Level 3 of 5, Enhanced'],MDT:[4,'#E06666','Level 4 of 5, Moderate'],HIGH:[5,'#EE99EE','Level 5 of 5, High']};
const inRing=(x,y,r)=>{let k=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[a,b]=r[i],[c,d]=r[j];if(b>y!==d>y&&x<(c-a)*(y-b)/(d-b)+a)k=!k}return k};
const inPoly=(x,y,p)=>inRing(x,y,p[0])&&!p.slice(1).some(h=>inRing(x,y,h));
const touches=(c,g)=>{const P=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:[];
  return P.some(p=>c.r.some(r=>r.some(([a,b])=>inPoly(b,a,p)))||inPoly(c.ll[1],c.ll[0],p)||p[0].some(([x,y])=>c.r.some(r=>inRing(y,x,r))))};
const sx=o=>(o+89.4)*83*4.2,sy=a=>(35.52-a)*100*4.2;
const PATH=Object.fromEntries(C.map(c=>[c.id,c.r.map(r=>'M'+r.map(([a,o])=>sx(o).toFixed(0)+' '+sy(a).toFixed(0)).join('L')+'Z').join('')]));
async function spc(){
  const out=await Promise.all([1,2,3].map(async d=>{try{const F=(await get(`https://www.spc.noaa.gov/products/outlook/day${d}otlk_cat.nolyr.geojson`)).features;
      const p=F[0]?.properties;if(!p||new Date(p.EXPIRE_ISO)<Date.now())throw 0;
      const got={};C.forEach(c=>{F.forEach(f=>{const l=f.properties.LABEL;if(LV[l]&&(!got[c.id]||LV[l][0]>LV[got[c.id]][0])&&touches(c,f.geometry))got[c.id]=l})});
      const top=Object.values(got).sort((a,b)=>LV[b][0]-LV[a][0])[0];return{got,top,p}}catch{return null}}));
  $('spc').innerHTML=out.map((o,i)=>{
    const day=i===0?'Today':new Date(o?.p.VALID_ISO||Date.now()+i*864e5).toLocaleDateString('en-US',{timeZone:TZ,weekday:'long'});
    if(!o)return`<article><h3>${day}</h3><strong>Not loading</strong><p>See spc.noaa.gov for this outlook.</p></article>`;
    const h=C.filter(c=>o.got[c.id]===o.top),lab=o.top?LV[o.top][2]:'No thunderstorms expected';
    return`<article><h3>${day}</h3><strong>${lab}</strong><p>${o.top?(h.length===27?'All 27 counties':`${h.length} of 27 counties${h.length<=6?': '+h.map(c=>c.n+' '+c.s).join(', '):''}`):'None of our 27 counties'}</p><svg viewBox="42 1 997 853" role="img" aria-label="County map: ${lab}">${C.map(c=>`<path d="${PATH[c.id]}" fill="${o.got[c.id]?LV[o.got[c.id]][1]:'#1d2835'}" stroke="#000" stroke-width="4"><title>${c.full}: ${o.got[c.id]?LV[o.got[c.id]][2]:'No thunderstorms expected'}</title></path>`).join('')}<path d="${PATH.ALC059}" fill="none" stroke="#f4b321" stroke-width="9"/></svg><p>Issued ${when(o.p.ISSUE_ISO)}</p></article>`}).join('');
  const t=out[0];spcToday=t?{short:t.top?LV[t.top][2].replace(' of 5,',','):'No storms expected'}:null;if(lastGood)drawAlerts()}

/* ---------- offices and video ---------- */
const OFF={HUN:['Huntsville, AL','hun'],BMX:['Birmingham, AL','bmx'],MEG:['Memphis, TN','meg'],OHX:['Nashville, TN','ohx']};
$('offices').innerHTML=Object.entries(OFF).map(([k,[n,u]])=>`<div><a href="https://www.weather.gov/${u}/" target="_blank" rel="noopener">NWS ${n}</a><br>${C.filter(c=>c.o===k).map(c=>`${c.n} ${c.s}`).join(', ')}</div>`).join('');
$('playVideo').onclick=()=>{$('player').innerHTML='<iframe src="https://www.youtube-nocookie.com/embed/videoseries?list=UUII1RCdoa0N05GCZ_w6jjFQ&autoplay=1" title="Newest video from Tim Haithcock Weather" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>'};

/* ---------- start, then keep fresh ---------- */
let saved;try{saved=localStorage.getItem('fcwxth-county')}catch{}
choose(saved||'ALC059');
loadAlerts();loadStation();spc();
setInterval(loadAlerts,60000);setInterval(loadStation,120000);setInterval(spc,900000);
setInterval(()=>forecast(C.find(c=>c.id===current),++job),900000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadAlerts()});
}
