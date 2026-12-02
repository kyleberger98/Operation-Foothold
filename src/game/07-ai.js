/* AI */
/* enemy turn speed (normal, fast or instant), saved per device */
const SPEEDS=[{v:1,l:'Normal',i:'\u25b6'},{v:2.5,l:'Fast',i:'\u25b6\u25b6'},{v:0,l:'Instant',i:'\u23ed'}];
let aiSpeed=1;
try{ const v=localStorage.getItem('foothold-ai-speed'); if(SPEEDS.some(s=>String(s.v)===v)) aiSpeed=+v; }catch(e){}
const aiDelay=ms=>aiSpeed?ms/aiSpeed:0;
/* the system reduced-motion setting: camera snaps instead of gliding, no idle bobbing or breathing rings */
const RM_Q=matchMedia('(prefers-reduced-motion: reduce)');
let RM=RM_Q.matches;
try{ RM_Q.addEventListener('change',e=>{ RM=e.matches; }); }catch(e){}
let followAI=!RM;
try{ const v=localStorage.getItem('foothold-follow'); if(v) followAI=v!=='off'; }catch(e){}
/* the camera glides to an enemy action only if you can see it, it's off screen, and following is on */
const aiPan=(x,y)=>{
  if(!aiSpeed||!followAI||!visXY(x,y)) return;
  const v=new THREE.Vector3(wx(x),TOP,wz(y)).project(camera);
  if(Math.abs(v.x)<0.8&&v.y<0.62&&v.y>-0.5) return;   // already in view
  panTo(x,y);
};
function syncSpeed(){
  const s=SPEEDS.find(x=>x.v===aiSpeed)||SPEEDS[0];
  $('speedBtn').innerHTML=`<i>${s.i}</i>${s.l}<span>enemy turns \u00b7 tap to change</span>`;
  $('speedBtn').title='Enemy turn speed (F)';
  const m=$('speedMenuBtn'); if(m) m.innerHTML='Enemy turns: <b>'+s.l+'</b>';
}
function cycleSpeed(){
  const i=SPEEDS.findIndex(x=>x.v===aiSpeed);
  aiSpeed=SPEEDS[(i+1)%SPEEDS.length].v;
  try{ localStorage.setItem('foothold-ai-speed', String(aiSpeed)); }catch(e){}
  syncSpeed(); sfx.select();
}
$('speedBtn').onclick=cycleSpeed;
$('speedMenuBtn').onclick=cycleSpeed;
syncSpeed();
const sleep=ms=>new Promise(r=>setTimeout(r,aiDelay(ms)));
setInterval(()=>{ if(!NET._lastTick||Date.now()-NET._lastTick>900) NET.timerTick(); }, 1000);   // background tabs get no frames
/* Counter picks. The strongest-unit rule is a good default. In tests a cost-per-star formula made the AI weaker by
   filling the army cap with cheap units. Only switch when the enemies near a city call for a specific answer.
   Returns null to fall back to the default. */
const aiSupportT={}, aiShipT={};   // turn each AI last built its support unit (Ambulance / Drone)
function counterPick(me,c,pool,foes){
  const fu=FACTION_UNIT[meta(me).faction.key];
  const near=foes.filter(f=>cheb(f,c)<=7).map(f=>f.u), n=t=>near.filter(q=>q.type===t).length;
  const mine=units.filter(q=>q.owner===me), m=t=>mine.filter(q=>q.type===t).length;
  if(n('HEL')>m('AA')&&pool.includes('AA')) return 'AA';                       // flak against helicopters
  if(n('TNK')>=2&&m('HEL')<2&&pool.includes('HEL')) return 'HEL';      // gunships against armour
  if(fu&&pool.includes(fu)&&!UNIT_TYPES[fu].medic&&!UNIT_TYPES[fu].sight&&m(fu)<2&&Math.random()<0.5) return fu;   // a couple of faction specials
  return null;
}
async function aiTurn(me){
  if(gameOver||!alive[me]) return;
  const g0=gen, stale=()=>gen!==g0||gameOver;
  if(isAI(me)){
    const victor=aiSurrenders(me);
    if(victor){
      eliminate(me, victor, true); refresh();
      if(!gameOver){ const nx=nextAlive(me); setTimeout(()=>{ if(gen===g0&&!gameOver) startTurn(nx); }, aiDelay(700)); }
      return;
    }
    aiDiplomacy(me);
  }
  const banner=$('turnBanner');
  banner.innerHTML=`<i class="tbDot"></i><span class="tbWho">${esc(meta(me).name)}</span><span class="tbVerb">is moving</span><span class="tbDots"><i></i><i></i><i></i></span>`;
  banner.style.setProperty('--fc',meta(me).css); banner.style.borderColor=''; banner.style.color='';
  banner.classList.add('show');
  $('speedBtn').hidden=false;
  // research: follow a build order, keeping a small reserve
  const AI_TECH_ORDER=['MINING','MARKS','MECH','DRILL','LOGI','MEDIC','URBAN','DRILLS','SIEGE','FORT','AVIA',
                       'ARMOR','HOSP','AIRDEF','SPG','TURBO','FWDOBS','RADIO','CAMO','CIVDEF','SAT'];
  const D=diff();
  // what it can see now or saw lately; it never reads units hidden in the fog
  const seen=aiLook(me), kn=aiKnow[me].e, foes=aiFoes(me,seen);
  // stars beyond three of its dearest unit are surplus, which go into buildings, techs and barracks
  const fu0=FACTION_UNIT[meta(me).faction.key];
  const dear=Math.max(...[fu0,'HEL','ART','TNK','SNP','INF'].filter(k=>k&&unitUnlocked(me,k)&&!UNIT_TYPES[k].medic&&!UNIT_TYPES[k].sight).map(k=>unitCost(me,k)));
  const rich=()=>D.sharp&&stars[me]>3*dear;
  // economy: harvest best value resources while comfortably affordable
  let did=true, hguard=0;
  while(did && hguard++<8){
    did=false;
    const opts=[];
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const t=tileAt(x,y);
      if(t.resource && resUnlocked(me,t.resource) && ownCityNear(x,y,me)) opts.push({x,y,r:RES_TYPES[t.resource],c:harvestCost(me,t.resource)});
    }
    opts.sort((a,b)=>(b.r.pop/b.c)-(a.r.pop/a.c));
    for(const o of opts){
      if(stars[me]>=o.c+D.reserve){ if(harvest(o.x,o.y,me)){ did=true; break; } }
    }
  }
  // buildings: after harvests, put spare stars into growth and income (two a turn at most)
  for(let i=0;i<2||(i<6&&rich());i++){
    const o=aiBuildPick(me); if(!o) break;
    if(stars[me]<bldCost(me,o.k)+D.reserve+2||!build(me,o.x,o.y,o.k)) break;
  }
  let learned=0;
  if(turn%D.every===0){
    let looked=0;
    // enemy helicopters on the map mean Field Radio and Air Defense come first
    let order=AI_TECH_ORDER;
    // the tech behind its faction's own unit comes third (with its prerequisite)
    if(waterShare()>=0.15){ const nv=['NAVAL','FLEET']; order=[...order.slice(0,4).filter(k=>!nv.includes(k)),'NAVAL',...order.slice(4,8).filter(k=>!nv.includes(k)),'FLEET',...order.slice(8).filter(k=>!nv.includes(k))]; }   // a watery map calls for a navy
    const fuReq=UNIT_REQ[FACTION_UNIT[meta(me).faction.key]];
    if(fuReq){ const chain=[TECHS[fuReq].req,fuReq].filter(Boolean); order=[...order.slice(0,2).filter(k=>!chain.includes(k)),...chain,...order.slice(2).filter(k=>!chain.includes(k))]; }
    if(D.sharp&&!hasTech(me,'AIRDEF')&&foes.some(f=>f.u.type==='HEL')) order=['RADIO','AIRDEF',...order.filter(k=>k!=='RADIO'&&k!=='AIRDEF')];
    for(const k of order){
      if(hasTech(me,k)||(TECHS[k].req&&!hasTech(me,TECHS[k].req))) continue;
      if(stars[me]>=techCost(k,me)+(TECHS[k].tier>=4?2:4)){ research(me,k); if(++learned>=D.techs&&!rich()) break; }
      if(++looked>=(rich()?8:3)) break;
    }
  }
  aiUsePower(me);
  aiRewards(me);
  refresh();
  await sleep(240); if(stale()) return;
  if(stale()) return;
  // training: the cap per turn grows with the empire
  const trainCap=D.sharp?Math.max(D.train,Math.floor(cityCount(me)/2)):D.train, flush=()=>D.sharp&&stars[me]>5*dear;   // a side this rich trains in every free city
  let trained=0;
  const trainAt=async()=>{
    const cities=[];
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const c=tileAt(x,y).city;
      if(c&&c.owner===me&&!unitAt(x,y)) cities.push({x,y,cap:c.capital});
    }
    cities.sort((a,b)=>b.cap-a.cap);
    for(const c of cities){
      if((trained>=trainCap&&!flush())||armySize(me)>=armyCap(me)) break;
      const enemyAir=foes.filter(f=>f.u.type==='HEL'&&cheb(f,c)<=6).length>units.filter(q=>q.owner===me&&q.type==='AA').length;
      const mine=units.filter(q=>q.owner===me);
      const artFull=mine.filter(q=>q.type==='ART').length*3>=Math.max(3,mine.length);
      const cost=k=>unitCost(me,k);
      const ok=k=>unitUnlocked(me,k) && cost(k)<=stars[me] && !(k==='ART'&&artFull) && (k!=='AA'||enemyAir);
      // easier AIs pick any affordable unit; sharper ones go for the strongest they can afford
      const fu=FACTION_UNIT[meta(me).faction.key];
      const pool=[fu,'AA','HEL','ART','TNK','SNP','INF'].filter(ok);   // ships are handled below
      const support=fu&&(UNIT_TYPES[fu].medic||UNIT_TYPES[fu].sight);   // a unit worth having one of, not a fighter
      const wantSupport=!!(support&&ok(fu)&&D.sharp&&mine.length>=5&&!mine.some(q=>q.type===fu)&&turn-(aiSupportT[me]??-99)>=6);
      const pick=D.sharp ? (wantSupport?fu:null) || (counterPick(me,c,pool,foes) || pool.find(k=>k!==fu && (k!=='HEL'||Math.random()<.5) && (k!=='AA'||(enemyAir&&Math.random()<.6))))
                         : pool[rnd(pool.length)];
      if(pick){ if(UNIT_TYPES[pick].medic||UNIT_TYPES[pick].sight) aiSupportT[me]=turn;
        stars[me]-=cost(pick); spawn(me,pick,c.x,c.y); trained++;
        const nu=units[units.length-1]; nu.moved=true; nu.attacked=true;
        log(me,`${meta(me).name} deploys ${UNIT_TYPES[pick].name}.`);
        refresh();
        if(visXY(c.x,c.y)){ aiPan(c.x,c.y); await sleep(280); if(stale()) return; }
      }
    }
  };
  // a rich side first steps units off its other cities so those cities can train: fit units toward the nearest
  // known enemy, wounded ones away from it
  if(flush()) for(const u of units.filter(q=>q.owner===me&&!q.moved&&tileAt(q.x,q.y).city&&!tileAt(q.x,q.y).city.capital)){
    let best=null, bs=1e9; const away=u.hp<=u.maxHp*0.6?-1:1;
    for(const p of reachable(u).values()){
      if(tileAt(p.x,p.y).city||(uRange(u)>1&&foes.some(f=>cheb(f,p)<=1))) continue;
      const sc=away*foes.reduce((m,f)=>Math.min(m,cheb(f,p)),99)-(tileAt(p.x,p.y).terrain==='forest'?0.5:0);
      if(sc<bs){ bs=sc; best=p; }
    }
    if(best){ const vis=visXY(u.x,u.y)||visXY(best.x,best.y); moveUnit(u,best.x,best.y); if(gameOver) return; refresh(); if(vis) await sleep(200); if(stale()) return; }
  }
  await trainAt(); if(stale()) return;
  // the navy: on a watery map, keep a few warships off the coast, more when the enemy brings its own
  if(D.sharp&&hasTech(me,'NAVAL')&&armySize(me)<armyCap(me)){
    const myShips=units.filter(q=>q.owner===me&&naval(q)&&q.type!=='LND').length;
    const foeShips=foes.filter(f=>naval(f.u)).length;
    const landArmy=units.filter(q=>q.owner===me&&!naval(q)).length;
    const want=Math.min(3, Math.ceil(foeShips*0.75)+(waterShare()>=0.15?1:0));   // ships can't take cities: keep the navy a supporting arm
    if(myShips<want&&landArmy>=4&&turn-(aiShipT[me]??-99)>=2){ aiShipT[me]=turn;
      const docks=[]; for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&c.owner===me&&coastSpot(x,y)) docks.push({x,y}); }
      const k=hasTech(me,'FLEET')?(foeShips>myShips?'DST':stars[me]>=unitCost(me,'BTL')+D.reserve?'BTL':'DST'):'PTB';
      if(docks.length&&stars[me]>=unitCost(me,k)+D.reserve){
        const d=docks[rnd(docks.length)], sp=coastSpot(d.x,d.y);
        stars[me]-=unitCost(me,k); spawn(me,k,sp.x,sp.y);
        const nu=units[units.length-1]; nu.moved=true; nu.attacked=true;
        log(me,`${meta(me).name} launches a ${UNIT_TYPES[k].name}.`);
        refresh();
      }
    }
  }
  // spare stars after training: develop cities, cheapest first
  {
    const own=[];
    const full=armySize(me)>=armyCap(me);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&c.owner===me&&canDevelop(c)&&(c.level<MAX_LEVEL||full||rich())) own.push({x,y,c}); }
    own.sort((a,b)=>developCost(a.c)-developCost(b.c));
    for(const o of own) if(stars[me]>=developCost(o.c)+D.reserve) develop(me,o.x,o.y);
    aiRewards(me);
  }
  // objectives: the rival cities and units it knows of, and ground it has not explored yet.
  // A partner it plans to attack counts as a rival, so its troops gather on that border.
  const objs=[], tgo=peaceWith(me).length?terrGrid():null, closed=(x,y)=>tgo&&tgo[y][x]&&relOf(me,tgo[y][x])==='peace'&&dip.warn[me+'>'+tgo[y][x]]==null;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const t=tileAt(x,y), c=t.city;
    if(!kn[y][x]){ if(t.terrain!=='water') objs.push({x,y,w:5}); continue; }
    if(c&&c.owner!==me&&(!c.owner||hostile(c.owner,me)||dip.warn[me+'>'+c.owner]!=null)&&!closed(x,y)) objs.push({x,y,w:c.capital?0:1});
    if(t.ruin) objs.push({x,y,w:t.ad?-2:0.5});
  }
  foes.forEach(f=>objs.push({x:f.x,y:f.y,w:2}));
  const inbound=p=>!!mx.ad&&p.x===mx.ad.x&&p.y===mx.ad.y;   // the announced airdrop tile: get there and hold it
  if(mx.ad) objs.push({x:mx.ad.x,y:mx.ad.y,w:-2});

  const aiPromote=()=>units.filter(q=>q.owner===me&&canPromote(q)&&q.hp<=q.maxHp-3).forEach(promote);
  aiPromote();
  // threats to the HQ: enemy units close enough to reach it soon
  let hq=null;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&c.capital&&c.owner===me) hq={x,y}; }
  const hqThreat=!!hq&&foes.some(f=>cheb(f,hq)<=3);
  const val=q=>UNIT_TYPES[q.type].cost+(q.vet?3:0);
  // sharper AIs weigh each attack with the battle forecast and skip ones that only feed the enemy
  const bestTarget=u=>{
    const list=attackTargets(u);
    if(!list.length) return null;
    if(!D.sharp) return list[rnd(list.length)];
    let best=null, bs=-1e9;
    for(const t of list){
      const f=forecast(u,t);
      const gain=f.kills?val(t)*1.5+10:val(t)*f.dmg/t.hp;
      const loss=f.dies?val(u)*1.5+10:val(u)*f.rdmg/u.hp;
      const nearHQ=hq&&cheb(t,hq)<=1;
      const s=gain-loss+(nearHQ?20:0);
      if(f.dies&&!f.kills&&!nearHQ) continue;
      if(s>bs){ bs=s; best=t; }
    }
    return bs>-2?best:null;
  };
  const roster=units.filter(u=>u.owner===me&&!u.attacked);
  if(D.sharp) roster.sort((a,b)=>uRange(b)-uRange(a));   // ranged fire first; melee units then finish the wounded and step in
  for(const u of roster){
    if(stale()) break;
    if(!units.includes(u)) continue; // killed earlier this turn
    let acted=false;
    // a unit that began its turn on a rival city takes it
    if(canCapture(u)){
      if(visXY(u.x,u.y)){ aiPan(u.x,u.y); await sleep(280); if(stale()) return; }
      captureCity(u);
      if(gameOver) break;
      refresh(); continue;
    }
    const guarding=(hq&&hqThreat&&u.x===hq.x&&u.y===hq.y)||inbound(u);
    // a Field Ambulance doesn't fight; it parks next to the most damaged friendly unit, out of the line of fire
    if(UNIT_TYPES[u.type].medic){
      const hurt=units.filter(q=>q.owner===me&&q!==u).sort((a,b)=>(b.maxHp-b.hp)-(a.maxHp-a.hp)||cheb(a,u)-cheb(b,u));
      const goal=hurt.find(q=>q.hp<q.maxHp)||hurt[0];
      const onCity=!!tileAt(u.x,u.y).city;
      if(goal&&(cheb(goal,u)>1||onCity)){
        let best=null, bs=1e9;
        for(const p of reachable(u).values()){
          const danger=foes.filter(f=>cheb(f,p)<=uRange(f.u)+1).length;
          const sc=Math.max(0,cheb(p,goal)-1)*3+danger*2+(tileAt(p.x,p.y).city?20:0);
          if(sc<bs){ bs=sc; best=p; }
        }
        if(best){ const vis=visXY(u.x,u.y)||visXY(best.x,best.y); moveUnit(u,best.x,best.y); if(gameOver) break; refresh(); if(vis) await sleep(240); if(stale()) return; }
      }
      continue;
    }
    if(UNIT_TYPES[u.type].sight){
      const kill=attackTargets(u).find(t=>{ const f=forecast(u,t); return f.kills||!f.rdmg; });
      if(kill){ attack(u,kill); refresh(); continue; }
      let best=null, bs=1e9;
      for(const p of reachable(u).values()){
        const near=foes.reduce((m,e)=>Math.min(m,cheb(e,p)),99);
        const danger=foes.filter(e=>cheb(e,p)<=uRange(e.u)+uMove(e.u)).length;
        const sc=Math.abs(near-4)+danger*3+(tileAt(p.x,p.y).city?5:0);
        if(sc<bs){ bs=sc; best=p; }
      }
      if(best){ const vis=visXY(u.x,u.y)||visXY(best.x,best.y); moveUnit(u,best.x,best.y); if(gameOver) break; refresh(); if(vis) await sleep(200); if(stale()) return; }
      continue;
    }
    let tg=bestTarget(u);
    if(tg){
      if(visXY(tg.x,tg.y)){ aiPan(tg.x,tg.y); await sleep(280); if(stale()) return; }
      attack(u,tg);
      acted=visXY(u.x,u.y);
    } else if(D.sharp&&!guarding&&u.hp<=u.maxHp*0.6&&!(hqThreat&&hq&&!unitAt(hq.x,hq.y))&&
              (hasTech(me,'MEDIC')||(hasTech(me,'HOSP')&&tileAt(u.x,u.y).city))&&!foes.some(f=>cheb(f,u)<=uMove(f.u)+uRange(f.u))){
      // wounded and out of reach of every enemy it knows of: rest a turn to heal
    } else if(!guarding && (Math.random()<D.press || (hqThreat&&hq&&!unitAt(hq.x,hq.y)))){
      const r=reachable(u);
      if(r.size){
        let best=null,bestScore=1e9;
        const ranged=uRange(u)>1;
        const wounded=D.sharp&&u.hp<=u.maxHp*0.35;
        // the HQ is threatened and empty: get a defender onto it
        if(hqThreat&&hq&&!unitAt(hq.x,hq.y)&&r.has(key(hq.x,hq.y))){ best={x:hq.x,y:hq.y}; bestScore=-2; }
        if(bestScore>=0&&!wounded) for(const p of r.values()){
          const c=tileAt(p.x,p.y).city;
          if((c&&c.owner!==me&&(!c.owner||hostile(c.owner,me)))||tileAt(p.x,p.y).ruin||inbound(p)){ best=p; bestScore=-1; break; }
        }
        if(bestScore>=0){
          for(const p of r.values()){
            let s=1e9;
            if(wounded){
              // fall back toward the nearest friendly city to heal
              for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&c.owner===me) s=Math.min(s,cheb(p,{x,y})*3); }
            } else for(const o of objs){
              // ranged units are happy anywhere within their reach of an enemy unit
              const d=cheb(p,o);
              s=Math.min(s, (o.w===2&&ranged?Math.max(0,d-uRange(u)+1):d)*3+o.w);
            }
            if(ranged&&foes.some(f=>cheb(f,p)<=1)) s+=4;   // don't walk up to melee range
            if(tileAt(p.x,p.y).terrain==='forest') s-=0.5;
            if(s<bestScore){bestScore=s;best=p;}
          }
        }
        if(best&&!(wounded&&bestScore>=1e9)){
          const wasVisible=visXY(u.x,u.y)||visXY(best.x,best.y);
          moveUnit(u,best.x,best.y);
          if(gameOver) break;
          acted=wasVisible;
          if(units.includes(u)&&canCapture(u)){ captureCity(u); if(gameOver) break; refresh(); continue; }
          tg=units.includes(u)?bestTarget(u):null;
          if(tg){
            if(visXY(u.x,u.y)){ aiPan(u.x,u.y); await sleep(240); if(stale()) return; }
            attack(u,tg);
            acted=acted||visXY(u.x,u.y);
          }
        }
      }
    }
    refresh();
    if(acted) await sleep(280); if(stale()) return;
  }
  // a rich side trains again in the cities its units have just left
  if(!stale()&&flush()) await trainAt();
  if(stale()){ banner.classList.remove('show'); $('speedBtn').hidden=true; return; }
  aiPromote();
  refresh();
  banner.classList.remove('show');
  $('speedBtn').hidden=true;
  const nx=nextAlive(me);
  setTimeout(()=>{ if(gen===g0&&!gameOver) startTurn(nx); }, aiDelay(280));
}

