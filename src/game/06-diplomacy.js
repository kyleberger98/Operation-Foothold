/* Diplomacy: treaties, offers and how the computer judges them */
const dipName=s=>(hotOn()&&HOT.includes(s))?pname(s)+' ('+meta(s).name+')':meta(s).name;
function dipNote(msg, who){   // log it; toast it when it concerns the player on this screen
  log('sys', msg);
  if(who) NET.evt({t:'note', who, msg});   // guests toast it on their own screens
  if(who&&who.includes(MYSIDE)&&(!hotOn()||side===MYSIDE)) toast(msg, 'var(--amber)');
}
function setRel(a,b,st){
  const k=relKey(a,b);
  if(st==='war') delete dip.rel[k];
  else dip.rel[k]={s:st, since:turn, until:st==='peace'?turn+PEACE_TURNS:0};
  dip.offers=dip.offers.filter(o=>!((o.from===a&&o.to===b)||(o.from===b&&o.to===a))||o.kind==='tribute');
}
/* why a pair can't sign something right now ('' = allowed) */
function dipBlock(a,b,kind){
  if(!alive[a]||!alive[b]||a===b) return 'not possible';
  if(introOn()) return 'not in this game';
  if((((gcfg||{}).campaign||{}).obj||{}).k==='two'&&[a,b].includes(P)&&[a,b].includes(enemySides[0])) return 'not in this battle';
  const r=relOf(a,b);
  if(kind==='peace'){
    if(r==='ally') return 'already allies';
    if(r==='peace'&&relRec(a,b).until-turn>2) return 'peace already holds';
    return '';
  }
  if(kind==='ally'){
    if(r==='ally') return 'already allies';
    if(r!=='peace') return 'make peace first';
    if(turn-relRec(a,b).since<2) return 'peace must hold for 2 turns first';
    if(!turnOrder.some(o=>alive[o]&&o!==a&&o!==b&&!friendly(o,a)&&!friendly(o,b))) return 'an alliance needs a common rival';
    return '';
  }
  return '';
}
function strength(s){ return sidePower(s)+1; }
/* how keen the computer side `me` is on a deal with `x`. Returns a score and the main reason against. */
function aiMood(me, x, kind){
  const pm=strength(me), px=strength(x), ratio=px/pm;
  const others=turnOrder.filter(o=>alive[o]&&o!==me&&o!==x);
  const warPow=others.filter(o=>hostile(me,o)).reduce((m,o)=>Math.max(m,strength(o)),0)/pm;
  const trust=-(dip.rep[x]||0)*2.5, good=Math.min(3,dip.good[x+'>'+me]||0);
  const dd={easy:0.8,normal:0.2,hard:-0.4,brutal:-0.8,crazy:-1.2}[(gcfg||cfg).diff]||0;
  const leader=others.length>0&&scoreLeader()===x;
  const parts=[];   // [value, reason-against]
  if(kind==='peace'){
    parts.push([ratio>1.25?2.2:ratio>0.9?0.8:ratio<0.55?-2.6:-0.6, 'they think they are winning']);
    parts.push([warPow>0.8?1.4:warPow>0.4?0.6:0, '']);
    parts.push([trust, 'they don’t trust you after a broken treaty']);
    parts.push([good, '']);
    parts.push([dd, 'they are spoiling for a fight']);
    parts.push([leader?-1.2:0, 'they won’t let the leader off the hook']);
    parts.push([turn<4?-1.5:0, 'it is too early']);
    parts.push([others.length?0:-1.5, 'only one of you can rule the region']);
    const r=relRec(me,x);
    if(r&&r.s==='peace') parts.push([1, '']);   // renewing an existing peace is easy
    if(dip.warn&&dip.warn[me+'>'+x]!=null) parts.push([-3, 'they are getting ready to attack you']);
  } else if(kind==='ally'){
    const common=others.filter(o=>!friendly(o,me)&&!friendly(o,x)), cp=common.reduce((m,o)=>Math.max(m,strength(o)),0)/pm;
    parts.push([cp>1?2.2:cp>0.7?1.4:0.4, 'there is no common rival worth it']);
    parts.push([trust*1.3, 'they don’t trust you after a broken treaty']);
    parts.push([good, '']);
    parts.push([dd*0.6, 'they prefer to stand alone']);
    parts.push([leader?-2:0, 'you are too far ahead']);
    parts.push([ratio<0.35?-2.5:0, 'you are too weak to be worth it']);
    if(dip.warn&&dip.warn[me+'>'+x]!=null) parts.push([-3, 'they are getting ready to attack you']);
  }
  const score=parts.reduce((m,p)=>m+p[0],0);
  const worst=parts.filter(p=>p[1]&&p[0]<0).sort((a,b)=>a[0]-b[0])[0];
  return {score, why:worst?worst[1]:'they are not interested'};
}
const AI_NEED={peace:1, ally:2};
function aiAccepts(me, x, kind){ const m=aiMood(me,x,kind); return {ok:m.score>=AI_NEED[kind], why:m.why}; }
/* the computer pays only a much stronger side, never more than half its stars, and at war only with troops near its cities */
function aiPaysTribute(me, x, n){ const r=relOf(me,x); return strength(x)/strength(me)>=1.8&&stars[me]>=2*n&&r!=='ally'&&(r!=='war'||unitsNearCities(x,me,3)); }
function unitsNearCities(a,b,r){
  const cs=[]; for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&c.owner===b) cs.push({x,y}); }
  return units.some(u=>u.owner===a&&cs.some(c=>cheb(u,c)<=r));
}
const DEMAND_CD=6;   // turns between demands on the same side, as the computer does
const demandWait=(s,to)=>Math.max(0,DEMAND_CD-(turn-(dip.last[s+'>'+to+'$']??-99)));
function signDeal(a,b,kind){
  if(kind==='peace'){ const renew=relOf(a,b)==='peace'; setRel(a,b,'peace');
    dipNote((renew?'Peace renewed: ':'Peace: ')+dipName(a)+' and '+dipName(b)+' stop fighting for '+PEACE_TURNS+' turns.', [a,b]); }
  else { setRel(a,b,'ally'); dipNote('Alliance: '+dipName(a)+' and '+dipName(b)+' now share sight and fight side by side.', [a,b]); }
  if(a===MYSIDE||b===MYSIDE) sfx.capture();
}
/* one diplomatic action by side s. Runs on the host or in solo play, so it validates its own input. */
function dipAction(s, a){
  const to=a.to;
  if(a.op==='accept'||a.op==='decline'){
    const o=dip.offers.find(q=>q.id===a.id&&q.to===s); if(!o) return false;
    dip.offers=dip.offers.filter(q=>q!==o);
    if(!alive[o.from]) return true;
    if(a.op==='decline'){ dipNote(dipName(s)+' turned down '+dipName(o.from)+(o.kind==='tribute'?'’s demand for tribute.':'’s offer of '+(o.kind==='ally'?'an alliance.':'peace.')), [o.from,s]); return true; }
    if(o.kind==='tribute'){ const n=Math.min(o.n, stars[s]); stars[s]-=n; stars[o.from]+=n; dipNote(dipName(s)+' paid '+n+'★ tribute to '+dipName(o.from)+'.', [o.from,s]); return true; }
    if(dipBlock(o.from,s,o.kind)) return true;
    signDeal(o.from, s, o.kind); return true;
  }
  if(!turnOrder.includes(to)||to===s||!alive[to]) return false;
  if(a.op==='propose'){
    if(a.kind!=='peace'&&a.kind!=='ally') return false;
    const bl=dipBlock(s,to,a.kind); if(bl) return false;
    if(isAI(to)){
      const r=aiAccepts(to,s,a.kind); dip.last[s+'>'+to]=turn;
      if(r.ok) signDeal(s,to,a.kind);
      else dipNote(dipName(to)+' refuses '+(a.kind==='ally'?'an alliance':'peace')+': '+r.why+'.', [s,to]);
      return true;
    }
    if(dip.offers.some(o=>o.from===s&&o.to===to&&o.kind===a.kind)) return false;
    dip.offers.push({id:dip.oid++, from:s, to, kind:a.kind, turn});
    dipNote(dipName(s)+' offers '+dipName(to)+' '+(a.kind==='ally'?'an alliance.':'peace.'), [s,to]);
    return true;
  }
  if(a.op==='war'){
    const r=relRec(s,to); if(!r||r.s!=='peace') return false;
    const early=turn<r.until; setRel(s,to,'war');
    if(early) dip.rep[s]=(dip.rep[s]||0)+1;   // every faction remembers a treaty broken early
    dipNote(dipName(s)+' declares war on '+dipName(to)+(early?', breaking their peace treaty.':'.'), [s,to]);
    if(to===MYSIDE||s===MYSIDE) sfx.boom();
    return true;
  }
  if(a.op==='leave'){
    if(relOf(s,to)!=='ally') return false;
    setRel(s,to,'peace'); dipNote(dipName(s)+' leaves the alliance with '+dipName(to)+'. A '+PEACE_TURNS+'-turn peace follows.', [s,to]);
    return true;
  }
  if(a.op==='gift'){
    const n=a.n|0; if(n<1||n>50||stars[s]<n) return false;
    stars[s]-=n; stars[to]+=n; const k=s+'>'+to; dip.good[k]=(dip.good[k]||0)+n/5;
    dipNote(dipName(s)+' sent '+n+'★ to '+dipName(to)+'.', [s,to]);
    return true;
  }
  if(a.op==='demand'){
    const n=a.n|0; if(n<1||n>50||demandWait(s,to)) return false;
    if(isAI(to)){
      dip.last[s+'>'+to+'$']=turn;
      if(aiPaysTribute(to,s,n)){ stars[to]-=n; stars[s]+=n; dipNote(dipName(to)+' pays '+n+'★ tribute to '+dipName(s)+'.', [s,to]); }
      else { const k=to+'>'+s; dip.good[k]=(dip.good[k]||0)-1; dipNote(dipName(to)+' refuses to pay tribute to '+dipName(s)+'.', [s,to]); }
      return true;
    }
    if(dip.offers.some(o=>o.from===s&&o.to===to&&o.kind==='tribute')) return false;
    dip.last[s+'>'+to+'$']=turn;
    dip.offers.push({id:dip.oid++, from:s, to, kind:'tribute', n, turn});
    dipNote(dipName(s)+' demands '+n+'★ tribute from '+dipName(to)+'.', [s,to]);
    return true;
  }
  return false;
}
/* at the start of a side's turn its unanswered offers lapse, and at the start of a round treaties age */
function dipTurn(s, roundStart){
  dip.offers=dip.offers.filter(o=>o.from!==s&&alive[o.to]&&alive[o.from]);
  if(!roundStart) return;
  for(const k in dip.good) dip.good[k]*=0.85;
  for(const [k,r] of Object.entries(dip.rel)){
    if(r.s!=='peace') continue;
    const [a,b]=k.split('|');
    if(!alive[a]||!alive[b]){ delete dip.rel[k]; continue; }
    if(turn>=r.until){ delete dip.rel[k]; dipNote('Peace ended: '+dipName(a)+' and '+dipName(b)+' are at war again.', [a,b]); }
    else if(r.until-turn===2&&(!isAI(a)||!isAI(b))) dipNote('Peace between '+dipName(a)+' and '+dipName(b)+' ends in 2 turns. It can be renewed in Diplomacy.', [a,b]);
  }
}
/* two sides are in contact when either has units within 3 tiles of the other's cities or units */
function inContact(a,b){
  const ua=units.filter(u=>u.owner===a), ub=units.filter(u=>u.owner===b);
  const cities=o=>{ const r=[]; for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const c=tileAt(x,y).city; if(c&&c.owner===o) r.push({x,y}); } return r; };
  const ca=cities(a), cb=cities(b);
  return ua.some(u=>ub.some(v=>cheb(u,v)<=3)||cb.some(c=>cheb(u,c)<=3))||ub.some(v=>ca.some(c=>cheb(v,c)<=3));
}
/* a partner looks easy prey when side me has more troops near its cities than it has defending them */
function borderWeak(me, x){
  const xc=[]; for(let y=0;y<H;y++)for(let x2=0;x2<W;x2++){ const c=tileAt(x2,y).city; if(c&&c.owner===x) xc.push({x:x2,y}); }
  const near=(o,d)=>units.filter(u=>u.owner===o&&!naval(u)&&xc.some(c=>cheb(u,c)<=d)).length;
  return xc.length>0&&near(me,5)>=near(x,2)+2;
}
/* A computer side that is much stronger may turn on a weak partner it does not like: it warns first ('massing troops'),
   then declares war a turn or more later, paying the usual reputation cost if the peace had not run out.
   It also drops an ally that is running away with the game, or one that adds little once the common rival is nearly beaten. */
function aiTreachery(me){
  const D=diff(), others=turnOrder.filter(o=>alive[o]&&o!==me);
  for(const x of others){
    const r=relOf(me,x), k=me+'>'+x, w=dip.warn[k];
    if(r!=='peace'){ if(w!=null) delete dip.warn[k]; }
    if(r==='peace'){
      const rr=relRec(me,x), sx=strength(x);
      const want=turn-rr.since>=3&&aiMood(me,x,'peace').score<0.5&&
        ((strength(me)>=sx*D.bratio&&borderWeak(me,x))||(others.length>1&&scoreLeader()===x&&strength(me)>=sx*1.2&&borderWeak(me,x)));
      if(w!=null){
        if(turn>w&&want){ delete dip.warn[k]; dip.last[k]=turn; dipAction(me,{op:'war',to:x}); return true; }
        if(!want&&turn-w>=3){ delete dip.warn[k]; dipNote(dipName(me)+' pulls its troops back from the border with '+dipName(x)+'.', [x]); }
        continue;
      }
      if(want&&Math.random()<D.betray){ dip.warn[k]=turn; dipNote(dipName(me)+' is massing troops on the border with '+dipName(x)+'.', [x]); return true; }
    }
    if(r==='ally'&&turn-relRec(me,x).since>=4){
      const rivals=others.filter(o=>o!==x&&hostile(me,o)&&hostile(x,o)), rc=rivals.reduce((m,o)=>m+cityCount(o),0);
      const leads=others.length>1&&scoreLeader()===x&&scoreOf(x)>scoreOf(me)*1.5;
      const idle=strength(x)<strength(me)*0.4&&rc<=2;
      if((leads||idle)&&aiMood(me,x,'ally').score<AI_NEED.ally&&Math.random()<D.betray){ dip.last[k]=turn; dipAction(me,{op:'leave',to:x}); return true; }
    }
  }
  return false;
}
/* the computer's own diplomacy. It makes at most one move a turn and contacts the same side at most once every 4 turns.
   It only reaches out for peace with a side it is actually fighting. */
function aiDiplomacy(me){
  if(turn<3||introOn()) return;
  if(!dip.warn) dip.warn={};
  if(aiTreachery(me)) return;
  const others=turnOrder.filter(o=>alive[o]&&o!==me).sort(()=>Math.random()-0.5);
  const ready=x=>turn-(dip.last[me+'>'+x]??-99)>=4;
  const propose=(x,kind)=>{
    dip.last[me+'>'+x]=turn;
    if(isAI(x)){ if(aiAccepts(x,me,kind).ok) signDeal(me,x,kind); return; }
    if(dip.offers.some(o=>o.from===me&&o.to===x&&o.kind===kind)) return;
    dip.offers.push({id:dip.oid++, from:me, to:x, kind, turn});
    dipNote(dipName(me)+' offers '+dipName(x)+' '+(kind==='ally'?'an alliance':'peace')+'. Answer in Diplomacy.', [x]);
  };
  for(const x of others){
    if(!ready(x)||dip.warn[me+'>'+x]!=null) continue;
    const r=relOf(me,x);
    if(r==='war'&&!dipBlock(me,x,'peace')&&aiMood(me,x,'peace').score>=1.6&&inContact(me,x)){ propose(x,'peace'); return; }
    if(r==='peace'){
      const rr=relRec(me,x);
      if(rr.until-turn<=2&&aiMood(me,x,'peace').score>=1){ propose(x,'peace'); return; }
      if(!dipBlock(me,x,'ally')&&aiMood(me,x,'ally').score>=2.2){ propose(x,'ally'); return; }
      if(turn>8&&strength(me)>strength(x)*2&&turn-(dip.last[me+'>'+x+'$']??-99)>=6){
        dip.last[me+'>'+x+'$']=turn; dip.last[me+'>'+x]=turn;
        const n=Math.max(3,Math.min(8,Math.round((stars[x]||0)/3)));
        if(isAI(x)){ if(aiPaysTribute(x,me,n)){ stars[x]-=n; stars[me]+=n; dipNote(dipName(x)+' pays '+n+'★ tribute to '+dipName(me)+'.', [x,me]); } }
        else if(!dip.offers.some(o=>o.from===me&&o.to===x&&o.kind==='tribute')){
          dip.offers.push({id:dip.oid++, from:me, to:x, kind:'tribute', n, turn});
          dipNote(dipName(me)+' demands '+n+'★ tribute. Answer in Diplomacy.', [x]);
        }
        return;
      }
    }
  }
}

