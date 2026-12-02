/* Three.js scene */
const wrap=$('wrap');
let gfxLow=false;   // Low graphics in Settings: no shadows, sea swell, weather, grass or high-DPI rendering, fewer trees, 30 fps, no antialiasing from the next launch
let gfxProbe=null;  // with no choice stored, the first game times its frames and moves to Low if they are slow
let gfxNoteDue=false;   // Low was picked for this device and the player has not been told yet
try{
  const g=localStorage.getItem('foothold-gfx');
  if(g) gfxLow=g==='low';
  else if((navigator.deviceMemory||8)<=2){ gfxLow=true; localStorage.setItem('foothold-gfx','low'); localStorage.setItem('foothold-gfx-note','1'); }
  else if(!navigator.webdriver) gfxProbe={ts:[], ws:[]};   // automated browsers render in software and would always fail it
  gfxNoteDue=localStorage.getItem('foothold-gfx-note')==='1';
}catch(e){}
const scene=new THREE.Scene();
scene.background=(()=>{   // dusk sky, deep teal overhead fading to sea haze at the horizon
  const c=document.createElement('canvas'); c.width=4; c.height=256;
  const g=c.getContext('2d'), gr=g.createLinearGradient(0,0,0,256);
  gr.addColorStop(0,'#0b1d27'); gr.addColorStop(0.5,'#173a48'); gr.addColorStop(0.72,'#1f4a57'); gr.addColorStop(1,'#133240');
  g.fillStyle=gr; g.fillRect(0,0,4,256);
  return new THREE.CanvasTexture(c);
})();
scene.fog=new THREE.Fog(0x1d4553, 20, 50);

const camera=new THREE.PerspectiveCamera(46, 1, 0.1, 100);
let renderer;
try{
  renderer=new THREE.WebGLRenderer({antialias:!gfxLow});
}catch(err){
  showFatal('GRIDLINE COMMAND: 3D graphics unavailable',
    'Your browser could not create a WebGL context, which this game needs to render.<br><br>'+
    'Usual fixes:<br>\u2022 Enable <b>hardware acceleration</b> in your browser settings, then restart the browser<br>'+
    '\u2022 Update your graphics drivers<br>'+
    '\u2022 Try a different browser (Chrome, Edge, Firefox, Safari all work)');
  throw err;
}
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
wrap.insertBefore(renderer.domElement, wrap.firstChild);

function sizeRenderer(){
  const w=window.innerWidth, h=window.innerHeight;
  renderer.setSize(w,h);
  renderer.setPixelRatio(gfxLow?1:Math.min(window.devicePixelRatio,2));
  camera.aspect=w/h; camera.updateProjectionMatrix();
  wake();
}
window.addEventListener('orientationchange',()=>setTimeout(sizeRenderer,250));
window.addEventListener('resize', sizeRenderer);

const hemi=new THREE.HemisphereLight(0xd6e8ee, 0x3f5232, 0.62);
scene.add(hemi, new THREE.AmbientLight(0x8fa597, 0.12));
const sun=new THREE.DirectionalLight(0xffeed4, 0.95);
sun.position.set(8,14,6);
sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024);
sun.shadow.camera.left=-9; sun.shadow.camera.right=9;
sun.shadow.camera.top=9; sun.shadow.camera.bottom=-9;
scene.add(sun);
const fill=new THREE.DirectionalLight(0x6fa0c8, 0.25);
fill.position.set(-6,8,-8); scene.add(fill);

/* The sea, a low-poly swell around the island */
const oceanGeo=new THREE.PlaneGeometry(110,110,56,56); oceanGeo.rotateX(-Math.PI/2);
const oceanBase=Float32Array.from(oceanGeo.attributes.position.array);
const ocean=new THREE.Mesh(oceanGeo, new THREE.MeshPhongMaterial({color:0x174a5c, specular:0x3d7383, shininess:24, flatShading:true}));
ocean.position.y=-0.34; ocean.receiveShadow=true;
scene.add(ocean);
function waveOcean(now){
  const a=oceanGeo.attributes.position.array;
  for(let i=0;i<a.length;i+=3){
    const x=oceanBase[i], z=oceanBase[i+2];
    a[i+1]=Math.sin(x*0.52+now*0.0011)*0.055+Math.cos(z*0.67+now*0.0009+x*0.2)*0.045;
  }
  oceanGeo.attributes.position.needsUpdate=true;
}
/* Graphics quality. Low turns off shadows, sea swell and high-DPI rendering here; buildBoard also skips grass, rocks and decor
   and plants fewer trees, and the render loop caps Low at 30 fps */
function applyGfx(){
  sun.castShadow=!gfxLow;
  renderer.setPixelRatio(gfxLow?1:Math.min(window.devicePixelRatio,2));
  wake();
}

/* Camera orbit, custom because the r128 build has no OrbitControls */
const cam={theta:Math.PI*0.0, phi:0.96, dist:12.5, target:new THREE.Vector3(0,0,0.6)};
function applyCam(){
  cam.phi=Math.min(1.35, Math.max(0.35, cam.phi));
  cam.dist=Math.min(60, Math.max(6, cam.dist));
  if(scene.fog){ scene.fog.near=cam.dist+7; scene.fog.far=cam.dist+38; }   // haze stays on the horizon at any zoom
  camera.position.set(
    cam.target.x + cam.dist*Math.sin(cam.phi)*Math.sin(cam.theta),
    cam.target.y + cam.dist*Math.cos(cam.phi),
    cam.target.z + cam.dist*Math.sin(cam.phi)*Math.cos(cam.theta)
  );
  camera.lookAt(cam.target);
  camera.updateMatrixWorld();
  wake();
}
let camGoal=null, camDistGoal=null, fitSaved=null;
let camPhiGoal=null;
function fitDistance(phi){
  // the closest view that shows the whole island between the HUD and the dock
  const keep={t:cam.target.clone(), d:cam.dist, p:cam.phi};
  cam.target.set(0,0,0); cam.phi=phi;
  const pad=0.6, cs=[[-W/2-pad,-H/2-pad],[W/2+pad,-H/2-pad],[-W/2-pad,H/2+pad],[W/2+pad,H/2+pad]];
  const v=new THREE.Vector3();
  let d=6;
  for(;d<60;d+=0.5){
    cam.dist=d; applyCam(); camera.updateMatrixWorld();
    if(cs.every(([x,z])=>{ v.set(x,TOP,z).project(camera); return Math.abs(v.x)<0.95&&v.y<0.8&&v.y>-0.64; })) break;
  }
  cam.target.copy(keep.t); cam.dist=keep.d; cam.phi=keep.p; applyCam();
  return d;
}
function toggleFit(at){
  if(!map) return;
  if(fitSaved){
    camGoal=at?new THREE.Vector3(wx(at.x),0,wz(at.y)):fitSaved.t.clone();
    camDistGoal=fitSaved.d; camPhiGoal=fitSaved.p; fitSaved=null;
  } else {
    fitSaved={t:cam.target.clone(), d:cam.dist, p:cam.phi};
    const phi=innerWidth/innerHeight<0.8?0.62:0.82;
    camGoal=new THREE.Vector3(0,0,0); camPhiGoal=phi; camDistGoal=fitDistance(phi);
  }
  $('fitBtn').classList.toggle('on',!!fitSaved);
  sfx.select();
}
/* opening view of your HQ. On a tall phone screen the view slides so the near edge of the island sits just above
   the buttons, instead of leaving the bottom third of the screen to the sea. */
function homeCam(x,y){
  cam.dist=camera.aspect<0.75?13.5:camera.aspect<1?12:9;
  const k=innerWidth<700?0.72:0.65;
  cam.target.set(wx(x)*k,0,wz(y)*k); applyCam();
  if(camera.aspect<0.75&&y>=H/2){   // an HQ near the top already has the island below it
    const v=new THREE.Vector3(), nearZ=wz(H-1)+0.5, want=innerHeight-210;
    for(let i=0;i<40;i++){
      v.set(wx(x),TOP,nearZ).project(camera);
      if((1-v.y)/2*innerHeight>=want) break;
      cam.target.z-=0.1; applyCam();
    }
  }
}
function panTo(x,y){ camGoal=new THREE.Vector3(wx(x),0,wz(y)+(innerWidth<700?Math.min(1.6,cam.dist*0.11):0)); wake(); }
const cvs=renderer.domElement;
/* Dragging the board keeps the ground you touch under your finger.
   One finger or the mouse drags, two fingers drag and pinch-zoom around the point between them, and a flick
   glides to a stop. A touch only counts as a drag once it has travelled a few pixels, so a tap with a shaky
   finger is still a tap. */
const ptrs=new Map();                       // fingers / mouse buttons currently down on the board
let grab=null, dragging=false, tapStart=null, pinch=null;
let glide=null, dragV={x:0,z:0,t:0};        // momentum after a flick, and the drag speed that feeds it
let groundPlane=null;
const gRay=new THREE.Raycaster(), gNdc=new THREE.Vector2(), gHit=new THREE.Vector3();
function groundAt(cx,cy,out){
  if(!groundPlane) groundPlane=new THREE.Plane(new THREE.Vector3(0,1,0), -TOP);
  const r=cvs.getBoundingClientRect();
  gNdc.set(((cx-r.left)/r.width)*2-1, -((cy-r.top)/r.height)*2+1);
  gRay.setFromCamera(gNdc,camera);
  const p=gRay.ray.intersectPlane(groundPlane,out);
  return p&&p.distanceTo(camera.position)<200?p:null;   // null near the horizon, where a pixel covers miles
}
function clampTarget(){
  const cl=(W||11)/2+2, x=cam.target.x, z=cam.target.z;
  cam.target.x=Math.max(-cl,Math.min(cl,x)); cam.target.z=Math.max(-cl,Math.min(cl,z));
  return cam.target.x!==x||cam.target.z!==z;
}
/* slide the camera so the held ground point sits under (cx,cy) */
function holdGround(cx,cy){
  const g=grab&&groundAt(cx,cy,gHit);
  if(!g) return false;
  cam.target.x+=grab.x-g.x; cam.target.z+=grab.z-g.z;
  const hitEdge=clampTarget();
  applyCam();
  if(hitEdge){ const n=groundAt(cx,cy,gHit); if(n) grab.copy(n); }   // at the map edge, hold whatever is under the finger now
  return true;
}
function grabAt(cx,cy){ grab=groundAt(cx,cy,new THREE.Vector3()); dragV={x:0,z:0,t:performance.now()}; }
function pinchPts(){ const it=ptrs.values(), a=it.next().value, b=it.next().value; return {a,b,mx:(a.x+b.x)/2,my:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}; }
function pinchStart(){ const q=pinchPts(); pinch={d:q.d, dist:cam.dist}; grabAt(q.mx,q.my); }
cvs.addEventListener('pointerdown',e=>{
  if(e.button===2) return;   // right button gives orders (see quickOrder)
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  try{ cvs.setPointerCapture(e.pointerId); }catch(_){}
  glide=null; cvs.style.cursor='grabbing';
  if(ptrs.size===1){ tapStart={x:e.clientX,y:e.clientY,id:e.pointerId}; dragging=false; grab=null; pinch=null; }
  else { dragging=true; tapStart=null; camGoal=null; camDistGoal=null; pinchStart(); }
});
cvs.addEventListener('pointermove',e=>{
  const p=ptrs.get(e.pointerId);
  if(!p){ if(!ptrs.size) hoverMove(e); return; }
  const lx=p.x, ly=p.y;
  p.x=e.clientX; p.y=e.clientY;
  if(ptrs.size>=2){   // pinch zooms by the change in finger spread and keeps the midpoint's ground under the fingers
    if(!pinch) pinchStart();
    const q=pinchPts();
    cam.dist=pinch.dist*pinch.d/q.d; applyCam();
    if(!holdGround(q.mx,q.my)) grabAt(q.mx,q.my);
    return;
  }
  if(!dragging){
    if(!tapStart||Math.hypot(p.x-tapStart.x,p.y-tapStart.y)<(e.pointerType==='mouse'?4:10)) return;
    dragging=true; camGoal=null;   // manual control overrides auto-pan
    grabAt(p.x,p.y);               // hold the ground from here, so nothing jumps when the drag begins
    return;
  }
  const ox=cam.target.x, oz=cam.target.z;
  if(!holdGround(p.x,p.y)){   // looking at the horizon, so fall back to a fixed drag speed
    const k=cam.dist*0.00115;
    cam.target.x-=(p.x-lx)*k; cam.target.z-=(p.y-ly)*k; clampTarget(); applyCam(); grabAt(p.x,p.y);
  }
  const now=performance.now(), dtm=Math.max(4, now-dragV.t)/1000;
  dragV.x=dragV.x*0.55+(cam.target.x-ox)/dtm*0.45; dragV.z=dragV.z*0.55+(cam.target.z-oz)/dtm*0.45; dragV.t=now;
});
function ptrEnd(e,cancelled){
  if(!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if(ptrs.size>=2){ pinchStart(); return; }
  if(ptrs.size===1){ pinch=null; const q=ptrs.values().next().value; grabAt(q.x,q.y); return; }   // the finger still down carries on dragging from where it is
  pinch=null; cvs.style.cursor='grab';
  if(!dragging&&!cancelled&&tapStart&&tapStart.id===e.pointerId) handleClick({clientX:tapStart.x, clientY:tapStart.y});
  else if(dragging&&!cancelled&&e.pointerType!=='mouse'&&performance.now()-dragV.t<90){
    const sp=Math.hypot(dragV.x,dragV.z), cap=Math.min(1, 45/Math.max(sp,0.001));
    if(sp>1.2) glide={x:dragV.x*cap, z:dragV.z*cap};
  }
  dragging=false; tapStart=null; grab=null;
}
cvs.addEventListener('pointerup',e=>{ if(e.button!==2) ptrEnd(e,false); });
cvs.addEventListener('pointercancel',e=>ptrEnd(e,true));
cvs.addEventListener('lostpointercapture',e=>ptrEnd(e,true));
cvs.addEventListener('pointerleave',e=>{ if(e.pointerType==='mouse') setHover(null); });
cvs.addEventListener('wheel',e=>{e.preventDefault(); camDistGoal=null; cam.dist+=e.deltaY*0.012; applyCam();},{passive:false});
/* iOS Safari would otherwise pinch-zoom the whole page when two fingers land on the HUD */
for(const ev of ['gesturestart','gesturechange','gestureend']) document.addEventListener(ev,e=>e.preventDefault(),{passive:false});

/* Hover ring and battle forecast */
let hover=null, lastHoverT=0;
let pendingAtk=null; // {uid,tid}: touch devices confirm attacks with a second tap
const COARSE=window.matchMedia('(pointer:coarse)').matches;
const hoverRing=new THREE.Mesh(
  new THREE.RingGeometry(0.34,0.46,24),
  new THREE.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:0, side:THREE.DoubleSide}));
hoverRing.rotation.x=-Math.PI/2; hoverRing.visible=false;
hoverRing.userData.target=0;
scene.add(hoverRing);
const rayH=new THREE.Raycaster(), ndcH=new THREE.Vector2();
let mouseXY=null;
function hoverMove(e){
  if(e.pointerType==='mouse') mouseXY={x:e.clientX, y:e.clientY};
  const now=performance.now();
  if(now-lastHoverT<60) return;
  lastHoverT=now;
  setHover(pickXY(e.clientX,e.clientY));
}
function setHover(h){
  wake();
  if(h && (!explored[h.y]||!explored[h.y][h.x])) h=null;
  hover=h;
  const fEl=$('forecast');
  if(!h){ hoverRing.userData.target=0; cvs.style.cursor='grab'; if(fEl) fEl.innerHTML=''; $('hoverTip').hidden=true; return; }
  const t=tileAt(h.x,h.y);
  const yy=(t.terrain==='water'?TOP-0.14:TOP)+0.025;
  hoverRing.position.set(wx(h.x),yy,wz(h.y));
  hoverRing.userData.target=0.42;
  // forecast when hovering an attackable enemy / hint when hovering a move tile
  let txt='';
  if(sel&&sel.kind==='unit'&&side===MYSIDE&&!gameOver){
    const su=units.find(q=>q.id===sel.id);
    let tu=unitAt(h.x,h.y); if(tu&&tu.owner!==MYSIDE&&!visXY(h.x,h.y)) tu=null;
    if(su&&su.owner===MYSIDE&&tu&&hostile(tu.owner,MYSIDE)&&attackTargets(su).includes(tu)){
      txt=fcText(forecast(su,tu),tu)+(COARSE?'':' <span style="color:var(--dim)">\u00b7 click to fire</span>');
      cvs.style.cursor='crosshair';
    } else if(su&&!tu&&reachable(su).has(key(h.x,h.y))){
      const c=tileAt(h.x,h.y).city;
      txt='Move here'+(c&&c.owner!==MYSIDE&&(!c.owner||hostile(c.owner,MYSIDE))?' to <b>capture the '+(c.capital?'HQ':'city')+' next turn</b>':'');
      cvs.style.cursor='pointer';
    } else cvs.style.cursor='grab';
  } else cvs.style.cursor='grab';
  if(fEl) fEl.innerHTML=txt;
  const tip=$('hoverTip');
  if(txt&&!COARSE&&mouseXY){
    tip.innerHTML=txt; tip.hidden=false;
    const w=tip.offsetWidth, hh=tip.offsetHeight;
    tip.style.left=Math.min(innerWidth-w-8, mouseXY.x+18)+'px';
    tip.style.top=Math.max(8, Math.min(innerHeight-hh-8, mouseXY.y+18))+'px';
  } else tip.hidden=true;
}

/* Materials */
const M={
  plains:new THREE.MeshLambertMaterial({color:0x4d6a45}),
  plains2:new THREE.MeshLambertMaterial({color:0x48643f}),
  plains3:new THREE.MeshLambertMaterial({color:0x53704b}),
  forest:new THREE.MeshLambertMaterial({color:0x39543a}),
  mountain:new THREE.MeshLambertMaterial({color:0x5b656c}),
  rock:new THREE.MeshLambertMaterial({color:0x707b83}),
  snow:new THREE.MeshLambertMaterial({color:0xc9d4da}),
  water:new THREE.MeshLambertMaterial({color:0x2b5c7c, transparent:true, opacity:0.92}),
  dirt:new THREE.MeshLambertMaterial({color:0x3a3f33}),
  sand:new THREE.MeshLambertMaterial({color:0xb3a273}),
  seam:new THREE.MeshLambertMaterial({color:0x26351f}),
  dirt2:new THREE.MeshLambertMaterial({color:0x2c3128}),
  trunk:new THREE.MeshLambertMaterial({color:0x4a3a28}),
  leaf:new THREE.MeshLambertMaterial({color:0x2e5e33}),
  leaf2:new THREE.MeshLambertMaterial({color:0x3a7040}),
  bldg:new THREE.MeshLambertMaterial({color:0x9aa3a0}),
  bldgDark:new THREE.MeshLambertMaterial({color:0x6f7a76}),
  window:new THREE.MeshLambertMaterial({color:0xc8dce4, emissive:0x39505c}),
  dark:new THREE.MeshLambertMaterial({color:0x23272b}),
  gun:new THREE.MeshLambertMaterial({color:0x32383d}),
  skin:new THREE.MeshLambertMaterial({color:0xc9a07a}),
  glass:new THREE.MeshLambertMaterial({color:0x9fd4e8}),
};
const Mside={
  plains:new THREE.MeshLambertMaterial({color:0x35492f}),
  forest:new THREE.MeshLambertMaterial({color:0x27392a}),
  mountain:new THREE.MeshLambertMaterial({color:0x40484f}),
  water:new THREE.MeshLambertMaterial({color:0x1b3a51, transparent:true, opacity:0.92}),
};
const streakMat=new THREE.MeshBasicMaterial({color:0x7fb4cf, transparent:true, opacity:0.2, side:THREE.DoubleSide});
/* faction colors come from playerMeta (see FACTIONS) */
let ORIGIN_X=-(W-1)/2, ORIGIN_Z=-(H-1)/2;
function setBoardSize(n){ W=n; H=n; ORIGIN_X=-(W-1)/2; ORIGIN_Z=-(H-1)/2; }
const TOP=0.3; // ground level
const wx=x=>x+ORIGIN_X, wz=y=>y+ORIGIN_Z;
/* inland water ripples in the vertex shader, so no per-frame CPU work; teal in the shallows, deep blue offshore */
const WATER_Y=TOP-0.14, waterU={uTime:{value:0}};
const waterMat=new THREE.MeshPhongMaterial({vertexColors:true, specular:0x2c5464, shininess:30, flatShading:true});
waterMat.onBeforeCompile=sh=>{
  sh.uniforms.uTime=waterU.uTime;
  sh.vertexShader='uniform float uTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n  vec4 wpW=modelMatrix*vec4(position,1.0);\n  transformed.y+=sin(wpW.x*5.1+uTime*1.25)*0.0032+sin(wpW.z*6.7-uTime*1.05+wpW.x*2.3)*0.0026;');
};
const shoreSand=new THREE.MeshLambertMaterial({color:0xcdbb8c});
/* theme weather, a light drift of snow, leaves, dust, pollen, fireflies or embers over the board. Off on Low graphics. */
let weather=null;
const WX={
  snow:{n:420, size:0.09, cols:[0xffffff], op:0.9, fall:0.32, sway:0.12},
  leaves:{n:120, size:0.11, cols:[0xd27a2a,0xb3521f,0xe8b13c,0x9a3a18], op:0.95, fall:0.22, sway:0.35},
  dust:{n:160, size:0.07, cols:[0xe6cf98,0xd8bf88], op:0.45, fall:0.02, wind:0.7, sway:0.05},
  pollen:{n:110, size:0.06, cols:[0xfff6c0,0xffffff], op:0.7, fall:-0.03, sway:0.2},
  fireflies:{n:80, size:0.11, cols:[0xffe27a,0xd8ff8a], op:1, fall:0, sway:0.25, glow:true, low:true},
  embers:{n:160, size:0.08, cols:[0xff8a3a,0xffc04a,0xff5a1a], op:1, fall:-0.28, sway:0.15, glow:true},
};
const dotTex=(()=>{ const c=document.createElement('canvas'); c.width=c.height=32; const g=c.getContext('2d'), gr=g.createRadialGradient(16,16,0,16,16,16);
  gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(0.45,'rgba(255,255,255,.8)'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=gr; g.fillRect(0,0,32,32); return new THREE.CanvasTexture(c); })();
function setWeather(kind){
  if(weather){ scene.remove(weather.pts); weather.pts.geometry.dispose(); weather.pts.material.dispose(); weather=null; }
  const d=WX[kind]; if(!d||gfxLow||!map) return;
  const n=d.n*(W*H)/121|0, pos=new Float32Array(n*3), col=new Float32Array(n*3), seed=new Float32Array(n), c=new THREE.Color();
  const span=[W/2+0.8, H/2+0.8], yTop=d.low?TOP+0.9:TOP+3.2;
  for(let i=0;i<n;i++){
    pos[i*3]=(Math.random()*2-1)*span[0]; pos[i*3+1]=TOP+Math.random()*(yTop-TOP); pos[i*3+2]=(Math.random()*2-1)*span[1];
    c.setHex(d.cols[i%d.cols.length]); col[i*3]=c.r; col[i*3+1]=c.g; col[i*3+2]=c.b; seed[i]=Math.random()*100;
  }
  const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.BufferAttribute(pos,3)); geo.setAttribute('color',new THREE.BufferAttribute(col,3));
  const mat=new THREE.PointsMaterial({size:d.size, map:dotTex, vertexColors:true, transparent:true, opacity:d.op, depthWrite:false, sizeAttenuation:true,
    blending:d.glow?THREE.AdditiveBlending:THREE.NormalBlending});
  const pts=new THREE.Points(geo,mat); pts.frustumCulled=false; pts.renderOrder=5;
  scene.add(pts); weather={pts, d, seed, span, yTop, t:performance.now()};
}
function stepWeather(now){
  if(!weather) return;
  const w=weather, d=w.d, dt=Math.min(0.05,(now-w.t)/1000); w.t=now;
  const a=w.pts.geometry.attributes.position.array, n=a.length/3, T=now*0.001;
  for(let i=0;i<n;i++){
    const s=w.seed[i], j=i*3;
    a[j]+=(Math.sin(T*0.9+s)*d.sway+(d.wind||0))*dt; a[j+2]+=Math.cos(T*0.7+s*1.3)*d.sway*dt;
    a[j+1]-=d.fall*dt*(0.7+0.6*((s*7)%1));
    if(d.low) a[j+1]=TOP+0.15+(Math.sin(T*0.6+s)*0.5+0.5)*0.7;
    if(a[j+1]<TOP){ a[j+1]=w.yTop; } else if(a[j+1]>w.yTop){ a[j+1]=TOP; }
    if(a[j]>w.span[0]) a[j]-=w.span[0]*2; else if(a[j]<-w.span[0]) a[j]+=w.span[0]*2;
    if(a[j+2]>w.span[1]) a[j+2]-=w.span[1]*2; else if(a[j+2]<-w.span[1]) a[j+2]+=w.span[1]*2;
  }
  w.pts.geometry.attributes.position.needsUpdate=true;
  if(d.glow) w.pts.material.opacity=d.low?0.55+0.45*Math.sin(T*3.1):0.85+0.15*Math.sin(T*5);
}
/* board themes, picked in Profile, recolour the shared terrain, scenery, water and light */
let themeBase=null, curTheme='temperate';
function themeTarget(k){
  const [a,b]=k.split('.');
  return a==='M'?M[b]:a==='S'?Mside[b]:a==='E'?ENV_MATS[b]:k==='shore'?shoreSand:null;
}
function skyTex(st){
  const c=document.createElement('canvas'); c.width=4; c.height=256;
  const g=c.getContext('2d'), gr=g.createLinearGradient(0,0,0,256);
  gr.addColorStop(0,st[0]); gr.addColorStop(0.5,st[1]); gr.addColorStop(0.72,st[2]); gr.addColorStop(1,st[3]);
  g.fillStyle=gr; g.fillRect(0,0,4,256); return new THREE.CanvasTexture(c);
}
function applyTheme(k, rebuild=true){
  const th=THEMES[k]||THEMES.temperate;
  if(!themeBase){
    themeBase={mats:{}, deep:WATER_DEEP.getHex(), shallow:WATER_SHALLOW.getHex(), ocean:ocean.material.color.getHex(), sky:scene.background, fog:scene.fog.color.getHex(),
      hemi:[hemi.color.getHex(), hemi.groundColor.getHex(), hemi.intensity], sun:[sun.color.getHex(), sun.intensity], fill:fill.color.getHex()};
    const keys=new Set(); for(const t of Object.values(THEMES)) for(const kk in (t.m||{})) keys.add(kk);
    for(const kk of keys){ const m=themeTarget(kk); if(m) themeBase.mats[kk]=[m.color.getHex(), m.emissive?m.emissive.getHex():0]; }
  }
  const B=themeBase;
  for(const kk in B.mats){ const m=themeTarget(kk), v=(th.m||{})[kk], base=B.mats[kk];
    const col=v==null?base[0]:Array.isArray(v)?v[0]:v, emi=Array.isArray(v)?v[1]:base[1];
    m.color.setHex(col); if(m.emissive) m.emissive.setHex(emi); }
  for(const kk in ENV_MATS_I){ ENV_MATS_I[kk].color.copy(ENV_MATS[kk].color); ENV_MATS_I[kk].emissive.copy(ENV_MATS[kk].emissive); }
  WATER_DEEP.setHex(th.deep??B.deep); WATER_SHALLOW.setHex(th.shallow??B.shallow);
  ocean.material.color.setHex(th.ocean??B.ocean);
  if(scene.background!==B.sky&&scene.background) scene.background.dispose();
  scene.background=th.sky?skyTex(th.sky):B.sky;
  scene.fog.color.setHex(th.fog??B.fog);
  const hm=th.hemi||B.hemi; hemi.color.setHex(hm[0]); hemi.groundColor.setHex(hm[1]); hemi.intensity=hm[2];
  const sn=th.sun||B.sun; sun.color.setHex(sn[0]); sun.intensity=sn[1];
  fill.color.setHex(th.fill??B.fill);
  const changed=curTheme!==k; curTheme=k;
  if(changed&&rebuild&&map) { buildBoard(); refresh(); }   // water shading is baked per tile
}
const foamMat=new THREE.MeshBasicMaterial({color:0xf2fbfb, transparent:true, opacity:0.55, depthWrite:false});
const WATER_DEEP=new THREE.Color(0x174a6a), WATER_SHALLOW=new THREE.Color(0x2a7f8c);
function waterSurface(x,y){
  const isW=(i,j)=>!inb(i,j)||tileAt(i,j).terrain==='water';
  const x0=isW(x-1,y)?-0.5:-0.488, x1=isW(x+1,y)?0.5:0.488, z0=isW(x,y-1)?-0.5:-0.488, z1=isW(x,y+1)?0.5:0.488;
  const N=6, geo=new THREE.PlaneGeometry(x1-x0, z1-z0, N, N); geo.rotateX(-Math.PI/2); geo.translate((x0+x1)/2, WATER_Y-0.006, (z0+z1)/2);
  const land=[]; for(let j=y-1;j<=y+1;j++)for(let i=x-1;i<=x+1;i++) if(inb(i,j)&&tileAt(i,j).terrain!=='water') land.push([wx(i),wz(j)]);
  const pa=geo.attributes.position, col=new Float32Array(pa.count*3), c=new THREE.Color();
  for(let k=0;k<pa.count;k++){
    const px=wx(x)+pa.getX(k), pz=wz(y)+pa.getZ(k);
    let d=9; for(const [cx,cz] of land) d=Math.min(d, Math.hypot(Math.max(Math.abs(px-cx)-0.5,0), Math.max(Math.abs(pz-cz)-0.5,0)));
    const f=Math.pow(Math.max(0,1-d/0.38),1.6), n=(Math.sin(px*12.99+pz*78.23)*43758.5)%1;
    c.copy(WATER_DEEP).lerp(WATER_SHALLOW,f).offsetHSL(0,0,Math.abs(n)*0.035);
    col[k*3]=c.r; col[k*3+1]=c.g; col[k*3+2]=c.b;
  }
  geo.setAttribute('color',new THREE.BufferAttribute(col,3));
  const m=new THREE.Mesh(geo, waterMat); m.receiveShadow=true; m.castShadow=false;
  return m;
}
const tileY=(x,y)=>tileAt(x,y).terrain==='water'?TOP-0.14:TOP;

/* Groups */
const boardGroup=new THREE.Group();
const unitGroup=new THREE.Group();
const hlGroup=new THREE.Group();
const fxGroup=new THREE.Group();
const fogGroup=new THREE.Group();
const cloudGroup=new THREE.Group();
scene.add(boardGroup, unitGroup, hlGroup, fxGroup, fogGroup, cloudGroup);

/* Fog of war, a continuous cloud blanket over undiscovered land */
let explored=[];           // [y][x] -> bool (permanent once seen)
let fogClouds={};          // key -> true while an unexplored tile is under cloud
let dissolving=[];         // clouds currently puffing away
const cloudMat=new THREE.MeshLambertMaterial({color:0xdfe6ea});
const cloudMatSoft=new THREE.MeshLambertMaterial({color:0xbcc7cf});
const cloudMatsD=[cloudMat.clone(), cloudMatSoft.clone()];   // the clouds puffing away are plain meshes, so they get their own materials
/* the cover is drawn as instances; each cloud bobs in the vertex shader, phased by its position so neighbours stay joined */
const fogU={uTime:{value:0}};
function fogBob(sh){
  sh.uniforms.uTime=fogU.uTime;
  sh.vertexShader='uniform float uTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n#ifdef USE_INSTANCING\n  transformed.y+=sin(uTime+(instanceMatrix[3].x*0.7+instanceMatrix[3].z*1.3)*0.25)*0.02;\n#endif');
}
cloudMat.onBeforeCompile=fogBob; cloudMatSoft.onBeforeCompile=fogBob;
const fogBobAt=(x,y)=>Math.sin(fogU.uTime.value+(wx(x)*0.7+wz(y)*1.3)*0.25)*0.02;
const TMP_M=new THREE.Matrix4();
const skyCloudMat=new THREE.MeshLambertMaterial({color:0xf1f4f6, transparent:true, opacity:0.82});
// shared puff geometries (3 sizes) to keep the blanket cheap; Low graphics uses coarser ones
const puffSet=(w,h)=>[0.30,0.38,0.46].map(r=>{ const g=new THREE.SphereGeometry(r,w,h); g.userData.keep=true; return g; });
const PUFF_GEO=[puffSet(9,9), puffSet(7,5)], puffGeo=()=>PUFF_GEO[gfxLow?1:0];
function cloudPuff(size,mat){
  const m=new THREE.Mesh(puffGeo()[size],mat);
  m.scale.y=0.5;
  return m;
}
/* Puffs are placed past the tile edges (±0.5) with deterministic jitter so
   neighbouring tiles overlap and merge into one continuous layer. */
/* tile boxes share one geometry per height, with two draw groups (top and sides) instead of six */
const TILE_GEOS={};
function tileGeo(h){
  if(TILE_GEOS[h]) return TILE_GEOS[h];
  const g=new THREE.BoxGeometry(0.976,h,0.976), idx=Array.from(g.index.array), per=idx.length/6;
  const top=idx.slice(2*per,3*per), rest=[...idx.slice(0,2*per),...idx.slice(3*per)];
  g.setIndex([...top,...rest]); g.clearGroups(); g.addGroup(0,top.length,0); g.addGroup(top.length,rest.length,1);
  g.userData.keep=true;
  return TILE_GEOS[h]=g;
}
/* merge what is left in a tile group (a city's buildings, mostly) into one mesh per material, so dozens of draw calls become a few.
   The tile box stays separate because it is the pick target. */
function mergeTileStatics(g, tileBox){
  g.updateMatrixWorld(true);
  const inv=new THREE.Matrix4().copy(g.matrixWorld).invert();
  const byMat=new Map();
  for(const ch of [...g.children]){
    if(ch===tileBox||ch.isSprite||!ch.isMesh||Array.isArray(ch.material)) continue;
    const vc=bakeable(ch.material), mk=vc?'vc'+ch.castShadow:ch.material;   // plain scenery colours go into one vertex-coloured mesh (two: with and without shadows)
    if(!byMat.has(mk)) byMat.set(mk,[]);
    byMat.get(mk).push({geo:ch.geometry, m:new THREE.Matrix4().multiplyMatrices(inv, ch.matrixWorld), cast:ch.castShadow, src:ch, col:vc?ch.material.color:null, id:ch.material.id});
  }
  for(const [mk,parts] of byMat){
    if(parts.length<2) continue;
    const mat=parts[0].col?ENV_VC:mk;
    parts.sort((a,b)=>a.id-b.id);   // the renderer drew separate materials in id order, which settles touching faces
    for(const p of parts) g.remove(p.src);
    const geo=mergeParts(parts); geo.userData.keep=false;
    const mesh=new THREE.Mesh(geo, mat); mesh.castShadow=parts.some(p=>p.cast); mesh.receiveShadow=true;
    for(const p of parts) if(!p.geo.userData.keep) p.geo.dispose();
    g.add(mesh);
  }
}
/* Scenery drawn as instances. Each model piece and material is one InstancedMesh for the whole board, so the
   tile boxes, tufts, trees, rocks and shore strips cost a few draw calls. Each tile keeps its copies, to hide them
   under fog and to squash its trees while a unit stands there. Only the copies on explored tiles are in the drawn range. */
let scat=null;        // pieces gathered while the board is built
let tileInst={};      // key -> {x, y, on, sq, parts:[[mesh, index (-1 while hidden), matrix in the tile, squashes]]}
let scatDirty=false;  // a tile was shown or hidden; the instances are packed again before the next frame
const ENV_MATS_I={};  // twins of ENV_MATS for instances; one material on both kinds of mesh recompiles every time it switches
const envMatI=k=>{ if(!ENV_MATS_I[k]) for(const kk in ENV_MATS) ENV_MATS_I[kk]=ENV_MATS_I[kk]||ENV_MATS[kk].clone(); return ENV_MATS_I[k]; };   // made in palette order, the order the renderer draws them in
const Y_AXIS=new THREE.Vector3(0,1,0);
const TUFT_GEO=new THREE.ConeGeometry(0.035,0.09,5);
const SAND_GEO=[new THREE.BoxGeometry(0.976,0.006,0.06), new THREE.BoxGeometry(0.06,0.006,0.976)];
const FOAM_GEO=[new THREE.PlaneGeometry(0.976,0.06), new THREE.PlaneGeometry(0.06,0.976)];
for(const g of [TUFT_GEO,...SAND_GEO,...FOAM_GEO]) g.userData.keep=true;
function scatPut(k, geo, mat, L, cast, tree){
  const id=geo.uuid+'|'+[].concat(mat).map(m=>m.uuid).join()+'|'+(cast?1:0);
  (scat[id]=scat[id]||{geo, mat, cast, items:[]}).items.push([k, L, tree]);
}
/* like envPlace, for scenery that never changes */
function envScatter(k, name, x, y, z, rot=0, sc=1, shadow=true, tree=false){
  const P=new THREE.Matrix4().compose(new THREE.Vector3(x,y,z), new THREE.Quaternion().setFromAxisAngle(Y_AXIS,rot), new THREE.Vector3(sc,sc,sc));
  for(const piece in ENV_MODELS[name]){
    const pd=ENV_MODELS[name][piece], L=piece==='main'?P:P.clone().multiply(new THREE.Matrix4().makeTranslation(pd.p[0],pd.p[1],pd.p[2]));
    for(const mat in pd.m) scatPut(k, envGeo(name,piece,mat), envMatI(mat), L, shadow, tree);
  }
}
function buildScatter(){
  for(const id in scat){
    const {geo, mat, cast, items}=scat[id];
    const im=new THREE.InstancedMesh(geo, mat, items.length);
    im.castShadow=cast; im.receiveShadow=true;
    if(mat===foamMat) im.renderOrder=-4;   // under the territory and dim overlays, as before
    im.userData.items=items.map(([k,L,tree])=>{ const p=[im,-1,L,tree]; tileInst[k].parts.push(p); return [tileInst[k],p]; });
    boardGroup.add(im);
  }
  scat=null;
  for(const k in tileInst){ const t=tileInst[k]; if(t.parts.some(p=>p[3])) forestTrees[k]=t; }
  scatDirty=true;
}
function packScatter(){
  if(!scatDirty) return;
  scatDirty=false;
  for(const im of boardGroup.children){
    if(!im.userData.items) continue;
    let n=0;
    for(const [t,p] of im.userData.items) p[1]=t.on?n++:-1;
    im.count=n; im.visible=n>0;
  }
  for(const k in tileInst) writeTile(tileInst[k]);
}
const tileM=new THREE.Matrix4(), squashM=new THREE.Matrix4(), instM=new THREE.Matrix4();
function writeTile(t){
  if(t.parts.some(p=>(p[1]>=0)!==t.on)){ scatDirty=true; return; }   // shown or hidden: packed before the next frame
  if(!t.on) return;
  tileM.makeTranslation(wx(t.x),0,wz(t.y));
  if(t.sq!==1) squashM.makeTranslation(wx(t.x),TOP,wz(t.y)).multiply(instM.makeScale(1,t.sq,1)).multiply(instM.makeTranslation(0,-TOP,0));
  for(const [im,i,L,tree] of t.parts){
    im.setMatrixAt(i, instM.multiplyMatrices(tree&&t.sq!==1?squashM:tileM, L));
    im.instanceMatrix.needsUpdate=true;
  }
}
/* a few prebuilt cloud shapes, each merged into one geometry per material, shared by every fog tile */
const FOG_VARIANTS={};
function mergeParts(parts){
  let n=0; const nis=parts.map(p=>{ const g=p.geo.index?p.geo.toNonIndexed():p.geo; n+=g.attributes.position.count; return g; });
  const pos=new Float32Array(n*3), nor=new Float32Array(n*3), v=new THREE.Vector3(), nm=new THREE.Matrix3();
  const col=parts[0].col?new Float32Array(n*3):null;   // parts with a col get it as a vertex colour
  let o=0;
  parts.forEach((p,i)=>{
    const g=nis[i], pa=g.attributes.position, na=g.attributes.normal; nm.getNormalMatrix(p.m);
    for(let k=0;k<pa.count;k++){
      v.fromBufferAttribute(pa,k).applyMatrix4(p.m); pos[(o+k)*3]=v.x; pos[(o+k)*3+1]=v.y; pos[(o+k)*3+2]=v.z;
      v.fromBufferAttribute(na,k).applyMatrix3(nm).normalize(); nor[(o+k)*3]=v.x; nor[(o+k)*3+1]=v.y; nor[(o+k)*3+2]=v.z;
      if(col){ col[(o+k)*3]=p.col.r; col[(o+k)*3+1]=p.col.g; col[(o+k)*3+2]=p.col.b; }
    }
    o+=pa.count;
  });
  const out=new THREE.BufferGeometry();
  out.setAttribute('position',new THREE.BufferAttribute(pos,3)); out.setAttribute('normal',new THREE.BufferAttribute(nor,3));
  if(col) out.setAttribute('color',new THREE.BufferAttribute(col,3));
  out.userData.keep=true;
  return out;
}
function fogVariant(par,vi){
  const k=par+':'+vi+(gfxLow?'L':'');
  if(FOG_VARIANTS[k]) return FOG_VARIANTS[k];
  const spots=[[0,0,2],[0.42,0.0,1],[-0.42,0.0,1],[0.0,0.42,1],[0.0,-0.42,1],
               [0.34,0.34,0],[-0.34,0.34,0],[0.34,-0.34,0],[-0.34,-0.34,0]];
  const a=[], b=[];
  for(const [px,pz,size] of spots){
    const m=new THREE.Matrix4().compose(
      new THREE.Vector3(px+(Math.random()-0.5)*0.08,(Math.random()-0.5)*0.07,pz+(Math.random()-0.5)*0.08),
      new THREE.Quaternion(), new THREE.Vector3(1,0.5,1));
    (((par+px*3+pz*5)%2<1)?a:b).push({geo:puffGeo()[size], m});
  }
  return FOG_VARIANTS[k]={a:a.length?mergeParts(a):null, b:b.length?mergeParts(b):null};
}
const fogKey=(x,y)=>((x+y)%2)+':'+((x*7+y*3)%4)+(gfxLow?'L':'');
/* a standalone copy of a tile's cloud, used only for the puff-away when the tile is revealed */
function makeFogCloud(x,y){
  const g=new THREE.Group();
  const fv=fogVariant((x+y)%2,(x*7+y*3)%4);
  if(fv.a) g.add(new THREE.Mesh(fv.a,cloudMatsD[0]));
  if(fv.b) g.add(new THREE.Mesh(fv.b,cloudMatsD[1]));
  const y0=0.52+fogBobAt(x,y);
  g.position.set(wx(x),y0,wz(y));
  g.userData={baseY:y0};
  return g;
}
/* one instanced mesh per cloud variant and material covers the hidden tiles. Before a frame is drawn only the hidden
   tiles in view are written into it, so the cover is a few draw calls and nothing off screen is drawn. */
let fogDirty=true;
const fogPV=new THREE.Matrix4(), fogLastPV=new THREE.Matrix4(), fogFr=new THREE.Frustum(), fogS=new THREE.Sphere(new THREE.Vector3(),0.95);
function buildFog(tiles){
  for(const vk in tiles){
    const fv=FOG_VARIANTS[vk], list=tiles[vk].map(([x,y])=>[x,y,key(x,y)]);
    for(const [geo,mat] of [[fv.a,cloudMat],[fv.b,cloudMatSoft]]){
      if(!geo) continue;
      const im=new THREE.InstancedMesh(geo,mat,list.length);
      im.userData.tiles=list; im.count=0; im.visible=false;
      fogGroup.add(im);
    }
  }
  fogDirty=true;
}
function cullFog(){
  camera.updateMatrixWorld(); fogPV.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  if(!fogDirty&&fogPV.equals(fogLastPV)) return;
  fogLastPV.copy(fogPV); fogDirty=false; fogFr.setFromProjectionMatrix(fogPV);
  for(const im of fogGroup.children){
    const ts=im.userData.tiles; if(!ts) continue;   // a cloud puffing away
    let n=0;
    for(const [x,y,k] of ts){
      if(!fogClouds[k]) continue;
      fogS.center.set(wx(x),0.52,wz(y));
      if(fogFr.intersectsSphere(fogS)) im.setMatrixAt(n++, TMP_M.makeTranslation(wx(x),0.52,wz(y)));
    }
    im.count=n; im.visible=n>0; im.instanceMatrix.needsUpdate=true;
  }
}
scene.onBeforeRender=()=>{ packScatter(); cullFog(); };
let decoClouds=[];
let surf=null;
function buildSkyClouds(){
  freeTree(cloudGroup,false); cloudGroup.clear();
  decoClouds=[];
  const n_clouds=8+Math.round(W/3);
  for(let i=0;i<n_clouds;i++){
    const n=3+rnd(3), big=0.4+Math.random()*0.5, parts=[];
    for(let j=0;j<n;j++){
      const p=cloudPuff(rnd(3), skyCloudMat);
      p.scale.setScalar(big*(0.8+Math.random()*0.7)); p.scale.y*=0.5;
      p.position.set((j-(n-1)/2)*big*0.85, (Math.random()-0.5)*big*0.3, (Math.random()-0.5)*big*0.7);
      p.updateMatrix(); parts.push({geo:p.geometry, m:p.matrix, z:p.position.z});
    }
    // one mesh per cloud; far puffs first, the order the renderer sorted them in as separate meshes
    const geo=mergeParts(parts.sort((a,b)=>a.z-b.z)); geo.userData.keep=false;
    const g=new THREE.Mesh(geo, skyCloudMat);
    // drift in bands in front of and behind the island, never over it
    const xr=W/2+7;
    const front=false;   // the sea is in view in front of the island, so clouds drift behind it
    g.position.set(-xr+Math.random()*xr*2,
                   1.4+Math.random()*2.2,
                   front?H/2+2.8+Math.random()*3:-(H/2+1.4+Math.random()*3.4));
    g.userData={v:0.1+Math.random()*0.18, bobP:Math.random()*6.28};
    cloudGroup.add(g);
    decoClouds.push(g);
  }
}
function revealAround(x,y,r){
  for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
    const nx=x+dx, ny=y+dy;
    if(inb(nx,ny)) explored[ny][nx]=true;
  }
}
/* the host keeps a record of what each remote player has seen, to refuse attacks into their fog */
let seenBy={};
function sightOf(s){
  const sees=hasTech(s,'SAT')||mod('nofog');
  const g=Array.from({length:H},()=>Array(W).fill(sees));
  if(sees) return g;
  const rev=(x,y,r)=>{ for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++) if(inb(x+dx,y+dy)) g[y+dy][x+dx]=true; };
  for(const u of units) if(friendly(u.owner,s)) rev(u.x,u.y,visionR(u.owner)+(UNIT_TYPES[u.type].sight||0));
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&c.owner&&friendly(c.owner,s)){ const vr=visionR(c.owner); rev(x,y,c.scout?Math.max(vr,4):vr); } }
  return g;
}
function markSeen(s){
  const g=seenBy[s]||(seenBy[s]=Array.from({length:H},()=>Array(W).fill(false)));
  const rev=(x,y,r)=>{ for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++) if(inb(x+dx,y+dy)) g[y+dy][x+dx]=true; };
  if(hasTech(s,'SAT')){ for(const row of g) row.fill(true); return g; }
  const vr=visionR(s);
  for(const u of units) if(friendly(u.owner,s)) rev(u.x,u.y,visionR(u.owner)+(UNIT_TYPES[u.type].sight||0));
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const t=tileAt(x,y);
    if(t.city&&t.city.owner&&friendly(t.city.owner,s)) rev(x,y,t.city.scout?Math.max(visionR(t.city.owner),4):visionR(t.city.owner));
    if(hasTech(s,'RADIO')&&(t.city||t.ruin)) g[y][x]=true; }
  for(const r of mapReveals) if(r.s===s) rev(r.x,r.y,r.r);
  return g;
}
/* what each computer side knows: the ground it has explored and hostile units seen in the last 2 turns */
let aiKnow={};
function aiLook(me){
  const k=aiKnow[me]||(aiKnow[me]={e:seenBy[me]?seenBy[me].map(r=>[...r]):Array.from({length:H},()=>Array(W).fill(false)), u:{}});
  const g=sightOf(me), radio=hasTech(me,'RADIO');
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const t=tileAt(x,y); if(g[y][x]||(radio&&(t.city||t.ruin))) k.e[y][x]=true; }
  for(const r of mapReveals) if(r.s===me) for(let dy=-r.r;dy<=r.r;dy++)for(let dx=-r.r;dx<=r.r;dx++) if(inb(r.x+dx,r.y+dy)) k.e[r.y+dy][r.x+dx]=true;
  for(const u of units) if(hostile(u.owner,me)&&g[u.y][u.x]) k.u[u.id]={x:u.x,y:u.y,t:turn};
  for(const id in k.u){ const q=k.u[id]; if(turn-q.t>2||(g[q.y][q.x]&&!units.some(v=>v.id==id&&v.x===q.x&&v.y===q.y))) delete k.u[id]; }
  return g;
}
/* hostile units side me can see now, plus where it last saw the others */
function aiFoes(me, g){
  const k=aiKnow[me], seen=units.filter(u=>hostile(u.owner,me)&&g[u.y][u.x]), out=seen.map(u=>({x:u.x,y:u.y,u}));
  if(k) for(const id in k.u){ const u=units.find(v=>v.id==id); if(u&&hostile(u.owner,me)&&!seen.includes(u)) out.push({x:k.u[id].x,y:k.u[id].y,u}); }
  return out;
}
const packKnow=()=>Object.fromEntries(Object.entries(aiKnow).map(([s,k])=>[s,{e:k.e.map(r=>r.map(v=>v?1:0).join('')).join(''), u:k.u}]));
function unpackKnow(d){
  aiKnow={};
  if(!d){ for(const s of turnOrder) if(s!==P) aiKnow[s]={e:Array.from({length:H},()=>Array(W).fill(true)), u:{}}; return; }   // older saves: the computer keeps its full view
  for(const s in d){ const e=String(d[s].e||''); aiKnow[s]={e:Array.from({length:H},(_,y)=>Array.from({length:W},(_,x)=>e[y*W+x]==='1')), u:d[s].u||{}}; }
}
function computeVision(){
  if(!map||!H) return;
  const sat=hasTech(MYSIDE,'SAT')||mod('nofog'), all=sat||gameOver||!alive[MYSIDE];   // satellites, spectators and the end screen see everything
  visNow=Array.from({length:H},()=>Array(W).fill(all));
  if(sat) for(let y=0;y<H;y++)for(let x=0;x<W;x++) explored[y][x]=true;
  if(!all){
    const see=(x,y,r)=>{ for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){ const nx=x+dx, ny=y+dy; if(inb(nx,ny)){ explored[ny][nx]=true; visNow[ny][nx]=true; } } };
    const vr=visionR(MYSIDE);
    if(hasTech(MYSIDE,'RADIO')) for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const t=tileAt(x,y); if(t.city||t.ruin) explored[y][x]=true; }
    for(const u of units) if(friendly(u.owner,MYSIDE)) see(u.x,u.y,(u.owner===MYSIDE?vr:visionR(u.owner))+(UNIT_TYPES[u.type].sight||0));   // allies share sight
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const c=tileAt(x,y).city;
      if(c&&c.owner&&friendly(c.owner,MYSIDE)){ const r=c.owner===MYSIDE?vr:visionR(c.owner); see(x,y,c.scout?Math.max(r,4):r); }
    }
  }
  syncDim();
}
/* explored ground out of sight gets a soft shadow so it reads as "last seen" */
const dimGroup=new THREE.Group();
scene.add(dimGroup);
const DIM_GEO=new THREE.PlaneGeometry(0.976,0.976); DIM_GEO.userData.keep=true;
const DIM_MAT=new THREE.MeshBasicMaterial({color:0x08141a, transparent:true, opacity:0.34, depthWrite:false});
let dimSig='';
function syncDim(){
  let sig='';
  for(let y=0;y<H;y++)for(let x=0;x<W;x++) sig+=explored[y][x]&&!visNow[y][x]?'1':'0';
  if(sig===dimSig) return;
  dimSig=sig; freeTree(dimGroup,false); dimGroup.clear();
  const list=[], rx=new THREE.Matrix4().makeRotationX(-Math.PI/2);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    if(!explored[y][x]||visNow[y][x]) continue;
    list.push({geo:DIM_GEO, m:new THREE.Matrix4().makeTranslation(wx(x),(tileAt(x,y).terrain==='water'?TOP-0.14:TOP)+0.014,wz(y)).multiply(rx)});
  }
  if(!list.length) return;
  const geo=mergeParts(list); geo.userData.keep=false;
  const m=new THREE.Mesh(geo, DIM_MAT); m.renderOrder=-1; dimGroup.add(m);
}
function syncFog(){
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const k=key(x,y), exp=explored[y][x];
    if(tileGroups[k]) tileGroups[k].visible=exp;
    const ti=tileInst[k]; if(ti&&ti.on!==exp){ ti.on=exp; writeTile(ti); }
    const fc=fogClouds[k];
    if(exp&&fc){
      delete fogClouds[k]; fogDirty=true;
      const d=makeFogCloud(x,y); fogGroup.add(d); dissolving.push(d);
    }
  }
}

let pickTiles=[]; // meshes for raycast
let cityDecor={}; // key -> {flagMat, sprite}
const NEUTRAL_ROOF=0x9a9088;   // roofs of unclaimed towns
let unitMeshes=new Map(); // id -> group
let tileGroups={}; // key -> THREE.Group for the tile
let resourceDecor={}; // key -> group
let forestTrees={};   // key -> tileInst entry of a tile with trees, which shrink while a unit stands among them
let dropDecor={};     // key -> supply-drop crate
let pumpjacks=[]; // animated oil pumpjack beams

/* free GPU buffers of a removed object; shared materials (M.*) stay, per-object ones go */
function freeTree(o, mats){
  o.traverse(n=>{
    if(n.geometry&&!n.geometry.userData.keep) n.geometry.dispose();
    if(n.isInstancedMesh) n.dispose();
    if(mats&&n.material){ for(const m of [].concat(n.material)){ if(m.map) m.map.dispose(); m.dispose(); } }
  });
}
function fxFree(o){ fxGroup.remove(o); freeTree(o,true); }
function fxReset(){ for(const f of fx.flashes) fxFree(f.m); for(const p of fx.pops) fxFree(p.sp); fxGroup.clear(); fx.flashes.length=0; fx.pops.length=0; }
function box(w,h,d,mat){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.castShadow=true;m.receiveShadow=true;return m}
function cyl(rt,rb,h,mat,seg=10){const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),mat);m.castShadow=true;m.receiveShadow=true;return m}
function cone(r,h,mat,seg=7){const m=new THREE.Mesh(new THREE.ConeGeometry(r,h,seg),mat);m.castShadow=true;m.receiveShadow=true;return m}
function sph(r,mat,seg=10){const m=new THREE.Mesh(new THREE.SphereGeometry(r,seg,seg),mat);m.castShadow=true;return m}

