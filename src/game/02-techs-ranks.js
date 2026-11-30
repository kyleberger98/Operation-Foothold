/* Tech tree */
const TECHS={
  MARKS:{key:'MARKS', name:'Marksmanship',      branch:'Combat',   tier:1, req:null,    unlocks:'Unlocks the Sniper. Infantry are trained with +2 HP.'},
  DRILLS:{key:'DRILLS',name:'Combat Drills',    branch:'Combat',   tier:2, req:'MARKS', unlocks:'Infantry and Snipers deal +30% damage, and Infantry gain +1 DEF.'},
  MECH: {key:'MECH',  name:'Mechanized Warfare',branch:'Combat',   tier:2, req:'MARKS', unlocks:'Unlocks the Tank. Tanks gain +1 DEF when attacked; their return fire is unchanged.'},
  ARMOR:{key:'ARMOR', name:'Composite Armor',   branch:'Combat',   tier:3, req:'MECH',  unlocks:'Tanks, Artillery and Flak gain +2 DEF.'},
  SIEGE:{key:'SIEGE', name:'Siege Doctrine',    branch:'Combat',   tier:3, req:'MECH',  unlocks:'Unlocks Artillery, whose blast also hits enemies next to the target for 50% damage.'},
  SPG:  {key:'SPG',   name:'Self-Propelled Guns',branch:'Combat',  tier:3, req:'SIEGE', unlocks:'Artillery can move and fire in the same turn, and gains +1 move.'},
  MINING:{key:'MINING',name:'Mining',           branch:'Industry', tier:1, req:null,    unlocks:'Unlocks ore harvesting (4\u2605 for +2 pop) and Quarries on mountains (+2 pop).'},
  DRILL:{key:'DRILL', name:'Oil Drilling',      branch:'Industry', tier:2, req:'MINING',unlocks:'Unlocks oil harvesting (6\u2605 for +3 pop). Every harvest costs 1\u2605 less.'},
  LOGI: {key:'LOGI',  name:'Logistics',         branch:'Industry', tier:2, req:'MINING',unlocks:'Units cost 1\u2605 less to train (never below 2\u2605), your army limit grows by 2, and you can build Factories.'},
  AVIA: {key:'AVIA',  name:'Aviation',          branch:'Industry', tier:3, req:'DRILL', unlocks:'Unlocks the Helicopter. Helicopters gain +1 DEF.'},
  NAVAL:{key:'NAVAL', name:'Naval Doctrine',    branch:'Industry', tier:2, req:'MINING',unlocks:'Coastal cities build Patrol Boats and Landing Craft, all ships gain +1 move, and you can build Ports.'},
  FLEET:{key:'FLEET', name:'Blue-Water Fleet',  branch:'Industry', tier:3, req:'NAVAL', unlocks:'Coastal cities build Destroyers and Battleships. All ships gain +1 ATK.'},
  URBAN:{key:'URBAN', name:'Urban Planning',    branch:'Industry', tier:3, req:'DRILL', unlocks:'Every city you hold yields +1\u2605 income (+2\u2605 at level 3 or more), and you can build Markets.'},
  TURBO:{key:'TURBO', name:'Turboshaft Engines',branch:'Industry', tier:3, req:'AVIA',  unlocks:'Helicopters gain +1 move and +1 ATK.'},
  MEDIC:{key:'MEDIC', name:'Field Medicine',    branch:'Support',  tier:1, req:null,    unlocks:'Units that skip a turn heal 3 HP.'},
  FORT: {key:'FORT',  name:'Fortification',     branch:'Support',  tier:2, req:'MEDIC', unlocks:'Your cities grant double defense (2x), and units attacking from your cities deal +25% damage.'},
  CAMO: {key:'CAMO',  name:'Camouflage',        branch:'Support',  tier:2, req:'MEDIC', unlocks:'Forest cover doubles defense (2x instead of 1.5x), and units attacking from a forest deal +20% damage.'},
  HOSP: {key:'HOSP',  name:'Field Hospitals',   branch:'Support',  tier:3, req:'FORT',  unlocks:'Units inside your cities heal 5 HP every turn, even after acting; anywhere in your territory they heal 2 HP.'},
  CIVDEF:{key:'CIVDEF',name:'Civil Defense',    branch:'Support',  tier:3, req:'FORT',  unlocks:'Artillery blasts deal half damage to your units and can\u2019t kill them inside your cities. Units in your cities gain +1 DEF.'},
  RADIO:{key:'RADIO', name:'Field Radio',       branch:'Intel',    tier:1, req:null,    unlocks:'+1 vision, every village and supply drop is revealed, and each supply drop you open (not airdrops) also yields +3\u2605.'},
  AIRDEF:{key:'AIRDEF',name:'Air Defense',      branch:'Intel',    tier:2, req:'RADIO', unlocks:'Unlocks the Flak Battery. Helicopters deal 25% less damage to all your units.'},
  FWDOBS:{key:'FWDOBS',name:'Forward Observers',branch:'Intel',    tier:3, req:'RADIO', unlocks:'Artillery and Flak gain +1 range, and Artillery, Flak, Mortars and ships deal +15% damage.'},
  SAT:  {key:'SAT',  name:'Satellite Network', branch:'Strategic', tier:4, req:'AVIA',  unlocks:'Reveals the whole map. Artillery and Flak gain +1 range, and precision targeting gives all units +10% damage.'},
}
const TECH_BRANCHES=['Combat','Industry','Support','Intel','Strategic'];
const UNIT_REQ={SNP:'MARKS', TNK:'MECH', ART:'SIEGE', AA:'AIRDEF', HEL:'AVIA', AMB:'MEDIC', SHK:'MARKS', MRT:'MECH', DRN:'RADIO', GRD:'FORT', STK:'MEDIC', HOV:'RADIO', PTB:'NAVAL', LND:'NAVAL', DST:'FLEET', BTL:'FLEET'};
const RES_REQ={ORE:'MINING', OIL:'DRILL'};

let tech; // {P:Set, A:Set}
const hasTech=(s,k)=>tech[s].has(k);
function cityCount(s){let n=0; map.flat().forEach(t=>{if(t.city&&t.city.owner===s)n++}); return n;}
let turnCities={};   // cities each side held when its turn began, so a capture doesn't raise prices mid-turn
function techCost(k,s){
  // a base price per tier plus tier x every city beyond the first (Polytopia scales by tier the same way),
  // so tier-1 techs stay cheap for a wide empire
  const tier=TECHS[k].tier, c=Math.max(1, turnCities[s]||cityCount(s));
  return [0,4,6,12,18][tier] + tier*(c-1);
}
function canResearch(s,k){
  const t=TECHS[k];
  if(hasTech(s,k)) return false;
  if(t.req&&!hasTech(s,t.req)) return false;
  return stars[s]>=techCost(k,s);
}
function research(s,k){
  if(!canResearch(s,k)) return false;
  stars[s]-=techCost(k,s);
  tech[s].add(k);
  if(s===MYSIDE) sfx.research();
  log(s, `${NET.on?meta(s).name+' researches':(s===MYSIDE?'You research':'Enemy researches')} ${TECHS[k].name}.`);
  if(k==='SAT' && s===MYSIDE){
    for(let y=0;y<H;y++)for(let x=0;x<W;x++) explored[y][x]=true;
    log('sys','Satellite network online: the entire region is now visible.');
  }
  return true;
}
const ownUnit=(s,k)=>!UNIT_TYPES[k].faction||(playerMeta[s]&&meta(s).faction.key===UNIT_TYPES[k].faction);
function unitUnlocked(s,k){ return ownUnit(s,k) && (!UNIT_REQ[k] || hasTech(s,UNIT_REQ[k])); }
function resUnlocked(s,k){ return !RES_REQ[k] || hasTech(s,RES_REQ[k]); }

let map, units, stars, turn, side, sel, gameOver, uid, gen=0;
let stats={kills:0,losses:0};
let tally={};   // per side: kills, losses, eliminations (for the score)
const tl=s=>tally[s]||(tally[s]={kills:0,losses:0,elims:0});
const SCORE_TURNS=30;
const gameMode=()=>((gcfg||cfg).mode==='score'&&!NET.on)?'score':'conquest';
const parTurns=()=>W+6+3*enemySides.length;   // win by this turn for three stars
function scoreParts(s){
  let cities=0, techs=tech[s]?tech[s].size*25:0, army=0;
  map.flat().forEach(t=>{ if(t.city&&t.city.owner===s) cities+=60+40*t.city.level; });
  for(const u of units) if(u.owner===s) army+=4*UNIT_TYPES[u.type].cost;
  const t=tl(s);
  return {Cities:cities, Research:techs, Army:army, 'Enemy units destroyed':t.kills*10, 'Factions eliminated':t.elims*250};
}
function scoreOf(s){ return Object.values(scoreParts(s)).reduce((a,b)=>a+b,0); }
function scoreLeader(){ return turnOrder.filter(s=>alive[s]).sort((a,b)=>scoreOf(b)-scoreOf(a))[0]; }
/* a shared victory is a full win only for a side that holds a third of the allies' cities or score */
function minorAlly(s){
  const w=dip.win; if(!w||!w.includes(s)||hotOn()) return false;
  const sum=f=>w.reduce((m,o)=>m+f(o),0), tc=sum(cityCount), ts=sum(scoreOf);
  return Math.max(tc?cityCount(s)/tc:0, ts?scoreOf(s)/ts:0)<1/3;
}
/* Medals and records, kept on this device */
const PROG_KEY='foothold-progress';
function loadProg(){ try{ return JSON.parse(localStorage.getItem(PROG_KEY))||{}; }catch(e){ return {}; } }
function medalRow(fk){
  const m=(loadProg().medals||{})[fk]||{};
  return '<div class="fmed">'+Object.keys(DIFFS).map(d=>{ const n=m[d]||0;
    return `<span class="md s${n}" title="${DIFFS[d].name}: ${n} of 3 stars">${DIFFS[d].name[0]} ${n?'★'.repeat(n):'–'}</span>`; }).join('')+'</div>';
}
function renderProgress(){
  const p=loadProg(), el=$('progLine'); if(!el) return;
  let stars=0; for(const f in (p.medals||{})) for(const d in p.medals[f]) stars+=p.medals[f][d];
  el.hidden=!p.games;
  el.textContent='★ '+stars+' of '+(Object.keys(FACTIONS).length*Object.keys(DIFFS).length*3)+' medal stars · '+(p.wins||0)+' win'+((p.wins||0)===1?'':'s')+' in '+(p.games||0)+' game'+((p.games||0)===1?'':'s');
}
function recordResult(won, stars, score){
  const p=loadProg(), f=meta(MYSIDE).faction.key, d=(gcfg||cfg).diff||'normal';
  p.games=(p.games||0)+1; if(won) p.wins=(p.wins||0)+1;
  p.medals=p.medals||{}; p.medals[f]=p.medals[f]||{};
  const old=p.medals[f][d]||0, up=stars>old; if(up) p.medals[f][d]=stars;
  const bk=[gameMode(),W,enemySides.length,d].join('|'); p.best=p.best||{};
  const ob=p.best[bk]||0, nb=score>ob; if(nb) p.best[bk]=score;
  try{ localStorage.setItem(PROG_KEY, JSON.stringify(p)); }catch(e){}
  return {up, old, nb, ob};
}
/* Commander rank, earned only by playing games. Unlocks change looks, never gameplay. */
const RANKS=['Recruit','Private','Private First Class','Lance Corporal','Corporal','Sergeant','Staff Sergeant','Sergeant First Class','Master Sergeant','First Sergeant',
  'Sergeant Major','Warrant Officer','Chief Warrant Officer','Second Lieutenant','First Lieutenant','Captain','Senior Captain','Major','Senior Major','Lieutenant Colonel',
  'Colonel','Senior Colonel','Brigadier','Major General','Lieutenant General','General','Senior General','Army General','Field Marshal','Supreme Commander'];
const rankNeed=n=>150+50*(n-1);   // XP to climb from rank n to n+1: about 140 games to reach the top
function rankOf(xp){ let n=1; xp=xp||0; while(n<RANKS.length&&xp>=rankNeed(n)){ xp-=rankNeed(n); n++; } return {n, name:RANKS[n-1], into:xp, need:n<RANKS.length?rankNeed(n):0}; }
const rankTier=n=>n<=10?1:n<=20?2:3;
const rankBadge=(n,sm)=>`<i class="rkBadge ${sm?'sm ':''}t${rankTier(n)}">${n}</i>`;
/* XP for one finished game: mostly for playing it out, a little extra for winning */
const gameXP=won=>50+5*Math.min(turn,40)+Math.round(50*won);   // won: true, false, or a share for a minor allied win
const THEMES={
  temperate:{name:'Temperate', rank:1, sw:'#4f6b47', fx:null},
  autumn:{name:'Autumn', rank:3, sw:'#b3652a', fx:'leaves', oaks:2, m:{'M.plains':0x7d8a45,'M.plains2':0x75803f,'M.plains3':0x86924c,'M.forest':0x5f5a2c,'S.plains':0x4a4a28,'S.forest':0x3c3a1e,'M.leaf':0xc0782c,'M.leaf2':0xa65a22,
    'E.leaf':0xd27a2a,'E.leaf2':0xb3521f,'E.leafY':0xe8b13c,'E.pine':0x3f5a30,'E.pine2':0x55693a,'E.pine3':0x34482a,'E.grass':0x8a8a40}, hemi:[0xf0e2c8,0x5a4a2a,0.62], sun:[0xffd9a8,0.98]},
  desert:{name:'Desert', rank:6, sw:'#d2b06e', fx:'dust', trees:['PALM','PALM2','PALM','CACTUS'], oaks:0, bush:'CACTUS', decor:'CACTUS', tufts:0.4,
    m:{'E.frond':0x6f9a3e,'E.frond2':0x5a8436,'M.plains':0xc4a262,'M.plains2':0xbb9a59,'M.plains3':0xcbaa6c,'M.forest':0x9c8a4a,'M.mountain':0x9a6544,'S.plains':0x8f6f3c,'S.forest':0x6f5f30,'S.mountain':0x6f4a32,
    'M.leaf':0x8f9440,'M.leaf2':0x7a8436,'E.pine':0x5f7a3a,'E.pine2':0x6f8a42,'E.pine3':0x4f6a32,'E.leaf':0x7f9a3e,'E.leaf2':0x6a8a36,'E.leafY':0xa8b04a,'E.rock':0xb07850,'E.rock2':0x95633f,'E.rockD':0x7a5034,
    'E.snow':0xd9a46c,'M.rock':0xa8744c,'shore':0xe6cf98,'M.sand':0xd8c08a}, deep:0x1a6a78, shallow:0x45b3a3, ocean:0x1a5e6a,
    hemi:[0xf4e6c8,0x7a5f3a,0.56], sun:[0xfff0cc,0.92], sky:['#1d4660','#3d7290','#b9a77f','#7d6a4c'], fog:0xa89a76},
  winter:{name:'Winter', rank:10, sw:'#dfe6ea', fx:'snow', trees:['SNOWPINE','SNOWFIR','SNOWPINE','PINE'], oaks:0, bush:'DRIFT', decor:'DRIFT', tufts:0.3, m:{'M.plains':0xdfe6ea,'M.plains2':0xd5dde2,'M.plains3':0xe7edf0,'M.forest':0xc4d0d4,'M.mountain':0x8a959c,'S.plains':0x7d8a92,'S.forest':0x6a777e,'S.mountain':0x5a646c,
    'M.leaf':0xb9c6c9,'M.leaf2':0xa9b8bc,'E.pine':0x2c4d42,'E.pine2':0x3a5d50,'E.pine3':0x24403a,'E.leaf':0xc6d2d4,'E.leaf2':0xaebcc0,'E.leafY':0xd8e0e2,'E.grass':0xc9d3d6,'E.rock':0x8d979e,'shore':0xe9eef0,'M.sand':0xcfd6d9},
    deep:0x2a5672, shallow:0x86b9c9, ocean:0x24506a, hemi:[0xeaf2ff,0x6a7a88,0.7], sun:[0xf2f6ff,0.88], sky:['#1a2a3a','#3a5a74','#8aa6b8','#4a6478'], fog:0x8aa6b8},
  tropical:{name:'Tropical', rank:14, sw:'#34cbc4', fx:'pollen', trees:['PALM','OAK','PALM2','OAK'], oaks:0, m:{'M.plains':0x3f7c36,'M.plains2':0x397331,'M.plains3':0x46853c,'M.forest':0x2a6f34,'S.plains':0x3c7a32,'S.forest':0x245f2c,'M.leaf':0x3fa046,'M.leaf2':0x4ab452,
    'E.pine':0x2a8a42,'E.pine2':0x38a050,'E.pine3':0x1f7034,'E.leaf':0x48b84a,'E.leaf2':0x36a040,'E.leafY':0x8cc046,'E.grass':0x4f9a40,'shore':0xf2e2a6,'M.sand':0xeedc9a},
    deep:0x0f6f96, shallow:0x34cbc4, ocean:0x0f6688, hemi:[0xe8fbff,0x3f7a3a,0.58], sun:[0xfff4dc,0.95], sky:['#0c4a6e','#1f7aa0','#5fb8cc','#1a6e8a'], fog:0x4aa8bf},
  dusk:{name:'Dusk', rank:19, sw:'#c2604a', fx:'fireflies', m:{'E.glass':[0x86bfd6,0x5a6a40],'E.lit':[0xffd98e,0xe0a040]}, deep:0x2a4466, shallow:0x4a7a8a, ocean:0x2a3550,
    hemi:[0x9a8ab8,0x3a3a30,0.55], sun:[0xff9a5a,0.95], fill:0x6a5aa8, sky:['#1a1030','#4a2a50','#c2604a','#3a2440'], fog:0x7a4248},
  ash:{name:'Ashlands', rank:25, sw:'#e0562a', fx:'embers', trees:['DEAD','DEAD2','PINE','DEAD'], oaks:0, bush:'ROCKS', decor:'DEAD', tufts:0.5, m:{'E.ember':[0xff7a2a,0xd04010],'M.plains':0x4a4a46,'M.plains2':0x44443f,'M.plains3':0x52524c,'M.forest':0x3a3a34,'M.mountain':0x3a3436,'S.plains':0x2a2a28,'S.forest':0x262622,'S.mountain':0x231f20,
    'M.leaf':0x5a5a40,'M.leaf2':0x4f4f38,'E.pine':0x2f3a2c,'E.pine2':0x3a4432,'E.pine3':0x283226,'E.leaf':0x6a5a3a,'E.leaf2':0x5a4a30,'E.leafY':0x8a6a3a,'E.rock':0x4a4446,'E.rock2':0x3a3436,'E.rockD':0x2a2426,
    'E.snow':[0xe0562a,0xa02a08],'E.grass':0x5a5a44,'shore':0x5a5650,'M.sand':0x6a6258}, deep:0x1f3a44, shallow:0x2f5a5a, ocean:0x1a2c34,
    hemi:[0xd8c0b0,0x3a2a24,0.6], sun:[0xffc49a,0.95], sky:['#120c0c','#2e1a18','#6a3a2a','#24140f'], fog:0x4a2c22},
};
/* finishes are lit like metal; sp = specular highlight colour, sh = shininess, em = faint glow */
const FINISHES={std:{name:'Standard', rank:1}, gunmetal:{name:'Gunmetal', rank:4, c:0x4a5258, sp:0x8a9aa8, sh:55}, arctic:{name:'Arctic', rank:8, c:0xe2e9ee, sp:0x40484c, sh:14},
  bronze:{name:'Bronze', rank:12, c:0x9a6232, sp:0xffc890, sh:70}, carbon:{name:'Carbon', rank:16, c:0x18191b, sp:0x7a8288, sh:110},
  chrome:{name:'Chrome', rank:21, c:0xaeb6bc, sp:0xffffff, sh:140}, gold:{name:'Gold', rank:27, c:0xd9a636, sp:0xfff2c0, sh:110, em:0x2a1a00}};
const EMBLEMS={none:{name:'Plain', rank:1}, star:{name:'Star', rank:2}, chevron:{name:'Chevron', rank:5}, bolt:{name:'Bolt', rank:9}, diamond:{name:'Diamond', rank:13},
  crown:{name:'Crown', rank:17}, shield:{name:'Shield', rank:23}, laurel:{name:'Laurel', rank:28}, gstar:{name:'Gold star', rank:30}};
function cosmetics(){ const p=loadProg(), c=Object.assign({theme:'temperate',finish:'std',emblem:'none'}, p.cos||{}), n=rankOf(p.xp).n;
  if(!THEMES[c.theme]||THEMES[c.theme].rank>n) c.theme='temperate';
  if(!FINISHES[c.finish]||FINISHES[c.finish].rank>n) c.finish='std';
  if(!EMBLEMS[c.emblem]||EMBLEMS[c.emblem].rank>n) c.emblem='none';
  return c; }
function setCosmetic(k,v){ const p=loadProg(); p.cos=Object.assign({}, p.cos||{}, {[k]:v}); try{ localStorage.setItem(PROG_KEY, JSON.stringify(p)); }catch(e){} }
function unlockItemsAt(n){
  const out=[];
  for(const [k,t] of Object.entries(THEMES)) if(t.rank===n) out.push({kind:'theme',k,label:t.name+' board theme'});
  for(const [k,t] of Object.entries(FINISHES)) if(t.rank===n) out.push({kind:'finish',k,label:t.name+' unit finish'});
  for(const [k,t] of Object.entries(EMBLEMS)) if(t.rank===n) out.push({kind:'emblem',k,label:t.name+' flag emblem'});
  return out;
}
function unlocksAt(n){
  const out=[];
  for(const [k,t] of Object.entries(THEMES)) if(t.rank===n) out.push(t.name+' board theme');
  for(const [k,t] of Object.entries(FINISHES)) if(t.rank===n) out.push(t.name+' unit finish');
  for(const [k,t] of Object.entries(EMBLEMS)) if(t.rank===n) out.push(t.name+' flag emblem');
  return out;
}
let xpDone=false;   // this game's XP is paid (a player knocked out early is paid at once)
function awardXP(won){
  const p=loadProg(), before=rankOf(p.xp), g=gameXP(won);
  p.xp=(p.xp||0)+g; p.played=(p.played||0)+1;
  try{ localStorage.setItem(PROG_KEY, JSON.stringify(p)); }catch(e){}
  const after=rankOf(p.xp), unl=[], items=[];
  for(let n=before.n+1;n<=after.n;n++){ unl.push(...unlocksAt(n)); items.push(...unlockItemsAt(n)); }
  return {g, before, after, unl, items};
}
function xpHtml(r){
  const a=r.after, pct=a.need?Math.round(a.into/a.need*100):100;
  return `<div class="ovXp"><div class="xpHead">${rankBadge(a.n,true)}<div><b>+${r.g} XP</b> · ${a.name}`+
    (a.n>r.before.n?` <span class="rkUp">Promoted</span>`:'')+`</div></div>`+
    `<div class="xpBar"><i style="width:${pct}%"></i></div>`+
    `<div class="xpTxt">${a.need?a.into+' / '+a.need+' XP to '+RANKS[a.n]:'Top rank reached'}</div>`+
    (r.unl.length?`<div class="xpTxt rkUp">Unlocked: ${r.unl.join(', ')}. Pick it in Profile.</div>`+
      `<div class="unlRow">${(r.items||[]).map(it=>`<span class="unlCard"${it.kind==='theme'?` style="background:${themeSky(it.k)}"`:''}><img src="${unlockThumb(it.kind,it.k)}" alt=""><i>${esc(it.label)}</i></span>`).join('')}</div>`:'')+`</div>`;
}
function renderProfile(){
  const p=loadProg(), r=rankOf(p.xp), c=cosmetics(), pct=r.need?Math.round(r.into/r.need*100):100;
  let stars=0; for(const f in (p.medals||{})) for(const d in p.medals[f]) stars+=p.medals[f][d];
  let next=null; for(let n=r.n+1;n<=RANKS.length&&!next;n++){ const u=unlocksAt(n); if(u.length) next={n,u}; }
  const row=(kind,table,cur,sw)=>`<div class="optRow cosRow">`+Object.entries(table).map(([k,t])=>{
    const lock=t.rank>r.n;
    return `<button class="opt${k===cur?' sel':''}${lock?' locked':''}" data-cos="${kind}" data-k="${k}"${lock?' disabled':''}>${sw(k,t)}${t.name}<span>${lock?'Rank '+t.rank:k===cur?'in use':'unlocked'}</span></button>`; }).join('')+`</div>`;
  $('profileBody').innerHTML=
    `<div class="rkHead">${rankBadge(r.n)}<div><div class="rkName">${r.name}</div><div class="rkSub">Rank ${r.n} of ${RANKS.length} · ${p.played||0} game${(p.played||0)===1?'':'s'} played</div></div></div>`+
    `<div class="xpBar"><i style="width:${pct}%"></i></div>`+
    `<div class="xpTxt">${r.need?r.into+' / '+r.need+' XP to '+RANKS[r.n]:'Top rank reached. Every unlock is yours'}. Every finished game earns XP, with more for longer games and a little extra for a win.</div>`+
    (next?`<div class="xpTxt" style="color:var(--amber);margin-top:4px">Next unlock at rank ${next.n}: ${next.u.join(', ')}</div>`:'')+
    `<div class="xpTxt" style="margin-top:4px">★ ${stars} medal stars · ${p.wins||0} solo wins</div>`+
    `<div class="sec">Board theme <span class="secNote">scenery, weather and light</span></div>`+row('theme',THEMES,c.theme,(k,t)=>`<img class="pvT" src="${themeThumb(k)}" alt="" style="background:${themeSky(k)}">`)+
    `<div class="sec">Unit finish <span class="secNote">trim on your own units</span></div>`+row('finish',FINISHES,c.finish,(k,t)=>`<img class="pvF" src="${finishThumb(k)}" alt="">`)+
    `<div class="sec">City flag emblem <span class="secNote">on the flags of your cities</span></div>`+row('emblem',EMBLEMS,c.emblem,(k)=>`<img class="pvE" src="${flagThumb(k)}" alt="">`)+
    `<div class="saveNote" style="text-align:left">Unlocks only change how things look. They never affect a battle, and online opponents play on equal terms.</div>`;
  $('profileBody').querySelectorAll('[data-cos]').forEach(b=>b.onclick=()=>{
    setCosmetic(b.dataset.cos, b.dataset.k); sfx.select();
    if(b.dataset.cos==='theme') applyTheme(b.dataset.k);
    if(b.dataset.cos==='finish') refreshUnitFinish();
    if(b.dataset.cos==='emblem'&&map) syncCities();
    renderProfile();
  });
}
function renderRankBtn(){
  const p=loadProg(), r=rankOf(p.xp); if(!$('pbInfo')) return;
  $('pbBadge').className='rkBadge t'+rankTier(r.n); $('pbBadge').textContent=r.n;
  $('pbInfo').textContent=r.name+(r.need?' · '+r.into+'/'+r.need+' XP':'');
}
/* end-screen result panel with stars, score breakdown and the rivals' scores */
function resultHtml(winner, firstTime){
  const hot=hotOn(), me=hot?winner:MYSIDE, won=winner===me, solo=!NET.on&&!hot, mode=gameMode();
  const parts=scoreParts(me);
  let stars=0, note='';
  if(mode==='score'){
    const others=turnOrder.filter(s=>s!==me).map(scoreOf), second=Math.max(0,...others);
    stars=won?((scoreOf(me)>=second*1.25||!turnOrder.some(s=>s!==me&&alive[s]))?3:2):(alive[me]?1:0);
    note=won?(stars===3?'A commanding lead.':'Three stars need a 25% lead over the runner-up.'):(alive[me]?'One star for holding out. Finish with the top score for more.':'');
  } else {
    const par=parTurns();
    if(won&&minorAlly(me)){
      parts['Allied victory']=150; stars=1;
      note='A full win needs a third of the allied cities or score.';
    } else if(won&&mx.tu&&turnOrder.some(s=>s!==me&&alive[s])){ stars=1; note='Won on score when time ran out. Take every HQ for more stars.'; }
    else if(won){
      parts['Victory']=500; parts['Speed bonus']=30*Math.max(0,par+8-turn);
      stars=turn<=par?3:turn<=par+8?2:1;
      note=stars===3?'Won by turn '+par+'.':stars===2?'Three stars need a win by turn '+par+'.':'Two stars need a win by turn '+(par+8)+'.';
    }
  }
  const total=Object.values(parts).reduce((a,b)=>a+b,0);
  let rec=null;
  const helped=['nofog','rich'].filter(mod);   // modifiers that make the game easier don't count toward medals
  if(solo&&firstTime&&!helped.length) rec=recordResult(won&&!minorAlly(me), stars, total);
  const fac=meta(me).faction, dn=(DIFFS[(gcfg||cfg).diff]||DIFFS.normal).name;
  const board=turnOrder.map(s=>({s, v:s===me?total:scoreOf(s)})).sort((a,b)=>b.v-a.v)
    .map(o=>`<span class="${alive[o.s]?'':'out'}" style="color:${meta(o.s).css}">${NET.on&&NET.ranks[o.s]?rankBadge(NET.ranks[o.s].rk||1,true)+' ':''}${esc(meta(o.s).name)}${hot?(HOT.includes(o.s)?' · '+pname(o.s):''):(o.s===me?' (you)':'')}</span><b>${o.v}</b>`).join('');
  return (solo?`<div class="ovStars">${'★'.repeat(stars)}<i>${'★'.repeat(3-stars)}</i></div>`:'')+
    `<div class="ovBig">${total} points</div>`+
    (note&&solo?`<div class="ovNote">${note}</div>`:'')+
    (solo&&helped.length?`<div class="ovNote">No medal with ${helped.map(k=>MODS[k].name).join(' / ')} on.</div>`:'')+
    (rec&&rec.up?`<div class="ovNote">New medal: ${fac.name} · ${dn} ${'★'.repeat(stars)}</div>`:'')+
    (rec&&rec.nb&&rec.ob?`<div class="ovNote">New best score (was ${rec.ob})</div>`:'')+
    `<div class="ovGrid">${Object.entries(parts).filter(([,v])=>v).map(([k,v])=>`<span>${k}</span><b>${v}</b>`).join('')}</div>`+
    `<div class="ovBoard">${board}</div>`;
}

const rnd=n=>Math.floor(Math.random()*n);
const key=(x,y)=>x+','+y;
const inb=(x,y)=>x>=0&&x<W&&y>=0&&y<H;
const cheb=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
const unitAt=(x,y)=>units.find(u=>u.x===x&&u.y===y);
const tileAt=(x,y)=>map[y][x];

