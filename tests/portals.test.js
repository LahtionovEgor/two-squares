'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..','src',name),'utf8');
const {I,P}=new Function(read('infinity-rules.js')+'\n'+read('infinity-portals.js')+'\nreturn {I:InfinityRules,P:InfinityPortals};')();
function testPortals(I,P){
 const assert=(cond,m)=>{if(!cond)throw Error(m)};
 const speed=P.speed.create();
 for(let n=0;n<45;n++){const row=P.speed.rowAt(speed.score);speed.lane=3-row[0]-row[1];const before=speed.score;for(let i=0;i<300&&speed.score===before;i++)P.speed.update(speed,1/60);assert(speed.score===before+1,'runner row '+before);}
 assert(P.speed.level(speed)===4,'runner level');
 const view={w:390,h:844,top:130,bottom:836,kind:'red'},pr=P.proun.create();
 for(let level=1;level<=5;level++){
  const random=I.rng(I.seed(level,29,5));random();const xs=[];
  for(let j=0;j<3;j++){xs.push([.54,.70,.86][j]+(random()-.5)*.045);for(let k=0;k<4;k++)random();}
  for(let i=0;i<3;i++){
   P.proun.input(pr,'tap',{x:12+366*xs[i],y:400},view);
   if(!pr.high)P.proun.input(pr,'tap',{x:75,y:610},view);
   P.proun.input(pr,'activate',null,view);
   for(let j=0;j<300&&(pr.shot||pr.landing);j++)P.proun.update(pr,1/60);
   assert(pr.hit[i]||pr.level>level,'proun group '+level+':'+i);
  }
  for(let j=0;j<40;j++)P.proun.update(pr,1/60);
  assert(pr.completed===level&&pr.level===level+1,'proun next level');
 }
 return {runnerRows:speed.score,runnerLevel:P.speed.level(speed),prounLevels:pr.completed};
}
console.log(testPortals(I,P));
