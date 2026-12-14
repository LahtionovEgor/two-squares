'use strict';
const assert=require('node:assert/strict');
const A=require('../src/v3-living-art'),S=require('../src/v3-save'),W=require('../src/v3-world'),H=require('../src/v3-black-hole');
const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
const v={w:360,h:640,top:80,bottom:630,kind:'red'};
assert.equal(A.N,100);
const s=A.create({slot:9,prepared:true,editing:false});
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

const mem2=new Map(),storage2={getItem:k=>mem2.get(k),setItem:(k,v)=>mem2.set(k,v),removeItem:k=>mem2.delete(k)};
const portal={x:123,y:456},view={w:332,h:440,top:0,bottom:440};
const p={x:166,y:205},dest={x:206,y:205};
const art=A.start(storage2,portal,4);art.prepared=true;
art.shapes=[[160,200,0,1,1,0]];
A.down(art,p,view);A.up(art,p,view);assert.equal(art.shapes.length,2);
A.update(art,.12);A.down(art,p,view);A.up(art,p,view);assert.equal(art.shapes.length,1);
A.down(art,p,view);A.move(art,dest,view);A.up(art,dest,view);assert.equal(art.shapes[0][0],200);
A.cancel(art);
const from={x:22,y:32},to={x:90,y:70},far={x:140,y:100};
A.down(art,from,view);A.move(art,to,view);const len=Math.hypot(art.lines[0][2]-art.lines[0][0],art.lines[0][3]-art.lines[0][1]);
A.move(art,far,view);A.up(art,far,view);assert(Math.hypot(art.lines[0][2]-art.lines[0][0],art.lines[0][3]-art.lines[0][1])>len);
A.cancel(art);
assert(A.checkpoint(storage2,art));assert.deepEqual(A.start(storage2,portal,4).shapes,art.shapes);
assert(S.write(storage2,{world:{total:42},mode:'artwork',portal:art,anchor:{x:1,y:2,portal:{...portal,mode:'speed'}}}));
assert.deepEqual(S.load(storage2).portal.shapes,art.shapes);assert.deepEqual(S.load(storage2).portal.lines,art.lines);
for(let i=0;i<600;i++)A.update(art,1/60);
assert(art.done);assert(A.record(storage2,art));
const review=A.start(storage2,portal,4);assert(review.review&&review.done&&review.recorded);assert.deepEqual(review.shapes,art.shapes);
A.down(review,dest,view);A.up(review,dest,view);A.update(review,1);assert.deepEqual(review.shapes,art.shapes);
assert.equal(A.entries(storage2).length,1);assert(!A.start(storage2,{x:124,y:456},4).done);assert(!A.start(storage2,portal,5).done);
console.log('14.7: double tap selection, drawing, growing line, draft, reload and immutable result passed');
