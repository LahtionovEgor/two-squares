'use strict';
const assert=require('node:assert/strict');
const Art=require('../src/v3-art-portals');
const Save=require('../src/v3-save');
const World=require('../src/v3-world');
const ids=Art.ids;
assert.equal(ids.length,8);
const view={w:344,h:440,top:16,bottom:432,kind:'red'};
for(const id of ids){
 const s=Art.create(id);
 assert.deepEqual(Art.pieces(id,1),Art.pieces(id,1));
 assert.notDeepEqual(Art.pieces(id,1),Art.pieces(id,2));
 const count=Art.pieces(id,1).length;
 for(let i=0;i<count;i++){
  const g=Art.pieces(id,1)[i];
  if(id==='orbits'){s.angle=Math.atan2(g.y-200,g.x-160);Art.input(id,s,'activate',null,view);}
  else if(id==='architectonics'){s.turn=Math.round(g.angle/(Math.PI/4))%8;Art.input(id,s,'activate',null,view);}
  else if(id==='broadway'){s.x=g.x;s.y=g.y;Art.input(id,s,'activate',null,view);}
  else if(id==='fugue'){s.lane=g.lane;s.y=g.y-1;Art.update(id,s,1/60);}
  else {s.x=g.x;s.y=g.y;s.tx=g.x;s.ty=g.y;Art.update(id,s,1/60);}
  assert.equal(s.index,i+1,id);
 }
 assert(s.reveal>0,id);
 for(let i=0;i<150;i++)Art.update(id,s,1/60);
 assert.equal(s.level,2,id);assert.equal(s.completed,1,id);
 const storage={data:null,getItem(){return this.data;},setItem(k,v){this.data=v;}};
 assert(Save.write(storage,{world:{total:42},mode:id,portal:s,modes:{[id]:s},anchor:{x:123,y:456,portal:{x:100,y:400,mode:id}}}));
 const stored=Save.load(storage);assert.equal(stored.mode,id);assert.equal(stored.portal.level,2);assert.equal(stored.world.total,42);assert.equal(stored.anchor.portal.mode,id);
 const resumed=Art.create(id,stored.portal);assert.equal(resumed.completed,1);
}
assert.equal(World.chunk(-2,2).portal.mode,'speed');
assert.equal(World.chunk(2,-2).portal.mode,'proun');
const reachable=new Set();
for(let x=-42;x<=42;x+=4)for(let y=-42;y<=42;y+=4){const p=World.chunk(x,y).portal;if(p)reachable.add(p.mode);}
for(const id of ids)assert(reachable.has(id),id+' has no sampled portal');
console.log('Eight art modes: deterministic compositions, progression, save/restore, original and new portal locations passed');

assert.equal(Object.keys(Art.artworks).length,6);
assert.equal(Art.source('darkness',1),null);
assert.equal(Art.source('fugue',1),null);
assert(Art.label('gravity',1).includes('интерпретация')); // no Image in Node
// Draw every game state using the same Canvas API contract, including reveal and gallery.
const calls=[];
const ctx=new Proxy({globalAlpha:1},{get(t,k){return k in t?t[k]:(...args)=>calls.push([k,...args]);}});
for(const id of ids){
 const s=Art.create(id);
 Art.draw(id,s,ctx,view);
 s.index=Art.pieces(id,1).length;s.reveal=1;
 Art.draw(id,s,ctx,view);
 Art.composition(id,2,ctx,300,180);
}
assert(calls.some(c=>c[0]==='fillRect'));
console.log('Canvas fallback, final reveal and source attribution passed');
