/* on your turn, any of your cities waiting on a reward asks you to pick one */
let rwOpen=null;
let rwWait=null, rwAt=0, rwShownAt=0;
function checkRewards(){
  const box=$('rewardBox');
  const close=()=>{ if(!box.hidden){ box.hidden=true; } rwOpen=null; };
  if(!map||gameOver||side!==MYSIDE||$('setup').classList.contains('show')||$('overlay').classList.contains('show')) return close();
  let f=null;
  for(let y=0;y<H&&!f;y++)for(let x=0;x<W&&!f;x++){ const c=tileAt(x,y).city; if(c&&c.owner===MYSIDE&&c.rw&&c.rw.length) f={x,y,c}; }
  if(!f) return close();
  const key=f.x+','+f.y+':'+f.c.rw.length+':'+f.c.level;
  if(rwOpen===key) return;
  // Open the choice almost at once so it is on screen before the next tap.
  // A longer delay let it pop up under a finger already tapping something else.
  if(rwWait!==key){ rwWait=key; rwAt=performance.now()+150; setTimeout(checkRewards,170); return; }
  if(performance.now()<rwAt) return;
  rwOpen=key; rwShownAt=performance.now();
  const lvl=f.c.rw[0];
  $('rwEyebrow').textContent=(f.c.capital?'Headquarters':'City')+' reached level '+lvl;
  const opts=$('rwOpts'); opts.innerHTML='';
  CITY_REWARDS[lvl].forEach((o,i)=>{
    const b=document.createElement('button');
    b.type='button'; b.className='rwopt';
    const owned=o.k==='walls'&&f.c.walls;
    b.innerHTML=`<span class="disc">${svgIcon(o.icon)}</span><b>${o.name}</b><span>${owned?'This city already has walls':o.desc}</span>`;
    if(owned) b.disabled=true;
    b.onclick=()=>{ if(performance.now()-rwShownAt<300) return; act({t:'reward',x:f.x,y:f.y,pick:i}); };   // ignore a tap that began before the box appeared
    opts.appendChild(b);
  });
  box.hidden=false;
  panTo(f.x,f.y);
}
const svgIcon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+ICON[n]+'</svg>';

// Unlock preview thumbnails for Profile and the end screen (theme dioramas, tank finishes, flags)
let prevR=null;
function previewRenderer(w,h){
  if(!prevR){ prevR=new THREE.WebGLRenderer({antialias:true, alpha:true, preserveDrawingBuffer:true}); prevR.setPixelRatio(1); }
  prevR.setSize(w,h); return prevR;
}
const thumbCache={};
const myFac=()=>FACTIONS[(cfg&&cfg.faction)||'AEGIS']||Object.values(FACTIONS)[0];
function themeThumb(k){
  const ck='t|'+k; if(ck in thumbCache) return thumbCache[ck];
  const k0=curTheme;
  try{
    applyTheme(k,false);
    const th=THEMES[k]||{}, B=themeBase, sc=new THREE.Scene(), g=new THREE.Group(); sc.add(g);
    const hm=th.hemi||B.hemi, sn=th.sun||B.sun;
    sc.add(new THREE.HemisphereLight(hm[0],hm[1],hm[2]+0.12));
    const dl=new THREE.DirectionalLight(sn[0],sn[1]); dl.position.set(3,6,4); sc.add(dl);
    const tile=(x,z,top,side,h=TOP)=>{ const m=new THREE.Mesh(tileGeo(h),[top,side]); m.position.set(x,h/2,z); g.add(m); };
    const put=(name,x,z,rot=0,sc2=1,team)=>{ const m=envModel(name,false,team); m.position.set(x,TOP,z); m.rotation.y=rot; m.scale.setScalar(sc2); g.add(m); };
    const trees=th.trees||['PINE','FIR','PINE2','PINE'];
    tile(-1,0,M.forest,Mside.forest); put(trees[0],-1.22,-0.18,0.3,1.1); put(trees[1],-0.8,-0.25,1.2,1); put((th.oaks??1)?'OAK':trees[2],-1.05,0.22,2,1.05);
    tile(0,0,M.mountain,Mside.mountain); put('MTN1',0,0,0.4);
    tile(1,0,M.plains2,Mside.plains); put('CROP',1,0,0,0.9);
    { const h=WATER_Y-0.06; tile(-1,1,M.water,Mside.water,h);
      const wm=new THREE.Mesh(new THREE.PlaneGeometry(0.98,0.98), new THREE.MeshPhongMaterial({color:WATER_DEEP.clone().lerp(WATER_SHALLOW,0.45), specular:0x2c5464, shininess:30}));
      wm.rotation.x=-Math.PI/2; wm.position.set(-1,WATER_Y,1); g.add(wm); }
    tile(0,1,M.plains,Mside.plains); const roof=new THREE.MeshLambertMaterial({color:myFac().color}); put('PLAZA',0,1); put('HALL',-0.1,0.9,0,1.05,roof); put('HOUSE',0.24,1.2,0,1,roof);
    tile(1,1,M.plains3,Mside.plains); put(th.decor||'ROCKS',0.85,0.8,0.5,1.1); put(th.bush||'BUSH',1.2,1.2,1);
    const r=previewRenderer(168,104), cam=new THREE.PerspectiveCamera(30,168/104,0.1,40);
    cam.position.set(0.1,2.55,3.35); cam.lookAt(0,0.2,0.5);
    r.setClearColor(0x000000,0); r.render(sc,cam);
    thumbCache[ck]=r.domElement.toDataURL('image/png');
    g.traverse(m=>{ if(m.isMesh&&m.geometry&&!m.geometry.userData.keep) m.geometry.dispose(); });
    roof.dispose();
  }catch(e){ thumbCache[ck]=''; }
  applyTheme(k0,false);
  return thumbCache[ck];
}
const themeSky=k=>{ const st=(THEMES[k]||{}).sky||['#0b1d27','#173a48','#1f4a57','#133240']; return `linear-gradient(180deg,${st[0]},${st[1]} 55%,${st[2]})`; };
function finishThumb(fk){
  const f=myFac(), ck='f|'+fk+'|'+f.key; if(ck in thumbCache) return thumbCache[ck];
  try{
    const sc=new THREE.Scene(); sc.add(new THREE.AmbientLight(0xc4d2c8,0.55));
    const key=new THREE.DirectionalLight(0xfff2dd,1.0); key.position.set(3,6,5); sc.add(key);
    const rim=new THREE.DirectionalLight(0x9fc4ff,0.5); rim.position.set(-4,3,-3); sc.add(rim);
    const fm={body:new THREE.MeshLambertMaterial({color:f.color}), trim:fk==='std'?new THREE.MeshLambertMaterial({color:f.trim}):finishMat(null,fk)};
    const g=makeUnitModel('TNK',fm); g.rotation.y=0.75; sc.add(g);
    const box=new THREE.Box3().setFromObject(g), c=box.getCenter(new THREE.Vector3()), sz=box.getSize(new THREE.Vector3());
    const rr=Math.max(sz.x,sz.y,sz.z)*0.47, d=rr/Math.tan(THREE.MathUtils.degToRad(14));
    const cam=new THREE.PerspectiveCamera(28,1,0.05,20); cam.position.set(c.x, c.y+d*0.42, c.z+d*0.9); cam.lookAt(c);
    const r=previewRenderer(96,96); r.setClearColor(0x000000,0); r.render(sc,cam);
    thumbCache[ck]=r.domElement.toDataURL('image/png');
    fm.body.dispose(); fm.trim.dispose();
  }catch(e){ thumbCache[ck]=''; }
  return thumbCache[ck];
}
function flagThumb(em){
  const ck='e|'+em+'|'+myFac().key; if(ck in thumbCache) return thumbCache[ck];
  const c=document.createElement('canvas'); c.width=112; c.height=72; const g=c.getContext('2d');
  g.fillStyle='#3a3f44'; g.fillRect(6,4,4,66); g.fillStyle='#e8b84a'; g.beginPath(); g.arc(8,5,4,0,7); g.fill();
  g.save(); g.translate(10,8);
  // Draw the cloth in vertical strips with a sine offset so it waves
  const fc=document.createElement('canvas'); fc.width=96; fc.height=56; drawFlag(fc.getContext('2d'), myFac().color, em, 96, 56);
  for(let x=0;x<96;x+=2){ const off=Math.sin(x/96*Math.PI*2.2)*3*(x/96); g.drawImage(fc,x,0,2,56,x,off,2,56); }
  g.restore();
  return thumbCache[ck]=c.toDataURL('image/png');
}
function unlockThumb(kind,k){ return kind==='theme'?themeThumb(k):kind==='finish'?finishThumb(k):flagThumb(k); }

// Unit portraits, each model rendered once per faction colour
const iconCache={};
let iconR=null, iconScene=null, iconCam=null;
function unitIcon(type, s){
  const f=meta(s), ck=type+'|'+f.body;
  if(ck in iconCache) return iconCache[ck];
  try{
    if(!iconR){
      iconR=new THREE.WebGLRenderer({antialias:true, alpha:true, preserveDrawingBuffer:true});
      iconR.setPixelRatio(1); iconR.setSize(128,128);
      iconScene=new THREE.Scene();
      iconScene.add(new THREE.AmbientLight(0xc4d2c8,0.72));
      const key=new THREE.DirectionalLight(0xfff2dd,0.95); key.position.set(3,6,5); iconScene.add(key);
      iconCam=new THREE.PerspectiveCamera(28,1,0.05,20);
    }
    const fm={body:new THREE.MeshLambertMaterial({color:f.body}), trim:new THREE.MeshLambertMaterial({color:f.trim})};
    const g=makeUnitModel(type,fm);
    g.rotation.y=0.6;
    if(g.userData.rotor) g.userData.rotor.scale.setScalar(0.55);   // keep the helicopter body large in its frame
    iconScene.add(g);
    const box=new THREE.Box3().setFromObject(g), c=box.getCenter(new THREE.Vector3()), sz=box.getSize(new THREE.Vector3());
    const r=Math.max(sz.x,sz.y,sz.z)*0.6, d=r/Math.tan(THREE.MathUtils.degToRad(14));
    iconCam.position.set(c.x, c.y+d*0.45, c.z+d*0.89); iconCam.lookAt(c);
    iconR.render(iconScene,iconCam);
    iconCache[ck]=iconR.domElement.toDataURL('image/png');
    iconScene.remove(g); fm.body.dispose(); fm.trim.dispose();
  }catch(e){ iconCache[ck]=''; }
  return iconCache[ck];
}

// Selection card
// o.why: why it is blocked, o.desc: what it does, o.confirm: on touch screens the first tap explains and the second does it
let abtnArm=null;
const selKey=()=>sel?sel.kind+':'+(sel.id!=null?sel.id:sel.x+','+sel.y):'';
const noStars=()=>'Not enough stars (you have '+stars[MYSIDE]+'\u2605)';
const capFirst=t=>t?t.charAt(0).toUpperCase()+t.slice(1):t;
function actBtn(o){
  const b=document.createElement('button');
  b.type='button';
  const off=!!o.disabled, key=selKey()+':'+o.name;
  b.className='abtn'+(o.cls?' '+o.cls:'')+(off?' off':'');
  b.innerHTML=`<span class="disc">${o.img?`<img src="${o.img}" alt="">`:svgIcon(o.icon)}</span>`+
    `<span class="nm">${o.name}</span>`+(o.cost!=null?`<span class="cost">${o.cost}★</span>`:'');
  if(off) b.setAttribute('aria-disabled','true');
  const why=capFirst(o.why), title=o.title||[why,o.desc].filter(Boolean).join('. ');
  if(title) b.title=title;
  const info=()=>'<b>'+o.name+(o.cost!=null?' '+o.cost+'\u2605':'')+'</b>: '+esc(off?(why?why+'.'+(o.desc?' '+o.desc:''):title||'Not available right now'):(o.desc||title));
  const arm=()=>{ $('train').querySelectorAll('.armed').forEach(q=>q.classList.remove('armed')); b.classList.add('armed');
    $('forecast').innerHTML=info()+'<br><b>Tap again to '+o.confirm+'</b>'; };
  if(o.confirm&&COARSE&&!off&&abtnArm===key) arm();
  b.onclick=e=>{
    if(performance.now()<cardGuard) return;   // ignore the tap that opened the card
    if(off){ abtnArm=null; $('train').querySelectorAll('.armed').forEach(q=>q.classList.remove('armed')); $('forecast').innerHTML=info(); sfx.denied(); return; }
    if(o.confirm&&COARSE&&abtnArm!==key){ abtnArm=key; arm(); sfx.select(); return; }
    abtnArm=null;
    if(o.onclick) o.onclick(e);
  };
  if(o.k) b.dataset.k=o.k;
  return b;
}
const chip=(k,v,cls)=>`<span class="chip${cls?' '+cls:''}">${k} <b>${v}</b></span>`;
function hpChip(u){
  const r=Math.max(0,u.hp/u.maxHp), col=r<0.34?'#e8625a':r<0.67?'#f0b35c':'#7ed87e';
  return `<span class="chip">HP <b>${u.hp}/${u.maxHp}</b><span class="bar"><i style="width:${Math.round(r*100)}%;background:${col}"></i></span></span>`;
}
function ownerName(o){ return o===MYSIDE?'Yours':(o&&playerMeta[o]?meta(o).name:'Neutral'); }
function renderInfo(){
  renderInfoBody();
  const n=$('train').children.length, cmd=$('command');
  cmd.classList.toggle('mini', !(sel&&sel.kind==='city'&&n>1));   // only a city's training list needs the full card
  cmd.classList.toggle('many', n>2||(n>1&&innerWidth<=520));
}
$('infoBody').onclick=()=>$('infoBody').classList.toggle('open');   // a tap shows the whole line on small screens
function renderInfoBody(){
  const title=$('infoTitle'), sub=$('infoSub'), por=$('infoPor'), chips=$('infoChips'), body=$('infoBody'), train=$('train');
  train.innerHTML=''; $('forecast').innerHTML=''; chips.innerHTML=''; body.innerHTML=''; sub.textContent=''; por.innerHTML='';
  if(abtnArm&&!abtnArm.startsWith(selKey()+':')) abtnArm=null;
  body.classList.remove('open');
  por.style.removeProperty('--fc'); por.removeAttribute('title');
  if(sel&&sel.kind==='power'){
    const f=meta(MYSIDE).faction, p=f.power, used=pw.used[MYSIDE];
    por.innerHTML=svgIcon('bolt'); por.style.setProperty('--fc', f.css);
    title.textContent=p.name;
    sub.textContent='Commander power \u00b7 once per game';
    body.textContent=p.desc+(used!=null?' Used on turn '+used+'.':side!==MYSIDE?' Wait for your turn.':'');
    if(used==null) train.appendChild(actBtn({icon:'bolt', name:'Activate', cls:'more', disabled:side!==MYSIDE||gameOver||!alive[MYSIDE],
      why:side!==MYSIDE?'Wait for your turn':'', title:'Use '+p.name+' now. This cannot be undone.', onclick:()=>{ act({t:'power'}); sel=null; refresh(); }}));
    return;
  }
  if(sel&&sel.kind==='unit'){
    const u=units.find(x=>x.id===sel.id);
    if(u){
      const t=UNIT_TYPES[u.type], mine=u.owner===MYSIDE&&!gameOver;
      if(mine&&t.carry) tipOnce('lander','To use a Landing Craft, select a land unit and tap the craft to board, sail next to a shore, then tap a highlighted land tile to put the unit ashore.');
      else if(mine&&t.naval) tipOnce('ship','Ships sail water only. Infantry and Tanks can\u2019t shoot at them, but Snipers, Artillery, Flak, Helicopters and other ships can.');
      else if(mine&&t.faction) tipOnce('funit','This is your faction\u2019s unique unit. '+t.desc.replace(/^[^.]*only\. /,''));
      else if(mine&&tutDone()&&!introOn()) tipOnce('sentry','Tap Sentry on a unit you want to leave in place, and the Next button will skip it until an enemy comes close.');
      por.innerHTML=`<img src="${unitIcon(u.type,u.owner)}" alt="">`;
      por.style.setProperty('--fc', meta(u.owner).css);
      title.textContent=t.name;
      sub.textContent=!mine?ownerName(u.owner)
        :u.attacked?'Done for this turn'
        :u.moved?(siegeLocked(u)?'Moved: artillery cannot fire after moving':attackTargets(u).length?'Moved: can still attack':'Moved: nothing in range')
        :'Ready: blue tiles move, red rings attack';
      if(mine&&tileAt(u.x,u.y).city&&tileAt(u.x,u.y).city.owner===MYSIDE) sub.textContent+='. Tap again for the city';
      const forest=tileAt(u.x,u.y).terrain==='forest';
      chips.innerHTML=hpChip(u)+chip('ATK',fmtStat(uAtk(u)))+chip('DEF',uDef(u))+chip('MOVE',uMove(u))+chip('RANGE',uRange(u))+
        (forest?chip('Forest','+'+(hasTech(u.owner,'CAMO')?100:50)+'% DEF','good'):'')+
        (u.vet?chip('\u2605','Veteran','good'):u.kills?chip('Kills',Math.min(3,u.kills)+'/3'):'');
      body.textContent=mine?t.desc.replace(/^[^.]*only\. /,''):t.desc;
      if(t.carry) body.textContent=u.cargo?'Carrying '+UNIT_TYPES[u.cargo.type].name+' ('+u.cargo.hp+'/'+u.cargo.maxHp+' HP)'+(mine&&unloadSpots(u).length?'. Tap a highlighted shore tile to land it.':mine&&u.unloaded===turn?'.':'. Sail next to land to put it ashore.')
        :mine?'Empty. Select a land unit and tap this craft to board it.':'Empty.';
      const tu=mine&&pendingAtk&&pendingAtk.uid===u.id?byId(pendingAtk.tid):null;
      if(tu) train.appendChild(actBtn({icon:'atk', name:'Attack', cls:'atk', title:'Attack the '+UNIT_TYPES[tu.type].name,
        onclick:()=>{ pendingAtk=null; act({t:'atk',uid:u.id,tid:tu.id}); sel=null; refresh(); }}));
      if(mine&&canCapture(u)) train.appendChild(actBtn({icon:'flag', name:'Capture', cls:'more', k:'capture',
        title:'Take this city, using the unit\u2019s action', onclick:()=>{ act({t:'capture',uid:u.id}); sel=null; refresh(); }}));
      else if(mine&&!u.attacked&&tileAt(u.x,u.y).city&&tileAt(u.x,u.y).city.owner!==MYSIDE&&(!tileAt(u.x,u.y).city.owner||hostile(tileAt(u.x,u.y).city.owner,MYSIDE)))
        body.textContent='This unit is holding a rival city. You can capture it at the start of your next turn if the unit is still here.';
      if(mine&&canPromote(u)) train.appendChild(actBtn({icon:'star', name:'Promote', cls:'more',
        title:'Make this unit a Veteran for +5 max HP and a full heal. Promotion is free, so use it now or save it as an emergency heal.',
        onclick:()=>act({t:'promote',uid:u.id})}));
      if(mine&&!u.attacked){
        const fac=meta(MYSIDE).faction;
        const heal=hasTech(MYSIDE,'MEDIC')&&u.hp<u.maxHp&&(!u.moved||fac.healOnMove);
        const hv=u.moved?2:healAmt(MYSIDE);
        train.appendChild(actBtn({icon:heal?'heal':'hold', name:heal?'Heal':u.moved?'Done':'Hold',
          title:heal?'End this unit’s turn so it heals '+hv+' HP next turn':u.moved?'End this unit’s turn':'Skip this unit’s turn',
          onclick:()=>{ act({t:'hold',uid:u.id}); sel=null; refresh(); }}));
      }
      if(mine){
        const on=sentry.has(u.id);
        train.appendChild(actBtn({icon:'eye', name:on?'Wake':'Sentry', cls:'more',
          title:on?'Put this unit back on duty so it counts as ready again':'Leave this unit on watch. Next skips it every turn until an enemy comes within 3 tiles',
          onclick:()=>{ if(on) sentry.delete(u.id); else { sentry.add(u.id); if(!u.attacked&&!u.moved) act({t:'hold',uid:u.id}); } sfx.select(); sel=null; refresh(); }}));
      }
      // a unit standing on a resource can harvest it (doesn't use the unit's action)
      const rt=tileAt(u.x,u.y);
      if(mine&&rt.resource){
        const r=RES_TYPES[rt.resource], hc=harvestCost(MYSIDE,rt.resource);
        const unlocked=resUnlocked(MYSIDE,rt.resource), near=ownCityNear(u.x,u.y,MYSIDE);
        train.appendChild(actBtn({icon:RES_ICON[rt.resource], name:'Harvest', cost:hc,
          disabled:!unlocked||!near||near.city.level>=MAX_LEVEL||stars[MYSIDE]<hc,
          why:!unlocked?'Requires '+TECHS[RES_REQ[rt.resource]].name:!near?'Outside your territory':near.city.level>=MAX_LEVEL?'That city is fully grown':stars[MYSIDE]<hc?noStars():'',
          desc:'+'+r.pop+' population',
          onclick:()=>act({t:'harvest',x:u.x,y:u.y})}));
      }
      return;
    }
  }
  if(sel&&sel.kind==='res'){
    const t=tileAt(sel.x,sel.y);
    if(!t.resource){ sel=null; }
    else {
      const r=RES_TYPES[t.resource], hc=harvestCost(MYSIDE,t.resource);
      const near=ownCityNear(sel.x,sel.y,MYSIDE);
      const claimed=near?null:turnOrder.filter(s2=>s2!==MYSIDE).map(s2=>ownCityNear(sel.x,sel.y,s2)).find(Boolean);
      const unlocked=resUnlocked(MYSIDE,t.resource);
      por.innerHTML=svgIcon(RES_ICON[t.resource]);
      title.textContent=r.name;
      sub.textContent=!unlocked?'Locked: research '+TECHS[RES_REQ[t.resource]].name
        :near?'Grows your '+(near.city.capital?'HQ':'city')+' (level '+near.city.level+')'
        :claimed?'Inside enemy territory':'Outside your territory. Capture a nearby city first';
      chips.innerHTML=chip('Cost',hc+'★')+chip('Growth','+'+r.pop+' pop');
      body.textContent=r.desc;
      if(near&&near.city.level>=MAX_LEVEL) sub.textContent='Its city is fully grown, so there is nothing to gain';
      train.appendChild(actBtn({icon:RES_ICON[t.resource], name:'Harvest', cost:hc, disabled:!unlocked||!near||near.city.level>=MAX_LEVEL||stars[MYSIDE]<hc,
        why:!unlocked?'Requires '+TECHS[RES_REQ[t.resource]].name:!near?'Outside your territory':near.city.level>=MAX_LEVEL?'That city is fully grown':stars[MYSIDE]<hc?noStars():'',
        desc:'+'+r.pop+' population',
        onclick:()=>{ act({t:'harvest',x:sel.x,y:sel.y}); sel=null; refresh(); }}));
      if(!unlocked) train.appendChild(actBtn({icon:'lock', name:'Tech', cls:'more', onclick:()=>$('techBtn').click()}));
      return;
    }
  }
  if(sel&&sel.kind==='tile'){
    const t=tileAt(sel.x,sel.y), own=terrGrid()[sel.y][sel.x], TN={plains:'Plains',forest:'Forest',mountain:'Mountain',water:'Water'};
    const bd=t.b&&BUILDINGS[t.b];
    por.innerHTML=svgIcon(bd?bd.icon:'flag');
    title.textContent=bd?bd.name:TN[t.terrain]||'Land';
    sub.textContent=own===MYSIDE?'Your territory':own?'Held by '+meta(own).name:'No one\u2019s land';
    if(bd){
      const y=bldYield(sel.x,sel.y);
      chips.innerHTML=(bd.inc||bd.per?chip('Income','+'+y+'\u2605/turn',y?'good':''):'')+(bd.pop?chip('Built for','+'+bd.pop+' pop'):'');
      body.textContent=bd.desc+(bd.per&&!y?' Build next to it to make it pay.':'');
      return;
    }
    const opts=BUILD_ORDER.filter(k=>BUILDINGS[k].on===t.terrain);
    body.textContent=own!==MYSIDE?'Capture a city nearby to build here.':opts.length?'Build to grow your economy. Farms, camps and quarries grow the city; ports, factories and markets pay every turn.':'Nothing can be built here.';
    if(own===MYSIDE) for(const k of opts){
      const b=BUILDINGS[k], why=buildBlock(MYSIDE,sel.x,sel.y,k), locked=b.req&&!hasTech(MYSIDE,b.req);
      let gain=b.per?Math.min(4,bldNeighbours(sel.x,sel.y).filter(q=>b.per==='any'||b.per.includes(q)).length)+(b.inc||0):0;
      train.appendChild(actBtn({icon:locked?'lock':b.icon, name:b.name, cost:bldCost(MYSIDE,k), disabled:!!why||side!==MYSIDE, confirm:'build',
        why:why==='not enough stars'?noStars():why||(side!==MYSIDE?'Wait for your turn':''), desc:b.desc+(b.per?' Here: +'+gain+'\u2605 a turn.':''),
        onclick:()=>{ act({t:'build',x:sel.x,y:sel.y,k}); sel={kind:'tile',x:sel.x,y:sel.y}; refresh(); }}));
    }
    return;
  }
  if(sel&&sel.kind==='drop'){
    if(!tileAt(sel.x,sel.y).ruin) sel=null;
    else {
      por.innerHTML=svgIcon('chest');
      const big=tileAt(sel.x,sel.y).ad;
      title.textContent=big?'Airdrop':'Supply drop';
      sub.textContent='Unclaimed until a unit arrives to open it';
      body.textContent=big?'Move any unit onto it for 25\u2605, an advanced tech, a free Tank, or +1 population in every city.'
                          :'Move any unit onto it for stars, a free tech, a free Infantry, a map of the area, or settlers for your nearest city.';
      return;
    }
  }
  if(sel&&sel.kind==='inbound'){
    if(!mx.ad) sel=null;
    else {
      por.innerHTML=svgIcon('chest');
      title.textContent='Airdrop inbound';
      const w=mx.ad.s;
      sub.textContent=!w?'Lands next turn':'Lands at the start of '+(w===MYSIDE?'your':meta(w).name+'\u2019s')+' next turn';
      body.textContent='A unit standing here when it lands opens it. Otherwise the first unit to reach it does.';
      return;
    }
  }
  if(sel&&sel.kind==='city'){
    const c=tileAt(sel.x,sel.y).city, inc=cityIncome(c);
    por.innerHTML=svgIcon('city');
    if(c.owner) por.style.setProperty('--fc', meta(c.owner).css);
    title.textContent=(c.capital?'Headquarters':'City')+' · Level '+c.level;
    chips.innerHTML=chip('Income','+'+inc+'★')+(c.level<MAX_LEVEL?chip('Pop',c.pop+'/'+popNeed(c)):chip('Pop','max'))+
      (c.walls?chip('Walls','+50% DEF','good'):'')+(c.bk?chip('Barracks','+'+c.bk,'good'):'')+((c.border||1)>1?chip('Borders','5×5','good'):'')+(c.scout?chip('Sight','4','good'):'')+(c.cmd?chip('Command post','+2 army','good'):'');
    if(gameOver||!alive[MYSIDE]){ sub.textContent=ownerName(c.owner); body.textContent=''; return; }
    if(c.owner!==MYSIDE){
      const nm=c.owner&&playerMeta[c.owner]?meta(c.owner).name:null;
      sub.textContent=nm?nm:'Neutral village';
      body.textContent=(nm?'Rival stronghold.':'Unclaimed and free to take.')+' Move a unit onto it, then tap Capture at the start of your next turn'+
        (c.capital&&nm?' to knock '+nm+' out of the fight':'')+'.';
      return;
    }
    let resN=0;
    const br=c.border||1;
    for(let dy=-br;dy<=br;dy++)for(let dx=-br;dx<=br;dx++){
      const nx=sel.x+dx, ny=sel.y+dy;
      if(inb(nx,ny)&&tileAt(nx,ny).resource) resN++;
    }
    sub.textContent=c.level>=MAX_LEVEL?'Fully grown':resN?'Harvest the '+resN+' resource'+(resN===1?'':'s')+' around it to grow':'No resources left nearby. Build on its land or Develop it to grow';
    const full=armySize(MYSIDE)>=armyCap(MYSIDE);
    chips.innerHTML+=chip('Army',armySize(MYSIDE)+'/'+armyCap(MYSIDE),full?'':'good');
    if(canDevelop(c)){
      const dc=developCost(c), done=c.dev===turn, max=c.level>=MAX_LEVEL;
      train.appendChild(actBtn({icon:'house', name:max?'Barracks':'Develop', cost:dc, cls:'more', disabled:done||stars[MYSIDE]<dc||side!==MYSIDE,
        why:done?'Already developed this turn':stars[MYSIDE]<dc?noStars():side!==MYSIDE?'Wait for your turn':'',
        desc:max?'+1 army size (up to +'+BARRACKS_MAX+' per city, '+(c.bk||0)+' built)':'+1 population for this city (once per turn)',
        onclick:()=>act({t:'develop',x:sel.x,y:sel.y})}));
    }
    const occupied=!!unitAt(sel.x,sel.y), coast=coastal(sel.x,sel.y), dock=coast&&coastSpot(sel.x,sel.y);
    if(occupied&&!(coast&&hasTech(MYSIDE,'NAVAL'))){ body.textContent='A unit is standing here. Move it off to train.'; return; }
    if(occupied) body.textContent='A unit is standing on the city, so only ships can launch from here.';
    let locked=0;
    if(full) body.textContent='Your army is at full strength. Grow or capture cities to support more units (each city supports its level + 1).';
    if(coast&&hasTech(MYSIDE,'NAVAL')) tipOnce('harbour','Cities next to water launch ships onto a free water tile beside them, even with a unit standing on the city.');
    for(const k of TRAIN_ORDER){
      if(!ownUnit(MYSIDE,k)) continue;
      const t=UNIT_TYPES[k];
      if(t.naval&&!coast) continue;          // inland cities have no harbour
      if(!t.naval&&occupied) continue;
      if(!unitUnlocked(MYSIDE,k)){ locked++; continue; }
      const cost=unitCost(MYSIDE,k);
      train.appendChild(actBtn({k, img:unitIcon(k,MYSIDE), name:t.name, cost, disabled:stars[MYSIDE]<cost||full||(t.naval&&!dock), confirm:'train',
        why:t.naval&&!dock?'Every water tile next to this city is taken':full?'Your army is full':stars[MYSIDE]<cost?noStars():'', desc:t.desc, onclick:()=>{ act({t:'train',k,x:sel.x,y:sel.y}); sel=null; refresh(); }}));
    }
    if(locked) train.appendChild(actBtn({icon:'lock', name:'+'+locked+' in tech', cls:'more',
      title:'Research to unlock more units', onclick:()=>$('techBtn').click()}));
    return;
  }
  title.textContent='No selection';
  body.textContent='Tap a unit to move it, your city to train, or a resource to harvest it.';
}

let myCam=null;   // where the player left the camera, restored after enemy turns
let endGuard=0;   // ignore End turn taps just after another tap or the start of your turn, so a double tap cannot skip a turn
let turnSnap=null;   // your units and cities when you ended the turn, for the recap
$('endTurn').onclick=()=>{
  if(side!==MYSIDE||gameOver) return;
  if(performance.now()<endGuard) return;
  endGuard=performance.now()+700;
  turnSnap={hp:new Map(units.filter(q=>q.owner===MYSIDE).map(q=>[q.id,q.hp])), cities:cityCount(MYSIDE)};
  myCam=cam.target.clone();
  if(hotOn()){ turnSnaps[MYSIDE]=turnSnap; camBy[MYSIDE]={t:cam.target.clone(), d:cam.dist}; }
  sfx.endturn();
  if(!NET.on) log(MYSIDE,'You end your turn.');
  act({t:'endturn'});
};

// Cycle through ready units
function nextUnit(){
  if(side!==MYSIDE||gameOver) return;
  const ready=units.filter(hasWork);
  if(!ready.length){ sfx.denied(); return; }
  let idx=0;
  if(sel&&sel.kind==='unit'){
    const cur=ready.findIndex(u=>u.id===sel.id);
    idx=(cur+1)%ready.length;
  }
  const u=ready[idx];
  sel={kind:'unit',id:u.id};
  panTo(u.x,u.y);
  sfx.select();
  refresh();
}
$('nextBtn').onclick=nextUnit;
$('fitBtn').onclick=toggleFit;
$('dangerBtn').onclick=toggleDanger;
function openArmy(){
  if(!map) return;
  const list=$('armyList'); list.innerHTML='';
  const row=(img,title,sub,stat,cls,go)=>{ const b=document.createElement('button'); b.className='apRow';
    b.innerHTML=img+'<span class="nm"><b>'+title+'</b><span>'+sub+'</span></span>'+(stat?'<span class="st '+(cls||'')+'">'+stat+'</span>':'');
    b.onclick=()=>{ $('armyPanel').hidden=true; go(); sfx.select(); refresh(); }; list.appendChild(b); };
  const mine=units.filter(u=>u.owner===MYSIDE).sort((a,b)=>(hasWork(b)-hasWork(a))||UNIT_TYPES[a.type].name.localeCompare(UNIT_TYPES[b.type].name));
  const sec=t=>{ const d=document.createElement('div'); d.className='apSec'; d.textContent=t; list.appendChild(d); };
  sec('Units \u00b7 '+mine.length+' of '+armyCap(MYSIDE)+(side===MYSIDE?' \u00b7 '+readyCount()+' ready':''));
  for(const u of mine){
    const t=UNIT_TYPES[u.type];
    const stat=sentry.has(u.id)?'On watch':side!==MYSIDE?'':hasWork(u)?'Ready':u.attacked?'Done':u.moved?'Moved':'Ready';
    row('<img src="'+unitIcon(u.type,MYSIDE)+'" alt="">', t.name+(u.vet?' \u2605':''), 'HP '+u.hp+'/'+u.maxHp+(u.cargo?' \u00b7 carrying '+UNIT_TYPES[u.cargo.type].name:'')+' \u00b7 '+(tileAt(u.x,u.y).city?'in a city':tileAt(u.x,u.y).terrain),
      stat, stat==='Ready'?'ready':stat==='On watch'?'watch':'', ()=>{ sel={kind:'unit',id:u.id}; panTo(u.x,u.y); });
  }
  const cities=[]; for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&c.owner===MYSIDE) cities.push({x,y,c}); }
  cities.sort((a,b)=>b.c.capital-a.c.capital||b.c.level-a.c.level);
  sec('Cities \u00b7 '+cities.length+' \u00b7 +'+income(MYSIDE)+'\u2605 a turn');
  for(const {x,y,c} of cities){
    const busy=unitAt(x,y);
    row('<span class="ic">'+svgIcon('city')+'</span>', (c.capital?'Headquarters':'City')+' \u00b7 level '+c.level,
      '+'+cityIncome(c)+'\u2605 \u00b7 '+(c.level<MAX_LEVEL?'pop '+c.pop+'/'+popNeed(c):'fully grown')+(coastal(x,y)?' \u00b7 harbour':'')+(c.rw&&c.rw.length?' \u00b7 reward waiting':''),
      busy?'Occupied':'Can train', busy?'':'ready', ()=>{ sel={kind:'city',x,y}; panTo(x,y); });
  }
  $('armyPanel').hidden=false;
}
$('armyBtn').onclick=openArmy;
