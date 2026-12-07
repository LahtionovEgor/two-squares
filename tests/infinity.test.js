'use strict';
const I=require('../src/infinity-rules.js');
function runChecks(I){
 let count=0;const ok=(b,m)=>{if(!b)throw Error(m);count++};
 ok(I.area(1,1)===0&&I.area(I.REGION+1,1)===1&&I.area(-1,1)===8,'area');
 ok(new Set(Array.from({length:9},(_,i)=>I.area(i*I.REGION+2,1))).size===9,'all zones');
 ok(JSON.stringify(I.chunk(-3,7))===JSON.stringify(I.chunk(-3,7)),'determinism');
 ok(I.background(I.REGION-1,300).every((v,k)=>Math.abs(v-I.background(I.REGION+1,300)[k])<=2),'seam');
 const s=I.create(),c=I.chunk(2,2);
 for(let i=0;i<10;i++)I.collect(s,c,{id:i});
 ok(s.energy===0&&s.total===10&&s.boost===3,'boost');
 ok(!I.collect(s,c,{id:0})&&s.total===10,'duplicate');
 const restored=I.create(I.snapshot(s));ok(restored.total===10&&restored.taken[c.key]===1023&&restored.boost===3,'persistence');
 for(let i=0;i<120;i++)I.getChunk(s,i,0);ok(s.cache.size===100,'bounded cache');
 const a=I.create({x:0,y:0}),custom={cx:0,cy:0,z:0,key:'0,0',objects:[],dots:[{x:45,y:0,homeX:45,homeY:0,id:0}],portal:null};a.cache.set('0,0',custom);I.step(a,.05,{x:0,y:0});ok(custom.dots[0].x<45,'magnet');for(let i=0;i<12;i++)I.step(a,.05,{x:0,y:0});ok(a.total>=1,'pickup');
 ok(I.chunk(6,2).portal?.mode==='speed'&&I.chunk(10,6).portal?.mode==='proun','portal distribution');
 ok(I.overlap({x:0,y:0},{x:0,y:0,a:0,w:30,h:30,solid:true,kind:'rect'}),'collision');
 return count;
}
console.log(runChecks(I)+' checks passed');
