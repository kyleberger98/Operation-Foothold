/* Diplomacy screen */
let dipArm=null;
function dipMoodLabel(s){
  const r=relOf(s,MYSIDE), m=aiMood(s,MYSIDE,r==='war'?'peace':'ally').score;
  if(r==='ally') return ['Loyal ally','#8fd89a'];
  if(r==='peace'&&dip.warn&&dip.warn[s+'>'+MYSIDE]!=null) return ['Massing troops','#ff9384'];
  if(r==='peace') return m>=2.6?['Wants an alliance','#8fd89a']:m>=1.4?['Friendly','#b8e08a']:dip.rep[MYSIDE]?['Distrustful','#ff9384']:['Keeps the peace','var(--amber)'];
  return m>=1.8?['Wants peace','#8fd89a']:m>=1?['Open to talks','#b8e08a']:m>=-0.5?['Wary','var(--amber)']:['Hostile','#ff9384'];
}
function renderDip(){
  const L=$('dipList'); if(!L||!map) return;
  L.innerHTML='';
  const myTurn=side===MYSIDE&&!gameOver&&alive[MYSIDE];
  const sec=t=>{ const d=document.createElement('div'); d.className='apSec'; d.textContent=t; L.appendChild(d); };
  const btn=(box,label,cls,dis,fn)=>{ const b=document.createElement('button'); b.textContent=label; if(cls) b.className=cls; b.disabled=!!dis||!myTurn; if(typeof dis==='string') b.title=dis; b.onclick=()=>{ sfx.select(); fn(); }; box.appendChild(b); return b; };
  const send=a=>{ dipArm=null; act({t:'dip',...a}); setTimeout(()=>{ refresh(); renderDip(); },30); };
  const inc=dip.offers.filter(o=>o.to===MYSIDE&&alive[o.from]);
  if(inc.length){
    sec('Offers to you');
    for(const o of inc){
      const c=document.createElement('div'); c.className='dpCard';
      const what=o.kind==='tribute'?'demands <b>'+o.n+'\u2605 tribute</b>':o.kind==='ally'?'proposes an <b>alliance</b> with shared sight, no attacks and a shared victory':'proposes <b>peace</b> for '+PEACE_TURNS+' turns';
      c.innerHTML=`<div class="dpHead"><i class="dpDot" style="background:${meta(o.from).css}"></i><div class="dpName">${esc(dipName(o.from))}<span>${what}</span></div></div>`;
      const bx=document.createElement('div'); bx.className='dpBtns'; c.appendChild(bx);
      btn(bx, o.kind==='tribute'?'Pay '+o.n+'\u2605':'Accept', 'ok', o.kind==='tribute'&&stars[MYSIDE]<o.n?'Not enough stars':false, ()=>send({op:'accept', id:o.id}));
      btn(bx, o.kind==='tribute'?'Refuse':'Decline', '', false, ()=>send({op:'decline', id:o.id}));
      if(!myTurn){ const n=document.createElement('div'); n.className='dpNote'; n.textContent='Answer on your turn.'; c.appendChild(n); }
      L.appendChild(c);
    }
  }
  sec('Factions'+(myTurn?'':' \u00b7 actions on your turn'));
  for(const s of turnOrder){
    if(s===MYSIDE) continue;
    const f=meta(s).faction, r=relOf(s,MYSIDE), rr=relRec(s,MYSIDE), out=!alive[s];
    const c=document.createElement('div'); c.className='dpCard'+(out?' out':'');
    const chip=out?['out','Eliminated']:r==='ally'?['ally','Alliance']:r==='peace'?['peace','Peace \u00b7 '+Math.max(0,rr.until-turn)+' turns']:['war','War'];
    const rk=NET.on&&!isAI(s)&&NET.ranks[s];
    const who=(NET.on&&!isAI(s))||(hotOn()&&HOT.includes(s))?'Player'+(hotOn()?' \u00b7 '+esc(pname(s)):'')+(rk?' \u00b7 '+RANKS[(rk.rk||1)-1]:''):'Computer';
    c.innerHTML=`<div class="dpHead"><i class="dpDot" style="background:${meta(s).css}"></i><div class="dpName">${rk?`<img class="flg" alt="" src="${flagImg(meta(s).flag, rk.em)}">`:''}${esc(meta(s).name)}<span>${who} \u00b7 ${esc((FACTION_STYLE[f.key]||{}).style||f.perk||'')}</span></div><span class="dpChip ${chip[0]}">${chip[1]}</span></div>`;
    if(!out){
      const nUnits=units.filter(u=>u.owner===s).length;
      const rel=k=>turnOrder.filter(o=>o!==s&&alive[o]&&relOf(s,o)===k).map(o=>o===MYSIDE?'you':esc(meta(o).name));
      const wars=rel('war'), peace=rel('peace'), allies=rel('ally');
      const nCity=cityCount(s);
      let html=`<div class="dpLine"><b>${nCity}</b> cit${nCity===1?'y':'ies'} \u00b7 <b>${nUnits}</b> unit${nUnits===1?'':'s'} \u00b7 score <b>${scoreOf(s)}</b>${dip.rep[s]?' \u00b7 <b style="color:#ff9384">broke '+dip.rep[s]+' treat'+(dip.rep[s]>1?'ies':'y')+'</b>':''}</div>`;
      html+=`<div class="dpLine">${wars.length?'At war with <b>'+wars.join(', ')+'</b>':'At war with no one'}${peace.length?' \u00b7 peace with <b>'+peace.join(', ')+'</b>':''}${allies.length?' \u00b7 allied with <b>'+allies.join(', ')+'</b>':''}</div>`;
      if(isAI(s)){ const [ml,mc]=dipMoodLabel(s); html+=`<div class="dpLine">Attitude to you: <span class="dpMood" style="color:${mc}">${ml}</span></div>`; }
      const pend=dip.offers.filter(o=>o.from===MYSIDE&&o.to===s);
      if(pend.length) html+=`<div class="dpLine" style="color:var(--amber)">Waiting for their answer: ${pend.map(o=>o.kind==='tribute'?o.n+'\u2605 tribute':o.kind==='ally'?'alliance':'peace').join(', ')}</div>`;
      c.insertAdjacentHTML('beforeend', html);
      const bx=document.createElement('div'); bx.className='dpBtns'; c.appendChild(bx);
      const waiting=k=>pend.some(o=>o.kind===k);
      if(r==='war') btn(bx,'Offer peace','go',dipBlock(MYSIDE,s,'peace')||waiting('peace'),()=>send({op:'propose',to:s,kind:'peace'}));
      if(r==='peace'){
        if(rr.until-turn<=2) btn(bx,'Renew peace','go',dipBlock(MYSIDE,s,'peace')||waiting('peace'),()=>send({op:'propose',to:s,kind:'peace'}));
        btn(bx,'Offer alliance','go',dipBlock(MYSIDE,s,'ally')||waiting('ally'),()=>send({op:'propose',to:s,kind:'ally'}));
        const arm=dipArm===s;
        const w=btn(bx,arm?'Tap again to break the treaty':'Declare war','warn',false,()=>{ if(dipArm===s) send({op:'war',to:s}); else { dipArm=s; renderDip(); } });
        if(arm) w.focus();
      }
      if(r==='ally') btn(bx,'Leave alliance','warn',false,()=>send({op:'leave',to:s}));
      btn(bx,'Gift 5\u2605','',stars[MYSIDE]<5?'Not enough stars':false,()=>send({op:'gift',to:s,n:5}));
      const dw=demandWait(MYSIDE,s);
      if(r!=='ally') btn(bx,dw?'Asked recently':'Demand 5\u2605','',dw?'You can demand again in '+dw+' turn'+(dw>1?'s':''):waiting('tribute'),()=>send({op:'demand',to:s,n:5}));
      const why=r==='peace'?dipBlock(MYSIDE,s,'ally'):r==='war'?dipBlock(MYSIDE,s,'peace'):'';
      if(why&&myTurn){ const n=document.createElement('div'); n.className='dpNote'; n.textContent=(r==='peace'?'Alliance: ':'Peace: ')+why+'.'; c.appendChild(n); }
    }
    L.appendChild(c);
  }
  const help=document.createElement('div'); help.className='dpNote'; help.style.marginTop='10px';
  help.textContent='Peace lasts '+PEACE_TURNS+' turns. While it holds there are no attacks or captures between you, and neither side may enter the other\u2019s territory. Allies also share sight, can pass through each other\u2019s units and win together. Declaring war before a peace runs out breaks a treaty, and every faction remembers.';
  L.appendChild(help);
}
function openDip(){ if(!map||introOn()) return; dipArm=null; renderDip(); $('dipPanel').hidden=false; }
function syncDipBadge(){
  const n=map?dip.offers.filter(o=>o.to===MYSIDE&&alive[o.from]).length:0, b=$('dipBadge');
  if(b){ b.hidden=!n; b.textContent=n; }
  $('dipBtn').hidden=!map||turnOrder.length<2||introOn();
  if(!$('dipPanel').hidden) renderDip();
}
$('dipBtn').onclick=openDip;
$('dipClose').onclick=()=>{ $('dipPanel').hidden=true; sfx.select(); };
$('dipPanel').addEventListener('click',e=>{ if(e.target.id==='dipPanel') $('dipPanel').hidden=true; });
$('armyClose').onclick=()=>{ $('armyPanel').hidden=true; sfx.select(); };
$('armyPanel').addEventListener('click',e=>{ if(e.target.id==='armyPanel') $('armyPanel').hidden=true; });
$('hoGo').onclick=()=>{
  if(performance.now()<hoGuard) return;
  $('handoff').hidden=true; curtainUp=false; sfx.select();
  endGuard=performance.now()+700;
  if(noticesDue){ noticesDue=false; if(side===MYSIDE&&!gameOver) myTurnNotices(); }
  refresh();
};
$('powerBtn').onclick=()=>{ if($('powerBtn').hidden) return; sel=(sel&&sel.kind==='power')?null:{kind:'power'}; sfx.select(); refresh(); };
function syncPower(){
  const b=$('powerBtn'), f=playerMeta[MYSIDE]&&meta(MYSIDE).faction;
  b.hidden=!(f&&f.power)||mod('nopower')||gameOver||!alive[MYSIDE]||(introOn()&&turn<INTRO_POWER_TURN&&pw.used[MYSIDE]==null);
  if(b.hidden) return;
  const ready=pw.used[MYSIDE]==null;
  b.classList.toggle('ready', ready&&side===MYSIDE);
  if(ready&&side===MYSIDE&&turn>=3&&tutDone()&&!(hintGate()&&!hintMem.power)) tipOnce('power','Your commander power is ready. Tap the lightning button to use it. It works once per game, so save it for the turn that matters.');
  b.classList.toggle('spent', !ready);
  b.style.setProperty('--fc', f.css);
}

/* Mute */
function syncMute(){
  const sm=$('soundMenuBtn'); if(sm) sm.innerHTML='Sound: <b>'+(muted?'Off':'On')+'</b>';
  const b=$('muteBtn');
  b.innerHTML=svgIcon(muted?'soundOff':'sound');
  b.classList.toggle('off',muted);
  b.setAttribute('aria-label',muted?'Sound off':'Sound on');
}
$('muteBtn').onclick=()=>{
  muted=!muted;
  try{ localStorage.setItem('foothold-sound', muted?'off':'on'); }catch(e){}
  syncMute(); MUSIC.apply();
  if(!muted) sfx.select();
};
$('soundMenuBtn').onclick=()=>$('muteBtn').click();
function syncSfx(){ const b=$('sfxMenuBtn'); b.innerHTML='Effects: <b>'+({on:'On',low:'Low',off:'Off'})[sfxLevel]+'</b>'; b.title='Sound effects. The speaker button (M) mutes music and effects together.'; }
$('sfxMenuBtn').onclick=()=>{ sfxLevel={on:'low',low:'off',off:'on'}[sfxLevel]; try{ localStorage.setItem('foothold-sfx',sfxLevel); }catch(e){} syncSfx(); sfx.select(); };
syncSfx();
/* Background music, generated live with Web Audio instead of audio files.
   Slow pad chords, a soft bass and a few bell notes. Levels are Off, Low (default) and On. */
const MUSIC={
  level:'low', master:null, timer:null, next:0, step:0, started:false,
  // chord tones in Hz for Am F C G, then Am F G Em; the bass plays each root an octave down
  chords:[[220,261.63,329.63],[174.61,220,261.63],[130.81,164.81,196],[196,246.94,293.66],
          [220,261.63,329.63],[174.61,220,261.63],[196,246.94,293.66],[164.81,196,246.94]],
  bars:8, beat:0.9,   // 8 beats of 0.9 s per chord
  vol(){ return muted?0:this.level==='on'?0.16:this.level==='low'?0.07:0; },
  ensure(){
    if(this.master) return true;
    try{ const a=ac(); this.master=a.createGain(); this.master.gain.value=0; const f=a.createBiquadFilter(); f.type='lowpass'; f.frequency.value=2200;
      this.master.connect(f).connect(a.destination); return true; }catch(e){ return false; }
  },
  apply(){
    if(!this.ensure()) return;
    const a=ac(), v=this.vol();
    this.master.gain.cancelScheduledValues(a.currentTime);
    this.master.gain.setTargetAtTime(v, a.currentTime, 0.6);
    if(v>0&&document.visibilityState==='visible'&&this.started){ if(!this.timer){ this.next=Math.max(this.next,a.currentTime+0.1); this.timer=setInterval(()=>this.tick(),250); } }
    else if(this.timer){ clearInterval(this.timer); this.timer=null; }
  },
  note(f,t,dur,vol,type){
    const a=ac(), o=a.createOscillator(), g=a.createGain();
    o.type=type||'sine'; o.frequency.value=f;
    g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(vol,t+Math.min(1.2,dur*0.3));
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t+dur+0.05);
  },
  tick(){
    try{
      const a=ac();
      while(this.next<a.currentTime+1.2){
        const t=this.next, ci=Math.floor(this.step/this.bars)%this.chords.length, beat=this.step%this.bars, ch=this.chords[ci];
        if(beat===0){
          const len=this.bars*this.beat+0.6;
          for(const f of ch){ this.note(f,t,len,0.09,'triangle'); this.note(f*1.003,t,len,0.05,'sine'); }   // pad, slightly detuned
          this.note(ch[0]/2,t,len,0.12,'sine');                                                               // bass
        }
        // occasional bell notes on the chord tones, placed by a hash of the step
        const h=(this.step*2654435761>>>0)%100;
        if(beat%2===1&&h<45){ const f=ch[h%3]*2*(h%7===0?2:1); this.note(f,t,2.4,0.035,'sine'); }
        this.next+=this.beat; this.step++;
      }
    }catch(e){}
  },
  start(){ if(this.started) return; this.started=true; try{ if(actx&&actx.state==='suspended') actx.resume(); }catch(e){} this.apply(); },
};
try{ const m=localStorage.getItem('foothold-music'); if(m==='off'||m==='low'||m==='on') MUSIC.level=m; }catch(e){}
function syncMusic(){ const b=$('musicMenuBtn'); if(b){ b.innerHTML='Music: <b>'+({off:'Off',low:'Low',on:'On'})[MUSIC.level]+'</b>'; b.title='Tap to change the background music'; } MUSIC.apply(); }
$('musicMenuBtn').onclick=()=>{ MUSIC.level={off:'low',low:'on',on:'off'}[MUSIC.level]; try{ localStorage.setItem('foothold-music',MUSIC.level); }catch(e){} MUSIC.start(); syncMusic(); sfx.select(); };
// browsers block sound until the first tap or key press, so start the music then
document.addEventListener('pointerdown',()=>MUSIC.start(),{once:true,capture:true});
document.addEventListener('keydown',()=>MUSIC.start(),{once:true,capture:true});
document.addEventListener('visibilitychange',()=>MUSIC.apply());
syncMusic();
function syncFollow(){ $('followMenuBtn').innerHTML='Camera: <b>'+(followAI?'Follows enemies':'Stays put')+'</b>'; $('followMenuBtn').title=followAI?'During enemy turns the camera glides to actions you can see':'The camera stays where you leave it during enemy turns'; }
$('followMenuBtn').onclick=()=>{ followAI=!followAI; try{ localStorage.setItem('foothold-follow', followAI?'on':'off'); }catch(e){} syncFollow(); sfx.select(); };
syncFollow();
/* text size, saved per device. Panels scale with CSS zoom, board labels through labelScale */
const TEXT_SIZES=[{k:'n',l:'Normal',z:1},{k:'l',l:'Large',z:1.15},{k:'xl',l:'Larger',z:1.3}];
let textSize='n';
try{ const v=localStorage.getItem('foothold-text'); if(TEXT_SIZES.some(t=>t.k===v)) textSize=v; }catch(e){}
function syncText(){
  const t=TEXT_SIZES.find(x=>x.k===textSize)||TEXT_SIZES[0], b=document.body;
  b.classList.toggle('tsz',t.z>1); b.classList.toggle('tsxl',t.k==='xl'); b.style.setProperty('--tz',t.z);
  $('textMenuBtn').innerHTML='Text: <b>'+t.l+'</b>'; $('textMenuBtn').title='Tap to change the size of text in menus, cards and labels';
  LBL.tz=t.z; LBL.k=0; wake();   // labelScale resizes the board labels on the next frame
}
$('textMenuBtn').onclick=()=>{ const i=TEXT_SIZES.findIndex(x=>x.k===textSize); textSize=TEXT_SIZES[(i+1)%TEXT_SIZES.length].k; try{ localStorage.setItem('foothold-text',textSize); }catch(e){} syncText(); sfx.select(); };
syncText();
function syncGfx(){ $('gfxMenuBtn').innerHTML='Graphics: <b>'+(gfxLow?'Low':'High')+'</b>'; $('gfxMenuBtn').title=gfxLow?'Fewer trees, no shadows, waves or grass, 30 fps. Easier on the battery':'Shadows, waves and sharp rendering'; }
function setGfx(low){
  gfxLow=low; gfxProbe=null;
  try{ localStorage.setItem('foothold-gfx', gfxLow?'low':'high'); }catch(e){}
  applyGfx(); syncGfx(); buildSkyClouds();
  if(map){ buildBoard(); refresh(); } else setWeather(null);   // the scenery differs, so the board is rebuilt
}
$('gfxMenuBtn').onclick=()=>{ setGfx(!gfxLow); sfx.select(); };
syncMute(); syncGfx();

/* Keyboard shortcuts */
window.addEventListener('keydown',e=>{
  if(e.repeat) return;
  const tg=e.target; if(tg&&(tg.tagName==='INPUT'||tg.tagName==='TEXTAREA'||tg.isContentEditable)) return;
  if(curtainUp&&!$('setup').classList.contains('show')){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); $('hoGo').click(); } return; }
  const techOpen=$('techPanel').classList.contains('show');
  const manualOpen=$('overlay').classList.contains('manual');
  if(e.key==='Escape'&&manualOpen){ closeManual(); return; }
  if(manualOpen&&e.key!=='m'&&e.key!=='M') return;   // the manual is modal
  if((!$('rewardBox').hidden||$('overlay').classList.contains('show'))&&e.key!=='m'&&e.key!=='M') return;   // so are rewards and end screens
  const dipOpen=!$('dipPanel').hidden, armyOpen=!$('armyPanel').hidden;
  if(e.key==='Escape'){   // close the top panel first, then clear the selection
    const setupOpen=$('setup').classList.contains('show');
    if(setupOpen){ if(map) $('setup').classList.remove('show'); return; }
    const shut=(p,b)=>{ const a=document.activeElement; if(a&&(p.contains(a)||a.id===b)) a.blur(); };   // so Space or Enter doesn't reopen it
    if(armyOpen){ $('armyPanel').hidden=true; shut($('armyPanel'),'armyBtn'); }
    else if(dipOpen){ $('dipPanel').hidden=true; shut($('dipPanel'),'dipBtn'); }
    else if(techOpen){ $('techPanel').classList.remove('show'); shut($('techPanel'),'techBtn'); }
    else { sel=null; refresh(); }
    return;
  }
  if(e.key==='m'||e.key==='M'){ $('muteBtn').click(); return; }
  if(map&&(e.key==='v'||e.key==='V')){ toggleFit(); return; }
  if(map&&(e.key==='d'||e.key==='D')){ toggleDanger(); return; }
  if(map&&(e.key==='y'||e.key==='Y')){ if($('dipPanel').hidden) openDip(); else $('dipPanel').hidden=true; return; }
  if(map&&(e.key==='o'||e.key==='O')){ if($('armyPanel').hidden) openArmy(); else $('armyPanel').hidden=true; return; }
  if(map&&!gameOver&&(e.key==='p'||e.key==='P')){ $('powerBtn').click(); return; }
  if(map&&(e.key==='h'||e.key==='H')){ $('helpBtn').click(); return; }
  if(gameOver) return;
  if(!map || $('setup').classList.contains('show')) return; // no game running / setup open
  if(e.key==='t'||e.key==='T'){
    if(techOpen) $('techPanel').classList.remove('show');
    else $('techBtn').click();
    return;
  }
  if(e.key==='h'||e.key==='H'){ $('helpBtn').click(); return; }
  if(e.key==='v'||e.key==='V'){ toggleFit(); return; }
  if(e.key==='f'||e.key==='F'){ cycleSpeed(); return; }
  if(side!==MYSIDE) return;
  // an open panel, or a control reached with the keyboard, keeps Enter, Space and Tab for itself
  let kbd=false; try{ kbd=!!(tg&&tg!==document.body&&tg.matches(':focus-visible')&&tg.closest('button,a,select,[tabindex]')); }catch(err){}
  const busy=techOpen||dipOpen||armyOpen||kbd;
  if(busy&&(e.key===' '||e.key==='Enter'||e.key==='Tab')) return;
  if(e.key===' '||e.key==='Enter'){ e.preventDefault(); $('endTurn').click(); return; }
  if(e.key==='u'||e.key==='U'||((e.key==='z'||e.key==='Z')&&(e.ctrlKey||e.metaKey))){ e.preventDefault(); undo(); return; }
  if(e.key==='Tab'||e.key==='n'||e.key==='N'){ e.preventDefault(); nextUnit(); return; }
  if(e.key==='c'||e.key==='C'){
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const c=tileAt(x,y).city;
      if(c&&c.capital&&c.owner===MYSIDE){ panTo(x,y); return; }
    }
    return;
  }
});
function log(who,msg){
  toastFromLog(who,msg);
  const l=$('log');
  if(!l) return; // combat log removed from UI
  const e=document.createElement('span');
  e.className='e '+(who==='sys'?'sys':who===MYSIDE?'P':'');
  if(who!=='sys'&&who!==MYSIDE&&playerMeta[who]) e.style.color=meta(who).css;
  e.textContent=(who==='sys'?'':who===MYSIDE?'\u25b8 ':'\u25c2 ')+msg;
  l.prepend(e);
  while(l.children.length>60) l.removeChild(l.lastChild);
}
/* the screen stays on only while a game is on screen; the render loop and tab visibility keep this in step */
let wakeLock=null, wakeAsking=false;
const wantAwake=()=>!!map&&!gameOver&&!document.hidden&&!$('setup').classList.contains('show');
async function keepAwake(on){
  try{
    if(on&&!wakeLock&&!wakeAsking&&'wakeLock' in navigator&&document.visibilityState==='visible'){
      wakeAsking=true;
      const w=await navigator.wakeLock.request('screen'); wakeAsking=false;
      if(!wantAwake()){ w.release(); return; }   // left the game while asking
      wakeLock=w; w.addEventListener('release',()=>{ if(wakeLock===w) wakeLock=null; });
    } else if(!on&&wakeLock){ const w=wakeLock; wakeLock=null; await w.release(); }
  }catch(e){ wakeAsking=false; }
}
document.addEventListener('visibilitychange',()=>{ awakeOn=wantAwake(); keepAwake(awakeOn); wake(); });
function endGame(winner){
  if(dip.win&&dip.win.includes(MYSIDE)&&!hotOn()) winner=MYSIDE;   // a shared victory is your victory too
  keepAwake(false);
  $('handoff').hidden=true; curtainUp=false; noticesDue=false;
  const firstTime=!gameOver;
  gameOver=true;
  if(NET.host){ NET.winner=winner; hostResume(null); }
  if(!NET.on) clearSave();
  $('turnBanner').classList.remove('show');
  $('speedBtn').hidden=true;
  revealAll();
  const ov=$('overlay');
  const t=$('ovTitle');
  const b=$('ovBody');
  b.style.textAlign=''; b.style.maxWidth='';
  const btn=$('restart');
  btn.textContent='Redeploy';
  btn.onclick=()=>{ $('overlay').classList.remove('show'); rejoinInfo(null); NET.leave(); showSetup(); };
  const tally=` Turn ${turn} \u00b7 ${stats.kills} enemy units destroyed \u00b7 ${stats.losses} lost.`;
  const timeUp=(gameMode()==='score'||mx.tu)&&turnOrder.filter(s=>alive[s]).length>1;
  if(dip.win&&winner===MYSIDE&&!hotOn()){ t.textContent='Allied victory'; t.className='win';
    b.textContent='Every rival is beaten. You share the region with '+dip.win.filter(x=>x!==MYSIDE).map(x=>meta(x).name).join(' and ')+'.'+(minorAlly(MYSIDE)?' They did most of the fighting.':'')+tally; }
  else if(winner===MYSIDE){ t.textContent='Victory'; t.className='win';
    b.textContent=(timeUp?'Time is up. You finished with the highest score.'
                  :NET.on?'All rival factions eliminated. The region is yours.'
                         :'All enemy factions eliminated. The region is yours.')+tally; }
  else { t.textContent=timeUp?'Outscored':NET.on?'Operation Failed':'HQ Lost'; t.className='lose';
    b.textContent=(timeUp?'Time is up. '+meta(winner).name+' finished with the highest score.'
                  :winner&&playerMeta[winner]?meta(winner).name+' controls the region.'
                                                     :'Hostile forces overran your headquarters.')+tally; }
  if(hotOn()&&dip.win){ t.textContent='Allied victory'; t.className='win'; b.textContent=dip.win.map(x=>HOT.includes(x)?pname(x):meta(x).name).join(' and ')+' share the region. Turn '+turn+'.'; }
  else if(hotOn()){ t.textContent=pname(winner)+' wins'; t.className='win';
    b.textContent=meta(winner).name+(timeUp?' finished with the highest score.':' holds the region.')+' Turn '+turn+'.'; }
  { const d=document.createElement('div'); d.className='ovScore'; d.innerHTML=resultHtml(winner, firstTime); b.appendChild(d); }
  if(firstTime&&!hotOn()&&!xpDone){ xpDone=true; const d=document.createElement('div'); d.innerHTML=xpHtml(awardXP(winner===MYSIDE&&(minorAlly(MYSIDE)?0.3:1))); b.appendChild(d.firstChild); renderRankBtn(); }
  const camp=(gcfg||{}).campaign;
  if(camp&&!NET.on&&!hotOn()){
    if(camp.end){ b.firstChild.textContent=camp.end+tally; if(winner!==MYSIDE) t.textContent='Out of time'; }
    const line=firstTime?campaignResult(camp, winner===MYSIDE):null;
    if(line){ const d=document.createElement('div'); d.className='ovNote'; d.textContent=line; b.appendChild(d); }
    btn.textContent='Campaign map';
    btn.onclick=()=>{ $('overlay').classList.remove('show'); showSetup(); setupView('camp'); };
  }
  // online: the host can take everyone straight back to the lobby for another game
  const rm=$('ovRematch');
  rm.hidden=!(NET.on&&NET.host);
  rm.onclick=()=>NET.rematch();
  if(NET.on&&NET.client){ const d=document.createElement('div'); d.className='ovNote'; d.textContent='The host can start a rematch. Stay on this screen to be brought back to the lobby.'; b.appendChild(d); }
  if(NET.client) rejoinInfo(null);
  const alt=$('ovAlt');
  alt.hidden=false; alt.textContent='View battlefield';
  alt.onclick=()=>{
    $('overlay').classList.remove('show'); resetOverlayButton();
    $('endText').textContent=t.textContent+' \u00b7 turn '+turn;
    $('endBar').hidden=false;
  };
  ov.classList.add('show');
  refresh();
  if(NET.host) NET.flushSoon(true);
}
/* reveal the whole map at the end of a game, or once the player is out and spectating */
function revealAll(){
  if(!map) return;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++) explored[y][x]=true;
  syncFog();
}
$('endNew').onclick=()=>{ $('endBar').hidden=true; NET.leave(); showSetup(); if((gcfg||{}).campaign) setupView('camp'); };
$('restart').onclick=()=>{ $('overlay').classList.remove('show'); NET.leave(); showSetup(); };
