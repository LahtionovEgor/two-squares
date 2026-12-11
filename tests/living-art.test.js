'use strict';
const assert=require('node:assert/strict');
const A=require('../src/v3-living-art'),S=require('../src/v3-save'),W=require('../src/v3-world'),H=require('../src/v3-black-hole');
const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
const v={w:360,h:640,top:80,bottom:630,kind:'red'};
assert.equal(A.N,100);
const s=A.create({slot:9,prepared:true});
for(let i=0;i<599;i++){if(i%60===0)A.input(s,'right',null,v);A.update(s,1/60);}
assert(!s.done);A.update(s,1/60);assert(s.done);assert.equal(s.t,10);
assert(s.marks.length>0);assert(A.record(storage,s));
assert.deepEqual(A.entries(storage)[0].state.marks,s.marks);
assert(A.record(storage,s));assert.equal(A.entries(storage).length,1);
assert(S.write(storage,{world:{total:42},mode:'artwork',portal:s,anchor:{x:1,y:2,portal:{x:3,y:4,mode:'speed'}}}));
const restored=S.load(storage);assert.equal(restored.mode,'artwork');assert.equal(restored.world.total,42);assert.deepEqual(restored.portal.marks,s.marks);
assert(!A.record({setItem(){throw Error('quota');}},A.create({slot:2,done:true,t:10})));
const ids=new Set(),points=[];
for(let x=-10;x<=10;x++)for(let y=-10;y<=10;y++){
 const c=W.chunk(x,y);if(!c.portal)continue;
 assert(!ids.has(c.portal.id));ids.add(c.portal.id);
 for(const p of points)assert(Math.hypot(p.x-c.portal.x,p.y-c.portal.y)>=768);
 assert(!c.objects.some(o=>o.solid&&Math.hypot(o.x-c.portal.x,o.y-c.portal.y)<120));
 points.push(c.portal);
}
assert(points.length>=80);
assert.equal(W.chunk(-2,2).portal.mode,'speed');assert.equal(W.chunk(2,-2).portal.mode,'proun');
const ctx=new Proxy({globalAlpha:1},{get(t,k){return k in t?t[k]:(...args)=>{};}});
for(let n=0;n<100;n++){const q=A.create({slot:n,prepared:true});A.render(q,ctx,v);A.gallery({state:q},ctx,300,180);}
for(const mode of ['speed','proun','gravity','orbits'])H.draw(ctx,{x:0,y:0,mode},1);
console.log('14.4: 100 slots, ten active seconds, gallery and world save, dense separated portals, rendering contract passed');
