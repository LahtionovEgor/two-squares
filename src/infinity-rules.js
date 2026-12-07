'use strict';
const InfinityRules = (function makeInfinity(){
 const CHUNK=384, REGION=CHUNK*4, SIDE=20, RADIUS=50, BOOST=1.6, DURATION=3, COST=10;
 const names=['Белое','Чёрное тревожное','Круги','Векторы','Решётка','Отражение','Гравитация','Пульсация','Разлом'];
 const colors=[[234,227,213],[28,25,24],[219,215,203],[229,224,210],[195,192,181],[232,229,220],[43,39,39],[222,215,199],[184,180,171]];
 const mod=(a,b)=>((a%b)+b)%b, clamp=(a,b,c)=>Math.min(c,Math.max(a,b)), lerp=(a,b,t)=>a+(b-a)*t, smooth=t=>t*t*(3-2*t);
 function seed(x,y,k=0){let a=(Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(k,1446648773))|0;a=Math.imul(a^(a>>>13),1274126177);return ((a^(a>>>16))>>>0);}
 function rng(n){return()=>{n=(n+0x6D2B79F5)|0;let t=Math.imul(n^(n>>>15),1|n);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296;};}
 const area=(x,y)=>mod(Math.floor(x/REGION)+3*Math.floor(y/REGION),9);
 function blendAxis(p){const u=p/REGION, i=Math.floor(u), f=u-i;return f<.16?[i-1,i,smooth((f+.16)/.32)]:f>.84?[i,i+1,smooth((f-.84)/.32)]:[i,i,0];}
 function background(x,y){const [a,b,t]=blendAxis(x),[c,d,s]=blendAxis(y);return colors[0].map((_,k)=>Math.round(lerp(lerp(colors[mod(a+3*c,9)][k],colors[mod(b+3*c,9)][k],t),lerp(colors[mod(a+3*d,9)][k],colors[mod(b+3*d,9)][k],t),s)));}
 const key=(x,y)=>x+','+y;
 function chunk(cx,cy){
  const rand=rng(seed(cx,cy,17)), z=area((cx+.5)*CHUNK,(cy+.5)*CHUNK), ox=cx*CHUNK,oy=cy*CHUNK, objects=[],dots=[];
  const point=()=>({x:ox+36+rand()*(CHUNK-72),y:oy+36+rand()*(CHUNK-72)});
  const portal=([1,5,6,8].includes(z)&&mod(cx,4)===2&&mod(cy,4)===2)?{x:ox+192,y:oy+192,mode:z===1||z===8?'speed':'proun'}:null;
  const nearPortal=p=>portal&&Math.hypot(p.x-portal.x,p.y-portal.y)<105;
  for(let i=0;i<(z===0?5:7);i++){const p=point();if(nearPortal(p))continue;objects.push({...p,r:15+rand()*19,phase:rand()*Math.PI*2,a:rand()*Math.PI,w:14+rand()*12,h:38+rand()*38,i});}
  // Grid-aligned moving architectural cells.
  if(z===4)for(const o of objects){o.x=ox+60+Math.round((o.x-ox-60)/66)*66;o.y=oy+60+Math.round((o.y-oy-60)/66)*66;}
  for(let i=0;i<18;i++){let p=point();for(let attempt=0;attempt<12&&(nearPortal(p)||objects.some(o=>Math.hypot(o.x-p.x,o.y-p.y)<44));attempt++)p=point();if(!nearPortal(p)&&!objects.some(o=>Math.hypot(o.x-p.x,o.y-p.y)<38))dots.push({...p,id:i,homeX:p.x,homeY:p.y});}
  return {cx,cy,z,key:key(cx,cy),objects,dots,portal};
 }
 function shape(o,z,t,p){
  let x=o.x,y=o.y,a=o.a,w=o.w,h=o.h,r=o.r,kind='rect',solid=true,harm=false;
  switch(z){
   case 0:a+=.12*Math.sin(t*.6+o.phase);break;
   case 1:x+=25*Math.cos(t*1.1+o.phase);y+=22*Math.sin(t*.9+o.phase);a+=t*.5;harm=true;break;
   case 2:x+=32*Math.cos(t*.75+o.phase);y+=32*Math.sin(t*.75+o.phase);kind='ring';harm=true;break;
   case 3:kind='vector';solid=false;a=Math.atan2(-35,55);break;
   case 4:a=0;w=42;h=42;solid=Math.sin(t*.8+o.phase)>.05;break;
   case 5:kind='mirror';x+=clamp((o.x-p.x)*.22,-30,30);y+=clamp((p.y-o.y)*.22,-30,30);a=-o.a;break;
   case 6:kind='gravity';r=18;solid=true;break;
   case 7:kind='pulse';r=12+19*(.5+.5*Math.sin(t*1.1+o.phase));break;
   case 8:x+=34*Math.sin(t*.8+o.phase);y+=20*Math.cos(t*.65+o.phase);a+=.3*Math.sin(t+o.phase);kind='fragment';break;
  }
  return {x,y,a,w,h,r,kind,solid,harm};
 }
 function overlap(p,o,half=SIDE/2){
  if(!o.solid)return false;
  if(['ring','gravity','pulse'].includes(o.kind))return Math.hypot(p.x-o.x,p.y-o.y)<o.r+half;
  const dx=p.x-o.x,dy=p.y-o.y,c=Math.cos(o.a),s=Math.sin(o.a),x=Math.abs(dx*c+dy*s),y=Math.abs(-dx*s+dy*c);
  return x<o.w/2+half&&y<o.h/2+half;
 }
 function create(saved={}){
  const num=(v,d,min=-1e9,max=1e9)=>Number.isFinite(v)?clamp(v,min,max):d;
  const taken=Object.create(null);if(saved.taken&&typeof saved.taken==='object')for(const [k,v] of Object.entries(saved.taken)){if(/^-?\d+,-?\d+$/.test(k)&&Number.isInteger(v)&&v>=0&&v<262144)taken[k]=v;}
  return {x:num(saved.x,REGION/2),y:num(saved.y,REGION/2),vx:0,vy:0,kind:saved.kind==='black'?'black':'red',energy:Math.floor(num(saved.energy,0,0,9)),total:Math.floor(num(saved.total,0,0,1e9)),boost:num(saved.boost,0,0,1e6),time:num(saved.time,0,0,1e9),guard:0,taken,visited:new Set(Array.isArray(saved.visited)?saved.visited.filter(z=>Number.isInteger(z)&&z>=0&&z<9):[0]),cache:new Map(),portalLock:0,record:{speed:Math.floor(num(saved.record?.speed,0,0,1e9)),proun:Math.floor(num(saved.record?.proun,0,0,1e9))},sound:saved.sound!==false};
 }
 function getChunk(s,x,y){const k=key(x,y);let c=s.cache.get(k);if(c){s.cache.delete(k);s.cache.set(k,c);return c;}c=chunk(x,y);s.cache.set(k,c);if(s.cache.size>100)s.cache.delete(s.cache.keys().next().value);return c;}
 function nearby(s,rx,ry=rx){const out=[];for(let y=Math.floor((s.y-ry)/CHUNK);y<=Math.floor((s.y+ry)/CHUNK);y++)for(let x=Math.floor((s.x-rx)/CHUNK);x<=Math.floor((s.x+rx)/CHUNK);x++)out.push(getChunk(s,x,y));return out;}
 function collect(s,c,d){const mask=1<<d.id;if((s.taken[c.key]||0)&mask)return false;s.taken[c.key]=(s.taken[c.key]||0)|mask;s.total++;s.energy++;if(s.energy===COST){s.energy=0;s.boost+=DURATION;return 'boost';}return 'energy';}
 function step(s,dt,dir){
  dt=clamp(dt,0,.05);s.time+=dt;s.boost=Math.max(0,s.boost-dt);s.guard=Math.max(0,s.guard-dt);s.portalLock=Math.max(0,s.portalLock-dt);
  const chunks=nearby(s,155), length=Math.hypot(dir.x,dir.y), factor=length>1?1/length:1, speed=(s.kind==='black'?160:200)*(s.boost>0?BOOST:1), z=area(s.x,s.y);let fx=0,fy=0;
  if(z===3){fx=55;fy=-35;}
  const shapes=[];for(const c of chunks)for(const o of c.objects){const sh=shape(o,c.z,s.time,s);shapes.push(sh);if(sh.kind==='gravity'){const dx=sh.x-s.x,dy=sh.y-s.y,d=Math.hypot(dx,dy);if(d>1&&d<125){const f=90*(1-d/125);fx+=dx/d*f;fy+=dy/d*f;}}}
  // Portal attraction only while deliberately steering toward it.
  for(const c of chunks){if(!c.portal||s.portalLock)continue;const dx=c.portal.x-s.x,dy=c.portal.y-s.y,d=Math.hypot(dx,dy);if(d>0&&d<80&&length>.15&&(dir.x*dx+dir.y*dy)>0){const f=90*(1-d/80);fx+=dx/d*f;fy+=dy/d*f;}}
  const grip=1-Math.exp(-dt*(s.kind==='black'?6:14));s.vx=lerp(s.vx,dir.x*factor*speed+fx,grip);s.vy=lerp(s.vy,dir.y*factor*speed+fy,grip);
  let impact=false;
  for(const axis of ['x','y']){const vel=axis==='x'?'vx':'vy',p={x:s.x,y:s.y};p[axis]+=s[vel]*dt;const blocked=shapes.find(o=>overlap(p,o)&&!overlap(s,o));if(blocked){s[vel]=0;if(blocked.harm&&!s.guard){impact=true;s.guard=1;s.boost=0;s.energy=Math.max(0,s.energy-2);}}else s[axis]=p[axis];}
  s.visited.add(area(s.x,s.y));let collected=0,boosted=false,portal=null;
  for(const c of chunks){
   for(const d of c.dots){if((s.taken[c.key]||0)&(1<<d.id))continue;const dx=s.x-d.x,dy=s.y-d.y,dist=Math.hypot(dx,dy);
    if(dist<RADIUS&&dist>0){const v=Math.min(dist,(110+220*(1-dist/RADIUS))*dt);d.x+=dx/dist*v;d.y+=dy/dist*v;}
    else if(dist>=RADIUS){d.x=lerp(d.x,d.homeX,Math.min(1,dt*3));d.y=lerp(d.y,d.homeY,Math.min(1,dt*3));}
    if(Math.hypot(s.x-d.x,s.y-d.y)<SIDE/2+3){const ev=collect(s,c,d);if(ev){collected++;if(ev==='boost')boosted=true;}}
   }
   if(c.portal&&!s.portalLock&&Math.hypot(s.x-c.portal.x,s.y-c.portal.y)<19&&length>.15)portal=c.portal;
  }
  return {collected,boosted,impact,portal};
 }
 function snapshot(s){const {x,y,kind,energy,total,boost,time,taken,record,sound}=s;return {x,y,kind,energy,total,boost,time,taken,record,sound,visited:[...s.visited]};}
 return {CHUNK,REGION,SIDE,RADIUS,BOOST,DURATION,COST,names,colors,seed,rng,area,background,chunk,shape,overlap,create,getChunk,nearby,collect,step,snapshot,clamp,lerp};
})();
if(typeof module!=='undefined')module.exports=InfinityRules;
