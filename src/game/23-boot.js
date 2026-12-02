/* Boot */
function newGame(){
  gen++;
  keepAwake(true);
  if(NET.on) tutStop();
  document.body.classList.remove('nogame');
  fitSaved=null; camDistGoal=null; camPhiGoal=null; cam.phi=0.96; $('fitBtn').classList.remove('on');
  $('turnBanner').classList.remove('show');
  pw=pw0();
  gcfg={...cfg}; delete gcfg.intro; if(introNext) gcfg.intro=1;
  blockedHint=false; mapReveals=[]; seenBy={}; aiKnow={}; sentry.clear(); mx=mx0();
  for(const k in aiSupportT) delete aiSupportT[k];
  for(const k in aiShipT) delete aiShipT[k];
  undoStack.length=0;
  turnCities={};
  $('endBar').hidden=true;
  $('speedBtn').hidden=true;
  pendingAtk=null;
  setBoardSize(cfg.size);
  // assign factions: player picks, enemies draw distinct factions from the rest
  enemySides=[]; playerMeta={}; alive={[P]:true}; dip=dip0();
  playerMeta[P]=mkMeta(FACTIONS[cfg.faction]);
  const pool=Object.keys(FACTIONS).filter(f=>f!==cfg.faction);
  for(let i=pool.length-1;i>0;i--){const j=rnd(i+1);[pool[i],pool[j]]=[pool[j],pool[i]];}
  const chosen=[cfg.faction];
  const hotN=(!NET.on&&cfg.hot>1)?Math.min(4,cfg.hot):1;   // people sharing this device
  if(hotN-1>cfg.enemies) cfg.enemies=hotN-1;
  for(let i=0;i<cfg.enemies;i++){
    const s='A'+(i+1);
    enemySides.push(s);
    const want=(cfg.enemyFacs&&cfg.enemyFacs[i])||(i<hotN-1?(cfg.hotFac||[])[i]:null);   // players 2+ picked their factions on the setup screen; a campaign battle names its defender
    let k=want&&pool.includes(want)?pool.indexOf(want):pool.findIndex(f=>!chosen.some(c=>(FACTION_CLASH[c]||[]).includes(f)));
    if(k<0) k=0;
    const fk=pool.length?pool.splice(k,1)[0]:cfg.faction; chosen.push(fk);
    playerMeta[s]=mkMeta(FACTIONS[fk]);
    alive[s]=true;
  }
  turnOrder=[P,...enemySides];
  HOT=hotN>1?turnOrder.slice(0,hotN):[];
  exploredBy={}; camBy={}; turnSnaps={}; curtainUp=false; noticesDue=false; $('handoff').hidden=true;
  if(!NET.on) MYSIDE=P;
  if(NET.host&&NET.setup) NET.applySetup();  // online: chosen factions + callsigns take over the slots
  units=[]; turn=1; side=P; sel=null; gameOver=false; uid=1; xpDone=false;
  stats={kills:0,losses:0}; tally={};
  stars={}; tech={};
  for(const s of turnOrder){
    stars[s]=(isAI(s)?diff().start:6)+(turnOrder.indexOf(s)>0?4:0);   // moving first is worth about 4 stars
    tech[s]=new Set([].concat(playerMeta[s].faction.startTech||[]));
  }
  for(const [,g] of unitMeshes){ unitGroup.remove(g); freeUnitMesh(g); }
  dyingUnits.forEach(d=>{ unitGroup.remove(d.g); freeUnitMesh(d.g); }); dyingUnits.length=0;
  unitMeshes.clear(); hlGroup.clear(); fxReset();
  const caps=genMap();
  explored=Array.from({length:H},()=>Array(W).fill(false));
  for(const s of turnOrder){
    spawn(s,'INF',caps[s].x,caps[s].y);
    // Tidewatch lands a second rifle squad beside the HQ
    for(let n=0;n<(meta(s).faction.extraInf||0);n++){
      const c=caps[s], q=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]].map(([dx,dy])=>({x:c.x+dx,y:c.y+dy}))
        .find(t=>inb(t.x,t.y)&&!unitAt(t.x,t.y)&&!tileAt(t.x,t.y).city&&!tileAt(t.x,t.y).ruin&&tileAt(t.x,t.y).terrain!=='water'&&tileAt(t.x,t.y).terrain!=='mountain');
      if(q) spawn(s,'INF',q.x,q.y);
    }
  }
  computeVision();
  buildBoard();
  buildSkyClouds();
  // fit lighting + camera to the board
  const sb=Math.max(9, W*0.85);
  sun.shadow.camera.left=-sb; sun.shadow.camera.right=sb;
  sun.shadow.camera.top=sb; sun.shadow.camera.bottom=-sb;
  sun.shadow.camera.updateProjectionMatrix();
  camGoal=null;
  homeCam(caps[P].x, caps[P].y);
  if($('log')) $('log').innerHTML='';
  log('sys','GRIDLINE COMMAND \u00b7 '+W+'\u00d7'+H+' \u00b7 '+(NET.on?cfg.enemies+' rival'+(cfg.enemies===1?'':'s'):cfg.enemies+' enem'+(cfg.enemies===1?'y':'ies'))+'');
  log('sys','You command '+meta(P).name+(NET.on?', '+meta(P).faction.name:'')+': '+meta(P).faction.perk);
  for(const s of enemySides) log('sys','Enemy '+meta(s).name+': '+meta(s).faction.perk);
  log('sys','The region is hidden under cloud cover. Push units outward to reveal it.');
  $('overlay').classList.remove('show');
  $('techPanel').classList.remove('show');
  $('turnBanner').classList.remove('show');
  startTurn(P,true);
  if(hotOn()) showCurtain(P);
  if(NET.host) NET.sendStart();
}
function mkMeta(f){ return {faction:f, name:f.name, body:f.color, trim:f.trim, flag:f.color, css:f.css}; }

sizeRenderer(); applyGfx();
/* Offline cache and install button */
const IS_WEB=/^https?:$/.test(location.protocol);
const IS_IOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const IS_APP=()=>matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true;
let installEvt=null;
function syncInstall(){
  const b=$('installBtn'), show=IS_WEB&&!IS_APP()&&(installEvt||IS_IOS);
  b.hidden=!show; b.innerHTML='\u2913 <b>Install app</b>';
  if(!show) $('installTip').hidden=true;
}
addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); installEvt=e; syncInstall(); });
addEventListener('appinstalled',()=>{ installEvt=null; syncInstall(); });
$('installBtn').onclick=async()=>{
  sfx.select();
  if(installEvt){ const e=installEvt; installEvt=null; e.prompt(); try{ await e.userChoice; }catch(err){} syncInstall(); }
  else $('installTip').hidden=!$('installTip').hidden;
};
syncInstall();
if(IS_WEB&&'serviceWorker' in navigator) addEventListener('load',()=>{ navigator.serviceWorker.register('sw.js').catch(()=>{}); });
if(!map) document.body.classList.add('nogame');   // nothing to show in the HUD until a game starts
applyCam();
buildSkyClouds();
showSetup();
openInviteFromUrl();
requestAnimationFrame(loop);
