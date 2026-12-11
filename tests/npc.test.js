'use strict';
const assert=require('node:assert/strict');
const N=require('../src/v3-npc'),I=require('../src/v3-simulation'),P=require('../src/v3-physics'),W=require('../src/v3-world'),Save=require('../src/v3-save');
assert.equal(N.SIDE,48);assert(N.SIDE>I.SIDE);assert.equal(N.modes.length,10);
const modes=new Set();
for(let x=-15;x<=15;x++)for(let y=-15;y<=15;y++){
 const c=W.chunk(x,y),spec=N.spec(c,0);
 if(c.portal||c.z===4||c.z===8)assert.equal(spec,null);
 if(spec)modes.add(spec.mode);
}
assert.equal(modes.size,10);
assert(N.swept({x:-100,y:0},{x:100,y:0},{x:0,y:0},{x:0,y:0}));
assert(!N.swept({x:-100,y:60},{x:100,y:60},{x:0,y:0},{x:0,y:0}));
assert(N.swept({x:0,y:0},{x:0,y:0},{x:100,y:0},{x:-100,y:0}));
const s=I.create({x:768,y:768}),rt=N.create();
N.step(rt,s,s,1/60,I,P,{until:999});
const previous=new Map(rt.visible.map(a=>[a.id,{x:a.x,y:a.y}]));
assert(previous.size>0);
for(let i=0;i<120;i++){s.time+=1/60;assert.equal(N.step(rt,s,s,1/60,I,P,{until:999}),null);}
assert(rt.visible.some(a=>previous.has(a.id)&&Math.hypot(a.x-previous.get(a.id).x,a.y-previous.get(a.id).y)>10));
assert(rt.agents.size<=N.MAX);
const npc=rt.visible[0],near={x:npc.x,y:npc.y};s.x=near.x;s.y=near.y;
const hit=N.step(rt,s,near,1/60,I,P,null);
assert(hit&&N.modes.includes(hit.mode));
const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
assert(Save.write(storage,{world:{time:20,total:44},mode:hit.mode,portal:{level:2},anchor:{x:123,y:456,npcId:hit.id},npcLock:{until:23}}));
const saved=Save.load(storage);assert.equal(saved.mode,hit.mode);assert.equal(saved.anchor.npcId,hit.id);assert.equal(saved.npcLock.until,23);assert.equal(saved.world.total,44);
console.log('NPC: ten modes, movement, swept contact, cooldown, spawn exclusions, bounded agents and save/restore passed');
