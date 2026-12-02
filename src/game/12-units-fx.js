/* HP and label sprite */
const UNIT_LABEL={PTB:'PATROL', LND:'LANDER', DST:'DESTROYER', BTL:'BATTLESHIP', INF:'INF', SNP:'SNIPER', TNK:'TANK', ART:'ARTY', AA:'FLAK', HEL:'HELI',
  AMB:'MEDIC', SHK:'SHOCK', MRT:'MORTAR', DRN:'DRONE', GRD:'GUARD', STK:'STALKER', HOV:'HOVER'};
/* labels keep the same size on screen at any zoom (a little smaller when zoomed far out) */
const LBL={ux:0.1,uy:0.05,cx:0.12,cy:0.048,k:0,tz:1};
function labelScale(){
  const z=Math.min(1.12,Math.max(0.72,11/cam.dist))*LBL.tz;
  const k=2/(camera.projectionMatrix.elements[5]*Math.max(320,innerHeight))*z;   // world scale per CSS pixel for size-fixed sprites
  if(Math.abs(k-LBL.k)<LBL.k*0.005) return false;
  LBL.k=k; LBL.ux=66*k; LBL.uy=33*k; LBL.cx=82*k; LBL.cy=33*k;
  return true;
}
function makeLabel(){
  const c=document.createElement('canvas'); c.width=128; c.height=64;
  const tex=new THREE.CanvasTexture(c);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex, depthTest:false, sizeAttenuation:false}));
  sp.center.set(0.5,0.12);   // grows upward from the unit's head
  sp.scale.set(LBL.ux,LBL.uy,1);
  sp.userData={c,tex,last:''};
  return sp;
}
function drawLabel(sp,u){
  const t=UNIT_TYPES[u.type];
  const own=u.owner===MYSIDE;
  const state=u.type+'|'+(u.cargo?u.cargo.type:'')+'|'+u.hp+'|'+u.maxHp+'|'+u.owner+'|'+(own?1:0)+'|'+(u.owner===side&&u.attacked?1:0)+'|'+(u.vet?2:canPromote(u)?1:0);
  if(sp.userData.last===state) return;
  sp.userData.last=state;
  const ctx=sp.userData.c.getContext('2d');
  ctx.clearRect(0,0,128,64);
  const done=(u.owner===side&&u.attacked);
  const col=meta(u.owner).css;
  ctx.globalAlpha=done?0.45:1;
  ctx.font='700 26px Saira Condensed, sans-serif';
  ctx.textAlign='center';
  ctx.fillStyle='rgba(0,0,0,.55)';
  ctx.fillRect(8,2,112,30);
  if(own){ ctx.strokeStyle='rgba(244,240,227,.85)'; ctx.lineWidth=2; ctx.strokeRect(9,3,110,28); }   // your own units get a light outline
  drawGlyph(ctx, u.owner, 22, 17, 24);
  ctx.fillStyle=col;
  const nm=u.cargo?'LANDER+'+(UNIT_LABEL[u.cargo.type]||u.cargo.type):UNIT_LABEL[u.type]||t.key;
  let fs=27; while(fs>16){ ctx.font='700 '+fs+'px Saira Condensed, sans-serif'; if(ctx.measureText(nm).width<=76) break; fs-=2; }
  const nw=ctx.measureText(nm).width;
  if(nw>80){ ctx.save(); ctx.translate(76,0); ctx.scale(80/nw,1); ctx.fillText(nm,0,26); ctx.restore(); }   // squeeze long cargo names clear of the glyph
  else ctx.fillText(nm,76,26);
  // hp bar, then the veteran star or promotion dot after the number
  const r=Math.max(0,u.hp/u.maxHp), hp=String(Math.max(0,u.hp));
  ctx.fillStyle='rgba(0,0,0,.6)'; ctx.fillRect(10,38,66,9);
  ctx.fillStyle=r<0.34?'#e8625a':r<0.67?'#f0b35c':'#7ed87e';
  ctx.fillRect(11,39,64*r,7);
  ctx.font='800 17px Nunito, system-ui, sans-serif'; ctx.textAlign='left';
  ctx.lineWidth=4; ctx.strokeStyle='rgba(0,0,0,.75)'; ctx.strokeText(hp,80,48);
  ctx.fillStyle='#f1f5f1'; ctx.fillText(hp,80,48);
  const ax=80+ctx.measureText(hp).width+11;
  if(u.vet){ ctx.font='700 18px Saira Condensed, sans-serif'; ctx.textAlign='center'; ctx.lineWidth=3; ctx.strokeText('\u2605',ax,48); ctx.fillStyle='#f0b35c'; ctx.fillText('\u2605',ax,48); }
  else if(canPromote(u)){ ctx.fillStyle='#f0b35c'; ctx.beginPath(); ctx.arc(ax-2,42,5,0,7); ctx.fill(); }
  ctx.globalAlpha=1;
  sp.userData.tex.needsUpdate=true;
}

/* Unit mesh sync */
function unitBaseY(u){ return UNIT_TYPES[u.type].fly ? TOP+0.55 : (UNIT_TYPES[u.type].hover||UNIT_TYPES[u.type].naval)&&inb(u.x,u.y)&&tileAt(u.x,u.y).terrain==='water' ? TOP-0.12 : TOP; }
const dyingUnits=[], deathDelay={};
function freeLabel(g){ const l=g.userData.label; if(l){ l.material.map.dispose(); l.material.dispose(); g.remove(l); g.userData.label=null; } }
function freeUnitMesh(g){ freeLabel(g); freeTree(g,false); for(const m of g.userData.mats||[]) m.dispose(); }
let labelF=1, labelShow=true;
let fullResync=false;   // set while a whole game is rebuilt (new game, load, undo) to skip death animations
/* your own units wear the finish picked in Profile (on your screen only) */
function unitTrim(o){ const f=FINISHES[cosmetics().finish]; return (o===MYSIDE&&!hotOn()&&f&&f.c!=null)?f.c:meta(o).trim; }
function finishMat(o, fk){
  const f=FINISHES[fk||cosmetics().finish];
  if((fk||(o===MYSIDE&&!hotOn()))&&f&&f.c!=null) return new THREE.MeshPhongMaterial({color:f.c, specular:f.sp, shininess:f.sh, emissive:f.em||0});
  return new THREE.MeshLambertMaterial({color:meta(o).trim});
}
function refreshUnitFinish(){
  for(const g of unitMeshes.values()){
    if(!g.userData.mats||!g.userData.owner) continue;
    const old=g.userData.mats[1], nm=finishMat(g.userData.owner);
    g.traverse(m=>{ if(m.isMesh&&m.material===old) m.material=nm; });
    old.dispose(); g.userData.mats[1]=nm;
  }
}
function syncUnits(){
  const live=new Set();
  for(const u of units){
    live.add(u.id);
    let g=unitMeshes.get(u.id);
    if(!g){
      const fm={body:new THREE.MeshLambertMaterial({color:meta(u.owner).body}),
                trim:finishMat(u.owner)};
      g=(BUILDERS[u.type]||BUILDERS.INF)(fm);
      g.userData.mats=[fm.body,fm.trim]; g.userData.owner=u.owner;
      g.rotation.y=(u.owner===MYSIDE)?Math.PI:0; // face the enemy side
      const lbl=makeLabel(); lbl.position.y=(UNIT_TYPES[u.type].fly?0.95:Math.max(0.72,(UNIT_TOP[u.type]||0)+0.12));
      lbl.visible=labelShow;
      g.add(lbl); g.userData.label=lbl;
      g.position.set(wx(u.x), unitBaseY(u), wz(u.y));
      unitGroup.add(g);
      unitMeshes.set(u.id,g);
    }
    g.userData.target=new THREE.Vector3(wx(u.x), unitBaseY(u), wz(u.y));
    g.visible = (u.owner===MYSIDE) || visXY(u.x,u.y);
    // dim your own spent units so ready troops stand out at a glance
    const spent = u.owner===MYSIDE && side===MYSIDE && !gameOver &&
      (u.attacked || (UNIT_TYPES[u.type].siege && u.moved && attackTargets(u).length===0));
    if(g.userData.spent!==spent){
      g.userData.spent=spent;
      for(const mm of g.userData.mats){ mm.userData.base=mm.userData.base||mm.color.clone(); mm.color.copy(mm.userData.base).multiplyScalar(spent?0.45:1); }
    }
    drawLabel(g.userData.label,u);
  }
  for(const [id,g] of unitMeshes){
    if(!live.has(id)){
      freeLabel(g);
      unitMeshes.delete(id);
      const aboard=units.some(c=>c.cargo&&c.cargo.id===id);   // boarded a landing craft, so it just disappears
      if(g.visible&&!fullResync&&!aboard) dyingUnits.push({g,t:-(deathDelay[id]||0)}); else { unitGroup.remove(g); freeUnitMesh(g); }   // a destroyed unit sinks and fades
      delete deathDelay[id];
    }
  }
}

/* Highlights */
const hlGeoPlane=new THREE.PlaneGeometry(0.92,0.92);
const hlGeoRing=new THREE.RingGeometry(0.3,0.45,24);
const hlMatMove=new THREE.MeshBasicMaterial({color:0x9edcff, transparent:true, opacity:0.6, side:THREE.DoubleSide});
const hlMatAtk=new THREE.MeshBasicMaterial({color:0xe8625a, transparent:true, opacity:0.85, side:THREE.DoubleSide});
const hlMatSel=new THREE.MeshBasicMaterial({color:0xf0b35c, transparent:true, opacity:0.9, side:THREE.DoubleSide});
const hlMatCap=new THREE.MeshBasicMaterial({color:0xf0b35c, transparent:true, opacity:0.4, side:THREE.DoubleSide});
const hlMatTerr=new THREE.MeshBasicMaterial({color:0xf0b35c, transparent:true, opacity:0.14, side:THREE.DoubleSide});
const hlMatDanger=new THREE.MeshBasicMaterial({color:0xe8625a, transparent:true, opacity:0.16, side:THREE.DoubleSide});
let dangerOn=false;
const hlMatAllDanger=new THREE.MeshBasicMaterial({color:0xff4a3d, transparent:true, opacity:0.3, side:THREE.DoubleSide});
const hlMatDrop=new THREE.MeshBasicMaterial({color:0xf0b35c, transparent:true, opacity:0.32, side:THREE.DoubleSide});
function dangerTiles(){
  const out=new Set();
  for(const e of units){
    if(!hostile(e.owner,MYSIDE)||!visXY(e.x,e.y)) continue;
    const rg=uRange({...e,walked:false}), spots=[{x:e.x,y:e.y}];
    if(!(UNIT_TYPES[e.type].siege&&!hasTech(e.owner,'SPG'))) for(const p of reachable({...e,moved:false,attacked:false}).values()) spots.push(p);
    for(const p of spots) for(let dy=-rg;dy<=rg;dy++)for(let dx=-rg;dx<=rg;dx++){
      const x=p.x+dx, y=p.y+dy;
      if(inb(x,y)&&explored[y][x]) out.add(key(x,y));
    }
  }
  return out;
}
function toggleDanger(){
  dangerOn=!dangerOn;
  $('dangerBtn').classList.toggle('on',dangerOn);
  sfx.select();
  if(dangerOn&&!units.some(e=>hostile(e.owner,MYSIDE)&&visXY(e.x,e.y))) toast('Danger zones on: no enemy in sight right now.','var(--red)');
  refresh();
}
function syncHighlights(){
  hlGroup.clear();
  if(mx.ad&&map&&!gameOver){   // where the next airdrop lands
    const m=new THREE.Mesh(hlGeoPlane,hlMatDrop), r=new THREE.Mesh(hlGeoRing,hlMatSel);
    m.rotation.x=r.rotation.x=-Math.PI/2;
    m.position.set(wx(mx.ad.x),TOP+0.014,wz(mx.ad.y)); r.position.set(wx(mx.ad.x),TOP+0.026,wz(mx.ad.y));
    r.userData.pulse=1.2;
    hlGroup.add(m,r);
  }
  if(dangerOn&&map&&!gameOver){
    for(const k of dangerTiles()){
      const [x,y]=k.split(',').map(Number), tt=tileAt(x,y);
      const m=new THREE.Mesh(hlGeoPlane,hlMatAllDanger);
      m.rotation.x=-Math.PI/2; m.position.set(wx(x),(tt.terrain==='water'?TOP-0.14:TOP)+0.016,wz(y));
      hlGroup.add(m);
    }
  }
  if(!(sel&&sel.kind==='unit')){
    if(sel&&sel.kind==='city'){
      const m=new THREE.Mesh(hlGeoRing,hlMatSel);
      m.rotation.x=-Math.PI/2; m.position.set(wx(sel.x),TOP+0.02,wz(sel.y));
      m.userData.pulse=1;
      hlGroup.add(m);
      // territory glow
      const br=tileAt(sel.x,sel.y).city.border||1;
      for(let dy=-br;dy<=br;dy++)for(let dx=-br;dx<=br;dx++){
        const nx=sel.x+dx, ny=sel.y+dy;
        if(!inb(nx,ny)||(!dx&&!dy)) continue;
        const t=tileAt(nx,ny);
        const yy=(t.terrain==='water'?TOP-0.14:TOP)+0.015;
        const tp=new THREE.Mesh(hlGeoPlane,hlMatTerr);
        tp.rotation.x=-Math.PI/2; tp.position.set(wx(nx),yy,wz(ny));
        hlGroup.add(tp);
        if(t.resource){
          const rr=new THREE.Mesh(hlGeoRing,hlMatSel);
          rr.rotation.x=-Math.PI/2; rr.position.set(wx(nx),yy+0.015,wz(ny));
          hlGroup.add(rr);
        }
      }
    }
    if(sel&&(sel.kind==='res'||sel.kind==='tile')){
      const m=new THREE.Mesh(hlGeoRing,hlMatSel);
      const t=tileAt(sel.x,sel.y);
      const yy=(t.terrain==='water'?TOP-0.14:TOP)+0.03;
      m.rotation.x=-Math.PI/2; m.position.set(wx(sel.x),yy,wz(sel.y));
      hlGroup.add(m);
    }
    return;
  }
  const u=units.find(q=>q.id===sel.id);
  if(!u) return;
  if(u.owner!==MYSIDE){
    // rival unit selected, so show a red ring and where it could move next turn
    const er=new THREE.Mesh(hlGeoRing,hlMatAtk);
    er.rotation.x=-Math.PI/2; er.position.set(wx(u.x),TOP+0.02,wz(u.y));
    er.userData.pulse=1;
    hlGroup.add(er);
    for(const p of reachable({...u, moved:false, attacked:false}).values()){
      const tt=tileAt(p.x,p.y);
      const yy=(tt.terrain==='water'?TOP-0.14:TOP)+0.02;
      const m=new THREE.Mesh(hlGeoPlane,hlMatDanger);
      m.rotation.x=-Math.PI/2; m.position.set(wx(p.x),yy,wz(p.y));
      hlGroup.add(m);
    }
    return;
  }
  const selR=new THREE.Mesh(hlGeoRing,hlMatSel);
  selR.rotation.x=-Math.PI/2; selR.position.set(wx(u.x),TOP+0.02,wz(u.y));
  selR.userData.pulse=1;
  hlGroup.add(selR);
  for(const p of reachable(u).values()){
    const tt=tileAt(p.x,p.y);
    const yy=(tt.terrain==='water'?TOP-0.14:TOP)+0.02;
    const capturable=tt.city&&tt.city.owner!==MYSIDE&&(!tt.city.owner||hostile(tt.city.owner,MYSIDE));
    const m=new THREE.Mesh(hlGeoPlane, capturable?hlMatCap:hlMatMove);
    m.rotation.x=-Math.PI/2; m.position.set(wx(p.x),yy,wz(p.y));
    hlGroup.add(m);
    if(capturable){
      const r=new THREE.Mesh(hlGeoRing,hlMatSel);
      r.rotation.x=-Math.PI/2; r.position.set(wx(p.x),yy+0.012,wz(p.y));
      r.userData.pulse=1.4;
      hlGroup.add(r);
    }
  }
  for(const c of boardable(u)){   // landing craft it can board
    const m=new THREE.Mesh(hlGeoRing,hlMatCap);
    m.rotation.x=-Math.PI/2; m.position.set(wx(c.x),TOP-0.1,wz(c.y)); m.userData.pulse=1.4;
    hlGroup.add(m);
  }
  for(const p of unloadSpots(u)){   // shore tiles its passenger can land on
    const m=new THREE.Mesh(hlGeoPlane,hlMatCap);
    m.rotation.x=-Math.PI/2; m.position.set(wx(p.x),TOP+0.02,wz(p.y));
    hlGroup.add(m);
  }
  for(const e of attackTargets(u)){
    const m=new THREE.Mesh(hlGeoRing,hlMatAtk);
    m.rotation.x=-Math.PI/2; m.position.set(wx(e.x),TOP+0.03,wz(e.y));
    m.userData.pulse=1.8;
    hlGroup.add(m);
  }
}

/* Combat effects */
/* the weapon each unit fires; strike() reads this to pick its animation */
const GUNS={
  rifle: {n:3, gap:0.08, w:0.024, len:0.42, col:0xffe9a0, speed:12, step:true, flash:0.07},
  smg:   {n:5, gap:0.055, w:0.022, len:0.38, col:0xffe9a0, speed:12, step:true, flash:0.065},
  mg:    {n:5, gap:0.06, w:0.026, len:0.42, col:0xffd77a, speed:13, flash:0.075},
  chain: {n:7, gap:0.045, w:0.026, len:0.45, col:0xffc860, speed:14, flash:0.08},
  flak:  {n:4, gap:0.09, w:0.03, len:0.4, col:0xffb03a, speed:11, puff:true, flash:0.09},
  sniper:{n:1, w:0.02, col:0xffffff, speed:22, len:0.7, trail:true, flash:0.07},
  cannon:{n:1, w:0.065, col:0xffc860, speed:9, len:0.34, big:true, recoil:0.16, flash:0.15, smoke:true},
  heavy: {n:2, gap:0.16, w:0.07, col:0xffb850, speed:8.5, len:0.36, big:true, recoil:0.13, flash:0.17, smoke:true},
  mortar:{arc:0.75, dur:0.26, size:0.06, flash:0.1},
  shell: {arc:0.95, dur:0.32, size:0.075, flash:0.13},
  blade: {melee:true},
};
const GUN_OF={INF:'rifle', AMB:'rifle', STK:'rifle', GRD:'rifle', SHK:'smg', HOV:'mg', DRN:'mg', PTB:'mg', HEL:'chain', AA:'flak',
  SNP:'sniper', TNK:'cannon', DST:'cannon', BTL:'heavy', MRT:'mortar', ART:'shell'};
const gunOf=(type,kind)=>GUNS[GUN_OF[type]]||GUNS[kind==='shell'?'shell':kind==='melee'?'blade':'rifle'];
/* how long a unit's round takes to reach a target dist tiles away, so the hit lands when it arrives (ms) */
function travelMs(type,dist){ const w=gunOf(type,'shot'); return w.arc?w.dur*1000:w.melee?0:Math.round(1000*Math.max(0.05,dist/(w.speed||14))+(w.n>1?(w.n-1)*w.gap*500:0)); }
const FXG={};   // shared shapes for effects, scaled per use and never freed
function fxGeo(){
  for(const [k,g] of [['cyl',new THREE.CylinderGeometry(1,1,1,5)],['sph',new THREE.SphereGeometry(1,8,6)],['box',new THREE.BoxGeometry(1,1,1)]]){ g.userData.keep=true; FXG[k]=g; }
}
fxGeo();
const glowMat=(color,opacity)=>new THREE.MeshBasicMaterial({color, transparent:true, opacity, blending:THREE.AdditiveBlending, depthWrite:false});
const fx={
  flashes:[],
  pops:[],
  flash(x,y,color){
    wake();
    if(!visXY(x,y)) return;
    const m=new THREE.Mesh(new THREE.SphereGeometry(0.18,8,8),
      new THREE.MeshBasicMaterial({color, transparent:true, opacity:0.95}));
    m.position.set(wx(x),TOP+0.35,wz(y));
    fxGroup.add(m);
    this.flashes.push({m,t:0,boom:false});
  },
  boom(x,y){
    wake();
    if(!visXY(x,y)) return;
    this.smoke(x,y);
    const m=new THREE.Mesh(new THREE.SphereGeometry(0.12,8,8),
      new THREE.MeshBasicMaterial({color:0xffc24d, transparent:true, opacity:1}));
    m.position.set(wx(x),TOP+0.3,wz(y));
    fxGroup.add(m);
    this.flashes.push({m,t:0,boom:true});
  },
  popup(x,y,text,color){
    wake();
    if(!visXY(x,y)) return;
    const c=document.createElement('canvas'); c.width=256; c.height=64;
    const ctx=c.getContext('2d');
    const word=/[A-Za-z]{3,}/.test(text);
    ctx.font=(word?'700 28px':'800 38px')+' Saira Condensed, sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    if(word){   // labels like CAPTURED or LEVEL 2 sit on a dark pill with a coloured edge
      const w=Math.min(248, ctx.measureText(text).width+34), x0=128-w/2;
      ctx.fillStyle='rgba(12,18,14,.88)'; ctx.strokeStyle=color; ctx.lineWidth=3;
      ctx.beginPath(); ctx.roundRect?ctx.roundRect(x0,12,w,40,20):ctx.rect(x0,12,w,40); ctx.fill(); ctx.stroke();
      ctx.fillStyle=color; ctx.fillText(text,128,33);
    } else {
      ctx.lineWidth=8; ctx.strokeStyle='rgba(10,14,12,.92)'; ctx.lineJoin='round';
      ctx.strokeText(text,128,33); ctx.fillStyle=color; ctx.fillText(text,128,33);
    }
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c), depthTest:false, transparent:true, sizeAttenuation:false}));
    labelScale(); sp.scale.set(150*LBL.k,38*LBL.k,1);   // same size on screen at any zoom, like the labels
    sp.position.set(wx(x),TOP+1.12,wz(y));
    fxGroup.add(sp);
    this.pops.push({sp,t:0});
  },
  // animate one attack with the attacker's own weapon: rifles fire short bursts, Snipers one bright round,
  // Tanks and warships a heavy cannon bolt, Artillery and Mortars an arcing shell. Rounds fly, hits throw sparks.
  strike(ax,ay,tx,ty,aid,tid,kind,type){
    wake();
    if(!visXY(ax,ay)&&!visXY(tx,ty)) return;
    const ga=unitMeshes.get(aid), gt=unitMeshes.get(tid);
    const w=gunOf(type,kind);
    const dx=wx(tx)-wx(ax), dz=wz(ty)-wz(ay), L=Math.hypot(dx,dz)||1, ux=dx/L, uz=dz/L;
    const amp=w.melee?0.3:w.step?0.12:-(w.recoil||0.06);
    if(ga&&!RM) ga.userData.lunge={x:ux, z:uz, t:0, amp};
    if(gt&&!RM) gt.userData.shake=w.big?0.5:0.38;
    const ya=(ga?ga.userData.target||ga.position:{y:TOP}).y+Math.min(0.32,(UNIT_TOP[type]||0.45)*0.6);
    const yb=(gt?gt.userData.target||gt.position:{y:TOP}).y+0.24;
    const a=new THREE.Vector3(wx(ax)+ux*0.2,ya,wz(ay)+uz*0.2), b=new THREE.Vector3(wx(tx),yb,wz(ty));
    if(w.melee){ if(!RM) this.ring(tx,ty,0xd8c49a,0.35); return; }   // a melee blow shakes the ground
    if(w.arc){   // shell or mortar round: lobbed, with a smoke puff at the gun and a trail behind it
      const m=new THREE.Mesh(FXG.sph, new THREE.MeshBasicMaterial({color:0x2a2e2a}));
      m.scale.setScalar(w.size||0.06); m.position.copy(a); fxGroup.add(m);
      this.pops.push({sp:m,t:0,shell:true,a,b,dur:w.dur,arc:w.arc,trail:!RM&&!gfxLow,last:0});
      this.muzzle(a,0,w.flash||0.1,0xffc87a);
      if(!RM) this.puff(a,0x8a8d88,0.09,0);
      return;
    }
    const n=RM?1:w.n||1;
    for(let i=0;i<n;i++){
      const d=-i*(w.gap||0);
      const jit=n>1?0.07:0, bj=b.clone().add(new THREE.Vector3((Math.random()-0.5)*jit*2,(Math.random()-0.5)*jit,(Math.random()-0.5)*jit*2));
      this.round(a,bj,d,w,i===n-1);
      this.muzzle(a,d,w.flash||0.06,w.col);
    }
    if(w.trail){   // a Sniper's shot leaves a thin glowing line for a moment
      const len=a.distanceTo(b), m=new THREE.Mesh(FXG.cyl, glowMat(0xdff4ff,0.8));
      m.scale.set(0.011,len,0.011); m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), b.clone().sub(a).normalize());
      fxGroup.add(m); this.pops.push({sp:m,t:0,tracer:true,life:0.45,o:0.8});
    }
    if(w.smoke&&!RM) this.puff(a,0x9a9c96,0.08,0);
  },
  // one bullet or cannon round flying from a to b; it can start late (d<0) so bursts come out one by one
  round(a,b,d,w,last){
    const len=Math.min(w.len||0.28, a.distanceTo(b)*0.6);
    const m=new THREE.Mesh(FXG.cyl, glowMat(w.col,1));
    m.scale.set(w.w,len,w.w); m.visible=false;
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), b.clone().sub(a).normalize());
    fxGroup.add(m);
    this.pops.push({sp:m,t:d,bullet:true,a,b,dur:Math.max(0.05,a.distanceTo(b)/(w.speed||14)),w,last});
  },
  muzzle(p,d,size,col){
    const m=new THREE.Mesh(FXG.sph, glowMat(col||0xffd27a,1));
    m.scale.setScalar(size); m.position.copy(p); m.visible=false; fxGroup.add(m);
    this.pops.push({sp:m,t:d,muz:true,s:size});
  },
  sparks(p,col,n,big){
    if(RM) return;
    n=gfxLow?Math.ceil(n/2):n;
    for(let i=0;i<n;i++){
      const m=new THREE.Mesh(FXG.box, glowMat(i%3?col:0xffffff,1));
      const s=big?0.05:0.032; m.scale.setScalar(s); m.position.copy(p); fxGroup.add(m);
      const an=Math.random()*Math.PI*2, sp=(big?1.6:1.1)*(0.6+Math.random()*0.7);
      this.pops.push({sp:m,t:0,spark:true,v:new THREE.Vector3(Math.cos(an)*sp,0.6+Math.random()*1.4,Math.sin(an)*sp)});
    }
  },
  // a small smoke or flak puff at a point
  puff(p,col,size,d){
    const m=new THREE.Mesh(FXG.sph, new THREE.MeshLambertMaterial({color:col, transparent:true, opacity:0.7}));
    m.scale.setScalar(size); m.position.copy(p); fxGroup.add(m);
    this.pops.push({sp:m,t:d||0,puff:true,s:size});
  },
  ring(x,y,color,size){
    const m=new THREE.Mesh(new THREE.RingGeometry(0.2,0.32,24), new THREE.MeshBasicMaterial({color, transparent:true, opacity:0.8, side:THREE.DoubleSide}));
    m.rotation.x=-Math.PI/2; m.position.set(wx(x),TOP+0.04,wz(y)); m.scale.setScalar(size/0.3);
    fxGroup.add(m); this.pops.push({sp:m,t:0,shock:true});
  },
  smoke(x,y){
    wake();
    if(!visXY(x,y)) return;
    for(let i=0;i<5;i++){
      const m=new THREE.Mesh(new THREE.SphereGeometry(0.09+Math.random()*0.05,7,5), new THREE.MeshLambertMaterial({color:0x6b6f6a, transparent:true, opacity:0.75}));
      m.position.set(wx(x)+(Math.random()-0.5)*0.3, TOP+0.2+Math.random()*0.1, wz(y)+(Math.random()-0.5)*0.3);
      fxGroup.add(m); this.pops.push({sp:m,t:-i*0.05,smoke:true,v:0.35+Math.random()*0.25});
    }
  },
  faceTarget(u,tgt){
    const g=unitMeshes.get(u.id);
    if(!g) return;
    const dx=tgt.x-u.x, dz=tgt.y-u.y;
    if(dx||dz) g.rotation.y=Math.atan2(dx,dz);
  },
  shock(x,y,color){
    wake();
    if(!visXY(x,y)) return;
    const m=new THREE.Mesh(new THREE.RingGeometry(0.2,0.4,28),
      new THREE.MeshBasicMaterial({color:color||0xffc24d, transparent:true, opacity:0.85, side:THREE.DoubleSide}));
    m.rotation.x=-Math.PI/2; m.position.set(wx(x),TOP+0.05,wz(y));
    fxGroup.add(m);
    this.pops.push({sp:m,t:0,shock:true});
  },
  step(dt){
    for(let i=this.flashes.length-1;i>=0;i--){
      const f=this.flashes[i]; f.t+=dt;
      const life=f.boom?0.55:0.3;
      const k=f.t/life;
      f.m.scale.setScalar(1+(f.boom?3.4:1.6)*k);
      f.m.material.opacity=Math.max(0,1-k);
      if(f.t>life){ fxFree(f.m); this.flashes.splice(i,1); }
    }
    for(let i=this.pops.length-1;i>=0;i--){
      const p=this.pops[i]; p.t+=dt;
      if(p.tracer){
        const life=p.life||0.16, k=p.t/life; p.sp.material.opacity=Math.max(0,(p.o||0.95)*(1-k));
        if(p.t>life){ fxFree(p.sp); this.pops.splice(i,1); }
        continue;
      }
      if(p.bullet){
        if(p.t<0) continue;
        const k=p.t/p.dur; p.sp.visible=true;
        p.sp.position.lerpVectors(p.a,p.b,Math.min(1,k));
        if(k>=1){
          fxFree(p.sp); this.pops.splice(i,1);
          const w=p.w;
          if(w.puff) this.puff(p.b,0x3a3c3a,0.07,0);   // flak bursts in dark puffs
          if(p.last||w.n>1) this.sparks(p.b,w.col,w.big?7:p.last?4:2,w.big);
          if(w.big&&p.last&&!RM) this.puff(p.b,0x8b7a5e,0.1,0);   // dust kicked up by a cannon hit
        }
        continue;
      }
      if(p.muz){
        if(p.t<0) continue;
        p.sp.visible=true;
        const k=p.t/0.11; p.sp.scale.setScalar(p.s*(1+k*1.6)); p.sp.material.opacity=Math.max(0,1-k*k);
        if(k>=1){ fxFree(p.sp); this.pops.splice(i,1); }
        continue;
      }
      if(p.spark){
        const k=p.t/0.38;
        p.v.y-=dt*5.5; p.sp.position.addScaledVector(p.v,dt);
        p.sp.material.opacity=Math.max(0,1-k);
        if(k>=1){ fxFree(p.sp); this.pops.splice(i,1); }
        continue;
      }
      if(p.puff){
        if(p.t<0) continue;
        const k=p.t/0.6; p.sp.position.y+=dt*0.25; p.sp.scale.setScalar(p.s*(1+k*2.2)); p.sp.material.opacity=Math.max(0,0.7*(1-k));
        if(k>=1){ fxFree(p.sp); this.pops.splice(i,1); }
        continue;
      }
      if(p.shell){
        const k=Math.min(1,p.t/(p.dur||0.32));
        p.sp.position.lerpVectors(p.a,p.b,k); p.sp.position.y+=Math.sin(Math.PI*k)*(p.arc||0.9);
        if(p.trail&&p.t-p.last>0.035){ p.last=p.t; this.puff(p.sp.position,0xb9bbb5,0.035,0); }
        if(k>=1){ fxFree(p.sp); this.pops.splice(i,1); }
        continue;
      }
      if(p.smoke){
        if(p.t<0) continue;
        const k=p.t/1.1;
        p.sp.position.y+=p.v*dt; p.sp.scale.setScalar(1+k*1.6); p.sp.material.opacity=Math.max(0,0.75*(1-k));
        if(k>=1){ fxFree(p.sp); this.pops.splice(i,1); }
        continue;
      }
      if(p.shock){
        const life=0.5, k=p.t/life;
        const s=1+k*4.2; p.sp.scale.set(s,s,s);
        p.sp.material.opacity=Math.max(0,0.85*(1-k));
        if(p.t>life){ fxFree(p.sp); this.pops.splice(i,1); }
        continue;
      }
      const life=1.1;
      p.sp.position.y+=dt*0.55;
      p.sp.material.opacity=Math.max(0,1-(p.t/life)*(p.t/life));
      if(p.t>life){ fxFree(p.sp); this.pops.splice(i,1); }
    }
  }
};

/* The first game on a device with no graphics choice draws every frame for 4 seconds (after a second to settle).
   If the median frame takes over 22 ms, it moves to Low and says so once. A steady 30 fps with little work per frame
   is a browser frame cap (low power mode), not a slow device, so it decides nothing and tries again next launch. */
function gfxCheck(now){
  const pr=gfxProbe;
  if(pr){
    if(!pr.t0) pr.t0=now+1000;
    if(now<pr.t0) return true;
    if(pr.prev) pr.ts.push(now-pr.prev);
    pr.prev=now;
    if(now<pr.t0+4000) return true;
    const ts=pr.ts.sort((a,b)=>a-b), med=ts[ts.length>>1], ws=pr.ws.sort((a,b)=>a-b);
    gfxProbe=null;
    if(!ts.length) return false;   // no frames to judge by; try again next launch
    if(med<=22){ try{ localStorage.setItem('foothold-gfx','high'); }catch(e){} return false; }
    if(med>31&&med<35.5&&ts[Math.floor(ts.length*0.9)]<37&&(ws[ws.length>>1]||0)<12) return false;
    setGfx(true); gfxNoteDue=true;
  }
  if(gfxNoteDue){
    gfxNoteDue=false;
    try{ localStorage.removeItem('foothold-gfx-note'); }catch(e){}
    note({title:'Graphics set to Low', text:'For smoother play on this device. You can change it in the menu.', life:7000});
  }
  return false;
}
