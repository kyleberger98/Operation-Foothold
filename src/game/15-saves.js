/* Save and load */
const SAVE_KEY='foothold-save-v1', CAMP_SAVE_KEY='foothold-save-campaign';
const saveKeyFor=o=>o&&o.campaign?CAMP_SAVE_KEY:SAVE_KEY;   // campaign battles and quick games keep separate save slots
const CAN_STORE=(()=>{try{localStorage.setItem('__t','1');localStorage.removeItem('__t');return true;}catch(e){return false;}})();
function serializeGame(){
  return JSON.stringify({
    v:1, cfg:{...(gcfg||cfg)}, W,
    sides:Object.fromEntries(turnOrder.map(s=>[s,meta(s).faction.key])),
    enemySides:[...enemySides],
    alive:{...alive},
    stars:{...stars},
    tech:Object.fromEntries(turnOrder.map(s=>[s,[...tech[s]]])),
    turn, uid, stats:{...stats},
    tc:{...turnCities}, rv:mapReveals, me:hotOn()?P:MYSIDE, tl:tally, pw, dip, ak:packKnow(), mx,
    hot:hotOn()?[...HOT]:0, hs:side, ex:hotOn()?{...exploredBy,[MYSIDE]:explored}:0,
    names:Object.fromEntries(turnOrder.map(s=>[s,meta(s).name])),
    units:units.map(u=>({...u})),
    explored,
    map:map.map(row=>row.map(t=>({
      t:t.terrain,
      c:packCity(t.city),
      r:t.resource||0, ru:t.ruin?(t.ad?2:1):0, b:t.b||0
    })))
  });
}
function autoSave(){
  if(NET.on) return; // online games are not autosaved; the host holds the game
  if(!CAN_STORE||!map||gameOver||side!==MYSIDE) return;
  try{ localStorage.setItem(saveKeyFor(gcfg), serializeGame()); }catch(e){}
}
function clearSave(){ if(CAN_STORE){ try{ localStorage.removeItem(saveKeyFor(gcfg)); }catch(e){} } }
function hasSave(){ if(!CAN_STORE) return false; try{ return !!localStorage.getItem(SAVE_KEY); }catch(e){ return false; } }
/* put an online guest's side into the host seat so their exported save plays solo */
function swapSaveSides(d, me){
  if(!me||me===P||!d.sides||!d.sides[me]) return d;
  const sw=s=>s===me?P:s===P?me:s;
  const swKeys=o=>{ if(!o) return o; const r={}; for(const k in o) r[sw(k)]=o[k]; return r; };
  d=JSON.parse(JSON.stringify(d));
  d.sides=swKeys(d.sides); d.alive=swKeys(d.alive); d.stars=swKeys(d.stars); d.tech=swKeys(d.tech);
  d.names=swKeys(d.names); d.tc=swKeys(d.tc); d.tl=swKeys(d.tl);
  if(d.pw) for(const k of ['used','rage','ghost','shield']) d.pw[k]=swKeys(d.pw[k]);
  d.units.forEach(u=>{ u.owner=sw(u.owner); if(u.cargo) u.cargo.owner=sw(u.cargo.owner); });   // the seats stay the same, only their labels trade
  d.map.forEach(row=>row.forEach(t=>{ if(t.c&&t.c.o) t.c.o=sw(t.c.o); }));
  if(d.rv) d.rv.forEach(r=>r.s=sw(r.s));
  if(d.ak) d.ak=swKeys(d.ak);
  if(d.mx&&d.mx.ad&&d.mx.ad.s) d.mx.ad.s=sw(d.mx.ad.s);
  if(d.dip){   // treaties, offers and memories follow the swapped seats
    const swPair=(k,sep)=>k.split(sep).map(x=>x.endsWith('$')?sw(x.slice(0,-1))+'$':sw(x)).join(sep);
    const rel={}; for(const k in d.dip.rel||{}){ const [a,b]=k.split('|').map(sw); rel[relKey(a,b)]=d.dip.rel[k]; } d.dip.rel=rel;
    d.dip.rep=swKeys(d.dip.rep);
    for(const f of ['good','last','warn']){ const o={}; for(const k in d.dip[f]||{}) o[swPair(k,'>')]=d.dip[f][k]; d.dip[f]=o; }
    (d.dip.offers||[]).forEach(o=>{ o.from=sw(o.from); o.to=sw(o.to); });
    if(d.dip.win) d.dip.win=d.dip.win.map(sw);
  }
  d.me=P;
  return d;
}
/* Titans and Nuclear Missiles have been taken out of the game, but saves and online states from before then can still
   hold them. Drop those units (and any aboard a Landing Craft), techs that no longer exist such as the Manhattan Project,
   and the Early Titans modifier. A city's old Titan foundry (fd) and the missile timers (ln) are ignored. */
const REMOVED_UNITS=['TTN','NUKE'];
function stripRemoved(d){
  if(!d||typeof d!=='object') return d;
  const gone=u=>!!u&&REMOVED_UNITS.includes(u.type);
  if(Array.isArray(d.units)) d.units=d.units.filter(u=>!gone(u)).map(u=>u&&gone(u.cargo)?{...u, cargo:null}:u);
  if(d.tech&&typeof d.tech==='object') for(const s in d.tech) if(Array.isArray(d.tech[s])) d.tech[s]=d.tech[s].filter(k=>TECHS[k]);
  if(d.cfg&&Array.isArray(d.cfg.mods)) d.cfg.mods=d.cfg.mods.filter(k=>MODS[k]);
  return d;
}
/* check a save before anything on screen changes */
function saveValid(d){
  if(!d||typeof d!=='object'||!d.sides||!d.alive||!d.stars||!d.tech||!Array.isArray(d.enemySides)||!Array.isArray(d.units)||!Array.isArray(d.map)) return false;
  const n=+d.W, seats=[P,...d.enemySides];
  if(!(n>=5&&n<=40)||d.map.length!==n||d.map.some(r=>!Array.isArray(r)||r.length!==n)) return false;
  if(new Set(seats).size!==seats.length||seats.some(s=>!FACTIONS[d.sides[s]])) return false;
  const ok=o=>seats.includes(o);
  if(d.units.some(u=>!u||!UNIT_TYPES[u.type]||!ok(u.owner)||!(u.x>=0&&u.x<n&&u.y>=0&&u.y<n)||(u.cargo&&(!UNIT_TYPES[u.cargo.type]||!ok(u.cargo.owner))))) return false;
  return d.map.every(r=>r.every(t=>t&&(!t.c||!t.c.o||ok(t.c.o))));
}
function loadFail(m){   // the menu covers the toasts, so say it on the menu as well
  toast(m,'var(--red)');
  document.querySelectorAll('.loadMsg').forEach(el=>{ el.textContent=m; el.hidden=false; clearTimeout(el._t); el._t=setTimeout(()=>{ el.hidden=true; },6000); });
}
function restoreGame(data, net){
  if(!net&&data&&data.me){ try{ data=swapSaveSides(data, data.me); }catch(e){ data=null; } }
  stripRemoved(data);
  if(!saveValid(data)){ loadFail('Save file could not be loaded.'); return false; }
  document.body.classList.remove('nogame');
  keepAwake(true);
  if(net) tutStop();
  try{
    gen++;
    undoStack.length=0;
    turnCities={...(data.tc||{})}; mapReveals=data.rv?data.rv.map(r=>({...r})):[];
    blockedHint=false; seenBy={}; sentry.clear();
    tally=data.tl?JSON.parse(JSON.stringify(data.tl)):{};
    pw=Object.assign(pw0(), data.pw?JSON.parse(JSON.stringify(data.pw)):{});
    dip=Object.assign(dip0(), data.dip?JSON.parse(JSON.stringify(data.dip)):{});
    mx=Object.assign(mx0(), data.mx?JSON.parse(JSON.stringify(data.mx)):{hq:data.turn||0});   // old saves: count quiet turns from here
    $('endBar').hidden=true;
    if(!net) NET.leave();
    pendingAtk=null;
    cfg={...data.cfg}; gcfg={...data.cfg};
    delete cfg.campaign; delete cfg.enemyFacs; delete cfg.intro;   // the menu's settings never inherit a campaign battle or a first game
    setBoardSize(data.W);
    enemySides=[...data.enemySides];
    turnOrder=[P,...enemySides];
    HOT=(!net&&Array.isArray(data.hot))?data.hot.filter(s=>turnOrder.includes(s)):[];
    exploredBy={}; camBy={}; turnSnaps={}; curtainUp=false; noticesDue=false; $('handoff').hidden=true;
    if(hotOn()){ MYSIDE=HOT.includes(data.hs)?data.hs:P; exploredBy=data.ex?JSON.parse(JSON.stringify(data.ex)):{}; }
    playerMeta={};
    for(const s of turnOrder) playerMeta[s]=mkMeta(FACTIONS[data.sides[s]]);
    if(data.names) for(const s of turnOrder){ if(data.names[s]) playerMeta[s].name=String(data.names[s]).slice(0,24); }
    alive={...data.alive};
    stars={...data.stars};
    tech={};
    for(const s of turnOrder) tech[s]=new Set(data.tech[s]||[]);
    turn=data.turn; uid=data.uid; side=net?data.side:(hotOn()?MYSIDE:P); sel=null; gameOver=net?!!data.over:false; xpDone=false;
    if(!net||!stats) stats=data.stats?{...data.stats}:{kills:0,losses:0};   // online, your own tally stays yours
    units=data.units.map(u=>({...u}));
    map=data.map.map(row=>row.map(o=>({
      terrain:o.t,
      city:unpackCity(o.c),
      resource:o.r||null, ruin:!!o.ru, ad:o.ru===2?1:0, b:o.b||null
    })));
    explored=data.explored?data.explored.map(r=>[...r]):Array.from({length:H},()=>Array(W).fill(false));
    if(hotOn()&&exploredBy[MYSIDE]) explored=exploredBy[MYSIDE];
    unpackKnow(data.ak);
    if(net){ for(const r of data.rv||[]) if(r.s===MYSIDE) revealAround(r.x,r.y,r.r); computeVision(); }
    for(const [,g] of unitMeshes){ unitGroup.remove(g); freeUnitMesh(g); }
    dyingUnits.forEach(d=>{ unitGroup.remove(d.g); freeUnitMesh(d.g); }); dyingUnits.length=0;
    unitMeshes.clear(); hlGroup.clear(); fxReset();
    buildBoard();
    buildSkyClouds();
    const sb=Math.max(9, W*0.85);
    sun.shadow.camera.left=-sb; sun.shadow.camera.right=sb;
    sun.shadow.camera.top=sb; sun.shadow.camera.bottom=-sb;
    sun.shadow.camera.updateProjectionMatrix();
    camGoal=null;
    cam.dist=camera.aspect<0.75?13.5:camera.aspect<1?12:9;
    let pc=null;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const c=tileAt(x,y).city;
      if(c&&c.capital&&c.owner===MYSIDE) pc={x,y};
    }
    if(pc) homeCam(pc.x,pc.y); else { cam.target.set(0,0,0); applyCam(); }
    if($('log')) $('log').innerHTML='';
    log('sys', net?('Online game \u00b7 turn '+turn+' \u00b7 '+W+'\u00d7'+H+'')
                  :('Game restored \u00b7 turn '+turn+' \u00b7 '+W+'\u00d7'+H+''));
    log('sys', net?('You command '+meta(MYSIDE).name+': '+meta(MYSIDE).faction.name+'.')
                  :('You command '+meta(P).name+'. It is your turn.'));
    $('overlay').classList.remove('show');
    $('techPanel').classList.remove('show');
    $('turnBanner').classList.remove('show');
    $('setup').classList.remove('show');
    refresh();
    if(hotOn()) showCurtain(MYSIDE);
    return true;
  }catch(e){
    console.error('restore failed',e);
    loadFail('Save file could not be loaded.');
    return false;
  }
}
function exportSave(){
  let json=null;
  if(NET.client&&NET.fs&&!gameOver){ const d=JSON.parse(NET.fs); d.stats={...stats}; json=JSON.stringify(d); }   // the guest's own copy lacks the units it can't see
  else if(map&&!gameOver&&(side===MYSIDE||NET.on)) json=serializeGame();
  else if(hasSave()) json=localStorage.getItem(SAVE_KEY);
  if(!json){ sfx.denied(); return; }
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));
  a.download='gridline-command-save.json';
  a.click();
  URL.revokeObjectURL(a.href);
}
function importSave(file){
  const r=new FileReader();
  r.onload=()=>{
    try{
      const data=JSON.parse(r.result);
      if(restoreGame(data)&&CAN_STORE){ try{ localStorage.setItem(SAVE_KEY, r.result); }catch(e){} }
    }catch(e){ loadFail('Save file could not be read.'); }
  };
  r.readAsText(file);
}

