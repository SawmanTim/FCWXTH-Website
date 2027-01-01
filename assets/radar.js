{
/* Web version of Storm Shepherd Radar. Stands alone: it never talks to Tim's PC or to SSRAS. */
const map=L.map('rmap',{zoomControl:false,attributionControl:false,preferCanvas:true,minZoom:3,maxZoom:14,zoomSnap:0,zoomDelta:.5,wheelPxPerZoomLevel:180,wheelDebounceTime:40,maxBounds:[[-45,-179],[78,-50]]});
L.control.zoom({position:'topright'}).addTo(map);
[['water',210],['back',220],['roads',230],['radar',300],['counties',340],['states',345],['cover',350],['shields',380],['spc',390],['warn',400],['places',450],['reports',460],['sites',470],['cn',500],['towns',510]].forEach(([n,z])=>{const p=map.createPane(n);p.style.zIndex=z;if(n!=='warn'&&n!=='spc'&&n!=='reports'&&n!=='places'&&n!=='sites')p.style.pointerEvents='none'});
const canvas=p=>L.canvas({pane:p,padding:.3});
const line=(pts,pane,renderer,color,weight,opacity=1)=>L.polyline(pts,{pane,renderer,color,weight,opacity,interactive:false,smoothFactor:1});
const area=L.latLngBounds(C.flatMap(c=>c.r.flat()));
const slim=matchMedia('(max-width:700px) and (min-height:481px)');   // an upright phone: see "Upright phone" below
const pad=()=>slim.matches?{paddingTopLeft:[10,($('top')?.offsetHeight||46)+12],paddingBottomRight:[10,92]}:innerWidth<701?{paddingTopLeft:[10,118],paddingBottomRight:[10,144]}:{paddingTopLeft:[20,30],paddingBottomRight:[20,78]};
/* No glide: Leaflet drops a move that arrives while another one is still gliding. */
const home=()=>map.fitBounds(area,{...pad(),animate:false});
home();

/* ---------- base map ---------- */
const rC=canvas('counties'),rS=canvas('states'),rR=canvas('roads'),rB=canvas('back'),rV=canvas('cover');
/* Lines between the 27 counties are a darker gold, so the thick outer border stands out. State lines are left white. */
line(WX.inner,'cover',rV,'#b07d12',2,1).addTo(map);
line(WX.edge,'cover',rV,'#f4b321',3,1).addTo(map);
const homeSt=L.layerGroup(WX.states.map(r=>line(r,'states',rS,'#fff',2.5))).addTo(map),homeCo=L.layerGroup().addTo(map);
const V='?v=1231b',json=u=>fetch(u).then(r=>{if(!r.ok)throw 0;return r.json()}),
  path=f=>{let y=0,x=0;const o=[];for(let i=0;i<f.length;i+=2)o.push([(y+=f[i])/1e5,(x+=f[i+1])/1e5]);return o};
const road={I:L.layerGroup(),U:L.layerGroup(),S:L.layerGroup(),R:L.layerGroup()},cn=L.layerGroup(),shields=L.layerGroup(),towns=L.layerGroup(),back=L.layerGroup();
let base=null;
const label=(ll,pane,cls,html)=>L.marker(ll,{pane,interactive:false,keyboard:false,icon:L.divIcon({className:cls,iconSize:[0,0],html})});
json('assets/map/base.json'+V).then(b=>{base=b;
  line(b.counties,'counties',rC,'#969696',1.2,.8).addTo(homeCo);
  /* GR3's own highway lines, tools/build_highways.py */
  line(b.roads.R.map(path),'roads',rR,'#af9669',1).addTo(road.R);line(b.roads.S.map(path),'roads',rR,'#96825f',1.4).addTo(road.S);line(b.roads.U.map(path),'roads',rR,'#af9669',1.8).addTo(road.U);line(b.roads.I.map(path),'roads',rR,'#d7b97d',2.4).addTo(road.I);
  detail()}).catch(()=>{});
/* Rivers and lakes in the 27 counties, GR3's blue, from the zoom where GR3 shows them. */
const water=L.layerGroup();let waterAsked=false;
function rivers(){const on=map.getZoom()>=8.7;map[on?'addLayer':'removeLayer'](water);if(!on||waterAsked)return;waterAsked=true;
  json('assets/map/water.json'+V).then(w=>line(w,'water',canvas('water'),'#375f96',1.3).addTo(water)).catch(()=>setTimeout(()=>{waterAsked=false},20000))}
/* ---------- the rest of the country ----------
   us.json is the wide view. Closer in, 2 degree cells load only where the visitor is looking. */
let us=null,wide=false;const wideL=L.layerGroup(),cell=new Map(),bounds2=(n)=>{const b=map.getBounds().pad(.05),o=[];for(let y=Math.floor(b.getSouth()/n)*n;y<b.getNorth();y+=n)for(let x=Math.floor(b.getWest()/n)*n;x<b.getEast();x+=n)o.push(y+'_'+x);return o};
json('assets/map/us.json'+V).then(u=>{us=u;us.has=new Set(u.cells);
  line(u.states,'states',rS,'#fff',1.8).addTo(wideL);line(u.I,'roads',rR,'#d7b97d',1.3,.8).addTo(wideL);drawSites();detail()}).catch(()=>{});
function country(){
  if(!us)return;const z=map.getZoom(),need=bounds2(2).filter(k=>us.has.has(k));wide=need.length>45||z<5.5;
  map[wide?'addLayer':'removeLayer'](wideL);map[wide?'removeLayer':'addLayer'](homeCo);
  /* WX.states is a rough stand-in. Once the exact Census lines are in, it goes away, or the state line shows twice. */
  map[wide||need.every(k=>cell.get(k)?.d)?'removeLayer':'addLayer'](homeSt);
  const want=new Set(wide?[]:need);
  cell.forEach((c,k)=>{if(!want.has(k)&&c.d){c.all.remove();c.U.remove();c.S.remove();if(cell.size>140)cell.delete(k)}});
  want.forEach(k=>{let c=cell.get(k);
    if(!c){cell.set(k,c={});json(`assets/map/us/${k}.json${V}`).then(d=>{c.d=d;c.all=L.layerGroup();c.U=L.layerGroup();c.S=L.layerGroup();
        if(d.c)line(d.c,'counties',rC,'#969696',1.2,.8).addTo(c.all);if(d.t)line(d.t,'states',rS,'#fff',2.5).addTo(c.all);if(d.I)line(d.I,'roads',rR,'#d7b97d',2.8).addTo(c.all);
        if(d.U)line(d.U,'roads',rR,'#af9669',1.8).addTo(c.U);if(d.S)line(d.S,'roads',rR,'#96825f',1.2).addTo(c.S);soon()}).catch(()=>cell.delete(k));return}
    if(!c.d)return;map.addLayer(c.all);map[z>=7.5?'addLayer':'removeLayer'](c.U);map[z>=9?'addLayer':'removeLayer'](c.S)})}
let soonT;const soon=()=>{clearTimeout(soonT);soonT=setTimeout(()=>{country();labels()},60)};
const from=(k,key)=>{const o=[...(base?.[key]||[])];if(!wide)bounds2(2).forEach(q=>{const d=cell.get(q)?.d?.[k];if(d)o.push(...d)});return o};
/* Labels never overlap: biggest places first, skip any that would touch one already placed. */
function labels(){
  if(!base&&!us)return;const z=map.getZoom(),v=map.getBounds().pad(.05),used=[];
  const free=(ll,w,h,dx=0)=>{const p=map.latLngToContainerPoint(ll),b=[p.x+dx-4,p.y-h/2-2,p.x+dx+w+4,p.y+h/2+2];if(used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1]))return false;used.push(b);return true};
  towns.clearLayers();cn.clearLayers();shields.clearLayers();
  if(us&&sitesOn)us.sites.forEach(s=>{const ll=[s[1],s[2]];if(v.contains(ll)&&!(s[4]&&z<TDZ)){const p=map.latLngToContainerPoint(ll);used.push(z<4.3?[p.x-6,p.y-6,p.x+6,p.y+6]:[p.x-14,p.y-14,p.x+62,p.y+(z>=PLZ?30:14)])}});
  const min=z<4.5?700000:z<5.5?300000:wide?100000:z<6.8?50000:z<7.5?20000:z<8.5?8000:z<9.5?2500:z<10.5?900:0;
  const P=(wide?us.cities:from('p','places')).filter(p=>p[3]>=min).sort((a,b)=>b[3]-a[3]);
  P.forEach(p=>{const ll=[p[1],p[2]];if(p[3]>=min&&v.contains(ll)&&free(ll,p[0].length*8.6+10,17))label(ll,'towns','city',`<span>${esc(p[0])}</span>`).addTo(towns)});
  if(z>=8)from('n','names').forEach(n=>{const w=n[0].length*8,o=map.latLngToContainerPoint([n[1],n[2]]);if(!v.contains([n[1],n[2]]))return;
    /* Slide the name up or down a little when a town name is in the way. */
    for(const d of[0,20,-20,34,-34]){const ll=map.containerPointToLatLng([o.x,o.y+d]);if(free(ll,w,16,-w/2)){label(ll,'cn','cn',`<span>${esc(n[0])}</span>`).addTo(cn);break}}});
  if(z>=8.5){const last={};from('s','shields').forEach(s=>{const ll=[s[2],s[3]],k=s[0]+s[1];if(!v.contains(ll)||(s[0]==='U'&&z<9.3))return;const p=map.latLngToContainerPoint(ll);if((last[k]||[]).some(q=>q.distanceTo(p)<260))return;if(free(ll,30,18,-15)){(last[k]||=[]).push(p);label(ll,'shields','sh',`<span class="${s[0]}">${esc(s[1])}</span>`).addTo(shields)}})}
  /* GR3's text layers. Exits first, then small places that are not already named on the map. */
  const W=['exit','town'].filter(k=>KIND[k].on&&z>=KIND[k].min);if(W.length)bounds2(1).forEach(k=>{const c=lab.get(k);if(c?.d||!labHas?.has(k)||c)return;lab.set(k,{});json(`assets/map/lab/${k}.json${V}`).then(d=>{lab.set(k,{d});soon()}).catch(()=>setTimeout(()=>lab.delete(k),20000))});
  const near=W.includes('town')?from('p','places').filter(p=>v.contains([p[1],p[2]])):[];
  W.forEach(k=>bounds2(1).forEach(q=>(lab.get(q)?.d?.[KIND[k].words]||[]).forEach(p=>{const ll=[p[0],p[1]],ex=k==='exit',w=p[2].length*(ex?11.800:9.100)+8;
    if(!v.contains(ll)||(!ex&&near.some(n=>n[0]===p[2]&&Math.abs(n[1]-p[0])<.06&&Math.abs(n[2]-p[1])<.06))||!free(ll,w,ex?20:15,-w/2))return;label(ll,'towns','wd '+k,`<span>${esc(p[2])}</span>`).addTo(towns)})));
}
const lab=new Map();let labHas=null;
/* ---------- hospitals, airports, schools, nursing homes, mobile home parks, RV parks and campgrounds ----------
   Same symbols as Tim's GR3 icons, redrawn as shapes. min = zoom where they appear. */
const disc=(c,i)=>`<circle cx="12" cy="12" r="10.5" fill="${c}" stroke="#fff" stroke-width="2"/>${i}`,letter=t=>`<text x="12" y="16.5" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="700" fill="#fff">${t}</text>`;
/* Tim 12/30/26: no places until this zoom, the same as GR3 (PLACE_ZOOM in gr3_regional.py). */
const PLACE_ZOOM=10.85,CHURCH_ZOOM=11.49; /* churches: two GR3 wheel clicks closer (1.25 x 1.25), Tim 12/31/26 */
/* Tim 12/31/26: every place is on to start. New save name, so choices saved before this do not keep them off. */
const KIND={
  hospital:{one:'hospital',many:'hospitals',on:true,min:PLACE_ZOOM,svg:'<rect x="1.5" y="1.5" width="21" height="21" fill="#fff" stroke="#888"/><path d="M9.5 4h5v5.500h5.500v5H14.500V20h-5v-5.500H4v-5h5.500z" fill="#d71414"/>'},
  college:{one:'college',many:'colleges',on:true,min:PLACE_ZOOM,svg:disc('#7d0a20','<path d="M12 5.500 5 11.300h2.200V17h9.600v-5.700H19z" fill="#fff"/>')},
  airport:{one:'airport',many:'airports',on:true,min:PLACE_ZOOM,svg:disc('#0a6ecb','<path d="M12 4c.8 0 1.300 1 1.300 2.200v3.300l6 3.700v1.600l-6-1.700v3.600l1.900 1.400v1.200L12 18.500l-3.200.8v-1.200l1.900-1.400v-3.600l-6 1.700v-1.600l6-3.700V6.200C10.700 5 11.200 4 12 4z" fill="#fff"/>')},
  school:{one:'school',many:'schools',on:true,min:PLACE_ZOOM,svg:disc('#1e5acd',letter('S'))},
  nursing:{one:'nursing home',many:'nursing homes',on:true,min:PLACE_ZOOM,svg:disc('#d63c8c',letter('N'))},
  mobile:{one:'mobile home park',many:'mobile home parks',on:true,min:PLACE_ZOOM,svg:disc('#eb780f','<path d="M12 5.500 5.500 11.300h1.700V17h9.600v-5.700h1.700z" fill="#fff"/>')},
  camp:{one:'RV park or campground',many:'RV parks and campgrounds',on:true,min:PLACE_ZOOM,svg:disc('#1f7a3a','<path d="M12 5.5 5.500 17h13zM12 11l2.600 6H9.400z" fill="#fff" fill-rule="evenodd"/>')},
  venue:{one:'stadium or event venue',many:'stadiums and event venues',on:true,min:PLACE_ZOOM,svg:disc('#00877a','<ellipse cx="12" cy="12" rx="6" ry="3.500" fill="none" stroke="#fff" stroke-width="1.800"/>'),alt:{'Fairgrounds / event venue':disc('#d03a86','<path d="M12.00 5.10L13.76 9.87L18.85 10.08L14.85 13.23L16.23 18.12L12.00 15.30L7.77 18.12L9.15 13.23L5.15 10.08L10.24 9.87z" fill="#fff"/>')}},
  fire:{one:'fire department',many:'fire departments',on:true,min:PLACE_ZOOM,svc:1,svg:disc('#be1414','<path d="M12.6 4.400C15 7.500 17 9.800 17 13.200c0 3.400-2.200 5.600-5 5.600s-4.900-2.200-4.900-5.400c0-1.400.5-2.500 1.300-3.300l1.200 1.900C11.200 9.700 12 7.500 12.600 4.400z" fill="#fff"/><path d="M12.200 11.800c1.100 1.200 1.800 2.200 1.800 3.500 0 1.400-.9 2.300-2 2.300s-1.900-.9-1.900-2.200c0-1.300 1.200-2.100 2.100-3.600z" fill="#be1414"/>')},
  police:{one:'police or sheriff site',many:'police and sheriff sites',on:true,min:PLACE_ZOOM,svc:1,svg:disc('#192d78','<path d="M12.00 5.10L13.76 9.87L18.85 10.08L14.85 13.23L16.23 18.12L12.00 15.30L7.77 18.12L9.15 13.23L5.15 10.08L10.24 9.87z" fill="#fff"/>')},
  ems:{one:'ambulance or rescue station',many:'ambulance and rescue stations',on:true,min:PLACE_ZOOM,svc:1,svg:disc('#00828c','<path d="M12 5v14M5.940 8.500l12.120 7M5.940 15.500l12.120-7" stroke="#fff" stroke-width="3.200"/>')},
  church:{one:'church',many:'churches',on:true,min:CHURCH_ZOOM,svg:disc('#541496','<path d="M10.700 5h2.600v3.400h3.200V11h-3.200v8h-2.600v-8H7.500V8.400h3.200z" fill="#fff"/>')},
  /* Words on the map, as in GR3: they are not counted in warnings. */
  exit:{many:'interstate exits',on:true,min:PLACE_ZOOM,words:'x',svg:'<rect x="1" y="6" width="22" height="12" rx="2" fill="#000" stroke="#fff"/><text x="12" y="15.500" text-anchor="middle" font-family="DejaVu Sans,Verdana,sans-serif" font-size="8" font-weight="700" fill="#fff">Exit</text>'},
  town:{many:'small communities',on:true,min:PLACE_ZOOM,words:'m',svg:'<text x="12" y="16.500" text-anchor="middle" font-family="DejaVu Sans,Verdana,sans-serif" font-size="13" font-weight="700" fill="#96cdff">Aa</text>'}};
const NOSHELTER='This is not a storm shelter. In an emergency, call 911.';
const PINS=Object.keys(KIND).filter(k=>!KIND[k].words),pic=(k,t)=>`<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">${KIND[k].alt?.[t]||KIND[k].svg}</svg>`,cap=s=>s[0].toUpperCase()+s.slice(1);
let facHas=null,facFail=false;const fac=new Map();const pins=L.layerGroup().addTo(map);
try{const s=JSON.parse(localStorage.getItem('ssr-places2'));if(s)Object.keys(KIND).forEach(k=>{if(typeof s[k]==='boolean')KIND[k].on=s[k]})}catch{}
json('assets/map/lab/index.json'+V).then(j=>{labHas=new Set(j);labels()}).catch(()=>{});
json('assets/map/fac/index.json'+V).then(j=>{facHas=new Set(j);drawPlaces();box()}).catch(()=>{facFail=true;placeList()});
/* Load the 1 degree cells asked for. Returns their data once every one is here, null while waiting, false if one failed. */
function facCells(keys){
  if(!facHas)return facFail?false:null;let wait=false,bad=false;const o=[];
  keys.forEach(k=>{if(!facHas.has(k))return;const c=fac.get(k);
    if(!c){fac.set(k,{});wait=true;json(`assets/map/fac/${k}.json${V}`).then(d=>{fac.set(k,{d});facSoon()}).catch(()=>{fac.set(k,{bad:1});setTimeout(()=>fac.delete(k),30000);facSoon()})}
    else if(c.bad)bad=true;else if(!c.d)wait=true;else o.push([k,c.d])});
  return{o,wait,bad}}
let facT;const facSoon=()=>{clearTimeout(facT);facT=setTimeout(()=>{drawPlaces();box();const p=map._popup;if(p&&p.isOpen()&&typeof p._content==='function')p.update()},80)};
/* Churches: loaded only when turned on and zoomed in. Never counted in warnings (Tim 12/31/26). */
const chu=new Map();let chuHas=null;
function churches(keys){
  if(!chuHas){if(chuHas===null){chuHas=false;json('assets/map/ch/index.json'+V).then(j=>{chuHas=new Set(j);facSoon()}).catch(()=>setTimeout(()=>{chuHas=null},20000))}return[]}
  return keys.filter(k=>{if(!chuHas.has(k))return false;const c=chu.get(k);if(!c){chu.set(k,{});json(`assets/map/ch/${k}.json${V}`).then(d=>{chu.set(k,{d});facSoon()}).catch(()=>setTimeout(()=>chu.delete(k),20000))}return!!c?.d}).map(k=>[k,{church:chu.get(k).d}])}
const drawn=new Map();
function drawPlaces(){
  const z=map.getZoom(),on=PINS.filter(k=>KIND[k].on&&z>=KIND[k].min),v=map.getBounds().pad(.1),want=new Set(),got=on.length&&facCells(bounds2(1));
  [...(got?got.o:[]),...(on.includes('church')?churches(bounds2(1)):[])].forEach(([q,d])=>on.forEach(k=>(d[k]||[]).forEach((p,i)=>{if(!v.contains([p[0],p[1]]))return;const id=q+k+i;want.add(id);if(drawn.has(id))return;
        const kind=p[4]||cap(KIND[k].one),t=p[2]||kind,m=L.marker([p[0],p[1]],{pane:'places',zIndexOffset:{hospital:4000,nursing:2000}[k]||0,title:t,alt:`${kind}: ${t}`,keyboard:false,icon:L.divIcon({className:'pin',iconSize:[24,24],html:pic(k,p[4])})})
          .bindPopup(`<b>${esc(t)}</b>${p[2]?`<p>${kind}</p>`:''}${p[3]?`<p>${esc(p[3])}</p>`:''}${KIND[k].svc?`<p><b>${NOSHELTER}</b></p>`:''}${k==='church'?'<p><b>Do not count on this being a storm shelter. In an emergency, call 911.</b></p>':''}${k==='mobile'?'<p>A few places on this list may be RV parks.</p>':''}`,{maxWidth:260,autoPan:false}).addTo(pins);drawn.set(id,m)})));
  drawn.forEach((m,id)=>{if(!want.has(id)&&!m.isPopupOpen()){pins.removeLayer(m);drawn.delete(id)}});
  placeList()}
function placeList(){
  const z=map.getZoom(),b=$('plist');if(b.hidden)return;
  if(!b.children.length){b.innerHTML='<h2>Storms</h2>'+Object.keys(STORM).map(k=>`<button type="button" data-s="${k}"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">${STORM[k].svg}</svg><span>${STORM[k].many}<small></small></span></button>`).join('')+'<p>Dashed warning lines mean a more serious warning. Dotted lines are more serious still.</p><h2>Places</h2>'+Object.keys(KIND).map(k=>`<button type="button" data-k="${k}">${pic(k)}<span>${cap(KIND[k].many)}<small></small></span></button>`).join('')+'<p><b>Fire, police and ambulance stations are not storm shelters. Do not count on a church being one. In an emergency, call 911.</b></p><p>These lists may not be complete, and some are several years old. Hospitals, fire, police and ambulance: HIFLD. Mobile home parks: Oak Ridge National Laboratory and Homeland Security. Schools and colleges: U.S. Department of Education. Nursing homes: Medicare. Airports, churches, RV parks, campgrounds, venues, exits and communities: OpenStreetMap.</p>';
    b.onclick=e=>{const t=e.target.closest('button');if(!t)return;const q=t.dataset.s;if(q){STORM[q].on=!STORM[q].on;try{localStorage.setItem('ssr-storm',JSON.stringify(Object.fromEntries(Object.keys(STORM).map(k=>[k,STORM[k].on]))))}catch{}stormDraw(q);if(q==='watch'&&good)draw();return}const k=t.dataset.k;KIND[k].on=!KIND[k].on;
      try{localStorage.setItem('ssr-places2',JSON.stringify(Object.fromEntries(Object.keys(KIND).map(k=>[k,KIND[k].on]))))}catch{}if(KIND[k].words)labels();drawPlaces()}}
  b.querySelectorAll('[data-s]').forEach(t=>{const s=STORM[t.dataset.s];t.setAttribute('aria-pressed',s.on);t.querySelector('small').textContent=stormSay(s)});
  b.querySelectorAll('[data-k]').forEach(t=>{const k=KIND[t.dataset.k];t.setAttribute('aria-pressed',k.on);t.querySelector('small').textContent=facFail?'Not loading':!k.on?'Off':z<k.min?'On, zoom in to see':'On'})}
$('about').onclick=()=>{const b=$('info');if(b.hidden)shut('info');b.hidden=!b.hidden;$('about').setAttribute('aria-expanded',!b.hidden)};
$('places').onclick=()=>{const b=$('plist');if(b.hidden)shut('plist');b.hidden=!b.hidden;$('places').setAttribute('aria-expanded',!b.hidden);placeList()};
/* Only one panel open at a time. */
const shut=not=>[['plist','places'],['rlist','radars'],['clist','follow'],['flist','find'],['info','about'],['mlist','menu']].forEach(([p,b])=>{if(p!==not&&!$(p).hidden)$(b).click()});
map.on('click',()=>shut());

/* What our lists show inside a warning polygon. Counts every kind, shown on the map or not. */
const inRing=(y,x,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++)if(r[i][1]>y!==r[j][1]>y&&x<(r[j][0]-r[i][0])*(y-r[i][1])/(r[j][1]-r[i][1])+r[i][0])c=!c;return c};
const tally=new WeakMap();
function inside(a){
  if(!a.geo||!/Warning$/.test(a.event))return'';
  if(tally.has(a))return tally.get(a);
  const P=a.geo.type==='Polygon'?[a.geo.coordinates]:a.geo.type==='MultiPolygon'?a.geo.coordinates:[];if(!P.length)return'';
  const pt=P.flatMap(p=>p[0]),xs=pt.map(p=>p[0]),ys=pt.map(p=>p[1]),keys=[];
  for(let y=Math.floor(Math.min(...ys));y<=Math.max(...ys);y++)for(let x=Math.floor(Math.min(...xs));x<=Math.max(...xs);x++)keys.push(y+'_'+x);
  if(keys.length>60)return'';const got=facCells(keys);if(!got||got.bad)return'';
  if(got.wait)return'<p class="ins"><b>In this warning:</b> counting places</p>';
  const l=PINS.map(k=>{const c=got.o.flatMap(([,d])=>d[k]||[]).filter(p=>!p[5]&&P.some(g=>inRing(p[0],p[1],g[0])&&!g.slice(1).some(h=>inRing(p[0],p[1],h)))).length;return c?`${c} ${c===1?KIND[k].one:KIND[k].many}`:''}).filter(Boolean);
  const t=l.length?`<p class="ins"><b>In this warning:</b> ${l.join(', ')}. <i>Our lists may not be complete.</i></p>`:'<p class="ins"><b>In this warning:</b> nothing from our place lists. <i>Our lists may not be complete.</i></p>';
  tally.set(a,t);return t}

/* Back roads, the way GR3 draws them (OSMroadJH2021.sty and HomeBackRoads.sty): county and minor roads first,
   then every back road and neighborhood street closer in. Quarter degree squares from tools/build_backroads.py. */
const BACK_ZOOM=9.8,STREET_ZOOM=11,cells=new Map(),streets=L.layerGroup();
function backRoads(){
  const z=map.getZoom(),on=z>=BACK_ZOOM,near=z>=STREET_ZOOM;map[on?'addLayer':'removeLayer'](back);map[near?'addLayer':'removeLayer'](streets);
  const b=map.getBounds().pad(.1),want=new Set();farRoads(b);if(!on)return;
  for(let a=Math.floor(b.getSouth()*4);a<=Math.floor(b.getNorth()*4);a++)for(let o=Math.floor(b.getWest()*4);o<=Math.floor(b.getEast()*4);o++)if(a>=132&&a<144&&o>=-360&&o<-342)want.add(a+'_'+o);
  cells.forEach((c,k)=>{if(want.has(k)||!c.d)return;back.removeLayer(c.b);if(c.s)streets.removeLayer(c.s);cells.delete(k)});
  const show=c=>{if(!c.b){c.b=L.layerGroup([line(c.d.m.map(path),'back',rB,'#5f5a4c',1),line(c.d.c.map(path),'back',rB,'#736952',1.2)]);back.addLayer(c.b)}
    if(map.getZoom()>=STREET_ZOOM&&!c.s){c.s=line(c.d.r.map(path),'back',rB,'#5f5f5f',1);streets.addLayer(c.s)}};
  want.forEach(k=>{let c=cells.get(k);if(c){if(c.d)show(c);return}cells.set(k,c={});
    json(`assets/map/back/${k}.json${V}`).then(d=>{c.d=d;show(c)}).catch(()=>setTimeout(()=>{if(cells.get(k)===c){cells.delete(k);backRoads()}},5000))})}
/* Outside GR3's home back road file, streets come live from the Census Bureau, a small square at a time. */
const farC=new Map();
function farRoads(b){
  const want=new Set();
  if(map.getZoom()>=STREET_ZOOM)for(let y=Math.floor(b.getSouth()*5);y<=Math.floor(b.getNorth()*5);y++)for(let x=Math.floor(b.getWest()*5);x<=Math.floor(b.getEast()*5);x++)if(!(y/5>=33.4&&(y+1)/5<=35.6&&x/5>=-89.3&&(x+1)/5<=-86.4))want.add(y+'_'+x);
  farC.forEach((l,k)=>{if(!want.has(k)&&l.remove){streets.removeLayer(l);farC.delete(k)}});if(want.size>40)return;
  want.forEach(k=>{if(farC.has(k))return;farC.set(k,{});const[y,x]=k.split('_').map(n=>n/5);
    get(`https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/8/query?where=1%3D1&geometry=${x},${y},${(x+.2).toFixed(1)},${(y+.2).toFixed(1)}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&outFields=OBJECTID&geometryPrecision=4&maxAllowableOffset=.0002&f=json`)
      .then(j=>{if(!j.features)throw 0;const l=line(j.features.flatMap(f=>f.geometry.paths.map(p=>p.map(q=>[q[1],q[0]]))),'back',rB,'#5f5f5f',1);farC.set(k,l);streets.addLayer(l)}).catch(()=>setTimeout(()=>farC.delete(k),20000))})}
function detail(){country();const z=map.getZoom(),t=(l,on)=>map[on?'addLayer':'removeLayer'](l);t(road.I,!wide);t(road.U,z>=7.5);t(road.S,z>=9);t(road.R,z>=10.5);t(cn,true);t(shields,true);t(towns,true);labels();drawSites();backRoads();drawPlaces()}
map.on('moveend',detail);

/* ---------- radars: same idea as Tim's GR3 sites ----------
   Green = sending data, red = nothing for 30 minutes, blue = the one on the map, cyan = not known yet. */
const TDZ=6.5,PLZ=7.2,HOME='KGWX';let status=null,statusAt=0,radar=HOME,picked=false,sitesOn=true;
const siteL=L.layerGroup().addTo(map),siteM=new Map(),site=id=>us.sites.find(s=>s[0]===id);
const up=id=>!status?null:!!status[id]&&Date.now()-status[id]<30*60000;
const place=s=>s[3].replace(/^TDWR /,''),spot=(s)=>L.latLng(s[1],s[2]);
function drawSites(){
  if(!us)return;const z=map.getZoom(),v=map.getBounds().pad(.1);
  us.sites.forEach(s=>{const id=s[0],show=sitesOn&&v.contains([s[1],s[2]])&&(!s[4]||z>=TDZ||id===radar),u=up(id),cls=(id===radar?'sel':u===null?'unk':u?'up':'down')+(id===radar&&u===false?' off':'')+(z>=PLZ?' near':z<4.3?' far':'');let m=siteM.get(id);
    if(!show){if(m){siteL.removeLayer(m.m);siteM.delete(id)}return}
    if(m&&m.cls===cls)return;if(m)siteL.removeLayer(m.m);
    const say=u===null?'Status not known yet':u?'Working':'Not working';
    const k=L.marker([s[1],s[2]],{pane:'sites',zIndexOffset:id===radar?1000:s[4]?-1000:0,title:`${id}, ${place(s)}${s[4]?' (airport radar)':''}. ${say}`,alt:`Radar ${id}, ${place(s)}. ${say}`,icon:L.divIcon({className:'site '+cls,iconSize:[28,28],html:`<i></i><span>${id}<small>${esc(place(s))}</small></span>`})}).on('click',()=>{setFollow(false);setRide(false);picked=true;tune(id);map.setView(spot(s),Math.max(7,Math.min(map.getZoom(),9)))}).addTo(siteL);
    siteM.set(id,{m:k,cls})})}
/* Put one radar on the map ('' = every radar combined). */
function tune(id){
  radar=id;const s=id&&site(id);$('radars').textContent=id||'All radars';
  loop.use(s?oneRadar(s[0],s[1],s[2],s[4]):{...NATIONAL,id:'ALL',name:'USA'});drawSites();labels();radarList()}
/* The home radar if it works and reaches, otherwise the closest working one. */
function best(ll){
  const ok=s=>up(s[0])!==false&&spot(s).distanceTo(ll)<230000,h=site(HOME);if(h&&ok(h))return HOME;
  return closest(ll)}
function closest(ll){const near=us.sites.filter(s=>!s[4]&&up(s[0])!==false).sort((a,b)=>spot(a).distanceTo(ll)-spot(b).distanceTo(ll))[0];return near?near[0]:HOME}
/* Keep the radar unless it is down or too far from the place being shown. */
function reach(ll){if(!us||!radar)return;const s=site(radar);if(up(radar)===false||spot(s).distanceTo(ll)>230000){const b=best(ll);if(b!==radar)tune(b)}}
async function checkSites(){
  try{const j=await get(API+'/radar/stations'),n={};j.features.forEach(f=>{const t=f.properties.latency?.levelTwoLastReceivedTime;if(t)n[f.properties.id]=new Date(t).getTime()});
    if(Object.keys(n).length<100)throw 0;status=n;statusAt=Date.now()}catch{if(Date.now()-statusAt>20*60000)status=null}
  if(us&&!picked&&radar&&up(radar)===false)reach(held||ride?map.getCenter():area.getCenter());drawSites();radarList()}
function radarList(){
  const b=$('rlist');if(b.hidden)return;const s=radar&&us&&site(radar),u=radar?up(radar):null,n=status&&us?us.sites.filter(x=>up(x[0])===false).length:0;
  b.innerHTML=`<p class="rnow"><b>${s?`${s[0]}, ${esc(place(s))}`:'All radars combined'}</b>${s?(u===false?'<br>This radar is not working. Tap a green one.':u?'<br>Working':''):'<br>The national picture, less detail'}</p>
    <button type="button" data-r="${HOME}" aria-pressed="${radar===HOME}">${HOME}, Columbus (home radar)</button><button type="button" data-r="" aria-pressed="${!radar}">All radars combined</button><button type="button" data-s aria-pressed="${sitesOn}">Radar icons: ${sitesOn?'on':'off'}</button><button type="button" data-u>See the whole country</button>
    <p class="rkey"><span class="site up"><i></i></span>Working<span class="site down"><i></i></span>Down<span class="site sel"><i></i></span>On the map<span class="site unk"><i></i></span>Not known</p>
    <p>Tap a radar on the map to switch to it.${status?` ${n} of ${us.sites.length} are down now.`:''} Airport radars show when you zoom in.</p>`}
$('rlist').onclick=e=>{const t=e.target.closest('button');if(!t)return;
  if('s'in t.dataset){sitesOn=!sitesOn;drawSites();labels();radarList();return}
  setFollow(false);if('u'in t.dataset){setRide(false);map.fitBounds([[25,-124],[49,-67]],pad());$('radars').click();return}
  picked=true;tune(t.dataset.r);if(t.dataset.r)goHome(true)};
$('radars').onclick=()=>{const b=$('rlist');if(b.hidden)shut('rlist');b.hidden=!b.hidden;$('radars').setAttribute('aria-expanded',!b.hidden);radarList()};
const loop=radarLoop(map,$('play'),(t,late)=>{$('radarTime').textContent=late&&radar&&up(radar)===false?radar+' is down':t;$('radarTime').classList.toggle('late',late)},.85,oneRadar(HOME,33.8969,-88.3291,0));
checkSites();setInterval(checkSites,300000);
$('smooth').onclick=()=>{smooth=!smooth;$('smooth').setAttribute('aria-pressed',smooth);loop.redraw()};

/* ---------- storm layers: reports, watches, Storm Prediction Center outlook and discussions ----------
   All straight from NOAA. Colors and line widths follow GR3 (gr3_outlook.py, gr3_watches.py). */
const NOAA='https://mapservices.weather.noaa.gov/',rP=L.svg({pane:'spc',padding:.5}).addTo(map);
const dia=(c,t,k='#fff')=>`<path d="M12 1 23 12 12 23 1 12z" fill="${c}" stroke="#fff" stroke-width="1.500"/><text x="12" y="16" text-anchor="middle" font-family="DejaVu Sans,Verdana,sans-serif" font-size="11" font-weight="700" fill="${k}">${t}</text>`;
const REP=[[/tornado|landspout|waterspout/i,'#d00000','T',1],[/funnel/i,'#e06a00','C',1],[/^hail|marine hail/i,'#00a000','H',1],[/^(tstm|marine tstm) w|microburst|downburst/i,'#1e5ae0','W',1],[/flash flood|debris flow/i,'#8b0000','F',1],[/lightning/i,'#e0b000','L',1,'#000'],[/flood/i,'#1f7a3a','F'],[/wnd|wind|dust/i,'#7a5c2e','W'],[/snow|blizzard|sleet|ice|freezing/i,'#5a6fd0','S'],[/rain/i,'#00828c','R'],[/./,'#555d66','•']];
const kindOf=d=>REP.find(r=>r[0].test(d))||REP[REP.length-1];
const OUT={TSTM:['#96dc96',1,'General thunderstorms'],MRGL:['#00be00',2,'Marginal risk (1 of 5)'],SLGT:['#ffeb00',2,'Slight risk (2 of 5)'],ENH:['#ff9600',2,'Enhanced risk (3 of 5)'],MDT:['#ff3c3c',3,'Moderate risk (4 of 5)'],HIGH:['#ff00ff',3,'High risk (5 of 5)']};
const STORM={
  report:{many:'Storm reports, last 24 hours',svg:dia('#d00000','T'),every:300,on:true,data:[],good:0,old:1800,layer:L.layerGroup().addTo(map),
    async load(){const f=['descript','loc_desc','state','magnitude','units','remarks','lsr_validtime'].join(',');
      const j=await get(NOAA+'vector/rest/services/obs/nws_local_storm_reports/MapServer/0/query?where=1%3D1&orderByFields=lsr_validtime%20DESC&resultRecordCount=2000&geometryPrecision=3&f=geojson&outFields='+f);
      if(!Array.isArray(j.features))throw 0;const seen=new Set();
      return j.features.filter(x=>x.geometry).map(x=>({p:x.properties,ll:[x.geometry.coordinates[1],x.geometry.coordinates[0]]})).filter(r=>{const k=[r.ll,r.p.descript,r.p.lsr_validtime,r.p.magnitude].join();return!seen.has(k)&&seen.add(k)})},
    draw(){const z=map.getZoom(),v=map.getBounds().pad(.05),T=Date.now()-864e5;if(z<5)return;
      this.data.filter(r=>v.contains(r.ll)&&r.p.lsr_validtime>T&&(z>=7||kindOf(r.p.descript)[3])).sort((a,b)=>(kindOf(b.p.descript)[3]||0)-(kindOf(a.p.descript)[3]||0)||b.p.lsr_validtime-a.p.lsr_validtime).slice(0,300).forEach(r=>{const p=r.p,k=kindOf(p.descript),amt=+p.magnitude>0?`, ${p.magnitude} ${(p.units||'').toLowerCase()}`:'',t=`${say(p.descript)}${amt}`;
        L.marker(r.ll,{pane:'reports',title:t,alt:'Storm report: '+t,keyboard:false,zIndexOffset:k[3]?3000:0,icon:L.divIcon({className:'pin',iconSize:[24,24],html:`<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">${dia(k[1],k[2],k[4])}</svg>`})})
          .bindPopup(`<b>${esc(t)}</b><p>${esc(p.loc_desc||'')}, ${esc(p.state||'')}<br>${esc(when(new Date(p.lsr_validtime).toISOString()))} Central</p>${p.remarks?`<p>${esc(p.remarks)}</p>`:''}<p>National Weather Service storm report. Reports are preliminary.</p>`,{maxWidth:280,autoPan:false}).addTo(this.layer)})}},
  watch:{many:'Tornado and severe thunderstorm watches',svg:'<path d="M2 5l18-2 2 15-17 3z" fill="#ffff00" fill-opacity=".3" stroke="#ffff00" stroke-width="2"/>',every:120,on:true,data:[],good:0,old:600,layer:L.layerGroup().addTo(map),
    async load(){const j=await get(NOAA+"eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query?where="+encodeURIComponent("prod_type IN ('Tornado Watch','Severe Thunderstorm Watch')")+'&outFields=prod_type,wfo,event,phenom,sig,ends,expiration&maxAllowableOffset=0.008&geometryPrecision=3&f=geojson');if(!Array.isArray(j.features))throw 0;return j.features},
    live(){return this.data.filter(f=>f.geometry&&!(new Date((f.properties.ends||'').trim()||f.properties.expiration)<Date.now()))},
    draw(){this.live().forEach(f=>{const p=f.properties,c=color(p.prod_type),n=+p.event||'',end=(p.ends||'').trim()||p.expiration,t=`${esc(p.prod_type)} ${n}`;
      L.geoJSON(f,{pane:'spc',renderer:rP,style:{color:c,weight:2,fillColor:c,fillOpacity:.15}}).bindTooltip(`${t}, until ${esc(when(end))}`,{sticky:true})
        .bindPopup(`<b>${t}</b><p>Until ${esc(when(end))} Central</p><p>A watch means conditions are right for these storms. Know where you will go if a warning comes.</p>${n?`<p><a href="https://www.spc.noaa.gov/products/watch/ww${String(n).padStart(4,'0')}.html" target="_blank" rel="noopener">Read the full watch</a></p>`:''}`,{maxWidth:280}).addTo(this.layer)})}},
  outlook:{many:"Today's severe outlook and discussions",svg:'<path d="M3 14c0-7 5-10 10-10s8 4 8 8-4 8-9 8-9-2-9-6z" fill="none" stroke="#ffeb00" stroke-width="2"/><path d="M8 13c0-3 2-4 4-4s4 1 4 3-2 4-4 4-4-1-4-3z" fill="none" stroke="#ff9600" stroke-width="2"/>',every:600,on:true,data:[],good:0,old:3600,layer:L.layerGroup().addTo(map),
    async load(){const[o,m]=await Promise.all([get('https://www.spc.noaa.gov/products/outlook/day1otlk_cat.nolyr.geojson'),get(NOAA+'vector/rest/services/outlooks/spc_mesoscale_discussion/MapServer/0/query?where=1%3D1&outFields=name&geometryPrecision=3&f=geojson')]);
      if(!Array.isArray(o.features)||!Array.isArray(m.features))throw 0;return[...o.features.filter(f=>OUT[f.properties.LABEL]),...m.features.filter(f=>/\d/.test(f.properties.name||''))].filter(f=>f.geometry)},
    live(){return this.data.filter(f=>!(new Date(f.properties.EXPIRE_ISO||8e15)<Date.now()))},
    draw(){this.live().forEach(f=>{const o=OUT[f.properties.LABEL],n=o?'':/\d+/.exec(f.properties.name)[0].padStart(4,'0'),t=o?`Severe outlook today: ${o[2]}`:`Storm Prediction Center discussion ${+n}`;
      L.geoJSON(f,{pane:'spc',renderer:rP,style:{color:o?o[0]:'#5aaaff',weight:o?o[1]:2,fill:false}}).bindTooltip(t,{sticky:true})
        .bindPopup(`<b>${t}</b><p>${o?`Until ${esc(when(f.properties.EXPIRE_ISO))} Central`:'Forecasters are watching this area for possible watches.'}</p><p><a href="https://www.spc.noaa.gov/products/${o?'outlook/day1otlk':'md/md'+n}.html" target="_blank" rel="noopener">Read it at the Storm Prediction Center</a></p>`,{maxWidth:280}).addTo(this.layer)})}}};
const say=d=>({'Tstm Wnd Dmg':'Thunderstorm wind damage','Tstm Wnd Gst':'Thunderstorm wind gust','Non-Tstm Wnd Gst':'Wind gust','Non-Tstm Wnd Dmg':'Wind damage','High Sust Winds':'High winds','Marine Tstm Wind':'Marine thunderstorm wind'})[d]||d;
try{const s=JSON.parse(localStorage.getItem('ssr-storm'));if(s)Object.keys(STORM).forEach(k=>{if(typeof s[k]==='boolean')STORM[k].on=s[k]})}catch{}
const fresh_=s=>Date.now()-s.good<s.old*1000;
function stormDraw(k){const s=STORM[k];if(k==='report'&&map._popup?.isOpen()&&s.layer.getLayers().some(m=>m.isPopupOpen()))return;s.layer.clearLayers();if(s.on&&fresh_(s))s.draw();placeList()}
async function stormLoad(k){const s=STORM[k];try{s.data=await s.load();s.good=Date.now();s.bad=false}catch{if(!s.bad||!fresh_(s)){clearTimeout(s.again);s.again=setTimeout(()=>stormLoad(k),s.bad?20000:5000)}s.bad=true}stormDraw(k);if(k==='watch'&&good)draw()}
const stormSay=s=>!s.on?'Off':!s.good&&!s.bad?'Loading':!fresh_(s)?'Not loading':s===STORM.report?(map.getZoom()<5?'On, zoom in to see':'On'):s.live().length?'On':'On, none right now';

/* ---------- warnings ---------- */
/* Switching rules are the SSRAS dashboard's (coordinator.py, gui.py _on_nws, config.py ALERT_PRIORITY), with three exceptions
   Tim chose 12/30/26: a fresh visitor goes straight to an active warning, each one stays 20 seconds, and Extreme Wind and Snow Squall count too. */
const JUMP=/^(Tornado|Severe Thunderstorm|Flash Flood|Extreme Wind|Snow Squall|Flood) Warning$/;
const PRI={'Tornado Warning':2,'Extreme Wind Warning':2.5,'Severe Thunderstorm Warning':4,'Snow Squall Warning':4.5,'Flash Flood Warning':7,'Flood Warning':8};
const pri=a=>a.emergency?(/^Tor/.test(a.event)?1:3):PRI[a.event]||50,byPri=(a,b)=>pri(a)-pri(b)||rank(a)-rank(b);
/* River flood warnings can run for days, so they move the map when issued or updated, but are not where a new visitor lands. */
const lands=a=>JUMP.test(a.event)&&a.event!=='Flood Warning';
const warn=L.layerGroup().addTo(map),seen=new Set(),next={};
let all=[],good=0,follow=true,held=null;
/* Coverage, the same three choices as the SSRAS dashboard. Always opens on the 27 counties; only the picked states are remembered. */
const cover={mode:'core',states:['AL','MS','TN']};
try{const s=JSON.parse(localStorage.getItem('ssr-states')).filter(k=>WX.box[k]);if(s.length)cover.states=s}catch{}
const coverKey=()=>cover.mode==='state'?cover.states.join():cover.mode;
const covered=a=>cover.mode==='core'?a.hit.length>0:cover.mode==='us'||a.st.some(s=>cover.states.includes(s));
const quiet=()=>cover.mode==='core'?'No active warnings in our 27 counties':cover.mode==='us'?'No storm warnings nationwide':`No active warnings in ${cover.states.length>4?cover.states.length+' states':cover.states.join(', ')}`;
/* The view while nothing is happening. One radar cannot show a whole state, so those use every radar combined. */
function coverHome(){
  if(cover.mode==='core'){if(us){const b=best(area.getCenter());if(b!==radar)tune(b)}home();return}
  if(radar)tune('');
  map.fitBounds(cover.mode==='us'?[[25,-124],[49,-67]]:cover.states.map(k=>WX.box[k]).reduce((b,[,s,w,n,e])=>b.extend([[s,w],[n,e]]),L.latLngBounds([])),{...pad(),animate:false})}
/* New and updated warnings wait their turn, most serious first, then in the order they came. Each stays up 20 seconds.
   Only a tornado cuts in, and only on something less serious; the one it cut off comes back afterward. */
const STAY=20000;let line_=[],since=0,loaded='',failed=false;
function nextUp(){
  if(!follow||!line_.length)return;line_=line_.filter(k=>live().some(a=>a.key===k));
  const q=line_.map(k=>live().find(a=>a.key===k)).sort((a,b)=>pri(a)-pri(b))[0],now=live().find(a=>a.key===held);if(!q)return;
  const early=now&&now!==q&&Date.now()-since<STAY;
  if(early&&!(/^Tornado W/.test(q.event)&&pri(q)<pri(now)))return;
  line_=line_.filter(k=>k!==q.key);if(early&&!line_.includes(now.key))line_.unshift(now.key);go(q)}
setInterval(nextUp,2000);
const live=()=>all.filter(a=>new Date(a.until)>Date.now()&&a.kind!=='ending');
const setFollow=v=>{follow=v;if(!v)line_=[];else picked=false;$('follow').setAttribute('aria-pressed',v);coverList()};
/* Where a warning is: its polygon, or the counties and zones it covers when it has none. */
const zoneBox=new Map();
async function find(a){
  if(a.geo)return L.geoJSON(a.geo).getBounds();
  if(a.hit.length)return L.latLngBounds(a.hit.flatMap(c=>c.r.flat()));
  const b=L.latLngBounds([]);await Promise.all((a.zones||[]).slice(0,8).map(async z=>{try{if(!zoneBox.has(z))zoneBox.set(z,L.geoJSON((await get(z)).geometry).getBounds());b.extend(zoneBox.get(z))}catch{}}));return b}
let trip=0;
/* ride: the map is keeping up with My location. Dragging, a jump to a warning, or going anywhere else ends it. */
let ride=false;function setRide(v){ride=v;$('me').setAttribute('aria-pressed',v)}
const go=async a=>{setRide(false);const me=++trip;held=a.key;since=Date.now();$('focus').classList.remove('open');const g=a.geo?L.geoJSON(a.geo).getBounds():await find(a);if(me!==trip||held!==a.key||!g.isValid())return;if(us){const b=closest(g.getCenter());if(b!==radar)tune(b)}map.fitBounds(g,{...(squat()&&innerWidth>=600?{paddingTopLeft:[175,62],paddingBottomRight:[340,62]}:{...pad(),paddingBottomRight:[20,slim.matches?235:innerWidth<701?285:innerHeight<600?110:290]}),maxZoom:10.5,animate:false});box()};
const goHome=keep=>{setRide(false);held=null;if(keep)home();else coverHome();box()};
function box(){
  const a=live().find(x=>x.key===held),f=$('focus');f.hidden=!a;if(!a)return;
  f.style.setProperty('--c',color(a.event));const fx=[moving(a),facts(a)].filter(Boolean).join('. ');
  f.innerHTML=`<b>${esc(name(a))}</b><p>${esc(a.hit.length?a.hit.map(c=>`${c.n}, ${c.s}`).join('; '):a.area)}. Until ${esc(when(a.until))}${a.hit.length?'':' Central'}</p>${fx?`<p>${fx}</p>`:''}<button type="button" class="insb" aria-expanded="${f.classList.contains('open')}">${f.classList.contains('open')?'Hide places':'Places in this warning'}</button>${inside(a)}`}
/* On a phone the place counts open from a button, so the box does not cover the storm. */
$('focus').addEventListener('click',e=>{if(e.target.closest('.insb')){$('focus').classList.toggle('open');box()}});
/* GR3's warning lines: solid, then dashed, then dotted as it gets more serious. Tornado Emergency = black with a red edge. */
function grade(a,c){
  if(a.emergency&&/^Tor/.test(a.event))return[{color:c,weight:9},{color:'#000',weight:3}];
  const dash={color:c,weight:4,dashArray:'14 9'},dot={color:c,weight:4,dashArray:'1 9'},t=a.threat||'';
  if(a.emergency||t==='DESTRUCTIVE'||(t==='CONSIDERABLE'&&/^Tor/.test(a.event)))return[dot];
  if(t==='CONSIDERABLE'||/OBSERVED|CONFIRMED/i.test(a.seen||'')&&/^Tornado W/.test(a.event))return[dash];
  return[{color:c,weight:4}]}
/* Storm motion, straight from the Weather Service: "time...storm...250DEG...30KT...lat,lon lat,lon". DEG is where it comes FROM.
   The arrow starts where the storm should be now at that speed and ends 30 minutes ahead. Over an hour old, nothing is shown. */
const TO=['north','northeast','east','southeast','south','southwest','west','northwest'];
function motion(a,now=Date.now()){
  const m=/^(\S+?)\.{3}.*?\.{3}(\d+)DEG\.{3}(\d+)KT\.{3}(.+)$/.exec(a.motion||'');if(!m)return null;
  const age=(now-new Date(m[1]))/36e5,p=m[4].trim().split(/\s+/).map(x=>x.split(',').map(Number)).filter(x=>x.length===2&&x.every(Number.isFinite));
  if(!(age>-.2&&age<1)||!p.length)return null;
  const deg=(+m[2]+180)%360,mph=+m[3]*1.15078,lat=p.reduce((t,x)=>t+x[0],0)/p.length,lng=p.reduce((t,x)=>t+x[1],0)/p.length;
  const at=h=>{const d=mph*h,t=deg*Math.PI/180;return[lat+d*Math.cos(t)/69.05,lng+d*Math.sin(t)/(69.17*Math.cos(lat*Math.PI/180))]};
  return{deg,mph,dir:TO[Math.round(deg/45)%8],a:at(Math.max(0,age)),b:at(Math.max(0,age)+.5)}}
const moving=a=>{const m=motion(a);return!m?'':m.mph<4?'Barely moving':`Moving ${m.dir} at ${Math.max(5,Math.round(m.mph/5)*5)} mph`};
const moves=L.layerGroup();
function arrows(){
  moves.clearLayers();if(map.getZoom()<7)return;map.addLayer(moves);
  live().forEach(a=>{const m=a.geo&&motion(a);if(!m||m.mph<4)return;
    const p=map.project(m.a),q=map.project(m.b),d=q.distanceTo(p);if(d<14)return;
    const u=q.subtract(p).divideBy(d),h=Math.min(16,d*.45),back=q.subtract(u.multiplyBy(h)),w=L.point(-u.y,u.x).multiplyBy(h*.6),ll=x=>map.unproject(x);
    const line=[ll(p),ll(q)],head=[ll(back.add(w)),ll(q),ll(back.subtract(w))],o={pane:'warn',renderer:rW,interactive:false,lineCap:'round',lineJoin:'round'};
    [['#000',7],['#fff',3]].forEach(([color,weight])=>{L.polyline(line,{...o,color,weight}).addTo(moves);L.polyline(head,{...o,color,weight}).addTo(moves)});
    L.circleMarker(m.a,{...o,radius:5,color:'#000',weight:2,fillColor:'#fff',fillOpacity:1}).addTo(moves)})}
map.on('zoomend',arrows);
function draw(){if(typeof meDraw==='function')setTimeout(meDraw);
  const wait=loaded!==coverKey(),old=wait?failed:Date.now()-good>5*60000,st=$('stale');st.hidden=!old;
  if(old){/* Never leave expired knowledge looking current. */
    st.innerHTML='Warnings are not loading. This does not mean there are none. Check <a href="https://www.weather.gov" target="_blank" rel="noopener">weather.gov</a>.';
    $('counts').replaceChildren();warn.clearLayers();moves.clearLayers();$('focus').hidden=true;return}
  const L1=live(),mine=wait?[]:L1.filter(a=>covered(a)&&/Warning$/.test(a.event));
  warn.clearLayers();
  [...L1].reverse().forEach(a=>{const c=color(a.event),w=/Warning$/.test(a.event);
    const tip=`${esc(name(a))}, until ${esc(when(a.until))}`,pop=()=>{const fx=[moving(a),facts(a)].filter(Boolean).join('. ');return`<b>${esc(name(a))}</b><p>Until ${esc(when(a.until))}${a.hit.length?'':' Central'}</p>${/^[CD]/.test(a.threat||'')&&!a.emergency?`<p><b>Damage threat: ${esc(a.threat.toLowerCase())}</b></p>`:''}${fx?`<p>${fx}</p>`:''}${inside(a)}<p>${esc(a.area)}</p><pre>${esc([a.text,a.do].filter(Boolean).join('\n\n'))}</pre>`};
    const add=l=>l.bindTooltip(tip,{sticky:true}).bindPopup(pop,{maxWidth:360}).addTo(warn);
    if(a.geo&&w){add(L.geoJSON(a.geo,{pane:'warn',renderer:rW,style:{color:'#000',weight:7,fillColor:c,fillOpacity:.06}}));grade(a,c).forEach(s=>L.geoJSON(a.geo,{pane:'warn',renderer:rW,interactive:false,style:{fill:false,...s}}).addTo(warn))}
    else if(/(Watch|Warning)$/.test(a.event)&&!(/^(Tornado|Severe Thunderstorm) Watch$/.test(a.event)&&(!STORM.watch.on||fresh_(STORM.watch))))a.hit.forEach(x=>add(L.polygon(x.r,{pane:'warn',renderer:rW,color:c,weight:1,fillColor:c,fillOpacity:.1})))});
  arrows();
  const by={};mine.forEach(a=>(by[name(a)]||=[]).push(a));
  const cb=$('counts');cb.replaceChildren();
  if(!mine.length){const b=document.createElement('b');b.textContent=wait?'Loading warnings':quiet();cb.append(b)}
  Object.entries(by).forEach(([n,l])=>{const b=document.createElement('button');b.type='button';b.textContent=`${n}: ${new Set(l.map(a=>a.key)).size}`;const c=color(l[0].event);b.style.setProperty('--c',c);b.style.setProperty('--t',ink(c));
    const g=l.filter(a=>a.geo);b.onclick=()=>{if(!g.length)return;next[n]=((next[n]??-1)+1)%g.length;setFollow(false);go(g[next[n]])};cb.append(b)});
  if(wait){box();return}
  /* Every new message counts, so an update or an upgrade to an emergency moves the map again, as it does on the dashboard. */
  const first=!seen.size,mid=a=>a.id||a.key,fresh=mine.filter(a=>JUMP.test(a.event)&&!seen.has(mid(a)));mine.forEach(a=>seen.add(mid(a)));seen.add('-');
  const top=first&&fresh.filter(lands).sort(byPri)[0];if(top&&follow){go(top);return}
  if(!first&&follow)fresh.forEach(a=>{if(!line_.includes(a.key))line_.push(a.key)});
  if(follow&&line_.length&&(fresh.length||!L1.some(a=>a.key===held)))nextUp(),box();
  else if(held&&!L1.some(a=>a.key===held)){const n=mine.filter(lands).sort(byPri)[0];if(!follow){held=null;box()}else if(n)go(n);else goHome()}
  else box()}
const rW=L.svg({pane:'warn',padding:.5}).addTo(map);
const US='event='+encodeURIComponent('Tornado Warning,Severe Thunderstorm Warning,Flash Flood Warning,Extreme Wind Warning,Snow Squall Warning,Special Marine Warning'),FLOOD=encodeURIComponent(',Flood Warning');
let turn=0;
async function load(){const me=++turn,key=coverKey();try{const st=cover.mode==='state'?cover.states:['AL','MS','TN'],[a,b]=await Promise.all([fetchAlerts('area='+st),fetchAlerts(US+(cover.mode==='us'?FLOOD:''))]),k=new Set(a.map(x=>x.key));if(me!==turn)return;loaded=key;failed=false;all=[...a,...b.filter(x=>x.geo&&!k.has(x.key))].sort(byPri);good=Date.now()}catch{if(me!==turn)return;failed=true}draw()}
/* Moving the map yourself turns following off, so the page never pulls it away from you. */
const mine_=()=>{if(follow)setFollow(false)};
map.on('dragstart dblclick',mine_);map.on('dragstart',()=>setRide(false));const el=$('rmap');
el.addEventListener('wheel',mine_,{passive:true});el.addEventListener('touchmove',e=>{if(e.touches.length>1)mine_()},{passive:true});
el.querySelector('.leaflet-control-zoom').addEventListener('click',mine_);
$('home').onclick=()=>{setFollow(false);if(us&&radar){const b=best(area.getCenter());if(b!==radar)tune(b)}goHome(true)};
/* Follow panel: Core Counties, State Level with a state picker, National, or off. */
function coverList(){
  const b=$('clist');if(b.hidden)return;const m=follow?cover.mode:'off',top=b.scrollTop,f=document.activeElement?.closest?.('#clist button')?.dataset;
  const o=(k,t,s)=>`<button type="button" data-m="${k}" aria-pressed="${m===k}">${t}<small>${s}</small></button>`;
  b.innerHTML='<h2>Follow warnings</h2><p>The map moves to new storm warnings by itself. It does not sound an alarm.</p>'+o('core','Core Counties','Our 27 counties')+o('state','State Level',cover.states.length>6?cover.states.length+' states picked':'Picked: '+cover.states.join(', '))
    +(m==='state'?`<div class="pick" role="group" aria-label="Pick states">${Object.keys(WX.box).sort().map(k=>`<button type="button" data-st="${k}" title="${WX.box[k][0]}" aria-label="${WX.box[k][0]}" aria-pressed="${cover.states.includes(k)}">${k}</button>`).join('')}</div>`:'')
    +o('us','National','Storm warnings in the whole country')+o('off','Off','The map stays where you put it')+(m==='us'?'<p>National counts tornado, severe thunderstorm, flash flood, extreme wind, snow squall, marine and flood warnings.</p>':'');
  b.scrollTop=top;if(f)b.querySelector(f.m?`[data-m="${f.m}"]`:`[data-st="${f.st}"]`)?.focus({preventScroll:true})}
/* A new coverage starts clean: nothing counts as loaded until its own warnings arrive. */
let loadSoon;function coverNow(wait){seen.clear();line_=[];loaded='';failed=false;held=null;setRide(false);setFollow(true);coverHome();draw();clearTimeout(loadSoon);loadSoon=setTimeout(load,wait)}
$('clist').onclick=e=>{const t=e.target.closest('button');if(!t)return;const s=t.dataset.st,m=t.dataset.m;
  if(s){const l=cover.states,i=l.indexOf(s);if(i<0)l.push(s);else if(l.length>1)l.splice(i,1);else return;l.sort();try{localStorage.setItem('ssr-states',JSON.stringify(l))}catch{}coverNow(700);return}
  if(m==='off'){setFollow(false);return}
  cover.mode=m;coverNow(0);if(m!=='state')shut()};
$('follow').onclick=()=>{const b=$('clist');if(b.hidden)shut('clist');b.hidden=!b.hidden;$('follow').setAttribute('aria-expanded',!b.hidden);coverList()};
load();setInterval(load,60000);
Object.keys(STORM).forEach(k=>{stormLoad(k);setInterval(()=>stormLoad(k),STORM[k].every*1000)});map.on('moveend',()=>stormDraw('report'));map.on('zoomend',rivers);rivers();
document.addEventListener('visibilitychange',()=>{if(!document.hidden){load();Object.keys(STORM).forEach(k=>{if(Date.now()-STORM[k].good>STORM[k].every*1000)stormLoad(k)})}});
new ResizeObserver(()=>{map.invalidateSize();if(!held&&follow&&!spotMe)coverHome()}).observe(el);

/* ---------- My location ----------
   Shows where the visitor is and how far the closest storm warning is. The spot stays in this browser tab and is never saved or sent. */
let spotMe=null;
const meLayer=L.layerGroup().addTo(map);map.createPane('me').style.zIndex=520;
const DIRS=['north','northeast','east','southeast','south','southwest','west','northwest'];
/* Closest point of a warning's outline in miles, 0 when inside. Flat math is fine at these distances. */
function gap(a,ll){
  const kx=69.17*Math.cos(ll.lat*Math.PI/180),ky=69.05,P=a.geo.type==='Polygon'?[a.geo.coordinates]:a.geo.type==='MultiPolygon'?a.geo.coordinates:[];let best=null,within=false;
  P.forEach(p=>{const r=p[0].map(([x,y])=>[(x-ll.lng)*kx,(y-ll.lat)*ky]);let odd=false;
    for(let i=0,j=r.length-1;i<r.length;j=i++){const[x1,y1]=r[j],[x2,y2]=r[i];
      if((y1>0)!==(y2>0)&&0<(x2-x1)*(0-y1)/(y2-y1)+x1)odd=!odd;
      const dx=x2-x1,dy=y2-y1,t=Math.max(0,Math.min(1,-(x1*dx+y1*dy)/(dx*dx+dy*dy||1))),x=x1+t*dx,y=y1+t*dy,d=Math.hypot(x,y);if(!best||d<best.d)best={d,x,y}}
    if(odd)within=true});
  return best&&{d:within?0:best.d,dir:DIRS[Math.round((Math.atan2(best.x,best.y)*180/Math.PI+360)/45)%8]}}
const stormy=a=>a.geo&&JUMP.test(a.event);
const nearest=()=>live().filter(stormy).map(a=>({a,...gap(a,spotMe.ll)})).filter(x=>Number.isFinite(x.d)).sort((x,y)=>x.d-y.d||pri(x.a)-pri(y.a));
function meText(){
  const N=spotMe.name,off=spotMe.acc/1609,rough=!N&&off>1,ok=loaded===coverKey()&&Date.now()-good<5*60000;
  let t=rough?`<p>This device only knows your location to within about ${Math.round(off)} miles.</p>`:'';
  if(!ok)t+=`<p>Warnings are not loading, so we cannot tell you about storms near ${N?'here':'you'}. Check weather.gov.</p>`;
  else{const n=nearest(),at=n.filter(x=>x.d===0).sort((x,y)=>pri(x.a)-pri(y.a)),x=n[0],mv=a=>{const m=moving(a);return m?` ${m}.`:''};
    if(at.length)t+=at.map(({a})=>`<p class="hot">${spotMe.zip?'The middle of this zip code is':N?'The center of town is':rough?'You may be':'You are'} inside a ${esc(name(a))} until ${esc(when(a.until))}.${/^Tornado W/.test(a.event)&&!rough&&!N?' Take shelter now.':''}</p>${moving(a)?`<p>${mv(a)}</p>`:''}`).join('');
    else if(x&&x.d<=100)t+=`<p>Closest warning: <b>${esc(name(x.a))}</b>, ${x.d<1?'less than 1 mile':`about ${Math.round(x.d)} mile${Math.round(x.d)===1?'':'s'}`} ${N?x.dir+' of here':'to your '+x.dir}, until ${esc(when(x.a.until))}.${mv(x.a)}</p>`;
    else t+=`<p>No storm warnings on this map within 100 miles${N?'':' of you'}.</p>`}
  const old=N?0:Math.floor((Date.now()-spotMe.at)/60000);if(old>=3)t=`<p>Your location is ${old} minutes old.</p>`+t;
  if(spotMe.zip)t=(spotMe.near?`<p>Near ${esc(spotMe.near)}</p>`:'')+t+'<p>This dot is the middle of the zip code. For your exact spot, use My location.</p>';
  return`<b>${N?esc(N):'You are here'}</b>${t}<button type="button" data-hide>${N?'Remove this dot':'Hide my location'}</button>`}
function meDraw(){
  if(!spotMe)return;const p=map.hasLayer(meLayer)&&spotMe.dot;
  if(p){p.setLatLng(spotMe.ll);spotMe.ring.setLatLng(spotMe.ll).setRadius(spotMe.acc);const t=meText();if(t!==spotMe.said)p.getPopup().setContent(spotMe.said=t);return}
  spotMe.ring=L.circle(spotMe.ll,{radius:spotMe.acc,pane:'me',color:'#fff',weight:1,dashArray:'4 4',fill:false,interactive:false}).addTo(meLayer);
  spotMe.dot=L.marker(spotMe.ll,{pane:'me',keyboard:true,title:spotMe.name||'You are here',alt:spotMe.name||'You are here',icon:L.divIcon({className:'me',iconSize:[26,26],html:'<i></i>'})}).bindPopup(meText(),{maxWidth:280,autoPan:false,className:'mepop'}).addTo(meLayer);spotMe.dot.openPopup()}
function meOff(){unwatch();fast(false);spotMe=null;meLayer.clearLayers();setRide(false)}
/* Show the visitor, together with the closest storm warning when there is one within 100 miles. Following stays as it was. */
function meGo(){
  const x=loaded===coverKey()?nearest()[0]:null,ll=spotMe.ll;if(us){const b=closest(ll);if(b!==radar)tune(b)}
  const b=L.latLngBounds([ll,ll]);if(x&&x.d<=100)b.extend(L.geoJSON(x.a.geo).getBounds());
  held=null;box();map.fitBounds(b,{...pad(),maxZoom:9.5,animate:false});lower()}
/* A phone turned sideways is short, so the dot sits low to leave room for its box. */
const squat=()=>innerHeight<481;
function lower(){if(squat()&&spotMe)map.panBy([0,map.latLngToContainerPoint(spotMe.ll).y-map.getSize().y*.82],{animate:false})}
const meSay=t=>{const n=$('menote');n.textContent=t;n.hidden=!t;clearTimeout(meSay.t);if(t)meSay.t=setTimeout(()=>{n.hidden=true},9000)};
const ask=(yes,no)=>navigator.geolocation?navigator.geolocation.getCurrentPosition(yes,no,{enableHighAccuracy:true,timeout:15000,maximumAge:5000}):no({code:0});
const SLOW=2.2,FAST=6.7;   // meters a second: 5 and 15 mph
function took(p){
  const c=p.coords,o=spotMe||{},ll=L.latLng(c.latitude,c.longitude),acc=c.accuracy||0,at=Date.now();
  if(o.ll&&acc>1000&&o.acc<200&&at-o.at<30000)return;   // one rough guess right after a good fix
  let v=Number.isFinite(c.speed)?c.speed:null;
  if(v===null&&o.ll&&acc<100&&o.acc<100&&at-o.at>=2500&&at-o.at<30000)v=o.ll.distanceTo(ll)/((at-o.at)/1000);
  spotMe={...o,ll,acc,at};
  if(v!==null){if(v>=FAST){spotMe.quick=at;fast(true)}else if(v>SLOW&&spotMe.quick)spotMe.quick=at}
  if(spotMe.quick&&at-spotMe.quick>120000){spotMe.quick=0;fast(false)}}   // two minutes, so a red light does not hide it
/* The safety line shows while the device is moving at road speed. */
const fast=on=>{$('drive').hidden=!on};
/* Keep the dot in the middle part of the map, and stay on the closest radar. The 5 miles stops it flipping between two. */
function keepUp(){
  if(!ride||!spotMe||spotMe.name)return;const ll=spotMe.ll,z=map.getSize(),q=map.latLngToContainerPoint(ll);
  if(q.x<z.x*.28||q.x>z.x*.72||q.y<z.y*(squat()?.7:.3)||q.y>z.y*(squat()?.92:.62)){map.setView(ll,map.getZoom(),{animate:false});lower()}
  if(!us)return;const b=closest(ll);if(b!==radar&&(!radar||up(radar)===false||spot(site(radar)).distanceTo(ll)-spot(site(b)).distanceTo(ll)>8000))tune(b)}
/* The phone reports each new position while this page is showing. Every 3 seconds is plenty. */
let watching=null,lastFix=0;
function moved(p){if(!spotMe||spotMe.name||Date.now()-lastFix<2900)return;lastFix=Date.now();took(p);meDraw();keepUp()}
function unwatch(){if(watching!==null)navigator.geolocation.clearWatch(watching);watching=null}
function watch(){if(watching===null&&spotMe&&!spotMe.name&&!document.hidden)watching=navigator.geolocation.watchPosition(moved,e=>{if(e.code===1&&spotMe&&!spotMe.name){meOff();meSay('Location was turned off for this page.')}},{enableHighAccuracy:true,timeout:30000,maximumAge:2000})}
document.addEventListener('visibilitychange',()=>document.hidden?unwatch():watch());
$('me').onclick=()=>{meSay('Finding your location');
  ask(p=>{meSay('');if(spotMe?.name)meOff();took(p);meDraw();meGo();spotMe.dot.openPopup();setRide(true);watch()},
    e=>meSay(e.code===1?'Location is turned off for this page. You can allow it in your browser settings.':'Your location could not be found. Try again in a moment.'))};
el.addEventListener('click',e=>{if(e.target.closest?.('[data-hide]'))meOff()});
/* ---------- Find my town ---------- one small file per first two letters, so nothing loads until someone types. */
const townFiles=new Map(),norm=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\bsaint\b/g,'st').replace(/[^a-z0-9]/g,'');
let found=[],askNo=0;
async function townFind(text){
  const me=++askNo,out=$('fout');let st='',q=text.trim();const m=/^(.*?)[,\s]+([a-z]{2})$/i.exec(q);
  if(m&&WX.box[m[2].toUpperCase()]&&norm(m[1]).length>1){st=m[2].toUpperCase();q=m[1]}
  const zip=/^\s*(\d{5})(?:-\d{0,4})?\s*$/.exec(text)?.[1],num=/^\s*[\d-]+\s*$/.test(text);
  if(num&&!zip){found=[];out.innerHTML=/\d{6}/.test(text)?'<p>A zip code has five numbers.</p>':'<p>Type all five numbers of the zip code.</p>';return}
  const k=norm(q),whole=norm(text);if(k.length<2){found=[];out.innerHTML='';return}
  const load=async f=>{if(!townFiles.has(f))townFiles.set(f,fetch(`assets/map/find/${f}.json`).then(r=>r.ok?r.json():r.status===404?[]:Promise.reject()).catch(e=>{townFiles.delete(f);throw e}));return townFiles.get(f)};
  let l;try{l=await load(zip?'z'+zip.slice(0,2):k.slice(0,2))}catch{if(me===askNo)out.innerHTML='<p>The town list did not load. Try again.</p>';return}
  if(me!==askNo)return;
  if(zip){const z=l[zip];found=z?[[zip,'','',z[0],z[1],0,z[2]]]:[];out.innerHTML=z?`<button type="button" data-t="0">${zip}${z[2]?`<small>Near ${esc(z[2])}</small>`:''}</button>`:'<p>That zip code is not on our list. Some are only for PO boxes. Try the town name.</p>';return}
  /* Our three states first, unless the name typed is exactly a bigger place somewhere else. */
  const score=(n,r)=>{const e=n===k,h=['AL','MS','TN'].includes(r[2]);return r[5]*(e?50:1)+(h?20000:0)+(e?h?50000:500:0)};
  found=l.map(r=>[norm(r[0]),r]).filter(([n,r])=>n.startsWith(whole)||n.startsWith(k)&&(!st||r[2]===st)).sort(([a,x],[b,y])=>score(b,y)-score(a,x)||a.length-b.length).slice(0,8).map(x=>x[1]);
  out.innerHTML=found.length?found.map((r,i)=>`<button type="button" data-t="${i}">${esc(r[0])}, ${r[2]}${r[1]?`<small>${esc(r[1])}</small>`:''}</button>`).join(''):'<p>No town found. Check the spelling, or try the closest bigger town.</p>'}
function townGo(r){
  if(!r)return;meOff();spotMe={name:r[2]?`${r[0]}, ${r[2]}`:`Zip code ${r[0]}`,zip:!r[2],near:r[6],ll:L.latLng(r[3],r[4]),acc:0};shutFind();meDraw();meGo();spotMe.dot.openPopup()}
const shutFind=()=>{if(!$('flist').hidden)$('find').click()};
$('find').onclick=()=>{const b=$('flist');if(b.hidden)shut('flist');b.hidden=!b.hidden;$('find').setAttribute('aria-expanded',!b.hidden);if(!b.hidden){$('town').value='';found=[];$('fout').innerHTML='';$('town').focus()}};
$('town').oninput=e=>townFind(e.target.value);
$('fform').onsubmit=async e=>{e.preventDefault();await townFind($('town').value);townGo(found[0])};
$('fout').onclick=e=>{const b=e.target.closest('[data-t]');if(b)townGo(found[+b.dataset.t])};
$('fclose').onclick=shutFind;$('flist').addEventListener('keydown',e=>{if(e.key==='Escape'){shutFind();$('find').focus()}});
/* A phone that is not moving may report nothing, so ask once a minute too. */
setInterval(()=>{if(spotMe&&!spotMe.name&&!document.hidden)ask(moved,()=>{meDraw()})},60000);
/* Top row: everything sits under the first warning box and the radar box, whatever their size. */
function rows(){
  if(slim.matches){const d=$('drive'),h=$('top').offsetHeight+8,dh=d.hidden?0:d.offsetHeight+6;for(const [k,v] of [['r2',h],['dt',h],['after',h+dh],['first',0]])el.parentNode.style.setProperty('--'+k,v+'px');return}
  const c=$('counts'),one=(c.firstElementChild||c).offsetHeight,t=$('radarTime'),d=$('drive'),dh=d.hidden?0:d.offsetHeight+6,flat=squat()&&innerWidth>=600,phone=!flat&&innerWidth<701,two=!flat&&innerWidth<900,r2=Math.max(one,t.offsetHeight)+18,
    pop=!!(spotMe?.dot?.isPopupOpen()),v={r2,tw:t.offsetWidth,fw:$('find').offsetWidth,dt:phone&&pop?r2:r2+50,after:phone?r2+50+(pop?0:dh):two?r2+50:r2,first:phone?r2+44+dh-one-12:squat()&&dh?r2+dh-one-18:0};
  for(const k in v)el.parentNode.style.setProperty('--'+k,v[k]+'px')}
/* ---------- Upright phone ---------- one bar on top, three buttons at the bottom, and the rest inside Menu (Tim, 12/31/26).
   The same buttons are moved, not copied, and they go back where they were on a sideways phone, iPad or computer. */
const topBar=document.createElement('div');topBar.id='top';el.after(topBar);
const MOVES=[['counts',topBar],['radarTime',topBar],['me',$('play').parentNode],...['find','home','radars','places','follow','smooth','about'].map(k=>[k,$('mlist')])].map(([k,to])=>{const spot=document.createComment(k);$(k).before(spot);return{k,to,spot}});
function arrange(){
  shut();MOVES.forEach(({k,to,spot})=>slim.matches?to.append($(k)):spot.after($(k)));if(slim.matches)$('play').parentNode.append($('menu'));rows()}
$('menu').onclick=()=>{const b=$('mlist');if(b.hidden)shut('mlist');b.hidden=!b.hidden;$('menu').setAttribute('aria-expanded',!b.hidden)};
$('mlist').addEventListener('click',e=>{if(e.target.closest('button')&&!$('mlist').hidden)$('menu').click()});
slim.addEventListener('change',arrange);arrange();
const seeRows=new ResizeObserver(rows);seeRows.observe(topBar);['counts','radarTime','drive','find'].forEach(k=>seeRows.observe($(k)));seeRows.observe(el);map.on('popupopen popupclose',()=>setTimeout(rows));new MutationObserver(rows).observe($('counts'),{childList:true});rows();
window.SSR={storm:STORM,stormDraw,map,loop,tune,cell,fac,get radar(){return radar},status(o){Object.assign(status,o);drawSites();radarList()},cover,test(a){turn++;all=a;loaded=coverKey();failed=false;good=Date.now();draw()},get held(){return held},get me(){return spotMe},get ride(){return ride},get watching(){return watching!==null},gap,motion,arrows:moves,get line(){return line_}};
}
