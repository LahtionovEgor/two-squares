'use strict';
// Bounded deterministic NPC patrols. They are sensors, not solid bodies;
// their paths respect current world geometry and portal exclusion zones.
const V3NPC = (() => {
 const SIDE=48,HALF=SIDE/2,MAX=48,TAU=Math.PI*2;
 const modes=['speed','proun','gravity','orbits','architectonics','broadway','darkness','fracture','light','fugue'];
 const colors=['#D2241B','#2354C9','#D2241B','#2354C9','#77151D','#E5B928','#171513','#D2241B','#39845D','#2354C9'];
 function hash(x,y,seed){let n=(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(seed|0,83492791))>>>0;n=Math.imul(n^(n>>>16),0x45d9f3b)>>>0;return (n^(n>>>16))>>>0;}
 function spec(c,seed){if(c.portal||c.z===4||c.z===8)return null;const h=hash(c.cx,c.cy,seed);
  if(h%3!==0&&!(c.cx===2&&c.cy===2))return null;
  const mode=modes[(h>>>8)%modes.length];return {id:'npc:'+c.cx+','+c.cy,mode,index:modes.indexOf(mode),cx:c.cx,cy:c.cy,h};
 }
 function create(){return {agents:new Map(),visible:[]};}
 function clear(p,shapes,portals,physics){
  if(portals.some(o=>Math.hypot(p.x-o.x,p.y-o.y)<245))return false;
  return !shapes.some(o=>o.solid&&physics.overlap({x:p.x,y:p.y,half:HALF},o));
 }
 function spawn(spec,chunk,shapes,portals,physics,player){
  const x=(spec.cx+.5)*chunk,y=(spec.cy+.5)*chunk;
  for(let i=0;i<24;i++){
   const a=(spec.h%360)*Math.PI/180+i*2.39996323,r=62+Math.floor(i/6)*28,p={x:x+Math.cos(a)*r,y:y+Math.sin(a)*r};
   if(Math.hypot(p.x-player.x,p.y-player.y)<100||!clear(p,shapes,portals,physics))continue;
   return {...spec,...p,homeX:p.x,homeY:p.y,angle:a,speed:45+(spec.h%28),turn:0,age:0};
  }return null;
 }
 function swept(from,to,a,b,heroSide=40){
  // Segment against the Minkowski sum of the two axis-aligned squares.
  const half=(heroSide+SIDE)/2,x=from.x-a.x,y=from.y-a.y,dx=(to.x-b.x)-x,dy=(to.y-b.y)-y;
  let lo=0,hi=1;
  for(const [p,d] of [[x,dx],[y,dy]]){if(Math.abs(d)<1e-9){if(Math.abs(p)>half)return false;continue;}
   const q1=(-half-p)/d,q2=(half-p)/d;lo=Math.max(lo,Math.min(q1,q2));hi=Math.min(hi,Math.max(q1,q2));if(lo>hi)return false;
  }return true;
 }
 function step(runtime,s,from,dt,sim,physics,lock,radius=700){
  const chunks=sim.nearby(s,radius,radius),colliders=sim.shapes(chunks,s),portals=chunks.map(c=>c.portal).filter(Boolean);
  const active=[];let hit=null;const chunk=sim.CHUNK;
  for(const c of chunks){
   if(active.length>=MAX)break;const p=spec(c,s.seed);if(!p)continue;
   let a=runtime.agents.get(p.id);
   const cx=(c.cx+.5)*chunk,cy=(c.cy+.5)*chunk;
   const shapes=colliders.filter(o=>sim.within(o,{x:cx,y:cy},chunk/2+HALF,chunk/2+HALF));
   if(!a||!clear(a,shapes,portals,physics)){a=spawn(p,chunk,shapes,portals,physics,s);if(!a){runtime.agents.delete(p.id);continue;}}
   const old={x:a.x,y:a.y};a.age+=dt;a.turn-=dt;
   if(a.turn<=0){a.angle+=Math.sin(a.age*.8+p.h%TAU)*.7;a.turn=1.5+(p.h%12)*.1;}
   const dist=Math.hypot(a.x-a.homeX,a.y-a.homeY);
   if(dist>100)a.angle=Math.atan2(a.homeY-a.y,a.homeX-a.x);
   const offsets=[0,.65,-.65,1.3,-1.3,Math.PI];let moved=false;
   for(const off of offsets){const angle=a.angle+off,next={x:a.x+Math.cos(angle)*a.speed*dt,y:a.y+Math.sin(angle)*a.speed*dt};
    if(Math.abs(next.x-cx)>chunk/2-HALF-5||Math.abs(next.y-cy)>chunk/2-HALF-5||!clear(next,shapes,portals,physics))continue;
    a.x=next.x;a.y=next.y;a.angle=angle;moved=true;break;}
   if(!moved)a.angle+=Math.PI/2;
   runtime.agents.delete(a.id);runtime.agents.set(a.id,a);active.push(a);
   if(!hit&&!(lock&&s.time<lock.until)&&swept(from,s,old,a,sim.SIDE))hit=a;
  }
  while(runtime.agents.size>MAX)runtime.agents.delete(runtime.agents.keys().next().value);
  runtime.visible=active;return hit;
 }
 function draw(ctx,a,contrast){
  ctx.save();ctx.translate(a.x,a.y);
  const c=colors[a.index];ctx.fillStyle=c;ctx.strokeStyle=contrast;ctx.lineWidth=2;
  ctx.fillRect(-HALF,-HALF,SIDE,SIDE);ctx.strokeRect(-HALF,-HALF,SIDE,SIDE);
  // Double frame and geometric glyph differentiate NPCs from the two heroes.
  ctx.strokeStyle='#FBFAF3';ctx.lineWidth=2;ctx.strokeRect(-17,-17,34,34);
  ctx.strokeStyle='#FBFAF3';ctx.fillStyle='#FBFAF3';ctx.lineWidth=2.5;ctx.beginPath();
  const n=a.index;
  if(n===0){ctx.moveTo(-10,-8);ctx.lineTo(0,0);ctx.lineTo(-10,8);ctx.moveTo(0,-8);ctx.lineTo(10,0);ctx.lineTo(0,8);}
  else if(n===1||n===2){ctx.rect(-8,-8,16,16);ctx.moveTo(-12,10);ctx.lineTo(12,-10);}
  else if(n===3||n===9){ctx.arc(0,0,9,0,TAU);ctx.moveTo(-13,0);ctx.lineTo(13,0);}
  else if(n===5){for(let i=-8;i<=8;i+=8){ctx.moveTo(i,-12);ctx.lineTo(i,12);ctx.moveTo(-12,i);ctx.lineTo(12,i);}}
  else if(n===6){ctx.arc(0,0,5,0,TAU);ctx.moveTo(-12,0);ctx.lineTo(12,0);ctx.moveTo(0,-12);ctx.lineTo(0,12);}
  else if(n===7){ctx.moveTo(-10,-12);ctx.lineTo(5,-3);ctx.lineTo(-5,3);ctx.lineTo(10,12);}
  else if(n===8){ctx.moveTo(0,-12);ctx.lineTo(0,12);}
  else {ctx.moveTo(-11,9);ctx.lineTo(0,-10);ctx.lineTo(11,9);ctx.closePath();}
  ctx.stroke();ctx.restore();
 }
 return {SIDE,MAX,modes,spec,create,step,swept,draw};
})();
if(typeof module!=='undefined')module.exports=V3NPC;
