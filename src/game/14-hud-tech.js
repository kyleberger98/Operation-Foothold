/* HTML UI */
const sentry=new Set();   // units left on watch, skipped by Next and the ready count until an enemy comes near or they get orders
const hasWork=u=>u.owner===MYSIDE && !sentry.has(u.id) && ((!u.attacked && (!u.moved || attackTargets(u).length>0)) || (!!u.cargo&&unloadSpots(u).length>0));
/* at the start of your turn, a unit on watch wakes up when a visible enemy is within 3 tiles */
function wakeSentries(){
  for(const id of [...sentry]){
    const u=units.find(q=>q.id===id);
    if(!u){ sentry.delete(id); continue; }
    if(u.owner!==MYSIDE) continue;   // another player on this screen keeps their orders
    const e=units.find(q=>hostile(q.owner,MYSIDE)&&visXY(q.x,q.y)&&cheb(q,u)<=3);
    if(e){ sentry.delete(id); toast(UNIT_TYPES[u.type].name+' on watch spots enemy '+UNIT_TYPES[e.type].name+'.','var(--amber)',()=>{ sel={kind:'unit',id:u.id}; panTo(u.x,u.y); refresh(); }); }
  }
}
function readyCount(){ return gameOver?0:units.filter(hasWork).length; }
function refresh(){
  if(!map) return;
  computeVision();
  $('hudStars').textContent=stars[MYSIDE];
  syncDipBadge();
  $('hudIncome').textContent='+'+income(MYSIDE);
  $('hudTurn').textContent=turnLimit()?turn+'/'+turnLimit():campTurns()?turn+'/'+campTurns():turn;
  syncPower();
  const hs=$('hudSide');
  hs.textContent=side===MYSIDE?'YOU':(playerMeta[side]?meta(side).name.split(' ')[0].toUpperCase():'ENEMY');
  hs.className='v';
  hs.style.color=side===MYSIDE?'var(--blue)':(playerMeta[side]?meta(side).css:'var(--red)');
  const ready=side===MYSIDE&&!gameOver?readyCount():0;
  $('hudReady').textContent=ready;
  $('hudReady').style.display=ready?'':'none';
  $('hudCities').textContent=cityCount(MYSIDE);
  const et=$('endTurn');
  et.disabled=(side!==MYSIDE||gameOver);
  $('techBtn').classList.toggle('avail',
    side===MYSIDE && !gameOver && alive[MYSIDE] && Object.keys(TECHS).some(k=>canResearch(MYSIDE,k)));
  et.classList.toggle('pulse', side===MYSIDE && !gameOver && ready===0);
  $('nextBtn').disabled=(side!==MYSIDE||gameOver||ready===0);
  computeVision(); syncFog();
  autoSave();
  document.body.classList.toggle('selOpen', !!sel);
  $('hoverTip').hidden=true;
  // on wide or short landscape screens the card docks on the side away from the selected tile
  if(sel&&(innerWidth>=1100||(innerWidth>innerHeight&&innerHeight<=560))){
    const v=new THREE.Vector3(wx(sel.x!=null?sel.x:(byId(sel.id)||{x:0}).x),TOP,wz(sel.y!=null?sel.y:(byId(sel.id)||{y:0}).y)).project(camera);
    document.body.classList.toggle('dockR', v.x<0);
  }
  syncUnits(); syncCities(); syncHighlights(); renderInfo();
  wake();
  NET.uiTick();
  if($('techPanel').classList.contains('show')) renderTech();
  syncUndo();
  checkRewards();
}

/* Tech panel, drawn as a radial tree like Polytopia's.
   The four root techs fan out from the centre; every tech sits one ring further
   out than the tech it requires, so the rings read as tiers of the tree. */
const TECH_TAG={DRILLS:'+30%|ATK', ARMOR:'+2|DEF', SPG:'MOVE|+FIRE', MINING:'ORE|QUARRY', DRILL:'OIL', LOGI:'−1★|+2 CAP',
  URBAN:'+1★|CITY', TURBO:'+1 MV|+1 ATK', MEDIC:'HEAL|3', FORT:'2×|DEF', CAMO:'FOREST|2×', HOSP:'HEAL|LAND',
  CIVDEF:'HALF|BLAST', RADIO:'SIGHT|+DROPS', FWDOBS:'+1|RANGE', SAT:'MAP|+10%'};
const TECH_UNIT={MARKS:'SNP', MECH:'TNK', SIEGE:'ART', AVIA:'HEL', AIRDEF:'AA', NAVAL:'PTB', FLEET:'BTL'};
const BRANCH_COL={Combat:'#e8625a', Industry:'#f0b35c', Support:'#8fd89a', Intel:'#5aa7e8', Strategic:'#b18ae8'};
let techSel=null, techPos=null;
function techLayout(){
  const kids={}, roots=[], RING=[0,60,118,170,222];
  for(const k in TECHS){ const r=TECHS[k].req; if(r) (kids[r]=kids[r]||[]).push(k); else roots.push(k); }
  // a leaf's share of the circle grows the nearer it sits to the centre, so inner rings don't crowd
  const share=(k,d)=>kids[k]?kids[k].reduce((n,c)=>n+share(c,d+1),0):RING[4]/RING[d];
  const step=2*Math.PI/roots.reduce((n,r)=>n+share(r,1),0);
  const pos={};
  const place=(k,depth,start)=>{
    const r=RING[depth], a=start+step*share(k,depth)/2;
    pos[k]={x:Math.round(Math.sin(a)*r), y:Math.round(-Math.cos(a)*r), parent:TECHS[k].req};
    let s=start;
    for(const c of kids[k]||[]){ place(c,depth+1,s); s+=step*share(c,depth+1); }
  };
  let cur=-step*share(roots[0],1)/2;   // first branch (Combat) points straight up
  for(const r of roots){ place(r,1,cur); cur+=step*share(r,1); }
  return pos;
}
function techState(k){
  if(hasTech(MYSIDE,k)) return 'owned';
  const t=TECHS[k];
  if(t.req&&!hasTech(MYSIDE,t.req)) return 'locked';
  return 'avail'+(stars[MYSIDE]<techCost(k,MYSIDE)?' cant':'');
}
function renderTech(){
  if(!techPos) techPos=techLayout();
  const nAll=Object.keys(TECHS).length, nOwn=Object.keys(TECHS).filter(k=>hasTech(MYSIDE,k)).length;
  $('techStars').textContent=nOwn+'/'+nAll+' researched. Costs rise as you gain cities.';
  const fac=meta(MYSIDE).css;
  // fit the view to the nodes, since the tree is lopsided and a full circle wastes space on phones
  const xs=Object.values(techPos).map(p=>p.x), ys=Object.values(techPos).map(p=>p.y);
  const x0=Math.min(-34,...xs)-30, x1=Math.max(34,...xs)+30, y0=Math.min(-34,...ys)-30, y1=Math.max(34,...ys)+36;
  let edges='', nodes='';
  for(const k in techPos){
    const p=techPos[k], q=p.parent?techPos[p.parent]:{x:0,y:0};
    const on=hasTech(MYSIDE,k);
    edges+=`<line class="edge${on?' on':''}" x1="${q.x}" y1="${q.y}" x2="${p.x}" y2="${p.y}"/>`;
  }
  for(const k in techPos){
    const p=techPos[k], st=techState(k), t=TECHS[k];
    let inner;
    if(TECH_UNIT[k]) inner=`<image href="${unitIcon(TECH_UNIT[k],MYSIDE)}" x="-23" y="-24" width="46" height="46"/>`;
    else {
      const lines=TECH_TAG[k].split('|');
      inner=lines.map((l,i)=>`<text class="tn-t" y="${(i-(lines.length-1)/2)*11.5+(st==='owned'?4:1)}">${l}</text>`).join('');
    }
    const cost=st==='owned'?'':`<rect class="tn-pill" x="-17" y="18" width="34" height="14" rx="7"/><text class="tn-cost" y="28.5">${techCost(k,MYSIDE)}★</text>`;
    const lock=st==='locked'?'<g class="tn-lock" transform="translate(19,-19)"><circle r="8"/><rect x="-3.5" y="-1" width="7" height="5.5" rx="1"/><path d="M-2.2-1v-1.8a2.2 2.2 0 0 1 4.4 0V-1"/></g>':'';
    nodes+=`<g class="tn ${st}${techSel===k?' sel':''}" data-k="${k}" transform="translate(${p.x},${p.y})" tabindex="0" role="button" aria-label="${t.name}">`+
      `<circle class="tn-ring" r="29"/><circle class="tn-c" r="25" style="stroke:${st==='owned'?'#f4f7f4':BRANCH_COL[t.branch]}"/>${inner}${cost}${lock}</g>`;
  }
  const hub=`<circle class="hub" r="30"/><text class="hub-t" y="5">${stars[MYSIDE]}★</text><text class="hub-k" y="17">STARS</text>`;
  $('techCols').innerHTML=`<svg id="techTree" viewBox="${x0} ${y0} ${x1-x0} ${y1-y0}" style="--fac:${fac}" role="group" aria-label="Tech tree">${edges}${hub}${nodes}</svg>`;
  $('techCols').querySelectorAll('.tn').forEach(g=>{
    const pick=()=>{ techSel=g.dataset.k; sfx.select(); renderTech(); };
    g.onclick=pick;
    g.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); pick(); } };
  });
  $('techLegend').innerHTML=TECH_BRANCHES.map(b=>`<span><i style="background:${BRANCH_COL[b]}"></i>${b}</span>`).join('');
  // detail card for the picked tech
  const d=$('techDetail');
  if(!techSel){
    d.innerHTML='<div class="tdx"><div class="tdn">Pick a tech</div><div class="tdd">Glowing rings are ready to research. Tap one to see what it does.</div></div>';
    return;
  }
  const t=TECHS[techSel], st=techState(techSel), cost=techCost(techSel,MYSIDE);
  d.innerHTML=`<div class="tdx"><div class="tdm" style="color:${BRANCH_COL[t.branch]}">${t.branch} · tier ${t.tier}</div>`+
    `<div class="tdn">${t.name}</div><div class="tdd">${t.unlocks}</div>`+
    (st==='locked'?`<div class="tdq">Requires ${TECHS[t.req].name}</div>`:'')+`</div>`+
    (st==='owned'?'<span class="done">✔ Researched</span>'
      :`<button class="rbtn" id="techGo" ${st==='avail'&&side===MYSIDE&&alive[MYSIDE]&&!gameOver?'':'disabled'}>Research · ${cost}★</button>`);
  const go=$('techGo');
  if(go) go.onclick=()=>{ if(side!==MYSIDE||gameOver) return; act({t:'research',k:techSel}); };
}
$('techBtn').onclick=()=>{
  if(!techSel||hasTech(MYSIDE,techSel)) techSel=Object.keys(TECHS).find(k=>techState(k)==='avail')||null;
  $('techPanel').classList.add('show');
  renderTech();
  coachCheck();
};
$('techClose').onclick=()=>{ $('techPanel').classList.remove('show'); coachCheck(); };
$('techPanel').addEventListener('click',e=>{
  if(e.target.id==='techPanel'||e.target.id==='techCols'){ $('techPanel').classList.remove('show'); coachCheck(); }
});


