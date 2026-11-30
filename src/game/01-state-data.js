function showFatal(title,msg){
  document.body.innerHTML=
    '<div style="max-width:560px;margin:80px auto;padding:28px;background:#161d18;border:1px solid #e8625a;'+
    'border-radius:12px;color:#d8e2d8;font-family:monospace;font-size:14px;line-height:1.7">'+
    '<b style="color:#e8625a;font-size:18px">'+title+'</b><br><br>'+msg+'</div>';
}
if(!window.THREE){
  showFatal('Gridline Command could not start',
    'The embedded 3D engine failed to initialize. The file may be corrupted. Download a fresh copy and try again.');
  throw new Error('THREE missing');
}

/*
   Game data and state, same rules as the 2D version
*/
let W=11, H=11;
const P='P';
let MYSIDE=P;   // side this device controls; not P for multiplayer guests
/* Pass-and-play shares one device between several people. HOT lists their sides; MYSIDE follows whoever's turn it is,
   and each player keeps their own fog, camera and turn recap. */
let HOT=[];
const hotOn=()=>HOT.length>1;
const pname=s=>hotOn()&&HOT.includes(s)?'Player '+(HOT.indexOf(s)+1):meta(s).name;
let exploredBy={}, camBy={}, turnSnaps={}, curtainUp=false, noticesDue=false, hoGuard=0;

/* Factions */
const FACTIONS={
  AEGIS:  {key:'AEGIS',  name:'Aegis Command',    color:0x5aa7e8, trim:0x2a5d96, css:'#5aa7e8',
           perk:'Veteran corps: starts with Field Medicine; Aegis units have +2 HP, heal 4 HP when they rest and 2 HP on turns they move without attacking.',
           startTech:'MEDIC', healBonus:1, hpBonus:2, healOnMove:true},
  CRIMSON:{key:'CRIMSON',name:'Crimson Pact',     color:0xe8625a, trim:0x8e3a35, css:'#e8625a',
           perk:'War economy: every unit and building costs 1\u2605 less, so Infantry costs 1\u2605 and Snipers cost 3\u2605. Stacks with Logistics.',
           unitDiscount:1, snpDiscount:1},
  SOLARIS:{key:'SOLARIS',name:'Solaris Syndicate',color:0xf0b35c, trim:0xa67424, css:'#f0b35c',
           perk:'Industrialists: starts with Mining; ore and oil harvests cost 1\u2605 less.',
           startTech:'MINING', harvestDiscount:1},
  GHOST:  {key:'GHOST',  name:'Ghost Division',   color:0xe65bc8, trim:0x99307f, css:'#e65bc8',
           perk:'Recon doctrine: vision range 3, and starts with Marksmanship.',
           startTech:'MARKS', vision:3},
  BASTION:{key:'BASTION',name:'Iron Bastion',     color:0xefe6cc, trim:0x8c8370, css:'#efe6cc',
           perk:'Fortress doctrine: every city you hold has City Walls (+50% defense), including your HQ from the very first turn, and Bastion starts with Fortification.',
           startTech:'FORT', walls:true},
  VERDANT:{key:'VERDANT',name:'Verdant Collective',color:0xc2fa2e, trim:0x5e8a2a, css:'#c2fa2e',
           perk:'Green revolution: crop harvests give +1 extra population.',
           cropBonus:1},
  TIDE:   {key:'TIDE',   name:'Tidewatch Rangers', color:0x22d3b0, trim:0x16806c, css:'#22d3b0',
           perk:'Wide intel: starts with Field Radio (+1 vision, villages revealed, richer supply drops).',
           startTech:['RADIO']},
};
/* Per-faction style blurb, 1-5 ratings and learning difficulty */
const FACTION_STYLE={
  AEGIS:  {style:'Outlast the enemy with units that heal every turn and carry extra HP.',           r:{Attack:3,Defense:4,Economy:2,Mobility:3,Intel:2}, learn:'Easy'},
  CRIMSON:{style:'Strike first and fast with cheap units and the hardest-hitting power.',      r:{Attack:5,Defense:2,Economy:3,Mobility:4,Intel:2}, learn:'Medium'},
  SOLARIS:{style:'Out-grow everyone with cheaper harvests, a cash windfall and long guns.',        r:{Attack:3,Defense:3,Economy:5,Mobility:2,Intel:2}, learn:'Easy'},
  GHOST:  {style:'See everything first with wide vision, drones and snipers.',   r:{Attack:4,Defense:2,Economy:2,Mobility:3,Intel:5}, learn:'Hard'},
  BASTION:{style:'Turtle up and grind behind walled cities and armoured Guardians.',                 r:{Attack:2,Defense:5,Economy:3,Mobility:2,Intel:2}, learn:'Easy'},
  VERDANT:{style:'Grow tall. Crops count double and forests hide ambushes.',    r:{Attack:3,Defense:3,Economy:4,Mobility:3,Intel:2}, learn:'Medium'},
  TIDE:   {style:'Move first and everywhere, with wide intel and hovercraft on water.', r:{Attack:3,Defense:2,Economy:2,Mobility:5,Intel:4}, learn:'Medium'},
};
function factionInfoHtml(k){
  const f=FACTIONS[k], st=FACTION_STYLE[k], fu=UNIT_TYPES[FACTION_UNIT[k]];
  const bars=st?'<div class="fstats">'+Object.entries(st.r).map(([n,v])=>'<span><i>'+n+'</i>'+'<b class="on"></b>'.repeat(v)+'<b></b>'.repeat(5-v)+'</span>').join('')+'</div>':'';
  return (st?'<div class="fstyle">'+st.style+' <em>'+st.learn+' to learn</em></div>'+bars:'')+
    '<div class="fp">'+f.perk+'</div>'+(f.power?'<div class="fpw"><b>Power: '+f.power.name+'.</b> '+f.power.desc+'</div>':'')+
    (fu?'<div class="fpw"><b>Unique unit: '+fu.name+'.</b> Needs '+TECHS[UNIT_REQ[fu.key]].name+'. '+fu.desc.replace(/^[^.]*only\. /,'')+'</div>':'');
}
/* factions whose colours read alike on the board are kept apart when the AI picks rivals */
const FACTION_CLASH={AEGIS:['TIDE'], TIDE:['AEGIS']};
/* commander powers: each faction has one, usable once per game on your own turn */
const POWERS={
  AEGIS:  {key:'triage',   name:'Field Triage',      desc:'Every unit you have is healed to full health.'},
  CRIMSON:{key:'assault',  name:'All-Out Assault',   desc:'For the rest of this turn your units deal double damage.'},
  SOLARIS:{key:'windfall', name:'Windfall',          desc:'Collect one and a half turns of income right now (at least 9\u2605, at most 30\u2605).'},
  GHOST:  {key:'ambush',   name:'Ambush',            desc:'For the rest of this turn your units deal +10% damage and enemies cannot return fire.'},
  BASTION:{key:'bulwark',  name:'Hold the Line',     desc:'For two rounds, your units take half damage.'},
  VERDANT:{key:'festival', name:'Harvest Festival',  desc:'Every city you hold gains +2 population. Fully grown cities pay 4\u2605 each instead.'},
  TIDE:   {key:'airdrop',  name:'Reinforcements',    desc:'A free unit lands at every city you hold: Infantry, or once you have Mechanized Warfare, Tanks at up to four cities.'},
};
for(const k in POWERS) FACTIONS[k].power=POWERS[k];
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pw0=()=>({used:{}, rage:{}, ghost:{}, shield:{}});
let pw=pw0();   // turn each side used its power, and the effects in force
const powerReady=s=>!mod('nopower')&&!!(playerMeta[s]&&meta(s).faction.power)&&pw.used[s]==null&&alive[s];
const shieldMul=o=>pw.shield[o]?0.5:1;
function usePower(s){
  if(!powerReady(s)) return false;
  const p=meta(s).faction.power;
  pw.used[s]=turn;
  const mine=units.filter(u=>u.owner===s);
  const cities=[];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&c.owner===s) cities.push({x,y,c}); }
  if(p.key==='triage'){
    for(const u of mine) if(u.hp<u.maxHp){ fx.popup(u.x,u.y,'+'+(u.maxHp-u.hp),'#8fd89a'); u.hp=u.maxHp; }
  } else if(p.key==='assault') pw.rage[s]=turn;
  else if(p.key==='ambush') pw.ghost[s]=turn;
  else if(p.key==='bulwark') pw.shield[s]=2;   // lasts until the second time your turn comes round
  else if(p.key==='windfall'){ const g=Math.min(30, Math.max(9, Math.round(income(s)*1.5))); stars[s]+=g; const h=cities.find(q=>q.c.capital)||cities[0]; if(h) fx.popup(h.x,h.y,'+'+g+'\u2605','#f0b35c'); }
  else if(p.key==='festival'){
    for(const q of cities){
      const c=q.c;
      if(c.level>=MAX_LEVEL){ stars[s]+=4; fx.popup(q.x,q.y,'+4\u2605','#f0b35c'); continue; }
      const gained=addPop(c,2);
      fx.popup(q.x,q.y,gained.length?'LEVEL '+c.level+'!':'+2 POP','#8fd89a');
    }
  } else if(p.key==='airdrop'){
    let n=0;
    for(const q of cities.sort((a,b)=>!!b.c.capital-!!a.c.capital)){
      const k=n<4&&hasTech(s,'MECH')?'TNK':'INF';   // Tanks at four cities at most, Infantry at the rest
      const spot=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]].map(([dx,dy])=>({x:q.x+dx,y:q.y+dy}))
        .find(t=>inb(t.x,t.y)&&!unitAt(t.x,t.y)&&!tileAt(t.x,t.y).ruin&&tileAt(t.x,t.y).terrain!=='water'&&tileAt(t.x,t.y).terrain!=='mountain'&&(!tileAt(t.x,t.y).city||(t.x===q.x&&t.y===q.y)));
      if(!spot) continue;
      spawn(s,k,spot.x,spot.y); n++; const nu=units[units.length-1]; nu.moved=true; nu.attacked=true;
      fx.popup(spot.x,spot.y,'REINFORCED','#8fd89a');
    }
  }
  for(const q of cities) fx.shock(q.x,q.y,meta(s).flag);
  if(s===MYSIDE) sfx.level();
  log(s, `Commander power: ${meta(s).name} uses ${p.name}.`);
  return true;
}
/* the computer uses its power when it counts (Easy rivals never do) */
function aiUsePower(me){
  if(!powerReady(me)||!diff().sharp||turn<4) return;
  const k=meta(me).faction.power.key, mine=units.filter(u=>u.owner===me);
  const foes=aiFoes(me,aiLook(me));   // only what it can see or saw lately
  const inRange=mine.filter(u=>attackTargets(u).length).length;   // units that can strike right now
  let hq=null; for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&c.capital&&c.owner===me) hq={x,y}; }
  const cornered=!!hq&&foes.some(e=>cheb(e,hq)<=2);
  let go=false;
  const hurt=mine.reduce((n,u)=>n+(u.maxHp-u.hp),0);
  if(k==='triage') go=hurt>=10;
  else if(k==='assault'||k==='ambush') go=inRange>=3||(inRange>=2&&mine.length<=4);
  else if(k==='windfall') go=income(me)>=20||(turn>=14&&income(me)>=12);   // 20 income pays the full 30 stars
  else if(k==='bulwark') go=mine.filter(u=>foes.some(e=>cheb(e,u)<=3)).length>=3;
  else if(k==='festival'||k==='airdrop') go=cityCount(me)>=3;
  if(go||(cornered&&mine.length&&(k!=='triage'||hurt>=8))) usePower(me);
}
let cfg={size:9, enemies:1, faction:'AEGIS', diff:'normal'};   // a new player's Quick play: a small map, one rival
/* AI difficulty settings
   inc: share of city income the AI collects; start: opening stars; train: units deployed per turn
   techs: techs researched per turn; every: researches only every Nth turn; reserve: stars kept before harvesting
   press: chance an idle unit marches on its targets instead of guarding; sharp: finishes off the weakest target
   betray: chance a turn to turn on a weak partner at least bratio times weaker */
const DIFFS={
  easy:  {name:'Easy',   note:'relaxed rivals',       inc:0.6, start:4, train:1,  techs:1, every:2, reserve:5, press:0.5, sharp:false, betray:0.08, bratio:3},
  normal:{name:'Normal', note:'a fair fight',         inc:0.8, start:5, train:2,  techs:1, every:1, reserve:3, press:0.8, sharp:true,  betray:0.25, bratio:2.2},
  hard:  {name:'Hard',   note:'a tough fight',        inc:1,   start:6, train:3,  techs:1, every:1, reserve:2, press:1,   sharp:true,  betray:0.45, bratio:1.8},
  brutal:{name:'Brutal', note:'rivals earn more',     inc:1.18, start:7, train:4, techs:1, every:1, reserve:2, press:1,   sharp:true,  betray:0.55, bratio:1.7},
  crazy: {name:'Crazy',  note:'rivals outbuild you',  inc:1.35, start:8, train:99, techs:2, every:1, reserve:1, press:1,   sharp:true,  betray:0.65, bratio:1.6},
};
/* map types and optional rule modifiers (chosen in Custom setup or by the online host) */
const MAP_TYPES={
  classic: {name:'Classic',   note:'mixed terrain',          water:0.11, mount:0.10, forest:0.19},
  highland:{name:'Highlands', note:'mountain passes',        water:0.06, mount:0.07, forest:0.15, ridges:true},
  woods:   {name:'Woodland',  note:'forests everywhere',     water:0.07, mount:0.08, forest:0.42, groves:true},
  river:   {name:'River',     note:'fords cross a river',    water:0.04, mount:0.08, forest:0.2, river:true},
  lakes:   {name:'Lakes',     note:'water splits the land',  water:0.08, mount:0.08, forest:0.18, lakes:true},
  sea:     {name:'Inland Sea', note:'a sea in the middle',     water:0.05, mount:0.09, forest:0.18, sea:true},
  mirror:  {name:'Mirrored',  note:'fair, symmetric map',    water:0.10, mount:0.10, forest:0.19, mirror:true},
};
const MODS={
  nofog:   {name:'No fog',         note:'the whole map is visible'},
  rich:    {name:'Double income',  note:'every city pays twice as much'},
  nopower: {name:'No powers',      note:'commander powers switched off'},
  scarce:  {name:'Scarce stars',   note:'cities pay half income'},
  fortress:{name:'Fortress world', note:'every city starts with walls'},
  barren:  {name:'Barren land',    note:'no stray resources or early supply drops'},
  deadline:{name:'Turn limit',     note:'top score wins after turn 40'},
};
const mapType=()=>MAP_TYPES[((gcfg||cfg).map)]||MAP_TYPES.classic;
const mod=k=>{ const m=(gcfg||cfg).mods; return !!(m&&m.includes(k)); };
let gcfg=null, blockedHint=false, mapReveals=[];   // settings of the game being played (the menu's cfg can change underneath it)
/* per-game match events: ad = airdrop announced for turn at, adN = turn the next one lands, hq = turn an HQ last fell,
   sd = stalemate deadline turn, tu = the game ended on time */
const mx0=()=>({ad:null, adN:10, hq:0, sd:0, tu:0});
let mx=mx0();
const diff=()=>DIFFS[(gcfg||cfg).diff]||DIFFS.normal;
/* A new player's first Quick play games (until INTRO_GAMES games are finished) leave things out: no airdrops, no diplomacy
   (every rival is simply at war), and the commander power button only shows up on turn INTRO_POWER_TURN. Set at launch. */
const INTRO_GAMES=2, INTRO_POWER_TURN=4;
let introNext=false;
const introOn=()=>!!(gcfg&&gcfg.intro);
const isAI=s=>s!==P && !HOT.includes(s) && !(NET.on&&NET.isHuman(s));
/* Diplomacy
   Every pair of factions is at war unless they ally or sign a peace that lasts PEACE_TURNS and can be renewed.
   Peace rules out attacks, captures and entering the other's territory. An alliance adds shared sight
   and passing through each other's units. When only allies remain, they share the victory. */
const PEACE_TURNS=10;
const dip0=()=>({rel:{}, offers:[], rep:{}, good:{}, last:{}, warn:{}, win:null, oid:1});
let dip=dip0();
const relKey=(a,b)=>a<b?a+'|'+b:b+'|'+a;
const relRec=(a,b)=>dip.rel[relKey(a,b)]||null;
function relOf(a,b){ if(a===b) return 'self'; const r=dip.rel[relKey(a,b)]; return r?r.s:'war'; }
const hostile=(a,b)=>!!a&&!!b&&a!==b&&relOf(a,b)==='war';
const friendly=(a,b)=>a===b||relOf(a,b)==='ally';
const peaceWith=s=>turnOrder.filter(o=>o!==s&&relOf(s,o)==='peace');
/* who controls each tile, by city borders; where they overlap the nearer city wins, as on the board */
function terrGrid(){
  const own=Array.from({length:H},()=>Array(W).fill(null)), dist=Array.from({length:H},()=>Array(W).fill(99));
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const c=tileAt(x,y).city; if(!c||!c.owner) continue;
    const r=c.border||1;
    for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){ const nx=x+dx, ny=y+dy; if(!inb(nx,ny)) continue;
      const d=Math.max(Math.abs(dx),Math.abs(dy)); if(d<dist[ny][nx]){ dist[ny][nx]=d; own[ny][nx]=c.owner; } }
  }
  return own;
}   // the host's own side and remote humans are people
let playerMeta={};      // side id -> {faction, name, body, trim, flag, css}
let enemySides=[];      // ['A1','A2',...]
let turnOrder=[];       // [P, ...enemySides]
let alive={};           // side -> bool
const NEUTRAL_FLAG=0x9aa3a0;
const meta=s=>playerMeta[s];
const $=id=>document.getElementById(id);
function unitCost(s,k){
  const f=meta(s).faction;
  const fd=(f.unitDiscount||0)+(k==='SNP'?(f.snpDiscount||0):0);
  return Math.max(fd?1:2, UNIT_TYPES[k].cost-fd-(hasTech(s,'LOGI')?1:0));   // Crimson's discount stacks with Logistics
}
function harvestCost(s,res){ return Math.max(2, RES_TYPES[res].cost-(meta(s).faction.harvestDiscount||0)-(hasTech(s,'DRILL')?1:0)); }
function healAmt(s){ return 3+(meta(s).faction.healBonus||0); }
/* faction-aware attack range (Ghost snipers reach 3) */
function uRange(u){
  return UNIT_TYPES[u.type].range
    + (u.type==='SNP'&&!u.walked&&meta(u.owner).faction.overwatch?1:0)
    + ((u.type==='ART'||u.type==='AA')&&hasTech(u.owner,'FWDOBS')?1:0)
    + ((u.type==='ART'||u.type==='AA')&&hasTech(u.owner,'SAT')?1:0);
}
function visionR(s){ return (meta(s).faction.vision||2)+(hasTech(s,'RADIO')?1:0); }
/* tech-adjusted unit stats */
function uAtk(u){
  const t=u.type, o=u.owner;
  let a=UNIT_TYPES[t].atk;
  if(t==='HEL'&&hasTech(o,'TURBO')) a+=1;
  if(UNIT_TYPES[t].naval&&hasTech(o,'FLEET')) a+=1;
  return a;
}
function uDef(u){
  const home=inb(u.x,u.y)&&tileAt(u.x,u.y).city&&tileAt(u.x,u.y).city.owner===u.owner;
  const t=u.type, o=u.owner;
  return UNIT_TYPES[t].def + (t==='TNK'&&hasTech(o,'MECH')?1:0) + ((t==='TNK'||t==='ART'||t==='AA')&&hasTech(o,'ARMOR')?2:0) + (t==='INF'&&hasTech(o,'DRILLS')?1:0)
    + (t==='HEL'&&hasTech(o,'AVIA')?1:0) + (home&&hasTech(o,'CIVDEF')?1:0);
}
function uMove(u){ return UNIT_TYPES[u.type].move + (u.type==='HEL'&&hasTech(u.owner,'TURBO')?1:0) + (u.type==='INF'?(meta(u.owner).faction.infMove||0):0)
  + (u.type==='ART'&&hasTech(u.owner,'SPG')?1:0) + (UNIT_TYPES[u.type].naval&&hasTech(u.owner,'NAVAL')?1:0); }
/* artillery can't move and fire on the same turn unless its owner has Self-Propelled Guns */
function siegeLocked(u){ return !!UNIT_TYPES[u.type].siege && u.moved && !(u.type==='ART'&&hasTech(u.owner,'SPG')); }
function cityIncome(c){ const o=c.owner;
  const v=((c.capital?2:1)+c.level+(c.bonus||0)+(o&&hasTech(o,'URBAN')?(c.level>=3?2:1):0))*(mod('rich')?2:1);
  return mod('scarce')?Math.ceil(v/2):v; }
/* cities travel through saves and the network in this compact form */
const packCity=c=>c?{o:c.owner,cap:!!c.capital,l:c.level,p:c.pop,rw:c.rw&&c.rw.length?c.rw:0,wa:c.walls?1:0,bd:c.border||0,bn:c.bonus||0,sc:c.scout?1:0,dv:c.dev||0,bk:c.bk||0,cm:c.cmd?1:0}:0;
const unpackCity=o=>o?{owner:o.o,capital:!!o.cap,level:o.l,pop:o.p,rw:o.rw||[],walls:!!o.wa,border:o.bd||1,bonus:o.bn||0,scout:!!o.sc,dev:o.dv||0,bk:o.bk||0,cmd:!!o.cm}:null;
const fmtStat=v=>Math.round(v*10)/10;
function nextAlive(cur){
  const i=turnOrder.indexOf(cur);
  for(let k=1;k<=turnOrder.length;k++){
    const s=turnOrder[(i+k)%turnOrder.length];
    if(alive[s]) return s;
  }
  return cur;
}
let visNow=[];   // tiles in sight right now; explored ground you can't currently see keeps its terrain but hides enemy units
function visXY(x,y){ return !!(visNow&&visNow[y]&&visNow[y][x]); }
const UNIT_TYPES={
  INF:{key:'INF', name:'Infantry',   cost:2, hp:10, atk:2, def:2, move:1, range:1, fly:false, desc:'Cheap, dependable riflemen.'},
  SNP:{key:'SNP', name:'Sniper',     cost:5, hp:8,  atk:3, def:1, move:1, range:2, fly:false, desc:'Strikes from 2 tiles. +25% damage vs Infantry; armor shrugs it off.'},
  TNK:{key:'TNK', name:'Tank',       cost:7, hp:16, atk:4, def:3, move:2, range:1, fly:false, desc:'Heavy armor. Fast, and takes far less damage from Snipers.'},
  ART:{key:'ART', name:'Artillery',  cost:9, hp:10,  atk:5, def:1, move:1, range:3, fly:false, siege:true, splash:0.5, desc:'Fires at range 3. Its blast also hits enemies next to the target for 50% damage. Cannot move and fire on the same turn.'},
  AA: {key:'AA',  name:'Flak Battery', cost:4, hp:12, atk:2, def:2, move:1, range:2, fly:false, desc:'Anti-air guns that strike from 2 tiles. +75% damage vs Helicopters, and shrugs off their return fire.'},
  HEL:{key:'HEL', name:'Helicopter', cost:8, hp:14, atk:3, def:2, move:3, range:1, fly:true, desc:'Flies over water and mountains. +75% damage vs Tanks, and their guns can barely track it.'},
};
/* one unit only its own faction can train */
Object.assign(UNIT_TYPES,{
  AMB:{key:'AMB', name:'Field Ambulance', faction:'AEGIS',   cost:5, hp:12, atk:1, def:2, move:2, range:1, fly:false, medic:4,
       desc:'Aegis only. At the start of your turn it heals every friendly unit next to it by 4 HP.'},
  SHK:{key:'SHK', name:'Shock Troops',    faction:'CRIMSON', cost:5, hp:10, atk:3, def:1, move:2, range:1, fly:false, blitz:true,
       desc:'Crimson only. Fast assault infantry that can capture a city on the same turn it moves in.'},
  MRT:{key:'MRT', name:'Mortar Truck',    faction:'SOLARIS', cost:6, hp:8, atk:4, def:1, move:2, range:2, fly:false,
       desc:'Solaris only. A cheap gun truck that strikes from 2 tiles and, unlike Artillery, can move and fire in the same turn.'},
  DRN:{key:'DRN', name:'Recon Drone',     faction:'GHOST',   cost:4, hp:6,  atk:2, def:1, move:4, range:1, fly:true, sight:2,
       desc:'Ghost only. Flies 4 tiles and sees 2 tiles further than other units, so it can spot targets for your Snipers and Artillery.'},
  GRD:{key:'GRD', name:'Guardian',        faction:'BASTION', cost:5, hp:18, atk:3, def:4, move:1, range:1, fly:false, aura:1.3,
       desc:'Bastion only. A slow wall of armour that gives friendly units next to it +30% defense.'},
  STK:{key:'STK', name:'Forest Stalker',  faction:'VERDANT', cost:4, hp:12, atk:3, def:2, move:2, range:1, fly:false, forestAtk:1.5,
       desc:'Verdant only. Strikes 50% harder when it attacks from a forest.'},
  HOV:{key:'HOV', name:'Hovercraft',      faction:'TIDE',    cost:6, hp:10, atk:3, def:2, move:3, range:1, fly:false, hover:true,
       desc:'Tidewatch only. Skims over water as easily as land (but not mountains).'},
});
/* navy units, built at coastal cities onto an open water tile next to the city */
Object.assign(UNIT_TYPES,{
  PTB:{key:'PTB', name:'Patrol Boat',   naval:true, cost:5,  hp:10, atk:3, def:2, move:3, range:1, fly:false,
       desc:'Fast, cheap gunboat for scouting the coast and raiding other boats. Sails water only.'},
  LND:{key:'LND', name:'Landing Craft', naval:true, cost:4,  hp:10, atk:0, def:2, move:3, range:0, fly:false, carry:1,
       desc:'Unarmed. Carries one land unit across water. Move a unit onto it to board, then tap Unload next to the shore.'},
  DST:{key:'DST', name:'Destroyer',     naval:true, cost:9,  hp:16, atk:4, def:3, move:3, range:2, fly:false,
       desc:'Strikes from 2 tiles and hits other ships 50% harder. Sails water only.'},
  BTL:{key:'BTL', name:'Battleship',    naval:true, cost:14, hp:24, atk:6, def:4, move:2, range:3, fly:false,
       desc:'Heavy guns with a range of 3 that shell coastal cities and anything on the shore. Sails water only.'},
});
const NAVAL_KEYS=['PTB','LND','DST','BTL'];
const naval=u=>!!(u&&UNIT_TYPES[u.type]&&UNIT_TYPES[u.type].naval);
const FACTION_UNIT={AEGIS:'AMB', CRIMSON:'SHK', SOLARIS:'MRT', GHOST:'DRN', BASTION:'GRD', VERDANT:'STK', TIDE:'HOV'};
const TRAIN_ORDER=['INF','AMB','SHK','MRT','DRN','GRD','STK','HOV','SNP','TNK','ART','AA','HEL','PTB','LND','DST','BTL'];
const RES_TYPES={
  CROP:{key:'CROP', name:'Crops',       cost:2, pop:1, desc:'Farmland. Harvest to grow the adjacent city.'},
  ORE: {key:'ORE',  name:'Ore Deposit', cost:4, pop:2, desc:'Rich minerals. A big boost to city growth.'},
  OIL: {key:'OIL',  name:'Oil Field',   cost:6, pop:3, desc:'Crude oil. The biggest growth boost for the adjacent city.'},
};
const MAX_LEVEL=5;
const popNeed=c=>2*c.level;   // population that fills the bar to the next level
/* add population to a city; returns the levels it gained, each queued as a reward */
function addPop(c,n){
  const gained=[];
  if(c.level>=MAX_LEVEL) return gained;
  c.pop+=n;
  while(c.level<MAX_LEVEL&&c.pop>=popNeed(c)){ c.pop-=popNeed(c); c.level++; gained.push(c.level); }
  if(c.level>=MAX_LEVEL) c.pop=0;
  if(gained.length) c.rw=(c.rw||[]).concat(gained);
  return gained;
}

