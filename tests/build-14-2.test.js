'use strict';
const assert=require('node:assert/strict');
const W=require('../src/v3-world.js');
const S=require('../src/v3-simulation.js');
assert.equal(S.SIDE,40);
for(const seed of [0,1,42,97,20261208]){
 const zones=new Set();
 for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)zones.add(W.macroType(x,y,seed));
 assert.equal(zones.size,9);
 assert([...zones].every(z=>z<9));
 for(const kind of ['red','black']){
  const s=S.create({kind,seed});
  assert.equal(s.half,20);
  assert(S.isSafe(s,s,false));
  const grid=W.gridPlan(1,0,seed);
  for(const gate of grid.objects.filter(o=>o.kind==='gate')){
   assert.equal(W.shape(gate,-gate.phase+.5).opening,48);
   assert.equal(W.shape(gate,-gate.phase+3.5).opening,0);
  }
  const plan=W.fracturePlan(0,1,seed);
  for(const throat of plan.chokes){
   const plates=plan.objects.filter(o=>o.throat?.x===throat.x);
   const open=plates.map(o=>W.shape(o,-throat.phase+.5));
   assert.equal(open[1].y-open[1].h/2-open[0].y-open[0].h/2,84);
  }
 }
}
console.log('14.2: hero 40, nine starting macro types, grid and fracture dimensions passed');
