/* Toasts */
/* turn a message into a notice with a short title, one detail line, and an icon and tone picked from its wording */
function noteFrom(msg, color){
  const raw=String(msg).replace(/^\u2622\s*/,'');
  const lines=raw.split('\n');
  let title=lines[0].trim(), text=lines.slice(1).join(' \u00b7 ').trim();
  let m;
  if((m=title.match(/^(?:You research|You researched)\s+(.+?)\.?$/))) title=m[1]+' researched';
  else if(!text&&(m=title.match(/^([^:]{2,40}):\s+(.+)$/))){ title=m[1]; text=m[2]; }
  else if(!text&&title.length>58){ const i=title.indexOf('. '); if(i>12&&i<70){ text=title.slice(i+2); title=title.slice(0,i+1); } }
  title=title.replace(/\.$/,'');
  const L=raw.toLowerCase();
  let icon='info', tone='';
  if(/research|intel files|satellite/.test(L)){ icon='flask'; tone='good'; }
  else if(/peace|alliance|treaty|tribute|diplomatic|offers |refuses|turned down|leaves the alliance/.test(L)){ icon='hand'; tone=/war|refuses|turned down|ended/.test(L)?'bad':'dip'; }
  else if(/declares war/.test(L)){ icon='sword'; tone='bad'; }
  else if(/fell to|eliminated|surrenders|spots enemy|danger/.test(L)){ icon='warn'; tone='bad'; }
  else if(/captured/.test(L)){ icon='flag'; tone=/^(you|your)/.test(L)?'good':'bad'; }
  else if(/grew to level|level up|reward/.test(L)){ icon='house'; tone='good'; }
  else if(/promotion|veteran|supply drop|medal/.test(L)){ icon='star'; tone='good'; }
  else if(/commander power|power/.test(L)){ icon='bolt'; }
  else if(/harvest/.test(L)){ icon='crop'; tone='good'; }
  if(!tone) tone=color==='var(--red)'?'bad':color==='#8fd89a'?'good':'';
  return {icon, tone, title, text, color:(tone||!color||color==='var(--amber)')?null:color};
}
function note(o){
  const box=$('toasts'); if(!box) return null;
  const key=(o.title||'')+'|'+(o.text||'');
  if(!o.turn) for(const el of box.children){   // a repeat of a visible notice bumps its count instead of stacking a copy
    if(el.dataset.key===key&&!el.classList.contains('out')){ const n=(+el.dataset.n||1)+1; el.dataset.n=n;
      let c=el.querySelector('.tcount'); if(!c){ c=document.createElement('em'); c.className='tcount'; el.appendChild(c); } c.textContent='\u00d7'+n;
      clearTimeout(el._t); el._t=setTimeout(()=>dismissNote(el), el._life); return el; }
  }
  const t=document.createElement('div');
  t.className='toast'+(o.tone?' tone-'+o.tone:'')+(o.turn?' turn':'');
  t.dataset.key=key;
  if(o.color) t.style.setProperty('--tc',o.color);
  if(o.html) t.innerHTML=o.html;
  else t.innerHTML=`<i class="tic">${svgIcon(o.icon||'info')}</i><div class="tbd"><b>${esc(o.title||'')}</b>${o.text?`<span>${esc(o.text)}</span>`:''}</div>`+(o.close?'<button class="tx" aria-label="Dismiss">&#10005;</button>':'');
  const life=o.life||(o.turn?5200:o.text?4200:3200);
  t._life=life; t.style.setProperty('--life',life+'ms');
  // keep the turn card on top; when the stack is full, drop the oldest ordinary notice
  if(o.turn) box.insertBefore(t, box.firstChild); else box.appendChild(t);
  const cap=innerWidth<700?3:4;
  while(box.children.length>cap){   // tips go last
    const kids=[...box.children], old=kids.find(el=>!el.classList.contains('turn')&&!el.classList.contains('tone-tip'))||kids.find(el=>!el.classList.contains('tone-tip'));
    if(!old) break; old.remove(); }
  t.onclick=()=>{ if(o.onTap) o.onTap(); dismissNote(t); };
  t._t=setTimeout(()=>dismissNote(t), life);
  return t;
}
function dismissNote(t){ if(!t||t.classList.contains('out')) return; t.classList.add('out'); setTimeout(()=>t.remove(),300); if(t._done) t._done(); }
function toast(msg,color,onTap){ const n=noteFrom(msg,color); n.onTap=onTap; return note(n); }
/* one-time tips shown the first time you meet a mechanic, remembered per device */
const TIPS_KEY='foothold-tips-seen';
// one tip on screen at a time, the rest wait their turn; a tip counts as seen once it has been read or timed out.
// Tips also wait while the coach bubble has something to say, and never sit on the selection card.
const tipQ=[];
let tipEl=null, tipAt=0;
const tipBlocked=()=>$('setup').classList.contains('show')||$('overlay').classList.contains('show');
function tipsSeen(){ try{ return JSON.parse(localStorage.getItem(TIPS_KEY)||'{}'); }catch(e){ return {}; } }
function markTip(k){ const seen=tipsSeen(); seen[k]=1; try{ localStorage.setItem(TIPS_KEY, JSON.stringify(seen)); }catch(e){} }
function tipOnce(k,msg){
  if(NET.on&&!NET.inGame) return;
  if(tipsSeen()[k]||tipQ.some(q=>q.k===k)||(tipEl&&tipEl.isConnected&&tipEl._k===k)) return;
  tipQ.push({k,msg}); tipNext();
}
const tipUp=()=>!!tipEl&&tipEl.isConnected&&!tipEl.classList.contains('out');
// the selection card's area while it is open, with room for its slide-in
function cardRect(){
  if(!document.body.classList.contains('selOpen')) return null;
  const r=$('command').getBoundingClientRect(); if(!r.height) return null;
  return {left:r.left-6, right:r.right+6, top:r.top-24, bottom:r.bottom};
}
// where the next tip would land on the notice stack
function tipSpot(){
  const box=$('toasts'), br=box.getBoundingClientRect(), top=box.children.length?br.bottom+6:br.top;
  return {left:br.left, right:br.right, top, bottom:top+100};
}
// take the tip off screen, unseen, and put it back at the front of the queue
function tipHold(){
  const t=tipEl; tipEl=null;
  if(!t||!t.isConnected) return;
  tipQ.unshift({k:t._k, msg:t._msg}); t._done=null; clearTimeout(t._t); t.remove();
}
function tipNext(){
  if(tipUp()) return;
  tipEl=null;
  if(tipBlocked()||performance.now()<tipAt||coach.want) return;   // coachTick tries again later
  { const c=cardRect(); if(c&&overlaps(c,tipSpot())) return; }
  let q; while((q=tipQ.shift())&&tipsSeen()[q.k]);
  if(!q) return;
  const t=note({icon:'tip', tone:'tip', title:'Tip', text:q.msg, close:true, life:9000});
  if(!t) return;
  tipEl=t; t._k=q.k; t._msg=q.msg;
  t._done=()=>{ if(!tipBlocked()) markTip(q.k); if(tipEl===t) tipEl=null; tipAt=performance.now()+600; setTimeout(tipNext,600); };
}
function toastFromLog(who,msg){
  const big=/ELIMINATED|SURRENDERS|COMMANDER POWER|ran out of time/i.test(msg);
  if(!big && !(who===MYSIDE||who==='sys')) return;
  if(!big && !/captured|grew to level|research|Satellite|promotion|supply drop/i.test(msg)) return;
  toast(msg, who===MYSIDE||who==='sys'?'var(--amber)':playerMeta[who]?meta(who).css:'var(--red)');
}

/* First-game coach */
const TUT_KEY='foothold-tutorial-done';
const coach={on:false, i:0, shown:-1, flags:{}, ping:null, want:false};
function tutDone(){ try{ return localStorage.getItem(TUT_KEY)==='1'; }catch(e){ return true; } }
const myHQ=()=>{ for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&c.capital&&c.owner===MYSIDE) return {x,y}; } return null; };
const myUnit=()=>units.find(u=>u.owner===MYSIDE);
function nearestVillage(u){
  if(!u) return null;
  let best=null, bd=1e9;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const c=tileAt(x,y).city;
    if(c&&!c.owner&&explored[y][x]&&cheb(u,{x,y})<bd){ bd=cheb(u,{x,y}); best={x,y}; }
  }
  return best;
}
const selOwnCity=()=>sel&&sel.kind==='city'&&tileAt(sel.x,sel.y).city&&tileAt(sel.x,sel.y).city.owner===MYSIDE;
const TAP=()=>COARSE?'Tap':'Click';
const tutRes=()=>{
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const t=tileAt(x,y);
    if(t.resource&&explored[y][x]&&resUnlocked(MYSIDE,t.resource)&&ownCityNear(x,y,MYSIDE)&&ownCityNear(x,y,MYSIDE).city.level<MAX_LEVEL
       &&stars[MYSIDE]>=harvestCost(MYSIDE,t.resource)) return {x,y};
  }
  return null;
};
// Follow the opening unit until the player has learned all three actions: move, end turn, capture.
function tutVillageCue(){
  const click=TAP(), u=byId(coach.flags.scout)||myUnit();
  const selected=sel&&sel.kind==='unit'&&sel.id===u?.id;
  const village=tileAt(u.x,u.y).city;
  const onVillage=village&&!village.owner;
  if(onVillage&&canCapture(u)){
    if(!selected) return {tile:u, text:click+' your <b>Infantry</b> on the village.'};
    return {el:document.querySelector('#train [data-k="capture"]'),
      text:click+' <b>Capture</b>. More cities mean more stars each turn.'};
  }
  const moves=[...reachable(u).values()].filter(p=>explored[p.y][p.x]);
  if(!moves.length) return {el:$('endTurn'), text:click+' <b>End turn</b>. '+(onVillage
    ?'Hold the village until your next turn to capture it.'
    :'Your Infantry can move again next turn.')};
  if(!selected) return {tile:u, text:click+' your <b>Infantry</b> to show where it can move.'};
  const goal=nearestVillage(u), target=goal||{x:Math.floor(W/2),y:Math.floor(H/2)};
  // Use the same legal moves as the board. Never target an out-of-range village.
  moves.sort((a,b)=>cheb(a,target)-cheb(b,target)||Math.hypot(a.x-target.x,a.y-target.y)-Math.hypot(b.x-target.x,b.y-target.y));
  const tile=moves[0];
  return {tile, mark:true, text:click+' the <b>marked tile</b> '+(cheb(tile,target)===0&&tileAt(tile.x,tile.y).city
    ?'to enter the village.':goal?'to move toward the village.':'to scout for a village.')};
}
const TUT=[
  {text:()=>'This is your <b>Infantry</b>. '+TAP()+' it to give it orders.',
   at:()=>({tile:myUnit()}), done:()=>{
     const u=sel&&sel.kind==='unit'&&byId(sel.id);
     if(!u||u.owner!==MYSIDE) return false;
     coach.flags.scout=u.id;
     return true;
   }},
  {cue:tutVillageCue, done:()=>coach.flags.captured, skip:()=>!myUnit()||turn>6},
  {text:()=>'Now '+TAP().toLowerCase()+' your <b>HQ</b>. Cities train new units.',
   at:()=>({tile:myHQ()}), done:selOwnCity, skip:()=>!myHQ()||turn>7, wait:()=>{ const h=myHQ(); return !!h&&!!unitAt(h.x,h.y); }},
  {text:()=>'Train an <b>Infantry</b>. Units cost stars ★, and your cities pay you more every turn.',
   at:()=>({el:document.querySelector('#train .abtn[data-k="INF"]'), place:innerWidth<700?'top':undefined}), done:()=>coach.flags.trained,
   skip:()=>!selOwnCity()||stars[MYSIDE]<unitCost(MYSIDE,'INF')||!document.querySelector('#train .abtn[data-k="INF"]')},
  {text:()=>'Open <b>Tech</b> to unlock new units, harvesting and upgrades.',
   at:()=>({el:$('techBtn')}), done:()=>$('techPanel').classList.contains('show')},
  {text:()=>TAP()+' a glowing tech you can afford, then <b>Research</b>. Close the tree when you are done.',
   at:()=>({el:$('techDetail'), place:'above'}), done:()=>!$('techPanel').classList.contains('show'), tech:true},
  {text:()=>'Out of moves? '+TAP()+' <b>End turn</b>.',
   at:()=>({el:$('endTurn')}), done:()=>coach.flags.ended},
  {text:()=>TAP()+' a <b>resource</b> inside your borders and <b>Harvest</b> it. Population levels up the city, which brings more income and a reward.',
   at:()=>({tile:tutRes()}), done:()=>coach.flags.harvested, skip:()=>!tutRes()},

];
function seedTutorialVillage(){
  const h=myHQ(); if(!h) return;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&!c.owner&&cheb(h,{x,y})<=2) return; }
  const spots=[];
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    const x=h.x+dx, y=h.y+dy;
    if(!inb(x,y)||Math.max(Math.abs(dx),Math.abs(dy))!==2) continue;
    const t=tileAt(x,y);
    if(t.city||t.resource||t.ruin||unitAt(x,y)||t.terrain==='water'||t.terrain==='mountain') continue;
    let near=false; for(let yy=0;yy<H;yy++)for(let xx=0;xx<W;xx++) if(tileAt(xx,yy).city&&cheb({x,y},{x:xx,y:yy})<2) near=true;
    if(!near) spots.push({x,y});
  }
  if(!spots.length) return;
  spots.sort((a,b)=>(Math.abs(wx(a.x))+Math.abs(wz(a.y)))-(Math.abs(wx(b.x))+Math.abs(wz(b.y))));   // toward the middle
  const s=spots[0];
  tileAt(s.x,s.y).city={owner:null, capital:false, level:1, pop:0};
  buildBoard(); computeVision(); refresh();
}
function tutStart(){
  if(NET.on||hotOn()) return;
  Object.assign(coach,{on:true, i:0, shown:-1, anchor:null, flags:{}});
}
function tutStop(){
  coach.on=false;
  coachHide($('coach'));
}
function tutEnd(skipped){
  tutStop();
  try{ localStorage.setItem(TUT_KEY,'1'); }catch(e){}
  if(!skipped) toast('Tutorial complete: capture every enemy HQ to win.','var(--amber)');
}
$('coachSkip').onclick=()=>{
  sfx.select();
  if(coach.hShown){ hintSeen(coach.hShown.k); coach.hint=coach.hShown=null; $('coach').hidden=true; coachPing(null); }
  else { tutEnd(true); coach.noHints=true; }
};
/* Coach hints: one-time pointers to what the tutorial leaves out, in the first few solo games */
const HINT_KEY='foothold-hints-seen', RAIL_KEY='foothold-rail-seen';
const lsGet=k=>{ try{ return JSON.parse(localStorage.getItem(k)||'{}')||{}; }catch(e){ return {}; } };
const hintMem=lsGet(HINT_KEY), railMem=lsGet(RAIL_KEY);
function hintSeen(k){ hintMem[k]=1; try{ localStorage.setItem(HINT_KEY, JSON.stringify(hintMem)); }catch(e){} }
function hintGate(){   // worked out once per game
  if(coach.gc!==gcfg){ coach.gc=gcfg; coach.noHints=false; coach.hint=null; coach.hf={};
    coach.hintsOk=!!gcfg&&!NET.on&&!hotOn()&&(!tutDone()||(loadProg().played||0)<5); }
  return coach.hintsOk&&!coach.noHints;
}
function farmSpot(){
  if(stars[MYSIDE]<bldCost(MYSIDE,'FARM')) return null;
  const h=myHQ()||myUnit(), g=terrGrid(); let best=null, bd=1e9;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    if(g[y][x]!==MYSIDE||tileAt(x,y).terrain!=='plains'||unitAt(x,y)||buildBlock(MYSIDE,x,y,'FARM')) continue;
    const d=h?cheb(h,{x,y}):0; if(d<bd){ bd=d; best={x,y}; }
  }
  return best;
}
function ringTarget(){
  for(const u of units) if(u.owner===MYSIDE&&!u.attacked){ const t=attackTargets(u)[0]; if(t) return t; }
  return null;
}
function metRival(){
  if($('dipBtn').hidden) return null;
  const u=units.find(q=>q.owner&&q.owner!==MYSIDE&&visXY(q.x,q.y));
  if(u) return u.owner;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&c.owner&&c.owner!==MYSIDE&&explored[y][x]) return c.owner; }
  return null;
}
const HINTS=[
  {k:'farm', tip:'build', when:()=>turn>=2&&farmSpot(), at:h=>({tile:h.v}),
   text:()=>'You can afford a <b>Farm</b>. '+TAP()+' this tile inside your borders, then Farm, to grow the city next to it.', done:()=>coach.hf.built},
  {k:'rings', when:ringTarget, at:h=>({tile:h.v}),
   text:()=>'An enemy is in range. Select your unit, and enemies it can hit get <b>red rings</b>. '+TAP()+' one to see the battle forecast first.', done:()=>coach.hf.attacked},
  {k:'dip', when:metRival, at:()=>({el:$('dipBtn'), place:'left'}),
   text:h=>'You have met <b>'+esc(meta(h.v).name)+'</b>. '+TAP()+' the handshake to offer peace, form an alliance or demand tribute.', done:()=>!$('dipPanel').hidden},
  {k:'power', tip:'power', when:()=>turn>=3&&!$('powerBtn').hidden&&pw.used[MYSIDE]==null, at:()=>({el:$('powerBtn'), place:'left'}),
   text:()=>'Your commander power, <b>'+esc(meta(MYSIDE).faction.power.name)+'</b>, is ready. '+TAP()+' the lightning button to see it. It works once per game.',
   done:()=>(sel&&sel.kind==='power')||pw.used[MYSIDE]!=null},
];
function hintPick(){
  const h=coach.hint;
  if(h){
    if(h.d.done()||turn!==h.turn){ hintSeen(h.k); coach.hint=null; }   // shown once: gone when done or when its turn ends
    else return h;
  }
  const now=performance.now();
  if(now<(coach.hNext||0)) return null;
  coach.hNext=now+500;
  for(const d of HINTS){
    if(hintMem[d.k]) continue;
    const v=d.when(); if(!v) continue;
    coach.hint={k:d.k, d, v, turn, text:d.text({v})};
    if(d.tip) markTip(d.tip);   // the toast version is not needed
    const a=d.at(coach.hint); if(a.tile) panTo(a.tile.x,a.tile.y);
    return coach.hint;
  }
  return null;
}
function railSync(on){
  document.body.classList.toggle('railTips', on);
  if(!on) return;
  const tb=$('toasts'), tr=tb.children.length?tb.getBoundingClientRect():null;
  for(const id in RAIL_LAB){
    const e=$(id), l=e.querySelector('.rlab'); e.classList.toggle('lab', !railMem[id]);
    if(!l) continue;
    l.style.visibility='';
    if(tr&&l.getClientRects().length&&overlaps(tr,l.getBoundingClientRect())) l.style.visibility='hidden';   // a notice is on top, wait for it
  }
}
// left edge of the visible rail labels
function railLeft(){
  let x=innerWidth;
  for(const id in RAIL_LAB){ const e=$(id), l=e.querySelector('.rlab'); if(!e.hidden&&l&&l.getClientRects().length) x=Math.min(x, l.getBoundingClientRect().left); }
  return x;
}
const RAIL_LAB={fitBtn:'Map', dangerBtn:'Danger', powerBtn:'Power', armyBtn:'Army', dipBtn:'Diplomacy'};
for(const id in RAIL_LAB){
  const l=document.createElement('span'); l.className='rlab'; l.setAttribute('aria-hidden','true'); l.textContent=RAIL_LAB[id];
  $(id).appendChild(l);
  $(id).addEventListener('click',()=>{ if(railMem[id]) return; railMem[id]=1; $(id).classList.remove('lab'); try{ localStorage.setItem(RAIL_KEY, JSON.stringify(railMem)); }catch(e){} });
}
function coachNote(a){
  if(coach.hf){ if(a.t==='build') coach.hf.built=true; if(a.t==='atk') coach.hf.attacked=true; }
  if(!coach.on) return;
  if(a.t==='train') coach.flags.trained=true;
  if(a.t==='endturn') coach.flags.ended=true;
  if(a.t==='capture') coach.flags.captured=true;
  if(a.t==='harvest') coach.flags.harvested=true;
  if(a.t==='atk') coach.flags.attacked=true;
}
function coachPing(el){
  if(coach.ping===el) return;
  if(coach.ping) coach.ping.classList.remove('coach-ping');
  coach.ping=el;
  if(el) el.classList.add('coach-ping');
}
function coachCheck(){
  if(!coach.on) return;
  for(let g=0; g<TUT.length && coach.i<TUT.length; g++){
    const s=TUT[coach.i];
    if(s.done()||(s.skip&&s.skip())) coach.i++; else break;
  }
  if(coach.i>=TUT.length){ tutEnd(false); return; }
  if(TUT[coach.i].wait&&TUT[coach.i].wait()) return 'wait';
  const s=TUT[coach.i], a=s.cue?s.cue():s.at()||{};
  const text=s.cue?a.text:s.text();
  if(coach.shown!==coach.i||coach.text!==text){
    coach.shown=coach.i; coach.text=text;
    $('coachText').innerHTML=text;
    $('coachStep').textContent='Tip '+(coach.i+1)+' of '+TUT.length;
    $('coachSkip').textContent='Skip tutorial';
  }
  const anchor=a.tile?key(a.tile.x,a.tile.y):null;
  if(anchor&&anchor!==coach.anchor) panTo(a.tile.x,a.tile.y);
  coach.anchor=anchor;
  return a;
}
const coachV=new THREE.Vector3();
const RAIL_IDS=['fitBtn','dangerBtn','powerBtn','armyBtn','dipBtn'];
const overlaps=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
function coachHide(b){
  if(!b.hidden) b.hidden=true;
  const marker=$('coachTarget'); if(!marker.hidden) marker.hidden=true;
  coachPing(null);
}
function coachTick(){
  const b=$('coach');
  const live=map&&!gameOver&&side===MYSIDE&&!$('setup').classList.contains('show')&&!$('overlay').classList.contains('show');
  const gate=live&&hintGate();
  railSync(!!gate);
  if(tipUp()){ const c=cardRect(); if(c&&overlaps(c,tipEl.getBoundingClientRect())) tipHold(); }   // a card opened under the tip: it waits
  if(!live){ coach.want=false; coachHide(b); if(tipQ.length&&!tipEl) tipNext(); return; }
  let step=null, cue=null;
  if(coach.on){ cue=coachCheck(); if(coach.on&&cue!=='wait') step=TUT[coach.i]; }
  let h=null;
  if(!step&&gate&&!tipUp()){   // a hint waits for the tip on screen
    h=hintPick();
    if(h&&coach.hShown!==h){ coach.hShown=h; $('coachText').innerHTML=h.text; $('coachStep').textContent='Tip'; $('coachSkip').textContent='Got it'; }
  }
  // one at a time: while the bubble has something to say, tips wait, and a tutorial step sends a tip on screen back to the queue
  coach.want=!!(step||h);
  if(step&&tipUp()) tipHold();
  if(tipQ.length&&!tipEl) tipNext();
  if(!step&&!h){ coachHide(b); return; }
  if(step&&coach.hShown){ coach.hShown=null; coach.shown=-1; cue=coachCheck(); }   // put the tutorial text back
  // stay out of the way of panels and dialogs, except on the tech step
  const techOpen=$('techPanel').classList.contains('show');
  if((techOpen&&!(step&&step.tech))||!$('dipPanel').hidden||!$('armyPanel').hidden||!$('rewardBox').hidden||!$('handoff').hidden){ coachHide(b); return; }
  const a=(step?cue:h.d.at(h))||{};
  const marker=$('coachTarget');
  if(!a.mark&&!marker.hidden) marker.hidden=true;
  let px=innerWidth/2, py=innerHeight*0.3, place='free', ar=null;
  if(a.el&&a.el.getClientRects().length){
    const r=a.el.getBoundingClientRect();
    px=r.left+r.width/2;
    place=a.place||(r.top>innerHeight/2?'above':'below');
    py=place==='above'?r.top:place==='left'?r.top+r.height/2:r.bottom;
    if(place==='left') ar=Math.min(r.left, railLeft());
    coachPing(a.el.matches('.abtn,.dock')?a.el:null);
  } else if(a.tile){
    coachV.set(wx(a.tile.x), TOP+0.6, wz(a.tile.y)).project(camera);
    const rr=renderer.domElement.getBoundingClientRect();
    px=rr.left+(coachV.x+1)/2*rr.width; py=rr.top+(1-coachV.y)/2*rr.height;
    if(a.mark){
      coachV.set(wx(a.tile.x), TOP+0.04, wz(a.tile.y)).project(camera);
      px=rr.left+(coachV.x+1)/2*rr.width; py=rr.top+(1-coachV.y)/2*rr.height;
      const offscreen=coachV.z>1||px<0||px>innerWidth||py<0||py>innerHeight;
      if(marker.hidden!==offscreen) marker.hidden=offscreen;
      marker.style.left=px+'px'; marker.style.top=py+'px';
    }
    place='above';
    coachPing(null);
  } else coachPing(null);
  b.hidden=false;
  b.style.zIndex=techOpen?46:'';
  b.style.width=place==='left'&&ar-24<Math.min(300,innerWidth-84)?Math.max(160,ar-24)+'px':'';   // narrower beside the rail on phones
  let bw=b.offsetWidth, bh=b.offsetHeight;
  let top=place==='below'?py+14:place==='above'?py-bh-14:place==='top'?84:place==='left'?py-bh/2:py;
  if(place==='above'&&top<80){ top=py+14; place='below'; }
  let left=place==='left'?Math.max(10, ar-bw-14):Math.min(innerWidth-bw-10, Math.max(10, px-bw/2));
  top=Math.min(innerHeight-bh-10, Math.max(10, top));
  // keep clear of the right-hand buttons and their labels
  const clearRail=()=>{
    if(place==='left') return;
    let rl=innerWidth, rt=1e9, rb=-1e9;
    for(const id of RAIL_IDS){ const e=$(id); if(!e.hidden&&e.getClientRects().length){ const r=e.getBoundingClientRect(); rl=Math.min(rl,r.left); rt=Math.min(rt,r.top); rb=Math.max(rb,r.bottom); } }
    rl=Math.min(rl, railLeft());
    if(top<rb+6&&top+bh>rt-6&&left+bw>rl-8){
      if(rl-bw-18<0&&rl-18>=200){   // narrower beside the rail labels on phones
        b.style.width=(rl-18)+'px'; bw=b.offsetWidth; bh=b.offsetHeight;
        if(place==='above') top=py-bh-14;
        top=Math.min(innerHeight-bh-10, Math.max(10, top));
      }
      left=Math.max(10, Math.min(left, rl-bw-8));
    }
  };
  clearRail();
  // and below any notices on screen
  const tb=$('toasts');
  if(tb.children.length){
    const tr=tb.getBoundingClientRect();
    if(overlaps(tr,{left, right:left+bw, top, bottom:top+bh})){
      if(tr.bottom+8+bh<=innerHeight-10){ top=tr.bottom+8; place='free'; clearRail(); }
      else { coachHide(b); return; }
    }
  }
  // never over the selection card: sit above it or beside it, or wait until it closes
  const cr=cardRect(), box=()=>({left, right:left+bw, top, bottom:top+bh});
  if(cr&&overlaps(cr,box())){
    const inCard=!!a.el&&$('command').contains(a.el), tr=tb.children.length?tb.getBoundingClientRect():null;
    const clear=()=>!overlaps(cr,box())&&!(tr&&overlaps(tr,box()));
    top=cr.top-bh-8; place=inCard?'above':'free';
    if(top<10||!clear()){
      let rl=railLeft(); for(const id of RAIL_IDS){ const e=$(id); if(!e.hidden&&e.getClientRects().length) rl=Math.min(rl, e.getBoundingClientRect().left); }
      const room=rl-cr.right-22;   // beside the card, short of the right-hand buttons
      if(room>=180){
        if(room<bw){ b.style.width=room+'px'; bw=b.offsetWidth; bh=b.offsetHeight; }
        left=cr.right+8; top=Math.min(innerHeight-bh-10, Math.max(10, py-bh/2)); place='free';
      }
      if(top<10||!clear()){ coachHide(b); return; }
    }
  }
  b.style.left=left+'px';
  b.style.top=top+'px';
  b.className=place;
  if(place==='left') b.style.setProperty('--ay', Math.max(14, Math.min(bh-14, py-top))+'px');
  else b.style.setProperty('--ax', Math.max(18, Math.min(bw-18, px-left))+'px');
}

// Line icons for the round buttons
const ICON={
  warn:'<path d="M12 4 21 19.5H3z"/><path d="M12 10v4M12 17v.2"/>',
  hand:'<path d="M3 11.5 7 8l3.2 1.6L13 8l4 1.5 4 2"/><path d="m7 8 5 5.2c.7.7 1.8.7 2.4 0 .6-.6.6-1.6 0-2.2L12.6 9"/><path d="M3 11.5 9.5 18c.6.6 1.5.6 2.1 0M21 11.5l-4.5 4.6"/>',
  flask:'<path d="M9.5 3h5M10.5 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4A1.5 1.5 0 0 0 19 19l-5.5-10V3"/><path d="M7.5 15h9"/>',
  info:'<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
  sword:'<path d="M14.5 4H20v5.5L10 19.5 4.5 14z"/><path d="m7 13 4 4M4 20l2.5-2.5"/>',
  tip:'<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  bolt:'<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  atk:'<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>',
  hold:'<path d="M9 6v12M15 6v12"/>',
  heal:'<path d="M12 5.5v13M5.5 12h13"/>',
  crop:'<path d="M12 21V9"/><path d="M12 13c-3 0-5-2-5-5 3 0 5 2 5 5zM12 13c3 0 5-2 5-5-3 0-5 2-5 5zM12 9c-2.2 0-3.5-1.6-3.5-4 2.2 0 3.5 1.6 3.5 4zM12 9c2.2 0 3.5-1.6 3.5-4-2.2 0-3.5 1.6-3.5 4z"/>',
  ore:'<path d="M12 3l7.5 4.5v9L12 21l-7.5-4.5v-9z"/><path d="M12 3v18M4.5 7.5L19.5 16.5M19.5 7.5L4.5 16.5"/>',
  oil:'<path d="M12 3.5s6 6.6 6 10.8a6 6 0 0 1-12 0C6 10.1 12 3.5 12 3.5z"/>',
  city:'<path d="M4 20.5V10l5-3.5 5 3.5v10.5"/><path d="M14 20.5V6.5l6-3v17"/><path d="M2.5 20.5h19M8 14h2M8 17h2M17 9h.01M17 12.5h.01M17 16h.01"/>',
  lock:'<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8.2a3 3 0 0 1 6 0V11"/>',
  sound:'<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
  soundOff:'<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
};
const RES_ICON={CROP:'crop', ORE:'ore', OIL:'oil'};
Object.assign(ICON,{
  house:'<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9.5h11V10"/><path d="M10.5 19.5v-5h3v5"/>',
  flag:'<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>',
  chat:'<path d="M5 5h14v10H10l-4 4v-4H5z"/>',
  star:'<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  gear:'<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  eye:'<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  wall:'<path d="M3 20.5v-11h3v-3h3v3h2v-3h2v3h2v-3h3v3h3v11z"/><path d="M3 15h18M9 20.5v-5.5M15 20.5v-5.5"/>',
  chest:'<rect x="3.5" y="9" width="17" height="11" rx="1.5"/><path d="M3.5 13h17M12 11.5v3M5 9V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v2"/>',
  pop:'<circle cx="9" cy="8" r="3"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2a4.5 4.5 0 0 1 5.5 4.8"/>',
  border:'<rect x="3.5" y="3.5" width="17" height="17" rx="1.5" stroke-dasharray="3 2.5"/><rect x="9" y="9" width="6" height="6"/>',
});
