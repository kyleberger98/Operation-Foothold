const NET={
  on:false, host:false, client:false, inGame:false,
  peer:null, hconn:null, mySlot:null,
  humans:{},              // host: side -> {name, conn|null, tok, bot}; bot: the AI plays the seat until its player rejoins
  slots:null, size:11, opts:{map:'classic', mods:[]},    // lobby
  timer:0, turnEnds:0,    // optional per-turn limit in seconds; turnEnds is a local clock deadline
  code:'', myName:'', setup:null,
  evts:[], winner:null, humansList:[],
  _syncTimer:null, _lastSide:null, _yourTurnT:null, _retry:0, _takeT:null, _idTry:0,
  tok:null, fs:null, GRACE:75, ranks:{}, _emoT:{},   // ranks: side -> {rk, em}, each player's commander rank and flag emblem

  isRemoteHuman(s){ return this.host && s!==P && this.isHuman(s); },
  isHuman(s){ return this.client?this.humansList.includes(s):!!(this.humans[s]&&!this.humans[s].bot); },   // guests only get the list of human seats
  evt(e){ if(this.host&&this.inGame){ this.evts.push(e); if(this.evts.length>240) this.evts.shift(); } },

  leave(){
    if(!this.on&&!this.peer) return;
    try{ if(this.peer) this.peer.destroy(); }catch(e){}
    this.peer=null; this.hconn=null; this.mySlot=null;
    this.humans={}; this.slots=null; this.setup=null;
    this.on=false; this.host=false; this.client=false; this.inGame=false;
    this.timer=0; this.turnEnds=0;
    this.evts.length=0; this.winner=null; this.humansList=[]; this._retry=0; this._lastSide=null; this.rejoining=false;
    this.tok=null; this.fs=null; this._fsDue=null; this._ask=null; this.ranks={}; this._emoT={};
    $('emoteBtn').hidden=true; $('emoteBar').hidden=true;
    clearTimeout(this._syncTimer); this._syncTimer=null;
    clearTimeout(this._takeT); this._takeT=null;
    clearTimeout(this._yourTurnT); this._yourTurnT=null;
    MYSIDE=P;
    netBar(null); mpMsg('');
    const lb=$('mpLobby'); if(lb){ lb.style.display='none'; $('mpEntry').style.display=''; }
  },

  // Hosting
  startHost(){
    if(!window.Peer){ mpMsg('P2P engine missing. Re-download the game file.'); return; }
    this.leave();
    this.myName=mpGetName();
    this.host=true; this.on=true; this._idTry=0;
    hostResume(null);
    this.slots=[
      {s:P,   kind:'host', name:this.myName, fac:cfg.faction, rk:rankOf(loadProg().xp).n, em:cosmetics().emblem},
      {s:'A1',kind:'open', name:null, fac:null},
      {s:'A2',kind:'off',  name:null, fac:null},
      {s:'A3',kind:'off',  name:null, fac:null},
    ];
    this.openPeer();
  },
  openPeer(code){
    this.code=code||makeCode();
    mpMsg('Opening channel\u2026');
    let peer;
    try{ peer=new Peer('ofh-'+this.code.toLowerCase()); }
    catch(e){ this.leave(); mpMsg('Could not start P2P: '+e.message); return; }
    this.peer=peer;
    peer.on('open', ()=>{ if(!this.host) return;
      if(this.inGame){ mpMsg('Operation underway \u00b7 room '+this.code); toast('Room '+this.code+' is open again. Players can rejoin.','var(--amber)'); return; }
      mpShowLobby(); this.renderLobby(); sfx.select(); });
    peer.on('disconnected', ()=>{ try{ if(this.peer===peer&&!peer.destroyed) peer.reconnect(); }catch(e){} });
    peer.on('error', err=>{
      if(!this.host) return;
      if(err&&err.type==='unavailable-id'&&code&&this.inGame&&this._idTry<12){   // a resumed room: the server may still hold the old id for a while
        this._idTry++; try{peer.destroy();}catch(e){} mpMsg('Reopening room '+code+'\u2026'); setTimeout(()=>{ if(this.host&&this.inGame&&this.peer===peer) this.openPeer(code); }, 5000); return; }
      if(err&&err.type==='unavailable-id'&&!code&&this._idTry<3){ this._idTry++; try{peer.destroy();}catch(e){} this.openPeer(); return; }
      const em='Connection failed ('+(err&&err.type||'network')+'). Check your internet connection and try again.';
      if(!this.inGame) this.leave();
      mpMsg(em);
    });
    peer.on('connection', conn=>{
      conn.on('data', m=>{ try{ this.hostData(conn,m); }catch(e){ console.error('net',e); } });
      conn.on('close', ()=>this.hostDrop(conn));
      conn.on('error', ()=>this.hostDrop(conn));
    });
  },
  hostData(conn,m){
    if(!m||typeof m!=='object') return;
    if(m.t==='hello'){
      if(conn._side) return;   // one seat per connection
      if(m.v!==1){ try{conn.send({t:'deny',m:'Version mismatch. Both players need the same game file.'});}catch(e){} setTimeout(()=>{try{conn.close();}catch(e){}},400); return; }
      let nm=String(m.name||'ALLY').slice(0,14).toUpperCase()||'ALLY';
      const deny=t=>{ try{conn.send({t:'deny',m:t});}catch(e){} setTimeout(()=>{try{conn.close();}catch(e){}},400); };
      if(this.inGame){
        // the seat key from the start message proves who it is; a guest who reloaded can return before the old connection times out
        let slot=null;
        if(m.tok) for(const s in this.humans){ if(this.humans[s].tok===m.tok){ slot=s; break; } }
        if(slot){ this.seat(conn,slot); return; }
        const s=Object.keys(this.humans).find(k=>this.humans[k].name===nm);
        if(!s) return deny('Operation already underway.');
        const h=this.humans[s];
        if(h.conn&&h.conn.open) return deny('That seat is in use. Use Rejoin on the device that played it.');
        // no key (new device or cleared storage): the host decides
        try{ conn.send({t:'wait', m:'Waiting for the host to let you back in\u2026'}); }catch(e){}
        this._ask=conn;
        netBar(nm+' wants to rejoin from a new device.', 'Let in', ()=>{ if(this._ask===conn&&conn.open&&!(h.conn&&h.conn.open)) this.seat(conn,s); this._ask=null; netBar(null); },
          'Refuse', ()=>{ if(this._ask===conn) deny('The host did not let you in.'); this._ask=null; netBar(null); });
        return;
      }
      let sl=this.slots.find(x=>x.kind==='open');
      if(!sl) return deny('Lobby is full. Ask the host to open a slot.');
      const used=this.slots.map(x=>x.name).filter(Boolean);
      const base=nm.slice(0,12);
      for(let k=2;used.includes(nm);k++) nm=base+'-'+k;   // callsigns stay unique
      sl.kind='human'; sl.name=nm; sl.rk=Math.max(1,Math.min(RANKS.length,m.rk|0)); sl.em=EMBLEMS[m.em]?m.em:'none';
      this.humans[sl.s]={name:nm, conn};
      conn._side=sl.s;
      sfx.select();
      this.renderLobby(); this.lobbySync();
      return;
    }
    const s=conn._side;
    if(!s) return;
    if(m.t==='pick'&&!this.inGame){
      if(FACTIONS[m.f]&&!this.slots.some(x=>x.fac===m.f)){
        const sl=this.slots.find(x=>x.s===s);
        if(sl){ sl.fac=m.f; this.renderLobby(); }
      }
      this.lobbySync();
      return;
    }
    if(m.t==='emote'&&this.inGame){ this.emote(s, m.k); return; }
    if(m.t==='act'&&this.inGame){
      if(gameOver) return;
      if(side!==s||!this.isHuman(s)){ try{ conn.send({t:'st', d:this.stateFor(s,this.state()), e:[]}); }catch(e){} return; }
      doAction(s, m.a);
      this.flushSoon(m.a&&m.a.t==='endturn');
    }
  },
  hostDrop(conn){
    if(this._ask===conn){ this._ask=null; netBar(null); }
    const s=conn._side;
    if(!s||!this.host) return;
    if(!this.inGame){
      const sl=this.slots&&this.slots.find(x=>x.s===s);
      if(sl&&sl.kind==='human'){ sl.kind='open'; sl.name=null; sl.fac=null; }
      delete this.humans[s];
      this.renderLobby(); this.lobbySync();
      return;
    }
    const h=this.humans[s];
    if(!h||h.conn!==conn) return;
    h.conn=null;
    log('sys',h.name+' lost connection.');
    if(h.bot) return;
    if(side===s&&alive[s]&&!gameOver) this.holdSeat(s);
    else netBar(h.name+' disconnected. They can rejoin with the room code.');
  },
  /* a returning player gets their seat, fog memory included */
  seat(conn,slot){
    const h=this.humans[slot], old=h.conn;
    if(old&&old!==conn){ old._side=null; try{ old.close(); }catch(e){} }
    h.conn=conn; conn._side=slot;
    if(h.bot&&side!==slot) delete h.bot;   // mid-turn, the AI finishes the turn first (see turnStart)
    if(side===slot){ clearTimeout(this._takeT); this._takeT=null; this._held=null; }
    netBar(null);
    log('sys', h.name+' reconnected.');
    const d=this.stateFor(slot,this.state()); d.explored=markSeen(slot);
    try{ conn.send({t:'start', you:slot, tok:h.tok, d, e:[]}); }catch(e){}
    this.flushSoon(false);
  },
  /* the player whose turn it is has dropped: hold the seat for a while, then the AI stands in */
  holdSeat(s){
    const h=this.humans[s]; if(!h||h.conn||h.bot) return;
    clearTimeout(this._takeT);
    const g0=gen, take=()=>{ if(gen===g0&&this.humans[s]&&!this.humans[s].conn&&side===s) this.aiTakeover(s); };
    const ms=this.turnEnds?Math.max(0,Math.min(this.GRACE*1000, this.turnEnds-Date.now()-1500)):this.GRACE*1000;   // the AI steps in before a short turn timer runs out
    this._takeT=setTimeout(take, ms); this._held=s;
    netBar(h.name+' disconnected. Their seat is held for '+Math.round(ms/1000)+' s.', 'AI plays', take,
      'Wait', ()=>{ clearTimeout(this._takeT); this._takeT=null; netBar('Waiting for '+h.name+' to rejoin.', 'AI plays', take); });
  },
  turnStart(s){
    for(const k in this.humans){ const h=this.humans[k];
      if(h.bot&&h.conn&&h.conn.open){ delete h.bot; log('sys', h.name+' takes back command.'); }
      markSeen(k); }
    this.turnEnds=(this.timer&&(s===P||this.isHuman(s))&&alive[s])?Date.now()+this.timer*1000:0;
    clearTimeout(this._takeT); this._takeT=null;
    if(this._held){ this._held=null; if(!this._ask) netBar(null); }   // last turn's held-seat bar
    const h=this.humans[s];
    if(h&&!h.conn&&!h.bot&&alive[s]) this.holdSeat(s);
    if(h&&h.conn&&!h.bot) this._fsDue=s;   // the guest keeps a full save in case the host vanishes
  },
  /* back to the lobby with the same players, factions and settings */
  rematch(){
    if(!this.host||!this.on||!gameOver) return;
    const rk=s=>this.ranks[s]||{};
    const slots=[{s:P, kind:'host', name:this.myName, fac:meta(P).faction.key, rk:rankOf(loadProg().xp).n, em:cosmetics().emblem}];
    for(const s of ['A1','A2','A3']){
      if(!enemySides.includes(s)){ slots.push({s, kind:'off', name:null, fac:null}); continue; }
      const h=this.humans[s], fac=meta(s).faction.key;
      if(h&&h.conn&&h.conn.open) slots.push({s, kind:'human', name:h.name, fac, rk:rk(s).rk, em:rk(s).em});
      else { if(h) delete this.humans[s]; slots.push({s, kind:'ai', name:null, fac}); }   // dropped players' seats go to the AI; the host can reopen them
    }
    this.slots=slots; this.inGame=false; this.winner=null; this.evts.length=0;
    clearTimeout(this._takeT); this._takeT=null; this.turnEnds=0; netBar(null);
    $('overlay').classList.remove('show'); resetOverlayButton(); $('endBar').hidden=true;
    showSetup(); mpShowLobby(); this.renderLobby(); this.lobbySync();
    sfx.select();
  },
  aiTakeover(s){
    if(!this.host||!this.humans[s]||this.humans[s].bot) return;
    const nm=this.humans[s].name;
    this.humans[s].bot=true;
    clearTimeout(this._takeT); this._takeT=null;
    if(side===s) this.turnEnds=0;
    if(!this._ask) netBar(null);
    log('sys', nm+"'s forces follow AI command until they rejoin.");
    this.flushSoon(true);
    if(side===s&&!gameOver&&alive[s]){ const g0=gen; setTimeout(()=>{ if(gen===g0&&!gameOver) aiTurn(s); }, 400); }
  },
  lobbySync(){
    if(!this.host||this.inGame||!this.slots) return;
    const slots=this.slots.map(x=>({s:x.s,kind:x.kind,name:x.name,fac:x.fac,rk:x.rk,em:x.em}));
    for(const s in this.humans){
      const c=this.humans[s].conn;
      if(c&&c.open){ try{ c.send({t:'lobby', slots, size:this.size, timer:this.timer, opts:this.opts, you:s}); }catch(e){} }
    }
  },
  launch(){
    if(!this.host||this.inGame||!this.slots) return;
    if(map&&!gameOver){ if(!confirm('Launch the online operation? Your current campaign will be abandoned.')) return; }
    const live=this.slots.slice(1).filter(x=>x.kind==='human'&&this.humans[x.s]&&this.humans[x.s].conn);
    if(!live.length){ mpMsg('No allies connected yet. Share the room code first.'); sfx.denied(); return; }
    // demote humans who dropped before launch, gather opponents in slot order
    const opp=this.slots.slice(1).filter(x=>{
      if(x.kind==='human'&&(!this.humans[x.s]||!this.humans[x.s].conn)){ x.kind='ai'; x.name=null; }
      return x.kind==='human'||x.kind==='ai';
    });
    // hand out any unpicked factions
    const taken=new Set(this.slots.map(x=>x.fac).filter(Boolean));
    const pool=Object.keys(FACTIONS).filter(f=>!taken.has(f));
    for(const sl of [this.slots[0],...opp]) if(!sl.fac) sl.fac=pool.shift();
    cfg.size=this.size; cfg.enemies=opp.length; cfg.faction=this.slots[0].fac; cfg.map=this.opts.map; cfg.mods=[...this.opts.mods];
    this.setup={
      host:{fac:this.slots[0].fac, name:this.slots[0].name, rk:this.slots[0].rk, em:this.slots[0].em},
      opp:opp.map(x=>({fac:x.fac, name:x.name, human:x.kind==='human', rk:x.rk, em:x.em})),
      conns:opp.map(x=>x.kind==='human'?this.humans[x.s].conn:null),
    };
    this.humans={};
    sfx.capture();
    $('setup').classList.remove('show');
    $('mpLobby').style.display='none';
    mpMsg('Operation underway \u00b7 room '+this.code);
    newGame();   // applySetup + sendStart run inside
  },
  applySetup(){
    const st=this.setup; if(!st) return;
    playerMeta[P]=mkMeta(FACTIONS[st.host.fac]);
    playerMeta[P].name=st.host.name||'HOST';
    this.ranks={[P]:{rk:st.host.rk||1, em:st.host.em||'none'}};
    st.opp.forEach((o,i)=>{
      const s='A'+(i+1);
      playerMeta[s]=mkMeta(FACTIONS[o.fac]);
      if(o.human){
        playerMeta[s].name=o.name;
        this.humans[s]={name:o.name, conn:st.conns[i], tok:netTok()};
        this.ranks[s]={rk:o.rk||1, em:o.em||'none'};
        if(st.conns[i]) st.conns[i]._side=s;
      }
    });
    this.inGame=true;
  },
  sendStart(){
    if(!this.host||!this.setup) return;
    this.setup=null;
    const d=this.state();
    for(const s in this.humans){
      const c=this.humans[s].conn;
      if(c&&c.open){ try{ c.send({t:'start', you:s, tok:this.humans[s].tok, d:this.stateFor(s,d), e:[]}); }catch(e){} }
    }
  },
  state(){
    return {
      v:1, cfg:{...cfg}, W,
      sides:Object.fromEntries(turnOrder.map(s=>[s,meta(s).faction.key])),
      names:Object.fromEntries(turnOrder.map(s=>[s,meta(s).name])),
      humans:Object.keys(this.humans).filter(k=>!this.humans[k].bot),
      enemySides:[...enemySides],
      alive:{...alive}, stars:{...stars},
      tech:Object.fromEntries(turnOrder.map(s=>[s,[...tech[s]]])),
      turn, uid, side, over:gameOver, winner:this.winner, stats:{...stats},
      rk:this.ranks, tm:this.timer, te:this.turnEnds?Math.max(0,this.turnEnds-Date.now()):0, tc:{...turnCities}, rv:mapReveals, tl:tally, pw, dip, mx,
      units:units.map(u=>({...u})),
      explored:null,
      map:map.map(row=>row.map(t=>({t:t.terrain, c:packCity(t.city), r:t.resource||0, ru:t.ruin?(t.ad?2:1):0, b:t.b||0})))
    };
  },
  flushSoon(now){
    if(!this.host||!this.inGame) return;
    if(now){ clearTimeout(this._syncTimer); this._syncTimer=null; this.flush(); return; }
    if(this._syncTimer) return;
    this._syncTimer=setTimeout(()=>{ this._syncTimer=null; this.flush(); }, 120);
  },
  flush(){
    if(!this.host||!this.inGame) return;
    const d=this.state(), e=this.evts.splice(0), ms=JSON.stringify(d.map), fs=this._fsDue;
    this._fsDue=null;
    let sent=false;
    for(const s in this.humans){
      const c=this.humans[s].conn;
      if(!c||!c.open) continue;
      const v=this.stateFor(s,d), sig=JSON.stringify({...v, te:0, map:0});
      if(!e.length&&sig===c._sig&&ms===c._ms&&s!==fs) continue;   // nothing new for this player
      c._sig=sig; sent=true;
      const m={...v}; if(ms===c._ms) delete m.map; else c._ms=ms;   // the map goes out only when it changed
      try{ c.send(s===fs?{t:'st', d:m, e, fs:this.saveFor(s)}:{t:'st', d:m, e}); }catch(err){}
    }
    if(sent&&!isAI(side)) this.hostSave();
  },
  // a complete save from this seat's point of view, for a guest to export if the host never comes back
  saveFor(s){ const d=JSON.parse(serializeGame()); d.me=s; d.hs=s; d.explored=seenBy[s]||null; return JSON.stringify(d); },
  /* the host keeps the game on this device so a reload or crash can reopen the room */
  hostSave(){
    if(!this.host||!this.inGame||gameOver||!map) return;
    const hu={}; for(const k in this.humans){ const h=this.humans[k]; hu[k]={name:h.name, tok:h.tok, bot:h.bot?1:0}; }
    hostResume({code:this.code, name:this.myName, size:this.size, timer:this.timer, opts:this.opts, humans:hu, ranks:this.ranks, seen:seenBy, save:serializeGame()});
  },
  resumeHost(){
    const r=hostResume();
    if(!r) return syncRejoin();
    if(!window.Peer){ mpMsg('P2P engine missing. Re-download the game file.'); return; }
    let d=null; try{ d=stripRemoved(JSON.parse(r.save)); }catch(e){}
    if(!saveValid(d)){ hostResume(null); syncRejoin(); loadFail('Save file could not be loaded.'); return; }
    this.leave();
    this.host=true; this.on=true; this._idTry=0;
    this.myName=r.name||'HOST'; this.size=r.size||11; this.timer=r.timer||0; this.opts=r.opts||{map:'classic', mods:[]};
    this.opts.mods=Array.isArray(this.opts.mods)?this.opts.mods.filter(k=>MODS[k]):[];
    this.humans={};
    for(const k in r.humans||{}){ const h=r.humans[k]; this.humans[k]={name:h.name, tok:h.tok, conn:null}; if(h.bot) this.humans[k].bot=true; }
    this.ranks=r.ranks||{};
    this.inGame=true; MYSIDE=P;
    d.side=d.hs; d.over=false;
    if(!restoreGame(d,true)){ this.leave(); return; }
    if(d.stats) stats={...d.stats};
    seenBy=r.seen||{};
    sfx.capture();
    this.openPeer(r.code);
    // carry on with the turn that was under way
    const s=side;
    this.turnEnds=(this.timer&&(s===P||this.isHuman(s)))?Date.now()+this.timer*1000:0;
    if(this.humans[s]&&!this.humans[s].bot) this.holdSeat(s);
    else if(isAI(s)){ const g0=gen; setTimeout(()=>{ if(gen===g0&&!gameOver&&side===s) aiTurn(s); }, 800); }
    this.hostSave();
  },
  // each player's copy of the state omits enemy units they have never seen; spectators get the full state
  stateFor(s,d){
    if(!alive[s]||gameOver) return d;
    const seen=sightOf(s);
    return {...d, units:d.units.filter(u=>u.owner===s||(seen[u.y]&&seen[u.y][u.x]))};
  },

  // Joining
  join(){
    if(!window.Peer){ mpMsg('P2P engine missing. Re-download the game file.'); return; }
    const code=($('mpCode').value||'').trim().toUpperCase();
    if(code.length<4){ mpMsg('Enter the 5-letter room code from your host.'); sfx.denied(); return; }
    this.leave();
    this.myName=mpGetName();
    this.code=code;
    const r=rejoinInfo(); if(r&&r.code===code&&r.name===this.myName) this.tok=r.tok||null;   // same device: keep the seat key
    this.client=true; this.on=true;
    mpMsg('Contacting host\u2026');
    this.newClientPeer();
  },
  newClientPeer(){
    let peer;
    try{ peer=new Peer(); }
    catch(e){ this.leave(); mpMsg('Could not start P2P: '+e.message); return; }
    this.peer=peer;
    peer.on('open', ()=>{ if(this.client) this.dial(); });
    peer.on('disconnected', ()=>{ try{ if(this.peer===peer&&!peer.destroyed) peer.reconnect(); }catch(e){} });
    peer.on('error', err=>{
      if(!this.client) return;
      const ty=err&&err.type;
      if(ty==='peer-unavailable'){
        if(this.inGame){ this.clientDrop(); return; }
        const c=this.code; this.leave(); mpMsg('No operation found with code '+c+'.'); return;
      }
      if(!this.inGame){ this.leave(); mpMsg('Connection failed ('+(ty||'network')+').'); }
    });
  },
  dial(){
    if(!this.client||!this.peer||this.peer.destroyed) return;
    let conn;
    try{ conn=this.peer.connect('ofh-'+this.code.toLowerCase(), {reliable:true}); }
    catch(e){ this.clientDrop(); return; }
    this.hconn=conn;
    conn.on('open', ()=>{
      try{ conn.send({t:'hello', name:this.myName, v:1, rejoin:this.inGame||this.rejoining, tok:this.tok, rk:rankOf(loadProg().xp).n, em:cosmetics().emblem}); }catch(e){}
      if(this.inGame) netBar('Reconnecting\u2026');
    });
    conn.on('data', m=>{ try{ this.clientData(m); }catch(e){ console.error('net',e); } });
    conn.on('close', ()=>{ if(this.hconn===conn) this.clientDrop(); });
    conn.on('error', ()=>{ if(this.hconn===conn) this.clientDrop(); });
  },
  clientData(m){
    if(!m||typeof m!=='object') return;
    this._retry=0;
    if(m.t==='deny'){ const dm=m.m||'The host declined the connection.'; this.leave(); mpMsg(dm); return; }
    if(m.t==='lobby'){
      if(this.inGame){   // the host called a rematch: back to the lobby
        this.inGame=false; this.fs=null; netBar(null);
        $('overlay').classList.remove('show'); resetOverlayButton(); $('endBar').hidden=true; $('handoff').hidden=true;
        showSetup();
      }
      if(m.you&&Array.isArray(m.slots)){ const me=m.slots.find(x=>x.s===m.you); if(me&&me.name) this.myName=me.name; }   // the host may have renamed a duplicate callsign
      this.slots=m.slots; this.size=m.size; this.timer=m.timer||0; this.opts={map:MAP_TYPES[m.opts&&m.opts.map]?m.opts.map:'classic', mods:Array.isArray(m.opts&&m.opts.mods)?m.opts.mods.filter(k=>MODS[k]):[]};
      if(m.you) this.mySlot=m.you;
      mpShowLobby(); this.renderLobby();
      return;
    }
    if(m.t==='wait'){ if(this.inGame) netBar(m.m); else mpMsg(m.m); return; }
    if(m.t==='start'){
      MYSIDE=m.you;
      this.inGame=true;
      if(m.tok) this.tok=m.tok;
      rejoinInfo({code:this.code, name:this.myName, tok:this.tok});
      netBar(null);
      $('mpLobby').style.display='none';
      mpMsg('Operation underway \u00b7 room '+this.code);
      this._lastSide=null;
      netRestore(m.d);
      return;
    }
    if(m.t==='st'&&this.inGame){ if(typeof m.fs==='string') this.fs=m.fs; applyNetState(m.d, m.e||[]); return; }
  },
  clientDrop(){
    if(!this.client) return;
    this.hconn=null;
    if(!this.inGame){ this.leave(); mpMsg('Lost connection to the host.'); return; }
    if(gameOver) return;
    if(this._retry<40){   // quick tries first, then every 8 s for about 5 minutes while a host reopens the room
      this._retry++;
      netBar('Lost connection to the host. Reconnecting\u2026');
      setTimeout(()=>{
        if(!this.client||!this.inGame||this.hconn) return;
        if(this.peer&&!this.peer.destroyed) this.dial();
        else this.newClientPeer();
      }, this._retry<=6?2500:8000);
    } else {
      netBar('Host unreachable. Check your connection, or export the save from the menu.', 'Try again', ()=>{ this._retry=0; netBar(null); this.clientDrop(); });
    }
  },
  sendAction(a){
    if(this.hconn&&this.hconn.open){ try{ this.hconn.send({t:'act', a}); }catch(e){} }
  },

  // Turn timer, shown to everyone and enforced by the host
  timerTick(){
    this._lastTick=Date.now();
    const box=$('hudTimerBox'), on=this.on&&this.inGame&&!gameOver&&this.turnEnds>0;
    if(box.hidden===on) box.hidden=!on;
    if(!on) return;
    const left=Math.max(0,this.turnEnds-Date.now()), sec=Math.ceil(left/1000);
    const el=$('hudTimer'), txt=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
    if(el.textContent!==txt) el.textContent=txt;
    el.classList.toggle('low', sec<=15);
    if(this.host&&left<=0&&(side===P||this.isHuman(side))&&alive[side]){
      const h=this.humans[side];
      if(h&&!h.conn&&this._takeT){ this.aiTakeover(side); return; }   // held seat: the AI plays the turn instead
      this.turnEnds=0;
      log('sys', meta(side).name+' ran out of time.');
      doAction(side,{t:'endturn'});
    }
  },

  /* quick messages: a fixed set of phrases, relayed by the host to everyone, at most one per player every 3 s */
  emote(s,k){
    if(!this.host||!this.inGame||!emoteOk(k)||!turnOrder.includes(s)) return;
    if(Date.now()-(this._emoT[s]||0)<3000) return;
    this._emoT[s]=Date.now();
    this.showEmote(s,k); this.evt({t:'emote', s, k}); this.flushSoon(false);
  },
  showEmote(s,k){ if(emoteOk(k)&&meta(s)) note({icon:'chat', title:meta(s).name, text:EMOTES[k], color:meta(s).css}); },
  // Shared UI
  uiTick(){
    const eb=$('emoteBtn'), on=this.on&&this.inGame&&!!map;
    if(eb.hidden===on){ eb.hidden=!on; if(!on) $('emoteBar').hidden=true; }
    if(!this.on) return;
    if(this.host&&this.inGame) this.flushSoon(false);
    this.turnBanner();
  },
  turnBanner(){
    if(!this.inGame||!map||gameOver) return;
    const b=$('turnBanner');
    if(this.client){
      if(side!==MYSIDE||!this.isHuman(MYSIDE)){
        clearTimeout(this._yourTurnT); this._yourTurnT=null;
        b.textContent=side===MYSIDE?'AI FINISHES YOUR TURN':meta(side).name.toUpperCase()+' TURN'+(isAI(side)?' \u00b7 AI':'');
        b.style.borderColor=meta(side).css; b.style.color=meta(side).css;
        b.classList.add('show');
      } else {
        if(this._lastSide!==null&&this._lastSide!==MYSIDE){
          b.textContent='YOUR TURN';
          b.style.borderColor=meta(MYSIDE).css; b.style.color=meta(MYSIDE).css;
          b.classList.add('show');
          sfx.select();
          TURN_ALERT.turn();
          clearTimeout(this._yourTurnT);
          this._yourTurnT=setTimeout(()=>{ this._yourTurnT=null; if(side===MYSIDE&&!gameOver) b.classList.remove('show'); },1600);
        } else if(!this._yourTurnT) b.classList.remove('show');
      }
    } else {
      if(this.isRemoteHuman(side)){
        b.textContent=meta(side).name.toUpperCase()+' TURN';
        b.style.borderColor=meta(side).css; b.style.color=meta(side).css;
        b.classList.add('show');
      } else if(side===MYSIDE){
        b.classList.remove('show');
        if(this._lastSide!==null&&this._lastSide!==MYSIDE&&Object.keys(this.humans||{}).some(h=>h!==MYSIDE&&this.isHuman(h))) TURN_ALERT.turn();   // the host's turn comes round again
      }
    }
    this._lastSide=side;
  },
  renderLobby(){
    if(!this.slots) return;
    mpMsg(this.host?(CAN_LINK?'Send the invite link or share the code. Allies pick Online, then Join.':'Share the code. Allies pick Online, then Join.'):'Connected. Pick a faction and stand by.');
    const box=$('mpSlots'); box.innerHTML='';
    this.slots.forEach((sl,i)=>{
      const d=document.createElement('div');
      d.className='mpslot'+(sl.kind==='open'?' open':sl.kind==='off'?' off':'');
      const fac=sl.fac?FACTIONS[sl.fac]:null;
      const nm=sl.kind==='host'?(sl.name||'HOST')+' \u2605 HOST'
             :sl.kind==='human'?sl.name
             :sl.kind==='ai'?'AI COMMANDER'
             :sl.kind==='open'?'OPEN: waiting for ally\u2026':'closed';
      const who=sl.kind==='host'||sl.kind==='human';
      d.innerHTML=(who?'<img class="flg" alt="" src="'+flagImg(fac?fac.color:NEUTRAL_FLAG, sl.em)+'">':'<span class="dot" style="background:'+(fac?fac.css:'var(--line)')+'"></span>')+
                  '<span class="nm">'+esc(nm)+(who&&sl.rk?rankBadge(sl.rk,true):'')+'</span>'+
                  '<span class="fk">'+(fac?fac.name:'')+'</span>'+
                  (this.host&&i>0&&sl.kind!=='human'?'<span class="tog">\u21bb</span>':'');
      if(this.host&&i>0&&sl.kind!=='human'){
        d.style.cursor='pointer';
        d.title='Tap to cycle through open, AI and closed';
        d.onclick=()=>{
          sl.kind=sl.kind==='open'?'ai':sl.kind==='ai'?'off':'open';
          if(sl.kind==='off') sl.fac=null;
          sfx.select(); NET.renderLobby(); NET.lobbySync();
        };
      }
      box.appendChild(d);
    });
    const grid=$('mpFactionGrid'); grid.innerHTML='';
    const mine=this.host?this.slots[0]:this.slots.find(x=>x.s===this.mySlot);
    const taken=new Set(this.slots.filter(x=>x!==mine).map(x=>x.fac).filter(Boolean));
    for(const k of Object.keys(FACTIONS)){
      const f=FACTIONS[k];
      const card=document.createElement('button');
      card.className='fcard'+(mine&&mine.fac===k?' sel':'')+(taken.has(k)?' taken':'');
      card.style.borderLeftColor=f.css;
      card.innerHTML='<div class="fn" style="color:'+f.css+'">'+f.name+'</div>'+factionInfoHtml(k);
      card.onclick=()=>{
        if(taken.has(k)) return;
        sfx.select();
        if(NET.host){ NET.slots[0].fac=k; cfg.faction=k; NET.renderLobby(); NET.lobbySync(); }
        else if(NET.hconn&&NET.hconn.open){ try{ NET.hconn.send({t:'pick', f:k}); }catch(e){} }
      };
      grid.appendChild(card);
    }
    if(this.host) document.querySelectorAll('#mpSizeRow .opt').forEach(o=>o.classList.toggle('sel', +o.dataset.size===this.size));
    if(this.host) document.querySelectorAll('#mpTimerRow .opt').forEach(o=>o.classList.toggle('sel', +o.dataset.timer===this.timer));
    else $('mpWait').textContent='Waiting for the host to launch\u2026 \u00b7 turn timer '+(this.timer?(this.timer/60)+' min':'off')+
      ' \u00b7 '+(MAP_TYPES[this.opts.map]||MAP_TYPES.classic).name+' map'+(this.opts.mods.length?' \u00b7 '+this.opts.mods.map(k=>MODS[k].name).join(', '):'');
    if(this.host) renderMapOpts('mpMapRow','mpModRow',this.opts,done=>{ if(!NET.host||NET.inGame) return false; if(done){ NET.lobbySync(); } });
  },
};

/* Host relays effects, logs and kills to guests */
(function(){
  const _pop=fx.popup.bind(fx), _fl=fx.flash.bind(fx), _bm=fx.boom.bind(fx);
  fx.popup=(x,y,t,c)=>{ NET.evt({t:'fx',k:'popup',a:[x,y,t,c]}); _pop(x,y,t,c); };
  fx.flash=(x,y,c)=>{ NET.evt({t:'fx',k:'flash',a:[x,y,c]}); _fl(x,y,c); };
  fx.boom=(x,y)=>{ NET.evt({t:'fx',k:'boom',a:[x,y]}); _bm(x,y); };
  const _st=fx.strike.bind(fx), _sh=fx.shock.bind(fx);
  fx.strike=(...a)=>{ NET.evt({t:'fx',k:'strike',a}); _st(...a); };
  fx.shock=(...a)=>{ NET.evt({t:'fx',k:'shock',a}); _sh(...a); };
  const _log=log;
  log=function(w,m){ NET.evt({t:'log',w,m}); _log(w,m); };
})();

/* Guests restore fully on start, then apply each broadcast incrementally */
function netRestore(d){
  NET.humansList=d.humans||[]; NET.ranks=d.rk||{};
  NET.timer=d.tm||0; NET.turnEnds=Number.isFinite(d.te)&&d.te>0?Date.now()+d.te:0;
  if(restoreGame(d, true)){
    if(!alive[MYSIDE]&&!gameOver) showDefeat();
    if(gameOver) endGame(d.winner);
  }
}
function applyNetState(d, evts){
  stripRemoved(d);
  if(!map||d.W!==W){ if(!d.map) return; netRestore(d); if(evts&&evts.length) replayEvts(evts); return; }
  const pa=pendingAtk, pk=pa&&JSON.stringify([byId(pa.uid),pa.tid!=null?byId(pa.tid):0]);
  let terr=false;
  if(d.map) for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const t=map[y][x], o=d.map[y][x];
    if(o.t!==t.terrain){ t.terrain=o.t; terr=true; }
    if((o.r||null)!==t.resource){ t.resource=o.r||null; if(!t.resource) removeResourceDecor(x,y); }
    if((o.b||null)!==(t.b||null)){ t.b=o.b||null; if(t.b) addBuildingDecor(x,y); else terr=true; }
    if(!!o.ru!==!!t.ruin){ t.ruin=!!o.ru; if(t.ruin) addDropDecor(x,y); else removeDropDecor(x,y); }
    t.ad=o.ru===2?1:0;
    t.city=unpackCity(o.c);
  }
  const wasAlive=alive[MYSIDE];
  units=d.units.map(u=>({...u}));
  alive={...d.alive}; stars={...d.stars}; uid=d.uid; turn=d.turn;
  tech={}; for(const s of turnOrder) tech[s]=new Set(d.tech[s]||[]);
  const wasMine=side===MYSIDE;
  side=d.side;
  // a touch attack armed with the first tap survives an update that left both units alone
  pendingAtk=pa&&side===MYSIDE&&byId(pa.uid)&&JSON.stringify([byId(pa.uid),pa.tid!=null?byId(pa.tid):0])===pk?pa:null;
  NET.humansList=d.humans||[]; NET.ranks=d.rk||{};
  NET.timer=d.tm||0; NET.turnEnds=Number.isFinite(d.te)&&d.te>0?Date.now()+d.te:0;
  turnCities=d.tc||{}; tally=d.tl||{}; pw=Object.assign(pw0(), d.pw||{}); dip=Object.assign(dip0(), d.dip||{}); mx=Object.assign(mx0(), d.mx||{});
  for(const r of d.rv||[]) if(r.s===MYSIDE) revealAround(r.x,r.y,r.r);
  if(terr) buildBoard();
  if(sel){
    if(sel.kind==='unit'){ if(!byId(sel.id)) sel=null; }
    else if(sel.kind==='city'){ if(!tileAt(sel.x,sel.y).city) sel=null; }
    else if(sel.kind==='res'&&!tileAt(sel.x,sel.y).resource) sel=null;
  }
  refresh();
  if(evts&&evts.length) replayEvts(evts);
  if(!wasMine&&side===MYSIDE&&alive[MYSIDE]&&!d.over){ endGuard=performance.now()+700; myTurnNotices(); }   // a guest's turn begins
  if(wasAlive&&alive[MYSIDE]===false&&!d.over) showDefeat();
  if(d.over&&!gameOver) endGame(d.winner);
}
function replayEvts(list){
  for(const e of list){
    try{
      if(e.t==='log'){ log(e.w, e.m); }
      else if(e.t==='emote') NET.showEmote(e.s, e.k);
      else if(e.t==='note'){ if(Array.isArray(e.who)&&e.who.includes(MYSIDE)) toast(String(e.msg), 'var(--amber)'); }
      else if(e.t==='kill'){ if(e.b===MYSIDE) stats.kills++; if(e.o===MYSIDE) stats.losses++; }
      else if(e.t==='fx'){
        const a=e.a||[];
        if(e.k==='popup') fx.popup(a[0],a[1],a[2],a[3]);
        else if(e.k==='flash') fx.flash(a[0],a[1],a[2]);   // the strike event plays the gun sound
        else if(e.k==='boom'){ fx.boom(a[0],a[1]); if(visXY(a[0],a[1])) sfx.boom(); }
        else if(e.k==='strike'){ fx.strike(...a); if(a[7]&&(visXY(a[0],a[1])||visXY(a[2],a[3]))) sfx.gun(a[7]); }
        else if(e.k==='shock') fx.shock(...a);
      }
    }catch(err){}
  }
}
function showDefeat(){
  $('handoff').hidden=true; curtainUp=false; noticesDue=false;
  revealAll();
  if(!NET.on) clearSave();
  refresh();
  $('ovTitle').textContent='HQ Lost'; $('ovTitle').className='lose';
  $('ovBody').style.textAlign=''; $('ovBody').style.maxWidth='';
  $('ovBody').textContent='Your headquarters has fallen. The fog is lifted so you can watch the rest of the battle.';
  if(!hotOn()&&!NET.client&&!xpDone){ xpDone=true; const d=document.createElement('div'); d.innerHTML=xpHtml(awardXP(false)); $('ovBody').appendChild(d.firstChild); renderRankBtn(); }   // a loss, paid now (online guests are paid at the end, so a rejoin can't pay twice)
  const btn=$('restart');
  btn.textContent='Watch the battle';
  btn.onclick=()=>{ $('overlay').classList.remove('show'); resetOverlayButton(); };
  const alt=$('ovAlt');
  alt.hidden=NET.on; alt.textContent='New game';
  alt.onclick=()=>{ gen++; gameOver=true; keepAwake(false); $('overlay').classList.remove('show'); resetOverlayButton(); showSetup(); };   // stop the computers playing on behind the menu
  $('overlay').classList.add('show');
  sfx.boom();
}

const EMOTES=['Good luck','Nice move','Thanks','Oops','Watch out','Good game'];
const emoteOk=k=>Number.isInteger(k)&&k>=0&&k<EMOTES.length;
$('emoteBtn').onclick=()=>{
  const bar=$('emoteBar');
  if(!bar.hidden){ bar.hidden=true; return; }
  bar.innerHTML='';
  EMOTES.forEach((t,k)=>{ const b=document.createElement('button'); b.textContent=t;
    b.onclick=()=>{ bar.hidden=true; sfx.select();
      if(NET.host) NET.emote(P,k); else if(NET.hconn&&NET.hconn.open){ try{ NET.hconn.send({t:'emote', k}); }catch(e){} }
      $('emoteBtn').disabled=true; setTimeout(()=>{ $('emoteBtn').disabled=false; },3000); };
    bar.appendChild(b); });
  bar.hidden=false;
};
document.addEventListener('pointerdown',e=>{ const bar=$('emoteBar'); if(!bar.hidden&&!bar.contains(e.target)&&!$('emoteBtn').contains(e.target)) bar.hidden=true; },true);
/* a small flag in the faction colour with the player's emblem */
const flagCache={};
function flagImg(col, em){
  const k=col+'|'+em; if(flagCache[k]) return flagCache[k];
  const c=document.createElement('canvas'); c.width=66; c.height=39;
  drawFlag(c.getContext('2d'), col, EMBLEMS[em]?em:'none', 66, 39);
  return flagCache[k]=c.toDataURL();
}
/* Status line, lobby toggles, connection bar */
function mpMsg(m){ const el=$('mpStatus'); if(el) el.textContent=m||''; }
/* An invite link (<game url>#join=CODE) opens the Online screen with the code filled in */
const CAN_LINK=/^https?:$/.test(location.protocol);   // a file:// path is no use to a friend
function inviteUrl(){ return location.origin+location.pathname+'#join='+NET.code; }
$('mpCopyBtn').onclick=()=>{
  const url=inviteUrl();
  const done=()=>{ mpMsg('Invite link copied. Paste it to a friend.'); sfx.select(); };
  const fallback=()=>{
    const t=document.createElement('textarea'); t.value=url; t.setAttribute('readonly','');
    t.style.cssText='position:fixed;left:-9999px'; document.body.appendChild(t); t.select();
    let ok=false; try{ ok=document.execCommand('copy'); }catch(e){}
    t.remove();
    if(ok) done(); else mpMsg('Copy this link: '+url);
  };
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done,fallback);
  else fallback();
};
$('mpShareBtn').onclick=()=>{
  navigator.share({title:'Gridline Command', text:'Join my Gridline Command game: room '+NET.code, url:inviteUrl()}).catch(()=>{});
};
function openInviteFromUrl(){
  const m=/^#join=([A-Za-z0-9]{4,6})$/.exec(location.hash);
  if(!m) return;
  history.replaceState(null,'',location.pathname+location.search);   // a reload shouldn't re-open the invite
  const code=m[1].toUpperCase();
  showSetup(); setupView('mp');
  $('mpCode').value=code;
  $('mpJoinBtn').classList.add('invited');
  mpMsg('Invite to room '+code+'. Pick a callsign, then tap Join.');
  if(!$('mpName').value) $('mpName').focus();
}
function mpShowLobby(){
  $('mpJoinBtn').classList.remove('invited');
  $('mpInvite').style.display=NET.host&&CAN_LINK?'':'none';
  $('mpShareBtn').style.display=navigator.share?'':'none';
  $('mpInviteUrl').textContent='room '+NET.code;   // the full address is long; the code says enough
  $('mpEntry').style.display='none';
  $('mpLobby').style.display='';
  $('mpHostOpts').style.display=NET.host?'':'none';
  $('mpWait').style.display=NET.host?'none':'';
  $('mpCodeVal').textContent=NET.code||'-----';
}
function mpGetName(){
  let n=($('mpName').value||'').trim().toUpperCase().slice(0,14).replace(/[^A-Z0-9 _-]/g,'');
  if(!n){ n='CMDR-'+CODE_ALPHA[rnd(CODE_ALPHA.length)]+CODE_ALPHA[rnd(CODE_ALPHA.length)]; }
  $('mpName').value=n;
  if(CAN_STORE){ try{ localStorage.setItem('foothold-callsign', n); }catch(e){} }
  return n;
}
function netBar(msg, btnLabel, btnFn, btn2Label, btn2Fn){
  const b=$('netBar');
  if(!b) return;
  if(!msg){ b.style.display='none'; b.innerHTML=''; return; }
  b.innerHTML='';
  const sp=document.createElement('span'); sp.textContent=msg; b.appendChild(sp);
  for(const [l,f] of [[btnLabel,btnFn],[btn2Label,btn2Fn]]){
    if(!l) continue;
    const bt=document.createElement('button'); bt.textContent=l;
    bt.onclick=()=>{ if(f) f(); };
    b.appendChild(bt);
  }
  b.style.display='flex';
}
function mpTab(mp){ setupView(mp?'mp':'solo'); }
/* a guest who reloads the page (or whose phone closed the app) can jump back into the same online game */
function rejoinInfo(v){
  try{
    if(v===undefined){ const r=JSON.parse(localStorage.getItem('foothold-rejoin')||'null'); return r&&Date.now()-r.t<6*3600e3?r:null; }
    if(v) localStorage.setItem('foothold-rejoin', JSON.stringify({...v, t:Date.now()})); else localStorage.removeItem('foothold-rejoin');
  }catch(e){ return null; }
}
/* the host's online game, kept so a reload or crash can reopen the same room */
const HOST_KEY='foothold-host-resume';
function hostResume(v){
  if(!CAN_STORE) return null;
  try{
    if(v===undefined){ const r=JSON.parse(localStorage.getItem(HOST_KEY)||'null'); return r&&r.code&&r.save&&Date.now()-r.t<6*3600e3?r:null; }
    if(v) localStorage.setItem(HOST_KEY, JSON.stringify({...v, t:Date.now()})); else localStorage.removeItem(HOST_KEY);
  }catch(e){ return null; }
}
const netTok=()=>{ try{ return [...crypto.getRandomValues(new Uint8Array(12))].map(b=>b.toString(16).padStart(2,'0')).join(''); }catch(e){ return Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2); } };
function syncRejoin(){
  const b=$('rejoinBtn'); if(!b) return;
  const r=!NET.on&&rejoinInfo();
  b.style.display=r?'':'none';
  if(r) $('rejoinInfo').textContent='room '+r.code+' \u00b7 as '+r.name;
  const h=!NET.on&&hostResume(), hb=$('hostResumeBtn');
  hb.style.display=h?'':'none';
  if(h){ let t=''; try{ t='turn '+JSON.parse(h.save).turn; }catch(e){}
    hb.firstChild.textContent='Resume room '+h.code;
    $('hostResumeInfo').textContent=[t, Object.values(h.humans||{}).map(x=>x.name).join(', ')].filter(Boolean).join(' \u00b7 '); }
}
$('rejoinBtn').onclick=()=>{
  const r=rejoinInfo(); if(!r) return syncRejoin();
  $('mpCode').value=r.code; $('mpName').value=r.name;
  setupView('mp'); NET.join(); NET.rejoining=true; NET.tok=r.tok||null;
};
$('hostResumeBtn').onclick=()=>{ if(confirmAbandon($('hostResumeBtn'))) NET.resumeHost(); };
$('mpHostBtn').onclick=()=>NET.startHost();
$('mpJoinBtn').onclick=()=>NET.join();
$('mpCode').addEventListener('keydown',e=>{ if(e.key==='Enter') NET.join(); });
$('mpLeaveBtn').onclick=()=>{ sfx.select(); rejoinInfo(null); NET.leave(); };
$('mpStartBtn').onclick=()=>NET.launch();
document.querySelectorAll('#mpSizeRow .opt').forEach(b=>{
  b.onclick=()=>{ if(!NET.host||NET.inGame) return; NET.size=+b.dataset.size; sfx.select(); NET.renderLobby(); NET.lobbySync(); };
});
document.querySelectorAll('#mpTimerRow .opt').forEach(b=>{
  b.onclick=()=>{ if(!NET.host||NET.inGame) return; NET.timer=+b.dataset.timer; sfx.select(); NET.renderLobby(); NET.lobbySync(); };
});
if(CAN_STORE){ try{ const n=localStorage.getItem('foothold-callsign'); if(n) $('mpName').value=n; }catch(e){} }

