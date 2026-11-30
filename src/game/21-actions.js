/*
   Multiplayer: peer-to-peer over WebRTC (PeerJS). The host is authoritative.
   Guests send actions; the host simulates them and broadcasts the full state plus
   an effect stream. Fog of war is computed per device from MYSIDE.
*/
const CODE_ALPHA='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function makeCode(){ let c=''; for(let i=0;i<5;i++) c+=CODE_ALPHA[rnd(CODE_ALPHA.length)]; return c; }
const byId=id=>units.find(u=>u.id===id);

/* Single entry point for actions: solo games and the host run them, guests send them to the host */
function act(a){
  if(gameOver||!a) return;
  if(a.uid!=null&&(a.t==='move'||a.t==='atk'||a.t==='capture'||a.t==='board'||a.t==='unload')) sentry.delete(a.uid);
  coachNote(a);
  if(NET.client){
    if(side!==MYSIDE||!NET.isHuman(MYSIDE)) return;
    NET.sendAction(a);
    const s={move:'move',harvest:'harvest',research:'research',hold:'select',train:'deploy',promote:'level',reward:'level',capture:'capture',develop:'harvest',power:'level'}[a.t];
    if(s) sfx[s]();      // optimistic feedback; combat sounds arrive with the effect stream
    return;
  }
  if(!NET.on){ undoableAct(a); return; }
  doAction(MYSIDE, a);
  NET.flushSoon(false);
}
/* Undo for single player. Steps back through this turn's moves, training, harvests and holds.
   Attacks, captures, research, launches and ending the turn are final and clear the history. */
const undoStack=[];
const UNDOABLE={board:1, unload:1, move:1, train:1, harvest:1, hold:1, promote:1, reward:1, develop:1, build:1};
function undoSnap(){
  return JSON.stringify({units, stars, uid, explored, map:map.map(row=>row.map(t=>[t.city, t.resource, t.b||null]))});
}
function undoableAct(a){
  const drop=(a.t==='move'||a.t==='unload')&&byId(a.uid)&&inb(a.x,a.y)&&tileAt(a.x,a.y).ruin;
  const can=UNDOABLE[a.t] && !drop;   // supply drops are final
  const before=can?undoSnap():null;
  const seen=()=>explored.reduce((n,r)=>n+r.filter(Boolean).length,0), seen0=can?seen():0;
  doAction(MYSIDE, a);
  if(can&&seen()>seen0){ undoStack.length=0; syncUndo(); return; }   // new ground revealed: final
  if(!can) undoStack.length=0;
  else if(undoSnap()!==before){ undoStack.push(before); if(undoStack.length>40) undoStack.shift(); }
  syncUndo();
}
function undo(){
  if(NET.on||side!==MYSIDE||gameOver||!undoStack.length) return;
  const d=JSON.parse(undoStack.pop());
  units=d.units; stars=d.stars; uid=d.uid;
  if(d.explored&&explored.some((row,y)=>row.some((v,x)=>v&&!d.explored[y][x]))){ explored=d.explored; buildBoard(); }
  let rebuild=false;
  d.map.forEach((row,y)=>row.forEach(([c,r,b],x)=>{
    const t=map[y][x];
    t.city=c;
    if((b||null)!==(t.b||null)){ t.b=b||null; rebuild=true; }
    if(r&&!t.resource){ t.resource=r; addResourceDecor(x,y); }
    else if(!r&&t.resource){ t.resource=null; removeResourceDecor(x,y); }
  }));
  if(rebuild) buildBoard();
  sel=null; pendingAtk=null;
  sfx.select();
  fullResync=true; refresh(); fullResync=false;
}
function syncUndo(){
  const b=$('undoBtn');
  if(b) b.hidden=!(map&&!NET.on&&side===MYSIDE&&!gameOver&&undoStack.length);
}
$('undoBtn').onclick=undo;
/* host/solo: validate and execute one action for side s */
function doAction(s, a){
  if(gameOver||!a||side!==s||!alive[s]) return;
  for(const f of ['x','y','uid','tid','pick','id','n']) if(a[f]!==undefined&&!Number.isInteger(a[f])) return;   // malformed (or tampered) action
  const T=a.t;
  if(NET.host&&NET.humans[s]) markSeen(s);
  if(T==='endturn'){ if(NET.on) log('sys', meta(s).name+' ends the turn.'); startTurn(nextAlive(s)); return; }
  if(T==='research'){ if(research(s,a.k)) refresh(); return; }
  if(T==='harvest'){ if(harvest(a.x,a.y,s)) refresh(); return; }
  if(T==='build'){ if(BUILDINGS[a.k]&&inb(a.x,a.y)&&build(s,a.x,a.y,a.k)) refresh(); return; }
  if(T==='develop'){ if(develop(s,a.x,a.y)) refresh(); return; }
  if(T==='power'){ if(usePower(s)) refresh(); return; }
  if(T==='dip'){ if(dipAction(s,a)) refresh(); return; }
  if(T==='reward'){ if(applyReward(s,a.x,a.y,a.pick)) refresh(); return; }
  if(T==='train'){
    const k=a.k;
    if(!UNIT_TYPES[k]||!inb(a.x,a.y)||!unitUnlocked(s,k)||armySize(s)>=armyCap(s)) return;
    const c=tileAt(a.x,a.y).city;
    const sea=UNIT_TYPES[k].naval?coastSpot(a.x,a.y):null;
    if(!c||c.owner!==s||(UNIT_TYPES[k].naval?!sea:unitAt(a.x,a.y))) return;
    const cost=unitCost(s,k);
    if(stars[s]<cost) return;
    stars[s]-=cost;
    spawn(s,k,sea?sea.x:a.x,sea?sea.y:a.y);
    const nu=units[units.length-1]; nu.moved=true; nu.attacked=true;
    if(s===MYSIDE) sfx.deploy();
    if(NET.on) log(s, meta(s).name+' deploys '+UNIT_TYPES[k].name+'.');
    else log(s, UNIT_TYPES[k].name+' deployed.');
    refresh(); return;
  }
  const u=byId(a.uid);
  if(!u||u.owner!==s) return;
  if(T==='hold'){ if(!u.attacked){ u.held=!u.moved; u.waited=true; u.moved=true; u.attacked=true; refresh(); } return; }
  if(T==='promote'){ if(promote(u)) refresh(); return; }
  if(T==='capture'){ if(captureCity(u)) refresh(); return; }
  if(T==='board'){
    const c=byId(a.tid);
    if(!c||!boardable(u).includes(c)) return;
    units=units.filter(q=>q!==u);
    c.cargo={...u, x:c.x, y:c.y, moved:true, attacked:true};
    fx.popup(c.x,c.y,'ABOARD','#8fd89a'); if(s===MYSIDE) sfx.move();
    log(s, UNIT_TYPES[u.type].name+' boards the Landing Craft.');
    refresh(); return;
  }
  if(T==='unload'){
    if(!inb(a.x,a.y)||!unloadSpots(u).some(p=>p.x===a.x&&p.y===a.y)) return;
    const p=u.cargo; u.cargo=null; u.unloaded=turn;
    p.x=a.x; p.y=a.y; p.moved=true; p.attacked=true;
    units.push(p);
    if(tileAt(a.x,a.y).ruin) openDrop(p,a.x,a.y);
    fx.popup(a.x,a.y,'ASHORE','#8fd89a'); if(s===MYSIDE) sfx.deploy();
    log(s, UNIT_TYPES[p.type].name+' lands.');
    refresh(); return;
  }
  if(T==='move'){
    if(u.moved||u.attacked||!inb(a.x,a.y)||unitAt(a.x,a.y)) return;
    if(!reachable(u).has(key(a.x,a.y))) return;
    moveUnit(u,a.x,a.y); refresh(); return;
  }
  if(T==='atk'){
    const d=byId(a.tid);
    if(!d||u.attacked||!attackTargets(u).includes(d)) return;
    if(NET.on&&s!==MYSIDE&&!isAI(s)&&!sightOf(s)[d.y][d.x]) return;   // a remote player can't hit what they can't see
    attack(u,d); refresh(); return;
  }
}

