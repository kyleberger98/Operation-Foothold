/* Turn alerts: in an online game, a phone or desktop notification says it is your turn while the game is in the
   background (another app or tab is in front, or the screen has gone dark with the game still running).
   The game is a static site with no push server, so nothing can arrive once the browser has closed or frozen it.
   Off until the player turns it on, from Settings or the online lobby; the browser then asks for permission. */
const TURN_ALERT={
  KEY:'foothold-turn-alerts', TAG:'gc-turn', last:null,
  wanted(){ try{ return localStorage.getItem(this.KEY)==='on'; }catch(e){ return false; } },
  // the browser can show notifications here: a secure page with the Notification API (on iPhone, only once installed)
  supported(){ return window.isSecureContext&&'Notification' in window; },
  iosBrowser(){ return /iP(hone|ad|od)/.test(navigator.userAgent)&&!(navigator.standalone||matchMedia('(display-mode: standalone)').matches); },
  state(){
    if(!this.supported()) return this.iosBrowser()?'install':'none';
    if(Notification.permission==='denied') return 'blocked';
    return this.wanted()&&Notification.permission==='granted'?'on':'off';
  },
  label(){ return {on:'On', off:'Off', blocked:'Blocked', install:'Home Screen only', none:'Not available'}[this.state()]; },
  why(){
    return {on:'You get a notification when it is your turn in an online game and the game is in the background',
      off:'Tap to get a notification when it is your turn in an online game',
      blocked:'Notifications are blocked for this site. Allow them in your browser settings, then tap here',
      install:'On iPhone and iPad, add the game to your Home Screen first, then turn this on from the installed app',
      none:'This browser cannot show notifications for this page'}[this.state()];
  },
  async toggle(){
    const st=this.state();
    if(st==='on'){ try{ localStorage.setItem(this.KEY,'off'); }catch(e){} return 'off'; }
    if(st==='install'||st==='none'||st==='blocked'){ toast(this.why(), 'var(--amber)'); return st; }
    let p=Notification.permission;
    if(p==='default'){ try{ p=await Notification.requestPermission(); }catch(e){ p='denied'; } }
    if(p==='granted'){ try{ localStorage.setItem(this.KEY,'on'); }catch(e){} toast('Turn alerts are on. You will get a notification when it is your turn.', 'var(--amber)'); }
    return this.state();
  },
  away(){ return document.hidden||!document.hasFocus(); },
  // a new turn of yours has begun in an online game
  turn(){
    if(this.state()!=='on'||!this.away()) return false;
    const room=NET.code?'Room '+NET.code+' · ':'';
    this.show('Your turn', room+'turn '+turn+(NET.timer?' · '+NET.timer+'s on the clock':''));
    return true;
  },
  show(title, body){
    const opt={body, tag:this.TAG, renotify:true, icon:'icons/icon-192.png', badge:'icons/favicon-64.png', vibrate:[120,60,120], data:{url:location.href.split('#')[0]}};
    const plain=()=>{ try{ const n=new Notification(title,opt); n.onclick=()=>{ window.focus(); n.close(); }; this.last=n; }catch(e){} };
    const sw=navigator.serviceWorker;
    if(!sw||!sw.getRegistration){ plain(); return; }
    sw.getRegistration().then(r=>r?r.showNotification(title,opt):plain()).catch(plain);   // phones need the service worker to notify
  },
  clear(){
    try{ if(this.last) this.last.close(); }catch(e){} this.last=null;
    const sw=navigator.serviceWorker;
    if(sw&&sw.getRegistration) sw.getRegistration().then(r=>r&&r.getNotifications({tag:this.TAG})).then(ns=>(ns||[]).forEach(n=>n.close())).catch(()=>{});
  },
};
function syncAlerts(){
  const s=TURN_ALERT.label(), why=TURN_ALERT.why();
  const b=$('alertMenuBtn'); if(b){ b.innerHTML='Turn alerts: <b>'+s+'</b>'; b.title=why; }
  const l=$('mpAlertBtn'); if(l){ l.hidden=TURN_ALERT.state()==='none'; l.firstChild.textContent=TURN_ALERT.state()==='on'?'Turn alerts on':'Alert me on my turn'; l.classList.toggle('sel', TURN_ALERT.state()==='on'); }
}
$('alertMenuBtn').onclick=$('mpAlertBtn').onclick=async()=>{ sfx.select(); await TURN_ALERT.toggle(); syncAlerts(); };
// coming back to the game clears a turn alert that is still showing
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) TURN_ALERT.clear(); });
addEventListener('focus',()=>TURN_ALERT.clear());
syncAlerts();
