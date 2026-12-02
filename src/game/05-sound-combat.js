/* Sound, synthesized in the browser with no audio files */
/* muted silences everything (the speaker button, M); effects also have their own level. Both are saved per device. */
let muted=false, actx=null, sfxLevel='on';
try{ muted=localStorage.getItem('foothold-sound')==='off'; const v=localStorage.getItem('foothold-sfx'); if(v==='low'||v==='off') sfxLevel=v; }catch(e){}
const sfxVol=()=>muted||sfxLevel==='off'?0:sfxLevel==='low'?0.4:1;
function ac(){ if(!actx) actx=new (window.AudioContext||window.webkitAudioContext)(); return actx; }
function tone(f,dur,type='sine',vol=0.13,slide=0){
  vol*=sfxVol(); if(!vol) return;
  try{
    const a=ac(), o=a.createOscillator(), g=a.createGain();
    o.type=type; o.frequency.value=f;
    if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,f+slide), a.currentTime+dur);
    g.gain.setValueAtTime(vol,a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001,a.currentTime+dur);
    o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime+dur);
  }catch(e){}
}
function noiseHit(dur,vol){
  vol*=sfxVol(); if(!vol) return;
  try{
    const a=ac(), b=a.createBuffer(1,a.sampleRate*dur,a.sampleRate), d=b.getChannelData(0);
    for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*(1-i/d.length);
    const s=a.createBufferSource(); s.buffer=b;
    const f=a.createBiquadFilter(); f.type='lowpass'; f.frequency.value=850;
    const g=a.createGain(); g.gain.value=vol;
    s.connect(f).connect(g).connect(a.destination); s.start();
  }catch(e){}
}
const sfx={
  select:()=>tone(620,0.06,'triangle',0.09),
  move:()=>tone(300,0.12,'sine',0.09,150),
  shoot:()=>{tone(165,0.08,'square',0.12,-60); noiseHit(0.07,0.07);},
  // each weapon sounds a little different: rifle cracks, a cannon thump, a shell's launch
  gun:t=>{ const w=GUN_OF[t]||'rifle', g=GUNS[w]||GUNS.rifle;
    if(g.arc){ tone(95,0.22,'sine',0.16,-45); noiseHit(0.18,0.1); return; }
    if(g.big){ tone(80,0.2,'square',0.14,-40); noiseHit(0.22,0.16); if(g.n>1) setTimeout(()=>{ tone(75,0.2,'square',0.12,-40); noiseHit(0.2,0.14); },g.gap*1000); return; }
    if(g.melee){ noiseHit(0.25,0.16); tone(60,0.2,'sine',0.14,-25); return; }
    const n=Math.min(g.n||1,4), f=w==='sniper'?260:w==='flak'?140:190;
    for(let i=0;i<n;i++) setTimeout(()=>{ tone(f,0.05,'square',w==='sniper'?0.13:0.08,-70); noiseHit(w==='sniper'?0.12:0.05,w==='sniper'?0.11:0.06); }, i*(g.gap||0)*1000); },
  boom:()=>noiseHit(0.4,0.22),
  capture:()=>{tone(440,0.1,'triangle',0.12); setTimeout(()=>tone(660,0.16,'triangle',0.12),95);},
  research:()=>[520,660,784].forEach((f,i)=>setTimeout(()=>tone(f,0.09,'triangle',0.1),i*70)),
  level:()=>[392,494,587,784].forEach((f,i)=>setTimeout(()=>tone(f,0.08,'triangle',0.1),i*60)),
  harvest:()=>tone(500,0.1,'sine',0.1,130),
  deploy:()=>tone(235,0.12,'square',0.09,55),
  endturn:()=>tone(190,0.16,'sine',0.1,-70),
  denied:()=>tone(115,0.14,'sawtooth',0.08),
};

/* Combat uses one damage formula, calcDamage, for attacks, forecasts and splash */
/* City rewards. Every level-up offers a choice of two, as in Polytopia */
const TREASURY=15;   // stars from the level-5 Treasury
const CITY_REWARDS={
  2:[{k:'workshop', name:'Workshop',        icon:'gear',   desc:'+1\u2605 income every turn'},
     {k:'scouts',   name:'Scouts',          icon:'eye',    desc:'This city sees 4 tiles, and you gain 2\u2605'}],
  3:[{k:'walls',    name:'City walls',      icon:'wall',   desc:'Units defending this city get +50% defense'},
     {k:'chest',    name:'War chest',       icon:'chest',  desc:'Gain 5\u2605 right now'}],
  4:[{k:'growth',   name:'Population boom', icon:'pop',    desc:'+3 population toward the next level'},
     {k:'borders',  name:'Wider borders',   icon:'border', desc:'Territory grows to 5\u00d75, bringing more resources in reach'}],
  5:[{k:'command',  name:'Command post',    icon:'gear',   desc:'+3\u2605 income every turn and +2 army size'},
     {k:'treasury', name:'Treasury',        icon:'chest',  desc:'Gain '+TREASURY+'\u2605 right now'}],
};
function applyReward(s,x,y,pick){
  const c=inb(x,y)?tileAt(x,y).city:null;
  if(!c||c.owner!==s||!c.rw||!c.rw.length) return false;
  const opt=(CITY_REWARDS[c.rw[0]]||[])[pick];
  if(!opt||(opt.k==='walls'&&c.walls)) return false;   // walls can't be built twice
  c.rw.shift();
  if(opt.k==='workshop') c.bonus=(c.bonus||0)+1;
  else if(opt.k==='command'){ c.bonus=(c.bonus||0)+3; c.cmd=true; }
  else if(opt.k==='scouts'){ c.scout=true; stars[s]+=2; }
  else if(opt.k==='walls') c.walls=true;
  else if(opt.k==='chest') stars[s]+=5;
  else if(opt.k==='borders') c.border=2;
  else if(opt.k==='growth'){ if(addPop(c,3).length) fx.popup(x,y,'LEVEL '+c.level+'!','#f0b35c'); }
  else if(opt.k==='treasury') stars[s]+=TREASURY;
  fx.popup(x,y,opt.name.toUpperCase(),'#8fd89a');
  return true;
}
/* the AI's picks: income early, walls on its HQ, wider borders when they reach more resources, and the Command post's
   lasting income over the Treasury */
function aiRewards(s){
  map.forEach((row,y)=>row.forEach((t,x)=>{
    const c=t.city;
    for(let g=0; c&&c.owner===s&&c.rw&&c.rw.length&&g<6; g++){
      const lvl=c.rw[0];
      let pick=0;
      if(lvl===3) pick=c.capital&&!c.walls?0:1;   // a walled city (every Iron Bastion city) takes the War chest
      else if(lvl===4){
        let n=0;
        for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)
          if(Math.max(Math.abs(dx),Math.abs(dy))===2&&inb(x+dx,y+dy)&&tileAt(x+dx,y+dy).resource) n++;
        pick=n>=2?1:0;
      }
      if(!applyReward(s,x,y,pick)) break;
    }
  }));
}
/* Veterans. Three kills earn a promotion (+5 max HP and a full heal), taken whenever the owner chooses */
const canPromote=u=>!!u&&(u.kills||0)>=3&&!u.vet;
function creditKill(k){
  if(!k||!units.includes(k)) return;
  k.kills=(k.kills||0)+1;
  if(k.kills===3&&!k.vet){
    fx.popup(k.x,k.y,'\u2605 PROMOTION','#f0b35c');
    log(k.owner, `${UNIT_TYPES[k.type].name} earned a promotion: select it and tap Promote.`);
  }
}
function promote(u){
  if(!canPromote(u)) return false;
  u.vet=true; u.maxHp+=5; u.hp=u.maxHp;
  fx.popup(u.x,u.y,'\u2605 VETERAN','#f0b35c');
  if(u.owner===MYSIDE) sfx.level();
  return true;
}
/* a sunk Landing Craft takes its passenger with it: count the loss and name it in the log */
function cargoLost(c,by){ if(!c.cargo) return ''; recKill(c.cargo.owner,by); return ', with the '+UNIT_TYPES[c.cargo.type].name+' aboard'; }
function recKill(victim, by){
  if(by===MYSIDE) stats.kills++;
  if(victim===MYSIDE) stats.losses++;
  if(by&&playerMeta[by]) tl(by).kills++;
  if(victim&&playerMeta[victim]) tl(victim).losses++;
  NET.evt({t:'kill',o:victim,b:by});
}
function calcDamage(u,d,frac){
  const ut=UNIT_TYPES[u.type], dt=UNIT_TYPES[d.type];
  const effAtk=uAtk(u)*atkMult(u,d);
  const AF=effAtk*(u.hp/u.maxHp);
  const DF=uDef(d)*defMult(u,d)*(d.hp/d.maxHp)*defBonus(d)*guardAura(d);
  const drill=techDmg(u,d);
  const rage=(pw.rage[u.owner]===turn&&side===u.owner?2:1)*(pw.ghost[u.owner]===turn&&side===u.owner?1.1:1);   // All-Out Assault, Ambush
  const dmg=Math.max(1, Math.round(AF/(AF+DF)*effAtk*4.5*(frac||1)*drill*rage*shieldMul(d.owner)));
  return {dmg, AF, DF};
}

/* Counter bonuses */
// damage multiplier by attacker type, then defender type
const ATK_BONUS={
  SNP:{INF:1.25},  // snipers pick off infantry
  HEL:{TNK:1.75},   // gunships hunt armor
  AA:{HEL:1.75},   // flak shreds rotorcraft
  DST:{PTB:1.5, LND:1.5, DST:1.5, BTL:1.5},   // destroyers hunt ships
};
// defense multiplier by defender type, then attacker type
const DEF_BONUS={
  TNK:{SNP:1.25},  // small-arms sniper fire barely scratches armor
  PTB:{SNP:1.25}, DST:{SNP:1.25}, BTL:{SNP:1.25},   // rifle fire barely scratches a hull
  AA:{HEL:1.5},    // flak crews are dug in against air attack
  HEL:{TNK:1.5},   // a tank's main gun can barely track a gunship
};
function atkMult(a,d){
  const fa=UNIT_TYPES[a.type].forestAtk&&inb(a.x,a.y)&&tileAt(a.x,a.y).terrain==='forest'?UNIT_TYPES[a.type].forestAtk:1;
  return ((ATK_BONUS[a.type]&&ATK_BONUS[a.type][d.type])||1)*fa;
}
/* a Guardian shields the friendly units around it */
function guardAura(d){
  for(const g of units) if(g!==d&&g.owner===d.owner&&UNIT_TYPES[g.type].aura&&cheb(g,d)<=1) return UNIT_TYPES[g.type].aura;
  return 1;
}
function defMult(a,d){ return (DEF_BONUS[d.type]&&DEF_BONUS[d.type][a.type])||1; }
/* return fire from d after u's attack; u's armour against d blunts it too.
   The Mechanized Warfare point only protects the Tank: it doesn't add to its return fire */
function retDmg(u,d,AF,DF){ const df=uDef(d)-(d.type==='TNK'&&hasTech(d.owner,'MECH')?1:0);
  return Math.max(1,Math.round(DF/(AF+DF)*df*4.5*drillMul(d,u)*shieldMul(u.owner)/defMult(d,u))); }

/* Combat forecast */
function fcText(f,tu){
  return `Attack ${UNIT_TYPES[tu.type].name}: deal <b>${f.dmg}</b>`+
    (f.cAtk?` <b style="color:var(--amber)">\u25b2 strong vs ${UNIT_TYPES[tu.type].name}</b>`:'')+
    (f.cDef?' <b style="color:#8aa08c">\u25bc armored target</b>':'')+
    (f.splashN?` <b style="color:var(--amber)">blast hits ${f.splashN} more for ${f.splashP}%</b>`:'')+
    (f.kills?(' · <b>destroys it'+(f.advances?' and advances':'')+'</b>')
            :(f.rdmg?` \u00b7 take <b>${f.rdmg}</b> back`+(f.dies?', <b>enough to destroy your unit</b>':'')
                    :' \u00b7 no retaliation'));
}
function forecast(u,d){
  const ut=UNIT_TYPES[u.type], dt=UNIT_TYPES[d.type];
  const {dmg, AF, DF}=calcDamage(u,d);
  const kills=dmg>=d.hp;
  const advances=kills && uRange(u)===1 && !ut.siege && passable(u,d.x,d.y) && !treatyLand(u.owner,d.x,d.y,u);
  let rdmg=0, dies=false;
  if(!kills && uRange(d)>=cheb(u,d) && !dt.siege && canHit(d,u) && pw.ghost[u.owner]!==turn){
    rdmg=retDmg(u,d,AF,DF);
    dies=rdmg>=u.hp;
  }
  let splashN=0;
  if(UNIT_TYPES[u.type].splash){
    splashN=units.filter(e=>hostile(e.owner,u.owner) && e!==d &&
      Math.max(Math.abs(e.x-d.x),Math.abs(e.y-d.y))<=1).length;
  }
  return {dmg,kills,advances,rdmg,dies,cAtk:atkMult(u,d)>1,cDef:defMult(u,d)>1,splashN,splashP:Math.round(100*splashFrac(u))};
}

function passable(u,x,y){
  const t=tileAt(x,y).terrain;
  if(UNIT_TYPES[u.type].fly) return true;
  if(UNIT_TYPES[u.type].naval) return t==='water';
  if(UNIT_TYPES[u.type].hover) return t!=='mountain';
  return t!=='water'&&t!=='mountain';
}
/* is (x,y) in the land of a side at peace with s? With a start tile f, a unit already inside that land may stay in it */
function treatyLand(s,x,y,f){
  const pp=peaceWith(s); if(!pp.length) return false;
  const tg=terrGrid(), o=tg[y][x];
  return !!o&&pp.includes(o)&&!(f&&tg[f.y][f.x]===o);
}
/* zone of control: a unit that moves next to a hostile unit it can see must stop there. Aircraft ignore it and
   don't exert it, ships only hold ships, and unarmed units hold nothing */
function zocTiles(u,maxMv){
  const ut=UNIT_TYPES[u.type]; if(ut.fly) return null;
  const nv=!!ut.naval;
  const es=units.filter(e=>{ const et=UNIT_TYPES[e.type];
    return !et.fly&&!!et.naval===nv&&et.range>0&&cheb(e,u)<=maxMv+1&&hostile(e.owner,u.owner); });
  if(!es.length) return null;
  const g=sightOf(u.owner), z=new Set();
  for(const e of es) if(g[e.y][e.x]) for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) z.add(key(e.x+dx,e.y+dy));
  return z;
}
function reachable(u){
  if(u.moved||u.attacked) return new Map();
  const maxMv=uMove(u);
  const seen=new Map(); seen.set(key(u.x,u.y),0);
  const out=new Map();
  const zoc=zocTiles(u,maxMv);
  const pp=peaceWith(u.owner), tg=pp.length?terrGrid():null;   // treaty partners' land is closed (a unit already inside may walk out)
  let frontier=[{x:u.x,y:u.y,d:0}];
  while(frontier.length){
    const cur=frontier.shift();
    if(cur.d>=maxMv) continue;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(!dx&&!dy) continue;
      const nx=cur.x+dx, ny=cur.y+dy;
      if(!inb(nx,ny)) continue;
      const k=key(nx,ny);
      if(seen.has(k)&&seen.get(k)<=cur.d+1) continue;
      if(!passable(u,nx,ny)) continue;
      if(tg){ const o=tg[ny][nx]; if(o&&pp.includes(o)&&tg[cur.y][cur.x]!==o) continue; }
      const blk=unitAt(nx,ny);
      const stop=zoc&&zoc.has(k);
      if(blk){ if(!stop&&blk.owner!==u.owner&&relOf(blk.owner,u.owner)==='ally'){ seen.set(k,cur.d+1); frontier.push({x:nx,y:ny,d:cur.d+1}); } continue; }   // pass through allies, never stop on them
      seen.set(k,cur.d+1);
      out.set(k,stop?{x:nx,y:ny,zoc:true}:{x:nx,y:ny});
      if(!stop) frontier.push({x:nx,y:ny,d:cur.d+1});
    }
  }
  return out;
}
/* every technology that changes how hard a unit hits (attacker a, target d) */
function techDmg(a,d){
  const o=a.owner, t=inb(a.x,a.y)?tileAt(a.x,a.y):null;
  let m=1;
  if((a.type==='INF'||a.type==='SNP')&&hasTech(o,'DRILLS')) m*=1.3;
  if(hasTech(o,'SAT')) m*=1.1;
  if(hasTech(o,'FWDOBS')&&(a.type==='ART'||a.type==='AA'||a.type==='MRT'||UNIT_TYPES[a.type].naval)) m*=1.15;
  if(t&&t.city&&t.city.owner===o&&hasTech(o,'FORT')) m*=1.25;
  if(t&&t.terrain==='forest'&&hasTech(o,'CAMO')) m*=1.2;
  if(d&&a.type==='HEL'&&hasTech(d.owner,'AIRDEF')) m*=0.75;
  return m;
}
const drillMul=(q,target)=>techDmg(q,target);
/* Rifles and tank guns can't reach a ship from the shore. Ranged units, aircraft and other ships can. */
function canHit(a,d){
  if(!uRange(a)) return false;
  if(naval(d)&&!naval(a)&&!UNIT_TYPES[a.type].fly&&uRange(a)<2) return false;
  return true;
}
function attackTargets(u){
  if(u.attacked) return [];
  if(siegeLocked(u)) return [];
  const rg=uRange(u);
  if(u.owner!==MYSIDE&&rg>visionR(u.owner)&&!hasTech(u.owner,'SAT')&&!mod('nofog')){   // long-range guns need a spotter, for the computer too
    const seen=sightOf(u.owner);
    return units.filter(e=>hostile(e.owner,u.owner) && cheb(u,e)<=rg && seen[e.y][e.x] && canHit(u,e));
  }
  return units.filter(e=>hostile(e.owner,u.owner) && cheb(u,e)<=rg && (u.owner!==MYSIDE || visXY(e.x,e.y)) && canHit(u,e));
}
function civdef(e,dmg){
  dmg=Math.round(dmg/2);
  const c=tileAt(e.x,e.y).city;
  if(c&&c.owner===e.owner) dmg=Math.min(dmg, e.hp-1);
  return Math.max(0,dmg);
}
function defBonus(d){
  const t=tileAt(d.x,d.y);
  if(t.city&&t.city.owner===d.owner) return (hasTech(d.owner,'FORT')?2:1.5)+(t.city.walls?0.5:0);
  if(t.terrain==='forest') return hasTech(d.owner,'CAMO')?2:1.5;
  return 1;
}
const splashFrac=u=>UNIT_TYPES[u.type].splash||0;
function splashDamage(u,cx,cy,late){   // late: ms until the shell lands, so the blast shows when it hits
  const frac=splashFrac(u);
  if(!frac) return;
  const hit=units.filter(e=>{
    const d=Math.max(Math.abs(e.x-cx),Math.abs(e.y-cy));
    return hostile(e.owner,u.owner) && d===1;
  });
  for(const e of hit){
    const et=UNIT_TYPES[e.type];
    let {dmg}=calcDamage(u,e,frac);
    if(hasTech(e.owner,'CIVDEF')) dmg=civdef(e,dmg);
    if(!dmg) continue;
    e.hp-=dmg;
    { const ex=e.x, ey=e.y, kill=e.hp<=0, g0=gen;
      const show=()=>{ fx.flash(ex,ey,0xffb347); fx.popup(ex,ey,'-'+dmg,'#ffcf8a');
        if(kill){ fx.boom(ex,ey); fx.popup(ex,ey,'\u2716','#ffb74d'); if(visXY(ex,ey)) sfx.boom(); } };
      if(late){ setTimeout(()=>{ if(gen===g0) show(); }, late); if(kill) deathDelay[e.id]=late/1000; } else show(); }
    if(e.hp<=0){
      units=units.filter(q=>q!==e);
      recKill(e.owner,u.owner);
      creditKill(u);
      log(u.owner, `${et.name} caught in the blast${cargoLost(e,u.owner)}.`);
    } else {
      log(u.owner, `Blast hits ${et.name} for ${dmg}.`);
    }
  }
}
function attack(u,d){
  const ut=UNIT_TYPES[u.type], dt=UNIT_TYPES[d.type];
  const {dmg, AF, DF}=calcDamage(u,d);
  const dist=cheb(u,d);
  d.hp-=dmg;
  fx.faceTarget(u,d);
  fx.strike(u.x,u.y,d.x,d.y,u.id,d.id, ut.siege?'shell':dist>1?'shot':'melee', u.type);
  const late=RM?0:travelMs(u.type,dist), g0=gen;   // the hit lands when the round or shell arrives
  const impact=fn=>{ if(late) setTimeout(()=>{ if(gen===g0) fn(); }, late); else fn(); };
  { const dx=d.x, dy=d.y, kill=d.hp<=0;
    impact(()=>{ fx.flash(dx,dy,0xffa040); fx.popup(dx,dy,'-'+dmg,'#ff7a6a');
      if(kill){ fx.boom(dx,dy); fx.popup(dx,dy,'\u2716 DESTROYED','#ffb74d'); if(visXY(dx,dy)) sfx.boom(); } });
    if(kill&&late) deathDelay[d.id]=late/1000; }
  if(ut.splash) splashDamage(u,d.x,d.y,late);
  if(visXY(d.x,d.y)||visXY(u.x,u.y)) sfx.gun(u.type);
  log(u.owner, `${ut.name} hits ${dt.name} for ${dmg}.`);
  if(d.hp<=0){
    units=units.filter(x=>x!==d);
    recKill(d.owner,u.owner);
    creditKill(u);
    log(u.owner, `${dt.name} destroyed${cargoLost(d,u.owner)}.`);
    // melee units advance into the conquered tile (a city there can be captured next turn), but not into a treaty partner's land
    if(uRange(u)===1 && !ut.siege && passable(u,d.x,d.y) && !unitAt(d.x,d.y) && !treatyLand(u.owner,d.x,d.y,u)){
      moveUnit(u,d.x,d.y);
    }
  } else if(uRange(d)>=dist && !dt.siege && canHit(d,u) && pw.ghost[u.owner]!==turn){
    const rdmg=retDmg(u,d,AF,DF);
    u.hp-=rdmg;
    // the defender answers once the first hit has landed, and its own rounds land a moment later
    const ux=u.x, uy=u.y, sx=d.x, sy=d.y, did=d.id, uid=u.id, dty=d.type, died=u.hp<=0;
    const t1=RM?0:late+90, t2=t1+(RM?0:travelMs(d.type,dist));
    const later=(ms,fn)=>{ if(ms) setTimeout(()=>{ if(gen===g0) fn(); }, ms); else fn(); };
    later(t1,()=>{ const dd=units.find(q=>q.id===did); if(dd) fx.faceTarget(dd,{x:ux,y:uy});
      fx.strike(sx,sy,ux,uy,did,uid, dist>1?'shot':'melee', dty); if(visXY(ux,uy)||visXY(sx,sy)) sfx.gun(dty); });
    later(t2,()=>{ fx.flash(ux,uy,0xff5040); fx.popup(ux,uy,'-'+rdmg,'#ff7a6a');
      if(died){ fx.boom(ux,uy); fx.popup(ux,uy,'\u2716 DESTROYED','#ffb74d'); if(visXY(ux,uy)) sfx.boom(); } });
    log(d.owner, `${dt.name} returns fire for ${rdmg}.`);
    if(died){ if(t2) deathDelay[u.id]=t2/1000; units=units.filter(x=>x!==u); recKill(u.owner,d.owner); creditKill(d); log(d.owner, `${ut.name} destroyed.`); }
  }
  u.moved=true; u.attacked=true;
}
/* a unit that reaches a supply drop opens it for stars, a free tech, a recruit, a map reveal or city growth */
function openDrop(u,x,y){
  const t=tileAt(x,y), s=u.owner, big=t.ad;
  t.ruin=false; t.ad=0; removeDropDecor(x,y);
  const whose=NET.on?meta(s).name+"'s troops":(s===MYSIDE?'Your troops':'Enemy troops');
  const nextTech=Object.keys(TECHS).filter(k=>!hasTech(s,k)&&TECHS[k].tier<=3&&(!TECHS[k].req||hasTech(s,TECHS[k].req)));
  const near=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]].map(([dx,dy])=>({x:x+dx,y:y+dy}))
    .filter(q=>inb(q.x,q.y)&&!unitAt(q.x,q.y)&&tileAt(q.x,q.y).terrain!=='water'&&tileAt(q.x,q.y).terrain!=='mountain'&&!tileAt(q.x,q.y).city&&!tileAt(q.x,q.y).ruin);
  let home=null, hd=99;
  map.forEach((row,yy)=>row.forEach((tt,xx)=>{ if(tt.city&&tt.city.owner===s){ const d=cheb({x:xx,y:yy},{x,y}); if(d<hd){ hd=d; home={x:xx,y:yy,c:tt.city}; } } }));
  const r=Math.random();
  let msg;
  if(big){   // a contested airdrop carries more
    const adv=Object.keys(TECHS).filter(k=>!hasTech(s,k)&&TECHS[k].tier>=3&&(!TECHS[k].req||hasTech(s,TECHS[k].req)));
    if(r<0.3&&adv.length){ const k=adv[rnd(adv.length)]; tech[s].add(k); msg='intel files that teach '+TECHS[k].name; }
    else if(r<0.55&&near.length){ const q=near[rnd(near.length)]; spawn(s,'TNK',q.x,q.y); const nu=units[units.length-1]; nu.moved=true; nu.attacked=true; msg='a free Tank'; }
    else if(r<0.75&&home){
      map.flat().forEach(tt=>{ const c=tt.city; if(c&&c.owner===s) addPop(c,1); });
      msg='settlers bringing +1 population to every city';
    }
    else { stars[s]+=25; msg='25\u2605 of supplies'; }
  }
  else if(r<0.3||(r<0.55&&!nextTech.length)){ stars[s]+=10; msg='10\u2605 of supplies'; }
  else if(r<0.55){ const k=nextTech[rnd(nextTech.length)]; tech[s].add(k); msg='intel files that teach '+TECHS[k].name; }
  else if(r<0.75&&near.length){ const q=near[rnd(near.length)]; spawn(s,'INF',q.x,q.y); const nu=units[units.length-1]; nu.moved=true; nu.attacked=true; msg='a free Infantry recruit'; }
  else if(r<0.88||!home){ stars[s]+=4; mapReveals.push({s,x,y,r:4}); if(s===MYSIDE) revealAround(x,y,4); msg='a map of the area and 4\u2605'; }
  else {
    addPop(home.c,2);
    msg='settlers bringing +2 population to the nearest city';
  }
  if(hasTech(s,'RADIO')&&!big){ stars[s]+=3; msg+=' (+3\u2605 radio intel)'; }
  fx.popup(x,y,'SUPPLY DROP','#f0b35c');
  if(s===MYSIDE) sfx.level();
  log(s, `${whose} opened a supply drop: ${msg}.`);
}
function moveUnit(u,x,y){
  fx.faceTarget(u,{x,y});
  u.x=x; u.y=y; u.moved=true; u.walked=true;
  if(u.owner===MYSIDE) sfx.move();
  if(tileAt(x,y).ruin) openDrop(u,x,y);
}
/* capturing takes a unit that began its turn on the city, and uses its action */
function canCapture(u){
  const c=u&&inb(u.x,u.y)?tileAt(u.x,u.y).city:null;
  return !!(c&&c.owner!==u.owner&&(!c.owner||hostile(c.owner,u.owner))&&(!u.moved||UNIT_TYPES[u.type].blitz)&&!u.attacked);
}
function captureCity(u){
  if(!canCapture(u)) return false;
  const x=u.x, y=u.y, c=tileAt(x,y).city;
  {
    const wasCap=c.capital, prev=c.owner;
    c.owner=u.owner;
    c.rw=[];
    if(wasCap) c.capital=false;   // a taken HQ becomes an ordinary city for its new owner
    u.moved=true; u.attacked=true;
    fx.popup(x,y,'★ CAPTURED','#f0b35c');
    fx.shock(x,y,meta(u.owner).flag);
    if(visXY(x,y)) sfx.capture();
    const capWho=NET.on?meta(u.owner).name+' captured':(u.owner===MYSIDE?'You captured':'Enemy captured');
    log(u.owner, wasCap?`${capWho} the HQ!`:`${capWho} a city.`);
    if(prev===MYSIDE && u.owner!==MYSIDE) toast((wasCap?'Your HQ':'One of your cities')+' fell to '+meta(u.owner).name+'!','var(--red)');
    if(wasCap && prev && prev!==u.owner){
      eliminate(prev, u.owner);
    }
    campObjCheck(false);
  }
  return true;
}
/* a side's strength is its army's cost plus its cities, used to decide surrender */
function sidePower(s){
  let p=0;
  for(const u of units) if(u.owner===s) p+=UNIT_TYPES[u.type].cost;
  map.flat().forEach(t=>{ if(t.city&&t.city.owner===s) p+=6*(t.city.level+1); });
  return p;
}
/* an AI down to its HQ and under a quarter of the strongest rival's strength gives up (from turn 12).
   It only surrenders to a side it is at war with, and never while it has a living ally. */
function aiSurrenders(s){
  if(turn<12||cityCount(s)>1) return null;
  if(turnOrder.some(o=>o!==s&&alive[o]&&relOf(s,o)==='ally')) return null;
  let top=null, tp=0;
  for(const o of turnOrder) if(o!==s&&alive[o]&&hostile(o,s)){ const p=sidePower(o); if(p>tp){ tp=p; top=o; } }
  return top&&sidePower(s)*4<tp ? top : null;
}
function eliminate(s, by, surrendered){
  alive[s]=false; mx.hq=turn; mx.sd=0;
  units=units.filter(q=>{
    if(q.owner!==s) return true;
    if(!surrendered){ recKill(q.owner,by); if(q.cargo) recKill(q.owner,by); if(visXY(q.x,q.y)) fx.boom(q.x,q.y); }
    return false;
  });
  map.flat().forEach(t=>{ if(t.city&&t.city.owner===s){ t.city.owner=null; t.city.rw=[]; t.city.capital=false; } });
  if(by&&playerMeta[by]) tl(by).elims++;
  if(surrendered) log('sys',`${meta(s).name} surrenders: its last troops lay down their arms.`);
  else log('sys',`${meta(s).name} has been eliminated${NET.on?(by&&meta(by)?' by '+meta(by).name:''):(by===MYSIDE?' by your forces':'')}.`);
  if(!surrendered) sfx.boom(); else sfx.capture();
  const rem=turnOrder.filter(x=>alive[x]);
  dip.offers=dip.offers.filter(o=>o.from!==s&&o.to!==s);
  const allies=rem.length>1&&rem.every(a=>rem.every(b=>friendly(a,b)));   // only allies are left, so they win together
  if(allies){ dip.win=[...rem]; endGame(rem.includes(MYSIDE)?MYSIDE:rem[0]); }
  else if(rem.length<=1) endGame(rem[0]||by);
  else if(hotOn()){ if(!HOT.some(h=>alive[h])) showDefeat(); }   // every player on this screen is out, so watch the computers finish
  else if(s===MYSIDE) showDefeat();   // rivals fight on; the beaten player can watch
  campObjCheck(false, s===enemySides[0]?by:null);
}

