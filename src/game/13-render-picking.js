/* Render loop. A frame is drawn at full rate while something moves (camera, units, effects, fog, a finger on the board),
   at 30 fps while only High's sea, water, flags and weather animate, and about once a second otherwise.
   Low graphics caps at 30 fps and holds the idle animation still. Menus that cover the board hold the last frame. */
let lastT=performance.now(), lastDraw=0, animT=0, needDraw=true, wasCovered=false, loopT=null, awakeOn=false;
function wake(){ needDraw=true; if(loopT){ clearTimeout(loopT); loopT=null; requestAnimationFrame(loop); } }
const boardCovered=()=>$('setup').classList.contains('show')||$('techPanel').classList.contains('show')||$('overlay').classList.contains('show')||!$('handoff').hidden;
const boardDimmed=()=>!$('dipPanel').hidden||!$('armyPanel').hidden;
for(const ev of ['pointerdown','pointerup','click','keydown']) addEventListener(ev, wake, {capture:true, passive:true});
function loop(now){
  loopT=null; const t0=performance.now();
  const raw=Math.min(0.25,(now-lastT)/1000), dt=Math.min(0.05,raw); lastT=now;
  const covered=boardCovered(), title=!map&&$('setup').classList.contains('show'), dimmed=boardDimmed();
  if(wasCovered&&!covered) needDraw=true;
  wasCovered=covered;
  // anything moving? the idle animation does not count
  const occ=new Set((units||[]).filter(u=>!UNIT_TYPES[u.type].fly).map(u=>key(u.x,u.y)));
  let moving=ptrs.size>0||!!camGoal||!!glide||camDistGoal!=null||camPhiGoal!=null||dyingUnits.length>0||dissolving.length>0||
    fx.flashes.length>0||fx.pops.length>0||Math.abs((hoverRing.userData.target||0)-hoverRing.material.opacity)>0.004;
  if(!moving) for(const [,g] of unitMeshes){ const ud=g.userData; if(ud.lunge||ud.shake>0||(ud.base&&ud.target&&ud.base.distanceToSquared(ud.target)>1e-6)){ moving=true; break; } }
  if(!moving) for(const k in forestTrees) if(forestTrees[k].sq!==(occ.has(k)?0.5:1)){ moving=true; break; }
  if(map&&!covered&&!document.hidden&&(gfxProbe||gfxNoteDue)) moving=gfxCheck(now)||moving;
  let draw;
  if(covered) draw=title&&!gfxLow&&now-lastDraw>=95||needDraw&&now-lastDraw>=500;   // the title screen drifts at 10 fps; a resize or first frame still draws
  else if(moving||needDraw) draw=!gfxLow||now-lastDraw>=29;
  else if(!gfxLow&&!dimmed) draw=now-lastDraw>=29;
  else draw=now-lastDraw>=1000;
  const adt=moving||(!gfxLow&&!dimmed&&(!covered||title))?dt:0; animT+=adt*1000;
  const at=animT;   // clock for the idle animation, held while it is not being drawn
  // unit motion + idle animation
  for(const [id,g] of unitMeshes){
    const ud=g.userData;
    if(!ud.base) ud.base=g.position.clone();
    if(ud.target) ud.base.lerp(ud.target, Math.min(1, dt*(RM?30:9)));
    g.position.copy(ud.base);
    if(ud.lunge){
      ud.lunge.t+=dt; const k=ud.lunge.t/0.3;
      if(k>=1) ud.lunge=null;
      else { const s=Math.sin(Math.PI*k)*ud.lunge.amp; g.position.x+=ud.lunge.x*s; g.position.z+=ud.lunge.z*s; }
    }
    if(ud.shake>0){ ud.shake-=dt; g.position.x+=Math.sin(ud.shake*75)*0.04*(ud.shake/0.38); }
    if(ud.rotor){
      ud.rotor.rotation.y+=adt*16;
      ud.tailRotor.rotation.x+=adt*22;
      if(!RM) g.position.y+=Math.sin(at*0.003+id)*0.04; // hover bob
    }
    if(g.userData.radar) g.userData.radar.rotation.y+=adt*2.4;
  }
  for(let i=dyingUnits.length-1;i>=0;i--){
    const d=dyingUnits[i]; d.t+=dt;
    if(d.t<0) continue;
    const k=d.t/0.7;
    if(k>=1){ unitGroup.remove(d.g); freeUnitMesh(d.g); dyingUnits.splice(i,1); continue; }
    d.g.position.y-=dt*0.35; d.g.scale.setScalar(1-0.6*k);
    for(const mm of d.g.userData.mats){ mm.transparent=true; mm.opacity=1-k; }
  }
  // pines shrink back while a unit stands among them, so it is never hidden
  for(const k in forestTrees){
    const t=forestTrees[k], want=occ.has(k)?0.5:1;
    if(t.sq===want) continue;
    t.sq+=(want-t.sq)*Math.min(1,dt*8); if(Math.abs(want-t.sq)<0.002) t.sq=want;
    if(t.on) writeTile(t);
  }
  if(!gfxLow&&draw) waveOcean(now);
  if(title&&!gfxLow&&!RM){ cam.theta+=raw*0.04; applyCam(); }   // the title screen drifts slowly over the sea
  if(surf) surf.material.opacity=0.42+Math.sin(at*0.0016)*0.18;
  // labels keep a fixed size on screen; unit labels hide in the whole-map view where they would crowd together
  {
    const show=cam.dist<=24, changed=labelScale();
    if(changed||show!==labelShow){
      labelShow=show;
      for(const [,g] of unitMeshes){ const l=g.userData.label; if(l){ l.scale.set(LBL.ux,LBL.uy,1); l.visible=show; } }
      for(const k in cityDecor) cityDecor[k].sprite.scale.set(LBL.cx,LBL.cy,1);
    }
  }
  fx.step(dt);
  NET.timerTick();
  if(camDistGoal!=null){
    cam.dist+=(camDistGoal-cam.dist)*(RM?1:Math.min(1,dt*5)); applyCam();
    if(Math.abs(cam.dist-camDistGoal)<0.05) camDistGoal=null;
  }
  if(camPhiGoal!=null){
    cam.phi+=(camPhiGoal-cam.phi)*(RM?1:Math.min(1,dt*5)); applyCam();
    if(Math.abs(cam.phi-camPhiGoal)<0.004) camPhiGoal=null;
  }
  if(glide){
    cam.target.x+=glide.x*dt; cam.target.z+=glide.z*dt;
    const f=Math.exp(-dt*5.5); glide.x*=f; glide.z*=f;
    if(clampTarget()||camGoal||Math.hypot(glide.x,glide.z)<0.25) glide=null;
    applyCam();
  }
  if(camGoal){
    cam.target.lerp(camGoal, RM?1:Math.min(1, dt*5));
    applyCam();
    if(cam.target.distanceTo(camGoal)<0.06) camGoal=null;
  }
  // Project the coach marker with the same camera the board uses this frame.
  coachTick();
  for(const p of pumpjacks) p.rotation.z=Math.sin(at*0.0024)*0.22;
  streakMat.opacity=0.14+Math.sin(at*0.0011)*0.07;
  waterU.uTime.value=at*0.001; foamMat.opacity=0.55+Math.sin(at*0.0019)*0.15; flagU.uTime.value=at*0.001;
  if(draw) stepWeather(now);
  // selection / attack rings breathe
  for(const c of hlGroup.children){
    if(c.userData.pulse){
      const s=RM?1:1+Math.sin(at*0.0045*c.userData.pulse)*0.06;
      c.scale.set(s,s,s);
    }
  }
  // hover ring fades in/out smoothly
  { const ht=hoverRing.userData.target||0, ho=hoverRing.material.opacity+(ht-hoverRing.material.opacity)*Math.min(1,dt*14);
    hoverRing.material.opacity=Math.abs(ht-ho)<0.004?ht:ho; hoverRing.visible=hoverRing.material.opacity>0.02; }
  fogU.uTime.value=at*0.0009-(ORIGIN_X*0.7+ORIGIN_Z*1.3)*0.25;   // same phase per tile as x*0.7+y*1.3
  // revealed clouds puff away
  for(let i=dissolving.length-1;i>=0;i--){
    const f=dissolving[i];
    f.userData.t=(f.userData.t||0)+dt;
    const kk=1-f.userData.t/0.55;
    if(kk<=0){ fogGroup.remove(f); freeTree(f,false); dissolving.splice(i,1); }
    else { f.scale.setScalar(kk); f.position.y=f.userData.baseY+(1-kk)*0.5; }
  }
  // low clouds drift past the battlefield
  for(const c of decoClouds){
    c.position.x+=c.userData.v*(title?raw:adt);
    const lim=W/2+8;
    if(c.position.x>lim) c.position.x=-lim;
    c.position.y+=Math.sin(at*0.0008+c.userData.bobP)*0.06*adt;
  }
  if(draw){ renderer.render(scene,camera); lastDraw=now; needDraw=false; if(gfxProbe&&gfxProbe.prev) gfxProbe.ws.push(performance.now()-t0); }
  const wa=wantAwake(); if(wa!==awakeOn){ awakeOn=wa; keepAwake(wa); }
  // the next tick: every frame while drawing often, otherwise a few times a second (wake() cuts the wait short)
  if(moving||(!covered&&(needDraw||(!gfxLow&&!dimmed)))) requestAnimationFrame(loop);
  else loopT=setTimeout(()=>{ loopT=null; requestAnimationFrame(loop); }, title&&!gfxLow?100:250);
}

/* Picking */
const ray=new THREE.Raycaster(), ndc=new THREE.Vector2();
let cardGuard=0;   // card buttons ignore clicks for a moment after a board tap
/* What is under a screen point. A unit's body counts as that unit even where it is drawn over the tile behind it
   because the camera looks down at an angle and a tall unit covers part of the next tile up. */
const pickBox=new THREE.Box3(), pickV=new THREE.Vector3();
function pickXY(cx,cy){
  const r=cvs.getBoundingClientRect();
  ndc.x=((cx-r.left)/r.width)*2-1;
  ndc.y=-((cy-r.top)/r.height)*2+1;
  ray.setFromCamera(ndc,camera);
  const th=ray.intersectObjects(pickTiles)[0], tile=th?th.object.userData:null;
  // of the bodies the tap passes through, take the one whose middle is closest to it
  let body=null, bd=Infinity;
  if(map) for(const u of units){
    if(u.owner!==MYSIDE&&!visXY(u.x,u.y)) continue;
    const bx=wx(u.x), by=unitBaseY(u), bz=wz(u.y), h=(UNIT_TOP[u.type]||0.5)*0.92;
    pickBox.min.set(bx-0.2,by,bz-0.2); pickBox.max.set(bx+0.2,by+h,bz+0.2);
    if(!ray.ray.intersectBox(pickBox,pickV)) continue;
    const d=ray.ray.distanceSqToPoint(pickV.set(bx,by+h/2,bz));
    if(d<bd){ bd=d; body=u; }
  }
  if(!body||(tile&&tile.x===body.x&&tile.y===body.y)) return tile;
  // with one of your units selected, prefer an enemy it can hit, then a tile it can act on,
  // even if another body is drawn across that tile
  const su=sel&&sel.kind==='unit'&&side===MYSIDE&&!gameOver?units.find(q=>q.id===sel.id&&q.owner===MYSIDE):null;
  if(su){
    const targets=attackTargets(su);
    if(targets.includes(body)) return {x:body.x, y:body.y};
    const tu=tile?unitAt(tile.x,tile.y):null;
    if(tile&&(tu?targets.includes(tu):reachable(su).has(key(tile.x,tile.y)))) return tile;
  }
  return {x:body.x, y:body.y};
}
function handleClick(e){
  cardGuard=performance.now()+400;
  const watching=gameOver||(map&&!alive[MYSIDE]);
  if(side!==MYSIDE&&!watching) return;
  const hit=pickXY(e.clientX,e.clientY);
  if(!hit) { sel=null; refresh(); return; }
  const {x,y}=hit;
  if(fitSaved) toggleFit({x,y});   // in the whole-map view a tap zooms in on that spot, then acts as usual
  if(watching){   // look, don't touch
    const u=explored[y][x]?unitAt(x,y):null, c=explored[y][x]?tileAt(x,y).city:null;
    sel=u?{kind:'unit',id:u.id}:c?{kind:'city',x,y}:null;
    sfx.select(); refresh(); return;
  }
  onTileClick(x,y);
}
/* right-click makes the selected unit move to or fire at the tile straight away, with no confirm tap */
function tileFromEvent(e){ return pickXY(e.clientX,e.clientY); }
function quickOrder(x,y){
  const su=sel&&sel.kind==='unit'?byId(sel.id):null;
  if(!su||su.owner!==MYSIDE||!explored[y][x]){ sel=null; refresh(); return; }
  const u=unitAt(x,y);
  pendingAtk=null;
  if(u&&u.owner!==MYSIDE&&attackTargets(su).includes(u)){ act({t:'atk',uid:su.id,tid:u.id}); sel=null; refresh(); return; }
  if(!u&&reachable(su).has(key(x,y))){ act({t:'move',uid:su.id,x,y}); sel=su.attacked?null:{kind:'unit',id:su.id}; refresh(); return; }
  sfx.denied();
}
cvs.addEventListener('contextmenu',e=>{
  e.preventDefault();
  if(COARSE) return;   // a long press on touch screens must not skip the confirm tap
  if(side!==MYSIDE||gameOver||$('setup').classList.contains('show')) return;
  const h=tileFromEvent(e);
  if(h) quickOrder(h.x,h.y);
});
function onTileClick(x,y){
  if($('setup').classList.contains('show')) return;
  if(!explored[y][x]){ sel=null; refresh(); return; }
  let u=unitAt(x,y);
  if(u&&u.owner!==MYSIDE&&!visXY(x,y)) u=null;   // nothing to tap on where you can't see
  const pa=pendingAtk; pendingAtk=null;
  if(sel&&sel.kind==='unit'){
    const su=units.find(q=>q.id===sel.id);
    if(su&&su.owner===MYSIDE){
      if(u&&u.owner!==MYSIDE&&attackTargets(su).includes(u)){
        if(COARSE && !(pa&&pa.uid===su.id&&pa.tid===u.id)){
          // first tap shows the forecast and arms the attack
          pendingAtk={uid:su.id,tid:u.id};
          const f=forecast(su,u);
          refresh();
          $('forecast').innerHTML=
            fcText(f,u)+'<br><b style="color:var(--red)">Tap Attack or the enemy again to strike</b>';
          sfx.select();
          return;
        }
        act({t:'atk',uid:su.id,tid:u.id}); sel=null; refresh(); return;
      }
      if(u&&u.owner===MYSIDE&&boardable(su).includes(u)){
        act({t:'board',uid:su.id,tid:u.id}); sel=null; refresh(); return;
      }
      if(!u&&su.cargo&&unloadSpots(su).some(p=>p.x===x&&p.y===y)){
        act({t:'unload',uid:su.id,x,y}); sel={kind:'unit',id:su.id}; refresh(); return;
      }
      if(!u&&reachable(su).has(key(x,y))){
        act({t:'move',uid:su.id,x,y});
        sel=su.attacked?null:{kind:'unit',id:su.id};
        refresh(); return;
      }
    }
  }
  if(u&&sel&&sel.kind==='unit'&&sel.id===u.id){
    sel=tileAt(x,y).city?{kind:'city',x,y}:null; sfx.select(); refresh(); return;
  }
  if(u){ sel={kind:'unit',id:u.id}; sfx.select(); refresh(); return; }
  const c=tileAt(x,y).city;
  if(c&&!u&&(c.owner===MYSIDE||visXY(x,y))){ sel={kind:'city',x,y}; sfx.select(); refresh(); return; }
  if(tileAt(x,y).ruin){ sel={kind:'drop',x,y}; sfx.select(); refresh(); return; }
  if(mx.ad&&mx.ad.x===x&&mx.ad.y===y){ sel={kind:'inbound',x,y}; sfx.select(); refresh(); return; }
  if(tileAt(x,y).resource){ sel={kind:'res',x,y}; sfx.select(); refresh(); return; }
  if(tileAt(x,y).b||(terrGrid()[y][x]===MYSIDE&&!gameOver)){ sel={kind:'tile',x,y}; sfx.select(); refresh(); return; }
  sel=null; refresh();
}

