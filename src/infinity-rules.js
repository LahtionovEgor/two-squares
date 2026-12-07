'use strict';
const InfinityRules=(()=>{
 const CHUNK=384,REGION=1536,SIDE=20,RADIUS=50,BOOST=1.6,DURATION=3,COST=10,RESTORE=600,MAX_BOOST=9;
 const names=['Белое','Чёрное тревожное','Круги','Векторы','Решётка','Отражение','Гравитация','Пульсация','Разлом'];
 const colors=[[234,227,213],[28,25,24],[219,215,203],[229,224,210],[195,192,181],[232,229,220],[43,39,39],[222,215,199],[184,180,171]];
 const mod=(a,b)=>((a%b)+b)%b,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,smooth=t=>t*t*(3-2*t);
 function seed(x,y,k=0){let a=(Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(k,1446648773))|0;a=Math.imul(a^(a>>>13),1274126177);return (a^(a>>>16))>>>0;}
 function rng(n){return()=>{n=(n+0x6D2B79F5)|0;let t=Math.imul(n^(n>>>15),1|n);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296;};}
 function region(x,y){const a=Math.floor(x/REGION),b=Math.floor(y/REGION),c=[];for(let j=b-1;j<=b+1;j++)for(let i=a-1;i<=a+1;i++){const r=rng(seed(i,j,21)),px=(i+.5+(r()-.5)*.54)*REGION,py=(j+.5+(r()-.5)*.54)*REGION;c.push({i,j,z:i===0&&j===0?0:mod(i+3*j+seed(i,j,3)%5,9),d:Math.hypot(x-px,y-py)});}return c.sort((a,b)=>a.d-b.d);}
 const area=(x,y)=>region(x,y)[0].z;
 function background(x,y){const c=region(x,y),n=c[0],w=c.map(q=>1-smooth(clamp((q.d-n.d)/220,0,1))),sum=w.reduce((a,b)=>a+b,0);return colors[n.z].map((_,i)=>Math.round(c.reduce((a,q,j)=>a+colors[q.z][i]*w[j],0)/sum));}
 const key=(x,y)=>x+','+y;
 function chunk(cx,cy){
  const r=rng(seed(cx,cy,17)),ox=cx*CHUNK,oy=cy*CHUNK,z=area(ox+192,oy+192),objects=[],dots=[],template=Math.floor(r()*16),a=template*Math.PI/8,phase=r()*6.28;
  const portal=[1,5,6,8].includes(z)&&mod(cx,4)===2&&mod(cy,4)===2?{x:ox+192,y:oy+192,mode:[1,8].includes(z)?'speed':'proun'}:null;
  const free=(x,y,rad=0)=>!portal||Math.hypot(x-portal.x,y-portal.y)>110+rad;
  const safeStart=(x,y)=>Math.hypot(x-768,y-768)>145;
  const add=(x,y,i)=>{const w=18+r()*24,h=35+r()*90;if(x<ox+45||x>ox+339||y<oy+45||y>oy+339||!free(x,y,Math.hypot(w,h)/2)||!safeStart(x,y))return;objects.push({x,y,w,h,r:16+r()*18,a:a+(i%2)*Math.PI/2,phase:phase+i*.8,i});};
  // Designed families: diagonal, paired beams, orbital clusters, cells, mirrored gates.
  if(z===2){add(ox+192,oy+192,0);if(objects.length)objects[0].orbit={x:ox+192,y:oy+192,r:0};for(let i=1;i<=5;i++){const angle=phase+i*6.28/5,rad=65+i*10,before=objects.length;add(ox+192+rad*Math.cos(angle),oy+192+rad*Math.sin(angle),i);if(objects.length>before)objects[objects.length-1].orbit={x:ox+192,y:oy+192,r:rad,a:angle};}}else for(let i=0;i<6;i++){let u=(i-2.5)*43,v=(i%2?1:-1)*(65+template%4*11);if(z===4){u=(i%3-1)*76;v=(Math.floor(i/3)*2-1)*88;}const ang=z===4?0:a;add(ox+192+u*Math.cos(ang)-v*Math.sin(ang),oy+192+u*Math.sin(ang)+v*Math.cos(ang),i);}
  for(let i=0;i<18;i++){let x,y;const t=i/17;if(z===2||z===6){x=ox+192+118*Math.cos(t*6.28+phase);y=oy+192+118*Math.sin(t*6.28+phase);}else if(z===5||z===7){x=ox+72+(i%6)*48;y=oy+85+Math.floor(i/6)*104+12*Math.sin(i);}else{x=ox+192+(t-.5)*280*Math.cos(a)+18*Math.sin(t*12)*Math.sin(a);y=oy+192+(t-.5)*280*Math.sin(a)-18*Math.sin(t*12)*Math.cos(a);}
   if(free(x,y,12)&&!objects.some(o=>Math.hypot(o.x-x,o.y-y)<Math.hypot(o.w,o.h)/2+12))dots.push({x,y,id:i,homeX:x,homeY:y});}
  if(cx===2&&cy===2&&z===0){dots.length=0;for(let i=0;i<18;i++){const x=ox+24+i*12,y=oy+25+12*Math.sin(i*.4);if(!objects.some(o=>Math.hypot(o.x-x,o.y-y)<Math.hypot(o.w,o.h)/2+12))dots.push({x,y,id:i,homeX:x,homeY:y});}}return {cx,cy,z,key:key(cx,cy),objects,dots,portal,lastVisit:0};
 }
 function shape(o,z,t,p){
  let {x,y,a,w,h,r}=o,kind='rect',solid=true,harm=false,warn=false;const d=Math.hypot(p.x-x,p.y-y),q=t+o.phase;
  switch(z){
   case 0:a+=.12*Math.sin(q*.6);if(d<85&&d>1){x+=(x-p.x)/d*(85-d)*.38;y+=(y-p.y)/d*(85-d)*.38;}break;
   case 1:{const cycle=mod(q,5.6);warn=d<120&&cycle<.6;const attack=d<120&&cycle>=.6&&cycle<2.6; if(attack&&d>1){const f=Math.min(48,d*.46)*Math.sin((cycle-.6)/2*Math.PI);x+=(p.x-x)/d*f;y+=(p.y-y)/d*f;}a+=q*.3;harm=attack;break;}
   case 2:if(o.orbit){const v=o.orbit,angle=(v.a||0)+t*(o.i%2?1:-1)*(.35+o.i*.08);x=v.x+v.r*Math.cos(angle);y=v.y+v.r*Math.sin(angle);}else{x+=32*Math.cos(q*.8);y+=32*Math.sin(q*.8);}kind='ring';harm=true;break;
   case 3:kind='vector';solid=false;a+=.4*Math.sin(q*.2);break;
   case 4:a=0;w=h=42;solid=Math.sin(q*.8)>.2;warn=!solid&&Math.sin((q+.5)*.8)>.2;break;
   case 5:kind='mirror';x+=clamp((x-p.x)*.22,-30,30);y+=clamp((p.y-y)*.22,-30,30);a=-a;break;
   case 6:kind='gravity';r=18;break;
   case 7:kind='pulse';r=12+19*(.5+.5*Math.sin(t*1.1+Math.floor(o.x/384)*.7));break;
   case 8:{const cycle=mod(q,6);warn=cycle<.8;const f=smooth(clamp((cycle-.8)/1.2,0,1))*smooth(clamp((6-cycle)/1.2,0,1));x+=34*f;y+=20*f;a+=.35*f;kind='fragment';break;}
  }
  return {x,y,a,w,h,r,kind,solid,harm,warn,repel:o.i%3===0,range:90+o.i*15};
 }
 function overlap(p,o,half=SIDE/2){
  if(!o.solid)return false;
  if(['ring','gravity','pulse'].includes(o.kind))return Math.hypot(p.x-o.x,p.y-o.y)<o.r+half;
  const dx=p.x-o.x,dy=p.y-o.y,c=Math.cos(o.a),s=Math.sin(o.a);return Math.abs(dx*c+dy*s)<o.w/2+half&&Math.abs(-dx*s+dy*c)<o.h/2+half;
 }
 function create(saved={}){
  const n=(v,d,min=-1e9,max=1e9)=>Number.isFinite(v)?clamp(v,min,max):d, taken=Object.create(null),visit=Object.create(null);
  for(const [k,v] of Object.entries(saved.taken||{}))if(/^-?\d+,-?\d+$/.test(k)&&Number.isInteger(v)&&v>0&&v<262144)taken[k]=v;
  for(const k of Object.keys(taken))visit[k]=n(saved.visit?.[k],n(saved.time,0,0),0);
  const x=n(saved.x,768),y=n(saved.y,768);
  return {x,y,vx:0,vy:0,kind:saved.kind==='black'?'black':'red',energy:Math.floor(n(saved.energy,0,0,9)),total:Math.floor(n(saved.total,0,0,1e9)),boost:n(saved.boost,0,0,MAX_BOOST),time:n(saved.time,0,0),distance:n(saved.distance,0,0),guard:0,taken,visit,visited:new Set((Array.isArray(saved.visited)?saved.visited:[0]).filter(z=>Number.isInteger(z)&&z>=0&&z<9)),cache:new Map(),portalLock:0,companion:{x:x-27,y},record:{speed:Math.floor(n(saved.record?.speed,0,0)),proun:Math.floor(n(saved.record?.proun,0,0))},sound:saved.sound!==false,music:saved.music!==false,haptic:saved.haptic!==false,effects:saved.effects!==false,tutorial:saved.tutorial===true||n(saved.total,0)>10,gallery:Array.isArray(saved.gallery)?saved.gallery.filter(Number.isInteger).filter(x=>x>0).slice(-200):[]};
 }
 function getChunk(s,x,y){const k=key(x,y);let c=s.cache.get(k);if(c){s.cache.delete(k);s.cache.set(k,c);return c;}c=chunk(x,y);s.cache.set(k,c);if(s.cache.size>100)s.cache.delete(s.cache.keys().next().value);return c;}
 function nearby(s,rx,ry=rx){const out=[];for(let y=Math.floor((s.y-ry)/CHUNK);y<=Math.floor((s.y+ry)/CHUNK);y++)for(let x=Math.floor((s.x-rx)/CHUNK);x<=Math.floor((s.x+rx)/CHUNK);x++)out.push(getChunk(s,x,y));return out;}
 function collect(s,c,d){const mask=1<<d.id;if((s.taken[c.key]||0)&mask)return false;s.taken[c.key]=(s.taken[c.key]||0)|mask;s.visit[c.key]=s.time;s.total++;s.energy++;if(s.energy===COST){s.energy=0;s.boost=Math.min(MAX_BOOST,s.boost+DURATION);return 'boost';}return 'energy';}
 function restore(s,c){if(s.taken[c.key]&&s.time-(s.visit[c.key]??s.time)>=RESTORE){delete s.taken[c.key];delete s.visit[c.key];for(const d of c.dots){d.x=d.homeX;d.y=d.homeY;}}if(s.taken[c.key])s.visit[c.key]=s.time;}
 function step(s,dt,dir){
  dt=clamp(dt,0,.033);const prevTime=s.time;s.time+=dt;if(Math.floor(prevTime/30)!==Math.floor(s.time/30))for(const k of Object.keys(s.visit))if(s.time-s.visit[k]>=RESTORE){delete s.visit[k];delete s.taken[k];}s.boost=Math.max(0,s.boost-dt);s.guard=Math.max(0,s.guard-dt);s.portalLock=Math.max(0,s.portalLock-dt);
  const chunks=nearby(s,260),length=Math.hypot(dir.x,dir.y),factor=length>1?1/length:1,black=s.kind==='black',speed=(black?160:200)*(1+(BOOST-1)*clamp(s.boost/.3,0,1));let fx=0,fy=0;
  const shapes=[];for(const c of chunks){restore(s,c);for(const o of c.objects){const sh=shape(o,c.z,s.time,s);shapes.push(sh);const dx=sh.x-s.x,dy=sh.y-s.y,d=Math.hypot(dx,dy);if(sh.kind==='gravity'&&d>1&&d<sh.range){const f=90*(1-d/sh.range)*(black?.5:1)*(sh.repel?-1:1);fx+=dx/d*f;fy+=dy/d*f;}if(sh.kind==='vector'&&d<150){const f=60*(1-d/150);fx+=Math.cos(sh.a)*f;fy+=Math.sin(sh.a)*f;}}}
  for(const c of chunks){if(!c.portal||s.portalLock)continue;const dx=c.portal.x-s.x,dy=c.portal.y-s.y,d=Math.hypot(dx,dy);if(d>0&&d<95&&length>.15&&dir.x*dx+dir.y*dy>0){const f=75*(1-d/95);fx+=dx/d*f;fy+=dy/d*f;}}
  const grip=1-Math.exp(-dt*(black?6:14));s.vx=lerp(s.vx,dir.x*factor*speed+clamp(fx,-100,100),grip);s.vy=lerp(s.vy,dir.y*factor*speed+clamp(fy,-100,100),grip);
  const oldX=s.x,oldY=s.y;let impact=false;
  function hit(o){if(o.harm&&!s.guard){impact=true;s.guard=1;s.boost=0;s.energy=Math.max(0,s.energy-(black?1:2));}}
  // Resolve overlap from moving objects, then substep axis movement; never charge damage repeatedly during guard.
  for(let k=0;k<8;k++){const o=shapes.find(o=>overlap(s,o));if(!o)break;hit(o);let best=null;for(let j=0;j<16;j++){const a=j*Math.PI/8;for(let r=3;r<=150;r+=3){const p={x:s.x+Math.cos(a)*r,y:s.y+Math.sin(a)*r};if(!shapes.some(q=>overlap(p,q))){if(!best||r<best.r)best={...p,r};break;}}}if(!best)break;s.x=best.x;s.y=best.y;s.vx=s.vy=0;}
  const n=Math.max(1,Math.ceil(Math.hypot(s.vx,s.vy)*dt/4));for(let j=0;j<n;j++)for(const ax of ['x','y']){const v=ax==='x'?'vx':'vy',p={x:s.x,y:s.y};p[ax]+=s[v]*dt/n;const o=shapes.find(o=>overlap(p,o));if(o){hit(o);s[v]=0;}else s[ax]=p[ax];}
  s.distance+=Math.hypot(s.x-oldX,s.y-oldY);s.visited.add(area(s.x,s.y));
  // Companion follows with lag and avoids solid geometry; it cannot change the active hero's collision rules.
  const len=Math.hypot(s.vx,s.vy),axis=(Math.floor(s.x/CHUNK)+.5)*CHUNK,mirror=area(s.x,s.y)===5&&Math.abs(s.x-axis)<42,tx=mirror?2*axis-s.x:s.x-(len>10?s.vx/len*30:-27),ty=mirror?s.y:s.y-(len>10?s.vy/len*30:0),p={x:lerp(s.companion.x,tx,1-Math.exp(-dt*5)),y:lerp(s.companion.y,ty,1-Math.exp(-dt*5))};
  if(!shapes.some(o=>overlap(p,o,6)))s.companion=p;else if(Math.hypot(s.companion.x-s.x,s.companion.y-s.y)>85)s.companion={x:s.x,y:s.y};
  let collected=0,boosted=false,portal=null;const radius=black?70:RADIUS;
  for(const c of chunks){for(const d of c.dots){if((s.taken[c.key]||0)&(1<<d.id))continue;const dx=s.x-d.x,dy=s.y-d.y,dist=Math.hypot(dx,dy);
    if(dist<radius&&dist>0){const v=Math.min(dist,(110+220*(1-dist/radius))*dt);d.x+=dx/dist*v;d.y+=dy/dist*v;}else {const a=s.time*.45+d.id;let tx=d.homeX,ty=d.homeY;if(c.z===2||c.z===6){tx+=12*Math.cos(a);ty+=12*Math.sin(a);}if(c.z===3){tx+=18*Math.sin(a);ty-=10*Math.sin(a);}d.x=lerp(d.x,tx,dt*2);d.y=lerp(d.y,ty,dt*2);}
    const reflect=c.z===5&&Math.hypot(s.companion.x-d.x,s.companion.y-d.y)<10;if(Math.hypot(s.x-d.x,s.y-d.y)<13||reflect){const ev=collect(s,c,d);if(ev){collected++;if(ev==='boost')boosted=true;}}}
   if(c.portal&&!s.portalLock&&Math.hypot(s.x-c.portal.x,s.y-c.portal.y)<19&&length>.15)portal=c.portal;}
  if(s.total>=10)s.tutorial=true;
  return {collected,boosted,impact,portal};
 }
 function switchHero(s){const p=s.companion;const safe=Math.hypot(p.x-s.x,p.y-s.y)<90&&!nearby(s,155).some(c=>c.objects.some(o=>overlap(p,shape(o,c.z,s.time,s))));if(safe){s.companion={x:s.x,y:s.y};s.x=p.x;s.y=p.y;}s.kind=s.kind==='red'?'black':'red';s.vx=s.vy=0;return s.kind;}function snapshot(s){const {x,y,kind,energy,total,boost,time,distance,taken,visit,record,sound,music,haptic,effects,tutorial,gallery}=s;return {x,y,kind,energy,total,boost,time,distance,taken,visit,record,sound,music,haptic,effects,tutorial,gallery,visited:[...s.visited]};}
 return {CHUNK,REGION,SIDE,RADIUS,BOOST,DURATION,COST,RESTORE,MAX_BOOST,names,colors,seed,rng,area,background,region,chunk,shape,overlap,create,getChunk,nearby,collect,restore,step,switchHero,snapshot,clamp,lerp};
})();if(typeof module!=='undefined')module.exports=InfinityRules;
