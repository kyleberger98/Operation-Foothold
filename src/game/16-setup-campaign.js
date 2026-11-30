/* Title screen and custom game */
const CFG_KEY='foothold-cfg';
try{
  const c=JSON.parse(localStorage.getItem(CFG_KEY)||'null');
  if(c&&FACTIONS[c.faction]) cfg={size:[9,11,13,15].includes(+c.size)?+c.size:9, enemies:Math.min(3,Math.max(1,+c.enemies||1)), faction:c.faction, diff:DIFFS[c.diff]?c.diff:'normal', mode:c.mode==='score'?'score':'conquest',
    hot:Math.min(4,Math.max(1,+c.hot||1)), hotFac:Array.isArray(c.hotFac)?c.hotFac.filter(f=>FACTIONS[f]).slice(0,3):[]};
}catch(e){}
function saveCfg(){ try{ localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); }catch(e){} }
function setupView(v){
  $('setupInner').classList.toggle('home', v==='home');
  $('homePane').style.display=v==='home'?'':'none';
  $('soloPane').style.display=v==='solo'?'':'none';
  $('mpPane').style.display=v==='mp'?'':'none';
  $('campPane').style.display=v==='camp'?'':'none';
  $('profilePane').style.display=v==='profile'?'':'none';
  if(v==='profile') renderProfile();
  if(v==='camp'){ renderCampaign(); tipOnce('campaign','In the campaign you attack regions next to yours, marked with a dashed ring. Each card shows the battle\u2019s objective. Perks from your neighbouring regions help you. A capital can only be attacked once you hold two regions next to it and it holds none of them.'); }
}
const SIZE_NAME={9:'small',11:'standard',13:'large',15:'huge'};
/* Campaign
   A random region map. Only region ownership carries over between battles; each battle is a normal game. */
const CAMP_KEY='foothold-campaign';
const CAMP_TERRAIN={classic:'Plains', highland:'Highlands', woods:'Woodland', lakes:'Lakes', sea:'Coast'};
/* every region gives one perk in battles fought next to it. You get your bordering regions' perks, the defender gets
   theirs plus the contested region's own */
const CAMP_BONUS={
  stars: {name:'Supply depot',      icon:'\u2605', desc:'+3 starting stars'},
  tech:  {name:'Research station',  icon:'\u269b', desc:'a free starting tech'},
  vet:   {name:'Veteran garrison',  icon:'\u2694', desc:'an extra veteran Infantry at the HQ'},
  walls: {name:'Fortress',          icon:'\u26ca', desc:'City Walls on the HQ'},
  income:{name:'Factory town',      icon:'\u2699', desc:'+1\u2605 income at the HQ'},
  scout: {name:'Watchtower',        icon:'\u25ce', desc:'the HQ sees 4 tiles'},
};
const CAMP_TECHS=['MARKS','MINING','MEDIC','RADIO'];
const campBonusText=r=>{ const b=CAMP_BONUS[r.bonus]; return b?b.name+': '+(r.bonus==='tech'?'starts with '+TECHS[r.tech].name:b.desc):''; };
/* the perks each side brings to a battle over region r */
function campBonuses(c, r, me, enemy){
  const near=r.nb.map(k=>c.regions[k]);
  return {me:near.filter(q=>q.owner===me), enemy:[...near.filter(q=>q.owner===enemy), r]};
}
function campApplyBonuses(side, regs){
  let hq=null; for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const t=tileAt(x,y); if(t.city&&t.city.capital&&t.city.owner===side) hq={x,y,c:t.city}; }
  for(const r of regs){
    if(r.bonus==='stars') stars[side]+=3;
    else if(r.bonus==='tech'&&r.tech) tech[side].add(r.tech);
    else if(r.bonus==='walls'&&hq) hq.c.walls=true;
    else if(r.bonus==='income'&&hq) hq.c.bonus=(hq.c.bonus||0)+1;
    else if(r.bonus==='scout'&&hq) hq.c.scout=true;
    else if(r.bonus==='vet'&&hq){
      const spot=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1],[2,0],[0,2],[-2,0],[0,-2]].map(([dx,dy])=>({x:hq.x+dx,y:hq.y+dy}))
        .find(t=>inb(t.x,t.y)&&!unitAt(t.x,t.y)&&!tileAt(t.x,t.y).city&&!tileAt(t.x,t.y).ruin&&tileAt(t.x,t.y).terrain!=='water'&&tileAt(t.x,t.y).terrain!=='mountain');
      if(spot){ spawn(side,'INF',spot.x,spot.y); const u=units[units.length-1]; u.vet=true; u.kills=3; u.maxHp+=5; u.hp=u.maxHp; }
    }
  }
}
let campSel=null, campNewCfg={fac:'AEGIS', n:14, diff:'normal'};
function campLoad(){ try{ const c=JSON.parse(localStorage.getItem(CAMP_KEY)||'null'); return c&&c.v===1?c:null; }catch(e){ return null; } }
function campSave(c){ try{ if(c) localStorage.setItem(CAMP_KEY, JSON.stringify(c)); else localStorage.removeItem(CAMP_KEY); }catch(e){} }
function campRng(seed){ let a=seed>>>0; return ()=>{ a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const CAMP_W=100, CAMP_H=62;
/* smooth value noise for wobbly borders and coastlines */
function campNoise(seed){
  const h=(x,y)=>{ let n=(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(seed,1442695041))|0; n=Math.imul(n^(n>>>13),1274126177); return ((n^(n>>>16))>>>0)/4294967296; };
  const sm=t=>t*t*(3-2*t);
  return (x,y)=>{ const xi=Math.floor(x), yi=Math.floor(y), u=sm(x-xi), v=sm(y-yi); const a=h(xi,yi), b=h(xi+1,yi), c=h(xi,yi+1), d=h(xi+1,yi+1); return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v; };
}
/* which region a map point falls in after the border wobble, and whether it is land */
function campGeo(c){
  const n1=campNoise(c.seed^0x51ed), n2=campNoise(c.seed^0x2b9d), n3=campNoise(c.seed^0x7f4a);
  const spacing=Math.sqrt(CAMP_W*CAMP_H/c.regions.length);
  return (x,y)=>{
    const wx=x+(n1(x*0.11,y*0.11)-0.5)*7+(n1(x*0.31+40,y*0.31)-0.5)*2.4;
    const wy=y+(n2(x*0.11,y*0.11)-0.5)*7+(n2(x*0.31,y*0.31+40)-0.5)*2.4;
    let b=0, bd=1e9;
    for(let i=0;i<c.regions.length;i++){ const r=c.regions[i], d=(r.x-wx)**2+(r.y-wy)**2; if(d<bd){ bd=d; b=i; } }
    // land is near a region centre and away from the frame; both limits get a ragged edge
    const coast=(n3(x*0.09,y*0.09)-0.5)*0.9+(n3(x*0.27+9,y*0.27)-0.5)*0.35;
    const edge=Math.min(x,y,CAMP_W-x,CAMP_H-y);
    const land=Math.sqrt(bd)<spacing*(0.68+coast*0.6) && edge>3+coast*3;
    return {r:b, land};
  };
}
function campOwnerGrid(c){   // region of every map cell, land or sea, used to work out neighbours
  const g=new Int16Array(CAMP_W*CAMP_H), geo=campGeo(c);
  for(let y=0;y<CAMP_H;y++)for(let x=0;x<CAMP_W;x++) g[y*CAMP_W+x]=geo(x+0.5,y+0.5).r;
  return g;
}
function genCampaign(seed, n, fac, diffKey){
  const R=campRng(seed), pick=a=>a[Math.floor(R()*a.length)];
  const regions=[]; const minD=Math.sqrt(CAMP_W*CAMP_H/n)*0.78;
  for(let g=0; regions.length<n&&g<20000; g++){
    const p={x:5+R()*(CAMP_W-10), y:5+R()*(CAMP_H-10)};
    if(regions.every(q=>Math.hypot(q.x-p.x,q.y-p.y)>=minD*(g>8000?0.8:1))) regions.push(p);
  }
  const c={v:1, seed, fac, diff:diffKey, turn:1, regions, log:[], battle:null, over:null};
  // neighbours share a land border or face each other across a short stretch of sea (a sea lane)
  const nb=regions.map(()=>new Set()), lanes=regions.map(()=>new Set());
  {
    const geo=campGeo(c), G=2, gw=CAMP_W*G, gh=CAMP_H*G, gr=new Int16Array(gw*gh), gl=new Uint8Array(gw*gh);
    for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){ const q=geo((x+0.5)/G,(y+0.5)/G); gr[y*gw+x]=q.r; gl[y*gw+x]=q.land?1:0; }
    const landPair=new Set(), seaPair=new Set();
    for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){ const p=y*gw+x;
      for(const q of [x+1<gw?p+1:-1, y+1<gh?p+gw:-1]){ if(q<0||gr[q]===gr[p]) continue;
        const k=Math.min(gr[p],gr[q])+','+Math.max(gr[p],gr[q]);
        if(gl[p]&&gl[q]) landPair.add(k); else seaPair.add(k); } }
    const wetShare=(a,b)=>{ let w=0; for(let t=1;t<20;t++){ const x=a.x+(b.x-a.x)*t/20, y=a.y+(b.y-a.y)*t/20; if(!gl[Math.floor(y*G)*gw+Math.floor(x*G)]) w++; } return w/19; };
    const link=(k,sea)=>{ const [a,b]=k.split(',').map(Number); nb[a].add(b); nb[b].add(a); if(sea){ lanes[a].add(b); lanes[b].add(a); } };
    landPair.forEach(k=>link(k,false));
    const spare=[];
    seaPair.forEach(k=>{ if(landPair.has(k)) return; const [a,b]=k.split(',').map(Number); if(wetShare(regions[a],regions[b])>=0.3) link(k,true); else spare.push(k); });
    // keep the map in one piece by adding the shortest remaining crossings
    const connected=()=>{ const seen=new Set([0]), q=[0]; while(q.length){ const i=q.shift(); for(const k of nb[i]) if(!seen.has(k)){ seen.add(k); q.push(k); } } return seen.size===regions.length; };
    spare.sort((p,q)=>{ const d=k=>{ const [a,b]=k.split(',').map(Number); return Math.hypot(regions[a].x-regions[b].x,regions[a].y-regions[b].y); }; return d(p)-d(q); });
    while(!connected()&&spare.length) link(spare.shift(),true);
  }
  // names and terrain
  // names that sound like real countries, provinces and states, each a little off; one part of the world per map
  const NAME_SETS=[
    ['Montaven','Dakotoba','Upper Ontaro','Kebecque','Albertine','Kentmoor','West Virgil','Carolind','Floressa','Texmark',
     'Arizal','Nevaro','Oregund','Colorrad','Misouria','Ohiro','Vermark','Alyaska','Manitobe','Saskavia','Minnetara',
     'Peruvia','Chilecco','Patagonne','Brasilund','Venaruel','Colombre','Cubesta','Yucatar','Panamor','Hondaras','Nova Albion'],
    ['Normark','Bavaren','Prusskov','Saxenburg','Tuscanno','Lombrecht','Castilmar','Andalur','Galisse','Brettany',
     'Flandeur','Hollmark','Sveamark','Norrvik','Finnholm','Danreich','Polskar','Bohemund','Moravec','Silesk',
     'Magyarna','Ostrevia','Helvetor','Portavel','Hellenor','Albasco','Serbovar','Croatheim','Rumelor','Bulgrad',
     'Letavia','Estmark','Ruthenor','Belovia','Tauriga','Iceholm','Caledor','Cymrin','Eirland','Kernmoor',
     'Sicanor','Sardona','Corsaro','Bosnovar','Moldenburg','Upper Rhenia'],
    ['Anatolar','Armenor','Sibirion','Mongorod','Manchoria','Kamchador','Yakutorn','Persepol','Arabesh','Nilustan',
     'Libyrene','Kenwara','Congoleth','Angorra','Namaqar','Madagor','Kazakhar','Tibesh','Nepalgar','Burmandu',
     'Siamar','Bengalia','Punjistan','Ceylor','Abyssor','Sudanor','Moroqqa','Tunissar','Somalor','Zambezor','Outer Mongor'],
  ];
  const NAMES=pick(NAME_SETS);
  const used=new Set();
  regions.forEach((r,i)=>{
    r.id=i; r.nb=[...nb[i]]; r.lane=[...lanes[i]];
    let nm; do{ nm=pick(NAMES); }while(used.has(nm)); used.add(nm); r.name=nm;
    const edge=Math.min(r.x, r.y, CAMP_W-r.x, CAMP_H-r.y);
    r.terrain=edge<11&&R()<0.55?pick(['sea','lakes']):pick(['classic','classic','highland','woods','lakes']);
    r.size=R()<0.55?9:11; r.owner=null; r.capital=false;
    r.bonus=pick(Object.keys(CAMP_BONUS)); if(r.bonus==='tech') r.tech=pick(CAMP_TECHS);
  });
  // four factions start in the four corners, then grow outward in turn until the map is claimed
  const rivals=Object.keys(FACTIONS).filter(f=>f!==fac);
  for(let i=rivals.length-1;i>0;i--){ const j=Math.floor(R()*(i+1)); [rivals[i],rivals[j]]=[rivals[j],rivals[i]]; }
  const sides=[fac, ...rivals.filter(f=>!(FACTION_CLASH[fac]||[]).includes(f)).slice(0,3)];
  const corners=[[0,CAMP_H],[CAMP_W,0],[0,0],[CAMP_W,CAMP_H]];
  sides.forEach((f,i)=>{
    const [cx,cy]=corners[i];
    const r=regions.filter(q=>!q.owner).sort((a,b)=>Math.hypot(a.x-cx,a.y-cy)-Math.hypot(b.x-cx,b.y-cy))[0];
    r.owner=f; r.capital=true; r.size=11;
  });
  for(let guard=0; regions.some(r=>!r.owner)&&guard<500; guard++){
    for(const f of sides){
      const front=regions.filter(r=>!r.owner&&r.nb.some(k=>regions[k].owner===f));
      if(front.length) pick(front).owner=f;
    }
    if(guard>200) regions.filter(r=>!r.owner).forEach(r=>{ const o=r.nb.map(k=>regions[k].owner).find(Boolean); if(o) r.owner=o; });
  }
  c.sides=sides;
  c.log.unshift(FACTIONS[fac].name+' begins the campaign against '+sides.slice(1).map(f=>FACTIONS[f].name).join(', ')+'.');
  return c;
}
const campOwned=(c,f)=>c.regions.filter(r=>r.owner===f);
/* side f can attack region r from a neighbour. A capital needs two neighbours (or all of them if it has fewer)
   and none of its neighbours still held by its own faction, unless there is nothing else f could attack */
const campNear=(c,r,f)=>r.nb.filter(k=>c.regions[k].owner===f).length;
const campHit2=(c,r,f)=>r.owner!==f&&campNear(c,r,f)>=(r.capital?Math.min(2,r.nb.length):1)&&!(r.capital&&campNear(c,r,r.owner));
const campCanHit=(c,r,f)=>campHit2(c,r,f)||(r.capital&&r.owner!==f&&campNear(c,r,f)>0&&!c.regions.some(q=>campHit2(c,q,f)));
const campCanAttack=(c,r)=>campCanHit(c,r,c.fac);
/* Battle objectives. Most battles are won by taking the enemy HQ, but some ask for something else:
   take: take their HQ. hold: last a number of turns with as many cities as the attacker. raid: hold a number of cities by a turn.
   two: a third faction joins, you get +12 stars and it gets 4 fewer and no perks; take the defender's HQ. cap: a capital, with walls, a veteran guard and +3 stars.
   Any but a capital battle can also have a match modifier. Older saves have no objective, which means take. */
const CAMP_OBJ={take:'Conquest', hold:'Hold out', raid:'Raid', two:'Two fronts', cap:'Capital assault'};
const CAMP_CAP=[{bonus:'walls'},{bonus:'vet'},{bonus:'stars'}];
/* the objective of a battle over region r, fixed by the map code, the campaign turn and the region */
function campObjFor(c, r, kind, enemy){
  const R=campRng((c.seed^Math.imul(c.turn,40503)^Math.imul(r.id+1,-1640531535)^(kind==='defend'?0x5bd1:0))>>>0), o={k:'take'};
  if(kind==='defend'){ if(R()<0.6){ o.k='hold'; o.turns=r.size+3; } }
  else if(r.capital) o.k='cap';
  else {
    const third=c.sides.filter(f=>f!==c.fac&&f!==enemy&&r.nb.some(k=>c.regions[k].owner===f)), x=R();
    if(third.length&&x<0.3){ o.k='two'; o.with=third.sort((a,b)=>campOwned(c,b).length-campOwned(c,a).length)[0]; }
    else if(x>=0.7){ o.k='raid'; o.cities=r.size>9?5:4; o.turns=r.size+5; }
  }
  if(o.k!=='cap'&&R()<0.25) o.mod=['nopower','rich','fortress','nofog'][Math.floor(R()*4)];
  return o;
}
function campObjText(o, enemy){
  o=o||{k:'take'};
  const t=o.k==='hold'?'Last '+o.turns+' turns with at least as many cities as them, or take their HQ.':
    o.k==='raid'?'Hold '+o.cities+' cities at once by turn '+o.turns+', or take their HQ.':
    o.k==='two'&&FACTIONS[o.with]?'Take the '+FACTIONS[enemy].name+' HQ. '+FACTIONS[o.with].name+' joins the fight against you both. You start with +12\u2605.':
    o.k==='cap'?'Take their HQ. A capital has City Walls, a veteran guard and +3\u2605.':FACTIONS[o.vs]?'Take the '+FACTIONS[o.vs].name+' HQ.':'Take their HQ.';
  return t+(MODS[o.mod]?' '+MODS[o.mod].name+': '+MODS[o.mod].note+'.':'');
}
/* start the battle for a region, a normal game against its owner on a map that matches its terrain */
function campBattle(kind, regionId, enemy, obj){
  const c=campLoad(); if(!c) return;
  const r=c.regions[regionId], o=obj||{k:'take'}, two=o.k==='two'&&FACTIONS[o.with]&&o.with!==enemy;
  c.battle={id:Math.floor(Math.random()*1e9), kind, region:regionId, enemy, obj:o};
  campSave(c);
  const keep=cfg;
  cfg={size:two?Math.max(11,r.size):r.size, enemies:two?2:1, faction:c.fac, diff:c.diff, mode:'conquest', map:r.terrain, mods:MODS[o.mod]?[o.mod]:[], hot:1, hotFac:[], enemyFacs:two?[enemy,o.with]:[enemy],
       campaign:{id:c.battle.id, kind, region:regionId, name:r.name, obj:{...o}}};
  $('setup').classList.remove('show');
  NET.leave(); sfx.capture();
  newGame(); tutStop();
  cfg=keep;
  const bon=campBonuses(c, r, c.fac, enemy), go=gcfg.campaign.obj;
  campApplyBonuses(P, bon.me); campApplyBonuses(enemySides[0], bon.enemy);
  if(two){ stars[P]+=12; stars[enemySides[1]]-=4; }   // the third rival brings no region perks
  if(r.capital) campApplyBonuses(kind==='attack'?enemySides[0]:P, CAMP_CAP);
  if(o.k==='raid'){ let v=0; map.flat().forEach(t=>{ if(t.city&&!t.city.owner) v++; }); go.cities=Math.min(o.cities, 1+v); }
  computeVision(); refresh(); autoSave();
  const goal=campObjText(go, enemy);
  log('sys', 'Objective: '+goal);
  toast((kind==='attack'?'Assault on ':'Defend ')+r.name+' against '+FACTIONS[enemy].name+'. '+goal+
    (bon.me.length?'\nYour perks: '+bon.me.map(q=>CAMP_BONUS[q.bonus].name).join(', ')+'.':'')+
    (bon.enemy.length?'\nTheir perks: '+bon.enemy.map(q=>CAMP_BONUS[q.bonus].name).join(', ')+'.':''),'var(--amber)');
}
/* checks a battle objective other than taking the HQ; roundEnd is set as a new round begins, foeBy when the defender
   has just been knocked out (by that side). True if the battle ended. */
function campObjCheck(roundEnd, foeBy){
  const cp=(gcfg||{}).campaign, o=cp&&cp.obj; if(!o||o.k==='take'||gameOver||!map||NET.on) return false;
  const foe=enemySides[0];
  let w=null, end='';
  if(!alive[P]) w=turnOrder.find(s=>alive[s]);   // in a three-way battle you don't stay to watch
  else if(o.k==='two'&&!alive[foe]){
    if(foeBy===P){ w=P; end=meta(foe).name+' is beaten.'; }
    else {   // the third rival beat them to it, so the battle goes on against it
      const th=enemySides[1]; o.k='take'; o.vs=o.with; delete o.with;
      const c=campLoad(); if(c&&c.battle&&c.battle.id===cp.id){ c.battle.obj={...o}; campSave(c); }
      const msg=meta(th).name+' knocked out '+meta(foe).name+'. New objective: take the '+meta(th).name+' HQ.';
      log('sys', msg); toast(msg, 'var(--amber)');
      return false;
    }
  }
  else if(o.k==='raid'&&cityCount(P)>=o.cities){ w=P; end='You hold '+o.cities+' cities. The raid succeeded.'; }
  else if(roundEnd&&o.turns&&turn>=o.turns){
    const held=o.k==='hold'&&cityCount(P)>=cityCount(foe);
    w=held?P:foe; end=held?'You held out for '+o.turns+' turns.':o.k==='hold'?'Time is up. '+meta(foe).name+' holds more cities.':'Time is up. The raid failed.'; }
  if(!w) return false;
  cp.end=end; sel=null; endGame(w);
  return true;
}
const campTurns=()=>{ const cp=(gcfg||{}).campaign; return cp&&cp.obj&&cp.obj.turns||0; };
/* called once when a campaign battle ends; returns a line for the end screen */
function campaignResult(info, won){
  const c=campLoad();
  if(!c||!c.battle||c.battle.id!==info.id) return null;
  const r=c.regions[c.battle.region], enemy=c.battle.enemy, kind=c.battle.kind;
  let line;
  if(kind==='attack'){
    if(won){ line=campTake(c, r, c.fac) || r.name+' is yours.'; }
    else line='The assault on '+r.name+' failed.';
  } else {
    if(won){   // a won defence pushes on into a region the attacker holds next to it
      line=r.name+' holds.'; const q=r.nb.map(k=>c.regions[k]).find(q=>q.owner===enemy&&!q.capital);
      if(q){ q.owner=c.fac; line+=' You push on and take '+q.name+'.'; }
    }
    else { line=campTake(c, r, enemy) || r.name+' falls to '+FACTIONS[enemy].name+'.'; }
  }
  c.log.unshift('Turn '+c.turn+': '+line);
  c.battle=null;
  campEliminations(c);
  // the rivals move after your attack; a defence is their move, so it doesn't trigger another round
  if(!campCheckEnd(c)&&kind==='attack') campRivals(c);
  campSave(c);
  return line;
}
/* hand a region over. A captured capital also takes the regions next to it; the rest of that faction joins
   its strongest rival neighbour, or fights on without a capital. Returns a log line for a capital, else null. */
function campTake(c, r, to){
  const from=r.owner; r.owner=to;
  if(!r.capital||from===to) return null;
  r.capital=false;
  let n=0; for(const k of r.nb){ const q=c.regions[k]; if(q.owner===from){ q.owner=to; n++; } }
  const rest=campOwned(c,from), pl=k=>k+' region'+(k===1?'':'s');
  let line=r.name+', the '+FACTIONS[from].name+' capital, falls to '+(to===c.fac?'you':FACTIONS[to].name)+'.'+(n?' '+pl(n)+' next to it surrender'+(n===1?'s':'')+'.':'');
  if(rest.length){
    const near=c.sides.filter(f=>f!==from&&f!==c.fac&&rest.some(q=>q.nb.some(k=>c.regions[k].owner===f)));
    const heir=near.sort((a,b)=>campOwned(c,b).length-campOwned(c,a).length)[0];
    const who=(from===c.fac?'Your ':'Their ')+(rest.length===1?'last region':'other '+pl(rest.length)), one=rest.length===1?'s':'';
    if(heir){ rest.forEach(q=>q.owner=heir); line+=' '+who+' join'+one+' '+FACTIONS[heir].name+'.'; }
    else line+=' '+who+' fight'+one+' on without a capital.';
  }
  return line;
}
function campEliminations(c){
  // a rival region with only your regions around it (not a capital) surrenders
  for(let k=0;k<3;k++) for(const q of c.regions) if(q.owner!==c.fac&&!q.capital&&q.nb.length&&q.nb.every(j=>c.regions[j].owner===c.fac)){ c.log.unshift(q.name+' is cut off and surrenders.'); q.owner=c.fac; }
  for(const f of c.sides) if(f!==c.fac&&!(c.out||[]).includes(f)&&!campOwned(c,f).length){ c.out=[...(c.out||[]),f]; c.log.unshift(FACTIONS[f].name+' has been driven from the map.'); }
}
function campCheckEnd(c){
  if(!campOwned(c,c.fac).length||!c.regions.some(r=>r.owner===c.fac&&r.capital)){ c.over='lost'; c.log.unshift('Your capital has fallen. The campaign is lost.'); return true; }
  if(c.regions.every(r=>r.owner===c.fac)){ c.over='won'; c.log.unshift('Every region is yours. Campaign won in '+c.turn+' turns.'); return true; }
  return false;
}
/* the rivals' moves after each of your battles: attacks on each other are settled at once, an attack on you is a battle,
   at most once every CAMP_DEF_GAP campaign turns */
const CAMP_DEF_GAP=4;
function campRivals(c){
  const R=campRng((c.seed^(c.turn*2654435761))>>>0);
  const live=c.sides.filter(f=>f!==c.fac&&campOwned(c,f).length);
  for(let i=live.length-1;i>0;i--){ const j=Math.floor(R()*(i+1)); [live[i],live[j]]=[live[j],live[i]]; }
  let defend=null;
  for(const f of live){
    if(R()>0.55||!campOwned(c,f).length) continue;
    let targets=c.regions.filter(r=>campCanHit(c,r,f));
    // you get at most one attack per turn, and rivals pick on each other two times in three when they can
    const others=targets.filter(r=>r.owner!==c.fac);
    if(others.length&&(defend||R()<0.67)||(c.defT&&c.turn+1-c.defT<CAMP_DEF_GAP)) targets=others;
    if(!targets.length) continue;
    targets.sort((a,b)=>campOwned(c,b.owner).length-campOwned(c,a.owner).length);   // they lean toward the biggest
    const t=R()<0.6?targets[0]:targets[Math.floor(R()*targets.length)];
    if(t.owner===c.fac){
      if(!defend) defend={region:t.id, enemy:f};
      continue;
    }
    const odds=t.capital?0.3:0.5, prev=t.owner;
    if(R()<odds){ const cap=campTake(c, t, f); c.log.unshift(cap||FACTIONS[f].name+' takes '+t.name+' from '+FACTIONS[prev].name+'.'); }
    else c.log.unshift(FACTIONS[prev].name+' throws back '+FACTIONS[f].name+' at '+t.name+'.');
  }
  campEliminations(c);
  c.turn++;
  if(defend){ defend.obj=campObjFor(c, c.regions[defend.region], 'defend', defend.enemy); c.defend=defend; c.defT=c.turn; c.log.unshift(FACTIONS[defend.enemy].name+' marches on '+c.regions[defend.region].name+'.'); }
  else c.defend=null;
  if(c.log.length>40) c.log.length=40;
}
/* Drawing the map */
let campGeoCache=null;   // per-pixel region and land, recomputed only for a new map or canvas size
function campDraw(){
  const c=campLoad(), cv=$('campCanvas'); if(!c||!cv) return;
  const ctx=cv.getContext('2d'), cw=cv.width, ch=cv.height, sx=cw/CAMP_W, sy=ch/CAMP_H;
  const key=c.seed+'|'+c.regions.length+'|'+cw;
  if(!campGeoCache||campGeoCache.key!==key){
    const geo=campGeo(c), idx=new Int16Array(cw*ch), land=new Uint8Array(cw*ch);
    for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){ const g=geo(x/sx,y/sy), p=y*cw+x; idx[p]=g.r; land[p]=g.land?1:0; }
    // neighbouring regions that share a land border; the rest are linked across water
    const touch=new Set();
    for(let y=0;y<ch-1;y++)for(let x=0;x<cw-1;x++){ const p=y*cw+x; if(!land[p]) continue;
      for(const q of [p+1,p+cw]) if(land[q]&&idx[q]!==idx[p]){ const a=Math.min(idx[p],idx[q]), b=Math.max(idx[p],idx[q]); touch.add(a+','+b); } }
    // a little paper grain, fixed per map
    const grain=new Uint8Array(cw*ch), rn=campRng(c.seed^0xabc); for(let p=0;p<grain.length;p++) grain[p]=rn()*255;
    campGeoCache={key, idx, land, touch, grain};
  }
  const {idx, land, touch, grain}=campGeoCache;
  const hex=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
  const PAPER=[232,220,190];
  const tint=c.regions.map(r=>{
    const o=hex(r.owner?FACTIONS[r.owner].css:'#8a948c'), mix=r.owner===c.fac?0.62:0.52;
    const k=0.93+((r.id*37)%7)/7*0.12, dim=(c.battle||c.defend||c.over)?0.92:campSel===r.id?1.08:1;
    return PAPER.map((v,i)=>Math.min(255,(v*(1-mix)+o[i]*mix)*k*dim));
  });
  const img=ctx.createImageData(cw,ch), px=img.data;
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
    const p=y*cw+x, o=p*4;
    if(!land[p]){
      // ocean is darker in open water and lighter in the shallows near a coast
      let near=0; for(const d of [3,7,12]){ if((x>=d&&land[p-d])||(x+d<cw&&land[p+d])||(y>=d&&land[p-d*cw])||(y+d<ch&&land[p+d*cw])){ near=d; break; } }
      const sh=near===3?1:near===7?0.6:near===12?0.3:0, wave=((x*0.9+y*1.7+Math.sin(x*0.05)*18)%22<1.2)?10:0;
      px[o]=22+sh*34+wave*0.4; px[o+1]=62+sh*52+wave; px[o+2]=84+sh*48+wave; px[o+3]=255; continue;
    }
    const a=idx[p], col=tint[a], g=(grain[p]-128)/128*7;
    // borders: coast darkest, rival frontiers dark and thick, borders inside one faction faint
    let m=1;
    const nb=[x+1<cw?p+1:p, y+1<ch?p+cw:p, x>0?p-1:p, y>0?p-cw:p, x+2<cw?p+2:p, y+2<ch?p+2*cw:p];
    for(let k=0;k<nb.length;k++){
      const q=nb[k], far=k>=4;
      if(!land[q]){ m=Math.min(m, far?0.62:0.3); continue; }
      const b=idx[q]; if(b===a) continue;
      const rival=c.regions[a].owner!==c.regions[b].owner;
      m=Math.min(m, rival?(far?0.55:0.28):(far?1:0.66));
    }
    px[o]=col[0]*m+g; px[o+1]=col[1]*m+g; px[o+2]=col[2]*m+g; px[o+3]=255;
  }
  ctx.putImageData(img,0,0);
  const K=Math.max(1, cw/(cv.getBoundingClientRect().width||cw)*0.8);   // markings keep a readable size on a small screen
  // terrain marks scattered inside each region
  const rn=campRng(c.seed^0x9e3);
  ctx.lineWidth=1.3*K; ctx.lineCap='round';
  for(const r of c.regions){
    const mk={highland:'hill', woods:'tree', lakes:'wave', sea:'wave'}[r.terrain]; if(!mk) continue;
    for(let t=0;t<7;t++){
      const ax=(r.x+(rn()-0.5)*10)*sx, ay=(r.y+(rn()-0.5)*8)*sy, p=Math.round(ay)*cw+Math.round(ax);
      if(ax<0||ay<0||ax>=cw||ay>=ch||!land[p]||idx[p]!==r.id||Math.hypot(ax-r.x*sx,ay-r.y*sy)<26*K) continue;
      ctx.strokeStyle='rgba(40,34,22,.42)'; ctx.fillStyle='rgba(40,60,30,.38)';
      ctx.beginPath();
      if(mk==='hill'){ ctx.moveTo(ax-5*K,ay+3*K); ctx.lineTo(ax,ay-4*K); ctx.lineTo(ax+5*K,ay+3*K); ctx.stroke(); }
      else if(mk==='tree'){ ctx.arc(ax,ay,3*K,0,7); ctx.fill(); }
      else { ctx.moveTo(ax-5*K,ay); ctx.quadraticCurveTo(ax-2.5*K,ay-3*K,ax,ay); ctx.quadraticCurveTo(ax+2.5*K,ay+3*K,ax+5*K,ay); ctx.stroke(); }
    }
  }
  // sea lanes: neighbours that only meet across water
  ctx.setLineDash([6*K,5*K]); ctx.lineWidth=2*K; ctx.strokeStyle='rgba(230,240,235,.55)';
  for(const r of c.regions) for(const k of (r.lane||r.nb)){ if(k<r.id) continue; if(!r.lane&&touch.has(r.id+','+k)) continue;
    const q=c.regions[k], mx=(r.x+q.x)/2*sx, my=(r.y+q.y)/2*sy-12*K;
    ctx.beginPath(); ctx.moveTo(r.x*sx,r.y*sy); ctx.quadraticCurveTo(mx,my,q.x*sx,q.y*sy); ctx.stroke(); }
  ctx.setLineDash([]);
  // game-piece badges: owner colour, the region's perk inside, a star for capitals
  ctx.textAlign='center'; ctx.textBaseline='middle';
  for(const r of c.regions){
    const x=r.x*sx, y=r.y*sy, can=!c.battle&&!c.defend&&!c.over&&campCanAttack(c,r);
    if(can){ ctx.strokeStyle='rgba(255,255,255,.95)'; ctx.setLineDash([5*K,4*K]); ctx.lineWidth=2.5*K; ctx.beginPath(); ctx.arc(x,y,19*K,0,7); ctx.stroke(); ctx.setLineDash([]); }
    if(c.defend&&c.defend.region===r.id){ ctx.strokeStyle='#ff5a4d'; ctx.lineWidth=4*K; ctx.beginPath(); ctx.arc(x,y,19*K,0,7); ctx.stroke(); }
    ctx.fillStyle='rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(x+1.5*K,y+2*K,13*K,0,7); ctx.fill();   // shadow
    ctx.fillStyle=r.owner?FACTIONS[r.owner].css:'#8a948c'; ctx.beginPath(); ctx.arc(x,y,13*K,0,7); ctx.fill();
    ctx.lineWidth=2.2*K; ctx.strokeStyle=campSel===r.id?'#ffd27a':'#f6f1e2'; ctx.stroke();
    ctx.fillStyle='#14201a'; ctx.font='800 '+Math.round(13*K)+'px Nunito, sans-serif';
    ctx.fillText(r.bonus?CAMP_BONUS[r.bonus].icon:'', x, y+K);
    if(r.capital){ ctx.fillStyle='#ffd27a'; ctx.strokeStyle='#3a2a08'; ctx.lineWidth=1.2*K; ctx.font='900 '+Math.round(16*K)+'px Nunito, sans-serif';
      ctx.strokeText('★',x+11*K,y-11*K); ctx.fillText('★',x+11*K,y-11*K); }
    if(campSel===r.id){ ctx.strokeStyle='#ffd27a'; ctx.lineWidth=3*K; ctx.beginPath(); ctx.arc(x,y,16.5*K,0,7); ctx.stroke(); }
  }
  // names in small caps under the pieces
  ctx.font='800 '+Math.round(8.5*K)+'px Nunito, sans-serif';
  // each name goes under its piece, or above it if that would overlap a name already placed; it stays inside the frame
  const placed=[], hh=6*K;
  for(const r of [...c.regions].sort((p,q)=>(q.id===campSel)-(p.id===campSel)||p.y-q.y)){
    const t=r.name.toUpperCase(), hw=ctx.measureText(t).width/2+3*K;
    let spot=null;
    for(const dy of [21,-22,30,-31]){
      const x=Math.min(cw-hw-6*K, Math.max(hw+6*K, r.x*sx)), y=Math.min(ch-10*K, Math.max(12*K, r.y*sy+dy*K));
      if(!placed.some(b=>Math.abs(b.x-x)<b.hw+hw&&Math.abs(b.y-y)<hh*2)){ spot={x,y,hw}; break; }
    }
    if(!spot) continue;   // no room, but the region card still shows its name
    placed.push(spot);
    ctx.lineWidth=3*K; ctx.strokeStyle='rgba(244,238,220,.85)'; ctx.strokeText(t,spot.x,spot.y);
    ctx.fillStyle='#2a2414'; ctx.fillText(t,spot.x,spot.y);
  }
  // compass rose in whichever corner has the most open sea, and a double frame
  const corners=[[cw-30*K,ch-30*K],[30*K,ch-30*K],[cw-30*K,30*K],[30*K,30*K]];
  const landNear=([x,y])=>{ let n=0; for(let dy=-24;dy<=24;dy+=6)for(let dx=-24;dx<=24;dx+=6){ const px2=Math.round(x+dx*K), py2=Math.round(y+dy*K); if(px2>=0&&py2>=0&&px2<cw&&py2<ch&&land[py2*cw+px2]) n++; } return n; };
  const [cx,cy]=corners.slice().sort((a,b)=>landNear(a)-landNear(b))[0];
  ctx.save(); ctx.translate(cx,cy); ctx.fillStyle='rgba(240,232,210,.85)'; ctx.strokeStyle='rgba(20,30,28,.7)'; ctx.lineWidth=1*K;
  for(let a=0;a<4;a++){ ctx.rotate(Math.PI/2); ctx.beginPath(); ctx.moveTo(0,-15*K); ctx.lineTo(4*K,0); ctx.lineTo(-4*K,0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle='rgba(240,232,210,.95)'; ctx.font='800 '+Math.round(9*K)+'px Nunito, sans-serif'; ctx.fillText('N',0,-21*K); ctx.restore();
  ctx.strokeStyle='rgba(232,220,190,.55)'; ctx.lineWidth=2*K; ctx.strokeRect(4*K,4*K,cw-8*K,ch-8*K);
  ctx.strokeStyle='rgba(232,220,190,.3)'; ctx.lineWidth=1*K; ctx.strokeRect(9*K,9*K,cw-18*K,ch-18*K);
}
function renderCampaign(){
  const c=campLoad();
  $('campNew').style.display=c?'none':'';
  $('campMap').style.display=c?'':'none';
  if(!c){
    const row=$('campFacRow'); row.innerHTML='';
    for(const k of Object.keys(FACTIONS)){
      const b=document.createElement('button'); b.className='opt'+(campNewCfg.fac===k?' sel':''); b.style.setProperty('--fc',FACTIONS[k].css);
      b.innerHTML=FACTIONS[k].name; b.onclick=()=>{ campNewCfg.fac=k; sfx.select(); renderCampaign(); }; row.appendChild(b);
    }
    const fi=$('campFacInfo'); fi.style.setProperty('--fc',FACTIONS[campNewCfg.fac].css);
    fi.innerHTML='<div class="fn" style="color:'+FACTIONS[campNewCfg.fac].css+'">'+FACTIONS[campNewCfg.fac].name+'</div>'+factionInfoHtml(campNewCfg.fac);
    document.querySelectorAll('#campLenRow .opt').forEach(o=>o.classList.toggle('sel',+o.dataset.n===campNewCfg.n));
    document.querySelectorAll('#campDiffRow .opt').forEach(o=>o.classList.toggle('sel',o.dataset.diff===campNewCfg.diff));
    return;
  }
  const mine=campOwned(c,c.fac).length;
  $('campStatus').innerHTML='<b style="color:'+FACTIONS[c.fac].css+'">'+FACTIONS[c.fac].name+'</b> \u00b7 campaign turn <b>'+c.turn+'</b> \u00b7 you hold <b>'+mine+'</b> of '+c.regions.length+' regions \u00b7 '+(DIFFS[c.diff]||DIFFS.normal).name+
    (c.over?' \u00b7 <b>'+(c.over==='won'?'VICTORY':'DEFEAT')+'</b>':'');
  $('campLegend').innerHTML=c.sides.map(f=>'<span class="'+((c.out||[]).includes(f)?'out':'')+'"><i style="background:'+FACTIONS[f].css+'"></i>'+FACTIONS[f].name+(f===c.fac?' (you)':'')+' \u00b7 '+campOwned(c,f).length+'</span>').join('');
  $('campLog').innerHTML=c.log.slice(0,12).map(l=>'<div>'+esc(l)+'</div>').join('');
  $('campCode').textContent='Map code '+c.seed.toString(36).toUpperCase();
  const card=$('campCard'); card.innerHTML='';
  const btn=(label,sub,fn,cls)=>{ const b=document.createElement('button'); b.className='bigbtn '+(cls||'primary'); b.innerHTML=label+(sub?'<span>'+sub+'</span>':''); b.onclick=fn; card.appendChild(b); return b; };
  if(c.over){
    card.innerHTML='<h4>'+(c.over==='won'?'Campaign won':'Campaign lost')+'</h4><div class="cs">'+(c.over==='won'?'Every region flies your flag, after '+c.turn+' campaign turns.':'Your forces have been driven from the map.')+'</div>';
    btn('New campaign','start over on a new map',()=>{ campSave(null); campSel=null; renderCampaign(); });
  } else if(c.battle){
    const r=c.regions[c.battle.region];
    const bo=c.battle.obj||{k:'take'}, bs=bo.k==='two'?Math.max(11,r.size):r.size;
    card.innerHTML='<h4>'+(c.battle.kind==='attack'?'Assault on ':'Defence of ')+esc(r.name)+'</h4><div class="cs">Against '+FACTIONS[c.battle.enemy].name+' \u00b7 '+CAMP_TERRAIN[r.terrain]+' \u00b7 '+bs+'\u00d7'+bs+'</div>'+
      '<div class="cs cobj"><b>'+CAMP_OBJ[bo.k]+':</b> '+esc(campObjText(bo,c.battle.enemy))+'</div>';
    const running=!!map&&!gameOver&&(gcfg||{}).campaign&&gcfg.campaign.id===c.battle.id;
    // the battle's own slot (older builds kept it in the main slot)
    let saved=null; for(const k of [CAMP_SAVE_KEY,SAVE_KEY]){ try{ const d=JSON.parse(localStorage.getItem(k)||'null'); if(!saved&&d&&d.cfg&&d.cfg.campaign&&d.cfg.campaign.id===c.battle.id) saved=d; }catch(e){} }
    if(running) btn('Back to the battle','',()=>{ $('setup').classList.remove('show'); sfx.select(); });
    else if(saved) btn('Resume the battle','continue where you left off',()=>{ try{ if(restoreGame(saved)){ tutStop(); sfx.capture(); } }catch(e){} });
    else btn('Fight the battle','it was interrupted, so start it again',()=>campBattle(c.battle.kind,c.battle.region,c.battle.enemy,c.battle.obj));
  } else if(c.defend){
    const r=c.regions[c.defend.region];
    const push=r.nb.map(k=>c.regions[k]).find(q=>q.owner===c.defend.enemy&&!q.capital);
    const bd=campBonuses(c,r,c.defend.enemy,c.fac), lst=a=>a.length?a.map(q=>CAMP_BONUS[q.bonus].name).join(', '):'none';
    card.innerHTML='<h4>'+esc(r.name)+' is under attack</h4><div class="cs">Your perks: <b>'+lst(bd.enemy)+'</b> \u00b7 theirs: <b>'+lst(bd.me)+'</b></div><div class="cs">'+FACTIONS[c.defend.enemy].name+' is marching in. Fight them off'+(push?' and you push on into '+esc(push.name):'')+', or give the region up.'+(r.capital?' <b>This is your capital. If you lose it, the campaign is over.</b>':'')+'</div>'+
      '<div class="cs cobj"><b>'+CAMP_OBJ[(c.defend.obj||{}).k||'take']+':</b> '+esc(campObjText(c.defend.obj,c.defend.enemy))+'</div>';
    btn('Defend '+esc(r.name),CAMP_TERRAIN[r.terrain]+' \u00b7 '+r.size+'\u00d7'+r.size,()=>{ const d=c.defend; c.defend=null; campSave(c); campBattle('defend',d.region,d.enemy,d.obj); });
    if(!r.capital) btn('Give it up','the region falls without a fight',()=>{ r.owner=c.defend.enemy; c.log.unshift('Turn '+c.turn+': '+r.name+' abandoned to '+FACTIONS[c.defend.enemy].name+'.'); c.defend=null; campEliminations(c); if(!campCheckEnd(c)) campRivals(c); campSave(c); renderCampaign(); },'');
  } else if(campSel!=null){
    const r=c.regions[campSel];
    const owner=r.owner===c.fac?'yours':FACTIONS[r.owner].name, can=campCanAttack(c,r), o=can?campObjFor(c,r,'attack',r.owner):null, bs=o&&o.k==='two'?Math.max(11,r.size):r.size;
    card.innerHTML='<h4>'+esc(r.name)+(r.capital?' \u2605':'')+'</h4><div class="cs">'+owner+' \u00b7 '+CAMP_TERRAIN[r.terrain]+' \u00b7 battle map '+bs+'\u00d7'+bs+(r.capital?' \u00b7 capital':'')+'</div>'+
      (r.bonus?'<div class="cperk">'+CAMP_BONUS[r.bonus].icon+' '+esc(campBonusText(r))+'</div>':'');
    if(can){
      const bn=campBonuses(c,r,c.fac,r.owner), list=a=>a.length?a.map(q=>CAMP_BONUS[q.bonus].icon+' '+CAMP_BONUS[q.bonus].name).join(', '):'none';
      card.innerHTML+='<div class="cs cbn">You bring: <b>'+list(bn.me)+'</b><br>They bring: <b>'+list(bn.enemy)+'</b></div>'+
        '<div class="cs cobj"><b>'+CAMP_OBJ[o.k]+':</b> '+esc(campObjText(o,r.owner))+'</div>';
      btn('Attack '+esc(r.name),CAMP_OBJ[o.k].toLowerCase()+' against '+FACTIONS[r.owner].name,()=>campBattle('attack',r.id,r.owner,o));
    }
    else if(r.owner!==c.fac){ const d=document.createElement('div'); d.className='cs'; d.style.marginTop='6px';
      const n=campNear(c,r,c.fac), m=campNear(c,r,r.owner), rule='A capital can only be attacked once you hold 2 of the regions next to it and it holds none of them.';
      d.textContent=r.capital&&n?rule+' You hold '+n+(m?', it holds '+m:'')+'.':
        r.capital?'Not next to any of your regions yet. '+rule:'Not next to any of your regions yet.';
      card.appendChild(d); }
  } else {
    card.innerHTML='<div class="cs">Tap a region with a dashed ring to attack it. Each piece shows the region\u2019s perk, and \u2605 marks a capital. Hills, trees and waves on the land decide the battle map, and dashed lines across the sea link neighbours. In a battle over a region, you get the perks of your regions next to it, and the defender gets theirs plus the contested region\u2019s.</div>';
  }
  campDraw();
}
$('campCanvas').addEventListener('click',e=>{
  const c=campLoad(); if(!c) return;
  const r=e.target.getBoundingClientRect(), x=(e.clientX-r.left)/r.width*CAMP_W, y=(e.clientY-r.top)/r.height*CAMP_H;
  // use the region drawn under the finger, since wobbly borders mean the nearest centre can be wrong
  const cv=$('campCanvas'), px2=Math.floor(x/CAMP_W*cv.width), py2=Math.floor(y/CAMP_H*cv.height);
  let b=campGeoCache&&campGeoCache.idx[py2*cv.width+px2];
  if(b==null){ let bd=1e9; c.regions.forEach((q,i)=>{ const d=(q.x-x)**2+(q.y-y)**2; if(d<bd){ bd=d; b=i; } }); }
  campSel=campSel===b?null:b; sfx.select(); renderCampaign();
});
document.querySelectorAll('#campLenRow .opt').forEach(b=>b.onclick=()=>{ campNewCfg.n=+b.dataset.n; sfx.select(); renderCampaign(); });
document.querySelectorAll('#campDiffRow .opt').forEach(b=>b.onclick=()=>{ campNewCfg.diff=b.dataset.diff; sfx.select(); renderCampaign(); });
$('campStart').onclick=()=>{
  const code=($('campSeed').value||'').trim().toLowerCase();
  const seed=code&&/^[0-9a-z]+$/.test(code)?parseInt(code,36)>>>0:Math.floor(Math.random()*2**31);
  campSave(genCampaign(seed, campNewCfg.n, campNewCfg.fac, campNewCfg.diff)); campSel=null; sfx.capture(); renderCampaign();
};
$('campQuit').onclick=()=>{
  const b=$('campQuit');
  if(!b.dataset.armed){ b.dataset.armed='1'; b.textContent='Tap again to abandon'; setTimeout(()=>{ b.dataset.armed=''; b.textContent='Abandon campaign'; },3000); return; }
  campSave(null); campSel=null; sfx.select(); renderCampaign();
};
function syncCampBtn(){
  const c=campLoad(), el=$('campInfo'); if(!el) return;
  el.textContent=!c?'conquer a region map, one battle at a time':c.over?'campaign '+(c.over==='won'?'won':'lost')+': start a new one':
    'turn '+c.turn+' \u00b7 '+campOwned(c,c.fac).length+' of '+c.regions.length+' regions'+(c.battle?' \u00b7 battle in progress':c.defend?' \u00b7 under attack':'');
}
function showSetup(){
  tipQ.length=0;
  const grid=$('factionGrid');
  grid.innerHTML='';
  for(const k of Object.keys(FACTIONS)){
    const f=FACTIONS[k];
    const card=document.createElement('button');
    card.className='fcard'+(cfg.faction===k?' sel':'');
    card.style.borderLeftColor=f.css;
    card.innerHTML=`<div class="fn" style="color:${f.css}">${f.name}</div>`+factionInfoHtml(k)+medalRow(k);
    card.onclick=()=>{
      cfg.faction=k;
      grid.querySelectorAll('.fcard').forEach(c=>c.classList.remove('sel'));
      card.classList.add('sel');
      sfx.select();
      renderHot();
    };
    grid.appendChild(card);
  }
  // sync option buttons to the current config
  document.querySelectorAll('#sizeRow .opt').forEach(o=>o.classList.toggle('sel', +o.dataset.size===cfg.size));
  document.querySelectorAll('#enRow .opt').forEach(o=>o.classList.toggle('sel', +o.dataset.en===cfg.enemies));
  document.querySelectorAll('#modeRow .opt').forEach(o=>o.classList.toggle('sel', o.dataset.mode===(cfg.mode||'conquest')));
  document.querySelectorAll('#diffRow .opt').forEach(o=>o.classList.toggle('sel', o.dataset.diff===(DIFFS[cfg.diff]?cfg.diff:'normal')));
  renderMapOpts('mapRow','modRow',cfg,()=>{});
  $('quickInfo').textContent=FACTIONS[cfg.faction].name+' · '+SIZE_NAME[cfg.size]+((MAP_TYPES[cfg.map]&&cfg.map!=='classic')?' '+MAP_TYPES[cfg.map].name.toLowerCase():'')+' map · '+cfg.enemies+' enem'+(cfg.enemies===1?'y':'ies')+' · '+(DIFFS[cfg.diff]||DIFFS.normal).name+(cfg.mode==='score'?' · score attack':'');
  renderProgress(); renderRankBtn();
  renderHot();
  if(cfg.hot>1) $('quickInfo').textContent+=' · pass & play ('+cfg.hot+' players)';
  if(!tutDone()) $('quickInfo').textContent='First game \u00b7 guided \u00b7 small map, easy rival';
  const running=!!map&&!gameOver;
  $('resumeBtn').style.display=running?'':'none';
  // continue button if a save exists and no game is running
  const cb=$('continueBtn');
  let mainSave=null; try{ mainSave=JSON.parse(localStorage.getItem(SAVE_KEY)||'null'); }catch(e){}
  if(!running&&mainSave&&!(mainSave.cfg&&mainSave.cfg.campaign)){
    cb.style.display='';
    cb.firstChild.nodeValue=mainSave.hot?'Continue pass & play':mainSave.cfg&&mainSave.cfg.mode==='score'?'Continue score attack':'Continue game';
    try{
      const d=mainSave;
      $('continueInfo').textContent=(d.hot?'Pass & play · '+d.hot.length+' players':FACTIONS[d.sides.P].name)+' · turn '+d.turn+' · '+d.W+'×'+d.W;
    }catch(e){ $('continueInfo').textContent='saved game'; }
  } else cb.style.display='none';
  disarm();
  syncRejoin(); syncCampBtn();
  setupView(NET.on?'mp':'home');
  $('setup').classList.add('show');
}
/* starting over mid-game takes a second tap, since the viewer can't show confirm dialogs */
let armedBtn=null, armedT=null;
function disarm(){
  if(armedBtn){ armedBtn.classList.remove('armed'); armedBtn.innerHTML=armedBtn.dataset.html; armedBtn=null; }
  clearTimeout(armedT);
}
function confirmAbandon(btn){
  if(!map||gameOver||armedBtn===btn){ disarm(); return true; }
  disarm();
  armedBtn=btn; btn.dataset.html=btn.innerHTML; btn.classList.add('armed');
  btn.innerHTML=(gcfg&&gcfg.campaign)?'Leave this campaign battle?<span>it stays saved and you can resume it from Campaign</span>':'Abandon current game?<span>tap again to start a new one</span>';
  armedT=setTimeout(disarm,4000);
  sfx.denied();
  return false;
}
function launchSolo(withTutorial, keepCfg, quick){
  $('setup').classList.remove('show');
  sfx.capture();
  NET.leave();
  if(!keepCfg) saveCfg();
  introNext=!!quick&&!((cfg.hot||1)>1)&&(loadProg().played||0)<INTRO_GAMES;   // Quick play only, not Custom
  newGame(); introNext=false;
  if(withTutorial||!tutDone()){ tutStart(); seedTutorialVillage(); } else tutStop();
}
$('continueBtn').onclick=()=>{
  try{
    const data=JSON.parse(localStorage.getItem(SAVE_KEY));
    if(restoreGame(data)){ tutStop(); sfx.capture(); }
  }catch(e){ log('sys','Save could not be loaded.'); }
};
$('resumeBtn').onclick=()=>{ disarm(); $('setup').classList.remove('show'); sfx.select(); };
function launchTutorial(quick){
  const keep={...cfg};
  cfg.size=9; cfg.enemies=1; cfg.diff='easy'; cfg.hot=1; cfg.mode='conquest'; cfg.map='classic'; cfg.mods=[];   // guided game on a small map with one easy rival
  tutNear=true; launchSolo(true,true,quick); tutNear=false;
  cfg=keep;
}
$('quickBtn').onclick=()=>{ if(!confirmAbandon($('quickBtn'))) return; if(tutDone()) launchSolo(false,false,true); else launchTutorial(true); };
$('tutBtn').onclick=()=>{ if(confirmAbandon($('tutBtn'))) launchTutorial(true); };
$('customBtn').onclick=()=>{ disarm(); setupView('solo'); sfx.select(); };
$('campBtn').onclick=()=>{ disarm(); setupView('camp'); sfx.select(); };
$('profileBtn').onclick=()=>{ disarm(); setupView('profile'); sfx.select(); };
$('mpOpenBtn').onclick=()=>{ disarm(); setupView('mp'); sfx.select();
  if(!navigator.onLine) mpMsg('You are offline. Online play needs an internet connection, but solo games work offline.');
  else if(!window.Peer) mpMsg('The P2P engine failed to load. Download the game file again.'); };
document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{
  if(NET.on&&!NET.inGame) NET.leave();
  disarm(); setupView('home'); sfx.select();
});
$('exportBtn').onclick=exportSave;
$('importBtn').onclick=()=>$('importFile').click();
$('importFile').addEventListener('change',e=>{
  if(e.target.files&&e.target.files[0]) importSave(e.target.files[0]);
  e.target.value='';
});
document.querySelectorAll('#sizeRow .opt').forEach(b=>{
  b.onclick=()=>{
    cfg.size=+b.dataset.size;
    document.querySelectorAll('#sizeRow .opt').forEach(o=>o.classList.remove('sel'));
    b.classList.add('sel');
    sfx.select();
  };
});
/* pass-and-play setup: how many people share the device, and the factions of players 2 and up */
function fixHot(){
  cfg.hot=Math.min(4,Math.max(1,cfg.hot||1));
  if(cfg.hot-1>cfg.enemies) cfg.enemies=cfg.hot-1;
  const used=new Set([cfg.faction]), out=[];
  for(let i=0;i<cfg.hot-1;i++){
    let f=(cfg.hotFac||[])[i];
    if(!FACTIONS[f]||used.has(f)) f=Object.keys(FACTIONS).find(k=>!used.has(k));
    used.add(f); out.push(f);
  }
  cfg.hotFac=out;
}
/* map type and modifier buttons, shared by Custom setup and the online lobby */
function renderMapOpts(mapId,modId,o,changed){
  const mr=$(mapId), dr=$(modId); if(!mr||!dr) return;
  mr.innerHTML=''; dr.innerHTML='';
  for(const [k,m] of Object.entries(MAP_TYPES)){
    const b=document.createElement('button'); b.className='opt'+((o.map||'classic')===k?' sel':''); b.dataset.map=k;
    b.innerHTML=m.name+'<span>'+m.note+'</span>';
    b.onclick=()=>{ if(changed()===false) return; o.map=k; sfx.select(); renderMapOpts(mapId,modId,o,changed); changed(true); };
    mr.appendChild(b);
  }
  for(const [k,m] of Object.entries(MODS)){
    const on=(o.mods||[]).includes(k);
    const b=document.createElement('button'); b.className='opt'+(on?' sel':''); b.dataset.mod=k; b.setAttribute('aria-pressed',on);
    b.innerHTML=(on?'\u2713 ':'')+m.name+'<span>'+m.note+'</span>';
    b.onclick=()=>{ if(changed()===false) return; const s=new Set(o.mods||[]); s.has(k)?s.delete(k):s.add(k); o.mods=[...s]; sfx.select(); renderMapOpts(mapId,modId,o,changed); changed(true); };
    dr.appendChild(b);
  }
}
function renderHot(){
  fixHot();
  document.querySelectorAll('#hotRow .opt').forEach(o=>o.classList.toggle('sel', +o.dataset.hot===cfg.hot));
  document.querySelectorAll('#enRow .opt').forEach(o=>{ o.classList.toggle('sel', +o.dataset.en===cfg.enemies); o.disabled=+o.dataset.en<cfg.hot-1; });
  const box=$('hotFacs'); box.innerHTML='';
  cfg.hotFac.forEach((f,i)=>{
    const b=document.createElement('button'); b.className='opt'; b.style.borderLeft='4px solid '+FACTIONS[f].css;
    b.innerHTML='Player '+(i+2)+': <b style="color:'+FACTIONS[f].css+'">'+FACTIONS[f].name+'</b><span>tap to change</span>';
    b.onclick=()=>{
      const keys=Object.keys(FACTIONS), taken=new Set([cfg.faction,...cfg.hotFac.filter((_,j)=>j!==i)]);
      let k=keys.indexOf(f); do{ k=(k+1)%keys.length; }while(taken.has(keys[k]));
      cfg.hotFac[i]=keys[k]; sfx.select(); renderHot();
    };
    box.appendChild(b);
  });
  const ai=cfg.enemies-(cfg.hot-1);
  $('hotNote').textContent=cfg.hot>1?('Player 1 plays the faction chosen above. Take turns on this device. Each player sees only their own map. '+
    (ai>0?ai+' more rival'+(ai>1?'s are':' is')+' played by the computer.':'No computer rivals.')):'';
}
document.querySelectorAll('#hotRow .opt').forEach(b=>{
  b.onclick=()=>{ cfg.hot=+b.dataset.hot; sfx.select(); renderHot(); };
});
document.querySelectorAll('#modeRow .opt').forEach(b=>{
  b.onclick=()=>{
    cfg.mode=b.dataset.mode;
    document.querySelectorAll('#modeRow .opt').forEach(o=>o.classList.remove('sel'));
    b.classList.add('sel');
    sfx.select();
  };
});
document.querySelectorAll('#diffRow .opt').forEach(b=>{
  b.onclick=()=>{
    cfg.diff=b.dataset.diff;
    document.querySelectorAll('#diffRow .opt').forEach(o=>o.classList.remove('sel'));
    b.classList.add('sel');
    sfx.select();
  };
});
document.querySelectorAll('#enRow .opt').forEach(b=>{
  b.onclick=()=>{
    cfg.enemies=+b.dataset.en;
    document.querySelectorAll('#enRow .opt').forEach(o=>o.classList.remove('sel'));
    b.classList.add('sel');
    sfx.select();
    renderHot();
  };
});
$('startBtn').onclick=()=>{ if(confirmAbandon($('startBtn'))) launchSolo(false); };
$('menuBtn').onclick=showSetup;

