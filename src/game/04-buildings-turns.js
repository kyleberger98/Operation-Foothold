/* Buildings
   Built on a tile of your territory. Farms, Lumber Camps and Quarries grow the city once and stay.
   Ports, Factories and Markets add stars every turn. A building serves whoever holds the territory. */
const BUILDINGS={
  FARM:   {key:'FARM',    name:'Farm',        on:'plains',   cost:5,  pop:2, req:null,    icon:'crop', desc:'Fields and a barn that give the city +2 pop.'},
  CAMP:   {key:'CAMP',    name:'Lumber Camp', on:'forest',   cost:3,  pop:1, req:null,    icon:'house', desc:'A sawmill in the woods that adds +1 pop to the city. The forest still gives cover.'},
  QUARRY: {key:'QUARRY',  name:'Quarry',      on:'mountain', cost:5,  pop:2, req:'MINING',icon:'ore',  desc:'Cuts stone from the mountain to give the city +2 pop.'},
  PORT:   {key:'PORT',    name:'Port',        on:'water',    cost:6,  pop:1, inc:1, req:'NAVAL', icon:'oil', desc:'A trading jetty that adds +1 pop to the city and earns +1\u2605 every turn.'},
  FACTORY:{key:'FACTORY', name:'Factory',     on:'plains',   cost:8,  pop:1, req:'LOGI',  icon:'wall', per:['FARM','CAMP','QUARRY'], one:true, desc:'+1\u2605 every turn for each Farm, Lumber Camp or Quarry next to it (up to 4), and +1 pop. One per city.'},
  MARKET: {key:'MARKET',  name:'Market',      on:'plains',   cost:10, pop:0, req:'URBAN', icon:'star', per:'any', one:true, desc:'+1\u2605 every turn for each building next to it (up to 4). One per city.'},
};
const BUILD_ORDER=['FARM','CAMP','QUARRY','PORT','FACTORY','MARKET'];
function bldNeighbours(x,y){ const out=[]; for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){ if((dx||dy)&&inb(x+dx,y+dy)&&tileAt(x+dx,y+dy).b) out.push(tileAt(x+dx,y+dy).b); } return out; }
function bldYield(x,y){
  const b=BUILDINGS[tileAt(x,y).b]; if(!b) return 0;
  let n=b.inc||0;
  if(b.per){ const nb=bldNeighbours(x,y).filter(k=>b.per==='any'||b.per.includes(k)).length; n+=Math.min(4,nb); }
  return n*(mod('rich')?2:1);
}
function buildingIncome(s, tg){
  let n=0; tg=tg||null;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){ if(!map[y][x].b) continue; tg=tg||terrGrid(); if(tg[y][x]===s) n+=bldYield(x,y); }
  return n;
}
/* why side s can't put building k on (x,y) right now ('' = it can) */
const bldCost=(s,k)=>{ const f=meta(s).faction; return Math.max(1, BUILDINGS[k].cost-(f.unitDiscount||0)-(k==='FARM'?(f.farmDiscount||0):0)); };   // Crimson builds cheaper, Verdant farms cheaper
function buildBlock(s,x,y,k){
  const b=BUILDINGS[k], t=inb(x,y)?tileAt(x,y):null;
  if(!b||!t) return 'not here';
  if(t.terrain!==b.on) return 'needs '+b.on;
  if(t.city||t.resource||t.ruin||t.b) return t.b?'already built':'tile in use';
  if(terrGrid()[y][x]!==s) return 'outside your territory';
  if(b.req&&!hasTech(s,b.req)) return 'research '+TECHS[b.req].name;
  const rc=ownCityNear(x,y,s,false);
  if(!rc) return 'no city nearby';
  if(b.pop&&!b.inc&&!b.per&&rc.city.level>=MAX_LEVEL) return 'its city is fully grown';
  if(b.one){ const r=rc.city.border||1; for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){ const q=inb(rc.x+dx,rc.y+dy)&&tileAt(rc.x+dx,rc.y+dy); if(q&&q.b===k) return 'one '+b.name+' per city'; } }
  if(stars[s]<bldCost(s,k)) return 'not enough stars';
  return '';
}
function build(s,x,y,k){
  if(buildBlock(s,x,y,k)) return false;
  const b=BUILDINGS[k], t=tileAt(x,y);
  stars[s]-=bldCost(s,k); t.b=k;
  const rc=ownCityNear(x,y,s,false), c=rc&&rc.city;
  let grew=0;
  const popGain=b.pop;
  if(c&&b.pop&&c.level<MAX_LEVEL) grew=addPop(c,popGain).length;
  addBuildingDecor(x,y);
  fx.popup(x,y,b.name.toUpperCase(),'#8fd89a'); fx.shock(x,y,0x8fd89a);   // each screen checks its own sight
  if(s===MYSIDE) sfx.harvest();
  const who=NET.on?meta(s).name+' builds':(s===MYSIDE?'You build':'Enemy builds');
  if(s===MYSIDE||NET.on) log(s, `${who} a ${b.name}${b.pop?': +'+popGain+' pop':''}${grew?', and the '+(c.capital?'HQ':'city')+' grew to level '+c.level:''}.`);
  if(grew&&c) log(s, `${c.capital?'HQ':'City'} grew to level ${c.level}: income is up.${s===MYSIDE?' Pick a reward.':''}`);
  return true;
}
/* what the computer would most like to build this turn: growth while cities can grow, then income */
function aiBuildPick(me){
  const tg=terrGrid(), opts=[];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    if(tg[y][x]!==me) continue;
    const t=tileAt(x,y); if(t.b||t.city||t.resource||t.ruin) continue;
    for(const k of BUILD_ORDER){
      const b=BUILDINGS[k]; if(t.terrain!==b.on||(b.req&&!hasTech(me,b.req))) continue;
      if(buildBlock(me,x,y,k)&&buildBlock(me,x,y,k)!=='not enough stars') continue;
      let v=0;
      const rc=ownCityNear(x,y,me,false), grows=rc&&rc.city.level<MAX_LEVEL;
      if(b.pop&&grows) v+=b.pop*1.2;
      if(b.inc) v+=b.inc*2;
      if(b.per){ const nb=Math.min(4,bldNeighbours(x,y).filter(q=>b.per==='any'||b.per.includes(q)).length); if(nb<2) continue; v+=nb*2; }
      if(v<=0) continue;
      opts.push({x,y,k,score:v/bldCost(me,k)});
    }
  }
  opts.sort((a,b)=>b.score-a.score);
  return opts[0]||null;
}
/* a resource belongs to the territory (3x3) of an adjacent city */
function ownCityNear(x,y,owner,growing){
  let best=null, bd=9;
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    const nx=x+dx, ny=y+dy;
    if(!inb(nx,ny)) continue;
    const c=tileAt(nx,ny).city, d=Math.max(Math.abs(dx),Math.abs(dy));
    if(c&&c.owner===owner&&d<=(c.border||1)&&d<bd&&(!growing||c.level<MAX_LEVEL)){ best={x:nx,y:ny,city:c}; bd=d; }
  }
  return best;
}
const BARRACKS_MAX=3;
const developCost=c=>c.level>=MAX_LEVEL?20:Math.max(2,4+2*c.level-(c.owner&&playerMeta[c.owner]?(meta(c.owner).faction.devDiscount||0):0));
const canDevelop=c=>c.level<MAX_LEVEL||(c.bk||0)<BARRACKS_MAX;
function develop(s,x,y){
  const c=inb(x,y)?tileAt(x,y).city:null;
  if(!c||c.owner!==s||!canDevelop(c)||c.dev===turn||stars[s]<developCost(c)) return false;
  stars[s]-=developCost(c);
  if(c.level>=MAX_LEVEL){   // fully grown: barracks raise the army limit instead
    c.dev=turn; c.bk=(c.bk||0)+1;
    fx.popup(x,y,'+1 ARMY','#8fd89a');
    if(s===MYSIDE) sfx.deploy();
    return true;
  }
  c.dev=turn;
  const gained=addPop(c,1);
  fx.popup(x,y,'+1 POP','#8fd89a');
  if(gained.length){
    fx.popup(x,y,'LEVEL '+c.level+'!','#f0b35c');
    if(s===MYSIDE) sfx.level();
    log(s, `${c.capital?'HQ':'City'} grew to level ${c.level}: income is up.${s===MYSIDE?' Pick a reward.':''}`);
  } else if(s===MYSIDE) sfx.harvest();
  return true;
}
function armySize(s){ return units.filter(u=>u.owner===s).length+units.filter(u=>u.owner===s&&u.cargo).length; }
/* an open water tile next to a coastal city, where its ships are launched */
function waterShare(){ let w=0; for(let y=0;y<H;y++)for(let x=0;x<W;x++) if(tileAt(x,y).terrain==='water') w++; return w/(W*H); }
function coastSpot(x,y){
  for(const [dx,dy] of [[0,1],[1,0],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
    const nx=x+dx, ny=y+dy;
    if(inb(nx,ny)&&tileAt(nx,ny).terrain==='water'&&!unitAt(nx,ny)) return {x:nx,y:ny};
  }
  return null;
}
const coastal=(x,y)=>[[0,1],[1,0],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]].some(([dx,dy])=>inb(x+dx,y+dy)&&tileAt(x+dx,y+dy).terrain==='water');
/* empty friendly landing craft next to a tile this land unit can reach, so it could board this turn */
function boardable(u){
  if(naval(u)||UNIT_TYPES[u.type].fly||u.moved||u.attacked) return [];
  const spots=[{x:u.x,y:u.y},...[...reachable(u).values()].filter(p=>!p.zoc)];   // boarding is one more step, so not from a tile held by an enemy
  return units.filter(c=>c.owner===u.owner&&UNIT_TYPES[c.type].carry&&!c.cargo&&spots.some(p=>cheb(p,c)<=1));
}
/* land tiles next to a loaded craft where its passenger can step ashore */
function unloadSpots(c){
  if(!c.cargo||c.unloaded===turn) return [];
  const out=[];
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const x=c.x+dx, y=c.y+dy;
    if((dx||dy)&&inb(x,y)&&!unitAt(x,y)&&passable(c.cargo,x,y)&&!treatyLand(c.owner,x,y)) out.push({x,y});
  }
  return out;
}
function armyCap(s){ let n=hasTech(s,'LOGI')?2:0; map.flat().forEach(t=>{ if(t.city&&t.city.owner===s) n+=t.city.level+1+(t.city.bk||0)+(t.city.cmd?2:0); }); return n; }
function harvest(x,y,owner){
  const t=tileAt(x,y);
  if(!t.resource) return false;
  if(!resUnlocked(owner,t.resource)) return false;
  const rc=ownCityNear(x,y,owner,true);
  if(!rc||rc.city.level>=MAX_LEVEL) return false;
  const r=RES_TYPES[t.resource];
  const hc=harvestCost(owner,t.resource);
  if(stars[owner]<hc) return false;
  stars[owner]-=hc;
  t.resource=null;
  removeResourceDecor(x,y);
  const c=rc.city;
  const grew=addPop(c, r.pop+(r===RES_TYPES.CROP?(meta(owner).faction.cropBonus||0):0)).length;
  const who=NET.on?meta(owner).name+' harvests':(owner===MYSIDE?'You harvest':'Enemy harvests');
  fx.popup(x,y,'+'+r.pop+' POP','#8fd89a');
  if(owner===MYSIDE) sfx.harvest();
  log(owner, `${who} ${r.name} (+${r.pop} pop).`);
  if(grew){
    fx.popup(rc.x,rc.y,'LEVEL '+c.level+'!','#f0b35c');
    fx.shock(rc.x,rc.y,0x8fd89a);
    if(owner===MYSIDE) sfx.level();
    log(owner, `${c.capital?'HQ':'City'} grew to level ${c.level}: income is up.${owner===MYSIDE?' Pick a reward.':''}`);
  }
  return true;
}
function turnHead(s){
  let h='Your turn \u00b7 turn '+turn+' \u00b7 +'+income(s)+'\u2605 income';
  const lim=turnLimit();
  if(lim){
    const rk=turnOrder.filter(x=>alive[x]).sort((a,b)=>scoreOf(b)-scoreOf(a)).indexOf(s);
    h+='\nScore '+scoreOf(s)+' \u00b7 '+['1st','2nd','3rd','4th'][rk]+
      (turn>=lim-4?' \u00b7 '+(turn===lim?'final turn!':(lim-turn+1)+' turns left'):'');
  }
  return h;
}
/* the notice at the start of your turn: income, what happened during the enemy turn, hints */
function myTurnNotices(){
  const s=MYSIDE;
  if(turnSnap){
    let hits=0, dmg=0, lost=0; recapAt=null;
    for(const [id,hp] of turnSnap.hp){
      const q=units.find(z=>z.id===id);
      if(!q) lost++;
      else if(q.hp<hp){ hits++; dmg+=hp-q.hp; fx.shock(q.x,q.y,0xe8625a); if(!recapAt) recapAt={x:q.x,y:q.y}; }
    }
    const cl=turnSnap.cities-cityCount(s);
    const parts=[];
    if(hits) parts.push(hits+' unit'+(hits>1?'s':'')+' hit (\u2212'+dmg+' HP)');
    if(lost) parts.push(lost+' unit'+(lost>1?'s':'')+' lost');
    if(cl>0) parts.push(cl+' cit'+(cl>1?'ies':'y')+' lost');
    if(parts.length) turnNotes.push({i:'warn', c:'#ff8a7a', t:parts.join(' \u00b7 ')+(recapAt?' (tap to look)':'')});
    turnSnap=null;
  }
  {
    const cap=units.filter(u=>u.owner===s&&canCapture(u)).length;
    if(cap) turnNotes.push({i:'flag', c:'#8fd89a', t:cap===1?'A unit can capture a city':cap+' units can capture cities'});
  }
  if(!blockedHint){
    let own=0, blocked=0;
    map.flat().forEach((t,i)=>{ if(t.city&&t.city.owner===s){ own++; const q=unitAt(i%W,Math.floor(i/W)); if(q&&q.owner===s) blocked++; } });
    if(own&&blocked===own&&stars[s]>=unitCost(s,'INF')&&armySize(s)<armyCap(s)){
      blockedHint=true;
      turnNotes.push({i:'city', t:'Your cities are occupied, so move a unit off one to recruit'});
    }
  }
  if(turn>=3&&stars[s]>=5) setTimeout(()=>{ if(!(hintGate()&&!hintMem.farm&&farmSpot())) tipOnce('build','Tap an empty tile inside your borders to build. Farms and Lumber Camps grow your city, and Factories, Markets and Ports earn stars every turn.'); },1800);
  { const n=dip.offers.filter(o=>o.to===s&&alive[o.from]).length; if(n) turnNotes.push({i:'hand', c:'#b9a4ff', t:n+' diplomatic offer'+(n>1?'s':'')+' waiting'}); }
  if(mx.ad){ const w=mx.ad.s; turnNotes.push({i:'star', t:'Supply drop lands '+(mx.ad.at>turn?'next turn':w&&alive[w]&&w!==s?'at the start of '+meta(w).name+'\u2019s turn':'when your turn ends')+(recapAt?'':' (tap to look)')}); if(!recapAt) recapAt={x:mx.ad.x,y:mx.ad.y}; }
  if(mx.sd&&gameMode()==='conquest') turnNotes.push({i:'warn', t:'Stalemate: the top score wins after turn '+mx.sd+' unless an HQ falls'});
  { const at=recapAt, rows=turnNotes.map(r=>typeof r==='string'?{i:'info',t:r}:r);
    let sub='Turn '+turn;
    const lim=turnLimit();
    if(lim){ const rk=turnOrder.filter(x=>alive[x]).sort((a,b)=>scoreOf(b)-scoreOf(a)).indexOf(s);
      sub+=' \u00b7 '+['1st','2nd','3rd','4th'][rk]+' \u00b7 '+scoreOf(s)+' pts'+(turn>=lim-4?' \u00b7 '+(turn===lim?'final turn!':(lim-turn+1)+' left'):''); }
    const html=`<div class="thd"><b>${hotOn()?esc(pname(s)):'Your turn'}</b><span>${sub}</span><em>+${income(s)}\u2605</em></div>`+
      rows.map(r=>`<div class="trow" style="--rc:${r.c||'var(--amber)'}"><i>${svgIcon(r.i)}</i>${esc(r.t)}</div>`).join('');
    note({turn:true, html, color:meta(s).css, life:rows.length?5200+900*rows.length:2600, onTap:at?()=>panTo(at.x,at.y):null}); }
  turnNotes.length=0;
}
const turnNotes=[];
let recapAt=null;   // hints gathered at the start of your turn, shown in one notice
/* when the device changes hands, swap to the next player's fog, camera and recap behind a curtain */
function handTo(s){
  exploredBy[MYSIDE]=explored;
  MYSIDE=s;
  explored=exploredBy[s]||Array.from({length:H},()=>Array(W).fill(false));
  stats={kills:tl(s).kills, losses:tl(s).losses};
  turnSnap=turnSnaps[s]||null; myCam=null; camGoal=null;
  sel=null; pendingAtk=null; undoStack.length=0;
  document.querySelectorAll('.toast').forEach(t=>t.remove());
  $('hoverTip').hidden=true;
  buildBoard();
  const cb=camBy[s];
  if(cb){ cam.target.copy(cb.t); cam.dist=cb.d; }
  else for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const c=tileAt(x,y).city;
    if(c&&c.capital&&c.owner===s) homeCam(x,y);
  }
  applyCam();
  showCurtain(s);
}
function showCurtain(s){
  curtainUp=true; hoGuard=performance.now()+450;
  const f=meta(s).faction;
  $('hoName').textContent=pname(s);
  $('hoFac').textContent=f.name; $('hoFac').style.color=f.css;
  $('handoff').style.setProperty('--fc', f.css);
  $('handoff').hidden=false;
}
/* Contested airdrops: from turn 10, every 5 or 6 turns, a rich supply drop lands on the land tile most evenly
   placed between the living HQs. It is announced and marked a turn ahead, and lands at the start of a random
   player's turn so no seat always gets the first grab. A unit standing there when it lands opens it. */
function dropSpot(){
  const hqs=[];
  map.forEach((r,y)=>r.forEach((t,x)=>{ if(t.city&&t.city.capital&&alive[t.city.owner]) hqs.push({x,y}); }));
  if(hqs.length<2) return null;
  const ds=hqs.map(landDist);
  let best=null, bs=1e9;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const t=tileAt(x,y);
    if(t.terrain==='water'||t.terrain==='mountain'||t.city||t.resource||t.ruin||t.b) continue;
    const d=ds.map(g=>g[y][x]), hi=Math.max(...d);
    if(hi>=1e9) continue;
    const sc=(hi-Math.min(...d))*3+hi+(unitAt(x,y)?2:0)+Math.random()*0.5;
    if(sc<bs){ bs=sc; best={x,y}; }
  }
  return best;
}
const DEADLINE_TURNS=40;
/* the last turn before the top score wins: Score attack, the Turn limit modifier, or a stalemate countdown */
function turnLimit(){
  if(gameMode()==='score') return SCORE_TURNS;
  const l=mod('deadline')?DEADLINE_TURNS:0;
  return mx.sd&&(!l||mx.sd<l)?mx.sd:l;
}
/* at the start of each player's turn, on the host: the announced airdrop lands when its turn comes */
function dropTick(s){
  if(!mx.ad||turn<mx.ad.at||(mx.ad.s&&mx.ad.s!==s&&alive[mx.ad.s])) return;
  {
    let {x,y}=mx.ad; const t=tileAt(x,y);
    if(t.city||t.resource||t.ruin||t.b){ const q=dropSpot(); if(q){ x=q.x; y=q.y; } else x=-1; }
    mx.ad=null; mx.adN=turn+5+rnd(2);
    if(x>=0){
      tileAt(x,y).ruin=true; tileAt(x,y).ad=1; addDropDecor(x,y);
      fx.shock(x,y,0xf0b35c);
      log('sys','A supply drop has landed near the centre.');
      const u=unitAt(x,y); if(u) openDrop(u,x,y);
    }
  }
}
/* once per round, on the host: airdrop announcements and the stalemate countdown */
function roundTick(){
  if(!mx.ad&&turn>=mx.adN-1&&!introOn()){
    const q=dropSpot(), live=turnOrder.filter(o=>alive[o]);
    if(q){
      mx.ad={x:q.x,y:q.y,at:turn+1,s:live[rnd(live.length)]};
      for(const s of turnOrder) if(alive[s]){ mapReveals.push({s,x:q.x,y:q.y,r:1});
        if(s===MYSIDE) revealAround(q.x,q.y,1);
        else if(exploredBy[s]) for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) if(inb(q.x+dx,q.y+dy)) exploredBy[s][q.y+dy][q.x+dx]=true; }
      log('sys','Supply drop inbound near the centre next turn.');
    } else mx.adN=turn+3;
  }
  // a conquest game with no HQ taken for 10 turns late on gets a deadline: the top score wins in 10 turns.
  // Small maps start the clock at turn 16 (outside the campaign and a new player's first games), so a game there is over by turn 25
  if(gameMode()==='conquest'&&!mx.sd&&turn>=(W>=15?60:W<=9&&!(gcfg||{}).campaign&&!introOn()?16:50)&&turn-mx.hq>=10){
    mx.sd=turn+9;
    log('sys','Stalemate: the top score wins after turn '+mx.sd+' unless an HQ falls.');
  }
}
function startTurn(s, first){
  side=s;
  if(hotOn()&&HOT.includes(s)&&s!==MYSIDE) handTo(s);
  if(pw.shield[s]&&--pw.shield[s]<=0) delete pw.shield[s];   // Hold the Line covers two rounds
  if(meta(s).faction.walls) map.flat().forEach(t=>{ if(t.city&&t.city.owner===s) t.city.walls=true; });
  if(s===MYSIDE&&!first&&myCam&&alive[MYSIDE]){ camGoal=myCam; myCam=null; }
  if(s===MYSIDE){ endGuard=performance.now()+700; setTimeout(()=>{ if(side===MYSIDE&&map) { computeVision(); wakeSentries(); refresh(); } },60); }
  turnCities[s]=cityCount(s);
  stars[s]+=isAI(s)?Math.round(income(s)*diff().inc):income(s);
  const medic=hasTech(s,'MEDIC'), hosp=hasTech(s,'HOSP'), htg=hosp?terrGrid():null;
  if(!first && (medic||hosp)){
    units.forEach(u=>{
      if(u.owner!==s || u.hp>=u.maxHp) return;
      let heal=0;
      const rested=(!u.moved && !u.attacked)||u.held;
      if(medic && rested) heal=healAmt(s);
      else if(medic && meta(s).faction.healOnMove && (!u.attacked||u.waited)) heal=2;   // Aegis patch up on the march
      if(hosp){ const c=tileAt(u.x,u.y).city; if(c&&c.owner===s) heal=Math.max(heal,5); else if(htg[u.y][u.x]===s) heal=Math.max(heal,2); }
      if(!heal) return;
      u.hp=Math.min(u.maxHp,u.hp+heal);
      if(s===MYSIDE||NET.on) fx.popup(u.x,u.y,'+'+heal,'#8fd89a');
    });
  }
  // Field Ambulances patch up the units around them
  if(!first) for(const a of units) if(a.owner===s&&UNIT_TYPES[a.type].medic) for(const u of units){
    if(u===a||u.owner!==s||u.hp>=u.maxHp||cheb(a,u)>1) continue;
    const h=Math.min(UNIT_TYPES[a.type].medic, u.maxHp-u.hp); u.hp+=h;
    if(s===MYSIDE||NET.on) fx.popup(u.x,u.y,'+'+h,'#8fd89a');
  }
  units.forEach(u=>{ if(u.owner===s){u.moved=false;u.attacked=false;u.held=false;u.waited=false;u.walked=false;} });
  if(s===turnOrder.find(x=>alive[x]) && !first){
    const lim=turnLimit();
    if(lim&&turn>=lim){ sel=null; mx.tu=1; endGame(scoreLeader()); return; }   // time is up: the top score wins
    if(campObjCheck(true)) return;
    turn++;   // counts on even after the player is knocked out
    roundTick();
  }
  if(!first) dropTick(s);
  dipTurn(s, s===turnOrder.find(x=>alive[x])&&!first);
  undoStack.length=0;   // undo never reaches back past the start of a turn
  if(NET.host&&NET.inGame) NET.turnStart(s);
  if(s===MYSIDE && !first && !gameOver){ if(curtainUp) noticesDue=true; else myTurnNotices(); }
  sel=null;
  refresh();
  if(!gameOver){
    if(NET.host){ NET.flushSoon(true); NET.hostSave(); }
    if(NET.isRemoteHuman(s)){ if(NET.host) log('sys','Awaiting orders from '+meta(s).name+'\u2026'); }
    else if(isAI(s)){ const g0=gen; setTimeout(()=>{ if(gen===g0) aiTurn(s); }, aiDelay(480)); }
  }
}

