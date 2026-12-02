/* keep the fairest of a few candidate maps, so villages and resources split evenly between the HQs */
let tutNear=false;   // the guided game, first or replayed, starts in a corner near the camera
function genMap(){
  let best=null, bs=1e9;
  for(let i=0;i<(mapType().mirror&&enemySides.length<2?1:12)&&bs>1;i++){   // a 1v1 mirror is fair already
    const caps=genMap1(), sc=mapGap(caps);
    if(sc<bs){ bs=sc; best={caps,map}; }
  }
  map=best.map;
  return best.caps;
}
/* walking distance on land from one tile to every other */
function landDist(src){
  const d=Array.from({length:H},()=>Array(W).fill(1e9)), q=[src];
  d[src.y][src.x]=0;
  for(let i=0;i<q.length;i++){ const p=q[i];
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){ const x=p.x+dx, y=p.y+dy;
      if(!inb(x,y)||d[y][x]<1e9) continue;
      const t=tileAt(x,y).terrain; if(t==='water'||t==='mountain') continue;
      d[y][x]=d[p.y][p.x]+1; q.push({x,y}); } }
  return d;
}
/* how unevenly villages and resources sit between the HQs: each counts for the HQ strictly nearest on foot */
function mapGap(caps){
  const hs=Object.values(caps), ds=hs.map(landDist), vil=hs.map(()=>0), res=hs.map(()=>0), RV={CROP:2,ORE:4,OIL:6};
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const t=tileAt(x,y), v=t.city&&!t.city.capital;
    if(!v&&!t.resource) continue;
    const d=ds.map(g=>{ let m=g[y][x];
      if(t.terrain==='water') for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) if(inb(x+dx,y+dy)) m=Math.min(m,g[y+dy][x+dx]+1);
      return m; });
    const lo=Math.min(...d);
    if(lo>=1e9||d.filter(n=>n===lo).length>1) continue;
    if(v) vil[d.indexOf(lo)]++; else res[d.indexOf(lo)]+=RV[t.resource]||0;
  }
  const gap=a=>Math.max(...a)-Math.min(...a);
  return gap(vil)*8+gap(res);
}
/* a meandering line of mountains or water from edge to edge, kept clear of the corners. Tiles join side to side
   so units can't slip through diagonally, and a few gaps leave passes or fords. vert: runs top to bottom */
function mapWall(vert,terr,gaps){
  const L=vert?H:W, A=vert?W:H, lo=A>=11?4:3, hi=A-1-lo, mid=Math.floor(L/2);
  let c=Math.max(lo,Math.min(hi,Math.floor((A-1)/2)+rnd(3)-1));
  const line=[];
  for(let i=0;i<L;i++){
    const row=[c];
    if(i&&Math.random()<0.45){ const n=Math.max(lo,Math.min(hi,c+(rnd(2)?1:-1))); if(n!==c){ row.push(n); c=n; } }
    line.push(row);
  }
  // one gap on each side of the middle (where another wall may cross), then any extra at random
  const opts=[];
  for(let i=1;i<L-1;i++) if(Math.abs(i-mid)>=2) opts.push(i);
  const pick=[opts.filter(i=>i<mid), opts.filter(i=>i>mid)].map(a=>a[rnd(a.length)]);
  for(let k=0;k<20&&pick.length<gaps;k++){ const i=opts[rnd(opts.length)]; if(pick.every(j=>Math.abs(i-j)>=2)) pick.push(i); }
  line.forEach((row,i)=>row.forEach(k=>{ const t=vert?tileAt(k,i):tileAt(i,k); t.terrain=pick.includes(i)?'plains':terr; }));
}
function genMap1(){
  map=[];
  for(let y=0;y<H;y++){
    const row=[];
    for(let x=0;x<W;x++){
      const r=Math.random(), mt=mapType();
      let t='plains';
      if(r<mt.water) t='water'; else if(r<mt.water+mt.mount) t='mountain'; else if(r<mt.water+mt.mount+mt.forest) t='forest';
      row.push({terrain:t, city:null, resource:null});
    }
    map.push(row);
  }
  if(mapType().lakes){   // a few blob lakes, kept away from the corners
    const n=Math.max(2,Math.round(W*H/45));
    for(let i=0;i<n;i++){
      const cx=2+rnd(W-4), cy=2+rnd(H-4), r=1+rnd(2);
      for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++) if(inb(x,y)&&Math.hypot(x-cx,y-cy)<=r+0.3&&Math.random()<0.85) map[y][x].terrain='water';
    }
  }
  if(mapType().sea){   // a broad sea in the middle with a ragged shore; the land ring around it links the corners
    const cx=(W-1)/2, cy=(H-1)/2, R=Math.min(W,H)*0.3;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const d=Math.hypot(x-cx,y-cy), edge=R+(Math.random()-0.5)*1.6;
      if(d<edge) map[y][x].terrain='water';
    }
  }
  if(mapType().ridges){ mapWall(true,'mountain',2+rnd(2)); mapWall(false,'mountain',2+rnd(2)); }   // two ranges cross in the middle
  if(mapType().river) mapWall(!!rnd(2),'water',2+rnd(2));
  if(mapType().groves){   // one smoothing pass gathers the forest into groves and clearings
    const f=map.map(r=>r.map(t=>t.terrain==='forest'));
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const t=map[y][x]; if(t.terrain!=='forest'&&t.terrain!=='plains') continue;
      let n=0; for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) if(inb(x+dx,y+dy)&&f[y+dy][x+dx]) n++;
      if(n>=5) t.terrain='forest'; else if(n<=2) t.terrain='plains';
    }
  }
  // seats get a random corner; the first rival sits opposite you, the others take the other diagonal
  const C=[{x:1,y:H-2},{x:W-2,y:1},{x:1,y:1},{x:W-2,y:H-2}];
  const r0=(!NET.on&&(!tutDone()||tutNear))?(rnd(2)?3:0):rnd(4), rest=r0<2?[2,3]:[0,1];   // the first game starts near the camera
  if(mapType().mirror?rest[0]===3||rest[0]===0:rnd(2)) rest.reverse();   // a mirrored map keeps its top half, so a third seat goes there
  const corners=[C[r0],C[[1,0,3,2][r0]],...rest.map(i=>C[i])];
  const caps={[P]:corners[0]};
  enemySides.forEach((s,i)=>caps[s]=corners[i+1]);
  for(const s in caps){
    const c=caps[s];
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
      if(inb(c.x+dx,c.y+dy)) tileAt(c.x+dx,c.y+dy).terrain='plains';
    tileAt(c.x,c.y).city={owner:s, capital:true, level:1, pop:0};
  }
  const capList=Object.values(caps);
  const villageTarget=Math.max(4, Math.round(W*H/20));
  let placed=0;
  // every HQ gets a starter village two tiles away, diagonally inward. On the small map the diagonals would
  // crowd the middle, so the villages go along alternating edges instead.
  const starters=[];
  Object.values(caps).forEach((c,i)=>{
    const sx=c.x<W/2?1:-1, sy=c.y<H/2?1:-1;
    const v=W>=11?{x:c.x+2*sx,y:c.y+2*sy}:(i<2?{x:c.x+2*sx,y:c.y}:{x:c.x,y:c.y+2*sy});
    tileAt(v.x,v.y).terrain='plains';
    tileAt(v.x,v.y).city={owner:null, capital:false, level:1, pop:0};
    starters.push(v); placed++;
  });
  // As in Polytopia, every city keeps 2 clear tiles from every other,
  // so no two cities ever contest the same 3x3 territory. Greedy placement over a
  // shuffled candidate list packs far better than random darts.
  const cand=[];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const t=tileAt(x,y);
    if(t.city||t.terrain==='water'||t.terrain==='mountain') continue;
    if(capList.some(c=>cheb({x,y},c)<3)) continue;
    cand.push({x,y});
  }
  for(let i=cand.length-1;i>0;i--){const j=rnd(i+1);[cand[i],cand[j]]=[cand[j],cand[i]];}
  const laid=[...capList, ...starters];
  for(const p of cand){
    if(placed>=villageTarget) break;
    if(laid.some(c=>cheb(p,c)<3)) continue;
    tileAt(p.x,p.y).city={owner:null, capital:false, level:1, pop:0};
    tileAt(p.x,p.y).terrain='plains';
    laid.push(p); placed++;
  }
  // tight-map fallback: only if we fell well short, top up at spacing 2
  if(placed<Math.max(3, Math.ceil(villageTarget*0.6))){
    for(const p of cand){
      if(placed>=villageTarget) break;
      if(tileAt(p.x,p.y).city) continue;
      if(laid.some(c=>cheb(p,c)<2)) continue;
      tileAt(p.x,p.y).city={owner:null, capital:false, level:1, pop:0};
      tileAt(p.x,p.y).terrain='plains';
      laid.push(p); placed++;
    }
  }
  linkHQs(caps);
  // Resources: 2 in every city's territory, plus a few scattered
  const cityList=[];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++) if(tileAt(x,y).city) cityList.push({x,y});
  for(const c of cityList){
    const spots=[];
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(!dx&&!dy) continue;
      const nx=c.x+dx, ny=c.y+dy;
      if(!inb(nx,ny)) continue;
      const t=tileAt(nx,ny);
      if(t.city||t.resource||t.terrain==='mountain') continue;
      spots.push({x:nx,y:ny,water:t.terrain==='water'});
    }
    // shuffle
    for(let i=spots.length-1;i>0;i--){const j=rnd(i+1);[spots[i],spots[j]]=[spots[j],spots[i]];}
    let n=0;
    for(const s of spots){
      if(n>=2) break;
      const t=tileAt(s.x,s.y);
      if(s.water){ if(Math.random()<0.55){ t.resource='OIL'; n++; } continue; }
      const r=Math.random();
      t.resource = r<0.55?'CROP' : r<0.85?'ORE' : 'OIL';
      n++;
    }
  }
  let extra=0, g2=0;
  const extraTarget=mod('barren')?0:Math.max(3, Math.round(W*H/30));
  while(extra<extraTarget && g2++<400){
    const x=rnd(W), y=rnd(H), t=tileAt(x,y);
    if(t.city||t.resource||t.terrain==='mountain'||t.terrain==='water') continue;
    t.resource=Math.random()<0.6?'CROP':'ORE'; extra++;
  }
  // supply drops, like Polytopia's ruins, reward whoever reaches them first
  const dropTarget=mod('barren')?0:Math.max(2, Math.round(W*H/36));
  let drops=0, g3=0;
  while(drops<dropTarget && g3++<600){
    const x=rnd(W), y=rnd(H), t=tileAt(x,y);
    if(t.city||t.resource||t.ruin||t.terrain==='mountain'||t.terrain==='water') continue;
    if(cityList.some(c=>cheb({x,y},c)<2)) continue;
    t.ruin=true; drops++;
  }
  if(mapType().mirror){ mirrorMap(caps); linkHQs(caps); }
  if(mod('fortress')) map.flat().forEach(t=>{ if(t.city) t.city.walls=true; });
  return caps;
}
/* every HQ must be reachable on foot from every other, so carve a plains path through water and mountains where needed */
function linkHQs(caps){
  const list=Object.values(caps), home=list[0];
  const walk=(x,y)=>{ const t=tileAt(x,y).terrain; return t!=='water'&&t!=='mountain'; };
  for(const c of list.slice(1)){
    const seen=new Set([key(home.x,home.y)]), q=[home];
    while(q.length){ const p=q.shift(); for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){ const x=p.x+dx,y=p.y+dy; if(inb(x,y)&&!seen.has(key(x,y))&&walk(x,y)){ seen.add(key(x,y)); q.push({x,y}); } } }
    if(seen.has(key(c.x,c.y))) continue;
    let x=c.x, y=c.y;
    while(!seen.has(key(x,y))){ x+=Math.sign(home.x-x); y+=Math.sign(home.y-y); const t=tileAt(x,y); if(!walk(x,y)){ t.terrain='plains'; t.resource=null; } }
  }
}
/* on mirrored maps the second half of the board is the first half turned 180 degrees, so both corners get the same land */
function mirrorMap(caps){
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const mx=W-1-x, my=H-1-y;
    if(y*W+x<=my*W+mx) continue;   // keep the first half
    const src=tileAt(mx,my);
    map[y][x]={terrain:src.terrain, resource:src.resource||null, ruin:!!src.ruin, city:src.city?{...src.city, owner:null, capital:false}:null};
  }
  for(const s in caps){ const c=caps[s]; tileAt(c.x,c.y).city={owner:s, capital:true, level:1, pop:0}; }
  // the seam in the middle can put two villages side by side, so drop one of each pair and its mirror
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const c=tileAt(x,y).city; if(!c||c.capital) continue;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      const nx=x+dx, ny=y+dy; if((!dx&&!dy)||!inb(nx,ny)) continue;
      const o=tileAt(nx,ny).city;
      if(o&&!o.capital&&tileAt(x,y).city){ tileAt(nx,ny).city=null; const m=tileAt(W-1-nx,H-1-ny); if(m.city&&!m.city.capital&&!(W-1-nx===x&&H-1-ny===y)) m.city=null; }
    }
  }
}

function spawn(owner,type,x,y){
  const t=UNIT_TYPES[type], hp=t.hp+(meta(owner).faction.hpBonus||0)+(type==='INF'&&hasTech(owner,'MARKS')?2:0);
  units.push({id:uid++, owner, type, x, y, hp, maxHp:hp, moved:false, attacked:false});
}

function income(s){
  let inc=0;
  map.flat().forEach(t=>{ if(t.city&&t.city.owner===s) inc+=cityIncome(t.city); });
  return inc+buildingIncome(s);
}
