// Resource models
const M_crop=new THREE.MeshLambertMaterial({color:0xb49a55});
const M_crop2=new THREE.MeshLambertMaterial({color:0x8c7a40});
const M_ore=new THREE.MeshLambertMaterial({color:0x848e96});
const M_oreVein=new THREE.MeshLambertMaterial({color:0xf0b35c});
function makeDrop(){
  const g=bakeModel('DROP'); g.position.y=TOP; g.rotation.y=Math.random()*Math.PI*2;
  const w=new THREE.Group(); w.add(g); w.userData.bob=true;
  return w;
}
function addDropDecor(x,y){
  if(!tileAt(x,y).ruin||dropDecor[key(x,y)]) return;
  const d=makeDrop(); tileGroups[key(x,y)].add(d); dropDecor[key(x,y)]=d;
}
function removeDropDecor(x,y){
  const k=key(x,y), d=dropDecor[k];
  if(!d) return;
  tileGroups[k].remove(d); freeTree(d,false); delete dropDecor[k];
}
/* Blender-made resource models (art/env/env.py) */
function makeCrop(){ const g=new THREE.Group(), m=bakeModel('CROP'); m.position.y=TOP; m.rotation.y=Math.random()<0.5?0:Math.PI/2; g.add(m); return g; }
function makeOre(){ const g=new THREE.Group(), m=bakeModel('ORE'); m.position.y=TOP; m.rotation.y=Math.random()*Math.PI*2; g.add(m); return g; }
function makeOil(onWater){
  const g=new THREE.Group(), m=bakeModel(onWater?'RIG':'PUMP'); m.position.y=TOP; m.rotation.y=onWater?Math.random()*Math.PI*2:(Math.random()<0.5?0:Math.PI);
  g.add(m);
  if(!onWater){ g.userData.pivot=m.userData.beam; pumpjacks.push(m.userData.beam); }
  return g;
}
/* buildings are Blender models (art/env/env.py) and sit at the front corner on forests and mountains */
const BLD_SPOT={plains:[0,0,1], forest:[0.18,0.24,1.5], mountain:[0.06,0.27,1.6], water:[0,0,1]};
let buildingDecor={};
function addBuildingDecor(x,y){
  const t=tileAt(x,y), k=key(x,y); if(!t.b||!tileGroups[k]) return;
  if(buildingDecor[k]){ tileGroups[k].remove(buildingDecor[k]); freeTree(buildingDecor[k],false); }
  const [ox,oz,sc]=BLD_SPOT[t.terrain]||BLD_SPOT.plains;
  const m=bakeModel(t.b); m.position.set(ox,t.terrain==='water'?WATER_Y:TOP,oz); m.scale.setScalar(sc); m.rotation.y=((x*3+y)%2)*Math.PI/2;
  tileGroups[k].add(m); buildingDecor[k]=m;
}
function addResourceDecor(x,y){
  const t=tileAt(x,y);
  if(!t.resource) return;
  let d;
  if(t.resource==='CROP') d=makeCrop();
  else if(t.resource==='ORE') d=makeOre();
  else d=makeOil(t.terrain==='water');
  if(t.terrain==='water') d.position.y=-0.14;
  tileGroups[key(x,y)].add(d);
  resourceDecor[key(x,y)]=d;
}
function removeResourceDecor(x,y){
  const k=key(x,y), d=resourceDecor[k];
  if(!d) return;
  if(d.userData.pivot) pumpjacks=pumpjacks.filter(p=>p!==d.userData.pivot);
  tileGroups[k].remove(d); freeTree(d,false);
  delete resourceDecor[k];
}

/* City level label */
function makeCityLabel(){
  const c=document.createElement('canvas'); c.width=160; c.height=64;
  const tex=new THREE.CanvasTexture(c);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex, depthTest:false, sizeAttenuation:false}));
  sp.scale.set(LBL.cx,LBL.cy,1);
  sp.userData={c,tex,last:''};
  return sp;
}
function drawCityLabel(sp,city){
  const need=popNeed(city);
  const state=city.level+'|'+city.pop+'|'+(city.owner||'N')+'|'+(city.capital?1:0);
  if(sp.userData.last===state) return;
  sp.userData.last=state;
  const ctx=sp.userData.c.getContext('2d');
  ctx.clearRect(0,0,160,64);
  const col=city.owner?meta(city.owner).css:'#aab6aa';
  ctx.fillStyle='rgba(0,0,0,.55)'; ctx.fillRect(10,6,140,46);
  if(city.owner) drawGlyph(ctx, city.owner, 26, 21, 22);
  ctx.font='700 24px Saira Condensed, sans-serif';
  ctx.textAlign='center'; ctx.fillStyle=col;
  ctx.fillText((city.capital?'HQ':'CITY')+' · LV'+city.level, city.owner?86:80, 28);
  // population pips toward next level
  if(city.level<MAX_LEVEL){
    const w=110/need;
    for(let i=0;i<need;i++){
      ctx.fillStyle=i<city.pop?'#f0b35c':'rgba(255,255,255,.18)';
      ctx.fillRect(25+i*w,36,w-4,8);
    }
  } else {
    ctx.font='800 15px Nunito, system-ui, sans-serif';
    ctx.fillStyle='#f0b35c'; ctx.fillText('MAX',80,46);
  }
  sp.userData.tex.needsUpdate=true;
}

/* Static board */
function buildBoard(){
  applyTheme(cosmetics().theme, false);
  for(const k in cityDecor){ const cd=cityDecor[k]; cd.sprite.material.map.dispose(); cd.sprite.material.dispose(); cd.flagMat.dispose(); cd.roof.dispose(); }
  freeTree(boardGroup,false); freeTree(fogGroup,false); freeTree(terrGroup,false); freeTree(dimGroup,false);
  boardGroup.clear(); terrGroup.clear(); terrSig=''; dimGroup.clear(); dimSig=''; scat={}; tileInst={}; pickTiles=[]; cityDecor={}; tileGroups={}; resourceDecor={}; buildingDecor={}; dropDecor={}; pumpjacks=[]; forestTrees={};
  fogGroup.clear(); fogClouds={}; dissolving=[];
  const fogTiles={};
  // layered earth strata under the board
  const base=box(W+0.6, 0.34, H+0.6, M.sand);
  base.position.y=-0.42; boardGroup.add(base);
  const sub=box(W+0.44, 0.3, H+0.44, M.dirt2);
  sub.position.y=-0.72; boardGroup.add(sub);
  // pale surf band where the sea meets the cliffs
  {
    const sh=new THREE.Shape(), ow=W/2+0.62, oh=H/2+0.62, iw=W/2+0.3, ih=H/2+0.3;
    sh.moveTo(-ow,-oh); sh.lineTo(ow,-oh); sh.lineTo(ow,oh); sh.lineTo(-ow,oh); sh.lineTo(-ow,-oh);
    const hole=new THREE.Path(); hole.moveTo(-iw,-ih); hole.lineTo(-iw,ih); hole.lineTo(iw,ih); hole.lineTo(iw,-ih); hole.lineTo(-iw,-ih);
    sh.holes.push(hole);
    const shallow=new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({color:0x46b0b6, transparent:true, opacity:0.34, depthWrite:false}));
    shallow.rotation.x=-Math.PI/2; shallow.position.y=-0.27;
    boardGroup.add(shallow);
    const fs=new THREE.Shape(), fw=W/2+0.4, fh=H/2+0.4;
    fs.moveTo(-fw,-fh); fs.lineTo(fw,-fh); fs.lineTo(fw,fh); fs.lineTo(-fw,fh); fs.lineTo(-fw,-fh);
    const fhole=new THREE.Path(); fhole.moveTo(-iw,-ih); fhole.lineTo(-iw,ih); fhole.lineTo(iw,ih); fhole.lineTo(iw,-ih); fhole.lineTo(-iw,-ih);
    fs.holes.push(fhole);
    surf=new THREE.Mesh(new THREE.ShapeGeometry(fs), new THREE.MeshBasicMaterial({color:0xeef8f8, transparent:true, opacity:0.5, depthWrite:false}));
    surf.rotation.x=-Math.PI/2; surf.position.y=-0.245;
    boardGroup.add(surf);
    const floor=box(W,0.004,H,M.seam); floor.receiveShadow=true; floor.castShadow=false; floor.position.y=0.003;
    boardGroup.add(floor);
  }

  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const t=tileAt(x,y);
    const g=new THREE.Group();
    g.position.set(wx(x),0,wz(y));
    tileGroups[key(x,y)]=g;
    const k=key(x,y);
    tileInst[k]={x, y, on:!!explored[y][x], sq:1, parts:[]};

    const isWater=t.terrain==='water';
    const h=isWater?WATER_Y-0.06:TOP;   // the water tile is the lake bed; the surface sits on top
    // beveled look with a lighter top face and darker sides
    let topMat;
    if(t.terrain==='plains') topMat=[M.plains,M.plains2,M.plains3][(x*7+y*13)%3];
    else if(t.terrain==='forest') topMat=M.forest;
    else if(t.terrain==='mountain') topMat=M.mountain;
    else topMat=M.water;
    const sideMat=Mside[t.terrain];
    const tileBox=new THREE.Mesh(tileGeo(h), [topMat,sideMat]);
    tileBox.visible=false;   // drawn as an instance; this copy stays as the pick target (the raycaster ignores visible)
    tileBox.position.y=h/2;
    tileBox.userData={x,y};
    g.add(tileBox);
    pickTiles.push(tileBox);
    scatPut(k, tileGeo(h), [topMat,sideMat], new THREE.Matrix4().makeTranslation(0,h/2,0), true);

    if(t.terrain==='plains' && !t.city){
      // grass tufts + the odd rock
      const TH=THEMES[curTheme]||{};
      const tufts=gfxLow?0:Math.round((1+((x*3+y*5)%3))*(TH.tufts??1));   // Low graphics skips grass, rocks and decor
      if(!gfxLow&&TH.decor&&!t.resource&&(x*7+y*13)%5===0) envScatter(k, TH.decor, (Math.random()<0.5?-1:1)*0.3, TOP, (Math.random()<0.5?-1:1)*0.3, Math.random()*6, 0.85+Math.random()*0.3, TH.decor!=='DRIFT');
      for(let i=0;i<tufts;i++) scatPut(k, TUFT_GEO, (i%2)?M.leaf2:M.leaf, new THREE.Matrix4().makeTranslation(-0.32+Math.random()*0.64, TOP+0.045, -0.32+Math.random()*0.64), false);
      if(!gfxLow&&(x*11+y*17)%9===0) envScatter(k,'ROCKS', -0.25+Math.random()*0.5, TOP, -0.25+Math.random()*0.5, Math.random()*6, 0.9+Math.random()*0.4, false);
    }
    if(t.terrain==='forest'){
      // 4 layered pines of varying height + a bush
      const TH=THEMES[curTheme]||{}, kinds=TH.trees||['PINE','FIR','PINE2','PINE'], nOak=TH.oaks??1;
      const oak=nOak&&(x*5+y*3)%(nOak>1?2:4)===0?Math.floor(Math.random()*4):-1;
      for(let i=0;i<4;i++){
        if(gfxLow&&(i===0||i===3)) continue;   // two trees on Low
        const tx=[-0.26,0.27,-0.05,0.18][i]+(Math.random()*0.1-0.05);
        const tz=[-0.2,-0.24,0.24,0.05][i]+(Math.random()*0.1-0.05);
        const sc=0.85+Math.random()*0.4;
        envScatter(k, i===oak?'OAK':kinds[(i+x+y)%4], tx, TOP, tz, Math.random()*6.3, sc, true, true);
      }
      envScatter(k, TH.bush||'BUSH', 0.3*(Math.random()<0.5?-1:1), TOP, 0.3*(Math.random()<0.5?-1:1), Math.random()*6, 0.9+Math.random()*0.3, false);
    }
    if(t.terrain==='mountain'){
      envScatter(k, (x*7+y*3)%2?'MTN1':'MTN2', 0, TOP, 0, Math.floor(Math.random()*6)*Math.PI/3, 0.95+Math.random()*0.1);
    }
    {
      // shorelines get foam on the water side, a strip of sand on the land side and the odd reed bed or lily pads
      const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
      let shore=0;
      for(const [dx,dy] of dirs){
        const nx=x+dx, ny=y+dy; if(!inb(nx,ny)) continue;
        const nWater=tileAt(nx,ny).terrain==='water';
        if(isWater&&!nWater){
          scatPut(k, FOAM_GEO[dx?1:0], foamMat, new THREE.Matrix4().makeTranslation(dx*0.46, WATER_Y+0.002, dy*0.46).multiply(new THREE.Matrix4().makeRotationX(-Math.PI/2)), false);
          shore++;
        }
        if(!isWater&&nWater&&t.terrain!=='mountain') scatPut(k, SAND_GEO[dx?1:0], shoreSand, new THREE.Matrix4().makeTranslation(dx*0.458, TOP+0.003, dy*0.458), false);
      }
      if(isWater){
        g.add(waterSurface(x,y));
        if(shore&&(x*13+y*7)%4===0){
          const [dx,dy]=dirs.find(([a,b])=>inb(x+a,y+b)&&tileAt(x+a,y+b).terrain!=='water');
          envScatter(k,'REEDS', dx*0.36+(dy?0.28:0), WATER_Y, dy*0.36+(dx?-0.26:0), Math.random()*6, 0.9+Math.random()*0.3, false);
        }
        if((x*5+y*11)%6===1) envScatter(k,'LILY', (Math.random()<0.5?-1:1)*0.24, WATER_Y-0.003, (Math.random()<0.5?-1:1)*0.24, Math.random()*6, 1, false);
      }
    }
    if(t.city){
      const cd={tileBox};
      const cap=t.city.capital;
      // Blender-made buildings (art/env/env.py) take the owner's colour on roofs and trim through cd.roof
      cd.roof=new THREE.MeshLambertMaterial({color:NEUTRAL_ROOF});
      envPlace(g,'PLAZA',0,TOP,0,0,1,false);
      envPlace(g, cap?'HQ':'HALL', -0.12, TOP, -0.12, 0, cap?1:1.05, true, cd.roof);
      // flag
      envPlace(g,'POLE',0.34,TOP,-0.34);
      cd.flagMat=new THREE.MeshLambertMaterial({color:0xffffff, side:THREE.DoubleSide});
      cd.flagMat.onBeforeCompile=flagWave;
      const flag=new THREE.Mesh(FLAG_GEO, cd.flagMat); flag.castShadow=true;
      flag.position.set(0.34+0.012,TOP+0.455,-0.34);
      cd.sprite=makeCityLabel();
      cd.sprite.position.set(0,TOP+0.62,0.3);
      cd.g=g;
      g.add(flag,cd.sprite);
      cityDecor[key(x,y)]=cd;
    }
    mergeTileStatics(g, tileBox);
    boardGroup.add(g);
    if(t.resource) addResourceDecor(x,y);
    if(t.b) addBuildingDecor(x,y);
    if(t.ruin) addDropDecor(x,y);
    if(!explored[y][x]){
      g.visible=false;
      fogVariant((x+y)%2,(x*7+y*3)%4);
      (fogTiles[fogKey(x,y)]=fogTiles[fogKey(x,y)]||[]).push([x,y]);
      fogClouds[key(x,y)]=true;
    }
  }
  buildFog(fogTiles);
  buildScatter();
  setWeather((THEMES[curTheme]||{}).fx);
  wake();
}

const terrGroup=new THREE.Group();
scene.add(terrGroup);
let terrSig='';
const terrMats={};
const TERR_GEO={f:new THREE.PlaneGeometry(0.976,0.976), h:new THREE.BoxGeometry(0.976,0.012,0.05), v:new THREE.BoxGeometry(0.05,0.012,0.976)};
for(const k in TERR_GEO) TERR_GEO[k].userData.keep=true;
function terrMat(o,edge){
  const k=meta(o).flag+(edge?'e':'f');   // keyed by colour because a side's faction changes from game to game
  return terrMats[k]||(terrMats[k]=new THREE.MeshBasicMaterial({color:meta(o).flag, transparent:true, opacity:edge?0.8:0.13, depthWrite:false}));
}
function syncTerritory(){
  // every city claims the tiles within its border; the nearer city wins a contested tile
  const own=Array.from({length:H},()=>Array(W).fill(null)), dist=Array.from({length:H},()=>Array(W).fill(99));
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const c=tileAt(x,y).city; if(!c||!c.owner) continue;
    const r=c.border||1;
    for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
      const nx=x+dx, ny=y+dy; if(!inb(nx,ny)) continue;
      const d=Math.max(Math.abs(dx),Math.abs(dy));
      if(d<dist[ny][nx]){ dist[ny][nx]=d; own[ny][nx]=c.owner; }
    }
  }
  const vis=(x,y)=>explored[y]&&explored[y][x]&&(own[y][x]===MYSIDE||visXY(x,y));
  let sig='';
  for(let y=0;y<H;y++)for(let x=0;x<W;x++) sig+=(vis(x,y)&&own[y][x])||'.';
  if(sig===terrSig) return;
  terrSig=sig;
  freeTree(terrGroup,false); terrGroup.clear();
  // one merged mesh per material: the fill and the border of each owner
  const parts=new Map(), add=(mat,geo,m)=>{ if(!parts.has(mat)) parts.set(mat,[]); parts.get(mat).push({geo,m}); };
  const rx=new THREE.Matrix4().makeRotationX(-Math.PI/2);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const o=vis(x,y)&&own[y][x]; if(!o) continue;
    const top=(tileAt(x,y).terrain==='water'?TOP-0.14:TOP)+0.008;
    add(terrMat(o,false), TERR_GEO.f, new THREE.Matrix4().makeTranslation(wx(x),top,wz(y)).multiply(rx));
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=x+dx, ny=y+dy;
      if(inb(nx,ny)&&own[ny][nx]===o) continue;
      add(terrMat(o,true), dx?TERR_GEO.v:TERR_GEO.h, new THREE.Matrix4().makeTranslation(wx(x)+dx*0.464,top+0.004,wz(y)+dy*0.464));
    }
  }
  for(const [mat,list] of parts){
    const geo=mergeParts(list); geo.userData.keep=false;
    const m=new THREE.Mesh(geo, mat); m.renderOrder=mat.opacity>0.5?-2:-3;   // fill, then border, then the dim overlay
    terrGroup.add(m);
  }
}
/* Flag emblems, drawn once per colour and shape */
function drawEmblem(g, em, w, h, fill){
  const cx=w/2, cy=h/2, r=h*0.34;
  g.fillStyle=fill||(em==='gstar'?'#ffd56a':'#ffffff'); g.strokeStyle='rgba(0,0,0,.35)'; g.lineWidth=Math.max(1,h/24);
  g.beginPath();
  const star=(R,ri)=>{ for(let i=0;i<10;i++){ const a=-Math.PI/2+i*Math.PI/5, rr=i%2?ri:R; g.lineTo(cx+Math.cos(a)*rr, cy+Math.sin(a)*rr); } };
  if(em==='star'||em==='gstar') star(r*1.15, r*0.48);
  else if(em==='chevron'){ g.moveTo(cx-r*1.3,cy-r*0.4); g.lineTo(cx,cy+r*0.5); g.lineTo(cx+r*1.3,cy-r*0.4); g.lineTo(cx+r*1.3,cy+r*0.15); g.lineTo(cx,cy+r*1.05); g.lineTo(cx-r*1.3,cy+r*0.15); }
  else if(em==='bolt'){ g.moveTo(cx+r*0.25,cy-r*1.1); g.lineTo(cx-r*0.6,cy+r*0.15); g.lineTo(cx-r*0.02,cy+r*0.15); g.lineTo(cx-r*0.3,cy+r*1.1); g.lineTo(cx+r*0.65,cy-r*0.2); g.lineTo(cx+r*0.05,cy-r*0.2); }
  else if(em==='diamond'){ g.moveTo(cx,cy-r*1.1); g.lineTo(cx+r*0.8,cy); g.lineTo(cx,cy+r*1.1); g.lineTo(cx-r*0.8,cy); }
  else if(em==='crown'){ g.moveTo(cx-r,cy+r*0.7); g.lineTo(cx-r*1.1,cy-r*0.7); g.lineTo(cx-r*0.45,cy-r*0.05); g.lineTo(cx,cy-r*0.95); g.lineTo(cx+r*0.45,cy-r*0.05); g.lineTo(cx+r*1.1,cy-r*0.7); g.lineTo(cx+r,cy+r*0.7); }
  else if(em==='shield'){ g.moveTo(cx-r*0.85,cy-r*0.95); g.lineTo(cx+r*0.85,cy-r*0.95); g.lineTo(cx+r*0.85,cy); g.quadraticCurveTo(cx+r*0.7,cy+r*0.8,cx,cy+r*1.1); g.quadraticCurveTo(cx-r*0.7,cy+r*0.8,cx-r*0.85,cy); }
  else if(em==='laurel'){   // wreath of leaves up each side with a small star inside
    const lr=r*1.05;
    for(const sd of [-1,1]) for(let i=0;i<6;i++){ const ph=(100+i*28)*Math.PI/180, a=sd<0?ph:Math.PI-ph, x=cx+Math.cos(a)*lr, y=cy+Math.sin(a)*lr;
      g.beginPath(); g.ellipse(x,y,r*0.27,r*0.12,a+Math.PI/2+sd*0.35,0,Math.PI*2); g.fill(); g.stroke(); }
    g.beginPath(); star(r*0.42,r*0.18); g.closePath(); g.fill(); g.stroke(); return; }
  // faction glyphs for name plates, so sides can be told apart without colour
  else if(em==='flame'){ const B=(a,b,c,d,e,f)=>g.bezierCurveTo(cx+r*a,cy+r*b,cx+r*c,cy+r*d,cx+r*e,cy+r*f);
    g.moveTo(cx,cy+r*1.1); B(-0.6,1.1,-0.95,0.7,-0.8,0.2); B(-0.72,-0.1,-0.6,-0.3,-0.55,-0.6); B(-0.35,-0.35,-0.3,-0.2,-0.2,-0.1);
    B(-0.25,-0.6,0,-0.95,0.15,-1.25); B(0.2,-0.75,0.9,-0.4,0.85,0.3); B(0.82,0.8,0.45,1.1,0,1.1); }
  else if(em==='sun'){ for(let i=0;i<16;i++){ const a=-Math.PI/2+i*Math.PI/8, rr=i%2?r*0.68:r*1.15; g.lineTo(cx+Math.cos(a)*rr, cy+Math.sin(a)*rr); } }
  else if(em==='ghost'){ g.moveTo(cx-r*0.85,cy+r*1.05); g.lineTo(cx-r*0.85,cy-r*0.15); g.arc(cx,cy-r*0.15,r*0.85,Math.PI,0); g.lineTo(cx+r*0.85,cy+r*1.05);
    for(let i=1;i<=5;i++) g.lineTo(cx+r*0.85-i*r*0.34, cy+(i%2?r*0.7:r*1.05));
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle='rgba(0,0,0,.7)'; g.beginPath(); g.arc(cx-r*0.32,cy-r*0.15,r*0.17,0,7); g.arc(cx+r*0.32,cy-r*0.15,r*0.17,0,7); g.fill(); return; }
  else if(em==='tower'){ g.moveTo(cx-r*0.8,cy+r*1.05);
    for(const [px,py] of [[-0.8,-1.05],[-0.48,-1.05],[-0.48,-0.7],[-0.16,-0.7],[-0.16,-1.05],[0.16,-1.05],[0.16,-0.7],[0.48,-0.7],[0.48,-1.05],[0.8,-1.05],[0.8,1.05]]) g.lineTo(cx+r*px,cy+r*py); }
  else if(em==='leaf'){ g.moveTo(cx-r*0.95,cy+r*0.95); g.quadraticCurveTo(cx-r*1.0,cy-r*0.95,cx+r*1.0,cy-r*1.0); g.quadraticCurveTo(cx+r*0.95,cy+r*0.95,cx-r*0.95,cy+r*0.95);
    g.closePath(); g.fill(); g.stroke();
    g.strokeStyle='rgba(0,0,0,.55)'; g.lineWidth=Math.max(1,h/14); g.beginPath(); g.moveTo(cx-r*0.8,cy+r*0.8); g.lineTo(cx+r*0.55,cy-r*0.55); g.stroke(); return; }
  else if(em==='wave'){ for(const oy of [-0.5,0.45]){ const y0=cy+r*oy;
      g.moveTo(cx-r*1.15,y0); for(let i=1;i<=12;i++){ const x=cx-r*1.15+i*r*2.3/12; g.lineTo(x,y0-Math.sin(i/12*Math.PI*2)*r*0.3); }
      for(let i=12;i>=0;i--){ const x=cx-r*1.15+i*r*2.3/12; g.lineTo(x,y0+r*0.42-Math.sin(i/12*Math.PI*2)*r*0.3); } g.closePath(); } }
  g.closePath(); g.fill(); g.stroke();
}
const FACTION_GLYPH={AEGIS:'shield', CRIMSON:'flame', SOLARIS:'sun', GHOST:'ghost', BASTION:'tower', VERDANT:'leaf', TIDE:'wave'};
/* the owner's glyph in its colour, centred on (x,y) in a box of size sz */
function drawGlyph(g, owner, x, y, sz){
  const m=meta(owner), em=m&&FACTION_GLYPH[m.faction.key]; if(!em) return;
  g.save(); g.translate(x-sz/2,y-sz/2); drawEmblem(g, em, sz, sz, m.css); g.restore();
}
/* Flag cloth in the faction colour with a darker hoist, folds, a trim line and the emblem */
function drawFlag(g, col, em, w, h){
  const c=new THREE.Color(col), hex='#'+c.getHexString(), dk='#'+c.clone().multiplyScalar(0.62).getHexString(), lt='#'+c.clone().lerp(new THREE.Color(0xffffff),0.22).getHexString();
  const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,lt); gr.addColorStop(0.55,hex); gr.addColorStop(1,dk);
  g.fillStyle=gr; g.fillRect(0,0,w,h);
  g.fillStyle=dk; g.fillRect(0,0,w*0.07,h);                                   // hoist band by the pole
  for(let i=1;i<4;i++){ const x=w*(0.07+i*0.23), fg=g.createLinearGradient(x-w*0.06,0,x+w*0.06,0);   // folds
    fg.addColorStop(0,'rgba(0,0,0,0)'); fg.addColorStop(0.5,'rgba(0,0,0,.13)'); fg.addColorStop(1,'rgba(255,255,255,.07)'); g.fillStyle=fg; g.fillRect(x-w*0.06,0,w*0.12,h); }
  g.strokeStyle='rgba(255,255,255,.35)'; g.lineWidth=Math.max(1,h*0.035); g.strokeRect(w*0.1,h*0.08,w*0.86,h*0.84);
  if(em&&em!=='none'){ g.save(); g.shadowColor='rgba(0,0,0,.45)'; g.shadowBlur=h*0.06; g.shadowOffsetY=h*0.02; g.translate(w*0.04,0); drawEmblem(g, em, w, h); g.restore(); }
}
const emblemTexCache={};
function emblemTex(col, em){
  const k=col+'|'+em; if(emblemTexCache[k]) return emblemTexCache[k];
  const c=document.createElement('canvas'); c.width=256; c.height=152; const g=c.getContext('2d');
  drawFlag(g, col, em, 256, 152);
  const t=new THREE.CanvasTexture(c); t.anisotropy=4; return emblemTexCache[k]=t;
}
/* Flags wave in the vertex shader on one shared clock, each in its own phase, with folds shading the cloth */
const flagU={uTime:{value:0}};
const FLAG_GEO=new THREE.PlaneGeometry(0.22,0.13,12,4); FLAG_GEO.translate(0.11,0,0); FLAG_GEO.userData.keep=true;
function flagWave(sh){
  sh.uniforms.uTime=flagU.uTime;
  sh.vertexShader='uniform float uTime;\nvarying float vFold;\n'+sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n  float fx=clamp(position.x/0.22,0.,1.); vec4 w0=modelMatrix*vec4(0.,0.,0.,1.);\n'+
    '  float ph=position.x*30.-uTime*5.2+w0.x*2.7+w0.z*1.9;\n  transformed.z+=sin(ph)*0.017*fx; transformed.y+=sin(ph*0.7)*0.004*fx-0.006*fx*fx;\n  vFold=0.82+0.18*cos(ph);');
  sh.fragmentShader='varying float vFold;\n'+sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n  diffuseColor.rgb*=vFold;');
}
function syncCities(){
  syncTerritory();
  for(const k in cityDecor){
    const [x,y]=k.split(',').map(Number);
    const city=tileAt(x,y).city;
    const cd=cityDecor[k];
    { const em=city.owner&&city.owner===MYSIDE&&!hotOn()?cosmetics().emblem:'none', tex=emblemTex(city.owner?meta(city.owner).flag:NEUTRAL_FLAG, em);
      if(cd.flagMat.map!==tex){ cd.flagMat.map=tex; cd.flagMat.needsUpdate=true; } }
    drawCityLabel(cd.sprite, city);
    { const occ=!!unitAt(x,y); cd.sprite.position.set(0, TOP+(occ?0.04:0.55), occ?0.48:0.25); cd.sprite.center.set(0.5, occ?1:0.5); }   // hangs below the tile when a unit's label is above it
    if(cd.roof) cd.roof.color.setHex(city.owner?meta(city.owner).flag:NEUTRAL_ROOF);
    const csig=city.level+'|'+(city.walls?1:0);
    if(cd.g&&cd.lvl!==csig){
      // the town grows a building per level, and walls when it has them
      cd.lvl=csig;
      if(cd.extra){ cd.g.remove(cd.extra); freeTree(cd.extra,false); }
      cd.extra=new THREE.Group();
      const spots=[[0.2,-0.17,'HOUSE',0],[-0.28,0.25,'HOUSE2',Math.PI/2],[0.04,0.29,'FLATS',0],[0.29,0.09,'TOWER',0]];
      for(let i=0;i<Math.min(4,city.level-1);i++){
        const [bx,bz,kind,r]=spots[i], m=bakeModel(kind,true,cd.roof);
        m.position.set(bx,TOP+0.02,bz); m.rotation.y=r+((x+y+i)%2)*Math.PI; cd.extra.add(m);
      }
      if(city.walls){ const wl=bakeModel('WALLS',true,cd.roof); wl.position.y=TOP; cd.extra.add(wl); }
      cd.g.add(cd.extra);
    }
    // rival and neutral cities only show while you can see them
    const shown=city.owner===MYSIDE||visXY(x,y);
    for(const ch of cd.g.children) if(ch!==cd.tileBox) ch.visible=shown;
  }
}

